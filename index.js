#!/usr/bin/env node

import puppeteer from 'puppeteer';
import { program } from 'commander';
import fs from 'fs/promises';
import chalk from 'chalk';

class RumbleChatCapture {
  constructor(options) {
    this.url = options.url;
    this.outputFile = options.output || 'rumble_chat.jsonl';
    this.filterKeywords = options.filter ? options.filter.split(',').map(k => k.trim().toLowerCase()) : null;
    this.minRantCents = options.minRant ? parseInt(options.minRant) : null;
    this.interval = parseInt(options.interval) || 1000;
    this.headless = options.headless !== 'false';
    this.seenMessages = new Set();
  }

  shouldCapture(message) {
    // Check rant filter
    if (this.minRantCents !== null) {
      if (message.isRant && message.rantAmount) {
        // Parse rant amount (e.g., "$5.00" -> 500 cents)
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

  async saveMessage(message) {
    const json = JSON.stringify(message);
    await fs.appendFile(this.outputFile, json + '\n');
    
    const timestamp = new Date(message.timestamp).toLocaleTimeString();
    const rantInfo = message.isRant ? chalk.yellow(` [RANT ${message.rantAmount}]`) : '';
    console.log(
      chalk.gray(`[${timestamp}]`),
      chalk.cyan(message.username + ':'),
      message.message,
      rantInfo
    );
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
    
    console.log(chalk.gray('─'.repeat(60)));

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
  .name('rumble-chat-capture')
  .description('Capture and filter Rumble livestream chat messages')
  .version('1.0.0')
  .requiredOption('-u, --url <url>', 'Rumble livestream URL')
  .option('-o, --output <file>', 'Output file path', 'rumble_chat.jsonl')
  .option('-f, --filter <keywords>', 'Filter messages by keywords (comma-separated)')
  .option('-r, --min-rant <cents>', 'Minimum rant amount in cents (e.g., 100 for $1)')
  .option('-i, --interval <ms>', 'Capture interval in milliseconds', '1000')
  .option('--headless <bool>', 'Run headless (true/false)', 'true')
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
