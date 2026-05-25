/**
 * SocialSync Queue - Job Queue Service
 * Main service for managing social media posting jobs with BullMQ
 */

import { Queue, Worker, QueueEvents, JobsOptions, Job } from 'bullmq';
import { Redis } from 'ioredis';
import {
  JobType,
  JobPriority,
  JobStatus,
  Platform,
  ScheduledJob,
  Post,
} from '@socialsync/types';
import { PlatformRateLimiter, RateLimitConfig } from '../rate-limiters/platform-rate-limiter';

export interface QueueConfig {
  redis: Redis;
  concurrency?: number;
  maxRetries?: number;
  retryBackoff?: boolean;
}

export interface JobData {
  userId: string;
  postId?: string;
  accountId: string;
  platform: Platform;
  type: JobType;
  payload: any;
  scheduledFor?: Date;
  priority?: JobPriority;
  maxAttempts?: number;
}

export interface JobResult {
  success: boolean;
  jobId?: string;
  scheduledFor?: Date;
  error?: string;
}

/**
 * Main Queue Service for Social Media Posting
 */
export class SocialQueueService {
  private queue: Queue;
  private worker: Worker;
  private queueEvents: QueueEvents;
  private rateLimiter: PlatformRateLimiter;
  private redis: Redis;
  private processors: Map<JobType, (job: Job) => Promise<any>>;

  constructor(config: QueueConfig) {
    this.redis = config.redis;

    // Initialize main queue
    this.queue = new Queue('social-posts', {
      connection: config.redis,
      defaultJobOptions: {
        attempts: config.maxRetries || 3,
        backoff: {
          type: config.retryBackoff ? 'exponential' : 'fixed',
          delay: 5000,
        },
        removeOnComplete: {
          age: 24 * 3600, // Keep completed jobs for 24 hours
          count: 1000,
        },
        removeOnFail: {
          age: 7 * 24 * 3600, // Keep failed jobs for 7 days
          count: 500,
        },
      },
    });

    // Initialize rate limiter
    this.rateLimiter = new PlatformRateLimiter(config.redis, this.queue);

    // Initialize queue events for monitoring
    this.queueEvents = new QueueEvents('social-posts', {
      connection: config.redis,
    });

    // Register processors
    this.processors = new Map();
    this.registerDefaultProcessors();

    // Initialize worker (but don't start it yet)
    this.worker = new Worker(
      'social-posts',
      this.processJob.bind(this),
      {
        connection: config.redis,
        concurrency: config.concurrency || 5,
      }
    );

    this.setupErrorHandlers();
  }

