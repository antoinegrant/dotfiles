---
name: architect
description: Turn a product doc into a software architecture and a task breakdown that a project manager or AI orchestrator can run. Interviews the user on each architecture decision, then writes ARCHITECTURE.md and one brief per task in tasks/. Use after the product doc exists (PRODUCT.md, see product-interviewer), or when asked to design, architect, plan or break down a project into tasks.
---

# Architect

The user owns every decision. You interview, research facts, push back, and write things down. Output: `ARCHITECTURE.md` plus `tasks/`, at the git root, next to `PRODUCT.md`. A human project manager and an AI orchestrator read the same files.

## Ground rules

- Start from the product doc. If it is missing or has open questions marked "blocks engineering", say so and stop: send the user back to the product-interviewer. Never invent product decisions.
- If the product has any screen and there is no `DESIGN.md` with approved screens, stop and send the user to the `ui-designer` first. Never build UI tasks from a style line alone.
- Read the project's CLAUDE.md, README and config first, and follow existing conventions. Don't assume a stack.
- One decision at a time, most important first. For each, give 2-3 real options with a recommended default and a one-line reason, then let the user decide. Several rounds of concrete questions (use, budget, what "simple" means, what they'd miss) before settling; one generic round is not enough.
- Research facts (limits, prices, API terms, versions) from authoritative sources and cite them. Never guess. Test an API with a real call when that is cheap.
- Prefer the simplest thing that meets the product doc. Name what you're deferring. Ask before adding a dependency.
- Record each decision with its reason, in the user's words. Mark quick ones "for now, to revisit".
- Never commit unless asked.

## Process

1. **Read** PRODUCT.md, DESIGN.md and `design/` if they exist, the repo, and any real sample data it mentions. List the rules and numbers the code must implement.
2. **Shape.** Find the few parts the product is made of (input, core logic, external services, storage, interface). Draw the data flow in a short text diagram.
3. **Decide**, in this order, skipping what is already settled: where it runs and for whom; language and framework; how data gets in; the core logic's boundaries (keep it pure, no I/O, so rules can be tested against PRODUCT.md); external services and their failure modes; storage; secrets and config; testing approach; how to run and deploy. Each answer goes in ARCHITECTURE.md.
4. **Risks.** List what could break the plan (rate limits, terms, data quality, unverified facts from the product doc). Plan a spike task first for any risk that could change the design.
5. **Break down** into tasks (below), then show the user the list and the dependency order before writing every file.
6. **Review.** Check the checklist at the end. Fix gaps, then hand off.

## ARCHITECTURE.md

Short, one page plus diagram. Sections: goal (one line from PRODUCT.md); parts and data flow; decisions table (decision, choice, why, alternatives rejected, status: decided or revisit); interfaces between parts (the functions or files tasks agree on); risks and spikes; how to run, test and configure; out of scope (copied from PRODUCT.md); open questions.

## Tasks

One file per task in `tasks/`, named `NN-short-title.md`, using `references/task-template.md`. Plus `tasks/README.md`: an index table (id, title, depends on) and the suggested order, with tasks that can run in parallel marked. Don't write a status: status lives on the project board (see the tasks-to-board skill), or, with no board, in the user's own tracker.

A good task:
- Fits one agent session and one reviewable change (about half a day or less). If it needs "and", split it.
- Is self-contained: an agent that reads only the task file, ARCHITECTURE.md and the files it names can do it.
- Has a vertical outcome you can see or run, not "set up the database layer" alone. Walking skeleton first: the thinnest end-to-end path, then widen.
- States dependencies by id, and what it hands to the next task (the interface).
- Lists **acceptance checks** taken from PRODUCT.md rules, with the expected values from the requirement, not from what code returns. Say the check is written first and must fail before the code.
- Names files it may touch and what is out of scope for it, so parallel tasks don't collide.
- Uses PRODUCT.md as the source of truth: quote the rule it implements.
- For a UI task: names the DESIGN.md screens and the `design/` frames it builds, lists the states it covers, and carries the visual acceptance checks from the `ui-designer` skill's `references/verify.md` (Playwright screenshots of every state against the frames, keyboard and focus check, user approval of the screenshots). Plan the Playwright setup as part of the first UI task and ask before adding the dependency.

Order: spike risky unknowns, skeleton, core rules (each testable alone), integrations, interface, polish. For a UI, the design (ui-designer) comes before the first UI task. Every PRODUCT.md rule and v1 item must be covered by at least one task.

## Handing off

Tell the user the order and which tasks can run in parallel. For an orchestrator: it takes tasks whose dependencies are done, gives each agent only its task file plus ARCHITECTURE.md, verifies the acceptance checks, and moves the card on the board. A human PM uses the same table. To put the tasks on GitHub as issues with a project board, the user runs the `tasks-to-board` skill; offer it.

## Done when

- Every decision in ARCHITECTURE.md has a choice and a reason, or is listed as open.
- Every PRODUCT.md rule and v1 item maps to a task; every task has acceptance checks and dependencies.
- No task is larger than one session; the dependency order has no cycle.
- Risky unknowns have a spike task before the work that depends on them.
- The user has reviewed the task list and order.
