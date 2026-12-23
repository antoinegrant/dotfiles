{ lib, ... }:
{
  imports = [ ../modules/telegram-bot.nix ];

  # Mac mini-only settings. Everything shared lives in ../modules/.

  # Dock on the left and always visible (the shared default auto-hides it).
  system.defaults.dock.orientation = "left";
  system.defaults.dock.autohide = lib.mkForce false;

  system.defaults.dock.persistent-apps = [
    "/Applications/Safari.app"
    "/Applications/Ghostty.app"
    "/Applications/Visual Studio Code.app"
  ];

  # Always-on box: never sleep the system (the display may still sleep).
  # Replaces a Caffeine-style app.
  power.sleep.computer = "never";
  power.restartAfterPowerFailure = true;
}
