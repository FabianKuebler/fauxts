# Telegram Notifications Setup

The web app now supports Telegram notifications for workflow generation events.

## Features

- **Query Notification**: Sends a notification when a user submits a query
- **Success Notification**: Sends a notification when workflow generation succeeds
- **Error Notification**: Sends a notification when an error occurs
- **Harmful Query Alert**: Special notification for harmful queries

## Setup

1. Create a Telegram bot:
   - Open Telegram and search for @BotFather
   - Send `/newbot` and follow the instructions
   - Save the bot token you receive

2. Get your Chat ID:
   - Send a message to your bot
   - Visit: `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates`
   - Find your chat ID in the response

3. Configure in your `config.yaml`:
   ```yaml
   telegram:
     enabled: true
     botToken: "your_bot_token_here"
     chatId: "your_chat_id_here"
   ```
   
   Or alternatively, use environment variables:
   ```bash
   export TELEGRAM_BOT_TOKEN="your_bot_token_here"
   export TELEGRAM_CHAT_ID="your_chat_id_here"
   ```

4. Run the web app:
   ```bash
   cd apps/web
   bun run dev
   ```

## Testing

The notifications are sent asynchronously and won't block the main workflow generation process. If Telegram credentials are not provided or invalid, the app will continue to work normally without notifications.

## Message Format

Messages include:
- Clear emoji indicators (🔔, ✅, ❌, ⚠️)
- Timestamp of the event
- Query content
- Error details (for error notifications)

All messages use HTML formatting for better readability.