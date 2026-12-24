#!/usr/bin/env bash
# The mobile app (apps/mobile). Run it in its own shell, which has Flutter and the Android SDK:
#
#   nix develop .#mobile -c pnpm mobile:check      analyse the code and run the tests
#   nix develop .#mobile -c pnpm mobile:emulator   start an Android emulator and wait until it is up
#   nix develop .#mobile -c pnpm mobile:dev        run the app, with hot reload, against `pnpm dev`
#   nix develop .#mobile -c pnpm mobile:pair       pair a phone for wireless debugging, once
#   nix develop .#mobile -c pnpm mobile:phone      the same on a phone, over Wi-Fi or USB, against `pnpm dev` in the network
#   nix develop .#mobile -c pnpm mobile:build      build the APK to install on a phone
#   nix develop .#mobile -c pnpm mobile:strap-check   build the app that looks at what a real strap says (tool/strap_check.dart)
#   nix develop .#mobile -c pnpm mobile:release    build it and publish it as a release on GitHub
#   nix develop .#mobile -c pnpm mobile:e2e        the scenarios, on the emulator and a real server
#
# BASELINE_URL is the address the login screen starts with, for example https://baseline.example.com.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
app="$root/apps/mobile"
avd=baseline
api_port=8799
# The certificate every published APK is signed with. A phone accepts an update only from the same one,
# and a debug key differs from computer to computer, so a release signed with another is not published.
# 0.1.0 was signed with another key (f899c9e4…), which this computer does not have.
release_cert=8511314e74d1bb37c76385d652e52bb5bf7811d3d48aa06ae971de5f55eb98fb

command -v flutter >/dev/null || {
  echo "Flutter is missing here. Use: nix develop .#mobile -c pnpm mobile:${1:-check}" >&2
  exit 1
}

# The emulator this script starts, not a phone that happens to be plugged in.
serial=emulator-5580

running() { adb -s "$serial" shell getprop sys.boot_completed 2>/dev/null | grep -q 1; }

emulator_up() {
  if running; then return; fi
  if [ ! -d "$ANDROID_AVD_HOME/$avd.avd" ]; then
    mkdir -p "$ANDROID_AVD_HOME"
    echo no | avdmanager create avd --name "$avd" --package 'system-images;android-36;google_apis;x86_64' --device pixel_7 >/dev/null
  fi
  echo "Starting the emulator…"
  nohup emulator -avd "$avd" -port 5580 -no-snapshot -no-boot-anim -no-audio -gpu swiftshader_indirect ${EMULATOR_ARGS:-} >"$ANDROID_AVD_HOME/$avd.log" 2>&1 &
  for _ in $(seq 180); do
    if running; then return; fi
    sleep 1
  done
  echo "The emulator did not start. Its log: $ANDROID_AVD_HOME/$avd.log" >&2
  exit 1
}

url_define() { [ -z "${BASELINE_URL:-}" ] || echo "--dart-define=BASELINE_URL=$BASELINE_URL"; }

