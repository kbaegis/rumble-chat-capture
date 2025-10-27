# Installation Guide

## Prerequisites

### 1. Install Chromium (De-Googled Chrome)

**macOS (Homebrew):**
```bash
brew install chromium
```

**Verify installation:**
```bash
which chromium
# Should output: /opt/homebrew/bin/chromium (or similar)
```

### 2. Install Node.js (for Node.js version)

**macOS (Homebrew):**
```bash
brew install node
```

**Verify:**
```bash
node --version  # Should be v18+ or higher
npm --version
```

### 3. Install Rust (for Rust version)

**macOS:**
```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

**Verify:**
```bash
rustc --version
cargo --version
```

## Project Setup

### Node.js Version

1. **Navigate to project:**
   ```bash
   cd rumble-chat-capture
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Test it works:**
   ```bash
   node index.js --help
   ```

### Rust Version

1. **Navigate to project:**
   ```bash
   cd rumble-chat-capture
   ```

2. **Build the project:**
   ```bash
   cargo build --release
   ```

3. **Test it works:**
   ```bash
   cargo run --release -- --help
   ```

## Troubleshooting

### Chromium Not Found

**Error:** `Could not find Chrome/Chromium`

**Solution:**
```bash
# Install Chromium
brew install chromium

# Or install Chrome
brew install --cask google-chrome
```

### Node.js Version Too Old

**Error:** `SyntaxError: Unexpected token`

**Solution:**
```bash
# Update Node.js
brew upgrade node

# Or use nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install node
nvm use node
```

### Rust Not Installed

**Error:** `cargo: command not found`

**Solution:**
```bash
# Install Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

### Permission Denied

**Error:** `EACCES: permission denied`

**Solution:**
```bash
# Fix npm permissions
sudo chown -R $(whoami) ~/.npm
sudo chown -R $(whoami) /usr/local/lib/node_modules

# Or use nvm instead of system Node.js
```

### Puppeteer Download Failed

**Error:** `Failed to download Chromium`

**Solution:**
```bash
# Skip Chromium download, use system Chromium
PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true npm install

# Or set executable path in code
# (Already configured to use system Chrome/Chromium)
```

## Platform-Specific Notes

### macOS

- **Chromium** is recommended over Chrome for privacy
- **TTS** works out of the box with `say` command
- **Homebrew** is the easiest way to install dependencies

### Linux

- Install Chromium: `sudo apt install chromium-browser`
- TTS requires `espeak` or `festival` (not yet implemented)
- May need additional dependencies for Puppeteer

### Windows

- Install Chromium or Chrome manually
- TTS not yet supported (planned)
- May need Visual Studio Build Tools for Rust

## Quick Start After Installation

### Node.js (Basic)
```bash
node index.js --url "YOUR_RUMBLE_URL"
```

### Node.js (with TTS)
```bash
node index-tts.js --url "YOUR_RUMBLE_URL"
```

### Rust
```bash
cargo run --release -- --url "YOUR_RUMBLE_URL"
```

## Verifying Everything Works

Run this test to verify your setup:

```bash
# Test Node.js version
node index.js --help

# Test TTS version (macOS only)
node index-tts.js --help

# Test Rust version
cargo run --release -- --help

# Test Chromium
chromium --version

# Test TTS (macOS only)
say "Test message"
```

If all commands work without errors, you're ready to go!

## Next Steps

- Read [QUICKSTART.md](QUICKSTART.md) for usage examples
- Read [TTS_GUIDE.md](TTS_GUIDE.md) for text-to-speech features
- Read [README.md](README.md) for full documentation

## Getting Help

If you encounter issues:

1. Check this guide's troubleshooting section
2. Verify all prerequisites are installed
3. Check that Chromium/Chrome is accessible
4. Open an issue with error details
