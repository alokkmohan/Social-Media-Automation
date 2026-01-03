"""
Monitoring and Alerting System
Tracks automation health and sends alerts when issues are detected
"""

import logging
import smtplib
from dataclasses import dataclass
from datetime import datetime, timedelta
from email.mime.text import MIMEText
from typing import Dict, Optional

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class AutomationHealth:
    """Data class to store automation health metrics"""
    last_successful_post: datetime
    total_errors: int
    consecutive_failures: int
    total_posts: int
    start_time: datetime


class HealthMonitor:
    """Monitor automation health and send alerts"""
    
    def __init__(self, alert_email: Optional[str] = None, smtp_config: Optional[Dict] = None):
        """
        Initialize health monitor
        
        Args:
            alert_email: Email address to send alerts to
            smtp_config: SMTP server configuration dictionary
        """
        self.alert_email = alert_email
        self.smtp_config = smtp_config or {}
        self.health = AutomationHealth(
            last_successful_post=datetime.now(),
            total_errors=0,
            consecutive_failures=0,
            total_posts=0,
            start_time=datetime.now()
        )
        self.max_consecutive_failures = 5
        self.max_silence_hours = 24
        self.last_alert_time = None
        self.alert_cooldown_minutes = 30  # Don't spam alerts
        
        logger.info("Health monitor initialized")
        if alert_email:
            logger.info(f"Alerts will be sent to: {alert_email}")
    
    def record_success(self):
        """Record a successful post"""
        self.health.last_successful_post = datetime.now()
        self.health.consecutive_failures = 0
        self.health.total_posts += 1
        logger.debug("Success recorded")
    
    def record_failure(self):
        """Record a failed post and check if alert is needed"""
        self.health.total_errors += 1
        self.health.consecutive_failures += 1
        
        logger.warning(f"Failure recorded. Consecutive failures: {self.health.consecutive_failures}")
        
        # Alert on critical consecutive failures
        if self.health.consecutive_failures >= self.max_consecutive_failures:
            self._send_alert(
                subject="CRITICAL: Multiple Consecutive Failures",
                message=f"⚠️ CRITICAL ALERT\n\n"
                       f"The automation has failed {self.health.consecutive_failures} times in a row.\n\n"
                       f"Last successful post: {self.health.last_successful_post.strftime('%Y-%m-%d %H:%M:%S')}\n"
                       f"Total errors: {self.health.total_errors}\n\n"
                       f"Please check the logs and verify API credentials."
            )
    
    def check_health(self):
        """Check overall system health and send alerts if needed"""
        silence_duration = datetime.now() - self.health.last_successful_post
        
        # Alert if no successful posts for too long
        if silence_duration > timedelta(hours=self.max_silence_hours):
            hours_silent = silence_duration.total_seconds() / 3600
            self._send_alert(
                subject="WARNING: No Recent Successful Posts",
                message=f"⚠️ WARNING\n\n"
                       f"No successful posts in {hours_silent:.1f} hours.\n\n"
                       f"Last successful post: {self.health.last_successful_post.strftime('%Y-%m-%d %H:%M:%S')}\n"
                       f"Total errors: {self.health.total_errors}\n"
                       f"Consecutive failures: {self.health.consecutive_failures}\n\n"
                       f"Please check if the automation is running and API access is working."
            )
    
    def get_health_status(self) -> Dict:
        """
        Get current health status
        
        Returns:
            Dictionary with health metrics
        """
        runtime = datetime.now() - self.health.start_time
        silence_duration = datetime.now() - self.health.last_successful_post
        
        return {
            'status': self._determine_status(),
            'last_successful_post': self.health.last_successful_post,
            'hours_since_success': silence_duration.total_seconds() / 3600,
            'total_posts': self.health.total_posts,
            'total_errors': self.health.total_errors,
            'consecutive_failures': self.health.consecutive_failures,
            'success_rate': (self.health.total_posts / max(self.health.total_posts + self.health.total_errors, 1)) * 100,
            'runtime_hours': runtime.total_seconds() / 3600
        }
    
    def _determine_status(self) -> str:
        """Determine overall health status"""
        if self.health.consecutive_failures >= self.max_consecutive_failures:
            return "CRITICAL"
        
        silence_duration = datetime.now() - self.health.last_successful_post
        if silence_duration > timedelta(hours=self.max_silence_hours):
            return "WARNING"
        
        if self.health.consecutive_failures > 0:
            return "DEGRADED"
        
        return "HEALTHY"
    
    def _send_alert(self, subject: str, message: str):
        """
        Send email alert
        
        Args:
            subject: Email subject
            message: Email body
        """
        # Check cooldown to avoid alert spam
        if self.last_alert_time:
            time_since_last = datetime.now() - self.last_alert_time
            if time_since_last < timedelta(minutes=self.alert_cooldown_minutes):
                logger.info(f"Alert suppressed (cooldown active): {subject}")
                return
        
        if not self.alert_email:
            logger.warning(f"Alert (no email configured): {subject} - {message}")
            return
        
        if not self.smtp_config:
            logger.warning(f"Alert (no SMTP configured): {subject} - {message}")
            return
        
        try:
            msg = MIMEText(message)
            msg['Subject'] = f"[Twitter-FB Automation] {subject}"
            msg['From'] = self.smtp_config.get('from_email', 'automation@example.com')
            msg['To'] = self.alert_email
            
            with smtplib.SMTP(
                self.smtp_config.get('server', 'smtp.gmail.com'),
                self.smtp_config.get('port', 587)
            ) as server:
                server.starttls()
                server.login(
                    self.smtp_config.get('username'),
                    self.smtp_config.get('password')
                )
                server.send_message(msg)
            
            self.last_alert_time = datetime.now()
            logger.info(f"✓ Alert sent: {subject}")
            
        except Exception as e:
            logger.error(f"✗ Failed to send alert: {e}")
    
    def print_health_report(self):
        """Print a detailed health report"""
        status = self.get_health_status()
        
        status_symbol = {
            'HEALTHY': '✓',
            'DEGRADED': '⚠️',
            'WARNING': '⚠️',
            'CRITICAL': '✗'
        }
        
        logger.info("")
        logger.info("=" * 70)
        logger.info(f"HEALTH STATUS: {status_symbol.get(status['status'], '?')} {status['status']}")
        logger.info("=" * 70)
        logger.info(f"Last successful post: {status['last_successful_post'].strftime('%Y-%m-%d %H:%M:%S')}")
        logger.info(f"Hours since success: {status['hours_since_success']:.1f}")
        logger.info(f"Total posts: {status['total_posts']}")
        logger.info(f"Total errors: {status['total_errors']}")
        logger.info(f"Consecutive failures: {status['consecutive_failures']}")
        logger.info(f"Success rate: {status['success_rate']:.1f}%")
        logger.info(f"Runtime: {status['runtime_hours']:.1f} hours")
        logger.info("=" * 70)
