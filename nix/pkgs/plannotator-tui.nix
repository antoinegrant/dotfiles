{ lib, stdenvNoCC, fetchurl }:
# plannotator-tui: annotate Markdown and diffs in the terminal and send the review to an
# agent (github.com/plannotator/plannotator-tui, MIT). Not in nixpkgs, so this installs the
# prebuilt release binary, pinned by hash. Same version and sha256 as the upstream Homebrew
# formula (plannotator/homebrew-tap) and the release's SHA256SUMS.
# Trust-based exception to source review: see
# ~/Development/research/topics/2026-12-pi-plan-review-tui/.
# Bump: change version, take the new hash from the release's SHA256SUMS, and update the
# Pi link (private_dot_pi/agent/extensions/plannotator-tui.ts) from the same tag.
stdenvNoCC.mkDerivation rec {
  pname = "plannotator-tui";
  version = "0.24.0";

  src = fetchurl {
    url = "https://github.com/plannotator/plannotator-tui/releases/download/v${version}/plannotator-tui-aarch64-apple-darwin";
    sha256 = "bf37ef58648de4995102b0ba1e58b395a6f805e3942ce7bec0c8d619ef07a52b";
  };

  dontUnpack = true;

  installPhase = ''
    runHook preInstall
    install -Dm755 $src $out/bin/plannotator-tui
    runHook postInstall
  '';

  meta = {
    description = "Annotate Markdown or diffs in the terminal and send the review to your agent";
    homepage = "https://github.com/plannotator/plannotator-tui";
    license = lib.licenses.mit;
    platforms = [ "aarch64-darwin" ];
    mainProgram = "plannotator-tui";
  };
}
