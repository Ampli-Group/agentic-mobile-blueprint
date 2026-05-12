#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

# --- npm dependencies (parallel) ---
echo "📦 Installing npm dependencies..."
(cd "$ROOT_DIR/mobile" && npm install) &
(cd "$ROOT_DIR/frontend" && npm install) &
(cd "$ROOT_DIR/trigger" && npm install) &
(cd "$ROOT_DIR/studio" && npm install) &
wait
echo "✓ npm dependencies installed"

# --- Maestro CLI (mobile testing) ---
if command -v maestro &>/dev/null; then
  echo "✓ Maestro $(maestro --version 2>/dev/null)"
else
  echo "📱 Installing Maestro CLI..."
  curl -Ls "https://get.maestro.mobile.dev" | bash
  export PATH="$PATH:$HOME/.maestro/bin"
  echo "✓ Maestro installed — restart your shell or run: export PATH=\"\$PATH:\$HOME/.maestro/bin\""
fi

# --- iOS Simulator ---
setup_ios_simulator() {
  echo ""
  echo "🍎 iOS Simulator"

  if [[ "$(uname)" != "Darwin" ]]; then
    echo "  ↳ Skipped (macOS only)"
    return
  fi

  # Xcode Command Line Tools alone are not enough — need full Xcode
  local xcode_path
  xcode_path="$(xcode-select -p 2>/dev/null || true)"
  if [[ -z "$xcode_path" || "$xcode_path" == "/Library/Developer/CommandLineTools" ]]; then
    echo "  ✗ Xcode not found"
    echo "  Install Xcode from the App Store, then re-run: mise run install"
    echo "  → https://apps.apple.com/app/xcode/id497799835"
    return
  fi
  echo "  ✓ Xcode: $xcode_path"

  # Check for at least one available iOS runtime
  if xcrun simctl list runtimes 2>/dev/null | grep -q "iOS.*com\.apple"; then
    echo "  ✓ iOS simulator runtime available"
    # Show available iPhone devices
    xcrun simctl list devices available 2>/dev/null \
      | grep "iPhone" | head -3 | sed 's/^/    /'
    return
  fi

  # Runtime missing — download it (Xcode 14+, requires several GB)
  echo "  ↓ Downloading iOS simulator runtime (this may take a while)..."
  if xcodebuild -downloadPlatform iOS 2>/dev/null; then
    echo "  ✓ iOS simulator runtime downloaded"
  else
    echo "  ✗ Could not auto-download iOS runtime"
    echo "  Open Xcode → Settings → Platforms → iOS → Download"
  fi
}

# --- Java JDK 17 (required for Android builds) ---
setup_java() {
  echo ""
  echo "☕ Java JDK 17"

  if [[ "$(uname)" != "Darwin" ]]; then
    echo "  ↳ Skipped (macOS only)"
    return
  fi

  # Check if JDK 17 is already active
  if java -version 2>&1 | grep -q "17\."; then
    echo "  ✓ Java 17: $(java -version 2>&1 | head -1)"
    return
  fi

  if ! command -v brew &>/dev/null; then
    echo "  ✗ Homebrew not found — install from https://brew.sh then re-run: mise run install"
    return
  fi

  echo "  Installing OpenJDK 17 via Homebrew..."
  brew install openjdk@17

  local jdk_home
  jdk_home="$(brew --prefix openjdk@17)/libexec/openjdk.jdk/Contents/Home"

  # Symlink so system Java wrappers can find it
  sudo ln -sfn "$(brew --prefix openjdk@17)/libexec/openjdk.jdk" \
    /Library/Java/JavaVirtualMachines/openjdk-17.jdk 2>/dev/null || true

  # Persist to shell profiles
  local block
  block="$(printf '\n# Java JDK 17 (added by ampli-bootstrap install)\nexport JAVA_HOME="%s"\nexport PATH="$JAVA_HOME/bin:$PATH"' "$jdk_home")"

  for rc in "$HOME/.zshrc" "$HOME/.bashrc" "$HOME/.zprofile"; do
    if [[ -f "$rc" ]] && ! grep -q "JAVA_HOME" "$rc"; then
      echo "$block" >> "$rc"
      echo "  ✓ Added JAVA_HOME to $rc"
    fi
  done

  export JAVA_HOME="$jdk_home"
  export PATH="$JAVA_HOME/bin:$PATH"

  echo "  ✓ Java 17 installed: $(java -version 2>&1 | head -1)"
  echo "  ↳ Restart your shell or run: export JAVA_HOME=\"$jdk_home\""
}

