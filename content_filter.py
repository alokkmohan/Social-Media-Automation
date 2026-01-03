"""
Content Filtering and Customization Module
Processes and filters tweet content before posting to Facebook
"""

import re
import logging
from typing import Dict, Tuple

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ContentFilter:
    """Filter and customize tweet content for Facebook posting"""
    
    def __init__(self, config: Dict = None):
        """
        Initialize content filter with configuration
        
        Args:
            config: Configuration dictionary with filtering rules
        """
        self.config = config or {}
        self.max_length = self.config.get('max_length', 5000)
        self.hashtag_limit = self.config.get('hashtag_limit', 10)
        self.custom_prefix = self.config.get('custom_prefix', '')
        self.custom_suffix = self.config.get('custom_suffix', '')
        self.blacklist_keywords = [kw.lower() for kw in self.config.get('blacklist_keywords', [])]
        self.require_media = self.config.get('require_media', False)
        
        logger.info("Content filter initialized")
        if self.custom_prefix:
            logger.info(f"Custom prefix: {self.custom_prefix}")
        if self.custom_suffix:
            logger.info(f"Custom suffix: {self.custom_suffix}")
        if self.blacklist_keywords:
            logger.info(f"Blacklist keywords: {len(self.blacklist_keywords)} keywords")
    
    def process_tweet_text(self, text: str, username: str = None) -> str:
        """
        Process and format tweet text for Facebook
        
        Args:
            text: Original tweet text
            username: Twitter username (for prefix substitution)
            
        Returns:
            Processed text ready for Facebook
        """
        original_text = text
        
        # Add custom prefix (e.g., "📱 From @username:")
        if self.custom_prefix and username:
            prefix = self.custom_prefix.replace('{username}', username)
            text = f"{prefix}\n\n{text}"
        
        # Limit hashtags
        hashtags = re.findall(r'#\w+', text)
        if len(hashtags) > self.hashtag_limit:
            logger.info(f"Limiting hashtags from {len(hashtags)} to {self.hashtag_limit}")
            for hashtag in hashtags[self.hashtag_limit:]:
                # Replace only the first occurrence to avoid issues with repeated hashtags
                text = text.replace(hashtag, '', 1)
        
        # Clean up Twitter-specific URLs (t.co links remain as-is)
        # Note: @ mentions will appear but won't link on Facebook
        
        # Remove excessive whitespace
        text = re.sub(r'\n{3,}', '\n\n', text)  # Max 2 consecutive newlines
        text = re.sub(r' {2,}', ' ', text)  # Remove multiple spaces
        
        # Truncate if too long
        if len(text) > self.max_length:
            logger.info(f"Truncating text from {len(text)} to {self.max_length} characters")
            text = text[:self.max_length - 3] + '...'
        
        # Add custom suffix
        if self.custom_suffix:
            # Ensure there's spacing before suffix
            text = f"{text}\n\n{self.custom_suffix}"
        
        processed_text = text.strip()
        
        if processed_text != original_text:
            logger.debug(f"Text processed: {len(original_text)} -> {len(processed_text)} chars")
        
        return processed_text
    
    def should_skip_tweet(self, tweet_data: Dict) -> Tuple[bool, str]:
        """
        Determine if tweet should be skipped based on filters
        
        Args:
            tweet_data: Tweet dictionary with text and media
            
        Returns:
            Tuple of (should_skip: bool, reason: str)
        """
        text = tweet_data.get('text', '')
        
        # Check for blacklisted keywords
        if self.blacklist_keywords:
            text_lower = text.lower()
            for keyword in self.blacklist_keywords:
                if keyword in text_lower:
                    return True, f"Contains blacklisted keyword: '{keyword}'"
        
        # Check media requirement
        if self.require_media:
            media = tweet_data.get('media', [])
            if not media:
                return True, "No media attached (required by filter)"
        
        # Additional check for retweets (backup to Twitter handler filter)
        if text.startswith('RT @'):
            return True, "Is a retweet"
        
        # Check for quote tweets (optional filter)
        if self.config.get('skip_quote_tweets', False):
            if tweet_data.get('referenced_tweets'):
                for ref in tweet_data['referenced_tweets']:
                    if ref.get('type') == 'quoted':
                        return True, "Is a quote tweet"
        
        # Check minimum text length
        min_length = self.config.get('min_text_length', 0)
        if min_length > 0:
            # Count only non-URL text
            text_without_urls = re.sub(r'https?://\S+', '', text)
            if len(text_without_urls.strip()) < min_length:
                return True, f"Text too short (min: {min_length} chars)"
        
        # Tweet passes all filters
        return False, ""
    
    def get_filter_stats(self) -> Dict:
        """
        Get current filter configuration statistics
        
        Returns:
            Dictionary with filter settings
        """
        return {
            'max_length': self.max_length,
            'hashtag_limit': self.hashtag_limit,
            'has_prefix': bool(self.custom_prefix),
            'has_suffix': bool(self.custom_suffix),
            'blacklist_count': len(self.blacklist_keywords),
            'require_media': self.require_media,
            'skip_quote_tweets': self.config.get('skip_quote_tweets', False),
            'min_text_length': self.config.get('min_text_length', 0)
        }
