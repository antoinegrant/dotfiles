---
name: research
description: 'Start, decide or revisit a research topic: in the current project''s research/ folder, or in ~/Development/research when not in a project. Use for "/research <subject>", "/research decide <slug>", "/research revisit", or when the user asks to research, compare options for, or record a decision about a subject.'
---

# Research

The shared tooling lives in `~/Development/research` (`$HUB`): its `CLAUDE.md` (conventions,
read it first) and `templates/`. Today's date comes from the environment.

**Where the research goes (`$R`):**
- Session inside a project (cwd within `~/Development/Projects/<name>`): `$R` is
  `<project root>/research/`. Use the project's README/CLAUDE.md as context for constraints.
  If `$R` doesn't exist, create it with `README.md` (copy of `$HUB/README.md`'s "Topics" table
  only, titled "<project> research"), `avoid.md` (copy of `$HUB/avoid.md`) and `topics/`.
  Tell the user you created it.
- Anywhere else: `$R` is `$HUB`, for subjects with no project yet (or never).

Paths below (`topics/`, `avoid.md`, README Topics table) are relative to `$R`; templates always
come from `$HUB/templates/`. Topic links to templates or `avoid.md` stay relative within `$R`.

If a project topic is later moved to a new project (a hub topic that became a project),
move the folder with `git mv`/`mv`, move its `avoid.md` rows, and update both indexes.

**Tools vary by harness** (Claude Code, Pi, …). Where a step names a tool you don't have,
use its fallback:
- Asking questions: a question tool if available (e.g. AskUserQuestion), otherwise ask in
  chat in one numbered message with proposed defaults, and wait for the answer.
- Web search: the harness's search tool or a search skill; otherwise fetch known primary
  sources (docs, changelogs, repos) directly. If you can't reach the web at all, say so,
  fill only what the user or local files provide, and mark unverified cells *(unverified)*.
- Deep research: see step 4.

Pick the mode from the arguments:

## `/research <subject>` — new topic
1. Check `topics/` and `avoid.md` for an existing topic or rejected option on the same subject;
   if one exists, show it and ask whether to continue it, supersede it, or start fresh.
2. **Interview the user before researching**, in as many rounds as it takes (offer sensible
   defaults). Cover: the question being decided; how they'll actually use the result (concrete
   tasks); budget and how they pay today; what they'd build or change; what they'd miss from
   their current solution; time they'll invest; must-haves; criteria with weights; candidates
   they have in mind. When an answer is vague ("I like X's extensibility"), ask what it means
   concretely before scoring. Record the answers in Context & constraints.
   Whenever the user later states a new preference, ask follow-up questions and re-score;
   don't jump to recording a decision.
3. Create `topics/YYYY-MM-<slug>/README.md` from `$HUB/templates/topic.md`; fill frontmatter
   (`status: exploring`, `created`), Question, Context & constraints, Criteria.
4. Research: find the realistic candidates (include the user's, add any widely used one they missed,
   usually 2–5 total). Prefer official docs, changelogs, repos. Record versions.
   - **Small subject** (≤3 options, well documented, a few searches settle it): use web search directly.
   - **Large subject** (4+ options, a broad or unfamiliar field, or evidence spread over many
     sources): invoke the `anthropic-skills:deep-research` skill. It spawns several subagents and
     costs far more, so say in one line which path you're taking and why before starting. Give it the
     question, constraints, weighted criteria and candidate list, and ask for findings per option
     per criterion with cited sources and versions. Then map its report into Options, Comparison
     and Sources; save the full report as `assets/deep-research.md` and link it from Sources.
     **Fallback** if that skill isn't available: use a subagent/parallel-task tool if the
     harness has one (one task per option, same brief); otherwise research the options one at a
     time yourself, writing findings to `assets/deep-research.md` after each option so nothing
     is lost, then map them in the same way.
   - If unsure which applies, ask the user.
5. **Eliminate:** drop any option that fails a must-have. List it under "Eliminated early" in
   Options with the failed must-have and a source, and add it to Rejected / patterns to avoid.
   Research only the remaining finalists in depth.
6. Fill Options and Comparison for the finalists, citing `[n]` in every cell, and Sources with
   access dates. Score each cell 1–5 and compute weighted totals.
7. **Sensitivity check:** see whether the winner changes if any single weight moves by ±1, or if
   the closest-scored criterion flips. Write the result in the "Robustness" line under Comparison
   (e.g. "Winner holds unless Cost weight ≥3").
8. **Pre-mortem** for the recommended option: assume it failed in a year; list the 2–3 most likely
   reasons. Put them in Why → "What would change this answer" as draft text for the user, and
   any that need checking under Open questions.
   Set `status: comparing`.
9. Add the topic to the README Topics table (Decision `—`).
10. Reply with: the comparison in short, your recommendation, the main trade-off, the
    sensitivity result and the top pre-mortem risk, and ask the user to decide. Don't fill Decision.

## `/research decide <slug> [choice]`
1. Read the topic. If no choice was given, ask which option and anything to add to Why.
2. Fill Decision, Why (reasoning, trade-offs accepted, what would change the answer) and
   Rejected / patterns to avoid (each with a concrete revisit trigger; ask if unclear).
3. Frontmatter: `status: decided`, `decided:` today, `revisit:` (date or trigger).
4. Append each rejected row to `avoid.md` (status `avoid`, topic link) and update the README row.

## `/research revisit`
1. List topics whose `revisit` date is past, and those with a trigger.
2. List `avoid.md` rows with status `avoid` and their triggers.
3. For triggers that can be checked (a release, a version, a feature landing), check quickly
   with a web search and say which look met.
4. Report a short table; offer to open a new superseding topic for any the user wants to reconsider.
   Mark rows `revisited` only after the user confirms.
   From `$HUB` (not in a project), also scan `~/Development/Projects/*/research/` and report
   their due items in a separate section.
