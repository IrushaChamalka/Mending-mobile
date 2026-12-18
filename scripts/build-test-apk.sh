#!/usr/bin/env bash
# Builds a test APK against the hosted test backend, on any Mac or Linux machine (Windows: WSL),
# without an Expo account: it downloads whatever is missing (Node, JDK 17, Android SDK and NDK,
# npm packages), gives the build a new build number, and signs with the public debug key.
#
#   scripts/build-test-apk.sh                                          # http://3.88.233.218:3000
#   EXPO_PUBLIC_API_URL=http://<host>:3000 scripts/build-test-apk.sh   # another backend
#
# Output: dist/stitchflow-test-<version>-<build number>.apk. Details and settings:
# scripts/lib/build-local-apk.sh and scripts/lib/toolchain.sh.
set -euo pipefail
exec "$(dirname "$0")/lib/build-local-apk.sh" test "$@"
