/**
 * isSafeCommand: is this shell command read-only? Used by plan-mode.ts while planning.
 *
 * An allowlist: every command on the line must be listed here, and its options must not write a
 * file, send data or run another program. Anything not recognised is refused, so when a useful
 * read-only form is blocked, add it here. Quoted text is only text: `grep 'rm -rf' .` is fine.
 *
 * A guardrail, not a sandbox: a repo's own git config, for example, can still run programs.
 */

import { type Item, parseShell, SUB } from "./shell-parse.ts";

type Check = (args: string[]) => boolean;

const any: Check = () => true;
/** No argument matches. */
const not = (re: RegExp): Check => (args) => !args.some((a) => re.test(a));
/** No argument is one of these long options, or a shortened form of one (--outp for --output). */
const noLong =
	(...options: string[]): Check =>
	(args) =>
		!args.some((a) => {
			const name = a.split("=")[0];
			return name.length > 3 && name.startsWith("--") && options.some((o) => o.startsWith(name));
		});
const all =
	(...checks: Check[]): Check =>
	(args) =>
		checks.every((c) => c(args));

/** Every option must match `flags`, or be in `withValue`, which also takes the next argument. */
function onlyFlags(args: string[], flags: RegExp, withValue: Record<string, RegExp> = {}): boolean {
	for (let i = 0; i < args.length; i++) {
		const a = args[i];
		if (!a.startsWith("-") || a === "-") continue;
		const [name, inline] = a.startsWith("--") && a.includes("=") ? [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)] : [a, undefined];
		if (Object.hasOwn(withValue, name)) {
			if (!withValue[name].test(inline ?? args[++i] ?? "")) return false;
		} else if (!flags.test(a)) return false;
	}
	return true;
}

// ---------------------------------------------------------------------------

/** sed scripts made only of addresses and commands that print, delete or substitute (no w, r, e). */
const SED_RE = String.raw`(?:\\.|\[(?!\^?\])\^?(?:\[:\w+:\]|[^\]\[/\n\\])+\]|[^/\\\[\n])*`;
const SED_SCRIPT = new RegExp(`^(?:[\\s;{}!,$]|[+~]?\\d+|/${SED_RE}/I?|[pPdDqQnNgGhHx=]|s/${SED_RE}/(?:\\\\.|[^/\\\\\\n])*/[gpIi0-9]*)+$`);

const sed: Check = (args) => {
	const scripts: string[] = [];
	const files: string[] = [];
	let quiet = false;
	for (let i = 0; i < args.length; i++) {
		if (/^-[nEr]+$/.test(args[i])) quiet ||= args[i].includes("n");
		else if (args[i] === "-e") scripts.push(args[++i] ?? "");
		else if (args[i].startsWith("-")) return false;
		else files.push(args[i]);
	}
	if (scripts.length === 0) scripts.push(files.shift() ?? "");
	return quiet && scripts.every((s) => SED_SCRIPT.test(s));
};

const text = /^[^@]/; // curl reads a local file when a value starts with @
const curl: Check = (args) =>
	!args.some((a) => a.includes("$")) && // no variables: a URL could carry a secret out
	(!args.includes("--data-urlencode") || args.includes("-G") || args.includes("--get")) &&
	onlyFlags(args, /^(-[sSfLIivgkGN46]+|--(silent|show-error|fail|fail-with-body|location|head|include|verbose|globoff|get|compressed|no-progress-meter|http1\.1|http2|ipv4|ipv6))$/, {
		"-o": /^(\/dev\/null|-)$/,
		"--output": /^(\/dev\/null|-)$/,
		"-X": /^(GET|HEAD)$/,
		"--request": /^(GET|HEAD)$/,
		"-w": /^(?!@)(?!.*%output)/s,
		"--write-out": /^(?!@)(?!.*%output)/s,
		"-H": text,
		"--header": text,
		"-A": text,
		"--user-agent": text,
		"-e": text,
		"-r": text,
		"-m": /^[\d.]+$/,
		"--max-time": /^[\d.]+$/,
		"--connect-timeout": /^[\d.]+$/,
		"--retry": /^\d+$/,
		"--url": text,
		"--data-urlencode": /^[^@]*$/,
	});

const wget: Check = (args) => {
	const toStdout = args.some((a, i) => /^-q?O-$/.test(a) || (/^-q?O$/.test(a) && args[i + 1] === "-"));
	return toStdout && !args.some((a) => a.includes("$")) && onlyFlags(args, /^(-q|-q?O-|--quiet)$/, { "-O": /^-$/, "-qO": /^-$/ });
};

const BRANCH_LIST = /^(-[arvl]+|-vv|--(all|remotes|verbose|list|show-current|merged|no-merged|contains|no-contains|no-color|no-column|ignore-case|points-at)|--(sort|format|color|column|abbrev|merged|no-merged|contains|points-at)=.*)$/;

