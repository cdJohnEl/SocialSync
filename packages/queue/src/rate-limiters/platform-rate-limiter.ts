/**
 * SocialSync Queue - Platform Rate Limiter
 * Intelligent rate limiting for social media platforms using Redis + BullMQ
 */

import { Queue, Worker, JobsOptions } from 'bullmq';
import { Redis } from 'ioredis';
import { Platform, RateLimitWindow, SocialAccount } from '@socialsync/types';

/**
 * Platform-specific rate limit configurations
 * Based on real API limits as of 2024
 */
export const PLATFORM_RATE_LIMITS: Record<Platform, Record<RateLimitWindow, number>> = {
  [Platform.LINKEDIN]: {
    '15min': 100,   // 100 requests per 15 minutes
    '1hour': 400,   // 400 requests per hour
    '1day': 9600,   // ~9,600 requests per day
  },
  [Platform.TWITTER]: {
    '15min': 300,   // 300 posts per 15 minutes (Free tier)
    '1hour': 1200,  // 1,200 posts per hour
    '1day': 2400,   // 2,400 posts per day
  },
  [Platform.INSTAGRAM]: {
    '15min': 60,    // 60 actions per 15 minutes
    '1hour': 240,   // 240 actions per hour
    '1day': 5760,   // ~5,760 actions per day
  },
  [Platform.TIKTOK]: {
    '15min': 50,    // 50 uploads per 15 minutes
    '1hour': 200,   // 200 uploads per hour
    '1day': 4800,   // 4,800 uploads per day
  },
  [Platform.FACEBOOK]: {
    '15min': 200,   // 200 posts per 15 minutes
    '1hour': 800,   // 800 posts per hour
    '1day': 19200,  // 19,200 posts per day
  },
};

export interface RateLimitConfig {
  platform: Platform;
  accountId: string;
  window: RateLimitWindow;
  maxRequests: number;
  retryAfter?: number; // seconds
}

export interface RateLimitState {
  remaining: number;
  resetAt: Date;
  isLimited: boolean;
  waitTime?: number; // seconds until limit resets
}

/**
 * Redis-based Rate Limiter for Platform APIs
 */
export class PlatformRateLimiter {
  private redis: Redis;
  private queue: Queue;
  private windowMs: Record<RateLimitWindow, number>;

  constructor(redis: Redis, queue: Queue) {
    this.redis = redis;
    this.queue = queue;
    this.windowMs = {
      '15min': 15 * 60 * 1000,
      '1hour': 60 * 60 * 1000,
      '1day': 24 * 60 * 60 * 1000,
    };
  }

  /**
   * Check if request is allowed and update counter
   */
  async checkRateLimit(config: RateLimitConfig): Promise<RateLimitState> {
    const key = this.getRateLimitKey(config);
    const maxRequests = config.maxRequests || PLATFORM_RATE_LIMITS[config.platform][config.window];
    const windowDuration = this.windowMs[config.window];

    const now = Date.now();
    const windowStart = now - windowDuration;

    // Use Redis sorted set for time-windowed rate limiting
    const pipeline = this.redis.pipeline();

    // Remove old entries outside the window
    pipeline.zremrangebyscore(key, 0, windowStart);

    // Count current requests
    pipeline.zcard(key);

    // Add current request
    pipeline.zadd(key, now, `${now}-${Math.random()}`);

    // Set expiry
    pipeline.pexpire(key, windowDuration);

    const results = await pipeline.exec();

    if (!results || results.length < 4) {
      throw new Error('Failed to check rate limit');
    }

    const currentCount = (results[1][1] as number) + 1; // +1 for current request
    const remaining = Math.max(0, maxRequests - currentCount);
    const isLimited = currentCount > maxRequests;

    let waitTime: number | undefined;
    let resetAt: Date;

    if (isLimited) {
      // Get the oldest timestamp in the window
      const oldest = await this.redis.zrange(key, 0, 0, 'WITHSCORES');
      if (oldest.length > 1) {
        const oldestTimestamp = parseInt(oldest[1] as string);
        waitTime = Math.ceil((oldestTimestamp + windowDuration - now) / 1000);
        resetAt = new Date(oldestTimestamp + windowDuration);
      } else {
        waitTime = Math.ceil(windowDuration / 1000);
        resetAt = new Date(now + windowDuration);
      }
    } else {
      resetAt = new Date(now + windowDuration);
    }

    return {
      remaining,
      resetAt,
      isLimited,
      waitTime,
    };
  }

