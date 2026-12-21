/**
 * What /learn may commit: small edits to existing rules, skills and prompts, nothing else. Run with `dot test`.
 * Each case runs the real learn.mjs against a throwaway repo; no network, and your own repo isn't touched.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../private_dot_claude/skills/learn/scripts/learn.mjs", import.meta.url));
const RULES = "private_dot_claude/CLAUDE.md";
const SKILL = "private_dot_claude/skills/research/SKILL.md";
const PI_SKILL = "private_dot_pi/agent/skills/other/SKILL.md";
const PROMPT = "private_dot_pi/agent/prompts/review.md";
const FILES = [RULES, SKILL, PI_SKILL, PROMPT, "README.md", "MANUAL.md", "justfile", "private_dot_claude/skills/research/notes.md",
	"private_dot_claude/skills/learn/SKILL.md", "private_dot_pi/agent/prompts/learn.md", "private_dot_pi/agent/extensions/gate.ts"];

/** Opens a learn run, lets `edit` change the worktree, then runs `finish`. */
function finish(edit: (worktree: string, git: (...args: string[]) => string, run: (command: string) => { stdout: string }) => void) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "learn-test-"));
	try {
		const repo = path.join(dir, "repo"), worktree = path.join(dir, "worktree"), state = path.join(dir, "state.json");
		const env = { ...process.env, LEARN_CONFIG_REPO: repo, LEARN_WORKTREE: worktree, LEARN_STATE: state, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
		const gitIn = (cwd: string) => (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, env, encoding: "utf8", stdio: "pipe" }).trim();
		for (const file of FILES) {
			fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
			fs.writeFileSync(path.join(repo, file), `---\ndescription: About ${file}\n---\nIts own text, so git can't mistake one file for another.\n`);
		}
		const git = gitIn(repo);
		git("init", "-q", "-b", "main");
		git("add", "-A");
		git("commit", "-q", "-m", "start");
		fs.writeFileSync(state, JSON.stringify({ lastRun: null, seen: {}, pending: [{ url: "https://example.com/post" }], branch: null }));
		const run = (command: string) => spawnSync(process.execPath, [SCRIPT, command], { env, input: "learn: test\n", encoding: "utf8" });
		const opened = run("branch");
		assert.equal(opened.status, 0, opened.stderr);
		edit(worktree, gitIn(worktree), run);
		const { status, stderr } = run("finish");
		const committed = git("log", "--all", "--not", "main", "--name-only", "--format=").split("\n").filter(Boolean);
		return { status, stderr, committed, editable: JSON.parse(opened.stdout).editable, worktreeKept: fs.existsSync(worktree) };
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
}
const append = (...files: string[]) => (worktree: string) => files.forEach((file) => fs.appendFileSync(path.join(worktree, file), "One more line.\n"));

for (const file of [RULES, SKILL, PI_SKILL, PROMPT])
	test(`commits an edit to ${file}`, () => {
		const { status, stderr, committed } = finish(append(file));
		assert.equal(status, 0, stderr);
		assert.deepEqual(committed, [file]);
	});

test("finishes without a commit when nothing changed", () => {
	const { status, stderr, committed } = finish(() => {});
	assert.equal(status, 0, stderr);
	assert.deepEqual(committed, []);
});

test("branch lists the files that may be edited, with their descriptions", () => {
	const { editable } = finish(() => {});
	assert.deepEqual(editable.map((e: { file: string }) => e.file).sort(), [RULES, SKILL, PI_SKILL, PROMPT].sort());
	assert.equal(editable.find((e: { file: string }) => e.file === SKILL).description, `About ${SKILL}`);
});

test("diff shows the edits so far", () => {
	let shown = "";
	finish((worktree, _git, run) => { append(RULES)(worktree); shown = run("diff").stdout; });
	assert.match(shown, /^\+One more line\.$/m);
});

const REFUSED: [string, (worktree: string, git: (...args: string[]) => string) => void][] = [
	["README.md", append("README.md")],
	["MANUAL.md", append("MANUAL.md")],
	["an allowed file together with README.md", append(RULES, "README.md")],
	["another Markdown file in a skill folder", append("private_dot_claude/skills/research/notes.md")],
	["the learn skill itself", append("private_dot_claude/skills/learn/SKILL.md")],
	["the learn prompt", append("private_dot_pi/agent/prompts/learn.md")],
	["an extension", append("private_dot_pi/agent/extensions/gate.ts")],
	["the justfile", append("justfile")],
	["a new skill", (w) => { fs.mkdirSync(path.join(w, "private_dot_claude/skills/new")); fs.writeFileSync(path.join(w, "private_dot_claude/skills/new/SKILL.md"), "x\n"); }],
	["a new prompt", (w) => fs.writeFileSync(path.join(w, "private_dot_pi/agent/prompts/new.md"), "x\n")],
	["a deleted skill", (w) => fs.rmSync(path.join(w, SKILL))],
	["README.md moved over a prompt", (w) => fs.renameSync(path.join(w, "README.md"), path.join(w, PROMPT))],
	["the rules replaced by a link", (w) => { fs.rmSync(path.join(w, RULES)); fs.symlinkSync("/etc/hosts", path.join(w, RULES)); }],
	["a commit made before finish", (w, git) => { append("README.md")(w); git("commit", "-qam", "sneaky"); append(RULES)(w); }],
];
for (const [what, edit] of REFUSED)
	test(`refuses ${what}`, () => {
		const { status, stderr, committed, worktreeKept } = finish(edit);
		assert.equal(status, 1);
		assert.match(stderr, /refusing to commit/);
		assert.ok(!committed.includes(RULES), "nothing of this run is committed");
		assert.ok(worktreeKept, "the edits stay, so they can be fixed");
	});
