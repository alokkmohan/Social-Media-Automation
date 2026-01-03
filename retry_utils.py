"""
Enhanced Error Recovery & Retry Logic
Provides decorators and utilities for robust API call retry mechanisms
"""

import time
import logging
from functools import wraps
from typing import Callable, Type, Tuple

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def retry_on_failure(
    max_attempts: int = 3,
    delay: int = 5,
    backoff: float = 2.0,
    exceptions: Tuple[Type[Exception], ...] = (Exception,)
):
    """
    Decorator to retry failed function calls with exponential backoff
    
    Args:
        max_attempts: Maximum number of retry attempts
        delay: Initial delay between retries in seconds
        backoff: Multiplier for exponential backoff
        exceptions: Tuple of exception types to catch and retry
    
    Returns:
        Decorated function with retry logic
    
    Example:
        @retry_on_failure(max_attempts=3, delay=5, backoff=2)
        def api_call():
            # Your API call here
            pass
    """
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        def wrapper(*args, **kwargs):
            attempt = 0
            current_delay = delay
            last_exception = None
            
            while attempt < max_attempts:
                try:
                    result = func(*args, **kwargs)
                    
                    # Log success after previous failures
                    if attempt > 0:
                        logger.info(f"✓ {func.__name__} succeeded on attempt {attempt + 1}")
                    
                    return result
                    
                except exceptions as e:
                    attempt += 1
                    last_exception = e
                    
                    if attempt >= max_attempts:
                        logger.error(
                            f"✗ {func.__name__} failed after {max_attempts} attempts. "
                            f"Final error: {type(e).__name__}: {e}"
                        )
                        raise
                    
                    logger.warning(
                        f"⚠ {func.__name__} failed (attempt {attempt}/{max_attempts}). "
                        f"Retrying in {current_delay}s... "
                        f"Error: {type(e).__name__}: {str(e)[:100]}"
                    )
                    
                    time.sleep(current_delay)
                    current_delay *= backoff
            
            # Should not reach here, but just in case
            if last_exception:
                raise last_exception
                
        return wrapper
    return decorator


def retry_with_circuit_breaker(
    max_attempts: int = 3,
    delay: int = 5,
    backoff: float = 2.0,
    circuit_breaker_threshold: int = 5,
    circuit_breaker_timeout: int = 60
):
    """
    Advanced retry decorator with circuit breaker pattern
    
    Stops retrying if too many failures occur in succession,
    then "opens the circuit" for a timeout period.
    
    Args:
        max_attempts: Maximum retry attempts per call
        delay: Initial delay between retries
        backoff: Exponential backoff multiplier
        circuit_breaker_threshold: Failures before circuit opens
        circuit_breaker_timeout: Seconds to wait before trying again
    """
    # Circuit breaker state (shared across calls)
    state = {
        'failures': 0,
        'circuit_open': False,
        'last_failure_time': 0
    }
    
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        def wrapper(*args, **kwargs):
            # Check if circuit is open
            if state['circuit_open']:
                time_since_failure = time.time() - state['last_failure_time']
                
                if time_since_failure < circuit_breaker_timeout:
                    raise Exception(
                        f"Circuit breaker is OPEN for {func.__name__}. "
                        f"Retry in {circuit_breaker_timeout - time_since_failure:.0f}s"
                    )
                else:
                    # Try to close circuit (half-open state)
                    logger.info(f"Circuit breaker trying to close for {func.__name__}")
                    state['circuit_open'] = False
            
            # Try the function with retries
            attempt = 0
            current_delay = delay
            
            while attempt < max_attempts:
                try:
                    result = func(*args, **kwargs)
                    
                    # Success - reset circuit breaker
                    if state['failures'] > 0:
                        logger.info(f"✓ Circuit breaker reset for {func.__name__}")
                    state['failures'] = 0
                    state['circuit_open'] = False
                    
                    return result
                    
                except Exception as e:
                    attempt += 1
                    state['failures'] += 1
                    state['last_failure_time'] = time.time()
                    
                    # Check if we should open the circuit
                    if state['failures'] >= circuit_breaker_threshold:
                        state['circuit_open'] = True
                        logger.error(
                            f"⚠ Circuit breaker OPENED for {func.__name__} "
                            f"after {state['failures']} failures"
                        )
                    
                    if attempt >= max_attempts:
                        logger.error(
                            f"✗ {func.__name__} failed after {max_attempts} attempts"
                        )
                        raise
                    
                    logger.warning(
                        f"Attempt {attempt}/{max_attempts} failed. "
                        f"Retrying in {current_delay}s..."
                    )
                    
                    time.sleep(current_delay)
                    current_delay *= backoff
                    
        return wrapper
    return decorator


class RetryConfig:
    """Configuration for retry behavior"""
    
    def __init__(
        self,
        max_attempts: int = 3,
        initial_delay: int = 5,
        backoff_multiplier: float = 2.0,
        max_delay: int = 60
    ):
        self.max_attempts = max_attempts
        self.initial_delay = initial_delay
        self.backoff_multiplier = backoff_multiplier
        self.max_delay = max_delay
    
    def get_delay(self, attempt: int) -> int:
        """Calculate delay for given attempt with exponential backoff"""
        delay = self.initial_delay * (self.backoff_multiplier ** attempt)
        return min(delay, self.max_delay)


def safe_api_call(func: Callable, *args, **kwargs):
    """
    Safely execute an API call with basic error handling
    
    Args:
        func: Function to call
        *args: Positional arguments
        **kwargs: Keyword arguments
    
    Returns:
        Tuple of (success: bool, result or error)
    """
    try:
        result = func(*args, **kwargs)
        return True, result
    except Exception as e:
        logger.error(f"API call failed: {func.__name__} - {e}")
        return False, e
