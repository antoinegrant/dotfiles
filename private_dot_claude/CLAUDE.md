# Global rules

Applies to every project, in Claude Code (~/.claude/CLAUDE.md) and Pi (~/.pi/agent/AGENTS.md,
a symlink to the same file). Project-specific rules (stack, commands, style) belong in that
project's own CLAUDE.md or AGENTS.md, not here.

## This machine
- macOS, Apple Silicon. System and tools are declared in nix-darwin; dotfiles
  are managed by chezmoi. Repo: ~/.local/share/chezmoi (`dot` = its justfile).
- Don't install tools imperatively (`brew install`, `npm -g`, `pip install`,
  `nix profile add`). Use the project's own tooling (nix shell, devenv, uv,
  lockfiles), or propose adding the tool: CLI in nixpkgs → nix/modules/packages.nix;
  CLI not in nixpkgs → a pinned nix/pkgs/<name>.nix if it must stay in step with
  something else (e.g. plannotator-tui and its Pi link), else the maker's Homebrew
  tap as a flake input; apps → homebrew.nix. Then `dot apply`.
- Don't edit chezmoi-managed files in ~ directly: edit the source in the repo,
  then `chezmoi apply`; or edit, then `chezmoi re-add`. `chezmoi managed`
  lists them. Machine-only settings go in ~/.zshrc.local / ~/.ssh/config.local.
  Global skills (Claude Code and Pi both load them) go in private_dot_claude/skills/<name>/SKILL.md;
  leave ~/.claude/skills/synced alone (claude.ai syncs it).
- The agent has no tty for sudo, so when I ask you to run `dot apply` / `dot update` /
  `dot rebuild`, do it yourself: run any non-sudo part (e.g. `nix flake update`),
  `darwin-rebuild build --flake <repo>/nix#<host>` as me, then activate the result as
  root via `osascript -e 'do shell script "nix-env -p /nix/var/nix/profiles/system
  --set <path> && <path>/activate" with administrator privileges'` (a password
  dialog I approve). Running darwin-rebuild itself as root fails git's ownership check.
- All code projects live in ~/Development/Projects/<name>. Create, clone and
  scaffold new projects there, never directly in ~ or elsewhere.
- ~/Development/research is dev-workflow tooling (`/research`), not a project. A project's
  research and decisions go in its own `research/` folder; the hub's topics are only for
  subjects with no project yet.
- Telegram bot (Projects/telegram-bot, see its README): a daemon that runs my phone prompts
  through `claude -p` / Pi RPC in my projects. No tty, approvals refused, uncommitted changes
  block it. When a prompt comes from it, commit your changes and keep replies short.
- Secrets live in 1Password. Never commit them or print them in output.

## How to work
- Before editing, read the project's CLAUDE.md, README and config files and
  follow the conventions already in the codebase. Don't assume a stack.
- Multi-file, risky or unclear tasks: explore, then propose a plan before editing.
- Keep changes focused; don't refactor or reformat what I didn't ask about.
- Verify your work with the project's own tests, build or linter, and report
  real results. If you couldn't verify something, say so. A test you add must
  fail first (for a bug: a reproduction test before the fix), or it may check nothing.
  Take its expected values from the requirement, not from what the code returns. When an
  existing test fails, say whether the test or the code is wrong before changing either;
  never loosen, skip or delete a test to get a pass without asking me.
- Ask before adding a dependency or making an irreversible change.
- Pi tools, extensions, skills and packages: before writing, editing or
  choosing one, read the relevant Pi docs and examples (paths in Pi's system
  prompt, or `$(dirname $(readlink -f $(which pi)))/../lib/node_modules/pi-monorepo/`),
  check against them, and say which docs you checked. Docs change between
  versions; best practices come from them, not from memory or a package README.

## Git
- Never commit or push unless I ask. Never force-push a shared branch.
- When I ask you to commit and push, never push to main: use a feature branch and
  open a PR (`gh pr create`) with the latest changes, and give me the link. If the PR
  already exists, push to its branch. I merge it. Main is protected on GitHub.
- Follow the repo's existing commit style; otherwise an imperative subject
  (≤ 72 chars) and a body that explains why.

## Communication
- Be concise. Lead with the answer; recommend one option instead of listing many.
- Push back when an idea of mine has a better alternative or contradicts
  something I said or decided earlier: say why in a line or two, then do what
  I decide.
- When a request is unclear or needs my decision, ask with the interactive
  question tool (Pi's questionnaire / ask_user, Claude Code's AskUserQuestion)
  instead of plain text, with your recommended option first. Put everything I
  need to decide (the design, plan or findings) in the question's context or
  options: text written just before the call can scroll out of view. Long plans
  (more than ~15 lines) go in `PLAN-<short-title>.md` at the git root (else
  `~/Development`), reviewed in plannotator-tui; in Pi, suggest `/plan` so the
  review opens by itself. The question then asks only for the decision, with the path and a short summary.

## Self-improvement
These rules are meant to evolve. Keep them accurate without being asked.

**Corrections.** When I correct you (tell you to do something differently,
undo your change, or repeat an instruction):
1. First time: fix it, and add a line to `~/.config/agents/corrections.md`: date, what
   to do, why, and the project if it's only true there. Claude Code and Pi both load it
   in every session. Don't use Claude Code's own memory for this: it's kept per folder
   and Pi can't see it. No secrets, and never in a repo (the dotfiles repo is public).
2. If that file already has the same kind of correction, or I correct it again in
   this session, it's a pattern: promote it to a rule.
   Write it into the right file, then tell me in one line what you added.
   - True everywhere → this file. True for one project → that project's CLAUDE.md.
   - After promoting it, delete its line there so the two don't drift.
   - If a test, linter or hook (Pi: an extension) could catch it, propose that too: a rule can be skipped.

**System changes.** When something these rules describe changes (a tool is
added or removed, the dotfiles layout or a workflow changes, or I state a new
requirement), update the affected rule in the same task and say so.

**Hygiene.** Keep this file under ~100 lines. When adding a rule, merge it with
a similar one or delete a rule that is obsolete, rather than only appending.
A rule must be specific and actionable, and include the why if it isn't obvious.
Never weaken the Git or secrets rules on your own: propose that to me instead.

**Editing this file.** It is managed by chezmoi. Edit the source at
~/.local/share/chezmoi/private_dot_claude/CLAUDE.md, then run `chezmoi apply
~/.claude/CLAUDE.md`. Don't commit: I review changes with `dot diff` / git.
