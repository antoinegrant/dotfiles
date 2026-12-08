#!/usr/bin/env bash
# Fresh Mac → fully configured, in one command:
#
#   bash -c "$(curl -fsSL https://raw.githubusercontent.com/antoinegrant/dotfiles/main/bootstrap.sh)"
#
# Safe to re-run: every step checks whether it's already done.
# Homebrew is NOT installed here: nix-homebrew installs it during the first
# nix-darwin switch (and adopts an existing /opt/homebrew if there is one).
set -euo pipefail

REPO="${DOTFILES_REPO:-antoinegrant/dotfiles}"

step() { printf '\n\033[1;34m▸ %s\033[0m\n' "$*"; }

[[ "$(uname)" == Darwin ]] || { echo "macOS only"; exit 1; }

step "Xcode Command Line Tools"
if ! xcode-select -p >/dev/null 2>&1; then
  xcode-select --install || true
  echo "Finish the installer dialog; waiting…"
  until xcode-select -p >/dev/null 2>&1; do sleep 5; done
fi

step "Nix (Determinate installer)"
if ! command -v nix >/dev/null 2>&1; then
  curl -fsSL https://install.determinate.systems/nix | sh -s -- install --no-confirm
fi
# shellcheck disable=SC1091
. /nix/var/nix/profiles/default/etc/profile.d/nix-daemon.sh

step "chezmoi: clone $REPO, write dotfiles, run nix-darwin"
# chezmoi asks for name/email/hostname once, applies dotfiles, then its
# run_onchange script performs the first darwin-rebuild switch.
nix run nixpkgs#chezmoi -- init --apply "$REPO"

step "Done"
cat <<'EOF'
Open a new terminal. Then work through MANUAL.md for the parts macOS
won't let a script do (App Store sign-in, privacy permissions, 1Password).
Day to day:  dot switch | dot update | dot rollback
EOF
