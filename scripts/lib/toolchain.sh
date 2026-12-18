# shellcheck shell=bash
# Sourced by the build scripts. Finds, or downloads when missing, everything an Android build needs,
# so a fresh clone builds on a machine that has never built an Android app:
#
#   Node 22 · JDK 17 · Android command-line tools (licenses accepted) · the platform, build tools
#   and NDK that React Native asks for · the npm packages in package-lock.json
#
# Tools found on the machine are used as they are (ANDROID_HOME, JAVA_HOME, the default SDK folder,
# `node` and `java` on PATH). Anything missing is downloaded once into $STITCHFLOW_TOOLS_DIR
# (default ~/.stitchflow-build) and reused by later builds. Gradle itself comes from the Gradle
# wrapper of the generated android/ project. Supports macOS and Linux (Windows: use WSL).
#
# Settings (environment variables):
#   STITCHFLOW_TOOLS_DIR    where downloaded tools go (default ~/.stitchflow-build)
#   STITCHFLOW_ISOLATED=1   ignore tools already on the machine and use only downloaded ones
#   BUILD_NUMBER            the Android versionCode to use instead of the automatic one

TOOLS_DIR="${STITCHFLOW_TOOLS_DIR:-$HOME/.stitchflow-build}"
NODE_MAJOR=22
JDK_MAJOR=17
# Build numbers count minutes since this moment (2026-01-01T00:00:00Z).
BUILD_NUMBER_EPOCH=1767225600

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
info() { printf '    %s\n' "$*"; }
fail() {
  printf '\n\033[1;31mBuild setup failed: %s\033[0m\n' "$*" >&2
  exit 1
}

isolated() { [[ "${STITCHFLOW_ISOLATED:-0}" == 1 ]]; }

detect_platform() {
  case "$(uname -s)" in
    Darwin) OS=mac ;;
    Linux) OS=linux ;;
    *) fail "unsupported system $(uname -s). On Windows, run this script inside WSL (Ubuntu)." ;;
  esac
  case "$(uname -m)" in
    arm64 | aarch64) ARCH=arm64 ;;
    x86_64 | amd64) ARCH=x64 ;;
    *) fail "unsupported processor $(uname -m)." ;;
  esac
}

