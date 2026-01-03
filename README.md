# Twitter to Facebook Automation

Automatically cross-post tweets from your Twitter account and other specified Twitter accounts to your Facebook Page.

## Features

- ✅ Automatically posts tweets from your Twitter account to Facebook
- ✅ Monitors specified public Twitter accounts and posts their tweets to your Facebook Page
- ✅ Supports single and multiple images
- ✅ Preserves tweet text and images
- ✅ Ignores retweets and replies
- ✅ Prevents duplicate posting with persistent tracking
- ✅ Modular, clean, and production-ready code
- ✅ Uses only official Twitter API v2 and Facebook Graph API

## Project Structure

```
Social media automation/
├── main.py                    # Main automation script
├── twitter_handler.py         # Twitter API operations
├── facebook_handler.py        # Facebook API operations
├── tweet_tracker.py           # Duplicate prevention system
├── requirements.txt           # Python dependencies
├── .env.example              # Environment variables template
├── .gitignore                # Git ignore rules
├── processed_tweets.json     # Auto-generated tweet tracking database
└── README.md                 # This file
```

## Prerequisites

### 1. Twitter API Access

You need Twitter API v2 access with Bearer Token:

1. Go to [Twitter Developer Portal](https://developer.twitter.com/en/portal/dashboard)
2. Create a new project and app
3. Generate API keys and Bearer Token
4. Required credentials:
   - API Key
   - API Secret
   - Access Token
   - Access Token Secret
   - Bearer Token

### 2. Facebook Page Access Token

You need a Facebook Page Access Token with proper permissions:

1. Go to [Facebook Developers](https://developers.facebook.com/)
2. Create an app (Business type)
3. Add "Facebook Login" product
4. Go to Graph API Explorer
5. Select your Page and generate a Page Access Token
6. Required permissions:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_manage_posts`
7. Get your Facebook Page ID from your Page settings or Graph API Explorer

**Important:** Generate a long-lived Page Access Token (60 days or never expires) for production use.

## Installation

### Step 1: Clone or Download

The project is already in your VS Code workspace.

### Step 2: Install Python Dependencies

```bash
pip install -r requirements.txt
```

Or install individually:
```bash
pip install tweepy requests python-dotenv Pillow
```

### Step 3: Configure Environment Variables

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

2. Edit `.env` and add your credentials:

```env
# Twitter (X) API Credentials
TWITTER_API_KEY=your_twitter_api_key_here
TWITTER_API_SECRET=your_twitter_api_secret_here
TWITTER_ACCESS_TOKEN=your_twitter_access_token_here
TWITTER_ACCESS_TOKEN_SECRET=your_twitter_access_token_secret_here
TWITTER_BEARER_TOKEN=your_twitter_bearer_token_here

# Your Twitter username (without @)
YOUR_TWITTER_USERNAME=your_username

# Additional Twitter accounts to monitor (comma-separated, without @)
MONITORED_ACCOUNTS=elonmusk,nasa,github

# Facebook API Credentials
FACEBOOK_PAGE_ACCESS_TOKEN=your_facebook_page_access_token_here
FACEBOOK_PAGE_ID=your_facebook_page_id_here

# Polling interval in seconds (how often to check for new tweets)
POLL_INTERVAL=60
```

## Usage

### Run the Automation

**Continuous Mode (Recommended):**
```bash
python main.py
```

This will run continuously, checking for new tweets every 60 seconds (or your configured interval).

**Stop the automation:**
Press `Ctrl+C`

### Run from VS Code

1. Open `main.py` in VS Code
2. Press `F5` or click "Run" → "Run Without Debugging"
3. View output in the integrated terminal

### Single Run Mode

To run once and exit, modify `main.py`:

```python
automation.run(continuous=False)
```

Then run:
```bash
python main.py
```

## How It Works

1. **Initialization**: Loads credentials and initializes Twitter and Facebook API handlers
2. **Monitoring**: Fetches recent tweets from your account and monitored accounts
3. **Filtering**: 
   - Skips retweets and replies
   - Checks against processed tweet database to avoid duplicates
4. **Cross-posting**: Posts new tweets to your Facebook Page with:
   - Original text
   - All images (single or multiple)
5. **Tracking**: Marks posted tweets as processed in `processed_tweets.json`
6. **Loop**: Waits for the configured interval and repeats

## Module Details

### `twitter_handler.py`
- Fetches tweets using Twitter API v2
- Filters out retweets and replies
- Extracts tweet text and media URLs

### `facebook_handler.py`
- Posts to Facebook Page using Graph API
- Handles text-only, single image, and multiple image posts
- Downloads and uploads images as needed

### `tweet_tracker.py`
- Tracks processed tweet IDs in JSON file
- Prevents duplicate posting
- Provides statistics

### `main.py`
- Orchestrates the entire workflow
- Implements polling mechanism
- Handles errors and logging

## Troubleshooting

### API Rate Limits

- **Twitter**: 10,000 tweets per month for v2 API (Basic tier)
- **Facebook**: 200 calls per hour per user

The automation includes delays to respect rate limits.

### Common Issues

**"Missing required environment variables"**
- Ensure all required variables are set in `.env`

**"Could not find user ID"**
- Check that Twitter usernames are correct (without @)
- Ensure the accounts are public

**"Error posting to Facebook"**
- Verify your Page Access Token has required permissions
- Check that token hasn't expired
- Confirm Page ID is correct

**"No new tweets found"**
- The accounts may not have posted recently
- Check if tweets are retweets/replies (these are filtered out)

## Security Notes

- ✅ Never commit `.env` file to git
- ✅ Keep API keys and tokens secret
- ✅ Use environment variables for all credentials
- ✅ Rotate tokens periodically
- ✅ Use long-lived tokens for production

## Customization

### Change Polling Interval

Edit `.env`:
```env
POLL_INTERVAL=120  # Check every 2 minutes
```

### Fetch More Tweets Per Check

Edit `main.py`, line 66:
```python
max_results=20  # Fetch up to 20 tweets (default: 10)
```

### Add More Monitored Accounts

Edit `.env`:
```env
MONITORED_ACCOUNTS=account1,account2,account3,account4
```

## Logs

The automation provides detailed logging:
- Info: Normal operations
- Warning: Non-critical issues
- Error: Failed operations

View logs in the terminal where you run `main.py`.

## Production Deployment

For 24/7 operation, consider:

1. **Linux Server with systemd**: Create a service
2. **Docker**: Containerize the application
3. **Cloud Functions**: AWS Lambda, Google Cloud Functions
4. **PaaS**: Heroku, Render, Railway

Example systemd service:
```ini
[Unit]
Description=Twitter to Facebook Automation
After=network.target

[Service]
Type=simple
User=your_user
WorkingDirectory=/path/to/Social media automation
ExecStart=/usr/bin/python3 main.py
Restart=always

[Install]
WantedBy=multi-user.target
```

## License

This project is provided as-is for personal use.

## Support

For issues:
1. Check that all credentials are correct
2. Verify API access and permissions
3. Check logs for specific error messages
4. Ensure Twitter and Facebook accounts are accessible

---

**Built with:**
- Python 3.8+
- Tweepy (Twitter API)
- Facebook Graph API
- VS Code

**Last Updated:** December 2025
