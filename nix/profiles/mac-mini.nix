{ ... }:
{
  imports = [ ../modules/telegram-bot.nix ];

  # Mac mini-only settings. Everything shared lives in ../modules/.

  # Always-on box: never sleep the system (the display may still sleep).
  # Replaces a Caffeine-style app.
  power.sleep.computer = "never";
  power.restartAfterPowerFailure = true;
}
