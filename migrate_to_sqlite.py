"""
Migration Script: JSON to SQLite
Migrates existing processed_tweets.json to SQLite database
"""

import json
import os
import logging
from datetime import datetime
from enhanced_tweet_tracker import EnhancedTweetTracker

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


def migrate_json_to_sqlite(
    json_file: str = 'processed_tweets.json',
    db_file: str = 'tweet_tracker.db'
):
    """
    Migrate data from JSON file to SQLite database
    
    Args:
        json_file: Path to JSON file
        db_file: Path to SQLite database
    """
    logger.info("Starting migration from JSON to SQLite...")
    
    # Check if JSON file exists
    if not os.path.exists(json_file):
        logger.warning(f"JSON file not found: {json_file}")
        logger.info("No migration needed - starting with fresh database")
        return
    
    try:
        # Load JSON data
        with open(json_file, 'r') as f:
            data = json.load(f)
        
        tweet_ids = data.get('tweet_ids', [])
        logger.info(f"Found {len(tweet_ids)} tweets in JSON file")
        
        if not tweet_ids:
            logger.info("No tweets to migrate")
            return
        
        # Initialize SQLite tracker
        tracker = EnhancedTweetTracker(db_file=db_file)
        
        # Migrate each tweet
        migrated = 0
        skipped = 0
        
        for tweet_id in tweet_ids:
            # Check if already exists in database
            if tracker.is_processed(str(tweet_id)):
                skipped += 1
                continue
            
            # Add to database (we don't have username, so use 'migrated')
            success = tracker.mark_as_processed(
                tweet_id=str(tweet_id),
                username='migrated',
                status='success'
            )
            
            if success:
                migrated += 1
        
        logger.info(f"Migration complete!")
        logger.info(f"  Migrated: {migrated} tweets")
        logger.info(f"  Skipped (already exists): {skipped} tweets")
        
        # Backup original JSON file
        backup_file = f"{json_file}.backup"
        os.rename(json_file, backup_file)
        logger.info(f"Original JSON backed up to: {backup_file}")
        
        # Show stats
        stats = tracker.get_stats()
        logger.info(f"Database now contains {stats['total_processed']} tweets")
        
        tracker.close()
        
    except Exception as e:
        logger.error(f"Migration failed: {e}", exc_info=True)
        raise


if __name__ == "__main__":
    print("""
    ╔════════════════════════════════════════════════════════════════╗
    ║                                                                ║
    ║          JSON to SQLite Migration Tool                         ║
    ║                                                                ║
    ╚════════════════════════════════════════════════════════════════╝
    """)
    
    migrate_json_to_sqlite()
    
    print("\n✓ Migration completed successfully!\n")
