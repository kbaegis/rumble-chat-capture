# Rumble Chat Capture

A tool to capture and filter chat messages from Rumble livestreams. Available in both **Rust** and **Node.js** implementations.

## Features

- 📡 **Real-time chat capture** from Rumble livestreams
- 🔍 **Keyword filtering** to capture only relevant messages
- 💰 **Rant filtering** to capture only messages with donations above a threshold
- 💾 **JSONL output** for easy processing and analysis
- 🎯 **Deduplication** to avoid capturing the same message multiple times
- 🏷️ **Badge tracking** (subscriber, verified, etc.)
- 🔊 **Text-to-Speech** (macOS) - Read chat messages aloud! See [TTS_GUIDE.md](TTS_GUIDE.md)
- 🌐 **Web UI** - Visual interface with read tracking! See [WEB_UI_GUIDE.md](WEB_UI_GUIDE.md)

## Installation

### Node.js Version (⭐ Recommended)

The Node.js version is **recommended for all users** due to better stability and no timeout issues.

```bash
cd rumble-chat-capture
npm install
```

### Rust Version (⚠️ Experimental)

The Rust version has known timeout issues with the `headless_chrome` library. Use Node.js for production captures.

```bash
cd rumble-chat-capture
cargo build --release
```

**Note:** See [RUST_ISSUES.md](RUST_ISSUES.md) for details on Rust limitations.

## Usage

### Node.js

**Basic usage:**
```bash
node index.js --url "https://rumble.com/v70ukmy-..."
```

**With Text-to-Speech (macOS only):**
```bash
node index-tts.js --url "https://rumble.com/v70ukmy-..."
# Press SPACE to pause/resume, C to clear queue, Q to quit
```

**With filters:**
```bash
# Capture only messages containing specific keywords
node index.js \
  --url "https://rumble.com/v70ukmy-..." \
  --filter "trump,vance,newsom" \
  --output filtered_chat.jsonl

# Capture only rants (donations) of $5 or more
node index.js \
  --url "https://rumble.com/v70ukmy-..." \
  --min-rant 500 \
  --output rants.jsonl

# Combine filters
node index.js \
  --url "https://rumble.com/v70ukmy-..." \
  --filter "breaking,news" \
  --min-rant 100 \
  --interval 2000
```

**Options:**
- `-u, --url <url>` - Rumble livestream URL (required)
- `-o, --output <file>` - Output file path (default: `rumble_chat.jsonl`)
- `-f, --filter <keywords>` - Comma-separated keywords to filter messages
- `-r, --min-rant <cents>` - Minimum rant amount in cents (e.g., 500 for $5)
- `-i, --interval <ms>` - Capture interval in milliseconds (default: 1000)
- `--headless <bool>` - Run headless browser (default: true)

### Rust

**Basic usage:**
```bash
cargo run --release -- --url "https://rumble.com/v70ukmy-..."
```

**With filters:**
```bash
# Capture only messages containing specific keywords
cargo run --release -- \
  --url "https://rumble.com/v70ukmy-..." \
  --filter "trump,vance,newsom" \
  --output filtered_chat.jsonl

# Capture only rants of $5 or more
cargo run --release -- \
  --url "https://rumble.com/v70ukmy-..." \
  --min-rant 500 \
  --output rants.jsonl

# Run with visible browser window
cargo run --release -- \
  --url "https://rumble.com/v70ukmy-..." \
  --headless false
```

**Options:**
- `-u, --url <url>` - Rumble livestream URL (required)
- `-o, --output <file>` - Output file path (default: `rumble_chat.jsonl`)
- `-f, --filter <keywords>` - Comma-separated keywords to filter messages
- `-r, --min-rant <cents>` - Minimum rant amount in cents
- `-i, --interval <ms>` - Capture interval in milliseconds (default: 1000)
- `--headless <bool>` - Run headless browser (default: true)

## Output Format

Messages are saved in JSONL (JSON Lines) format, with one message per line:

```json
{"timestamp":"2025-10-27T14:30:45.123Z","username":"user123","message":"Great stream!","isRant":false,"rantAmount":null,"badges":["Premium"],"messageId":"user123::Great stream!::"}
{"timestamp":"2025-10-27T14:31:12.456Z","username":"supporter","message":"Keep up the good work!","isRant":true,"rantAmount":"$5.00","badges":["Premium","Verified"],"messageId":"supporter::Keep up the good work!::$5.00"}
```

### Field Descriptions

