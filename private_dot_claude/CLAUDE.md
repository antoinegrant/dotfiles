# Global rules

Applies to every project. Project-specific rules (stack, commands, style)
belong in that project's own CLAUDE.md, not here.

## This machine
- macOS, Apple Silicon. System and tools are declared in nix-darwin; dotfiles
  are managed by chezmoi. Repo: ~/.local/share/chezmoi (`dot` = its justfile).
- Don't install tools imperatively (`brew install`, `npm -g`, `pip install`,
  `nix profile add`). Use the project's own tooling (nix shell, devenv, uv,
  lockfiles), or propose adding the tool to nix/modules/packages.nix (CLI)
  or homebrew.nix (apps), then `dot apply`.
- Don't edit chezmoi-managed files in ~ directly: edit the source in the repo,
  then `chezmoi apply`; or edit, then `chezmoi re-add`. `chezmoi managed`
  lists them. Machine-only settings go in ~/.zshrc.local / ~/.ssh/config.local.
- Claude has no tty for sudo, so when I ask you to run `dot apply` / `dot update` /
  `dot rebuild`, do it yourself: run any non-sudo part (e.g. `nix flake update`),
  `darwin-rebuild build --flake <repo>/nix#<host>` as me, then activate the result as
  root via `osascript -e 'do shell script "nix-env -p /nix/var/nix/profiles/system
  --set <path> && <path>/activate" with administrator privileges'` (a password
  dialog I approve). Running darwin-rebuild itself as root fails git's ownership check.
- All code projects live in ~/Development/Projects/<name>. Create, clone and
  scaffold new projects there, never directly in ~ or elsewhere.
- Secrets live in 1Password. Never commit them or print them in output.
- Obsidian vault, synced to my iPhone via iCloud, at
  "$HOME/Library/Mobile Documents/iCloud~md~obsidian/Documents/MemoryVault"
  (quote it: it has a space, so use $HOME, not ~). Paths below are relative to it.
  Read Claude/knowledge/ for background: it holds agreed decisions. Never
  edit it unless I say a finding is agreed and ask you to move it there. Put
  research in Claude/research/<topic>/ (sources, notes, then findings.md);
  follow its README. Don't read or write anywhere else in the vault: it's my
  private notes. (Your memory folders are linked into Claude/memory/ so I
  can review them on the Mac; keep using them normally.)

## How to work
- Before editing, read the project's CLAUDE.md, README and config files and
  follow the conventions already in the codebase. Don't assume a stack.
- Multi-file, risky or unclear tasks: explore, then propose a plan before editing.
- Keep changes focused; don't refactor or reformat what I didn't ask about.
- Verify your work with the project's own tests, build or linter, and report
  real results. If you couldn't verify something, say so.
- Ask before adding a dependency or making an irreversible change.

## Git
- Never commit or push unless I ask. Never force-push a shared branch.
- Follow the repo's existing commit style; otherwise an imperative subject
  (≤ 72 chars) and a body that explains why.

## Communication
- Be concise. Lead with the answer; recommend one option instead of listing many.
- Push back when an idea of mine has a better alternative or contradicts
  something I said or decided earlier: say why in a line or two, then do what
  I decide.

## Self-improvement
These rules are meant to evolve. Keep them accurate without being asked.

**Corrections.** When I correct you (tell you to do something differently,
undo your change, or repeat an instruction):
1. First time: fix it, and save it as a feedback memory with the reason.
2. If a memory shows I've corrected the same kind of thing before, or I
   correct it again in this session, it's a pattern: promote it to a rule.
   Write it into the right file, then tell me in one line what you added.
   - True everywhere → this file. True for one project → that project's CLAUDE.md.
   - After promoting it, delete or update the memory so the two don't drift.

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
