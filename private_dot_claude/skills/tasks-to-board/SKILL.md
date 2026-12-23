---
name: tasks-to-board
description: Turn a project's tasks/NN-*.md briefs (from the architect skill) into GitHub issues and a GitHub Project board with milestones and a Review column. Use only when asked to put tasks on GitHub, create issues from the tasks, or set up a project board. Creates things on GitHub, so ask first.
disable-model-invocation: true
---

# Tasks to board

Run after the architect skill has written `tasks/`. Result: one issue per task, milestones, labels, and a project board that becomes the only place status lives. The task files stay the source of truth the agent reads; the issues link to them.

Script: `scripts/board.py` in this skill's folder (stdlib Python, `gh` only). It is idempotent: it matches issues by title and never overwrites a card's status on a rerun. Run `--dry-run` first.

## Ground rules
- Creating a repo, issues or a project is visible and hard to undo: show the plan and get a yes before the first write. Never merge or commit without being asked.
- Never put secrets or the user's private data in an issue body. Bodies only copy goal, size, dependencies and acceptance checks from the task file.
- Work from the git root. PRs and issues share one number sequence, so if a PR already exists the first issue is not #1. Always use the mapping the script prints, never assume issue = task id + 1.

## Steps
1. **Check the ground.**
   - `tasks/NN-*.md` exist, each with `**Depends on:**` (ids or none) and an acceptance checks section.
   - `gh auth status` shows scopes `repo` and `project`. If `project` is missing, run `gh auth refresh -h github.com -s project` in the background with its output in a file, give the user the one-time code and `https://github.com/login/device`, and wait for them to approve. There is no tty, so never run it in the foreground.
   - A GitHub remote and a first commit on `main`. If there is no remote, offer `gh repo create <owner>/<name> --private --source . --remote origin`, and push only `main`. If task work is already committed on `main`, put it on a branch and reset local `main` to the docs-only first commit so a PR has a base; ask before doing that.
2. **Decide with the user** (ask, recommended first): how issues group into milestones (suggest by dependency layers, e.g. Foundation, Story, Suggestions, Finish) and one label per task (spike, logic, ui, server, scaffold); which tasks are already done; project title (default: repo name). Defaults: issue body links to the task file, dependencies as "Blocked by #n" in the body, Status columns Todo / In Progress / Review / Done.
3. **Write the plan** to a temp file, outside the repo: `{"repo": "owner/name", "project_title": "...", "done": [1], "tasks": {"1": {"milestone": "...", "label": "..."}}}`. Show it.
4. `python3 <skill dir>/scripts/board.py issues PLAN --dry-run`, then without `--dry-run` after approval. It prints the task id to issue number map.
5. `python3 <skill dir>/scripts/board.py project PLAN`. It creates or finds the project, links the repo, adds the Review option to Status, adds every issue, and sets Todo or Done.
6. **Make the board the status source** in one PR on a branch such as `board-as-status-source`: in `tasks/README.md` replace the status column with an issue column from the mapping and link the board; delete the `**Status:**` line in each task file; add to the definition of done "one branch and one PR per task, body says `Closes #n`". Open the PR; do not merge unless asked.
7. **Tell the user what the CLI cannot do:** a Board layout view and workflow automations (move to Done on close, to In Progress on PR open) are web-UI only (project Settings, Workflows). Give the project URL.

## Done when
- Every task has one issue with milestone, label and dependencies; done tasks are closed.
- The project lists them all with the right status, and a rerun of both subcommands changes nothing.
- The status-source PR is open; the user knows the two UI-only steps.
