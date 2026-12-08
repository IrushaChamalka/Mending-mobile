#!/usr/bin/env bash
# Builds a release APK on this machine, signed with the app's EAS-managed keystore: the same key the
# cloud builds use, downloaded for the build and never stored in the repo. Unlike build-test-apk.sh
# (debug key), the result can be updated by later builds signed with the same key.
#
#   scripts/build-release-apk.sh                       # eas.json "hosted-test": http://3.88.233.218:3000
#   PROFILE=preview scripts/build-release-apk.sh       # needs an https:// EXPO_PUBLIC_API_URL in EAS env
#   scripts/build-release-apk.sh --non-interactive     # extra arguments go to `eas build`
#
# Needs Bun, `eas login` (or EXPO_TOKEN), JDK 17 and an Android SDK with the NDK. The project is copied
# with uncommitted changes but without git-ignored files, so .env is not used: the profile's env in
# eas.json (and EAS environment variables) decide the API URL. Output: dist/stitchflow-<profile>-<version>.apk
set -euo pipefail
cd "$(dirname "$0")/.."

PROFILE="${PROFILE:-hosted-test}"
build_type=$(bun -p "require('./eas.json').build['$PROFILE']?.android?.buildType ?? ''")
if [[ "$build_type" != apk ]]; then
  echo "Profile \"$PROFILE\" does not build an APK (android.buildType in eas.json)." >&2
  exit 1
fi

# The SDK location Android Studio and `sdkmanager --sdk_root` use on macOS.
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export JAVA_HOME="${JAVA_HOME:-$(/usr/libexec/java_home -v 17)}"
# The build runs a fresh `npm ci` in a temporary folder: EAS picks npm from package-lock.json, not from
# what runs this script. Use npm's cache first, download a few files at a time and retry slow ones, and
# skip the security audit, whose registry requests can fail the install on a slow connection.
export npm_config_prefer_offline=true
export npm_config_audit=false
export npm_config_maxsockets=4
export npm_config_fetch_retries=5
export npm_config_fetch_retry_mintimeout=20000
export npm_config_fetch_retry_maxtimeout=120000
# Phones only by default; ARCHITECTURES=arm64-v8a,armeabi-v7a,x86_64 adds the emulator.
export ORG_GRADLE_PROJECT_reactNativeArchitectures="${ARCHITECTURES:-arm64-v8a,armeabi-v7a}"

version=$(bun -p "require('./package.json').version")
output="dist/stitchflow-${PROFILE}-${version}.apk"
mkdir -p dist

# An installed eas-cli avoids a registry download on every run; eas.json sets the minimum version.
if command -v eas >/dev/null; then eas=(eas); else eas=(bunx eas-cli@latest); fi
"${eas[@]}" build --platform android --profile "$PROFILE" --local --output "$output" "$@"
echo "APK: $(pwd)/$output"
