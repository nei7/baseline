#!/usr/bin/env bash
# The mobile app (apps/mobile). Run it in its own shell, which has Flutter and the Android SDK:
#
#   nix develop .#mobile -c pnpm mobile:check      analyse the code and run the tests
#   nix develop .#mobile -c pnpm mobile:emulator   start an Android emulator and wait until it is up
#   nix develop .#mobile -c pnpm mobile:dev        run the app, with hot reload, against `pnpm dev`
#   nix develop .#mobile -c pnpm mobile:phone      the same on a phone plugged in by USB, over the network
#   nix develop .#mobile -c pnpm mobile:build      build the APK to install on a phone
#   nix develop .#mobile -c pnpm mobile:e2e        the scenarios, on the emulator and a real server
#
# BASELINE_URL is the address the login screen starts with, for example https://baseline.example.com.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
app="$root/apps/mobile"
avd=baseline
api_port=8799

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
    dart format --output=none --set-exit-if-changed lib test integration_test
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
  phone)
    # A phone plugged in by USB (or paired with `adb pair`), talking to `pnpm dev` over the network:
    # this computer's address in it, port 8787. Only a debug build accepts plain http.
    phone="${PHONE_SERIAL:-$(adb devices | awk 'NR > 1 && $2 == "device" && $1 !~ /^emulator-/ { print $1; exit }')}"
    if [ -z "$phone" ]; then
      echo "No phone found. Turn on USB debugging, plug it in and allow this computer on the phone; adb devices lists it." >&2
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
  e2e)
    emulator_up
    cd "$root"
    E2E_API_ONLY=1 E2E_PORT=$api_port pnpm --filter @baseline/api exec tsx scripts/e2e-server.ts &
    server=$!
    trap 'kill $server 2>/dev/null || true' EXIT
    for _ in $(seq 60); do
      if curl -sf "http://127.0.0.1:$api_port/api/health" >/dev/null; then break; fi
      sleep 1
    done
    cd "$app"
    flutter test integration_test -d "$serial" --dart-define=BASELINE_URL="http://10.0.2.2:$api_port"
    ;;
  *)
    sed -n '2,13p' "$0"
    exit 1
    ;;
esac
