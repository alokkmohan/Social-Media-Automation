"""
Facebook API Handler Module
Handles posting content to Facebook Page using Facebook Graph API
"""

import requests
import logging
from typing import List, Dict, Optional
import io
from retry_utils import retry_on_failure

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class FacebookHandler:
    """Handle Facebook Graph API operations for posting to a Page"""
    
    def __init__(self, page_access_token: str, page_id: str):
        """
        Initialize Facebook API handler
        
        Args:
            page_access_token: Facebook Page Access Token
            page_id: Facebook Page ID
        """
        self.page_access_token = page_access_token
        self.page_id = page_id
        self.graph_api_url = "https://graph.facebook.com/v18.0"
        logger.info("Facebook API handler initialized")
    
    @retry_on_failure(max_attempts=3, delay=2, backoff=2)
    def download_image(self, image_url: str) -> Optional[bytes]:
        """
        Download image from URL
        
        Args:
            image_url: URL of the image to download
            
        Returns:
            Image bytes or None if download failed
        """
        response = requests.get(image_url, timeout=10)
        response.raise_for_status()
        return response.content
    
    @retry_on_failure(max_attempts=3, delay=3, backoff=2)
    def upload_photo(self, image_data: bytes) -> Optional[str]:
        """
        Upload a photo to Facebook and get the photo ID
        
        Args:
            image_data: Image bytes
            
        Returns:
            Photo ID or None if upload failed
        """
        url = f"{self.graph_api_url}/{self.page_id}/photos"
        
        files = {'source': io.BytesIO(image_data)}
        data = {
            'access_token': self.page_access_token,
            'published': 'false'  # Upload without publishing
        }
        
        response = requests.post(url, files=files, data=data, timeout=30)
        response.raise_for_status()
        
        result = response.json()
        return result.get('id')
    
    @retry_on_failure(max_attempts=3, delay=5, backoff=2)
    def post_with_single_photo(self, message: str, image_url: str) -> bool:
        """
        Post a message with a single photo to Facebook Page
        
        Args:
            message: Text content to post
            image_url: URL of the image to post
            
        Returns:
            True if successful, False otherwise
        """
        url = f"{self.graph_api_url}/{self.page_id}/photos"
        
        data = {
            'access_token': self.page_access_token,
            'message': message,
            'url': image_url
        }
        
        response = requests.post(url, data=data, timeout=30)
        response.raise_for_status()
        
        logger.info("Successfully posted to Facebook with single photo")
        return True
    
    def post_with_multiple_photos(self, message: str, image_urls: List[str]) -> bool:
        """
        Post a message with multiple photos to Facebook Page
        
        Args:
            message: Text content to post
            image_urls: List of image URLs to post
            
        Returns:
            True if successful, False otherwise
        """
        try:
            # Upload all photos first
            photo_ids = []
            for image_url in image_urls:
                try:
                    image_data = self.download_image(image_url)
                    if image_data:
                        photo_id = self.upload_photo(image_data)
                        if photo_id:
                            photo_ids.append(photo_id)
                except Exception as e:
                    logger.warning(f"Failed to process image {image_url}: {e}")
                    continue
            
            if not photo_ids:
                logger.error("No photos were successfully uploaded")
                return False
            
            # Create the multi-photo post
            url = f"{self.graph_api_url}/{self.page_id}/feed"
            
            # Build attached_media parameter
            attached_media = [{'media_fbid': photo_id} for photo_id in photo_ids]
            
            data = {
                'access_token': self.page_access_token,
                'message': message,
                'attached_media': str(attached_media).replace("'", '"')
            }
            
            response = requests.post(url, data=data, timeout=30)
            response.raise_for_status()
            
            logger.info(f"Successfully posted to Facebook with {len(photo_ids)} photos")
            return True
            
        except Exception as e:
            logger.error(f"Error posting to Facebook with multiple photos: {e}")
            return False
    
    @retry_on_failure(max_attempts=3, delay=5, backoff=2)
    def post_text_only(self, message: str) -> bool:
        """
        Post text-only content to Facebook Page
        
        Args:
            message: Text content to post
            
        Returns:
            True if successful, False otherwise
        """
        url = f"{self.graph_api_url}/{self.page_id}/feed"
        
        data = {
            'access_token': self.page_access_token,
            'message': message
        }
        
        response = requests.post(url, data=data, timeout=30)
        response.raise_for_status()
        
        logger.info("Successfully posted text to Facebook")
        return True
    
    def post_tweet_to_facebook(self, tweet_data: Dict) -> bool:
        """
        Post a tweet's content to Facebook
        
        Args:
            tweet_data: Dictionary containing tweet information
            
        Returns:
            True if successful, False otherwise
        """
        message = tweet_data.get('text', '')
        media = tweet_data.get('media', [])
        
        # Filter only photo media
        photo_urls = [m['url'] for m in media if m.get('type') == 'photo']
        
        if not photo_urls:
            # Text-only post
            return self.post_text_only(message)
        elif len(photo_urls) == 1:
            # Single photo post
            return self.post_with_single_photo(message, photo_urls[0])
        else:
            # Multiple photos post
            return self.post_with_multiple_photos(message, photo_urls)