  /**
   * Schedule a social media post
   */
  async schedulePost(data: JobData): Promise<JobResult> {
    try {
      const jobOptions: JobsOptions = {
        priority: this.mapPriority(data.priority || JobPriority.NORMAL),
        attempts: data.maxAttempts || 3,
        delay: data.scheduledFor
          ? Math.max(0, data.scheduledFor.getTime() - Date.now())
          : 0,
      };

      const rateLimitConfig: RateLimitConfig = {
        platform: data.platform,
        accountId: data.accountId,
        window: '1hour', // Use 1-hour window for posting
      };

      // Schedule with rate limiting
      await this.rateLimiter.scheduleWithRateLimit(data, rateLimitConfig, jobOptions);

      return {
        success: true,
        scheduledFor: data.scheduledFor || new Date(),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Schedule multiple posts (batch operation)
   */
  async scheduleBatch(jobsData: JobData[]): Promise<JobResult[]> {
    const results: JobResult[] = [];

    // Group by platform for efficient rate limiting
    const groupedJobs = new Map<Platform, JobData[]>();

    for (const jobData of jobsData) {
      if (!groupedJobs.has(jobData.platform)) {
        groupedJobs.set(jobData.platform, []);
      }
      groupedJobs.get(jobData.platform)!.push(jobData);
    }

    // Schedule each platform's jobs with appropriate rate limiting
    for (const [platform, platformJobs] of groupedJobs.entries()) {
      const rateLimitConfig: RateLimitConfig = {
        platform,
        accountId: platformJobs[0].accountId, // Assume same account per platform
        window: '1hour',
      };

      try {
        await this.rateLimiter.scheduleBatchWithRateLimit(platformJobs, rateLimitConfig);

        for (const job of platformJobs) {
          results.push({
            success: true,
            scheduledFor: job.scheduledFor || new Date(),
          });
        }
      } catch (error) {
        // Mark all jobs in this group as failed
        for (const job of platformJobs) {
          results.push({
            success: false,
            error: error instanceof Error ? error.message : 'Batch scheduling failed',
          });
        }
      }
    }

    return results;
  }

  /**
   * Schedule a post for a specific time with intelligent retry
   */
  async schedulePostWithRetry(
    data: JobData,
    preferredTime: Date,
    timeWindow: { start: Date; end: Date }
  ): Promise<JobResult> {
    try {
      // Check if preferred time falls within rate limits
      const rateLimitConfig: RateLimitConfig = {
        platform: data.platform,
        accountId: data.accountId,
        window: '1hour',
      };

      const state = await this.rateLimiter.getRateLimitState(rateLimitConfig);

      let scheduledTime = preferredTime;

      // If rate limited at preferred time, find alternative within window
      if (state.isLimited && state.waitTime) {
        const alternativeTime = new Date(preferredTime.getTime() + state.waitTime * 1000);

        if (alternativeTime <= timeWindow.end) {
          scheduledTime = alternativeTime;
        } else {
          // Try to find earliest slot within window
          const earliestSlot = new Date(Math.max(Date.now(), timeWindow.start));
          scheduledTime = earliestSlot;
        }
      }

      return this.schedulePost({
        ...data,
        scheduledFor: scheduledTime,
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Scheduling failed',
      };
    }
  }

  /**
   * Cancel a scheduled job
   */
  async cancelJob(jobId: string): Promise<boolean> {
    try {
      const job = await this.queue.getJob(jobId);
      if (job) {
        await job.remove();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Failed to cancel job:', error);
      return false;
    }
  }

  /**
   * Get job status
   */
  async getJobStatus(jobId: string): Promise<{
    id: string;
    status: JobStatus;
    data?: any;
    result?: any;
    error?: string;
  } | null> {
    try {
      const job = await this.queue.getJob(jobId);
      if (!job) return null;

      const state = await job.getState();

      return {
        id: job.id!,
        status: this.mapBullMQStateToJobStatus(state),
        data: job.data,
        result: job.returnvalue,
        error: job.failedReason,
      };
    } catch (error) {
      console.error('Failed to get job status:', error);
      return null;
    }
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
  }> {
    const counts = await this.queue.getJobCounts();

    return {
      waiting: counts.waiting || 0,
      active: counts.active || 0,
      completed: counts.completed || 0,
      failed: counts.failed || 0,
      delayed: counts.delayed || 0,
    };
  }

  /**
   * Pause job processing
   */
  async pause(): Promise<void> {
    await this.queue.pause();
    await this.worker.pause();
  }

  /**
   * Resume job processing
   */
  async resume(): Promise<void> {
    await this.queue.resume();
    await this.worker.resume();
  }

  /**
   * Graceful shutdown
   */
  async close(): Promise<void> {
    await this.worker.close();
    await this.queueEvents.close();
    await this.queue.close();
  }

  /**
   * Register a custom job processor
   */
  registerProcessor(type: JobType, processor: (job: Job) => Promise<any>): void {
    this.processors.set(type, processor);
  }

  /**
   * Process individual jobs
   */
  private async processJob(job: Job): Promise<any> {
    const jobData = job.data as JobData;
    const processor = this.processors.get(jobData.type);

    if (!processor) {
      throw new Error(`No processor registered for job type: ${jobData.type}`);
    }

    return processor(job);
  }

  /**
   * Register default processors
   */
  private registerDefaultProcessors(): void {
    // POST processor - should be overridden with actual API calls
    this.processors.set(JobType.POST, async (job: Job) => {
      const { platform, payload } = job.data;
      // This would call the actual platform API
      console.log(`Posting to ${platform}:`, payload);
      return { success: true, postId: 'mock-post-id' };
    });

    // RETRY processor
    this.processors.set(JobType.RETRY, async (job: Job) => {
      const { payload } = job.data;
      // Retry logic
      console.log('Retrying job:', payload);
      return { success: true };
    });

    // ENGAGEMENT processor
    this.processors.set(JobType.ENGAGEMENT, async (job: Job) => {
      const { payload } = job.data;
      // Engagement processing
      console.log('Processing engagement:', payload);
      return { success: true, repliesGenerated: 3 };
    });

    // ANALYTICS_SYNC processor
    this.processors.set(JobType.ANALYTICS_SYNC, async (job: Job) => {
      const { payload } = job.data;
      // Analytics sync logic
      console.log('Syncing analytics:', payload);
      return { success: true, metricsSynced: 10 };
    });

    // TOKEN_REFRESH processor
    this.processors.set(JobType.TOKEN_REFRESH, async (job: Job) => {
      const { payload } = job.data;
      // Token refresh logic
      console.log('Refreshing tokens:', payload);
      return { success: true, newTokenExpiry: Date.now() + 3600000 };
    });
  }

  /**
   * Setup error handlers for worker
   */
  private setupErrorHandlers(): void {
    this.worker.on('completed', (job) => {
      console.log(`Job ${job.id} completed successfully`);
    });

    this.worker.on('failed', (job, err) => {
      console.error(`Job ${job?.id} failed:`, err);
    });

    this.worker.on('error', (err) => {
      console.error('Worker error:', err);
    });

    this.queueEvents.on('waiting', (jobId) => {
      console.log(`Job ${jobId} is waiting`);
    });

    this.queueEvents.on('active', (jobId) => {
      console.log(`Job ${jobId} is now active`);
    });

    this.queueEvents.on('completed', (jobId) => {
      console.log(`Job ${jobId} completed`);
    });

    this.queueEvents.on('failed', (jobId, err) => {
      console.error(`Job ${jobId} failed:`, err);
    });
  }

  /**
   * Map BullMQ state to JobStatus
   */
  private mapBullMQStateToJobStatus(state: string): JobStatus {
    const stateMap: Record<string, JobStatus> = {
      waiting: JobStatus.PENDING,
      delayed: JobStatus.PENDING,
      active: JobStatus.PROCESSING,
      completed: JobStatus.COMPLETED,
      failed: JobStatus.FAILED,
    };
    return stateMap[state] || JobStatus.PENDING;
  }

  /**
   * Map JobPriority to BullMQ priority number
   */
  private mapPriority(priority: JobPriority): number {
    const priorityMap: Record<JobPriority, number> = {
      [JobPriority.URGENT]: 1,
      [JobPriority.HIGH]: 3,
      [JobPriority.NORMAL]: 5,
      [JobPriority.LOW]: 7,
    };
    return priorityMap[priority];
  }

  /**
   * Get rate limiter instance
   */
  getRateLimiter(): PlatformRateLimiter {
    return this.rateLimiter;
  }
}

/**
 * Factory function to create queue service
 */
export function createSocialQueue(config: QueueConfig): SocialQueueService {
  return new SocialQueueService(config);
}
