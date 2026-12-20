{ config, inputs, user, ... }:
{
  # nix-homebrew installs Homebrew itself (pinned via flake.lock) and owns the
  # taps. No more curl | bash for Homebrew, and an existing /opt/homebrew is
  # adopted in place on first switch.
  nix-homebrew = {
    enable = true;
    inherit user;
    enableRosetta = false; # set true if you need Intel-only formulae
    autoMigrate = true; # take over an existing Homebrew install
    mutableTaps = false; # taps only change via `nix flake update`
    taps = {
      "homebrew/homebrew-core" = inputs.homebrew-core;
      "homebrew/homebrew-cask" = inputs.homebrew-cask;
      # Third-party tap? Add it as a `flake = false` input in flake.nix, then:
      # "owner/homebrew-tap" = inputs.owner-tap;
      "konieczkow/homebrew-tap" = inputs.konieczkow-tap;
    };
  };

  # nix-darwin's homebrew module drives `brew bundle` for what gets installed.
  homebrew = {
    enable = true;

    # Keep nix-darwin's view of taps in sync with nix-homebrew's.
    taps = builtins.attrNames config.nix-homebrew.taps;

    onActivation = {
      autoUpdate = false; # taps are pinned; nothing to update here
      upgrade = true; # upgrade installed casks to the pinned versions; taps only move on `dot update`
      # "none"      → ignore anything installed that isn't listed
      # "check"     → fail the switch if something unlisted is installed (current)
      # "uninstall" → uninstall anything unlisted, keep its app data
      # "zap"       → uninstall anything unlisted, including its app data
      # With "check", fix a failure by adding the app here or running
      # `brew uninstall --cask <name>`.
      cleanup = "check";
    };

    brews = [ ];

    casks = [
      "1password"
      "1password-cli"
      "ghostty"
      "visual-studio-code"
      "raycast"
      "obsidian"
      "firefox"
      "claude"
      "claude-code@latest"
      "konieczkow/tap/gridsnap"
      "logi-options+"
    ];

    # Requires being signed into the App Store first. IDs: `mas search <name>`.
    # nix-darwin installs `mas` itself when this is non-empty.
    masApps = {
      # "Xcode" = 497799835;
    };
  };
}
