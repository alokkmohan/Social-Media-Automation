"""
Enhanced Tweet Tracker with SQLite Database
Provides scalable, persistent storage for processed tweets
"""

import sqlite3
import logging
from datetime import datetime
from typing import Set, List, Dict, Optional

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class EnhancedTweetTracker:
    """Track processed tweets using SQLite database for better scalability"""
    
    def __init__(self, db_file: str = 'tweet_tracker.db'):
        """
        Initialize SQLite-based tweet tracker
        
        Args:
            db_file: Path to SQLite database file
        """
        self.db_file = db_file
        self.conn = sqlite3.connect(db_file, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row  # Enable column access by name
        self._create_tables()
        logger.info(f"SQLite tweet tracker initialized: {db_file}")
    
    def _create_tables(self):
        """Create necessary database tables and indexes"""
        cursor = self.conn.cursor()
        
        # Main table for processed tweets
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS processed_tweets (
                tweet_id TEXT PRIMARY KEY,
                username TEXT NOT NULL,
                processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                facebook_post_id TEXT,
                status TEXT DEFAULT 'success',
                tweet_text TEXT,
                media_count INTEGER DEFAULT 0,
                error_message TEXT
            )
        ''')
        
        # Create indexes for faster queries
        cursor.execute('''
            CREATE INDEX IF NOT EXISTS idx_username 
            ON processed_tweets(username)
        ''')
        
        cursor.execute('''
            CREATE INDEX IF NOT EXISTS idx_processed_at 
            ON processed_tweets(processed_at)
        ''')
        
        cursor.execute('''
            CREATE INDEX IF NOT EXISTS idx_status 
            ON processed_tweets(status)
        ''')
        
        self.conn.commit()
        logger.info("Database tables and indexes created")
    
    def is_processed(self, tweet_id: str) -> bool:
        """
        Check if a tweet has already been processed
        
        Args:
            tweet_id: Tweet ID to check
            
        Returns:
            True if already processed, False otherwise
        """
        cursor = self.conn.cursor()
        cursor.execute(
            'SELECT 1 FROM processed_tweets WHERE tweet_id = ?',
            (str(tweet_id),)
        )
        return cursor.fetchone() is not None
    
    def mark_as_processed(
        self, 
        tweet_id: str, 
        username: str = '',
        fb_post_id: Optional[str] = None, 
        status: str = 'success',
        tweet_text: Optional[str] = None,
        media_count: int = 0,
        error_message: Optional[str] = None
    ) -> bool:
        """
        Mark a tweet as processed
        
        Args:
            tweet_id: Tweet ID
            username: Twitter username
            fb_post_id: Facebook post ID (if successful)
            status: 'success' or 'failed'
            tweet_text: Tweet text content (optional)
            media_count: Number of media items
            error_message: Error message if failed
            
        Returns:
            True if successful, False otherwise
        """
        try:
            cursor = self.conn.cursor()
            cursor.execute('''
                INSERT OR REPLACE INTO processed_tweets 
                (tweet_id, username, facebook_post_id, status, tweet_text, media_count, error_message)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ''', (
                str(tweet_id), 
                username, 
                fb_post_id, 
                status,
                tweet_text[:200] if tweet_text else None,  # Store first 200 chars
                media_count,
                error_message
            ))
            self.conn.commit()
            return True
        except Exception as e:
            logger.error(f"Error marking tweet as processed: {e}")
            self.conn.rollback()
            return False
    
    def get_unprocessed_tweets(self, tweets: List[Dict]) -> List[Dict]:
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
    
    def get_stats(self) -> Dict:
        """
        Get statistics about tracked tweets
        
        Returns:
            Dictionary with statistics
        """
        cursor = self.conn.cursor()
        cursor.execute('''
            SELECT 
                COUNT(*) as total,
                COUNT(CASE WHEN status = 'success' THEN 1 END) as successful,
                COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed,
                MAX(processed_at) as last_processed
            FROM processed_tweets
        ''')
        row = cursor.fetchone()
        
        # Get per-username stats
        cursor.execute('''
            SELECT username, COUNT(*) as count
            FROM processed_tweets
            GROUP BY username
            ORDER BY count DESC
        ''')
        username_stats = {row['username']: row['count'] for row in cursor.fetchall()}
        
        return {
            'total_processed': row['total'],
            'successful': row['successful'],
            'failed': row['failed'],
            'last_processed': row['last_processed'],
            'by_username': username_stats,
            'db_file': self.db_file
        }
    
    def get_recent_tweets(self, limit: int = 10) -> List[Dict]:
        """
        Get recently processed tweets
        
        Args:
            limit: Maximum number of tweets to return
            
        Returns:
            List of tweet records
        """
        cursor = self.conn.cursor()
        cursor.execute('''
            SELECT tweet_id, username, processed_at, status, tweet_text, media_count
            FROM processed_tweets
            ORDER BY processed_at DESC
            LIMIT ?
        ''', (limit,))
        
        return [dict(row) for row in cursor.fetchall()]
    
    def get_failed_tweets(self, limit: int = 50) -> List[Dict]:
        """
        Get failed tweet processing attempts
        
        Args:
            limit: Maximum number of records to return
            
        Returns:
            List of failed tweet records
        """
        cursor = self.conn.cursor()
        cursor.execute('''
            SELECT tweet_id, username, processed_at, error_message, tweet_text
            FROM processed_tweets
            WHERE status = 'failed'
            ORDER BY processed_at DESC
            LIMIT ?
        ''', (limit,))
        
        return [dict(row) for row in cursor.fetchall()]
    
    def cleanup_old_records(self, days: int = 90) -> int:
        """
        Remove records older than specified days
        
        Args:
            days: Number of days to keep
            
        Returns:
            Number of records deleted
        """
        try:
            cursor = self.conn.cursor()
            cursor.execute('''
                DELETE FROM processed_tweets 
                WHERE processed_at < datetime('now', '-' || ? || ' days')
            ''', (days,))
            deleted_count = cursor.rowcount
            self.conn.commit()
            
            # Vacuum to reclaim space
            cursor.execute('VACUUM')
            
            logger.info(f"Cleaned up {deleted_count} records older than {days} days")
            return deleted_count
        except Exception as e:
            logger.error(f"Error cleaning up old records: {e}")
            self.conn.rollback()
            return 0
    
    def export_to_json(self, output_file: str = 'tweets_export.json') -> bool:
        """
        Export all records to JSON file (for backup)
        
        Args:
            output_file: Output JSON file path
            
        Returns:
            True if successful, False otherwise
        """
        try:
            import json
            
            cursor = self.conn.cursor()
            cursor.execute('SELECT * FROM processed_tweets ORDER BY processed_at')
            
            records = [dict(row) for row in cursor.fetchall()]
            
            with open(output_file, 'w') as f:
                json.dump(records, f, indent=2, default=str)
            
            logger.info(f"Exported {len(records)} records to {output_file}")
            return True
        except Exception as e:
            logger.error(f"Error exporting to JSON: {e}")
            return False
    
    def close(self):
        """Close database connection"""
        if self.conn:
            self.conn.close()
            logger.info("Database connection closed")
    
    def __del__(self):
        """Cleanup on deletion"""
        self.close()
