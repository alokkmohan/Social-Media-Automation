"""
Twitter API Handler Module
Handles fetching tweets from specified Twitter accounts using Twitter API v2
"""

import tweepy
import os
import logging
from typing import List, Dict, Optional
from retry_utils import retry_on_failure

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class TwitterHandler:
    """Handle Twitter API operations for fetching tweets"""
    
    def __init__(self, bearer_token: str):
        """
        Initialize Twitter API client
        
        Args:
            bearer_token: Twitter API Bearer Token for authentication
        """
        self.client = tweepy.Client(bearer_token=bearer_token)
        logger.info("Twitter API client initialized")
    
    @retry_on_failure(max_attempts=3, delay=5, backoff=2)
    def get_user_id(self, username: str) -> Optional[str]:
        """
        Get Twitter user ID from username
        
        Args:
            username: Twitter username (without @)
            
        Returns:
            User ID as string, or None if not found
        """
        user = self.client.get_user(username=username)
        if user.data:
            return user.data.id
        return None
    
    @retry_on_failure(max_attempts=3, delay=5, backoff=2)
    def get_recent_tweets(self, user_id: str, max_results: int = 10) -> List[Dict]:
        """
        Fetch recent tweets from a user
        
        Args:
            user_id: Twitter user ID
            max_results: Maximum number of tweets to fetch (default 10)
            
        Returns:
            List of tweet dictionaries with relevant information
        """
        tweets = self.client.get_users_tweets(
            id=user_id,
            max_results=max_results,
            tweet_fields=['created_at', 'text', 'attachments', 'referenced_tweets'],
            expansions=['attachments.media_keys'],
            media_fields=['url', 'type', 'preview_image_url']
        )
        
        if not tweets.data:
            return []
        
        # Create a mapping of media keys to media objects
        media_dict = {}
        if tweets.includes and 'media' in tweets.includes:
            for media in tweets.includes['media']:
                media_dict[media.media_key] = media
        
        processed_tweets = []
        for tweet in tweets.data:
            # Skip retweets and replies
            if tweet.referenced_tweets:
                # Check if it's a retweet or reply
                ref_types = [ref.type for ref in tweet.referenced_tweets]
                if 'retweeted' in ref_types or 'replied_to' in ref_types:
                    continue
            
            tweet_data = {
                'id': tweet.id,
                'text': tweet.text,
                'created_at': tweet.created_at,
                'media': []
            }
            
            # Extract media URLs if present
            if hasattr(tweet, 'attachments') and tweet.attachments:
                media_keys = tweet.attachments.get('media_keys', [])
                for media_key in media_keys:
                    if media_key in media_dict:
                        media_obj = media_dict[media_key]
                        if media_obj.type == 'photo':
                            tweet_data['media'].append({
                                'type': 'photo',
                                'url': media_obj.url
                            })
            
            processed_tweets.append(tweet_data)
        
        return processed_tweets
    
    def fetch_tweets_from_accounts(self, usernames: List[str], max_results: int = 10) -> Dict[str, List[Dict]]:
        """
        Fetch recent tweets from multiple accounts
        
        Args:
            usernames: List of Twitter usernames to monitor
            max_results: Maximum number of tweets per account
            
        Returns:
            Dictionary mapping usernames to their tweet lists
        """
        all_tweets = {}
        
        for username in usernames:
            logger.info(f"Fetching tweets from @{username}")
            
            try:
                user_id = self.get_user_id(username)
                
                if not user_id:
                    logger.warning(f"Could not find user ID for @{username}")
                    continue
                
                tweets = self.get_recent_tweets(user_id, max_results)
                all_tweets[username] = tweets
                logger.info(f"Fetched {len(tweets)} tweets from @{username}")
                
            except Exception as e:
                logger.error(f"Failed to fetch tweets from @{username}: {e}")
                all_tweets[username] = []
        
        return all_tweets
