{ ... }:
{
  # MacBook Air-only settings. Everything shared lives in ../modules/.
  # Examples: battery and lid behavior, trackpad tweaks, laptop-only casks
  # (homebrew.casks merges with the shared list).

  homebrew.casks = [
    "brave-browser"
    "whatsapp"
  ];

  system.defaults.dock.persistent-apps = [
    "/System/Applications/Mail.app"
    "/System/Applications/Calendar.app"
    "/System/Applications/Messages.app"
    "/Applications/WhatsApp.app"
    "/Applications/Safari.app"
    "/Applications/Ghostty.app"
    "/Applications/Visual Studio Code.app"
    "/Applications/Obsidian.app"
    "/Applications/Claude.app"
    "/Applications/Claude Duet.app" # manual install, no cask
    "/System/Applications/Utilities/Screen Sharing.app"
    "/System/Applications/System Settings.app"
  ];
}