require_system_tools() {
  local missing=() tool
  for tool in curl tar unzip; do
    command -v "$tool" >/dev/null 2>&1 || missing+=("$tool")
  done
  if ((${#missing[@]} > 0)); then
    if [[ $OS == mac ]]; then
      fail "missing ${missing[*]}. Install them with: xcode-select --install"
    fi
    fail "missing ${missing[*]}. Install them with: sudo apt-get install -y ${missing[*]}"
  fi
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

sha1_of() {
  if command -v sha1sum >/dev/null 2>&1; then sha1sum "$1" | cut -d' ' -f1; else shasum -a 1 "$1" | cut -d' ' -f1; fi
}

# download <url> <file>: resumable, retried, fails on HTTP errors.
download() {
  info "Downloading $1"
  curl --fail --location --progress-bar --retry 5 --retry-delay 3 --continue-at - --output "$2" "$1" ||
    curl --fail --location --progress-bar --retry 5 --retry-delay 3 --output "$2" "$1" ||
    fail "could not download $1. Check the internet connection and run the script again."
}

# ---------------------------------------------------------------------------------------- Node 22
node_major_of() { "$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }

ensure_node() {
  log "Node.js $NODE_MAJOR or newer"
  if ! isolated && command -v node >/dev/null 2>&1 && (($(node_major_of node) >= NODE_MAJOR)); then
    info "Using $(command -v node) ($(node --version))"
    return
  fi
  local platform="darwin"
  [[ $OS == linux ]] && platform="linux"
  local node_arch="$ARCH"
  local home="$TOOLS_DIR/node-$NODE_MAJOR"
  if [[ ! -x "$home/bin/node" ]]; then
    mkdir -p "$TOOLS_DIR"
    local base="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"
    local sums="$TOOLS_DIR/node-SHASUMS256.txt"
    download "$base/SHASUMS256.txt" "$sums"
    local name
    name=$(grep -oE "node-v[0-9.]+-${platform}-${node_arch}\.tar\.gz" "$sums" | head -1)
    [[ -n "$name" ]] || fail "no Node.js $NODE_MAJOR download for ${platform}-${node_arch}."
    download "$base/$name" "$TOOLS_DIR/$name"
    [[ "$(sha256_of "$TOOLS_DIR/$name")" == "$(grep " $name\$" "$sums" | cut -d' ' -f1)" ]] ||
      fail "the Node.js download is damaged (checksum mismatch). Run the script again."
    rm -rf "$home" "$TOOLS_DIR/node-extract"
    mkdir -p "$TOOLS_DIR/node-extract"
    tar -xzf "$TOOLS_DIR/$name" -C "$TOOLS_DIR/node-extract"
    mv "$TOOLS_DIR/node-extract/${name%.tar.gz}" "$home"
    rm -rf "$TOOLS_DIR/node-extract" "$TOOLS_DIR/$name" "$sums"
  fi
  export PATH="$home/bin:$PATH"
  info "Using $home/bin/node ($(node --version))"
}

# ----------------------------------------------------------------------------------------- JDK 17
java_major_of() {
  "$1/bin/java" -XshowSettings:properties -version 2>&1 |
    awk -F'= ' '/java.specification.version/ {print $2; exit}'
}

ensure_jdk() {
  log "Java (JDK $JDK_MAJOR)"
  local candidate
  if ! isolated; then
    for candidate in \
      "${JAVA_HOME:-}" \
      "$( [[ $OS == mac ]] && /usr/libexec/java_home -v "$JDK_MAJOR" 2>/dev/null)" \
      "$(command -v javac >/dev/null 2>&1 && dirname "$(dirname "$(readlink -f "$(command -v javac)" 2>/dev/null || command -v javac)")")"; do
      # On macOS /usr/bin/javac is only a stub that offers to install Java: never ask it.
      [[ $OS == mac && "$candidate" == /usr ]] && continue
      if [[ -n "$candidate" && -x "$candidate/bin/javac" && "$(java_major_of "$candidate")" == "$JDK_MAJOR" ]]; then
        export JAVA_HOME="$candidate"
        export PATH="$JAVA_HOME/bin:$PATH"
        info "Using $JAVA_HOME"
        return
      fi
    done
  fi
  local home="$TOOLS_DIR/jdk-$JDK_MAJOR"
  if [[ ! -x "$home/bin/javac" ]]; then
    mkdir -p "$TOOLS_DIR"
    local jdk_arch="x64"
    [[ $ARCH == arm64 ]] && jdk_arch="aarch64"
    # Eclipse Temurin, the free OpenJDK build: the latest JDK 17 release for this machine.
    local api="https://api.adoptium.net/v3/assets/latest/$JDK_MAJOR/hotspot?architecture=$jdk_arch&image_type=jdk&os=$OS&vendor=eclipse"
    local meta="$TOOLS_DIR/jdk-meta.json"
    download "$api" "$meta"
    local link checksum
    link=$(node -p "JSON.parse(require('fs').readFileSync('$meta','utf8'))[0].binary.package.link")
    checksum=$(node -p "JSON.parse(require('fs').readFileSync('$meta','utf8'))[0].binary.package.checksum")
    download "$link" "$TOOLS_DIR/jdk.tar.gz"
    [[ "$(sha256_of "$TOOLS_DIR/jdk.tar.gz")" == "$checksum" ]] ||
      fail "the JDK download is damaged (checksum mismatch). Run the script again."
    rm -rf "$home" "$TOOLS_DIR/jdk-extract"
    mkdir -p "$TOOLS_DIR/jdk-extract"
    tar -xzf "$TOOLS_DIR/jdk.tar.gz" -C "$TOOLS_DIR/jdk-extract"
    local top
    top=$(find "$TOOLS_DIR/jdk-extract" -mindepth 1 -maxdepth 1 -type d | head -1)
    # macOS archives keep the JDK under Contents/Home.
    if [[ -d "$top/Contents/Home" ]]; then mv "$top/Contents/Home" "$home"; else mv "$top" "$home"; fi
    rm -rf "$TOOLS_DIR/jdk-extract" "$TOOLS_DIR/jdk.tar.gz" "$meta"
  fi
  export JAVA_HOME="$home"
  export PATH="$JAVA_HOME/bin:$PATH"
  info "Using $JAVA_HOME"
}

# ------------------------------------------------------------------------------------ Android SDK
find_sdkmanager() {
  local candidate
  for candidate in "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "$ANDROID_HOME"/cmdline-tools/*/bin/sdkmanager; do
    if [[ -x "$candidate" ]]; then
      echo "$candidate"
      return
    fi
  done
}

install_cmdline_tools() {
  local repo="$TOOLS_DIR/android-repository.xml"
  mkdir -p "$TOOLS_DIR"
  download "https://dl.google.com/android/repository/repository2-3.xml" "$repo"
  # The newest command-line tools archive for this system, and its SHA-1 from Google's index.
  local found name checksum
  found=$(node -e "
    const xml = require('fs').readFileSync('$repo', 'utf8');
    const os = '$OS' === 'mac' ? 'mac' : 'linux';
    let best = null;
    for (const block of xml.split('<complete>').slice(1)) {
      const url = block.match(new RegExp('<url>(commandlinetools-' + os + '-(\\\\d+)_latest\\\\.zip)</url>'));
      const sum = block.match(/<checksum[^>]*>([0-9a-f]{40})<\/checksum>/);
      if (url && sum && (!best || Number(url[2]) > best.build)) {
        best = { name: url[1], build: Number(url[2]), sum: sum[1] };
      }
    }
    if (best) console.log(best.name + ' ' + best.sum);
  ")
  name=${found% *}
  checksum=${found#* }
  [[ -n "$name" ]] || fail "could not find the Android command-line tools in Google's index."
  download "https://dl.google.com/android/repository/$name" "$TOOLS_DIR/$name"
  [[ "$(sha1_of "$TOOLS_DIR/$name")" == "$checksum" ]] ||
    fail "the Android command-line tools download is damaged (checksum mismatch). Run the script again."
  rm -rf "$TOOLS_DIR/cmdline-extract"
  mkdir -p "$TOOLS_DIR/cmdline-extract" "$ANDROID_HOME/cmdline-tools"
  unzip -q "$TOOLS_DIR/$name" -d "$TOOLS_DIR/cmdline-extract"
  rm -rf "$ANDROID_HOME/cmdline-tools/latest"
  mv "$TOOLS_DIR/cmdline-extract/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  rm -rf "$TOOLS_DIR/cmdline-extract" "$TOOLS_DIR/$name" "$repo"
}

ensure_android_sdk() {
  log "Android SDK"
  local default_sdk="$HOME/Android/Sdk"
  [[ $OS == mac ]] && default_sdk="$HOME/Library/Android/sdk"
  if isolated; then
    ANDROID_HOME="$TOOLS_DIR/android-sdk"
  elif [[ -n "${ANDROID_HOME:-}" ]]; then
    :
  elif [[ -n "${ANDROID_SDK_ROOT:-}" ]]; then
    ANDROID_HOME="$ANDROID_SDK_ROOT"
  elif [[ -d "$default_sdk" ]]; then
    ANDROID_HOME="$default_sdk"
  else
    ANDROID_HOME="$TOOLS_DIR/android-sdk"
  fi
  export ANDROID_HOME
  export ANDROID_SDK_ROOT="$ANDROID_HOME"
  mkdir -p "$ANDROID_HOME"
  info "Using $ANDROID_HOME"

  SDKMANAGER=$(find_sdkmanager)
  if [[ -z "$SDKMANAGER" ]]; then
    info "Command-line tools missing: installing them"
    install_cmdline_tools
    SDKMANAGER=$(find_sdkmanager)
    [[ -n "$SDKMANAGER" ]] || fail "the Android command-line tools did not install."
  fi

  # Accept the SDK licenses so the build may download what it needs. `yes` stops when sdkmanager
  # closes its input, which is not an error.
  info "Accepting the Android SDK licenses"
  (yes 2>/dev/null | "$SDKMANAGER" --sdk_root="$ANDROID_HOME" --licenses >/dev/null 2>&1) || true
  [[ -f "$ANDROID_HOME/licenses/android-sdk-license" ]] ||
    fail "the Android SDK licenses could not be accepted. Run: $SDKMANAGER --licenses"
}

# Reads a value from React Native's Android version catalog (node_modules must be installed).
rn_android_version() {
  awk -F'"' -v key="$1" '$0 ~ "^" key " *=" {print $2; exit}' node_modules/react-native/gradle/libs.versions.toml
}

ensure_android_packages() {
  log "Android SDK packages"
  local compile_sdk build_tools ndk platform
  compile_sdk=$(rn_android_version compileSdk)
  build_tools=$(rn_android_version buildTools)
  ndk=$(rn_android_version ndkVersion)
  [[ -n "$compile_sdk" && -n "$build_tools" && -n "$ndk" ]] ||
    fail "could not read the Android versions from node_modules/react-native."
  # Newer platforms are published as e.g. "android-37.0"; take whichever form the index lists.
  platform=$("$SDKMANAGER" --sdk_root="$ANDROID_HOME" --list 2>/dev/null |
    grep -oE "platforms;android-${compile_sdk}(\.[0-9]+)?" | sort -u | head -1)
  [[ -n "$platform" ]] || platform="platforms;android-${compile_sdk}"
  local packages=("platform-tools" "$platform" "build-tools;$build_tools" "ndk;$ndk") missing=() package dir
  for package in "${packages[@]}"; do
    dir="$ANDROID_HOME/${package//;//}"
    [[ -d "$dir" ]] || missing+=("$package")
  done
  if ((${#missing[@]} == 0)); then
    info "Installed: ${packages[*]}"
    return
  fi
  info "Installing: ${missing[*]} (the NDK is about 1 GB the first time)"
  "$SDKMANAGER" --sdk_root="$ANDROID_HOME" --install "${missing[@]}" >/dev/null ||
    fail "sdkmanager could not install ${missing[*]}."
}

# ------------------------------------------------------------------------------------ npm packages
ensure_npm_packages() {
  log "npm packages"
  # npm ci installs exactly package-lock.json. It runs again only when the lockfile changed since
  # the last install, or node_modules is missing.
  local marker="node_modules/.stitchflow-lock-sha256" wanted
  wanted=$(sha256_of package-lock.json)
  if [[ -f "$marker" && "$(cat "$marker")" == "$wanted" && -d node_modules/react-native ]]; then
    info "Up to date with package-lock.json"
    return
  fi
  npm ci --no-audit --no-fund --prefer-offline ||
    fail "npm ci failed. If package.json changed, run npm install, commit package-lock.json, and try again."
  echo "$wanted" >"$marker"
}

# ------------------------------------------------------------------------------------ build number
# The Android versionCode: minutes since 2026-01-01 UTC, so every build is higher than the last one
# on any machine, with nothing to commit. BUILD_NUMBER overrides it.
next_build_number() {
  if [[ -n "${BUILD_NUMBER:-}" ]]; then
    [[ "$BUILD_NUMBER" =~ ^[1-9][0-9]*$ ]] || fail "BUILD_NUMBER must be a positive whole number."
    echo "$BUILD_NUMBER"
    return
  fi
  echo $((($(date -u +%s) - BUILD_NUMBER_EPOCH) / 60))
}

# Everything a local Gradle build needs, in order (npm packages before the SDK packages, whose
# versions come from node_modules/react-native).
setup_toolchain() {
  detect_platform
  require_system_tools
  ensure_node
  ensure_npm_packages
  ensure_jdk
  ensure_android_sdk
  ensure_android_packages
}
