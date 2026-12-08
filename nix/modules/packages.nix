{ pkgs, ... }:
{
  # CLI tools come from nixpkgs: pinned by flake.lock, rollback-able.
  environment.systemPackages = with pkgs; [
    # dotfiles / workflow
    chezmoi
    just
    age

    # core CLI
    git
    gh
    delta
    jq
    ripgrep
    fd
    bat
    eza
    fzf
    zoxide
    starship
    direnv
    htop
    wget
    tree

    # editors / languages — add what you actually use
    neovim
    nodejs_22
    python3
    uv
  ];

  fonts.packages = with pkgs; [
    nerd-fonts.jetbrains-mono
  ];
}
