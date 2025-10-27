#!/usr/bin/env node

import puppeteer from 'puppeteer';
import { program } from 'commander';
import fs from 'fs/promises';
import chalk from 'chalk';
import readline from 'readline';
import { spawn } from 'child_process';

class RumbleChatCapture {
  constructor(options) {
    this.url = options.url;
    this.outputFile = options.output || 'rumble_chat.jsonl';
    this.filterKeywords = options.filter ? options.filter.split(',').map(k => k.trim().toLowerCase()) : null;
    this.minRantCents = options.minRant ? parseInt(options.minRant) : null;
    this.interval = parseInt(options.interval) || 1000;
    this.headless = options.headless !== 'false';
    this.enableTts = options.tts !== 'false';
    this.ttsVoice = options.voice || 'Samantha'; // macOS default voice
    this.seenMessages = new Set();
    this.messageQueue = [];
    this.isSpeaking = false;
    this.isPaused = false;
  }

  shouldCapture(message) {
    // Check rant filter
    if (this.minRantCents !== null) {
      if (message.isRant && message.rantAmount) {
        const amountCents = Math.round(parseFloat(message.rantAmount.replace('$', '')) * 100);
        if (amountCents < this.minRantCents) {
          return false;
        }
      } else {
        return false;
      }
    }

    // Check keyword filter
    if (this.filterKeywords) {
      const msgLower = message.message.toLowerCase();
      const userLower = message.username.toLowerCase();
      
      return this.filterKeywords.some(kw => 
        msgLower.includes(kw) || userLower.includes(kw)
      );
    }

    return true;
  }

  async speakMessage(message) {
    if (!this.enableTts || this.isPaused) return;

    // Format the message for TTS
    let textToSpeak = `${message.username} says: ${message.message}`;
    
    if (message.isRant && message.rantAmount) {
      textToSpeak = `${message.username} donated ${message.rantAmount} and says: ${message.message}`;
    }

    // Limit length to avoid very long messages
    if (textToSpeak.length > 200) {
      textToSpeak = textToSpeak.substring(0, 197) + '...';
    }

    return new Promise((resolve) => {
      this.isSpeaking = true;
      
      // Use macOS 'say' command for TTS
      const say = spawn('say', ['-v', this.ttsVoice, textToSpeak]);
      
      say.on('close', () => {
        this.isSpeaking = false;
        resolve();
      });

      say.on('error', (err) => {
        console.error(chalk.red('TTS error:'), err.message);
        this.isSpeaking = false;
        resolve();
      });
    });
  }

  async processTtsQueue() {
    while (true) {
      if (this.messageQueue.length > 0 && !this.isSpeaking && !this.isPaused) {
        const message = this.messageQueue.shift();
        await this.speakMessage(message);
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  async saveMessage(message) {
    const json = JSON.stringify(message);
    await fs.appendFile(this.outputFile, json + '\n');
    
    const timestamp = new Date(message.timestamp).toLocaleTimeString();
    const rantInfo = message.isRant ? chalk.yellow(` [RANT ${message.rantAmount}]`) : '';
    const ttsIndicator = this.enableTts ? chalk.gray(' 🔊') : '';
    
    console.log(
      chalk.gray(`[${timestamp}]`),
      chalk.cyan(message.username + ':'),
      message.message,
      rantInfo,
      ttsIndicator
    );

    // Add to TTS queue
    if (this.enableTts) {
      this.messageQueue.push(message);
    }
  }

  async extractMessages(page) {
    const messages = await page.evaluate(() => {
      const messageElements = document.querySelectorAll('.chat-history--row');
      const extracted = [];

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
          const messageId = `${username}::${message}::${rantAmount || ''}`;

          extracted.push({
            username,
            message,
            isRant,
            rantAmount,
            badges,
            messageId
          });
        } catch (e) {
          console.error('Error extracting message:', e);
        }
      });

      return extracted;
    });

    const newMessages = [];
    
    for (const msg of messages) {
      // Skip if we've already seen this message
      if (this.seenMessages.has(msg.messageId)) {
        continue;
      }

      const chatMessage = {
        timestamp: new Date().toISOString(),
        username: msg.username,
        message: msg.message,
        isRant: msg.isRant,
        rantAmount: msg.rantAmount,
        badges: msg.badges,
        messageId: msg.messageId
      };

      // Apply filters
      if (this.shouldCapture(chatMessage)) {
        newMessages.push(chatMessage);
        this.seenMessages.add(msg.messageId);
      }
    }

    return newMessages;
  }

