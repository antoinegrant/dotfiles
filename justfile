# Run from anywhere with the `dot` alias (see ~/.zshrc).

flake := justfile_directory() / "nix"
host  := `scutil --get LocalHostName`

default:
    @just --list

# Show this list of commands (`dot help`; `dot --show <name>` prints a recipe's source)
help:
    @just --list

# Apply dotfiles; also rebuilds the system if anything in nix/ changed
apply:
    chezmoi apply -v --no-pager

# Force a nix-darwin rebuild (no dotfile changes needed)
rebuild:
    sudo darwin-rebuild switch --flake {{flake}}#{{host}}

# Build without activating — catch errors before switching
check:
    darwin-rebuild build --flake {{flake}}#{{host}}

# Test Pi's permission gate, plan-mode filter and /learn's helper
test:
    cd {{justfile_directory()}} && node --test --test-reporter=dot tests/*.test.ts

# Bump nixpkgs, nix-darwin, Homebrew + taps (all pinned in flake.lock), rebuild and upgrade casks, then reconcile Pi packages
# (pins never move here: run `dot pi-outdated` and review bumps with the security-review skill)
update:
    nix flake update --flake {{flake}}
    sudo darwin-rebuild switch --flake {{flake}}#{{host}}
    pi update --extensions
    @just pi-outdated

# List pinned Pi packages that have a newer version on npm (bumps need a security-review first)
pi-outdated:
    #!/usr/bin/env bash
    set -euo pipefail
    found=0
    for spec in $(node -p 'require(process.env.HOME + "/.pi/agent/settings.json").packages.filter(p => p.startsWith("npm:")).join("\n")'); do
      pkg=${spec#npm:}
      [[ "${pkg:1}" != *@* ]] && { echo "unpinned: $pkg"; found=1; continue; }  # ${pkg:1}: skip a scope's leading @
      name=${pkg%@*}; pinned=${pkg##*@}
      latest=$(npm view "$name" version 2>/dev/null || echo "?")
      [ "$latest" != "$pinned" ] && { echo "$name: pinned $pinned, latest $latest"; found=1; }
    done
    [ "$found" = 0 ] && echo "Pi packages: all pins are the latest version" || true

# Also upgrade self-updating casks (skipped by the rebuild) to the pinned versions
upgrade-casks:
    brew upgrade --cask --greedy

# Roll back to the previous system generation
rollback:
    sudo darwin-rebuild --rollback

# List system generations
generations:
    sudo darwin-rebuild --list-generations

# Uncommitted repo changes, then what chezmoi would change in $HOME
diff:
    git diff HEAD
    chezmoi diff

# Stage all repo changes and commit: `dot commit "msg"` (-m optional), or no msg for $EDITOR
[positional-arguments]
commit *message:
    git add -A
    git status --short
    if [ "${1-}" = -m ]; then shift; fi; if [ $# -gt 0 ]; then git commit -m "$*"; else git commit; fi

# Push committed changes to GitHub
push:
    git push

# Open the repo on GitHub in the browser
repo:
    gh repo view --web

# Pull the repo and apply (use on your other Macs)
pull:
    chezmoi update -v --no-pager

# Delete old generations + store garbage
gc:
    sudo nix-collect-garbage --delete-older-than 14d
