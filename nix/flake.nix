{
  description = "Antoine's Macs — nix-darwin system config";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
    nix-darwin = {
      url = "github:nix-darwin/nix-darwin/master";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    # Homebrew itself, installed and pinned by Nix.
    nix-homebrew.url = "github:zhaofengli/nix-homebrew";
    # Taps are pinned in flake.lock too (mutableTaps = false), so
    # `nix flake update` is the only way cask definitions change.
    homebrew-core = {
      url = "github:homebrew/homebrew-core";
      flake = false;
    };
    homebrew-cask = {
      url = "github:homebrew/homebrew-cask";
      flake = false;
    };
    # Third-party tap for GridSnap (github.com/konieczkow/gridsnap).
    konieczkow-tap = {
      url = "github:konieczkow/homebrew-tap";
      flake = false;
    };
  };

  outputs = { self, nixpkgs, nix-darwin, nix-homebrew, ... }@inputs:
    let
      # One call per Mac. `hostname` must match the chezmoi `hostname` prompt
      # (and becomes the Mac's LocalHostName on first switch).
      mkHost = { hostname, user, system ? "aarch64-darwin", extraModules ? [ ] }:
        nix-darwin.lib.darwinSystem {
          specialArgs = { inherit self inputs hostname user; };
          modules = [
            nix-homebrew.darwinModules.nix-homebrew
            ./modules/system.nix
            ./modules/security.nix
            ./modules/packages.nix
            ./modules/homebrew.nix
            ./modules/defaults.nix
            { nixpkgs.hostPlatform = system; }
          ] ++ extraModules;
        };
    in
    {
      darwinConfigurations = {
        "antoinegrant-mac-mini" = mkHost {
          hostname = "antoinegrant-mac-mini";
          user = "antoinegrant";
          extraModules = [ ./profiles/mac-mini.nix ];
        };

        "antoinegrant-macbook-air" = mkHost {
          hostname = "antoinegrant-macbook-air";
          user = "antoinegrant";
          extraModules = [ ./profiles/macbook-air.nix ];
        };
      };

      # `nix flake check` (and CI) builds every host's system closure.
      checks.aarch64-darwin = nixpkgs.lib.mapAttrs
        (_: cfg: cfg.config.system.build.toplevel)
        self.darwinConfigurations;
    };
}