  /**
   * Get current rate limit state without consuming a request
   */
  async getRateLimitState(config: RateLimitConfig): Promise<RateLimitState> {
    const key = this.getRateLimitKey(config);
    const maxRequests = config.maxRequests || PLATFORM_RATE_LIMITS[config.platform][config.window];
    const windowDuration = this.windowMs[config.window];

    const now = Date.now();
    const windowStart = now - windowDuration;

    // Clean old entries
    await this.redis.zremrangebyscore(key, 0, windowStart);

    // Count current requests
    const currentCount = await this.redis.zcard(key);

    const remaining = Math.max(0, maxRequests - currentCount);
    const isLimited = currentCount >= maxRequests;

    let waitTime: number | undefined;
    let resetAt = new Date(now + windowDuration);

    if (isLimited) {
      const oldest = await this.redis.zrange(key, 0, 0, 'WITHSCORES');
      if (oldest.length > 1) {
        const oldestTimestamp = parseInt(oldest[1] as string);
        waitTime = Math.ceil((oldestTimestamp + windowDuration - now) / 1000);
        resetAt = new Date(oldestTimestamp + windowDuration);
      }
    }

    return {
      remaining,
      resetAt,
      isLimited,
      waitTime,
    };
  }

  /**
   * Reset rate limit counter for an account
   */
  async resetRateLimit(config: RateLimitConfig): Promise<void> {
    const key = this.getRateLimitKey(config);
    await this.redis.del(key);
  }

  /**
   * Add delay to job based on rate limits
   */
  async scheduleWithRateLimit(
    jobData: any,
    config: RateLimitConfig,
    options?: JobsOptions
  ): Promise<void> {
    const state = await this.checkRateLimit(config);

    if (state.isLimited && state.waitTime) {
      // Schedule job to run after rate limit resets
      const delayMs = state.waitTime * 1000 + 1000; // Add 1 second buffer
      await this.queue.add(
        `${config.platform}-post`,
        jobData,
        {
          ...options,
          delay: delayMs,
          priority: this.getPriorityFromPlatform(config.platform),
        }
      );
    } else {
      // Add job immediately or with minimal delay
      await this.queue.add(
        `${config.platform}-post`,
        jobData,
        {
          ...options,
          delay: options?.delay || this.getMinDelay(config),
          priority: this.getPriorityFromPlatform(config.platform),
        }
      );
    }
  }

  /**
   * Batch schedule with staggered delays to avoid bursts
   */
  async scheduleBatchWithRateLimit(
    jobsData: any[],
    config: RateLimitConfig,
    options?: JobsOptions
  ): Promise<void> {
    const state = await this.getRateLimitState(config);
    const maxRequests = config.maxRequests || PLATFORM_RATE_LIMITS[config.platform][config.window];
    const windowDuration = this.windowMs[config.window];

    // Calculate stagger delay based on remaining capacity
    const availableSlots = Math.max(0, maxRequests - state.remaining);
    const staggerDelay = availableSlots > 0
      ? Math.ceil(windowDuration / availableSlots)
      : 1000; // Default 1 second stagger

    for (let i = 0; i < jobsData.length; i++) {
      await this.queue.add(
        `${config.platform}-post`,
        jobsData[i],
        {
          ...options,
          delay: (options?.delay || 0) + (i * staggerDelay),
          priority: this.getPriorityFromPlatform(config.platform),
        }
      );
    }
  }

  /**
   * Get minimum safe delay between requests for platform
   */
  private getMinDelay(config: RateLimitConfig): number {
    const platform = config.platform;
    const window = config.window;
    const maxRequests = PLATFORM_RATE_LIMITS[platform][window];
    const windowMs = this.windowMs[window];

    // Add 10% buffer for safety
    return Math.ceil((windowMs / maxRequests) * 1.1);
  }

  /**
   * Get BullMQ priority based on platform
   */
  private getPriorityFromPlatform(platform: Platform): number {
    const priorities: Record<Platform, number> = {
      [Platform.TWITTER]: 1,      // Highest priority (real-time nature)
      [Platform.LINKEDIN]: 2,     // High priority (business hours)
      [Platform.FACEBOOK]: 3,     // Medium priority
      [Platform.INSTAGRAM]: 4,    // Lower priority (visual content)
      [Platform.TIKTOK]: 5,       // Lowest priority (younger demographic)
    };
    return priorities[platform];
  }

  /**
   * Generate Redis key for rate limiting
   */
  private getRateLimitKey(config: RateLimitConfig): string {
    return `ratelimit:${config.platform}:${config.accountId}:${config.window}`;
  }

  /**
   * Get rate limit statistics for monitoring
   */
  async getStats(config: RateLimitConfig): Promise<{
    currentUsage: number;
    maxRequests: number;
    utilizationPercent: number;
    resetAt: Date;
  }> {
    const state = await this.getRateLimitState(config);
    const maxRequests = config.maxRequests || PLATFORM_RATE_LIMITS[config.platform][config.window];

    return {
      currentUsage: maxRequests - state.remaining,
      maxRequests,
      utilizationPercent: ((maxRequests - state.remaining) / maxRequests) * 100,
      resetAt: state.resetAt,
    };
  }

  /**
   * Cleanup old rate limit data
   */
  async cleanup(accountId: string): Promise<void> {
    const keys = await this.redis.keys(`ratelimit:*:${accountId}:*`);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }
}

/**
 * Factory function to create rate limiter
 */
export function createRateLimiter(redis: Redis, queue: Queue): PlatformRateLimiter {
  return new PlatformRateLimiter(redis, queue);
}
