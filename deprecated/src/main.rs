use anyhow::{Context, Result};
use chrono::{DateTime, Utc};
use clap::Parser;
use headless_chrome::{Browser, LaunchOptions};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs::OpenOptions;
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tracing::{error, info, warn};

#[derive(Parser, Debug)]
#[command(author, version, about, long_about = None)]
struct Args {
    /// Rumble livestream URL
    #[arg(short, long)]
    url: String,

    /// Output file path for captured chat messages
    #[arg(short, long, default_value = "rumble_chat.jsonl")]
    output: PathBuf,

    /// Filter messages containing these keywords (comma-separated)
    #[arg(short, long)]
    filter: Option<String>,

    /// Minimum rant amount to capture (in cents, e.g., 100 for $1)
    #[arg(short, long)]
    min_rant: Option<u32>,

    /// Capture interval in milliseconds
    #[arg(short, long, default_value = "1000")]
    interval: u64,

    /// Run headless (no browser window)
    #[arg(long, default_value = "true")]
    headless: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ChatMessage {
    timestamp: DateTime<Utc>,
    username: String,
    message: String,
    is_rant: bool,
    rant_amount: Option<String>,
    badges: Vec<String>,
    message_id: Option<String>,
}

#[derive(Debug)]
struct ChatCapture {
    seen_messages: Arc<Mutex<HashSet<String>>>,
    output_file: PathBuf,
    filter_keywords: Option<Vec<String>>,
    min_rant_cents: Option<u32>,
}

impl ChatCapture {
    fn new(args: &Args) -> Self {
        let filter_keywords = args.filter.as_ref().map(|f| {
            f.split(',')
                .map(|s| s.trim().to_lowercase())
                .collect::<Vec<_>>()
        });

        Self {
            seen_messages: Arc::new(Mutex::new(HashSet::new())),
            output_file: args.output.clone(),
            filter_keywords,
            min_rant_cents: args.min_rant,
        }
    }

    fn should_capture(&self, message: &ChatMessage) -> bool {
        // Check rant filter
        if let Some(min_rant) = self.min_rant_cents {
            if message.is_rant {
                if let Some(rant_str) = &message.rant_amount {
                    // Parse rant amount (e.g., "$5.00" -> 500 cents)
                    let amount_cents = rant_str
                        .trim_start_matches('$')
                        .parse::<f64>()
                        .map(|v| (v * 100.0) as u32)
                        .unwrap_or(0);
                    
                    if amount_cents < min_rant {
                        return false;
                    }
                }
            } else {
                return false;
            }
        }

        // Check keyword filter
        if let Some(keywords) = &self.filter_keywords {
            let msg_lower = message.message.to_lowercase();
            let username_lower = message.username.to_lowercase();
            
            return keywords.iter().any(|kw| {
                msg_lower.contains(kw) || username_lower.contains(kw)
            });
        }

        true
    }

    fn save_message(&self, message: &ChatMessage) -> Result<()> {
        let mut file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.output_file)
            .context("Failed to open output file")?;

        let json = serde_json::to_string(message)?;
        writeln!(file, "{}", json)?;
        
        info!(
            "Saved: [{}] {}: {}",
            message.timestamp.format("%H:%M:%S"),
            message.username,
            message.message
        );

        Ok(())
    }