  setupKeyboardControls() {
    if (!this.enableTts) return;

    readline.emitKeypressEvents(process.stdin);
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
    }

    console.log(chalk.blue('\n🎙️  TTS Controls:'));
    console.log(chalk.gray('  SPACE - Pause/Resume TTS'));
    console.log(chalk.gray('  C     - Clear TTS queue'));
    console.log(chalk.gray('  Q     - Quit\n'));

    process.stdin.on('keypress', (str, key) => {
      if (key.ctrl && key.name === 'c') {
        process.exit();
      }

      if (key.name === 'space') {
        this.isPaused = !this.isPaused;
        const status = this.isPaused ? chalk.red('PAUSED') : chalk.green('RESUMED');
        console.log(chalk.bold(`\n🔊 TTS ${status}\n`));
      }

      if (key.name === 'c') {
        this.messageQueue = [];
        console.log(chalk.yellow('\n🗑️  TTS queue cleared\n'));
      }

      if (key.name === 'q') {
        console.log(chalk.yellow('\n👋 Goodbye!\n'));
        process.exit(0);
      }
    });
  }

  async run() {
    console.log(chalk.bold.blue('🎥 Rumble Chat Capture'));
    console.log(chalk.gray('URL:'), this.url);
    console.log(chalk.gray('Output:'), this.outputFile);
    
    if (this.filterKeywords) {
      console.log(chalk.gray('Filters:'), this.filterKeywords.join(', '));
    }
    
    if (this.minRantCents) {
      console.log(chalk.gray('Min Rant:'), `$${(this.minRantCents / 100).toFixed(2)}`);
    }

    if (this.enableTts) {
      console.log(chalk.gray('TTS Voice:'), this.ttsVoice);
      console.log(chalk.green('🔊 Text-to-Speech: ENABLED'));
    }
    
    console.log(chalk.gray('─'.repeat(60)));

    // Setup keyboard controls
    this.setupKeyboardControls();

    // Start TTS queue processor
    if (this.enableTts) {
      this.processTtsQueue();
    }

    // Launch browser
    const browser = await puppeteer.launch({
      headless: this.headless ? 'new' : false,
      defaultViewport: { width: 1920, height: 1080 },
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();

    console.log(chalk.yellow('📡 Navigating to stream...'));
    await page.goto(this.url, { waitUntil: 'networkidle2' });

    // Wait for chat to load
    console.log(chalk.yellow('⏳ Waiting for chat to load...'));
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Check if chat exists
    const chatExists = await page.evaluate(() => {
      return document.querySelector('.chat-history--row') !== null;
    });

    if (!chatExists) {
      console.log(chalk.red('⚠️  Chat not found. Stream might not be live or chat is disabled.'));
    } else {
      console.log(chalk.green('✅ Chat detected! Starting capture...'));
      console.log(chalk.gray('─'.repeat(60)));
    }

    // Main capture loop
    while (true) {
      try {
        const messages = await this.extractMessages(page);
        
        for (const msg of messages) {
          await this.saveMessage(msg);
        }
      } catch (error) {
        console.error(chalk.red('Error extracting messages:'), error.message);
      }

      await new Promise(resolve => setTimeout(resolve, this.interval));
    }
  }
}

// CLI setup
program
  .name('rumble-chat-capture-tts')
  .description('Capture and filter Rumble livestream chat messages with Text-to-Speech')
  .version('1.0.0')
  .requiredOption('-u, --url <url>', 'Rumble livestream URL')
  .option('-o, --output <file>', 'Output file path', 'rumble_chat.jsonl')
  .option('-f, --filter <keywords>', 'Filter messages by keywords (comma-separated)')
  .option('-r, --min-rant <cents>', 'Minimum rant amount in cents (e.g., 100 for $1)')
  .option('-i, --interval <ms>', 'Capture interval in milliseconds', '1000')
  .option('--headless <bool>', 'Run headless (true/false)', 'true')
  .option('--tts <bool>', 'Enable text-to-speech (true/false)', 'true')
  .option('--voice <name>', 'TTS voice name (macOS)', 'Samantha')
  .action(async (options) => {
    const capture = new RumbleChatCapture(options);
    
    try {
      await capture.run();
    } catch (error) {
      console.error(chalk.red('Fatal error:'), error);
      process.exit(1);
    }
  });

program.parse();
