/**
 * SocialSync API - Meta (Instagram/Facebook) Client
 * Meta Graph API integration for Instagram and Facebook
 */

import axios, { AxiosInstance } from 'axios';
import { BasePlatformClient, PlatformPostResponse, PlatformCommentResponse, PlatformAnalyticsResponse } from './base-platform.client';
import { Platform, SocialAccount } from '@socialsync/types';

/**
 * Meta API Client for Instagram and Facebook
 */
export class MetaClient extends BasePlatformClient {
  private apiClient: AxiosInstance;
  private baseUrl = 'https://graph.facebook.com/v18.0';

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
   * Post content to Instagram or Facebook
   */
  async postContent(content: string, mediaUrls?: string[]): Promise<PlatformPostResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      if (this.account.platform === Platform.INSTAGRAM) {
        return this.postToInstagram(content, mediaUrls);
      } else if (this.account.platform === Platform.FACEBOOK) {
        return this.postToFacebook(content, mediaUrls);
      } else {
        return {
          success: false,
          error: 'Unsupported platform for Meta client',
        };
      }
    } catch (error) {
      return this.handleApiError(error);
    }
  }

  /**
   * Post thread (not applicable to Instagram/Facebook)
   */
  async postThread(threadItems: string[]): Promise<PlatformPostResponse> {
    // Instagram and Facebook don't support threads like Twitter
    // We'll create a single post with combined content
    const combinedContent = threadItems.join('\n\n---\n\n');
    return this.postContent(combinedContent);
  }

  /**
   * Reply to a comment
   */
  async replyToComment(commentId: string, replyText: string): Promise<PlatformCommentResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      const payload = {
        message: replyText,
      };

      const response = await this.apiClient.post(`/${commentId}/comments`, payload);

      return {
        success: true,
        commentId: response.data.id,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to reply to comment',
      };
    }
  }

  /**
   * Get post analytics
   */
  async getPostAnalytics(postId: string): Promise<PlatformAnalyticsResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      const response = await this.apiClient.get(`/${postId}/insights`, {
        params: {
          metric: 'engagement,impressions,reach',
        },
      });

      const insights = response.data.data || [];

      const metrics = {
        likes: 0,
        comments: 0,
        shares: 0,
        impressions: 0,
        clicks: 0,
      };

      insights.forEach((insight: any) => {
        const value = insight.values[0]?.value || 0;
        switch (insight.name) {
          case 'engagement':
            metrics.likes = value; // Simplified
            break;
          case 'impressions':
            metrics.impressions = value;
            break;
        }
      });

      return {
        success: true,
        metrics,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch analytics',
      };
    }
  }

  /**
   * Refresh access token
   */
  async refreshAccessToken(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.baseUrl}/oauth/access_token`, {
        params: {
          grant_type: 'fb_exchange_token',
          client_id: process.env.META_APP_ID,
          client_secret: process.env.META_APP_SECRET,
          fb_exchange_token: this.account.accessToken,
        },
      });

      this.account.accessToken = response.data.access_token;
      this.account.tokenExpires = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000); // ~60 days

      this.apiClient.defaults.headers.Authorization = `Bearer ${this.account.accessToken}`;

      return true;
    } catch (error) {
      console.error('Failed to refresh Meta token:', error);
      return false;
    }
  }

  /**
   * Validate access token
   */
  async validateAccessToken(): Promise<boolean> {
    try {
      await this.apiClient.get('/me');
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

      if (this.account.platform === Platform.INSTAGRAM) {
        return this.getInstagramInsights();
      } else {
        return this.getFacebookInsights();
      }
    } catch (error) {
      return {
        followers: 0,
        engagement: 0,
        reach: 0,
      };
    }
  }

  /**
   * Post to Instagram
   */
  private async postToInstagram(content: string, mediaUrls?: string[]): Promise<PlatformPostResponse> {
    if (!mediaUrls || mediaUrls.length === 0) {
      return {
        success: false,
        error: 'Instagram posts require media',
      };
    }

    try {
      // Get Instagram business account ID
      const igAccountId = await this.getInstagramAccountId();

      // Create media container
      const containerResponse = await this.apiClient.post(`/${igAccountId}/media`, {
        image_url: mediaUrls[0],
        caption: content,
      });

      const containerId = containerResponse.data.id;

      // Publish media
      const publishResponse = await this.apiClient.post(`/${igAccountId}/media_publish`, {
        creation_id: containerId,
      });

      return {
        success: true,
        postId: publishResponse.data.id,
        postUrl: `https://www.instagram.com/p/${publishResponse.data.id}/`,
      };
    } catch (error) {
      return this.handleApiError(error);
    }
  }

  /**
   * Post to Facebook
   */
  private async postToFacebook(content: string, mediaUrls?: string[]): Promise<PlatformPostResponse> {
    try {
      const pageId = this.account.platformId; // Use stored page ID

      const payload: any = {
        message: content,
      };

      if (mediaUrls && mediaUrls.length > 0) {
        payload.url = mediaUrls[0];
      }

      const response = await this.apiClient.post(`/${pageId}/feed`, payload);

      return {
        success: true,
        postId: response.data.id,
        postUrl: `https://www.facebook.com/${response.data.id}`,
      };
    } catch (error) {
      return this.handleApiError(error);
    }
  }

  /**
   * Get Instagram account ID
   */
  private async getInstagramAccountId(): Promise<string> {
    const response = await this.apiClient.get('/me', {
      params: {
        fields: 'instagram_business_account',
      },
    });

    return response.data.instagram_business_account;
  }

  /**
   * Get Instagram insights
   */
  private async getInstagramInsights(): Promise<{
    followers: number;
    engagement: number;
    reach: number;
  }> {
    try {
      const igAccountId = await this.getInstagramAccountId();

      const response = await this.apiClient.get(`/${igAccountId}/insights`, {
        params: {
          metric: 'followers_count,impressions,engagement',
          period: 'day',
        },
      });

      const insights = response.data.data || [];

      return {
        followers: insights.find((i: any) => i.name === 'followers_count')?.values[0]?.value || 0,
        engagement: insights.find((i: any) => i.name === 'engagement')?.values[0]?.value || 0,
        reach: insights.find((i: any) => i.name === 'impressions')?.values[0]?.value || 0,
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
   * Get Facebook insights
   */
  private async getFacebookInsights(): Promise<{
    followers: number;
    engagement: number;
    reach: number;
  }> {
    try {
      const pageId = this.account.platformId;

      const response = await this.apiClient.get(`/${pageId}/insights`, {
        params: {
          metric: 'page_followers,page_post_engagements,page_impressions',
        },
      });

      const insights = response.data.data || [];

      return {
        followers: insights.find((i: any) => i.name === 'page_followers')?.values[0]?.value || 0,
        engagement: insights.find((i: any) => i.name === 'page_post_engagements')?.values[0]?.value || 0,
        reach: insights.find((i: any) => i.name === 'page_impressions')?.values[0]?.value || 0,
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
   * Handle Meta-specific errors
   */
  protected handleApiError(error: any): PlatformPostResponse {
    const baseError = super.handleApiError(error);

    // Meta-specific error handling
    if (error.response?.data?.error?.code === 4) {
      return {
        success: false,
        error: 'API rate limit exceeded',
        rateLimitReset: baseError.rateLimitReset,
      };
    }

    if (error.response?.data?.error?.code === 190) {
      return {
        success: false,
        error: 'Access token expired or invalid',
      };
    }

    return baseError;
  }
}

/**
 * Factory function to create Meta client
 */
export function createMetaClient(account: SocialAccount): MetaClient {
  return new MetaClient(account);
}
