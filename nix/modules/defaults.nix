{ user, ... }:
{
  # Typed replacement for the classic `.macos` defaults-write script.
  # Browse every option: https://nix-darwin.github.io/nix-darwin/manual/
  system.defaults = {
    dock = {
      autohide = true;
      show-recents = false;
      tilesize = 48;
      mru-spaces = false; # don't reorder Spaces by recent use
      minimize-to-application = true;
      persistent-apps = [
        "/Applications/Ghostty.app"
        "/Applications/Visual Studio Code.app"
        "/Applications/Firefox.app"
        "/Applications/Obsidian.app"
      ];
      wvous-br-corner = 1; # hot corner off
    };

    finder = {
      AppleShowAllExtensions = true;
      AppleShowAllFiles = true;
      ShowPathbar = true;
      ShowStatusBar = true;
      FXPreferredViewStyle = "Nlsv"; # list view
      FXDefaultSearchScope = "SCcf"; # search current folder
      FXEnableExtensionChangeWarning = false;
      _FXShowPosixPathInTitle = true;
    };

    NSGlobalDomain = {
      AppleInterfaceStyleSwitchesAutomatically = true;
      AppleShowScrollBars = "WhenScrolling";
      KeyRepeat = 2;
      InitialKeyRepeat = 15;
      ApplePressAndHoldEnabled = false; # key repeat instead of accent popup
      NSAutomaticSpellingCorrectionEnabled = false;
      NSAutomaticCapitalizationEnabled = false;
      NSAutomaticPeriodSubstitutionEnabled = false;
      NSAutomaticQuoteSubstitutionEnabled = false;
      NSAutomaticDashSubstitutionEnabled = false;
      NSNavPanelExpandedStateForSaveMode = true;

      # Tap to click, everywhere (the trackpad.Clicking option below covers
      # the built-in and Bluetooth trackpad domains; this is the global one).
      "com.apple.mouse.tapBehavior" = 1;

      # Full keyboard access: Tab moves between all controls in dialogs.
      # (3 was the pre-Sonoma value; 2 is what System Settings writes now.)
      AppleKeyboardUIMode = 2;

      # Canada: metric, Celsius.
      AppleMeasurementUnits = "Centimeters";
      AppleMetricUnits = 1;
      AppleTemperatureUnit = "Celsius";
    };

    trackpad = {
      Clicking = true; # tap to click
      TrackpadThreeFingerDrag = true;
    };

    screencapture = {
      location = "~/Pictures/Screenshots";
      type = "png";
      disable-shadow = true;
    };


    # Escape hatch for any domain nix-darwin has no typed option for.
    CustomUserPreferences = {
      "com.apple.desktopservices" = {
        DSDontWriteNetworkStores = true;
        DSDontWriteUSBStores = true;
      };
      "com.apple.AdLib".allowApplePersonalizedAdvertising = false;
      NSGlobalDomain.AppleLocale = "en_CA";
    };

    # Time zone follows your location (System Settings → General → Date &
    # Time → "Set time zone automatically"), not a hard-coded city: right at
    # home and right when travelling. Needs Location Services on.
    CustomSystemPreferences = {
      "/Library/Preferences/com.apple.timezone.auto".Active = true;
    };
  };

  system.keyboard = {
    enableKeyMapping = true;
    remapCapsLockToEscape = true;
  };

  # Activation runs as root: create the screenshot folder as the user and
  # reload preferences so most changes apply without logging out.
  system.activationScripts.postActivation.text = ''
    sudo -u ${user} mkdir -p /Users/${user}/Pictures/Screenshots
    sudo -u ${user} /System/Library/PrivateFrameworks/SystemAdministration.framework/Resources/activateSettings -u

    # Tap to click on the login screen too (per-host preference).
    sudo -u ${user} defaults -currentHost write NSGlobalDomain com.apple.mouse.tapBehavior -int 1

    # Accessibility zoom: Ctrl + scroll to zoom, follow keyboard focus.
    # macOS only lets processes with Full Disk Access write this domain, so
    # these are allowed to fail instead of breaking the whole switch. Give
    # your terminal Full Disk Access (see MANUAL.md) and re-run `dot rebuild`.
    if ! { sudo -u ${user} defaults write com.apple.universalaccess closeViewScrollWheelToggle -bool true \
        && sudo -u ${user} defaults write com.apple.universalaccess closeViewZoomFollowsFocus -bool true; } 2>/dev/null; then
      echo >&2 "warning: skipped Ctrl+scroll zoom settings: terminal needs Full Disk Access"
    fi
  '';
}
