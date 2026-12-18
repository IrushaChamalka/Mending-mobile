#!/usr/bin/env bash
# The local APK build behind scripts/build-test-apk.sh and scripts/build-production-apk.sh:
#
#   scripts/lib/build-local-apk.sh <test|production>
#
# 1. Sets up everything missing (scripts/lib/toolchain.sh): Node, npm packages, JDK, Android SDK.
# 2. Gives the build a new build number (Android versionCode), higher than every earlier build.
# 3. Regenerates android/ from app.config.ts (`expo prebuild --clean`) and builds a release APK
#    with Gradle, signed with the public React Native debug key (android/app/debug.keystore, the
#    same file on every machine). Any machine's APK therefore installs over an older one from any
#    other machine. Fine for testing and demos; never publish it to a store (scripts/build-production-eas.sh
#    builds with the app's private release key instead).
#
# Settings (environment variables; .env is ignored for these):
#   EXPO_PUBLIC_API_URL   backend URL (default: the hosted server http://3.88.233.218:3000)
#   ARCHITECTURES         CPU types (default arm64-v8a,armeabi-v7a: phones; add x86_64 for emulators)
#   BUILD_NUMBER          use this versionCode instead of the automatic one
#   KEEP_ANDROID=1        reuse the existing android/ folder instead of regenerating it (faster)
#   plus the toolchain settings in scripts/lib/toolchain.sh
#
# Output: dist/stitchflow-<variant>-<version>-<build number>.apk
set -euo pipefail
cd "$(dirname "$0")/../.."

# shellcheck source=scripts/lib/toolchain.sh
source scripts/lib/toolchain.sh

VARIANT="${1:-}"
[[ "$VARIANT" == test || "$VARIANT" == production ]] ||
  fail "usage: scripts/lib/build-local-apk.sh <test|production>"

DEFAULT_API_URL="http://3.88.233.218:3000"
started=$(date +%s)

setup_toolchain

log "Build settings"
# Shell values win over .env, so a developer's local .env never leaks into a shared APK.
export EXPO_PUBLIC_API_URL="${EXPO_PUBLIC_API_URL:-$DEFAULT_API_URL}"
export EXPO_PUBLIC_USE_MOCK_API=false
export EXPO_PUBLIC_SENTRY_ENABLE_IN_DEV=false
export EXPO_PUBLIC_ALLOW_INSECURE_HTTP=false
if [[ "$VARIANT" == production && "$EXPO_PUBLIC_API_URL" == https://* ]]; then
  export EXPO_PUBLIC_APP_ENV=production
else
  # A plain-HTTP backend is only allowed outside "production" (src/shared/config/env.ts), so the
  # demo production build against the HTTP-only hosted server is labelled "preview" for the app.
  export EXPO_PUBLIC_APP_ENV=preview
  if [[ "$EXPO_PUBLIC_API_URL" == http://* ]]; then
    export EXPO_PUBLIC_ALLOW_INSECURE_HTTP=true
  fi
fi
export NODE_ENV=production
export CI=1
APP_BUILD_NUMBER=$(next_build_number)
export APP_BUILD_NUMBER
version=$(node -p "require('./package.json').version")
info "Variant:      $VARIANT"
info "Version:      $version (build $APP_BUILD_NUMBER)"
info "Backend:      $EXPO_PUBLIC_API_URL"
info "App env:      $EXPO_PUBLIC_APP_ENV"
info "Signing key:  public debug key (android/app/debug.keystore)"

log "Generating the Android project from app.config.ts"
if [[ "${KEEP_ANDROID:-0}" == 1 && -d android ]]; then
  npx expo prebuild --platform android --no-install
else
  npx expo prebuild --platform android --no-install --clean
fi
# Expo inlines EXPO_PUBLIC_* while bundling: drop transforms cached with other values.
rm -rf node_modules/.cache/metro "${TMPDIR:-/tmp}"/metro-* 2>/dev/null || true

log "Building the APK with Gradle (the first build downloads Gradle and its libraries)"
(cd android && ./gradlew assembleRelease \
  -PreactNativeArchitectures="${ARCHITECTURES:-arm64-v8a,armeabi-v7a}" \
  --console=plain)

apk="android/app/build/outputs/apk/release/app-release.apk"
[[ -f "$apk" ]] || fail "Gradle finished but $apk is missing."
output="dist/stitchflow-${VARIANT}-${version}-${APP_BUILD_NUMBER}.apk"
mkdir -p dist
cp "$apk" "$output"

log "Done in $((($(date +%s) - started) / 60)) min"
info "APK:     $(pwd)/$output"
info "Size:    $(du -h "$output" | cut -f1)"
info "SHA-256: $(sha256_of "$output")"
info "Install: adb install -r \"$output\"   (or copy it to the phone and open it)"
