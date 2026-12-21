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
        "/System/Applications/Mail.app"
        "/System/Applications/Calendar.app"
        "/System/Applications/Messages.app"
        "/Applications/Safari.app"
        "/Applications/Ghostty.app"
        "/Applications/Visual Studio Code.app"
        "/Applications/Obsidian.app"
        "/Applications/Claude.app"
        "/Applications/Claude Duet.app" # manual install, no cask
        "/System/Applications/System Settings.app"
      ];
      wvous-br-corner = 1; # hot corner off
    };

    finder = {
      AppleShowAllExtensions = true;
      AppleShowAllFiles = false;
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
      # Key repeat: values are in 15 ms units, LOWER = FASTER.
      # KeyRepeat (interval between repeats while held):
      #   1 = 15 ms (fastest, below UI) | 2 = 30 ms (UI fastest) | 6 = 90 ms | 120 = UI slowest
      KeyRepeat = 1;
      # InitialKeyRepeat (delay before repeating starts):
      #   10 = 150 ms (below UI) | 15 = 225 ms (UI shortest) | 25 = 375 ms | 68 = 1 s | 120 = UI longest
      InitialKeyRepeat = 10;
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
      AppleICUForce24HourTime = true; # 24-hour time everywhere
    };

    trackpad = {
      Clicking = true; # tap to click
      TrackpadThreeFingerDrag = true;
    };

    menuExtraClock.Show24Hour = true; # 24-hour menu bar clock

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
  '';
}
