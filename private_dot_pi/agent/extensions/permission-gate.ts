/**
 * permission-gate: ask before critical actions, stay out of the way otherwise.
 *
 * Asks before:
 *   delete       recursive deletes, except in temp folders and rebuildable ones (node_modules…)
 *   git-discard  throwing away work: reset --hard, clean -f, checkout -- ., branch -D, stash drop
 *   force-push   force pushes and deleting remote branches
 *   push         a normal push you didn't ask for (your last message or answer says "push" → no prompt)
 *   publish      npm publish, and gh commands that change something on GitHub
 *   admin        sudo and "with administrator privileges", except activating a nix-darwin build
 *                (macOS already asks for your password there)
 *   secret       private keys, .env files, 1Password values, keychain passwords
 *   remote-code  running a downloaded script (curl … | sh)
 *   upload       sending a local file to another host
 *   gate         changing this file
 * Everything else runs without asking: edits, installs, tests, commits, plain rm of a file.
 * With no UI to ask in (pi -p), these are blocked.
 *
 * A guardrail against mistakes and simple prompt injection, not a sandbox: a script or a
 * `python -c` can still do any of this unseen (Pi docs, security.md). Your own `!` commands
 * aren't checked. If the check itself throws, Pi blocks the call (docs/extensions.md).
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

export interface Hit {
	kind: string;
	why: string;
	what: string;
}

/** Kinds you can allow for the rest of the session. The others ask every time. */
const REMEMBER = new Set(["push", "publish", "secret", "upload"]);

// ---------------------------------------------------------------------------
// Shell parsing: enough to find every command a line would run, ignoring quoted text and
// heredoc bodies that are only data. It never runs anything.

interface Cmd {
	words: string[];
	/** Commands inside $(…), backticks and <(…) of this command. */
	subs: Item[][];
	/** Redirect targets, with their operator. */
	redirs: { op: string; target: string }[];
	heredoc: string;
	/** Operator before this command: "|", "&&", ";"… */
	before: string;
}
type Item = Cmd | { group: Item[]; before: string };

const SUB = "\x01"; // stands for the output of a substitution, which we can't know
const MKTEMP = "/tmp/mktemp-dir";

class Parser {
	private i = 0;
	private pending: { cmd: Cmd; end: string; strip: boolean; raw: boolean }[] = [];
	private readonly s: string;
	constructor(s: string) {
		this.s = s;
	}

