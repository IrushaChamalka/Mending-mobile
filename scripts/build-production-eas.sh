#!/usr/bin/env bash
# For later, when the app ships: builds a release APK on this machine, signed with the app's private
# release key that EAS keeps (never stored in the repo). Unlike build-test-apk.sh and
# build-production-apk.sh (public debug key), its APKs can be updated by later EAS-signed builds,
# including cloud builds, and the key is the one a store listing would use.
#
#   scripts/build-production-eas.sh                       # eas.json "hosted-test": http://3.88.233.218:3000
#   PROFILE=preview scripts/build-production-eas.sh       # needs an https:// EXPO_PUBLIC_API_URL in EAS env
#   scripts/build-production-eas.sh --non-interactive     # extra arguments go to `eas build`
#
# Needs an Expo account with access to the @irusha/stitchflow project: the script asks you to sign
# in (`eas login`) when needed, or uses EXPO_TOKEN. Everything else missing (Node, JDK 17, Android
# SDK and NDK, npm packages, eas-cli) is downloaded as for the other build scripts. The build number
# is EAS's own counter for the project ("autoIncrement" in eas.json), raised on every build.
#
# The project is copied with uncommitted changes but without git-ignored files, so .env is not used:
# the profile's env in eas.json (and EAS environment variables) decide the API URL.
# Output: dist/stitchflow-<profile>-<version>-eas.apk
set -euo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=scripts/lib/toolchain.sh
source scripts/lib/toolchain.sh

PROFILE="${PROFILE:-hosted-test}"
setup_toolchain

log "EAS build settings"
build_type=$(node -p "require('./eas.json').build['$PROFILE']?.android?.buildType ?? ''")
[[ "$build_type" == apk ]] || fail "profile \"$PROFILE\" does not build an APK (android.buildType in eas.json)."

# An installed eas-cli avoids a download on every run; eas.json sets the minimum version.
if command -v eas >/dev/null 2>&1; then eas=(eas); else eas=(npx --yes eas-cli@latest); fi
if [[ -z "${EXPO_TOKEN:-}" ]] && ! "${eas[@]}" whoami >/dev/null 2>&1; then
  [[ -t 0 ]] || fail "not signed in to Expo. Run \`${eas[*]} login\` first, or set EXPO_TOKEN."
  info "Sign in with an Expo account that can access the @irusha/stitchflow project:"
  "${eas[@]}" login
fi

# The build runs a fresh `npm ci` in a temporary folder: EAS picks npm from package-lock.json. Use
# npm's cache first, download a few files at a time and retry slow ones, and skip the audit.
export npm_config_prefer_offline=true
export npm_config_audit=false
export npm_config_maxsockets=4
export npm_config_fetch_retries=5
export npm_config_fetch_retry_mintimeout=20000
export npm_config_fetch_retry_maxtimeout=120000
# Phones only by default; ARCHITECTURES=arm64-v8a,armeabi-v7a,x86_64 adds the emulator.
export ORG_GRADLE_PROJECT_reactNativeArchitectures="${ARCHITECTURES:-arm64-v8a,armeabi-v7a}"

version=$(node -p "require('./package.json').version")
output="dist/stitchflow-${PROFILE}-${version}-eas.apk"
mkdir -p dist
info "Profile: $PROFILE · signing key: EAS-managed release key"

log "Building with eas build --local"
"${eas[@]}" build --platform android --profile "$PROFILE" --local --output "$output" "$@"
log "Done"
info "APK: $(pwd)/$output"
