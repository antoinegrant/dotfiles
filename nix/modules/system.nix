{ self, hostname, user, ... }:
{
  # Determinate Nix (installed by bootstrap.sh) manages the Nix daemon and
  # nix.conf itself, so nix-darwin must keep its hands off.
  # If you use upstream Nix instead, delete this line and add:
  #   nix.settings.experimental-features = [ "nix-command" "flakes" ];
  nix.enable = false;

  nixpkgs.config.allowUnfree = true;

  networking = {
    hostName = hostname;
    computerName = hostname;
    localHostName = hostname;
  };

  # Required by nix-darwin for user-scoped options (defaults, homebrew).
  system.primaryUser = user;
  users.users.${user}.home = "/Users/${user}";

  # Makes /etc/zshrc put Nix-installed tools on PATH, and loads the
  # plugins below for every interactive shell (before ~/.zshrc).
  programs.zsh = {
    enable = true;
    enableAutosuggestions = true; # grey suggestion from history; → accepts
    enableSyntaxHighlighting = true; # valid commands green, typos red
  };

  # Touch ID for sudo (survives macOS updates via /etc/pam.d/sudo_local).
  security.pam.services.sudo_local.touchIdAuth = true;

  system.configurationRevision = self.rev or self.dirtyRev or null;

  # Don't bump this casually — read the nix-darwin changelog first.
  system.stateVersion = 6;
}