const git: Check = (argv) => {
	let args = argv;
	while (args[0] === "-C" || args[0] === "--no-pager") args = args.slice(args[0] === "-C" ? 2 : 1);
	const [sub, ...rest] = args;
	switch (sub) {
		case "status": case "log": case "diff": case "show": case "ls-files": case "ls-tree":
		case "rev-parse": case "blame": case "describe": case "shortlog":
			return noLong("--output", "--ext-diff")(rest);
		case "grep":
			return all(noLong("--open-files-in-pager", "--ext-grep"), not(/^-[a-zA-Z]*O/))(rest);
		case "branch": {
			// A bare name creates a branch; with these options it's a pattern or commit to filter by.
			const filters = rest.some((a) => /^(-l|--list|--(no-)?(merged|contains)|--points-at)$/.test(a));
			return rest.every((a) => (a.startsWith("-") ? BRANCH_LIST.test(a) : filters));
		}
		case "remote":
			return rest.every((a) => /^(-v|--verbose)$/.test(a)) || ((rest[0] === "show" || rest[0] === "get-url") && rest.slice(1).every((a) => /^([^-]|-n$|--all$|--push$)/.test(a)));
		case "config":
			return rest.some((a) => /^--get(-all|-regexp)?$/.test(a)) && rest.every((a) => /^([^-]|--(get|get-all|get-regexp|global|local|system|show-origin|show-scope|null|type=\w+)$)/.test(a));
		default:
			return false;
	}
};

const npm: Check = ([sub, ...rest]) => /^(list|ls|view|info|search|outdated|audit)$/.test(sub ?? "") && !(sub === "audit" && rest.some((a) => /^(fix|signatures)$/.test(a)));

const nix: Check = (args) => {
	const [sub, action] = args.filter((a) => !a.startsWith("-"));
	const known = sub === "eval" || sub === "search" || (sub === "flake" && (action === "show" || action === "metadata"));
	return known && onlyFlags(args, /^--(raw|json|impure|no-write-lock-file|all-systems|legacy|offline|refresh)$/, { "--expr": /^/, "--apply": /^/, "-f": /^/, "--file": /^/ });
};

const chezmoi: Check = (args) =>
	/^(diff|managed|cat|data|status|source-path|target-path)$/.test(args[0] ?? "") &&
	onlyFlags(args, /^(--no-pager|--reverse|--recursive|-r)$/, { "--format": /^\w+$/, "-f": /^\w+$/, "--include": /^[\w,]+$/, "-i": /^[\w,]+$/, "--exclude": /^[\w,]+$/, "-x": /^[\w,]+$/, "--path-style": /^[\w-]+$/, "-p": /^[\w-]+$/ });

const pager = all(not(/^(\+|-[a-zA-Z]*[oOk])/), noLong("--log-file", "--LOG-FILE", "--lesskey-file", "--lesskey-src", "--lesskey-content"));
const version: Check = (args) => args.length === 1 && args[0] === "--version";

const COMMANDS = new Map<string, Check>([
	...["cd", "cat", "head", "tail", "grep", "ls", "eza", "pwd", "echo", "printf", "wc", "diff", "stat", "du", "df", "which", "whereis", "type", "uname", "whoami", "id", "uptime", "ps", "basename", "dirname", "realpath", "readlink"].map((c): [string, Check] => [c, any]),
	["less", pager],
	["more", pager],
	["find", not(/^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/)],
	["fd", all(not(/^-[a-zA-Z]*[xX]/), noLong("--exec", "--exec-batch"))],
	["rg", noLong("--pre", "--hostname-bin")],
	["bat", (args) => args[0] !== "cache" && noLong("--pager")(args)],
	["sort", all(not(/^-[a-zA-Z]*o/), noLong("--output", "--compress-program"))],
	["uniq", (args) => args.filter((a) => a === "-" || !a.startsWith("-")).length <= 1], // a second name is the output file
	["tree", not(/^-[a-zA-Z]*[oR]/)],
	["file", all(not(/^-[a-zA-Z]*C/), noLong("--compile"))],
	["date", all(not(/^-[a-zA-Z]*s/), noLong("--set"))],
	["jq", not(/\$ENV|(^|[^.\w"])env\b/)], // env and $ENV print secrets
	["sed", sed],
	["curl", curl],
	["wget", wget],
	["git", git],
	["npm", npm],
	["nix", nix],
	["chezmoi", chezmoi],
	["node", version],
	["python", version],
	["python3", version],
]);

/** Commands where an option could be hidden in braces: `find . -{delete,print}`. */
const BRACES_ARE_TEXT = new Set(["echo", "printf", "grep", "jq", "sed"]);

function safe(items: Item[]): boolean {
	return (
		items.length > 0 &&
		items.every((item) => {
			if ("group" in item) return safe(item.group);
			const [name, ...args] = item.words;
			if (item.subs.length > 0 || item.words.some((w) => w.includes(SUB))) return false; // $(…), backticks, <(…)
			// Only reading, and discarding output (2>/dev/null, 2>&1).
			const redirsOk = item.redirs.every(({ op, target }) => {
				if (op === "<" || op === "<<<") return !/\/dev\/(tcp|udp)\b/.test(target);
				if (op === ">&" || op === "<&") return /^(\d+|-)$/.test(target);
				return op !== "<>" && target === "/dev/null";
			});
			if (!redirsOk || name === undefined) return false;
			if (!BRACES_ARE_TEXT.has(name) && args.some((a) => /^[-{].*\{?.*,.*\}/.test(a) && /\{[^}]*,/.test(a) && !a.includes("="))) return false;
			return COMMANDS.get(name)?.(args) ?? false;
		})
	);
}

export const isSafeCommand = (command: string): boolean => safe(parseShell(command));
