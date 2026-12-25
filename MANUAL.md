# Manual steps (macOS won't let a script do these)

## Before bootstrap
- [ ] Sign in to your Apple Account. The App Store sign-in is needed if `masApps` isn't empty.
- [ ] Software Update to current macOS.
- [ ] Turn FileVault on (System Settings → Privacy & Security).

## After bootstrap
- [ ] Turn on Location Services so the automatic time zone works (Privacy & Security → Location Services).
- [ ] 1Password: sign in, then Settings → Developer → turn on **CLI integration** (Pi's API key and the GitHub SSH key steps use `op`).
- [ ] Pi's Anthropic key: copy it from 1Password to the Keychain with the command in README.md, under Credentials.
- [ ] `gh auth login`
- [ ] GitHub SSH key (push and commit signing): generate one per Mac, then register it on GitHub as authentication and signing keys:
  `ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519_github -C <hostname>` (set a passphrase), `/usr/bin/ssh-add --apple-use-keychain ~/.ssh/id_ed25519_github`,
  `gh ssh-key add ~/.ssh/id_ed25519_github.pub --title <hostname> --type authentication` and again with `--type signing`.
  Then add the public key to `private_dot_ssh/allowed_signers.tmpl` and `dot_gitconfig.tmpl` (signingkey, per host).
- [ ] Privacy & Security permissions:
  - [ ] Screen Recording: whatever asks first
  - [ ] Logi Options+: allow its background agent, not only the app in `/Applications`. macOS names both "Logi Options+", and the app keeps asking for
    permission until the agent has it. System & App Protection Override (macOS 27.3; "Device Control and Data Access" in 27.0–27.2, "Accessibility" before) →
    **+** → Choose App… → Cmd+Shift+G → `/Library/Application Support/Logitech.localized/LogiOptionsPlus/logioptionsplus_agent.app`.
    Approve every item, then quit and reopen Logi Options+. Only an MDM server could grant this for you.
- [ ] Time Machine: connect a disk and choose it in System Settings → General → Time Machine. Git doesn't cover everything:
  `~/.config/agents/corrections.md`, Claude Code's memories and Pi's sessions exist only on the Mac. (Still to do on the Mac mini, noted 2026-12-21.)
- [ ] Log out and back in once, so the keyboard and trackpad settings apply.
- [ ] Sign in to VS Code Settings Sync (it handles extensions and settings).
