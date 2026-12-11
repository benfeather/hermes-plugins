{
  description = "Plugins for the Hermes agent";

  inputs.nixpkgs.url = "github:nixos/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      inherit (nixpkgs) lib;
      forAllSystems =
        f:
        lib.genAttrs [
          "aarch64-darwin"
          "aarch64-linux"
          "x86_64-darwin"
          "x86_64-linux"
        ] (system: f nixpkgs.legacyPackages.${system});
      # The Python the dashboard backend runs on inside Hermes, as far as its imports go
      python = pkgs: pkgs.python3.withPackages (ps: [ ps.fastapi ]);
    in
    {
      packages = forAllSystems (pkgs: {
        # Named after the plugin: Hermes' `extraPlugins` links each package under its derivation's name
        wiki-browser = pkgs.runCommandLocal "wiki-browser" { } ''
          cp -r --no-preserve=mode ${./wiki-browser} $out
          rm -r $out/tests
        '';
      });

      checks = forAllSystems (pkgs: {
        lint =
          pkgs.runCommandLocal "lint"
            {
              nativeBuildInputs = with pkgs; [
                basedpyright
                deadnix
                nixfmt
                ruff
                statix
              ];
            }
            ''
              cd ${self}
              statix check .
              deadnix --fail .
              find . -name '*.nix' -exec nixfmt --check {} +
              ruff check --no-cache .
              ruff format --check --no-cache .
              basedpyright --warnings --pythonpath ${lib.getExe (python pkgs)}
              touch $out
            '';

        wiki-browser =
          pkgs.runCommandLocal "wiki-browser-tests"
            {
              nativeBuildInputs = [
                pkgs.git
                pkgs.nodejs_24
                (python pkgs)
              ];
            }
            ''
              cd ${./wiki-browser}
              node --test --test-isolation=none --import ./tests/host-modules.mjs tests/markdown.test.mjs
              PYTHONPATH=dashboard python -B -m unittest discover --start-directory tests
              touch $out
            '';
      });

      formatter = forAllSystems (pkgs: pkgs.nixfmt-tree);
    };
}