    async fn extract_messages(&self, tab: &headless_chrome::Tab) -> Result<Vec<ChatMessage>> {
        let script = r#"
        (() => {
            try {
                const messages = [];
                const messageElements = document.querySelectorAll('.chat-history--row');
                
                // Debug: log count
                console.log('Found message elements:', messageElements ? messageElements.length : 0);
                
                if (!messageElements || messageElements.length === 0) {
                    return [];
                }
                
                messageElements.forEach((row) => {
                    try {
                        // Skip rant sticky messages
                        if (row.classList.contains('chat-history--rant-sticky')) {
                            return;
                        }
                        
                        // Extract username
                        const usernameEl = row.querySelector('.chat-history--username, button.js-user-tag');
                        if (!usernameEl) return;
                        const username = usernameEl.textContent.trim();
                        
                        // Extract message text
                        const messageEl = row.querySelector('.js-chat-message');
                        if (!messageEl) return;
                        const message = messageEl.textContent.trim();
                        
                        // Check if it's a rant
                        const isRant = row.classList.contains('chat-history--rant') || 
                                       row.querySelector('.chat-history--rant-price') !== null;
                        
                        // Extract rant amount if present
                        let rantAmount = null;
                        if (isRant) {
                            const rantPriceEl = row.querySelector('.chat-history--rant-price');
                            if (rantPriceEl) {
                                rantAmount = rantPriceEl.textContent.trim();
                            }
                        }
                        
                        // Extract badges
                        const badges = [];
                        const badgeElements = row.querySelectorAll('.chat-history--user-badge, .chat-history--badges-wrapper img');
                        badgeElements.forEach(badge => {
                            const title = badge.getAttribute('title') || badge.getAttribute('alt');
                            if (title) badges.push(title);
                        });
                        
                        // Create a unique ID for deduplication
                        const messageId = username + '::' + message + '::' + (rantAmount || '');
                        
                        messages.push({
                            username: username,
                            message: message,
                            is_rant: isRant,
                            rant_amount: rantAmount,
                            badges: badges,
                            message_id: messageId
                        });
                    } catch (e) {
                        // Skip individual message errors
                    }
                });
                
                return messages;
            } catch (e) {
                return [];
            }
        })()
        "#;

        let result = tab.evaluate(script, true)?;
        let messages_json = result.value.unwrap_or(serde_json::Value::Array(vec![]));
        
        let raw_messages: Vec<serde_json::Value> = serde_json::from_value(messages_json)?;
        
        if !raw_messages.is_empty() {
            info!("Extracted {} raw messages from page", raw_messages.len());
        }
        
        let mut chat_messages = Vec::new();
        let mut seen = self.seen_messages.lock().unwrap();
        
        for raw in raw_messages {
            let message_id = raw["message_id"].as_str().unwrap_or("").to_string();
            
            // Skip if we've already seen this message
            if !message_id.is_empty() && seen.contains(&message_id) {
                continue;
            }
            
            let chat_msg = ChatMessage {
                timestamp: Utc::now(),
                username: raw["username"].as_str().unwrap_or("").to_string(),
                message: raw["message"].as_str().unwrap_or("").to_string(),
                is_rant: raw["is_rant"].as_bool().unwrap_or(false),
                rant_amount: raw["rant_amount"].as_str().map(|s| s.to_string()),
                badges: raw["badges"]
                    .as_array()
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|v| v.as_str().map(|s| s.to_string()))
                            .collect()
                    })
                    .unwrap_or_default(),
                message_id: Some(message_id.clone()),
            };
            
            // Apply filters
            if self.should_capture(&chat_msg) {
                chat_messages.push(chat_msg);
                if !message_id.is_empty() {
                    seen.insert(message_id);
                }
            }
        }
        
        Ok(chat_messages)
    }

    async fn run(&self, args: &Args) -> Result<()> {
        info!("Starting Rumble chat capture for: {}", args.url);
        info!("Output file: {}", self.output_file.display());
        
        if let Some(keywords) = &self.filter_keywords {
            info!("Filtering for keywords: {:?}", keywords);
        }
        
        if let Some(min_rant) = self.min_rant_cents {
            info!("Minimum rant amount: ${:.2}", min_rant as f64 / 100.0);
        }

        // Launch browser
        let launch_options = LaunchOptions {
            headless: args.headless,
            window_size: Some((1920, 1080)),
            ..Default::default()
        };

        let browser = Browser::new(launch_options)
            .context("Failed to launch browser")?;
        
        let tab = browser.new_tab()
            .context("Failed to create new tab")?;

        info!("Navigating to {}", args.url);
        tab.navigate_to(&args.url)
            .context("Failed to navigate to URL")?;

        // Wait for chat to load
        info!("Waiting for chat to load...");
        tokio::time::sleep(Duration::from_secs(5)).await;

        // Check if chat exists
        let chat_exists = tab.evaluate(
            "document.querySelector('.chat-history--row') !== null",
            false
        )?.value.and_then(|v| v.as_bool()).unwrap_or(false);

        if !chat_exists {
            warn!("Chat not found on page. The stream might not be live or chat might be disabled.");
        } else {
            info!("Chat detected! Starting capture...");
        }

        // Main capture loop
        let interval = Duration::from_millis(args.interval);
        let mut last_keepalive = std::time::Instant::now();
        let keepalive_interval = Duration::from_secs(20);
        
        loop {
            // Keep-alive: periodically interact with the page to prevent timeout
            if last_keepalive.elapsed() >= keepalive_interval {
                if let Err(e) = tab.evaluate("document.title", true) {
                    warn!("Keep-alive check failed, browser may have crashed: {}", e);
                    // Try to continue anyway
                }
                last_keepalive = std::time::Instant::now();
            }

            match self.extract_messages(&tab).await {
                Ok(messages) => {
                    for msg in messages {
                        if let Err(e) = self.save_message(&msg) {
                            error!("Failed to save message: {}", e);
                        }
                    }
                }
                Err(e) => {
                    error!("Failed to extract messages: {}", e);
                    // Don't spam errors, wait a bit longer on failure
                    tokio::time::sleep(Duration::from_secs(2)).await;
                    continue;
                }
            }

            tokio::time::sleep(interval).await;
        }
    }
}

#[tokio::main]
async fn main() -> Result<()> {
    // Initialize logging
    tracing_subscriber::fmt()
        .with_max_level(tracing::Level::INFO)
        .init();

    let args = Args::parse();
    let capture = ChatCapture::new(&args);
    
    capture.run(&args).await
}
