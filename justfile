# Run from anywhere with the `dot` alias (see ~/.zshrc).

flake := justfile_directory() / "nix"
host  := `scutil --get LocalHostName`

default:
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

# Bump nixpkgs, nix-darwin, Homebrew + taps (all pinned in flake.lock), rebuild and upgrade casks, then update Pi packages
update:
    nix flake update --flake {{flake}}
    sudo darwin-rebuild switch --flake {{flake}}#{{host}}
    pi update --extensions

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

# Stage all repo changes and commit: `dot commit "msg"`, or no msg for $EDITOR
[positional-arguments]
commit *message:
    git add -A
    git status --short
    if [ $# -gt 0 ]; then git commit -m "$*"; else git commit; fi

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
