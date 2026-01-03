"""
Twitter to Facebook Automation
Main script to automate cross-posting from Twitter to Facebook
"""

import os
import sys
import time
import logging
from datetime import datetime
from dotenv import load_dotenv
from twitter_handler import TwitterHandler
from facebook_handler import FacebookHandler
from enhanced_tweet_tracker import EnhancedTweetTracker
from health_monitor import HealthMonitor
from content_filter import ContentFilter

# Configure logging with file and console output
log_format = '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
logging.basicConfig(
    level=logging.INFO,
    format=log_format,
    handlers=[
        logging.FileHandler('automation.log'),
        logging.StreamHandler(sys.stdout)
    ]
)
logger = logging.getLogger(__name__)


class TwitterToFacebookAutomation:
    """Main automation class to orchestrate Twitter to Facebook cross-posting"""
    
    def __init__(self):
        """Initialize the automation with credentials from environment variables"""
        load_dotenv()
        
        # Validate required environment variables
        self._validate_environment()
        
        # Initialize handlers
        self.twitter_handler = TwitterHandler(
            bearer_token=os.getenv('TWITTER_BEARER_TOKEN')
        )
        
        self.facebook_handler = FacebookHandler(
            page_access_token=os.getenv('FACEBOOK_PAGE_ACCESS_TOKEN'),
            page_id=os.getenv('FACEBOOK_PAGE_ID')
        )
        
        self.tweet_tracker = EnhancedTweetTracker(
            db_file=os.getenv('TWEET_TRACKER_DB', 'tweet_tracker.db')
        )
        
        # Get monitored accounts
        self.your_username = os.getenv('YOUR_TWITTER_USERNAME')
        monitored_accounts = os.getenv('MONITORED_ACCOUNTS', '')
        
        # Build list of all accounts to monitor
        self.monitored_usernames = [self.your_username]
        if monitored_accounts.strip():
            additional_accounts = [acc.strip() for acc in monitored_accounts.split(',')]
            self.monitored_usernames.extend(additional_accounts)
        
        # Remove duplicates and empty strings
        self.monitored_usernames = list(filter(None, set(self.monitored_usernames)))
        
        self.poll_interval = int(os.getenv('POLL_INTERVAL', 60))
        self.max_retries = int(os.getenv('MAX_RETRIES', 3))
        self.retry_delay = int(os.getenv('RETRY_DELAY', 5))
        
        # Initialize health monitor
        smtp_config = None
        if os.getenv('SMTP_SERVER'):
            smtp_config = {
                'server': os.getenv('SMTP_SERVER'),
                'port': int(os.getenv('SMTP_PORT', 587)),
                'username': os.getenv('SMTP_USERNAME'),
                'password': os.getenv('SMTP_PASSWORD'),
                'from_email': os.getenv('SMTP_FROM_EMAIL')
            }
        
        self.health_monitor = HealthMonitor(
            alert_email=os.getenv('ALERT_EMAIL'),
            smtp_config=smtp_config
        )
        
        # Initialize content filter
        filter_config = {
            'max_length': int(os.getenv('CONTENT_MAX_LENGTH', 5000)),
            'hashtag_limit': int(os.getenv('CONTENT_HASHTAG_LIMIT', 10)),
            'custom_prefix': os.getenv('CONTENT_PREFIX', ''),
            'custom_suffix': os.getenv('CONTENT_SUFFIX', ''),
            'require_media': os.getenv('CONTENT_REQUIRE_MEDIA', 'false').lower() == 'true',
            'skip_quote_tweets': os.getenv('CONTENT_SKIP_QUOTES', 'false').lower() == 'true',
            'min_text_length': int(os.getenv('CONTENT_MIN_LENGTH', 0)),
            'blacklist_keywords': [kw.strip() for kw in os.getenv('CONTENT_BLACKLIST', '').split(',') if kw.strip()]
        }
        
        self.content_filter = ContentFilter(config=filter_config)
        
        # Statistics
        self.stats = {
            'total_checks': 0,
            'total_tweets_found': 0,
            'total_posted': 0,
            'total_failed': 0,
            'start_time': datetime.now()
        }
        
        logger.info("=" * 70)
        logger.info("Twitter to Facebook Automation Initialized")
        logger.info("=" * 70)
        logger.info(f"Monitoring accounts: {', '.join(self.monitored_usernames)}")
        logger.info(f"Poll interval: {self.poll_interval} seconds")
        logger.info(f"Max retries: {self.max_retries}")
        logger.info(f"Facebook Page ID: {os.getenv('FACEBOOK_PAGE_ID')}")
        logger.info("=" * 70)
    
    def _validate_environment(self):
        """Validate that all required environment variables are set"""
        required_vars = [
            'TWITTER_BEARER_TOKEN',
            'YOUR_TWITTER_USERNAME',
            'FACEBOOK_PAGE_ACCESS_TOKEN',
            'FACEBOOK_PAGE_ID'
        ]
        
        missing_vars = [var for var in required_vars if not os.getenv(var)]
        
        if missing_vars:
            error_msg = f"Missing required environment variables: {', '.join(missing_vars)}"
            logger.error(error_msg)
            raise ValueError(error_msg)
        
        logger.info("✓ All required environment variables are set")
    
    def post_with_retry(self, tweet, username, max_attempts=None):
        """
        Post tweet to Facebook with retry mechanism
        
        Args:
            tweet: Tweet data dictionary
            username: Twitter username
            max_attempts: Maximum retry attempts (uses self.max_retries if None)
            
        Returns:
            True if successful, False otherwise
        """
        if max_attempts is None:
            max_attempts = self.max_retries
        
        tweet_id = str(tweet['id'])
        
        for attempt in range(1, max_attempts + 1):
            try:
                logger.info(f"Posting attempt {attempt}/{max_attempts} for tweet {tweet_id}")
                
                success = self.facebook_handler.post_tweet_to_facebook(tweet)
                
                if success:
                    logger.info(f"✓ Successfully posted tweet {tweet_id} to Facebook")
                    self.health_monitor.record_success()
                    return True
                else:
                    if attempt < max_attempts:
                        logger.warning(f"Attempt {attempt} failed, retrying in {self.retry_delay} seconds...")
                        time.sleep(self.retry_delay)
                    else:
                        logger.error(f"✗ All {max_attempts} attempts failed for tweet {tweet_id}")
                        self.health_monitor.record_failure()
                        
            except Exception as e:
                logger.error(f"Exception on attempt {attempt}: {e}")
                if attempt < max_attempts:
                    time.sleep(self.retry_delay)
        
        return False
    
    def process_new_tweets(self):
        """Fetch and process new tweets from monitored accounts"""
        self.stats['total_checks'] += 1
        
        logger.info("")
        logger.info("=" * 70)
        logger.info(f"Check #{self.stats['total_checks']} - {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        logger.info("=" * 70)
        
        try:
            # Fetch tweets from all monitored accounts
            all_tweets = self.twitter_handler.fetch_tweets_from_accounts(
                usernames=self.monitored_usernames,
                max_results=10
            )
            
            total_new_tweets = 0
            total_posted = 0
            total_failed = 0
            
            # Process tweets from each account
            for username, tweets in all_tweets.items():
                if not tweets:
                    logger.info(f"[@{username}] No tweets fetched")
                    continue
                
                # Filter out already processed tweets
                new_tweets = self.tweet_tracker.get_unprocessed_tweets(tweets)
                
                if not new_tweets:
                    logger.info(f"[@{username}] No new tweets (all already processed)")
                    continue
                
                logger.info(f"[@{username}] Found {len(new_tweets)} new tweet(s)")
                total_new_tweets += len(new_tweets)
                
                # Post each new tweet to Facebook
                for tweet in new_tweets:
                    tweet_id = str(tweet['id'])
                    tweet_text = tweet['text']
                    media_count = len(tweet.get('media', []))
                    
                    logger.info("")
                    logger.info(f"→ Processing tweet {tweet_id} from @{username}")
                    logger.info(f"  Text: {tweet_text[:100]}{'...' if len(tweet_text) > 100 else ''}")
                    logger.info(f"  Media: {media_count} image(s)")
                    
                    # Apply content filtering
                    should_skip, skip_reason = self.content_filter.should_skip_tweet(tweet)
                    if should_skip:
                        logger.info(f"  ⊗ Skipping tweet: {skip_reason}")
                        self.tweet_tracker.mark_as_processed(
                            tweet_id=tweet_id,
                            username=username,
                            status='skipped',
                            tweet_text=tweet_text,
                            media_count=media_count,
                            error_message=skip_reason
                        )
                        continue
                    
                    # Process tweet text with custom formatting
                    processed_text = self.content_filter.process_tweet_text(tweet_text, username)
                    if processed_text != tweet_text:
                        logger.info(f"  ✎ Text processed ({len(tweet_text)} → {len(processed_text)} chars)")
                        tweet['text'] = processed_text
                    
                    # Post to Facebook with retry
                    success = self.post_with_retry(tweet, username)
                    
                    if success:
                        # Mark as processed with success status
                        self.tweet_tracker.mark_as_processed(
                            tweet_id=tweet_id,
                            username=username,
                            status='success',
                            tweet_text=processed_text,
                            media_count=media_count
                        )
                        total_posted += 1
                        self.stats['total_posted'] += 1
                    else:
                        # Mark as failed
                        self.tweet_tracker.mark_as_processed(
                            tweet_id=tweet_id,
                            username=username,
                            status='failed',
                            tweet_text=processed_text,
                            media_count=media_count,
                            error_message='Post failed after retries'
                        )
                        total_failed += 1
                        self.stats['total_failed'] += 1
                    
                    # Delay between posts to respect rate limits
                    time.sleep(2)
            
            # Update statistics
            self.stats['total_tweets_found'] += total_new_tweets
            
            # Summary
            logger.info("")
            logger.info("-" * 70)
            logger.info(f"Check Complete: New={total_new_tweets}, Posted={total_posted}, Failed={total_failed}")
            
            # Show overall statistics
            tracker_stats = self.tweet_tracker.get_stats()
            runtime = datetime.now() - self.stats['start_time']
            
            logger.info(f"Total Statistics: Checks={self.stats['total_checks']}, "
                       f"Found={self.stats['total_tweets_found']}, "
                       f"Posted={self.stats['total_posted']}, "
                       f"Failed={self.stats['total_failed']}")
            logger.info(f"Runtime: {str(runtime).split('.')[0]}")
            logger.info("-" * 70)
            
            # Check health status
            self.health_monitor.check_health()
            
        except Exception as e:
            logger.error(f"Error during tweet processing: {e}", exc_info=True)
    
    def run(self, continuous: bool = True):
        """
        Run the automation
        
        Args:
            continuous: If True, run continuously with polling. If False, run once.
        """
        logger.info("")
        logger.info("🚀 Starting Twitter to Facebook Automation")
        logger.info("")
        
        try:
            if continuous:
                logger.info(f"⚡ Running in CONTINUOUS mode")
                logger.info(f"⏱️  Checking every {self.poll_interval} seconds")
                logger.info(f"⌨️  Press Ctrl+C to stop")
                logger.info("")
                
                while True:
                    try:
                        self.process_new_tweets()
                    except Exception as e:
                        logger.error(f"Error during processing: {e}", exc_info=True)
                    
                    logger.info(f"\n💤 Waiting {self.poll_interval} seconds before next check...\n")
                    time.sleep(self.poll_interval)
            else:
                logger.info("Running in SINGLE-RUN mode")
                self.process_new_tweets()
                logger.info("\n✓ Single run complete\n")
                
        except KeyboardInterrupt:
            logger.info("\n\n" + "=" * 70)
            logger.info("🛑 Automation stopped by user")
            self._print_final_stats()
            self.health_monitor.print_health_report()
            logger.info("=" * 70)
        except Exception as e:
            logger.error(f"Fatal error: {e}", exc_info=True)
            raise
    
    def _print_final_stats(self):
        """Print final statistics before shutdown"""
        runtime = datetime.now() - self.stats['start_time']
        
        logger.info("")
        logger.info("Final Statistics:")
        logger.info(f"  Total checks: {self.stats['total_checks']}")
        logger.info(f"  Tweets found: {self.stats['total_tweets_found']}")
        logger.info(f"  Successfully posted: {self.stats['total_posted']}")
        logger.info(f"  Failed posts: {self.stats['total_failed']}")
        logger.info(f"  Success rate: {(self.stats['total_posted'] / max(self.stats['total_tweets_found'], 1) * 100):.1f}%")
        logger.info(f"  Total runtime: {str(runtime).split('.')[0]}")
        logger.info("")


def main():
    """Entry point for the automation script"""
    print("""
    ╔════════════════════════════════════════════════════════════════╗
    ║                                                                ║
    ║        Twitter to Facebook Automation                          ║
    ║        Cross-posting tweets automatically                      ║
    ║                                                                ║
    ╚════════════════════════════════════════════════════════════════╝
    """)
    
    try:
        automation = TwitterToFacebookAutomation()
        
        # Run continuously by default
        # Set continuous=False to run once
        automation.run(continuous=True)
        
    except Exception as e:
        logger.error(f"Failed to start automation: {e}", exc_info=True)
        exit(1)


if __name__ == "__main__":
    main()
