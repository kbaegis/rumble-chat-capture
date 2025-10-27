# Quick Start Guide

## 🚀 Get Started in 2 Minutes

### Node.js (Easiest)

1. **Install dependencies:**
   ```bash
   cd rumble-chat-capture
   npm install
   ```

2. **Run the capture:**
   ```bash
   node index.js --url "YOUR_RUMBLE_STREAM_URL"
   ```

3. **View captured messages:**
   ```bash
   tail -f rumble_chat.jsonl
   ```

### Rust (Best Performance)

1. **Build the project:**
   ```bash
   cd rumble-chat-capture
   cargo build --release
   ```

2. **Run the capture:**
   ```bash
   cargo run --release -- --url "YOUR_RUMBLE_STREAM_URL"
   ```

3. **View captured messages:**
   ```bash
   tail -f rumble_chat.jsonl
   ```

## 📋 Common Use Cases

### Capture All Messages
```bash
# Node.js
node index.js --url "https://rumble.com/v70ukmy-..."

# Rust
cargo run --release -- --url "https://rumble.com/v70ukmy-..."
```

### Filter by Keywords
```bash
# Capture only messages containing "trump", "vance", or "newsom"
node index.js --url "..." --filter "trump,vance,newsom"
```

### Capture Only Donations
```bash
# Capture only rants/donations of $5 or more
node index.js --url "..." --min-rant 500
```

### Save to Custom File
```bash
# Save to a timestamped file
node index.js --url "..." --output "chat_$(date +%Y%m%d_%H%M%S).jsonl"
```

## 🔍 Analyzing Captured Data

### Quick Stats
```bash
# Count total messages
wc -l rumble_chat.jsonl

# View last 10 messages
tail -10 rumble_chat.jsonl | jq .

# Find all rants
jq 'select(.isRant == true)' rumble_chat.jsonl
```

### Full Analysis
```bash
python examples/analyze_chat.py rumble_chat.jsonl
```

This will show:
- Total messages and rants
- Top contributors
- Most active users
- Badge distribution
- Common keywords

## ⚙️ Configuration Options

| Option | Description | Default |
|--------|-------------|---------|
| `--url` | Rumble stream URL (required) | - |
| `--output` | Output file path | `rumble_chat.jsonl` |
| `--filter` | Keywords to filter (comma-separated) | None |
| `--min-rant` | Minimum rant amount in cents | None |
| `--interval` | Capture interval in milliseconds | 1000 |
| `--headless` | Run browser in headless mode | true |

## 🐛 Troubleshooting

### "Chat not detected"
- Make sure the stream is live
- Try running with `--headless false` to see the browser
- Increase wait time in code if needed

### Missing messages
- Decrease `--interval` to capture more frequently
- Check if chat is subscriber-only

### Browser crashes
- Run with `--headless true` to save memory
- Close other applications to free up RAM

## 📚 Next Steps

- Read the full [README.md](README.md) for detailed documentation
- Check out [examples/](examples/) for sample scripts
- Analyze your data with the Python analysis script

## 💡 Pro Tips

1. **Use filters to reduce noise** - Most livestreams have high chat volume
2. **Archive important streams** - Save chat for historical analysis
3. **Combine with other tools** - Pipe output to sentiment analysis, databases, etc.
4. **Monitor rants** - Track donations in real-time
5. **Run in background** - Use `nohup` or `screen` for long captures

## 🆘 Need Help?

- Check the [README.md](README.md) for detailed documentation
- Review the [examples/](examples/) directory for sample code
- Open an issue on GitHub if you find bugs
