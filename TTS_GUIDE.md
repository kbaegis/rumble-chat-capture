# Text-to-Speech (TTS) Guide

## Overview

The TTS-enabled version (`index-tts.js`) reads chat messages aloud using macOS's built-in text-to-speech system. Perfect for monitoring chat while doing other tasks!

## Quick Start

```bash
# Basic usage with TTS
node index-tts.js --url "https://rumble.com/v70ukmy-..."

# Or use the npm script
npm run tts -- --url "https://rumble.com/v70ukmy-..."
```

## Features

- 🔊 **Automatic TTS** - Reads each new chat message aloud
- ⏸️ **Pause/Resume** - Press SPACE to pause/resume TTS
- 🗑️ **Clear Queue** - Press C to clear pending messages
- 🎙️ **Voice Selection** - Choose from macOS voices
- 💰 **Rant Announcements** - Special announcement for donations

## Keyboard Controls

While the program is running:

| Key | Action |
|-----|--------|
| **SPACE** | Pause/Resume TTS |
| **C** | Clear TTS queue |
| **Q** | Quit program |
| **Ctrl+C** | Force quit |

## Usage Examples

### Basic TTS
```bash
node index-tts.js --url "https://rumble.com/v70ukmy-..."
```

### With Different Voice
```bash
# List available voices
say -v '?'

# Use a specific voice
node index-tts.js --url "..." --voice "Alex"
node index-tts.js --url "..." --voice "Samantha"
node index-tts.js --url "..." --voice "Daniel"
```

### Filter + TTS
```bash
# Only read messages with specific keywords
node index-tts.js \
  --url "..." \
  --filter "trump,vance,breaking" \
  --voice "Alex"
```

### Rants Only + TTS
```bash
# Only read donations of $5 or more
node index-tts.js \
  --url "..." \
  --min-rant 500 \
  --voice "Samantha"
```

### Disable TTS (use regular version)
```bash
# If you want to disable TTS temporarily
node index-tts.js --url "..." --tts false
```

## Available Voices (macOS)

Common macOS voices:

- **Samantha** (Default) - Female, clear
- **Alex** - Male, clear
- **Victoria** - Female, professional
- **Daniel** - Male, British
- **Karen** - Female, Australian
- **Moira** - Female, Irish
- **Rishi** - Male, Indian
- **Tessa** - Female, South African

List all available voices:
```bash
say -v '?'
```

Test a voice:
```bash
say -v "Alex" "Hello, this is a test message"
```

## How It Works

1. **Message Queue**: New messages are added to a queue
2. **Sequential Reading**: Messages are read one at a time
3. **Smart Formatting**: 
   - Regular: "username says: message"
   - Rants: "username donated $5.00 and says: message"
4. **Length Limiting**: Long messages are truncated to 200 characters
5. **Pause Control**: SPACE key pauses without losing queue

## TTS Message Format

### Regular Message
```
"username says: This is a great stream!"
```

### Rant/Donation
```
"username donated $5.00 and says: Keep up the good work!"
```

## Performance Tips

1. **Use Filters**: Reduce TTS load by filtering for important messages
   ```bash
   node index-tts.js --url "..." --filter "important,keywords"
   ```

2. **Minimum Rant**: Only announce significant donations
   ```bash
   node index-tts.js --url "..." --min-rant 1000  # $10+
   ```

3. **Pause When Needed**: Press SPACE to pause during busy chat periods

4. **Clear Queue**: Press C if the queue gets too long

## Troubleshooting

### No Sound
- Check system volume
- Verify `say` command works: `say "test"`
- Check TTS is enabled: Look for "🔊 Text-to-Speech: ENABLED" at startup

### Voice Not Found
```bash
# List available voices
say -v '?'

# Use a valid voice name from the list
node index-tts.js --url "..." --voice "Alex"
```

### TTS Too Fast/Slow
macOS `say` command uses system speech rate. Adjust in:
- System Preferences → Accessibility → Spoken Content → Speaking Rate

### Messages Overlapping
The queue system prevents overlapping. If you hear overlaps, there may be a bug - please report it.

## Advanced Usage

### Background Mode with TTS
```bash
# Run in background (headless) but with TTS
node index-tts.js --url "..." --headless true
```

### Combine with Analysis
```bash
# Capture with TTS, analyze later
node index-tts.js --url "..." --output chat.jsonl
# Later:
python examples/analyze_chat.py chat.jsonl
```

### Custom Voice Scripts
```bash
# Create a script for your preferred setup
cat > my-tts-capture.sh << 'EOF'
#!/bin/bash
node index-tts.js \
  --url "$1" \
  --voice "Alex" \
  --filter "breaking,important,alert" \
  --min-rant 500 \
  --output "chat_$(date +%Y%m%d_%H%M%S).jsonl"
EOF

chmod +x my-tts-capture.sh
./my-tts-capture.sh "https://rumble.com/..."
```

## Comparison: Regular vs TTS

| Feature | index.js | index-tts.js |
|---------|----------|--------------|
| Chat Capture | ✅ | ✅ |
| Filtering | ✅ | ✅ |
| JSONL Output | ✅ | ✅ |
| Text-to-Speech | ❌ | ✅ |
| Keyboard Controls | ❌ | ✅ |
| Message Queue | ❌ | ✅ |
| Pause/Resume | ❌ | ✅ |

## Platform Support

**Currently supported:**
- ✅ macOS (uses built-in `say` command)

**Future support:**
- 🔄 Linux (using `espeak` or `festival`)
- 🔄 Windows (using `PowerShell` or `SAPI`)

For now, TTS only works on macOS. On other platforms, use the regular `index.js` version.

## Examples

### Monitor Political Stream
```bash
node index-tts.js \
  --url "https://rumble.com/political-stream" \
  --filter "trump,biden,election,breaking" \
  --voice "Alex"
```

### Track Donations
```bash
node index-tts.js \
  --url "https://rumble.com/fundraiser" \
  --min-rant 1000 \
  --voice "Samantha"
```

### Full Archive with TTS
```bash
node index-tts.js \
  --url "https://rumble.com/stream" \
  --output "archive_$(date +%Y%m%d).jsonl"
```

## Tips for Best Experience

1. **Start with Filters**: High-volume chats can overwhelm TTS
2. **Use Pause Liberally**: Pause when you need to focus
3. **Test Voices First**: Find a voice you like before long sessions
4. **Monitor Queue**: Clear queue (C) if it gets too long
5. **Combine with Headless**: Run browser headless to save resources

## Future Enhancements

Planned features:
- [ ] Adjustable speech rate
- [ ] Volume control
- [ ] Skip current message
- [ ] Priority queue for rants
- [ ] Custom TTS formatting
- [ ] Linux/Windows support
- [ ] Web-based TTS (browser speech synthesis)

## Feedback

If you have suggestions for TTS features, please open an issue!