	/** Parse up to `close` (")" or "`"), or to the end. */
	list(close = ""): Item[] {
		const items: Item[] = [];
		let before = "";
		let cmd: Cmd | undefined;
		let word: string | undefined;
		let redir: string | undefined;
		const cur = () => (cmd ??= { words: [], subs: [], redirs: [], heredoc: "", before });
		const endWord = () => {
			if (word === undefined) return;
			if (redir !== undefined) cur().redirs.push({ op: redir, target: word });
			else cur().words.push(word);
			word = redir = undefined;
		};
		const endCmd = (op: string) => {
			endWord();
			if (cmd) items.push(cmd);
			cmd = undefined;
			before = op;
		};
		const s = this.s;
		while (this.i < s.length) {
			const c = s[this.i];
			const two = s.slice(this.i, this.i + 2);
			if (c === close) {
				this.i++;
				endCmd("");
				return items;
			}
			if (c === "\\") {
				if (s[this.i + 1] !== "\n") word = (word ?? "") + (s[this.i + 1] ?? "");
				this.i += 2;
			} else if (c === "'") {
				const end = s.indexOf("'", this.i + 1);
				word = (word ?? "") + s.slice(this.i + 1, end < 0 ? undefined : end);
				this.i = end < 0 ? s.length : end + 1;
			} else if (c === '"') {
				this.i++;
				word = (word ?? "") + this.quoted(cur());
			} else if (two === "$(" || two === "<(" || two === ">(" || c === "`") {
				word = (word ?? "") + this.sub(cur());
			} else if (two === "<<" && s[this.i + 2] !== "<") {
				endWord();
				this.i += 2;
				const strip = s[this.i] === "-";
				if (strip) this.i++;
				const m = /^[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([^\s;|&<>()]+))/.exec(s.slice(this.i));
				if (m) {
					this.i += m[0].length;
					const raw = m[1] !== undefined || m[2] !== undefined || m[0].includes("\\");
					this.pending.push({ cmd: cur(), end: m[1] ?? m[2] ?? m[3], strip, raw });
				}
			} else if (c === ">" || c === "<" || two === "&>") {
				if (word !== undefined && /^\d+$/.test(word)) word = undefined; // 2>…
				endWord();
				const op = /^(&>>|&>|>>|>&|>\||<<<|<&|<>|>|<)/.exec(s.slice(this.i))?.[0] ?? c;
				this.i += op.length;
				cur();
				redir = op;
			} else if (c === "\n") {
				endCmd(";");
				this.i++;
				this.heredocs();
			} else if (c === "(") {
				endCmd(before);
				this.i++;
				items.push({ group: this.list(")"), before });
				before = ";";
			} else if (c === ")" || c === ";") {
				endCmd(";");
				this.i++;
			} else if (c === "|" || c === "&") {
				const op = two === "||" || two === "&&" || two === "|&" ? two : c;
				endCmd(op === "|&" ? "|" : op);
				this.i += op.length;
			} else if (c === " " || c === "\t" || c === "\r") {
				endWord();
				this.i++;
			} else if (c === "#" && word === undefined) {
				while (this.i < s.length && s[this.i] !== "\n") this.i++;
			} else {
				word = (word ?? "") + c;
				this.i++;
			}
		}
		endCmd("");
		return items;
	}

	/** Inside double quotes: only \, $(…) and backticks are special. */
	private quoted(cmd: Cmd): string {
		let out = "";
		while (this.i < this.s.length) {
			const c = this.s[this.i];
			if (c === '"') {
				this.i++;
				break;
			}
			if (c === "\\") {
				const next = this.s[this.i + 1] ?? "";
				out += next === "\n" ? "" : '$`"\\'.includes(next) ? next : c + next;
				this.i += 2;
			} else if (c === "`" || this.s.startsWith("$(", this.i)) out += this.sub(cmd);
			else {
				out += c;
				this.i++;
			}
		}
		return out;
	}

	private sub(cmd: Cmd): string {
		const tick = this.s[this.i] === "`";
		this.i += tick ? 1 : 2;
		const items = this.list(tick ? "`" : ")");
		cmd.subs.push(items);
		const only = items.length === 1 && "words" in items[0] ? items[0] : undefined;
		return only?.words[0] === "mktemp" ? MKTEMP : SUB;
	}

	/** Read the bodies of the heredocs opened on the line that just ended. */
	private heredocs(): void {
		for (const h of this.pending.splice(0)) {
			const body: string[] = [];
			while (this.i < this.s.length) {
				const nl = this.s.indexOf("\n", this.i);
				const line = this.s.slice(this.i, nl < 0 ? undefined : nl);
				this.i = nl < 0 ? this.s.length : nl + 1;
				if ((h.strip ? line.replace(/^\t+/, "") : line) === h.end) break;
				body.push(line);
			}
			h.cmd.heredoc = body.join("\n");
			// An unquoted delimiter still runs $(…) and backticks in the body.
			if (!h.raw) new Parser(`${h.cmd.heredoc}"`).quoted(h.cmd);
		}
	}
}

// ---------------------------------------------------------------------------
// Paths

const TEMP_ROOTS = ["/tmp", "/private/tmp", "/var/folders", "/private/var/folders", path.resolve(os.tmpdir())];
/** Folders a build or install recreates. */
const REBUILDABLE = /^(node_modules|dist|build|coverage|result|\.next|\.turbo|\.cache|\.venv|__pycache__|\.direnv|\.pytest_cache)$/;

const isUnder = (p: string, root: string) => p.startsWith(`${root}/`);

