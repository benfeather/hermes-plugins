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
      # Python dependencies the plugins import inside Hermes
      python =
        pkgs:
        pkgs.python3.withPackages (ps: [
          ps.fastapi
          ps.av
          ps.edge-tts
        ]);
      pythonTools = pkgs: [
        pkgs.ffmpeg-headless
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
          # What a package adds to its plugin's own files
          extras.opus-loader = ''
            echo ${lib.getLib pkgs.libopus}/lib/libopus${pkgs.stdenv.hostPlatform.extensions.sharedLibrary} \
              >$out/libopus-path
          '';
          plugin =
            name:
            pkgs.runCommandLocal name { } ''
              mkdir $out
              cd ${./plugins + "/${name}"}
              cp --no-preserve=mode plugin.yaml __init__.py $out
              for dir in dashboard desktop; do
                if [ -d "$dir" ]; then cp -r --no-preserve=mode "$dir" $out; fi
              done
              ${extras.${name} or ""}
            '';
        in
        lib.genAttrs (builtins.attrNames (
          lib.filterAttrs (_: type: type == "directory") (builtins.readDir ./plugins)
        )) plugin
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
