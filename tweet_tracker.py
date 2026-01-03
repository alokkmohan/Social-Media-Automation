"""
Tweet Tracker Module
Tracks processed tweets to avoid duplicate posting to Facebook
"""

import json
import os
import logging
from typing import Set
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class TweetTracker:
    """Track processed tweet IDs to prevent duplicate posts"""
    
    def __init__(self, db_file: str = 'processed_tweets.json'):
        """
        Initialize tweet tracker
        
        Args:
            db_file: Path to the JSON file storing processed tweet IDs
        """
        self.db_file = db_file
        self.processed_tweets = self._load_processed_tweets()
        logger.info(f"Tweet tracker initialized with {len(self.processed_tweets)} tracked tweets")
    
    def _load_processed_tweets(self) -> Set[str]:
        """
        Load processed tweet IDs from file
        
        Returns:
            Set of processed tweet IDs
        """
        if not os.path.exists(self.db_file):
            return set()
        
        try:
            with open(self.db_file, 'r') as f:
                data = json.load(f)
                return set(data.get('tweet_ids', []))
        except Exception as e:
            logger.error(f"Error loading processed tweets: {e}")
            return set()
    
    def _save_processed_tweets(self) -> bool:
        """
        Save processed tweet IDs to file
        
        Returns:
            True if successful, False otherwise
        """
        try:
            data = {
                'tweet_ids': list(self.processed_tweets),
                'last_updated': datetime.now().isoformat()
            }
            
            with open(self.db_file, 'w') as f:
                json.dump(data, f, indent=2)
            
            return True
        except Exception as e:
            logger.error(f"Error saving processed tweets: {e}")
            return False
    
    def is_processed(self, tweet_id: str) -> bool:
        """
        Check if a tweet has already been processed
        
        Args:
            tweet_id: Tweet ID to check
            
        Returns:
            True if already processed, False otherwise
        """
        return tweet_id in self.processed_tweets
    
    def mark_as_processed(self, tweet_id: str) -> bool:
        """
        Mark a tweet as processed
        
        Args:
            tweet_id: Tweet ID to mark as processed
            
        Returns:
            True if successful, False otherwise
        """
        self.processed_tweets.add(tweet_id)
        return self._save_processed_tweets()
    
    def get_unprocessed_tweets(self, tweets: list) -> list:
        """
        Filter out already processed tweets
        
        Args:
            tweets: List of tweet dictionaries
            
        Returns:
            List of unprocessed tweet dictionaries
        """
        unprocessed = []
        for tweet in tweets:
            tweet_id = str(tweet.get('id'))
            if not self.is_processed(tweet_id):
                unprocessed.append(tweet)
        
        return unprocessed
    
    def get_stats(self) -> dict:
        """
        Get statistics about tracked tweets
        
        Returns:
            Dictionary with statistics
        """
        return {
            'total_processed': len(self.processed_tweets),
            'db_file': self.db_file
        }
