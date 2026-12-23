# nix-darwin module for the Telegram bot, as a LaunchAgent.
# It lives in the dotfiles repo as nix/modules/telegram-bot.nix and is imported by
# nix/profiles/mac-mini.nix. Keep the two copies the same.
#
# An agent (not a daemon) runs inside the login session, which the bot needs: its
# Anthropic key is read from the login keychain (`!security ...` in the env file).
# So the Mac must log in by itself after a reboot (System Settings > Users & Groups >
# Automatically log in as), or the bot stays down until someone logs in.
# Create the log folder first: mkdir -p ~/Library/Logs/telegram-bot
{ user, ... }:
let
  home = "/Users/${user}"; # user = "antoinegrant", as passed by the flake
  repo = "${home}/Development/Projects/telegram-bot";
  logDir = "${home}/Library/Logs/telegram-bot";
in
{
  launchd.user.agents.telegram-bot = {
    serviceConfig = {
      Label = "local.telegram-bot";
      ProgramArguments = [ "/run/current-system/sw/bin/python3" "${repo}/bot.py" ];
      WorkingDirectory = repo;
      EnvironmentVariables = {
        # claude: /opt/homebrew/bin; pi, git, uv, python3: /run/current-system/sw/bin
        PATH = "/opt/homebrew/bin:/run/current-system/sw/bin:/usr/bin:/bin:/usr/sbin:/sbin";
        HOME = home;
        USER = user;
        LANG = "en_US.UTF-8";
      };
      RunAtLoad = true;
      KeepAlive = true;
      ThrottleInterval = 30;
      ExitTimeOut = 90;
      StandardOutPath = "${logDir}/bot.log";
      StandardErrorPath = "${logDir}/bot.err.log";
    };
  };
}
