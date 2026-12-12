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
      pythonTools = pkgs: [
        pkgs.basedpyright
        pkgs.ruff
        (python pkgs)
      ];
      nixTools = pkgs: [
        pkgs.deadnix
        pkgs.nixfmt
        pkgs.statix
      ];
    in
    {
      packages = forAllSystems (
        pkgs:
        let
          # A plugin as Hermes loads it, without what only builds or checks it. Named after the plugin:
          # Hermes' `extraPlugins` links each package under its derivation's name
          plugin =
            name: devOnly:
            pkgs.runCommandLocal name { } ''
              cp -r --no-preserve=mode ${./. + "/${name}"} $out
              cd $out
              rm -r ${lib.escapeShellArgs devOnly}
            '';
        in
        {
          wiki-browser = plugin "wiki-browser" [
            "src"
            "tests"
          ];
          honcho-browser = plugin "honcho-browser" [
            "scripts"
            "src"
            "tests"
            "tsconfig.json"
          ];
        }
      );

      checks = forAllSystems (pkgs: {
        nix = pkgs.runCommandLocal "nix-lint" { nativeBuildInputs = nixTools pkgs; } ''
          cd ${self}
          statix check .
          deadnix --fail .
          find . -name '*.nix' -exec nixfmt --check {} +
          touch $out
        '';

        python =
          pkgs.runCommandLocal "python-check"
            {
              nativeBuildInputs = [ pkgs.git ] ++ pythonTools pkgs;
            }
            ''
              # Keeps the scripts' executable bits, which ruff checks against their shebangs
              cp -r ${self} src
              chmod -R u+w src
              bash src/scripts/python-check.sh
              touch $out
            '';
      });

      # The gate, `bun run check`, runs in this shell
      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [
            pkgs.bun
            pkgs.git
            pkgs.nodejs_24
            pkgs.shellcheck
          ]
          ++ pythonTools pkgs
          ++ nixTools pkgs;
        };
      });

      formatter = forAllSystems (pkgs: pkgs.nixfmt-tree);
    };
}
