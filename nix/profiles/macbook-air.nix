{ ... }:
{
  # MacBook Air-only settings. Everything shared lives in ../modules/.
  # Examples: battery and lid behavior, trackpad tweaks, laptop-only casks
  # (homebrew.casks merges with the shared list).

  homebrew.casks = [
    "brave-browser"
  ];

  # Placed just before System Settings (see ../modules/defaults.nix).
  dockExtraApps = [
    "/System/Applications/Utilities/Screen Sharing.app"
  ];
}
