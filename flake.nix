{
  description = "Baseline dev environment";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs =
    { self, nixpkgs }:
    let
      supportedSystems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAllSystems = nixpkgs.lib.genAttrs supportedSystems;
      nixpkgsFor = forAllSystems (system: import nixpkgs { inherit system; });
    in
    {
      devShells = forAllSystems (
        system:
        let
          pkgs = nixpkgsFor.${system};
        in
        {
          default = pkgs.mkShell {
            packages = with pkgs; [
              nodejs_24
              pnpm
              jq
              # PostgreSQL for development and tests: the dev cluster lives in .data/postgres
              # (pnpm db:up) and the tests start their own.
              postgresql_18
              # Browsers for the end-to-end tests. The ones Playwright downloads do not run on
              # NixOS, so nixpkgs provides them; @playwright/test in e2e/package.json must be
              # the same version as this package.
              playwright-driver.browsers
            ]
            # The client, and a daemon that scripts/docker.sh can run without root.
            ++ lib.optionals stdenv.isLinux [ docker ];

            shellHook = ''
              export PATH="$PWD/node_modules/.bin:$PATH"
              export PLAYWRIGHT_BROWSERS_PATH="${pkgs.playwright-driver.browsers}"
              export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
              export PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=true
            ''
            # The shell and tools of the Alpine image in which scripts/backup-db.sh runs on the
            # server. Not on PATH, where they would replace the usual tools: the backup tests put
            # them in front for the script alone.
            + pkgs.lib.optionalString pkgs.stdenv.isLinux ''
              export BASELINE_BUSYBOX_BIN="${pkgs.busybox}/bin"
            '';
          };
        }
      );
    };
}
