/**
 * SocialSync Queue - Main Export
 * Exports all queue services and utilities
 */

export {
  SocialQueueService,
  createSocialQueue,
  type QueueConfig,
  type JobData,
  type JobResult,
} from './lib/social-queue.service';

export {
  PlatformRateLimiter,
  createRateLimiter,
  type RateLimitConfig,
  type RateLimitState,
  PLATFORM_RATE_LIMITS,
} from './rate-limiters/platform-rate-limiter';
