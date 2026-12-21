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

          # Building the Android app. A shell of its own, because the Android SDK is several
          # gigabytes and under Google's licence, which entering this shell accepts.
          pkgsAndroid = import nixpkgs {
            inherit system;
            config.allowUnfree = true;
            config.android_sdk.accept_license = true;
          };
          # The versions Flutter asks for (FlutterExtension.kt of the same release). The SDK in the
          # store is read-only, so Gradle cannot download what is missing: change them together
          # with Flutter.
          android = pkgsAndroid.androidenv.composeAndroidPackages {
            platformVersions = [ "36" ];
            buildToolsVersions = [
              "36.0.0"
              "35.0.0"
            ];
            includeNDK = true;
            ndkVersions = [ "28.2.13676358" ];
            cmakeVersions = [ "3.22.1" ];
            includeEmulator = true;
            includeSystemImages = true;
            systemImageTypes = [ "google_apis" ];
            abiVersions = [ "x86_64" ];
          };
          androidHome = "${android.androidsdk}/libexec/android-sdk";
        in
        {
          mobile = pkgsAndroid.mkShell {
            packages = with pkgsAndroid; [
              nodejs_24
              pnpm
              jq
              # The API with its throwaway database, which the tests on the emulator talk to.
              postgresql_18
              flutter
              jdk17
              android.androidsdk
              # Publishes releases (pnpm mobile:release).
              gh
            ];

            ANDROID_HOME = androidHome;
            ANDROID_SDK_ROOT = androidHome;
            JAVA_HOME = "${pkgsAndroid.jdk17.home}";
            # The aapt2 that Gradle downloads is linked against a loader NixOS does not have.
            GRADLE_OPTS = "-Dorg.gradle.project.android.aapt2FromMavenOverride=${androidHome}/build-tools/36.0.0/aapt2";

            shellHook = ''
              export PATH="$PWD/node_modules/.bin:$PATH"
              # The tests that run on this machine open a real SQLite database.
              export LD_LIBRARY_PATH="${pkgsAndroid.sqlite.out}/lib''${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
              # The virtual phone of this project, apart from any others on this machine.
              # The key that signs the app is in there. Opened in another folder, the shell would have a new one made,
              # and a phone refuses an app signed with another key than the one it has.
              android="$(git rev-parse --show-toplevel 2>/dev/null || echo "$PWD")/.data/android"
              export ANDROID_USER_HOME="$android"
              export ANDROID_AVD_HOME="$android/avd"
            '';
          };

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
