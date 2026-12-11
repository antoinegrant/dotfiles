{ ... }:
{
  # Application firewall (System Settings → Network → Firewall).
  networking.applicationFirewall = {
    enable = true;
    enableStealthMode = true; # don't answer pings / probes
    allowSigned = true; # built-in signed software may accept connections
    allowSignedApp = true; # downloaded signed apps may accept connections
    blockAllIncoming = false;
  };

  system.defaults = {
    # Require password immediately after sleep / screensaver.
    screensaver = {
      askForPassword = true;
      askForPasswordDelay = 0;
    };

    loginwindow = {
      GuestEnabled = false;
      DisableConsoleAccess = true;
    };

    # Gatekeeper and quarantine stay ON (macOS defaults). Don't set
    # LaunchServices.LSQuarantine = false, however tempting.

    CustomSystemPreferences = {
      # Check, download and install security responses + system data
      # files automatically; macOS upgrades themselves stay manual.
      "/Library/Preferences/com.apple.SoftwareUpdate" = {
        AutomaticCheckEnabled = true;
        AutomaticDownload = true;
        CriticalUpdateInstall = true;
        ConfigDataInstall = true;
      };
    };
  };

  # Touch ID for sudo (writes /etc/pam.d/sudo_local, which survives macOS
  # updates). Password still works as a fallback.
  security.pam.services.sudo_local.touchIdAuth = true;

  # FileVault can't be enabled declaratively (needs interactive recovery-key
  # handling): see MANUAL.md.
}
