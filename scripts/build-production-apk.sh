#!/usr/bin/env bash
# Builds the production (demo) APK, on any Mac or Linux machine (Windows: WSL), without an Expo
# account: it downloads whatever is missing (Node, JDK 17, Android SDK and NDK, npm packages), gives
# the build a new build number, and signs with the public debug key.
#
#   scripts/build-production-apk.sh                                           # http://3.88.233.218:3000
#   EXPO_PUBLIC_API_URL=https://api.example.com scripts/build-production-apk.sh
#
# For now "production" is a demo build: like the test build, it is signed with the public debug
# key, so it must not go to a store. With an https:// backend it runs as a real production build
# (EXPO_PUBLIC_APP_ENV=production); against the HTTP-only hosted server it runs as "preview". The
# store build with the app's private key is scripts/build-production-eas.sh.
#
# Output: dist/stitchflow-production-<version>-<build number>.apk. Details and settings:
# scripts/lib/build-local-apk.sh and scripts/lib/toolchain.sh.
set -euo pipefail
exec "$(dirname "$0")/lib/build-local-apk.sh" production "$@"
