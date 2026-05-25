/**
 * SocialSync API - TikTok Client
 * TikTok API integration for posting and engagement
 */

import axios, { AxiosInstance } from 'axios';
import { BasePlatformClient, PlatformPostResponse, PlatformCommentResponse, PlatformAnalyticsResponse } from './base-platform.client';
import { Platform, SocialAccount } from '@socialsync/types';

/**
 * TikTok API Client
 */
export class TikTokClient extends BasePlatformClient {
  private apiClient: AxiosInstance;
  private baseUrl = 'https://open.tiktokapis.com/v2';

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
   * Post content to TikTok
   */
  async postContent(content: string, mediaUrls?: string[]): Promise<PlatformPostResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      // TikTok requires video upload via POST
      if (!mediaUrls || mediaUrls.length === 0) {
        return {
          success: false,
          error: 'TikTok posts require video media',
        };
      }

      // Initialize video upload
      const uploadUrl = await this.getVideoUploadUrl();

      // Upload video (simplified - in production, you'd stream the actual video file)
      await this.uploadVideo(uploadUrl, mediaUrls[0]);

      // Publish video with caption
      const publishResponse = await this.publishVideo(content, uploadUrl);

      return {
        success: true,
        postId: publishResponse.data.video_id,
        postUrl: `https://www.tiktok.com/@${this.account.username}/video/${publishResponse.data.video_id}`,
      };
    } catch (error) {
      return this.handleApiError(error);
    }
  }

  /**
   * Post thread (not applicable to TikTok)
   */
  async postThread(threadItems: string[]): Promise<PlatformPostResponse> {
    // TikTok doesn't support threads - we'll create a series of posts
    const firstPost = await this.postContent(threadItems[0]);
    return firstPost;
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
        comment_id: commentId,
        text: replyText,
      };

      const response = await this.apiClient.post('/video/comment/reply/', payload);

      return {
        success: true,
        commentId: response.data.comment_id,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to reply to comment',
      };
    }
  }

  /**
   * Get video analytics
   */
  async getPostAnalytics(videoId: string): Promise<PlatformAnalyticsResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      const response = await this.apiClient.get('/video/query/', {
        params: {
          video_ids: [videoId],
          fields: 'like_count,comment_count,share_count,view_count',
        },
      });

      const videoData = response.data.data?.videos?.[0] || {};

      return {
        success: true,
        metrics: {
          likes: videoData.like_count || 0,
          comments: videoData.comment_count || 0,
          shares: videoData.share_count || 0,
          impressions: videoData.view_count || 0,
          clicks: 0,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch video analytics',
      };
    }
  }

  /**
   * Refresh access token
   */
  async refreshAccessToken(): Promise<boolean> {
    try {
      const response = await axios.post('https://open.tiktokapis.com/v2/oauth/token/', {
        grant_type: 'refresh_token',
        refresh_token: this.account.refreshToken,
        client_key: process.env.TIKTOK_CLIENT_KEY,
        client_secret: process.env.TIKTOK_CLIENT_SECRET,
      });

      this.account.accessToken = response.data.access_token;
      this.account.tokenExpires = new Date(Date.now() + response.data.expires_in * 1000);

      this.apiClient.defaults.headers.Authorization = `Bearer ${this.account.accessToken}`;

      return true;
    } catch (error) {
      console.error('Failed to refresh TikTok token:', error);
      return false;
    }
  }

  /**
   * Validate access token
   */
  async validateAccessToken(): Promise<boolean> {
    try {
      await this.apiClient.get('/user/info/');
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

      const response = await this.apiClient.get('/user/info/', {
        params: {
          fields: 'follower_count,following_count,likes_count,video_count',
        },
      });

      const userData = responseData.data?.user || {};

      return {
        followers: userData.follower_count || 0,
        engagement: userData.likes_count || 0,
        reach: userData.follower_count || 0,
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
   * Get video upload URL
   */
  private async getVideoUploadUrl(): Promise<string> {
    const response = await this.apiClient.post('/video/upload/', {
      upload_method: 'POST',
    });

    return response.data.data.upload_url;
  }

  /**
   * Upload video to TikTok
   */
  private async uploadVideo(uploadUrl: string, mediaUrl: string): Promise<void> {
    // In production, you would upload the actual video binary data
    await axios.post(uploadUrl, {
      video_url: mediaUrl,
    });
  }

  /**
   * Publish video with caption
   */
  private async publishVideo(caption: string, uploadUrl: string): Promise<any> {
    return this.apiClient.post('/video/publish/', {
      post_info: {
        title: caption,
        privacy_level: 'public',
      },
      video_url: uploadUrl,
    });
  }

  /**
   * Handle TikTok-specific errors
   */
  protected handleApiError(error: any): PlatformPostResponse {
    const baseError = super.handleApiError(error);

    // TikTok-specific error handling
    if (error.response?.data?.error?.code === 'rate_limit_exceeded') {
      return {
        success: false,
        error: 'TikTok rate limit exceeded',
        rateLimitReset: baseError.rateLimitReset,
      };
    }

    return baseError;
  }
}

/**
 * Factory function to create TikTok client
 */
export function createTikTokClient(account: SocialAccount): TikTokClient {
  return new TikTokClient(account);
}
