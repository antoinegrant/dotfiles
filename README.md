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
| Per-machine differences | chezmoi templates + prompts | `.chezmoi.toml.tmpl` |
| Secrets | chezmoi + 1Password (`onepasswordRead`) or age | inside `*.tmpl` files |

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

## Day to day

```sh
dot              # list commands
dot apply        # apply dotfiles (+ rebuild if nix/ changed)
dot rebuild      # force a nix-darwin rebuild
dot check        # build the system without activating
dot update       # bump nixpkgs, nix-darwin, Homebrew + taps, rebuild, upgrade casks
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

## CI

- **`ci.yml`** runs on every push and PR. On an Apple Silicon runner it runs `nix flake check`, which builds every Mac's full system without activating it. It also renders all chezmoi templates into a scratch home folder. If it's green, `dot apply` should work.
- **`update-flake-lock.yml`** opens a PR every Monday that bumps `flake.lock`. Merge it when CI passes, then run `dot pull` on each Mac.
  - PRs opened with the default token don't trigger CI. Add a fine-grained PAT as the `FLAKE_UPDATE_TOKEN` repo secret (contents + pull-requests: write) so they do.

## Gotchas

- **Flakes only see files git tracks.** If you create a new `.nix` file, `git add` it, or the rebuild will say it doesn't exist.
- **Commit `nix/flake.lock`.** It pins nixpkgs and the Homebrew taps, so every Mac builds the same thing.
- **Taps are immutable** (`mutableTaps = false`). `brew tap foo/bar` won't work. Add the tap as a `flake = false` input in `flake.nix`, then list it in `nix-homebrew.taps`.
- **Casks clash with apps you installed by hand.** If a cask fails with "already an App at…", delete the existing app from /Applications and run `dot apply` again.
- **`cleanup = "none"` to start.** Once the cask list in `homebrew.nix` matches what you want, flip it to `"check"`, which fails the switch if anything undeclared is installed, or to `"zap"`, which uninstalls anything undeclared.
- **Some settings need a logout.** Most defaults apply right away through `activateSettings`. A few (keyboard remaps, some trackpad settings) only take effect after you log out and back in.
- **`~/.zshrc.local` and `~/.ssh/config.local`** are for machine-only bits that stay out of git.
