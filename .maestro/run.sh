#!/usr/bin/env bash
# Installs the given APK on the running emulator and walks the flows in order.
set -euo pipefail
app=com.heikyudev.miscostos
out="$PWD/smoke-test"
mkdir -p "$out"
adb install "$1"
adb logcat -c
# Nothing in the app may depend on a connection.
adb shell cmd connectivity airplane-mode enable
# hideKeyboard presses back, so a keyboard must really be on screen.
adb shell settings put secure show_ime_with_hard_keyboard 1
status=0
for flow in "$PWD"/.maestro/[0-9]*.yaml; do
  name="$(basename "$flow" .yaml)"
  mkdir -p "$out/$name"
  (cd "$out/$name" && maestro test "$flow" --format junit --output report.xml --debug-output debug --flatten-debug-output) || status=$?
done
adb logcat -d > "$out/logcat.txt"
# Other apps on the emulator may crash; only ours counts.
if grep -Eq "Process: $app([,: ]|$)|>>> $app <<<" "$out/logcat.txt"; then
  echo '::error::The app crashed'
  status=1
fi
exit "$status"
