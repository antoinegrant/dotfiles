/**
 * A small shell parser, shared by permission-gate.ts and lib/read-only.ts: enough to find every
 * command a line would run, ignoring quoted text and heredoc bodies that are only data. It
 * never runs anything. Not an extension: Pi only loads extensions/*.ts and extensions/*\/index.ts.
 */

export interface Cmd {
	words: string[];
	/** Commands inside $(…), backticks and <(…) of this command. */
	subs: Item[][];
	/** Redirect targets, with their operator. */
	redirs: { op: string; target: string }[];
	heredoc: string;
	/** Operator before this command: "|", "&&", ";"… */
	before: string;
}
export type Item = Cmd | { group: Item[]; before: string };

export const SUB = "\x01"; // stands for the output of a substitution, which we can't know
export const MKTEMP = "/tmp/mktemp-dir";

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
			} else if (two === "$'") {
				word = (word ?? "") + this.ansiC();
			} else if (two === '$"') {
				this.i++; // $"…" is a normal quoted string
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
				// The delimiter is one word, maybe partly quoted (<<E"OF" ends at EOF).
				const m = /^[ \t]*((?:'[^'\n]*'|"[^"\n]*"|\\.|[^\s;|&<>()'"\\])+)/.exec(s.slice(this.i));
				// With a $ in it we can't be sure where it ends: read the body as commands instead.
				if (m && !m[1].includes("$")) {
					this.i += m[0].length;
					const end = m[1].replace(/'([^']*)'|"([^"]*)"|\\(.)/g, (_, a, b, c) => a ?? b ?? c);
					this.pending.push({ cmd: cur(), end, strip, raw: end !== m[1] });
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

	/** $'…', where \\x2d, \\055 and the like are characters. */
	private ansiC(): string {
		const m = /^\$'((?:\\[\s\S]|[^'\\])*)'?/.exec(this.s.slice(this.i))!;
		this.i += m[0].length;
		const named: Record<string, string> = { n: "\n", t: "\t", r: "\r", a: "", b: "", e: "", E: "", f: "", v: "" };
		return m[1].replace(/\\(?:x([0-9a-fA-F]{1,2})|u([0-9a-fA-F]{1,4})|U([0-9a-fA-F]{1,8})|([0-7]{1,3})|([\s\S]))/g, (_, x, u, U, o, c) => {
			const hex = x ?? u ?? U;
			if (hex) return String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff));
			return o ? String.fromCharCode(parseInt(o, 8)) : (named[c] ?? c);
		});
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

/** Every command in `command`, in order. */
export const parseShell = (command: string): Item[] => new Parser(command).list();