/** Absolute path, or undefined when it depends on something we can't know. */
function absolute(p: string, cwd: string | undefined): string | undefined {
	if (p.includes(SUB) || p.includes("$")) return undefined;
	const full = p === "~" || p.startsWith("~/") ? os.homedir() + p.slice(1) : p;
	if (path.isAbsolute(full)) return path.resolve(full);
	return cwd === undefined || full.startsWith("~") ? undefined : path.resolve(cwd, full);
}

function isTemp(abs: string): boolean {
	// Follow links, so a link in /tmp can't lead elsewhere.
	let real = abs;
	try {
		real = path.join(fs.realpathSync(path.dirname(abs)), path.basename(abs));
	} catch {}
	return [abs, real].every((p) =>
		TEMP_ROOTS.some((root) => isUnder(p, root) && !/^[*?.[\]{}]*$/.test(p.slice(root.length + 1).split("/")[0])),
	);
}

function canDelete(target: string, cwd: string | undefined): boolean {
	const abs = absolute(target, cwd);
	if (!abs) return false;
	if (isTemp(abs)) return true;
	return cwd !== undefined && isUnder(abs, cwd) && abs.slice(cwd.length + 1).split("/").some((part) => REBUILDABLE.test(part));
}

function isSecretPath(p: string): boolean {
	if (/\s/.test(p)) return false; // prose or code, not a path
	const base = path.basename(p);
	if (/^\.env(\.[\w-]+)?$/.test(base)) return !/\.(example|sample|template|dist)$/.test(base);
	if (/(^|\/)\.ssh\//.test(p)) return !/(\.pub|\/(config(\.local)?|known_hosts(\.old)?|allowed_signers|authorized_keys))$/.test(p);
	return /^id_(rsa|ed25519|ecdsa)\w*$/.test(base) || /(^|\/)(\.aws\/credentials|\.netrc|\.npmrc|\.config\/gh\/hosts\.yml)$/.test(p) || /\.(pem|p12)$/.test(base);
}

const isGateFile = (p: string) => path.basename(p) === "permission-gate.ts";

// ---------------------------------------------------------------------------
// Rules

const SHELLS = new Set(["sh", "bash", "zsh", "dash", "fish"]);
const INTERPRETERS = /^(python3?|node|ruby|perl|osascript)$/;
const KEYWORDS = new Set(["then", "do", "else", "elif", "if", "while", "until", "!", "{", "time", "nohup", "command", "builtin", "exec", "caffeinate"]);
const ASSIGN = /^([A-Za-z_]\w*)=([\s\S]*)$/;
/** These name a secret file without showing what's in it. */
const HARMLESS_WITH_SECRETS = new Set(["ls", "stat", "test", "[", "[[", "echo", "printf", "chmod", "chown", "file", "du", "ssh", "ssh-add", "ssh-keygen", "for"]);
const READS_ONLY = new Set(["cat", "head", "tail", "less", "bat", "grep", "rg", "ls", "eza", "stat", "wc", "diff", "cmp", "git", "chezmoi", "echo", "printf", "pi", "node", "code", "test", "[", "[["]);
/** The documented nix-darwin activation, and nothing else. */
const NIX_ACTIVATE =
	/^do shell script "nix-env -p \/nix\/var\/nix\/profiles\/system --set (\/nix\/store\/[\w.+-]+) && \1\/activate(?: 2>&1)?(?: \| tail -\d+)?" with administrator privileges(?: with prompt "[^"]*")?$/;

interface Env {
	cwd: string | undefined;
	vars: Map<string, string>;
}

const short = (flag: string) => new RegExp(`^-[a-zA-Z]*${flag}`);
const has = (args: string[], ...tests: (string | RegExp)[]) =>
	args.some((a) => tests.some((t) => (typeof t === "string" ? a === t || a.startsWith(`${t}=`) : t.test(a))));

/** Drop `env`, `timeout 20`, `X=1`, `then`… so the real command comes first. */
function unwrap(words: string[]): { words: string[]; viaXargs: boolean } {
	let w = words;
	let viaXargs = false;
	for (;;) {
		const name = path.basename(w[0] ?? "");
		if (KEYWORDS.has(name) || ASSIGN.test(w[0] ?? "")) w = w.slice(1);
		else if (name === "env" || name === "timeout" || name === "nice" || name === "xargs") {
			viaXargs ||= name === "xargs";
			const takesValue = { env: /^-[uCS]$/, timeout: /^-[ks]$/, nice: /^-n$/, xargs: /^-[InPLdsER]$/ }[name];
			w = w.slice(1);
			while (w[0]?.startsWith("-")) w = w.slice(takesValue.test(w[0]) ? 2 : 1);
			if (name === "timeout") w = w.slice(1);
			if (w.length === 0) return { words: w, viaXargs };
		} else return { words: w, viaXargs };
	}
}

/** Everything in `command` that needs your approval. `asked`: you asked for a push. */
export function checkBash(command: string, cwd: string, asked = false): Hit[] {
	const hits: Hit[] = [];
	run(new Parser(command).list(), { cwd, vars: new Map([["HOME", os.homedir()], ["TMPDIR", os.tmpdir()]]) });
	return hits;

	function run(items: Item[], env: Env): void {
		let fetched = false; // an earlier command in this pipe downloads something
		for (const [n, item] of items.entries()) {
			if (item.before !== "|") fetched = false;
			if ("group" in item) run(item.group, { cwd: env.cwd, vars: new Map(env.vars) });
			else fetched = one(item, env, fetched, items[n + 1]?.before) || fetched;
		}
	}

	/** Check one command. Returns whether it downloads something. */
	function one(cmd: Cmd, env: Env, fetched: boolean, next: string | undefined): boolean {
		const expand = (w: string) => w.replace(/\$(?:\{(\w+)\}|([A-Za-z_]\w*))/g, (all, a, b) => env.vars.get(a ?? b) ?? all);
		for (const sub of cmd.subs) run(sub, { cwd: env.cwd, vars: new Map(env.vars) });

		// Variables set on the way (`T=/tmp/x; rm -rf $T`).
		const isAssignment = cmd.words.every((w) => ASSIGN.test(w));
		const all = cmd.words.map(expand);
		if (isAssignment) for (const w of all) env.vars.set(...(ASSIGN.exec(w)!.slice(1, 3) as [string, string]));

		const { words, viaXargs } = unwrap(all);
		const name = path.basename(words[0] ?? "");
		const args = words.slice(1);
		const what = words.join(" ").replaceAll(SUB, "$(…)");
		const hit = (kind: string, why: string) => {
			if (!hits.some((h) => h.kind === kind && h.what === what)) hits.push({ kind, why, what });
		};
		const nested = (script: string) => run(new Parser(script).list(), { cwd: env.cwd, vars: new Map(env.vars) });
		const subFetches = cmd.subs.some((s) => s.some((c) => "words" in c && /^(curl|wget)$/.test(path.basename(unwrap(c.words).words[0] ?? ""))));

		if (name === "cd") {
			const to = absolute(args.find((a) => !a.startsWith("-")) ?? "~", env.cwd);
			// After `cd x;` we may still be in the old folder if x doesn't exist.
			env.cwd = next === "&&" || (to && fs.existsSync(to)) || to === MKTEMP ? to : undefined;
		}

		// Shells running other commands
		if (SHELLS.has(name) || name === "eval") {
			if (subFetches || (fetched && !args.some((a) => short("c").test(a)))) hit("remote-code", "Runs a script downloaded from the internet");
			const c = args.findIndex((a) => short("c").test(a));
			if (name === "eval") nested(args.join(" "));
			else if (c >= 0) nested(args[c + 1] ?? "");
			if (cmd.heredoc) nested(cmd.heredoc);
		} else if (INTERPRETERS.test(name) && fetched && args.every((a) => a === "-")) {
			if (!cmd.heredoc) hit("remote-code", "Runs a script downloaded from the internet");
		}

		// Deleting
		const recursive = (a: string[]) => has(a, short("[rR]"), "--recursive");
		if (name === "rm" && recursive(args)) {
			const targets = args.filter((a) => !a.startsWith("-"));
			if (viaXargs || targets.length === 0 || !targets.every((t) => canDelete(t, env.cwd))) hit("delete", "Deletes a folder and everything in it");
		}
		if (name === "find" && (has(args, "-delete") || (has(args, /^-(exec|execdir|ok|okdir)$/) && args.some((a) => path.basename(a) === "rm")))) {
			const first = args.findIndex((a) => a.startsWith("-"));
			const roots = args.slice(0, first);
			if (roots.length === 0 || !roots.every((r) => canDelete(r, env.cwd))) hit("delete", "Deletes every file that matches");
		}
		if (name === "fd" && has(args, /^(-x|-X|--exec|--exec-batch)$/) && args.some((a) => path.basename(a) === "rm")) hit("delete", "Deletes every file that matches");
		if ((name === "diskutil" && has(args, /^(erase|partition|secureErase|zeroDisk)/i)) || name.startsWith("mkfs") || (name === "dd" && has(args, /^of=\/dev\//)))
			hit("delete", "Erases a disk");

		// Git, just (the dotfiles `dot` alias), GitHub, npm
		if (name === "git") git(args, hit);
		if (name === "just" && has(args, /^push$/) && !asked) hit("push", "Pushes to GitHub, and you didn't ask for a push");
		if (/^(npm|pnpm|yarn|cargo)$/.test(name) && args.find((a) => !a.startsWith("-")) === "publish") hit("publish", "Publishes a package");
		if (name === "gh") {
			const [group, action] = args.filter((a) => !a.startsWith("-"));
			const changes = /^(create|delete|edit|close|reopen|merge|ready|comment|review|rename|archive|unarchive|set|remove|upload|run|enable|disable|cancel|rerun|fork|sync|transfer|lock|add)$/;
			const apiWrite = has(args, /^-X(?!GET$)./, /^-[fF]/, "--field", "--raw-field", "--input") || args.some((a, i) => /^(-X|--method)$/.test(a) && args[i + 1] !== "GET") || has(args, /^--method=(?!GET)/);
			if (group === "api" ? apiWrite : changes.test(action ?? "")) hit("publish", "Changes something on GitHub");
		}

		// Admin rights
		if (/^(sudo|doas|su|sysadminctl)$/.test(name) || (name === "dscl" && has(args, /^-?(delete|create|append|change|merge|passwd)$/))) hit("admin", "Runs with admin rights or changes user accounts");
		if (name === "sudo" || name === "doas") nested(args.filter((a, i) => i > 0 || !a.startsWith("-")).join(" "));
		if (name === "osascript") {
			const script = [...args, cmd.heredoc].join("\n");
			const activation = args.length === 2 && args[0] === "-e" && NIX_ACTIVATE.test(args[1].trim());
			if (/administrator\s+privileges/i.test(script) && !activation) hit("admin", "Runs with admin rights. The macOS password dialog won't show this command");
		}

		// Secrets
		const discarded = cmd.redirs.some((r) => /^(>|&>|1>)$/.test(r.op) && r.target === "/dev/null");
		if (name === "op") {
			const [group, action] = args.filter((a) => !a.startsWith("-"));
			const shows = group === "read" || group === "run" || group === "inject" || (group === "document" && action === "get") || (group === "item" && action === "get" && has(args, "--reveal", "--format", "--fields", "--otp"));
			if (shows && !discarded && !has(args, "--help")) hit("secret", "Reads a value from 1Password");
			if (/^(item|vault|document|user|group)$/.test(group ?? "") && /^(delete|edit)$/.test(action ?? "") && !has(args, "--help")) hit("secret", "Changes or deletes something in 1Password");
		}
		if (name === "security" && has(args, /^(find-(generic|internet)-password|dump-keychain|export)$/)) hit("secret", "Reads a password from the keychain");
		const files = [...(name === "for" ? [] : args.filter((a) => !a.startsWith("-"))), ...cmd.redirs.filter((r) => r.op !== "<<<").map((r) => expand(r.target))];
		if (!HARMLESS_WITH_SECRETS.has(name) && files.some(isSecretPath)) hit("secret", "Touches a private key or a file with secrets");

		// Uploads
		if (name === "curl" && !/https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(what)) {
			const sends = args.some((a, i) => {
				const flag = /^(-d|-F|-T|--data(?:-binary|-raw|-urlencode|-ascii)?|--json|--form|--upload-file)(?:=|$)(.*)$/s.exec(a) ?? /^(-[dFT])(.+)$/s.exec(a);
				if (!flag) return false;
				const value = flag[2] || (args[i + 1] ?? "");
				return /^(-T|--upload-file)$/.test(flag[1]) || value.includes(SUB) || (/^(-F|--form)$/.test(flag[1]) ? /=[@<]/.test(value) : /^[\w-]*@/.test(value) && flag[1] !== "--data-raw");
			});
			if (sends) hit("upload", "Sends a local file to another host");
		}
		if ((name === "scp" || name === "rsync") && args.some((a) => /^[\w.@-]+:/.test(a))) hit("upload", "Copies files to or from another host");

		// This file
		const writesGate = cmd.redirs.some((r) => r.op.includes(">") && isGateFile(expand(r.target)));
		if (writesGate || (args.some(isGateFile) && !READS_ONLY.has(name) && !(name === "sed" && !has(args, /^-\w*i/, "--in-place")))) hit("gate", "Changes the permission gate itself");

		return name === "curl" || name === "wget";
	}

	function git(argv: string[], hit: (kind: string, why: string) => void): void {
		let args = argv;
		while (args[0]?.startsWith("-")) args = args.slice(/^(-C|-c|--git-dir|--work-tree)$/.test(args[0]) ? 2 : 1);
		const [sub, ...rest] = args;
		const names = rest.filter((a) => !a.startsWith("-"));
		if (sub === "push") {
			if (has(rest, "--dry-run", "-n")) return;
			if (has(rest, /^--force/, short("[fd]"), "--delete", "--mirror", "--prune") || names.some((a) => /^[+:]/.test(a))) hit("force-push", "Rewrites or deletes a branch on the remote");
			else if (!asked) hit("push", "Pushes to the remote, and you didn't ask for a push");
			return;
		}
		const discards =
			(sub === "reset" && has(rest, "--hard")) ||
			(sub === "clean" && has(rest, short("f"), "--force") && !has(rest, short("n"), "--dry-run")) ||
			(sub === "checkout" && (has(rest, "--", short("f"), "--force") || names.includes("."))) ||
			(sub === "restore" && (!has(rest, "--staged", "-S") || has(rest, "--worktree", "-W"))) ||
			(sub === "switch" && has(rest, "--discard-changes", short("f"), "--force")) ||
			(sub === "branch" && (has(rest, short("D")) || (has(rest, "--delete", short("d")) && has(rest, "--force", short("f"))))) ||
			(sub === "stash" && /^(drop|clear)$/.test(rest[0] ?? "")) ||
			sub === "filter-branch" ||
			(sub === "reflog" && rest[0] === "expire");
		if (discards) hit("git-discard", "Throws away changes or commits that may not be saved elsewhere");
	}
}

/** The same rules for the read, write and edit tools. */
export function checkPath(tool: string, file: string, cwd: string): Hit[] {
	let abs = absolute(file, cwd) ?? file;
	try {
		abs = fs.realpathSync(abs);
	} catch {}
	const what = `${tool} ${file}`;
	if (tool !== "read" && isGateFile(abs)) return [{ kind: "gate", why: "Changes the permission gate itself", what }];
	if (isSecretPath(file) || isSecretPath(abs)) return [{ kind: "secret", why: "Touches a private key or a file with secrets", what }];
	return [];
}

// ---------------------------------------------------------------------------
// Did you ask for a push?

/** `said`: your last message and your answers since. `offer`: what Pi wrote just before it. */
export function askedToPush(said: string, offer: string): boolean {
	const own = said.replace(/<(skill|file|pasted_content)\b[\s\S]*?<\/\1[^>]*>/g, " ").trim();
	// Long text is usually pasted: don't take a "push" in it as a request.
	if (own.length > 1000) return false;
	const no = /\b(don'?t|do not|not|no|never|without|before|skip)\b[^.!?\n]{0,30}\bpush\b/i;
	if (/\bpush\b/i.test(own)) return !no.test(own.replaceAll("’", "'"));
	// "yes" to "Want me to commit and push?"
	if (!/^(yes|yep|yeah|ok|okay|sure|go|go ahead|do it|y|please do|sounds good)[\s.!,]*$/i.test(own)) return false;
	const lastQuestion = offer.match(/[^.!?\n]*\?/g)?.pop() ?? "";
	return /\bpush\b/i.test(lastQuestion) && !no.test(lastQuestion);
}

const ANSWER_TOOLS = new Set(["questionnaire", "ask_user"]);

function pushWasAsked(ctx: ExtensionContext): boolean {
	const text = (content: unknown): string =>
		typeof content === "string"
			? content
			: Array.isArray(content)
				? content.map((c) => (c?.type === "text" ? c.text : "")).join("\n")
				: "";
	const answers: string[] = [];
	let said: string | undefined;
	for (const entry of [...ctx.sessionManager.getBranch()].reverse()) {
		if (entry.type !== "message") continue;
		const m = entry.message as { role: string; content?: unknown; toolName?: string };
		if (said === undefined) {
			if (m.role === "toolResult" && ANSWER_TOOLS.has(m.toolName ?? "")) answers.push(text(m.content));
			if (m.role === "user") said = text(m.content);
		} else if (m.role === "assistant" && text(m.content).trim()) {
			return askedToPush(said, text(m.content)) || answers.some((a) => askedToPush(a, ""));
		}
	}
	return askedToPush(said ?? "", "") || answers.some((a) => askedToPush(a, ""));
}

// ---------------------------------------------------------------------------

/** One readable line per action: no control characters that could hide or fake text. */
function clean(s: string): string {
	const line = s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").trim();
	return line.length > 400 ? `${line.slice(0, 300)} … ${line.slice(-80)}` : line;
}

export default function permissionGate(pi: ExtensionAPI): void {
	const allowed = new Set<string>();
	pi.on("session_start", () => allowed.clear());

	pi.on("tool_call", async (event, ctx) => {
		const input = event.input as { command?: unknown; path?: unknown };
		let hits: Hit[] = [];
		if (event.toolName === "bash") {
			const command = String(input.command ?? "");
			hits = checkBash(command, ctx.cwd);
			if (hits.some((h) => h.kind === "push") && pushWasAsked(ctx)) hits = hits.filter((h) => h.kind !== "push");
		} else if (["read", "write", "edit"].includes(event.toolName)) {
			hits = checkPath(event.toolName, String(input.path ?? ""), ctx.cwd);
		}
		hits = hits.filter((h) => !allowed.has(h.kind));
		if (hits.length === 0) return;

		const list = hits.map((h) => `${h.why}:\n  ${clean(h.what)}`).join("\n\n");
		if (!ctx.hasUI) return { block: true, reason: `Permission gate: blocked, nobody is here to approve it. Don't look for another way to do it.\n${list}` };

		const kinds = [...new Set(hits.map((h) => h.kind))];
		const remember = kinds.every((k) => REMEMBER.has(k)) ? `Allow "${kinds.join('", "')}" for this session` : undefined;
		const choice = await ctx.ui.select(`Allow this?\n\n${list}`, ["Allow once", ...(remember ? [remember] : []), "Block"], { blockedKind: "permission" });
		if (remember && choice === remember) for (const k of kinds) allowed.add(k);
		else if (choice !== "Allow once") {
			return { block: true, reason: "The user blocked this. Don't do it another way; ask what they want instead." };
		}
	});
}
