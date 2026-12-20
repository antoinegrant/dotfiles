# Manual steps (macOS won't let a script do these)

## Before bootstrap
- [ ] Sign in to your Apple Account. The App Store sign-in is needed if `masApps` isn't empty.
- [ ] Software Update to current macOS.
- [ ] Turn FileVault on (System Settings → Privacy & Security).

## After bootstrap
- [ ] Turn on Location Services so the automatic time zone works (Privacy & Security → Location Services).
- [ ] 1Password: sign in, then Settings → Developer → turn on **SSH agent** and **CLI integration**.
- [ ] `gh auth login`
- [ ] GitHub SSH key (push and commit signing): copy it from 1Password and store its passphrase in the Keychain:
  `op read "op://Development/GitHub SSH/private key?ssh-format=openssh" > ~/.ssh/id_ed25519_github && chmod 600 ~/.ssh/id_ed25519_github`,
  then `ssh-keygen -p -f ~/.ssh/id_ed25519_github` (set a passphrase) and `/usr/bin/ssh-add --apple-use-keychain ~/.ssh/id_ed25519_github`.
- [ ] Turn on git commit signing (uncomment the block in `dot_gitconfig.tmpl`).
- [ ] Privacy & Security permissions:
  - [ ] Accessibility: Raycast
  - [ ] Screen Recording: whatever asks first
- [ ] Raycast: import settings, or set its hotkey to ⌘Space after turning off Spotlight's shortcut.
- [ ] Log out and back in once, so the keyboard and trackpad settings apply.
- [ ] Sign in to VS Code Settings Sync (it handles extensions and settings).

## Licences / sign-ins
- [ ] …
