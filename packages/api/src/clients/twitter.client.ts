/**
 * SocialSync API - Twitter/X Client
 * Twitter API v2 integration for posting and engagement
 */

import axios, { AxiosInstance } from 'axios';
import { BasePlatformClient, PlatformPostResponse, PlatformCommentResponse, PlatformAnalyticsResponse } from './base-platform.client';
import { Platform, SocialAccount } from '@socialsync/types';

/**
 * Twitter API v2 Client
 */
export class TwitterClient extends BasePlatformClient {
  private apiClient: AxiosInstance;
  private baseUrl = 'https://api.twitter.com/2';

  constructor(account: SocialAccount) {
    super(account);
    this.apiClient = axios.create({
      baseURL: this.baseUrl,
      headers: {
        ...this.getAuthHeaders(),
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * Post content to Twitter
   */
  async postContent(content: string, mediaUrls?: string[]): Promise<PlatformPostResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      let finalContent = content;

      // Upload media if provided
      let mediaIds: string[] = [];
      if (mediaUrls && mediaUrls.length > 0) {
        mediaIds = await this.uploadMedia(mediaUrls);
      }

      // Create tweet payload
      const payload: any = {
        text: finalContent,
      };

      if (mediaIds.length > 0) {
        payload.media = {
          media_ids: mediaIds,
        };
      }

      const response = await this.apiClient.post('/tweets', payload);

      return {
        success: true,
        postId: response.data.data.id,
        postUrl: `https://twitter.com/i/status/${response.data.data.id}`,
      };
    } catch (error) {
      return this.handleApiError(error);
    }
  }

  /**
   * Post thread to Twitter
   */
  async postThread(threadItems: string[]): Promise<PlatformPostResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      if (threadItems.length === 0) {
        return {
          success: false,
          error: 'Thread items cannot be empty',
        };
      }

      // Post first tweet
      const firstTweet = await this.postContent(threadItems[0]);
      if (!firstTweet.success || !firstTweet.postId) {
        return firstTweet;
      }

      // Post remaining tweets as replies
      let previousTweetId = firstTweet.postId;

      for (let i = 1; i < threadItems.length; i++) {
        const replyPayload = {
          text: threadItems[i],
          reply: {
            in_reply_to_tweet_id: previousTweetId,
          },
        };

        const response = await this.apiClient.post('/tweets', replyPayload);

        if (!response.data.data.id) {
          return {
            success: false,
            error: `Failed to post tweet ${i + 1} of thread`,
          };
        }

        previousTweetId = response.data.data.id;

        // Add small delay between tweets to avoid rate limits
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      return {
        success: true,
        postId: firstTweet.postId,
        postUrl: firstTweet.postUrl,
      };
    } catch (error) {
      return this.handleApiError(error);
    }
  }

  /**
   * Reply to a comment (tweet)
   */
  async replyToComment(commentId: string, replyText: string): Promise<PlatformCommentResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      const payload = {
        text: replyText,
        reply: {
          in_reply_to_tweet_id: commentId,
        },
      };

      const response = await this.apiClient.post('/tweets', payload);

      return {
        success: true,
        commentId: response.data.data.id,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to reply to tweet',
      };
    }
  }

  /**
   * Get tweet analytics
   */
  async getPostAnalytics(tweetId: string): Promise<PlatformAnalyticsResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      const response = await this.apiClient.get(
        `/tweets/${tweetId}?tweet.fields=public_metrics,non_public_metrics`
      );

      const metrics = response.data.data?.public_metrics || {};

      return {
        success: true,
        metrics: {
          likes: metrics.like_count || 0,
          comments: metrics.reply_count || 0,
          shares: metrics.retweet_count + metrics.quote_count || 0,
          impressions: metrics.impression_count || 0,
          clicks: 0, // Not provided in public metrics
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch tweet analytics',
      };
    }
  }

  /**
   * Refresh access token
   */
  async refreshAccessToken(): Promise<boolean> {
    try {
      const response = await axios.post('https://api.twitter.com/2/oauth2/token', {
        grant_type: 'refresh_token',
        refresh_token: this.account.refreshToken,
        client_id: process.env.TWITTER_CLIENT_ID,
        client_secret: process.env.TWITTER_CLIENT_SECRET,
      }, {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      });

      this.account.accessToken = response.data.access_token;
      this.account.tokenExpires = new Date(Date.now() + response.data.expires_in * 1000);

      this.apiClient.defaults.headers.Authorization = `Bearer ${this.account.accessToken}`;

      return true;
    } catch (error) {
      console.error('Failed to refresh Twitter token:', error);
      return false;
    }
  }

  /**
   * Validate access token
   */
  async validateAccessToken(): Promise<boolean> {
    try {
      await this.apiClient.get('/users/me');
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Get account insights
   */
  async getAccountInsights(): Promise<{
    followers: number;
    engagement: number;
    reach: number;
  }> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      // Get user info
      const userResponse = await this.apiClient.get('/users/me?user.fields=public_metrics');

      const metrics = userResponse.data.data?.public_metrics || {};

      return {
        followers: metrics.followers_count || 0,
        engagement: 0, // Would require more complex calculation
        reach: metrics.followers_count || 0,
      };
    } catch (error) {
      return {
        followers: 0,
        engagement: 0,
        reach: 0,
      };
    }
  }

  /**
   * Upload media to Twitter
   */
  private async uploadMedia(mediaUrls: string[]): Promise<string[]> {
    const mediaIds: string[] = [];

    for (const url of mediaUrls) {
      try {
        // Twitter uses a separate media upload endpoint
        const mediaResponse = await axios.post(
          'https://upload.twitter.com/1.1/media/upload.json',
          {
            media_data: url, // In production, you'd upload actual binary data
          },
          {
            headers: {
              Authorization: `Bearer ${this.account.accessToken}`,
            },
          }
        );

        if (mediaResponse.data.media_id_string) {
          mediaIds.push(mediaResponse.data.media_id_string);
        }
      } catch (error) {
        console.error('Failed to upload media to Twitter:', error);
      }
    }

    return mediaIds;
  }

  /**
   * Handle Twitter-specific errors
   */
  protected handleApiError(error: any): PlatformPostResponse {
    const baseError = super.handleApiError(error);

    // Twitter-specific error handling
    if (error.response?.data?.title === 'TooManyRequests') {
      return {
        success: false,
        error: 'Twitter rate limit exceeded',
        rateLimitReset: baseError.rateLimitReset,
      };
    }

    if (error.response?.status === 403) {
      return {
        success: false,
        error: 'Tweet violates Twitter rules or is duplicate content',
      };
    }

    return baseError;
  }
}

/**
 * Factory function to create Twitter client
 */
export function createTwitterClient(account: SocialAccount): TwitterClient {
  return new TwitterClient(account);
}
