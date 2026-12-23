# dotfiles

One repo, one command, whole Mac.

| Layer | Tool | Lives in |
|---|---|---|
| CLI packages, fonts | nix-darwin (`environment.systemPackages`) | `nix/modules/packages.nix` |
| Homebrew itself + taps | nix-homebrew (pinned in `flake.lock`) | `nix/modules/homebrew.nix` |
| GUI apps, App Store apps | nix-darwin → Homebrew casks / `mas` | `nix/modules/homebrew.nix` |
| macOS settings | nix-darwin `system.defaults` | `nix/modules/defaults.nix` |
| Touch ID sudo, hostname, shell | nix-darwin | `nix/modules/system.nix` |
| Firewall, lock screen, security updates | nix-darwin | `nix/modules/security.nix` |
| Build checks, weekly lock bumps | GitHub Actions | `.github/workflows/` |
| Dotfiles (`~/.zshrc`, `~/.config/*`, …) | chezmoi | repo root (`dot_*`, `private_dot_*`) |
| Your own Pi extensions, skills, prompts, themes | chezmoi → `~/.pi/agent/` | `private_dot_pi/agent/` (see [Pi tools](#pi-tools)) |
| Third-party Pi packages | chezmoi modify template | `private_dot_pi/agent/modify_settings.json` |
| Plan review in the terminal (plannotator-tui) | Nix (pinned release) | `nix/pkgs/plannotator-tui.nix` (see [Plan mode](#plan-mode)) |
| Per-machine differences | chezmoi templates + prompts | `.chezmoi.toml.tmpl` |
| Secrets | 1Password `op://` references, never values | see [Credentials](#credentials) |
| Claude Code approval rules (what it must ask before doing) | chezmoi modify template | `private_dot_claude/modify_settings.json` |
| Pi approval rules (critical commands, plan mode) | chezmoi, tests in `tests/` | `permission-gate.ts` and `lib/` in `private_dot_pi/agent/extensions/` |
| Corrections both agents remember | local file, not in git (this repo is public) | `~/.config/agents/corrections.md`, linked into `~/.claude/rules/` and `~/.pi/agent/APPEND_SYSTEM.md` |
| Global agent rules (Claude Code + Pi) | chezmoi | `private_dot_claude/CLAUDE.md`, linked to `~/.pi/agent/AGENTS.md` |

chezmoi is the entry point. `run_onchange_after_10-darwin-rebuild.sh.tmpl`
embeds a hash of every file in `nix/`, so `chezmoi apply` also runs
`darwin-rebuild switch` whenever the system config changed.

## New Mac

```sh
bash -c "$(curl -fsSL https://raw.githubusercontent.com/antoinegrant/dotfiles/main/bootstrap.sh)"
```

That installs the Xcode CLT and Determinate Nix. Then
`chezmoi init --apply` clones the repo to `~/.local/share/chezmoi`,
asks for name, email, hostname and work/personal, writes your
dotfiles and does the first nix-darwin switch. That switch also
installs Homebrew through nix-homebrew. After that, work
through `MANUAL.md`.

Before the first run, add the machine to `darwinConfigurations` in
`nix/flake.nix`. The hostname you give chezmoi has to match that entry.

For the git email, press Enter to keep the default,
`antoinegrant@users.noreply.github.com`. See [Git email](#git-email).

## Day to day

```sh
dot              # list commands
dot apply        # apply dotfiles (+ rebuild if nix/ changed)
dot rebuild      # force a nix-darwin rebuild
dot check        # build the system without activating
dot test         # test Pi's permission gate, plan-mode filter and /learn's helper
dot update       # bump nixpkgs, nix-darwin, Homebrew + taps, rebuild, upgrade casks, reconcile Pi packages
dot upgrade-casks # also upgrade self-updating apps (skipped by update)
dot rollback     # previous system generation
dot generations  # list system generations
dot gc           # delete generations older than 14 days + store garbage
dot diff         # uncommitted changes + what chezmoi would change in ~
dot commit "msg" # stage everything and commit (no msg → $EDITOR)
dot push         # push to GitHub
dot repo         # open the repo on GitHub
dot pull         # on another Mac: git pull + apply
cz edit ~/.zshrc # edit a managed dotfile
cz add ~/.config/foo/config   # start managing a new file
```

## Pi tools

Your own Pi extensions, skills, prompt templates and themes live in this
repo. `dot apply` copies them to `~/.pi/agent/`, where Pi finds them
without any install step. There's no build: Pi loads `.ts` files directly.

| What | Put it in the repo at | Pi loads it from |
|---|---|---|
| Extension (one file) | `private_dot_pi/agent/extensions/<name>.ts` | `~/.pi/agent/extensions/` |
| Extension (several files) | `private_dot_pi/agent/extensions/<name>/index.ts` | same |
| Skill | `private_dot_pi/agent/skills/<name>/SKILL.md` | `~/.pi/agent/skills/` |
| Prompt template | `private_dot_pi/agent/prompts/<name>.md` | `~/.pi/agent/prompts/` |
| Theme | `private_dot_pi/agent/themes/<name>.json` | `~/.pi/agent/themes/` |

**Workflow:**

1. Edit in the repo, not in `~/.pi/agent/`. `chezmoi apply` overwrites the copies in `~`.
2. Try a new extension straight from the repo before applying it:
   `pi -e ~/.local/share/chezmoi/private_dot_pi/agent/extensions/<name>.ts`.
   Once it's applied, skip `-e`, or Pi loads it twice.
3. `dot apply`, then `/reload` in Pi (or restart it).
4. `dot commit "msg"` and `dot push`. Other Macs get it with `dot pull`.

**Rules that keep this simple:**

- **Only import what Pi provides:** `@earendil-works/pi-coding-agent`,
  `@earendil-works/pi-ai`, `@earendil-works/pi-tui`, `typebox`, and Node
  built-ins. Another npm package would need a `node_modules` folder, which
  doesn't belong in this repo. If a tool outgrows that, move it to its own
  repo and list it as a package.
- **Changing the permission gate, plan-mode filter or `/learn`:** add cases to `tests/`
  and run `dot test`. CI runs it too. Tests use only Node built-ins.
- **Deleting a tool from the repo doesn't delete it from `~`.** chezmoi
  leaves files it no longer manages. Add the target path (for example
  `.pi/agent/extensions/<name>.ts`) to `.chezmoiremove` so every Mac
  removes it on the next apply.
- **Third-party Pi packages** go in the `$packages` list in
  `private_dot_pi/agent/modify_settings.json`, pinned as
  `npm:<name>@<version>`. Packages run with your full permissions, so each
  new package and each version bump is reviewed first with the
  `pi-package-review` skill. `dot pi-outdated` lists pins with a newer
  version; ask the agent to review and bump them. Don't use `pi install`:
  `chezmoi apply` resets `packages`.

### Plan mode

`/plan`, `Ctrl+Alt+P` or `pi --plan` turns it on (`private_dot_pi/agent/extensions/plan-mode.ts`).
While planning, Pi can only read and write its plan file, `PLAN-<title>.md` at the git root (else
`~/Development`). Plan files are ignored by git everywhere (`dot_config/git/ignore`).

- When the plan is ready, it opens in [plannotator-tui](https://github.com/plannotator/plannotator-tui)
  in Pi's terminal: select text, `c` to comment, `E` to send notes back (Pi revises and reopens),
  `A` to approve.
- After approval Pi waits for you to say go, and deletes the plan file once the work is done.
- **Models:** new sessions start on Sonnet 5.5 (`defaultModel` in `modify_settings.json`); plan mode switches to Opus 5.5; approving switches to Sonnet 5.5, and turning plan
  mode off returns to the model you had before (unless you picked another model while planning). Change `PLAN_MODEL` / `BUILD_MODEL` at the top of `plan-mode.ts`.
- **Bumping plannotator-tui:** change the version and hash in `nix/pkgs/plannotator-tui.nix` (hash
  from the release's `SHA256SUMS`), and copy `plannotator-tui.ts` from the same release tag into
  `private_dot_pi/agent/extensions/`. The two must match.

Why this setup: research topic `2026-12-pi-plan-review-tui` in `~/Development/research`.

## Credentials

Dev credentials live in the **Development** 1Password vault. That covers API keys,
tokens, SSH keys, service logins, and anything else a tool or project uses.
Personal is only for things that aren't about development.

- **Use references, not values.** Point at `op://Development/<item>/<field>`
  with `op read`, `op run`, `op inject`, or `onepasswordRead` in a template.
  Never commit a secret value.
- **New items:** `op item create ... --vault Development`.
- **Moving an item between vaults breaks references.** The item gets a new ID,
  and any `op://<OldVault>/...` path stops working. Before you move one, search
  this repo, `~/.config`, `~/.ssh` and `~/Development` for references, then
  update them after the move. Fix the source here, not the file in `~`, or the
  next `dot apply` puts the old path back.
- **Pi's Anthropic key** is read from the macOS Keychain (item `pi-anthropic`),
  so there are no 1Password prompts. 1Password's "Anthropic API Key" item is the
  backup. The command Pi runs is set in
  `private_dot_pi/agent/modify_private_auth.json`. Any program running as you can
  read the key without asking, so give it a spend limit in the Anthropic Console.
- **New Mac, or after changing the key in 1Password:** copy it to the Keychain
  with the command below (one 1Password approval), then restart Pi. If Pi says
  "No API key found", the Keychain item is missing: run the same command.

  ```sh
  printf 'add-generic-password -U -a "%s" -s pi-anthropic -w "%s"\n' "$USER" \
    "$(op read 'op://Development/Anthropic API Key/credential')" | security -i
  ```

- **GitHub SSH key** (push and commit signing) is a file,
  `~/.ssh/id_ed25519_github`, one per Mac (the Mac mini's was copied from
  1Password's "GitHub SSH" item, kept as the backup; the MacBook Air's was generated on it). Its passphrase is in the macOS Keychain, the macOS ssh-agent
  serves it, and `~/.zshrc` reloads it at login, so there are no 1Password
  prompts. Setup on a new Mac is in `MANUAL.md`.

## Git email

All commits use the GitHub noreply address,
`antoinegrant@users.noreply.github.com`. Never use a personal or work email.

- **Why:** commit emails are public in `git log`. GitHub is set to hide your
  email and to block pushes that expose it (github.com/settings/emails), so a
  commit with a real email gets rejected on push.
- **Where it's set:** the `email` value in `~/.config/chezmoi/chezmoi.toml`.
  chezmoi uses it for `~/.gitconfig` and `~/.ssh/allowed_signers`. The
  `allowed_signers` copy has to match, or `git log --show-signature` can't
  verify your commits. To change it, edit that file, run `chezmoi init`, then
  `chezmoi apply ~/.gitconfig ~/.ssh/allowed_signers`.
- **If a push is rejected for exposing an email:** fix the email as above,
  then rewrite the commits that have it.
  `git rebase <base> --exec 'git commit --amend --no-edit --reset-author -S'`
  does that for a short branch.
- **History was rewritten once (December 2026)** to remove old gmail and work
  addresses. Any clone made before that needs
  `git fetch && git reset --hard origin/main`.

## CI

- **`ci.yml`** runs on every push and PR. On an Apple Silicon runner it runs `nix flake check`, which builds every Mac's full system without activating it. It also renders all chezmoi templates into a scratch home folder. If it's green, `dot apply` should work.
- **`update-flake-lock.yml`** opens a PR every Monday that bumps `flake.lock`. Merge it when CI passes, then run `dot pull` on each Mac.
  - PRs opened with the default token don't trigger CI. Add a fine-grained PAT as the `FLAKE_UPDATE_TOKEN` repo secret (contents + pull-requests: write) so they do.

## Gotchas

- **Flakes only see files git tracks.** If you create a new `.nix` file, `git add` it, or the rebuild will say it doesn't exist.
- **Commit `nix/flake.lock`.** It pins nixpkgs and the Homebrew taps, so every Mac builds the same thing.
- **Taps are immutable** (`mutableTaps = false`). `brew tap foo/bar` won't work. Add the tap as a `flake = false` input in `flake.nix`, then list it in `nix-homebrew.taps`.
- **Casks clash with apps you installed by hand.** If a cask fails with "already an App at…", delete the existing app from /Applications and run `dot apply` again.
- **Homebrew `cleanup = "check"`.** The switch fails if a cask or formula is installed but not listed in `homebrew.nix`. Add it to the list, or remove it with `brew uninstall --cask <name>`. Anything you `brew install` by hand trips this on the next `dot apply`.
- **Some settings need a logout.** Most defaults apply right away through `activateSettings`. A few (keyboard remaps, some trackpad settings) only take effect after you log out and back in.
- **Signing right after a restart.** The signing key loads when a terminal opens. Committing from VS Code or another app before opening any terminal fails once; open a terminal and retry.
- **`~/.zshrc.local` and `~/.ssh/config.local`** are for machine-only bits that stay out of git.