cd "$app"
case "${1:-}" in
  check)
    flutter pub get >/dev/null
    dart format --output=none --set-exit-if-changed lib test integration_test tool
    flutter analyze --no-pub
    flutter test --no-pub
    ;;
  emulator)
    emulator_up
    echo "$serial is up."
    ;;
  dev)
    emulator_up
    # On the emulator 10.0.2.2 is this computer.
    BASELINE_URL="${BASELINE_URL:-http://10.0.2.2:8787}"
    flutter run -d "$serial" $(url_define)
    ;;
  pair)
    # Wireless debugging, once per phone (Android 11+): Developer options → Wireless debugging →
    # Pair device with pairing code. The address and code are the ones that screen shows.
    [ -n "${2:-}" ] || { echo "Usage: pnpm mobile:pair <address:port> [code], from Wireless debugging → Pair device with pairing code." >&2; exit 1; }
    adb pair "$2" ${3:-} || {
      echo "Pairing failed. The pairing window must stay open on the phone while this runs, and each code works once: open it again and use the new address and code." >&2
      exit 1
    }
    echo "Paired. Now: pnpm mobile:phone <address:port>, with the address shown under Wireless debugging (not the pairing one)."
    ;;
  phone)
    # A phone over Wi-Fi (wireless debugging, see `pair`) or plugged in by USB, talking to
    # `pnpm dev` over the network: this computer's address in it, port 8787. Only a debug build
    # accepts plain http. The address of a phone over Wi-Fi changes each time wireless debugging is
    # turned on, so it is given here rather than kept.
    if [ -n "${2:-}" ]; then
      # adb says whether it worked only in its output, its exit status is 0 either way. An address
      # nobody answers at would keep it waiting for minutes.
      connected="$(timeout 15 adb connect "$2" 2>&1 || true)"
      case "$connected" in
        "connected to"* | "already connected to"*) ;;
        *)
          echo "Could not connect to $2 (${connected:-no answer}). Is wireless debugging on, the phone paired (pnpm mobile:pair) and in this network?" >&2
          exit 1
          ;;
      esac
      phone="$2"
    else
      phone="${PHONE_SERIAL:-$(adb devices | awk 'NR > 1 && $2 == "device" && $1 !~ /^emulator-/ { print $1; exit }')}"
    fi
    if [ -z "$phone" ]; then
      echo "No phone found. Over Wi-Fi: pnpm mobile:pair once, then pnpm mobile:phone <address:port>. By USB: turn on USB debugging and plug it in." >&2
      exit 1
    fi
    if [ -z "${BASELINE_URL:-}" ]; then
      address="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{ for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit } }')"
      [ -n "$address" ] || { echo "Could not find this computer's address in the network. Set BASELINE_URL=http://<address>:8787." >&2; exit 1; }
      BASELINE_URL="http://$address:8787"
    fi
    echo "The app on $phone will talk to $BASELINE_URL (the phone must be in the same network, and the firewall must let port 8787 in)."
    flutter run -d "$phone" $(url_define)
    ;;
  build)
    flutter build apk --release $(url_define)
    [ -f android/key.properties ] || echo "Signed with the debug key: see README, \"Aplikacja na Androida\"."
    ;;
  strap-check)
    # It takes the place of the app, with its data, for as long as it is needed. A phone lets it in only
    # when it is signed with the same key: otherwise the app would have to be removed first, and the
    # strap does not give a second time what it gave already.
    flutter build apk --release -t tool/strap_check.dart
    apk=build/app/outputs/flutter-apk/app-release.apk
    cert="$("$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs "$apk" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p')"
    [ "$cert" = "$release_cert" ] || {
      echo "Signed with another key ($cert) than the published releases: a phone would take this only after the app is removed, with all the strap gave. Nothing was copied." >&2
      rm -f build/strap-check.apk
      exit 1
    }
    cp "$apk" build/strap-check.apk
    echo "Install $app/build/strap-check.apk over the app, and afterwards the app over it (pnpm mobile:build)."
    ;;
  release)
    cd "$root"
    version="$(sed -n 's/^version: *\([^+ ]*\).*/\1/p' apps/mobile/pubspec.yaml)"
    tag="v$version"
    [ -z "$(git status --porcelain)" ] || { echo "There are uncommitted changes: a release is built from a commit." >&2; exit 1; }
    git fetch -q origin master
    commit="$(git rev-parse HEAD)"
    git merge-base --is-ancestor "$commit" origin/master || { echo "This commit is not on origin/master yet. Merge and push it first." >&2; exit 1; }
    gh auth status >/dev/null || exit 1
    if [ -n "$(git ls-remote --tags origin "refs/tags/$tag")" ]; then
      echo "$tag is already published. Raise the version in apps/mobile/pubspec.yaml, also the number after the plus." >&2
      exit 1
    fi
    # Anybody can download it, so it never carries the address of a server.
    (cd "$app" && flutter build apk --release)
    out="$(mktemp -d)"
    trap 'rm -rf "$out"' EXIT
    apk="$out/baseline-$version.apk"
    cp "$app/build/app/outputs/flutter-apk/app-release.apk" "$apk"
    cert="$("$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs "$apk" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p')"
    [ "$cert" = "$release_cert" ] || { echo "Signed with another key ($cert) than the published releases: phones would refuse the update. See README, \"Klucz podpisu\"." >&2; exit 1; }
    (cd "$out" && sha256sum "baseline-$version.apk" >"baseline-$version.apk.sha256")
    gh release create "$tag" "$apk" "$apk.sha256" --target "$commit" --title "Baseline $version" --generate-notes
    ;;
  e2e)
    emulator_up
    cd "$root"
    E2E_API_ONLY=1 E2E_PORT=$api_port pnpm --filter @baseline/api exec tsx scripts/e2e-server.ts &
    server=$!
    # The scenarios install the app anew. The notification "now" needs a permission that a person gives
    # in a window of Android, which a scenario cannot reach. Reading the use of the phone is allowed on
    # a page of the settings, which it cannot reach either.
    while :; do
      adb -s "$serial" shell pm grant io.github.nei7.baseline android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
      adb -s "$serial" shell appops set io.github.nei7.baseline GET_USAGE_STATS allow >/dev/null 2>&1 || true
      sleep 2
    done &
    granting=$!
    trap 'kill $server $granting 2>/dev/null || true' EXIT
    for _ in $(seq 60); do
      if curl -sf "http://127.0.0.1:$api_port/api/health" >/dev/null; then break; fi
      sleep 1
    done
    cd "$app"
    flutter test integration_test -d "$serial" --dart-define=BASELINE_URL="http://10.0.2.2:$api_port"
    ;;
  *)
    sed -n '2,16p' "$0"
    exit 1
    ;;
esac