- `timestamp` - ISO 8601 timestamp when message was captured
- `username` - Username of the person who sent the message
- `message` - The actual message text
- `isRant` - Boolean indicating if this was a paid message (donation)
- `rantAmount` - Amount of the rant/donation (e.g., "$5.00"), null if not a rant
- `badges` - Array of user badges (e.g., ["Premium", "Verified"])
- `messageId` - Unique identifier for deduplication

## Processing Captured Data

### Using `jq` (JSON processor)

```bash
# Count total messages
wc -l rumble_chat.jsonl

# Extract all usernames
jq -r '.username' rumble_chat.jsonl | sort | uniq

# Find all rants
jq 'select(.isRant == true)' rumble_chat.jsonl

# Get messages from a specific user
jq 'select(.username == "user123")' rumble_chat.jsonl

# Calculate total rant amount
jq -r 'select(.isRant == true) | .rantAmount' rumble_chat.jsonl | \
  sed 's/\$//g' | awk '{sum+=$1} END {print "$"sum}'

# Get top 10 most active chatters
jq -r '.username' rumble_chat.jsonl | sort | uniq -c | sort -rn | head -10
```

### Using Python

```python
import json

# Read all messages
messages = []
with open('rumble_chat.jsonl', 'r') as f:
    for line in f:
        messages.append(json.loads(line))

# Filter messages
rants = [m for m in messages if m['isRant']]
premium_users = [m for m in messages if 'Premium' in m['badges']]

# Calculate statistics
total_rants = len(rants)
total_amount = sum(
    float(m['rantAmount'].replace('$', '')) 
    for m in rants if m['rantAmount']
)

print(f"Total rants: {total_rants}")
print(f"Total amount: ${total_amount:.2f}")
```

## Use Cases

### 1. Monitor Specific Topics
Capture chat messages mentioning specific keywords during a political debate:
```bash
node index.js \
  --url "https://rumble.com/..." \
  --filter "economy,immigration,healthcare"
```

### 2. Track High-Value Supporters
Capture only significant donations:
```bash
node index.js \
  --url "https://rumble.com/..." \
  --min-rant 1000  # $10 or more
```

### 3. Archive Entire Chat
Save complete chat history for later analysis:
```bash
node index.js \
  --url "https://rumble.com/..." \
  --output archive_$(date +%Y%m%d_%H%M%S).jsonl
```

### 4. Real-time Sentiment Analysis
Combine with sentiment analysis tools to gauge audience reaction:
```bash
node index.js --url "..." | \
  while read line; do
    echo "$line" | jq -r '.message' | sentiment-cli
  done
```

### 5. Web UI Monitoring
Use the visual interface to track and mark messages as read:
```bash
# Terminal 1: Capture chat
node index.js --url "..." --output chat.jsonl

# Browser: Open web-ui.html and load chat.jsonl
# Messages auto-update every 2 seconds with checkboxes to mark as read
```

See [WEB_UI_GUIDE.md](WEB_UI_GUIDE.md) for full Web UI documentation.

## Troubleshooting

### Chat not detected
- Ensure the stream is live and chat is enabled
- Try increasing the initial wait time (modify the 5000ms sleep in the code)
- Run with `--headless false` to see what the browser sees

### Missing messages
- Decrease the `--interval` value for more frequent captures
- Check if the stream has subscriber-only chat enabled

### Browser crashes
- Ensure you have enough RAM (Chrome/Chromium can be memory-intensive)
- Try running with `--headless true` to reduce memory usage

## Technical Details

### How It Works

1. **Browser Automation**: Uses Puppeteer (Node.js) or headless_chrome (Rust) to control a real browser
2. **DOM Scraping**: Extracts chat messages from the page's DOM structure
3. **Deduplication**: Tracks seen messages using a hash of username + message + rant amount
4. **Filtering**: Applies keyword and rant filters before saving
5. **Persistence**: Appends messages to JSONL file for easy processing

### Rumble Chat Structure

The tool extracts messages from these CSS selectors:
- `.chat-history--row` - Individual chat message containers
- `.chat-history--username` - Username elements
- `.js-chat-message` - Message text
- `.chat-history--rant-price` - Rant/donation amounts
- `.chat-history--user-badge` - User badges

## Performance

### Node.js
- **Memory**: ~200-400 MB
- **CPU**: Low (mostly idle waiting)
- **Startup**: Fast (~2-3 seconds)

### Rust
- **Memory**: ~150-300 MB
- **CPU**: Very low
- **Startup**: Fast (~2-3 seconds)
- **Better for**: Long-running captures, resource-constrained environments

## License

MIT

## Contributing

Contributions welcome! Please open an issue or PR.

## Disclaimer

This tool is for educational and archival purposes. Please respect Rumble's Terms of Service and the privacy of chat participants. Do not use this tool to harass, spam, or violate anyone's rights.
