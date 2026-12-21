/**
 * plan-mode: plan in Pi, review the plan in plannotator-tui.
 *
 * - /plan, Ctrl+Alt+P or `pi --plan` toggles plan mode (status bar: ⏸ plan).
 * - While planning, edit/write only reach the plan file and bash is limited to read-only
 *   commands (lib/read-only.ts; a guardrail, not a sandbox). Outside plan mode, permission-gate.ts
 *   asks before critical commands.
 * - The plan file is PLAN-<short-title>.md at the git root, else in ~/Development (ignored by
 *   git globally). It stays through implementation: on approval Pi is told to delete it once
 *   the work is done and verified. Fallback: starting a new plan deletes the previous plan
 *   file, only if plan mode created it.
 * - submit_plan opens `plannotator-tui <plan> --gate` in Pi's terminal. Approve → plan mode
 *   off, Pi waits for "go". Send notes → Pi revises and resubmits. Quit → Pi asks.
 * - Models: turning plan mode on switches to PLAN_MODEL; approving switches to BUILD_MODEL, and
 *   turning it off without approval returns to the model from before plan mode. Both only if
 *   the session is still on PLAN_MODEL (a model picked by hand while planning is kept).
 *   Decided in ~/Development/research/topics/2026-12-pi-plan-build-model-routing/.
 *
 * Based on Pi 1.10.0's examples/extensions/plan-mode (tool switching, state,
 * context filtering). Reuses runInPlace from the plannotator-tui link (same folder).
 * Design: ~/Development/research/topics/2026-12-pi-plan-review-tui/.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type { TextContent } from "@earendil-works/pi-ai";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Key } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { isSafeCommand } from "./lib/read-only.ts";
import { type Ran, ranNotice, runInPlace } from "./plannotator-tui.ts";

const SUBMIT_TOOL = "submit_plan";
// Plan mode on → PLAN_MODEL; plan approved → BUILD_MODEL (only if still on PLAN_MODEL).
// Revisit with /session cost per model.
const PLAN_MODEL = { provider: "anthropic", id: "claude-opus-5-5" };
const BUILD_MODEL = { provider: "anthropic", id: "claude-sonnet-5-5" };
const PLAN_NAME = /^PLAN-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const CONTEXT_TAG = "[PLAN MODE ACTIVE]";

// ---------------------------------------------------------------------------
// Plan folder and files

/** Git root of cwd, else ~/Development. */
export function planFolder(cwd: string): string {
	try {
		const root = execFileSync("git", ["-C", cwd, "rev-parse", "--show-toplevel"], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
		if (root) return fs.realpathSync(root);
	} catch {}
	return path.join(os.homedir(), "Development");
}

function resolveIn(cwd: string, p: string): string {
	const expanded = p === "~" ? os.homedir() : p.startsWith("~/") ? path.join(os.homedir(), p.slice(2)) : p;
	const abs = path.resolve(cwd, expanded);
	try {
		return path.join(fs.realpathSync(path.dirname(abs)), path.basename(abs));
	} catch {
		return abs;
	}
}

/** A path plan mode may write: PLAN-<short-title>.md directly in the plan folder. */
export function isPlanPath(file: string, folder: string): boolean {
	return path.dirname(file) === folder && PLAN_NAME.test(path.basename(file));
}

interface PlanState {
	enabled: boolean;
	toolsBefore?: string[];
	planFile?: string;
	planFileCreated?: boolean;
	/** Model before plan mode turned on, restored when it's turned off without approval. */
	modelBefore?: { provider: string; id: string };
}

interface GateResult {
	decision?: "approved" | "annotated" | "dismissed";
	feedback?: string;
}

// ---------------------------------------------------------------------------

export default function planMode(pi: ExtensionAPI): void {
	let state: PlanState = { enabled: false };

	pi.registerFlag("plan", { description: "Start in plan mode (review with plannotator-tui)", type: "boolean", default: false });

	const persist = () => pi.appendEntry("plan-mode", state);

	const updateStatus = (ctx: ExtensionContext) => {
		ctx.ui.setStatus("plan-mode", state.enabled ? ctx.ui.theme.fg("warning", "⏸ plan") : undefined);
	};

	const enableTools = () => {
		if (state.toolsBefore === undefined) state.toolsBefore = pi.getActiveTools().filter((t) => t !== SUBMIT_TOOL);
		pi.setActiveTools([...new Set([...state.toolsBefore, SUBMIT_TOOL])]);
	};

	const restoreTools = () => {
		pi.setActiveTools(state.toolsBefore ?? pi.getActiveTools().filter((t) => t !== SUBMIT_TOOL));
		state.toolsBefore = undefined;
	};

	const isModel = (ctx: ExtensionContext, m: { provider: string; id: string }) =>
		ctx.model?.provider === m.provider && ctx.model?.id === m.id;

	const switchModel = async (ctx: ExtensionContext, m: { provider: string; id: string }) => {
		if (isModel(ctx, m)) return;
		const model = ctx.modelRegistry.find(m.provider, m.id);
		if (!model || !(await pi.setModel(model))) {
			ctx.ui.notify(`Plan mode: couldn't switch to ${m.provider}/${m.id}; kept the current model.`, "warning");
		}
	};

	let modelQueue: Promise<void> = Promise.resolve();
	const queueModel = (fn: () => Promise<void>) => (modelQueue = modelQueue.then(fn, fn));

	const enterPlanModel = async (ctx: ExtensionContext) => {
		if (ctx.model && !isModel(ctx, PLAN_MODEL)) state.modelBefore = { provider: ctx.model.provider, id: ctx.model.id };
		await switchModel(ctx, PLAN_MODEL);
	};

	/** Leave the plan model (if still on it) for `to`; a model picked by hand is kept. */
	const leavePlanModel = async (ctx: ExtensionContext, to?: { provider: string; id: string }) => {
		if (to && isModel(ctx, PLAN_MODEL)) await switchModel(ctx, to);
		state.modelBefore = undefined;
	};

	/** `afterOff`: model to use when turning off (default: the one from before plan mode). */
	const setPlanMode = async (
		ctx: ExtensionContext,
		on: boolean,
		quiet = false,
		afterOff?: { provider: string; id: string },
	) => {
		// Set the state before awaiting the model switch, so a quick second toggle sees it.
		const was = state.enabled;
		state.enabled = on;
		// Model switches run one after another, so a quick on/off ends on the right model.
		if (on && !was) await queueModel(() => enterPlanModel(ctx));
		if (!on && was) await queueModel(() => leavePlanModel(ctx, afterOff ?? state.modelBefore));
		if (on) enableTools();
		else restoreTools();
		if (!quiet) ctx.ui.notify(on ? "Plan mode on: read-only except the plan file." : "Plan mode off: full access restored.");
		updateStatus(ctx);
		persist();
	};

	pi.registerCommand("plan", {
		description: "Toggle plan mode (review with plannotator-tui)",
		handler: async (_args, ctx) => setPlanMode(ctx, !state.enabled),
	});

	pi.registerShortcut(Key.ctrlAlt("p"), {
		description: "Toggle plan mode",
		handler: async (ctx) => setPlanMode(ctx, !state.enabled),
	});

	// Guard writes and bash while planning.
	pi.on("tool_call", async (event, ctx) => {
		if (!state.enabled) return;

		if (event.toolName === "edit" || event.toolName === "write") {
			const folder = planFolder(ctx.cwd);
			const file = resolveIn(ctx.cwd, String((event.input as { path?: unknown }).path ?? ""));
			if (!isPlanPath(file, folder)) {
				return {
					block: true,
					reason: `Plan mode: only the plan file can be written, as ${folder}/PLAN-<short-title>.md (kebab case). Blocked: ${file}`,
				};
			}
			if (file !== state.planFile) {
				// A new plan replaces the previous one; delete it only if plan mode created it.
				if (state.planFile && state.planFileCreated) fs.rmSync(state.planFile, { force: true });
				state.planFile = file;
				state.planFileCreated = !fs.existsSync(file);
				persist();
			}
			return;
		}

		if (event.toolName === "bash") {
			const command = String((event.input as { command?: unknown }).command ?? "");
			if (!isSafeCommand(command)) {
				return {
					block: true,
					reason: `Plan mode: only known read-only commands run while planning, with no $(...) and no writing to files. Use /plan to leave plan mode first.\nCommand: ${command}`,
				};
			}
		}
	});

	pi.registerTool({
		name: SUBMIT_TOOL,
		label: "Submit plan",
		description:
			"Open the plan file in plannotator-tui for the user to review. Only in plan mode. Blocks until the user decides, then returns the decision: approved (plan mode ends; wait for the user to say go), annotated (their notes: revise the same file and submit again), or dismissed.",
		promptSnippet: "Submit the plan file for review in plannotator-tui (plan mode only)",
		defaultActive: false,
		executionMode: "sequential",
		parameters: Type.Object({
			path: Type.String({ description: "The plan file, PLAN-<short-title>.md in the plan folder" }),
		}),
		async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
			if (!state.enabled) throw new Error("not in plan mode");
			if (!ctx.hasUI || ctx.mode !== "tui") throw new Error("plannotator-tui needs Pi's terminal UI");
			const folder = planFolder(ctx.cwd);
			const file = resolveIn(ctx.cwd, params.path);
			if (!isPlanPath(file, folder) || !fs.existsSync(file)) {
				throw new Error(`no plan file at ${file}; write ${folder}/PLAN-<short-title>.md first`);
			}

			const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-plan-"));
			const resultFile = path.join(dir, "decision.json");
			const bin = process.env.PLANNOTATOR_TUI_BIN?.trim() || "plannotator-tui";
			// Not linked to this session (no PLANNOTATOR_TUI_PI_PID): the decision comes back
			// through the result file only, so it doesn't also arrive as a user message.
			const env = { ...process.env };
			delete env.PLANNOTATOR_TUI_PI_PID;
			let ran: Ran;
			let result: GateResult = {};
			try {
				ran = await ctx.ui.custom<Ran>(async (tui, _theme, _keybindings, done) => {
					done(await runInPlace(tui, bin, [file, "--gate", "--json", "--result-file", resultFile], folder, env));
					return { render: () => [], invalidate() {} };
				});
				if (fs.existsSync(resultFile)) result = JSON.parse(fs.readFileSync(resultFile, "utf8"));
			} finally {
				fs.rmSync(dir, { recursive: true, force: true });
			}

			const notes = result.feedback?.trim();
			if (result.decision === "approved") {
				await setPlanMode(ctx, false, true, BUILD_MODEL);
				ctx.ui.notify(`Plan approved. Plan mode off, now on ${ctx.model?.id ?? "the current model"}; say go to implement.`);
				return {
					content: [
						{
							type: "text",
							text:
								`The user approved the plan (${file}). Plan mode is off and full tool access is back.\n` +
								"Do NOT start implementing: end your turn now and wait for the user to say go.\n" +
								`Keep the plan file during implementation. Once every step is done and verified, delete it (${file}) and say so.` +
								(notes ? `\n\nNotes that came with the approval, for implementation:\n${notes}` : ""),
						},
					],
					details: { decision: "approved", file },
				};
			}
			if (result.decision === "annotated") {
				return {
					content: [
						{
							type: "text",
							text: `The user sent feedback on ${file}. Address all of it with targeted edits to the same file (keep the title), then call ${SUBMIT_TOOL} again.\n\n${notes ?? "(no text)"}`,
						},
					],
					details: { decision: "annotated", file },
				};
			}
			const notice = ranNotice(bin, ran);
			return {
				content: [
					{
						type: "text",
						text: notice
							? `The review didn't run: ${notice}`
							: "The user closed the review without a decision. Ask them what they want to do next.",
					},
				],
				details: { decision: "dismissed", file },
			};
		},
	});

	// Planning instructions at each user prompt.
	pi.on("before_agent_start", async (event, ctx) => {
		if (event.messageType !== "user" || !state.enabled) return;
		const folder = planFolder(ctx.cwd);
		return {
			message: {
				customType: "plan-mode-context",
				display: false,
				content: `${CONTEXT_TAG}
You are in plan mode: explore and plan, don't change anything.
- Only the plan file can be written: ${folder}/PLAN-<short-title>.md (kebab case, e.g. PLAN-add-rate-limit.md).${state.planFile ? ` The current plan is ${state.planFile}; keep revising it unless this is a new plan.` : ""}
- Bash runs read-only commands only.
- Ask questions only the user can answer, with the question tool.
- The plan has: Context, Approach, Files to modify, Reuse, Steps (checklist), Verification. Keep it short.
- When it's ready, call ${SUBMIT_TOOL} with its path and wait for the decision.`,
			},
		};
	});

	// Drop stale planning instructions once plan mode is off.
	pi.on("context", async (event) => {
		if (state.enabled) return;
		return {
			messages: event.messages.filter((m) => {
				const msg = m as AgentMessage & { customType?: string };
				if (msg.customType === "plan-mode-context") return false;
				if (msg.role !== "user") return true;
				const content = msg.content;
				if (typeof content === "string") return !content.includes(CONTEXT_TAG);
				if (Array.isArray(content)) {
					return !content.some((c) => c.type === "text" && (c as TextContent).text?.includes(CONTEXT_TAG));
				}
				return true;
			}),
		};
	});

	pi.on("session_start", async (_event, ctx) => {
		const saved = ctx.sessionManager
			.getEntries()
			.filter((e: { type: string; customType?: string }) => e.type === "custom" && e.customType === "plan-mode")
			.pop() as { data?: PlanState } | undefined;
		if (saved?.data) state = { ...saved.data };
		if (pi.getFlag("plan") === true) {
			if (!state.enabled) await enterPlanModel(ctx);
			state.enabled = true;
		}
		if (state.enabled) enableTools();
		updateStatus(ctx);
	});
}