# --- Android Emulator ---
setup_android_emulator() {
  echo ""
  echo "🤖 Android Emulator"

  if [[ "$(uname)" != "Darwin" ]]; then
    echo "  ↳ Skipped (macOS only)"
    return
  fi

  # Detect arch for the correct system image
  local arch="x86_64"
  if [[ "$(uname -m)" == "arm64" ]]; then
    arch="arm64-v8a"
  fi
  local system_image="system-images;android-35;google_apis_playstore;${arch}"

  local sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"

  # --- Already fully set up? ---
  if [[ -d "$sdk/emulator" && -d "$sdk/platform-tools" ]]; then
    echo "  ✓ Android SDK at $sdk"
    local avds
    avds="$("$sdk/emulator/emulator" -list-avds 2>/dev/null || true)"
    if [[ -n "$avds" ]]; then
      echo "  ✓ Android emulator(s) available:"
      echo "$avds" | sed 's/^/    /'
      _export_android_env "$sdk"
      return
    fi
    echo "  Creating default Android emulator..."
    _create_avd "$sdk" "$system_image"
    _export_android_env "$sdk"
    return
  fi

  # --- Android Studio already installed? Use its SDK ---
  if [[ -d "/Applications/Android Studio.app" ]]; then
    echo "  ✓ Android Studio detected"
    echo "  Open Android Studio → Virtual Device Manager → Create device"
    echo "  SDK is typically at: ~/Library/Android/sdk"
    _export_android_env "$sdk"
    return
  fi

  # --- Install via Homebrew ---
  if ! command -v brew &>/dev/null; then
    echo "  ✗ Homebrew not found — install from https://brew.sh then re-run: mise run install"
    return
  fi

  echo "  Installing Android command-line tools via Homebrew..."
  brew install --cask android-commandlinetools

  local brew_cmdline
  brew_cmdline="$(brew --prefix)/share/android-commandlinetools/cmdline-tools/latest/bin"

  echo "  Accepting SDK licenses..."
  yes | "$brew_cmdline/sdkmanager" --sdk_root="$sdk" --licenses >/dev/null 2>&1 || true

  echo "  Installing SDK components (platform-tools, emulator, system image)..."
  "$brew_cmdline/sdkmanager" --sdk_root="$sdk" \
    "platform-tools" \
    "emulator" \
    "platforms;android-35" \
    "$system_image"

  _create_avd "$sdk" "$system_image"
  _export_android_env "$sdk"
  _persist_android_env "$sdk"
}

_create_avd() {
  local sdk="$1"
  local system_image="$2"
  local avd_name="Pixel_9_Pro_API_35"
  local avdmanager="$sdk/cmdline-tools/latest/bin/avdmanager"

  # Fall back to brew-installed avdmanager if SDK copy not yet available
  if [[ ! -x "$avdmanager" ]]; then
    avdmanager="$(brew --prefix)/share/android-commandlinetools/cmdline-tools/latest/bin/avdmanager"
  fi

  echo "  Creating emulator '$avd_name'..."
  echo "no" | "$avdmanager" create avd \
    -n "$avd_name" \
    -k "$system_image" \
    -d "pixel_9_pro" \
    --force 2>/dev/null \
    && echo "  ✓ Emulator '$avd_name' created" \
    || echo "  ✗ Could not create emulator — open Android Studio → Virtual Device Manager"
}

_export_android_env() {
  local sdk="$1"
  export ANDROID_HOME="$sdk"
  export PATH="$sdk/emulator:$sdk/platform-tools:$PATH"
}

_persist_android_env() {
  local sdk="$1"
  local block
  block="$(printf '\n# Android SDK (added by ampli-bootstrap install)\nexport ANDROID_HOME="%s"\nexport PATH="$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"' "$sdk")"

  for rc in "$HOME/.zshrc" "$HOME/.bashrc" "$HOME/.zprofile"; do
    if [[ -f "$rc" ]] && ! grep -q "ANDROID_HOME" "$rc"; then
      echo "$block" >> "$rc"
      echo "  ✓ Added ANDROID_HOME to $rc"
    fi
  done
  echo "  ↳ Restart your shell or run: export ANDROID_HOME=\"$sdk\""
}

setup_java
setup_ios_simulator
setup_android_emulator

echo ""
echo "✓ Setup complete"
