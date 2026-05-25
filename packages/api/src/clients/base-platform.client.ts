/**
 * SocialSync API - Base Platform Client
 * Abstract base class for all platform API clients
 */

import { Platform, Post, SocialAccount } from '@socialsync/types';

export interface PlatformPostResponse {
  success: boolean;
  postId?: string;
  postUrl?: string;
  error?: string;
  rateLimitReset?: Date;
}

export interface PlatformCommentResponse {
  success: boolean;
  commentId?: string;
  error?: string;
}

export interface PlatformAnalyticsResponse {
  success: boolean;
  metrics?: {
    likes: number;
    comments: number;
    shares: number;
    impressions: number;
    clicks: number;
  };
  error?: string;
}

/**
 * Abstract base class for platform API clients
 */
export abstract class BasePlatformClient {
  protected account: SocialAccount;

  constructor(account: SocialAccount) {
    this.account = account;
  }

  /**
   * Post content to the platform
   */
  abstract postContent(content: string, mediaUrls?: string[]): Promise<PlatformPostResponse>;

  /**
   * Post a thread (Twitter-specific, but defined for consistency)
   */
  abstract postThread(threadItems: string[]): Promise<PlatformPostResponse>;

  /**
   * Reply to a comment
   */
  abstract replyToComment(
    commentId: string,
    replyText: string
  ): Promise<PlatformCommentResponse>;

  /**
   * Get post analytics
   */
  abstract getPostAnalytics(postId: string): Promise<PlatformAnalyticsResponse>;

  /**
   * Refresh access token if expired
   */
  abstract refreshAccessToken(): Promise<boolean>;

  /**
   * Validate current access token
   */
  abstract validateAccessToken(): Promise<boolean>;

  /**
   * Get account insights/engagement data
   */
  abstract getAccountInsights(): Promise<{
    followers: number;
    engagement: number;
    reach: number;
  }>;

  /**
   * Check if access token is expired
   */
  protected isTokenExpired(): boolean {
    if (!this.account.tokenExpires) return false;
    return new Date() > this.account.tokenExpires;
  }

  /**
   * Get platform-specific headers for API requests
   */
  protected getAuthHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.account.accessToken}`,
    };
  }

  /**
   * Handle API errors and extract rate limit info
   */
  protected handleApiError(error: any): PlatformPostResponse {
    // Rate limit error
    if (error.response?.status === 429) {
      const resetAt = this.extractRateLimitReset(error);
      return {
        success: false,
        error: 'Rate limit exceeded',
        rateLimitReset: resetAt,
      };
    }

    // Auth error
    if (error.response?.status === 401) {
      return {
        success: false,
        error: 'Authentication failed - token may be expired',
      };
    }

    // Other API errors
    return {
      success: false,
      error: error.message || 'Unknown API error',
    };
  }

  /**
   * Extract rate limit reset time from error response
   */
  protected extractRateLimitReset(error: any): Date | undefined {
    const resetTime = error.response?.headers?.['x-rate-limit-reset'];
    if (resetTime) {
      return new Date(parseInt(resetTime) * 1000);
    }
    return undefined;
  }

  /**
   * Get the platform for this client
   */
  getPlatform(): Platform {
    return this.account.platform;
  }

  /**
   * Get account ID
   */
  getAccountId(): string {
    return this.account.id;
  }
}
