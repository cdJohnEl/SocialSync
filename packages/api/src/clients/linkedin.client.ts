/**
 * SocialSync API - LinkedIn Client
 * LinkedIn API integration for posting and engagement
 */

import axios, { AxiosInstance } from 'axios';
import { BasePlatformClient, PlatformPostResponse, PlatformCommentResponse, PlatformAnalyticsResponse } from './base-platform.client';
import { Platform, SocialAccount } from '@socialsync/types';

/**
 * LinkedIn API Client
 */
export class LinkedInClient extends BasePlatformClient {
  private apiClient: AxiosInstance;
  private baseUrl = 'https://api.linkedin.com/v2';

  constructor(account: SocialAccount) {
    super(account);
    this.apiClient = axios.create({
      baseURL: this.baseUrl,
      headers: {
        ...this.getAuthHeaders(),
        'Content-Type': 'application/json',
        'X-Restli-Protocol-Version': '2.0.0',
      },
    });
  }

  /**
   * Post content to LinkedIn
   */
  async postContent(content: string, mediaUrls?: string[]): Promise<PlatformPostResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      // Get person URN (LinkedIn's identifier format)
      const personUrn = await this.getPersonUrn();

      // Create post payload
      const postPayload = {
        author: personUrn,
        lifecycleState: 'PUBLISHED',
        specificContent: {
          'com.linkedin.ugc.ShareContent': {
            shareCommentary: {
              text: content,
            },
            shareMediaCategory: mediaUrls && mediaUrls.length > 0 ? 'IMAGE' : 'NONE',
            media: mediaUrls ? await this.uploadMedia(mediaUrls) : [],
          },
        },
        visibility: {
          'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC',
        },
      };

      const response = await this.apiClient.post('/ugcPosts', postPayload);

      return {
        success: true,
        postId: response.data.id,
        postUrl: `https://www.linkedin.com/feed/update/${response.data.id}`,
      };
    } catch (error) {
      return this.handleApiError(error);
    }
  }

  /**
   * Post thread (LinkedIn doesn't support threads, so we post as carousel/document)
   */
  async postThread(threadItems: string[]): Promise<PlatformPostResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      // LinkedIn doesn't have native threads, so we create a multi-slide post
      const combinedContent = threadItems
        .map((item, index) => `📄 ${index + 1}/${threadItems.length}\n\n${item}`)
        .join('\n\n---\n\n');

      return this.postContent(combinedContent);
    } catch (error) {
      return this.handleApiError(error);
    }
  }

  /**
   * Reply to a comment
   */
  async replyToComment(commentId: string, replyText: string): Promise<PlatformCommentResponse> {
    try {
      if (this.isTokenExpired()) {
        await this.refreshAccessToken();
      }

      const personUrn = await this.getPersonUrn();

      const payload = {
        actor: personUrn,
        object: commentId,
        message: {
          text: replyText,
        },
      };

      const response = await this.apiClient.post('/socialActions', payload);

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

      // LinkedIn uses UGC post IDs
      const response = await this.apiClient.get(
        `/socialActions/${postId}?count=10&modes=ALL`
      );

      const stats = response.data || [];

      return {
        success: true,
        metrics: {
          likes: stats.filter((s: any) => s.agent === 'LIKED').length || 0,
          comments: stats.filter((s: any) => s.agent === 'COMMENTED').length || 0,
          shares: stats.filter((s: any) => s.agent === 'SHARED').length || 0,
          impressions: 0, // LinkedIn doesn't provide this in basic API
          clicks: 0,
        },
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
      // LinkedIn uses OAuth 2.0 refresh tokens
      const response = await axios.post('https://www.linkedin.com/oauth/v2/accessToken', {
        grant_type: 'refresh_token',
        refresh_token: this.account.refreshToken,
        client_id: process.env.LINKEDIN_CLIENT_ID,
        client_secret: process.env.LINKEDIN_CLIENT_SECRET,
      });

      // Update account with new token
      // This would typically update the database
      this.account.accessToken = response.data.access_token;
      this.account.tokenExpires = new Date(Date.now() + response.data.expires_in * 1000);

      // Update API client headers
      this.apiClient.defaults.headers.Authorization = `Bearer ${this.account.accessToken}`;

      return true;
    } catch (error) {
      console.error('Failed to refresh LinkedIn token:', error);
      return false;
    }
  }

  /**
   * Validate access token
   */
  async validateAccessToken(): Promise<boolean> {
    try {
      await this.apiClient.get('/userinfo');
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

      const personUrn = await this.getPersonUrn();

      // Get network size (followers)
      const networkResponse = await this.apiClient.get(
        `/networkSizes/${personUrn}?edgeType=FIRST_DEGREE`
      );

      const followers = networkResponse.data?.firstDegreeSize || 0;

      return {
        followers,
        engagement: 0, // LinkedIn doesn't provide this directly
        reach: followers, // Approximate reach as followers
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
   * Get person URN (Unified Resource Name)
   */
  private async getPersonUrn(): Promise<string> {
    try {
      const response = await this.apiClient.get('/userinfo');
      const userId = response.data.sub;
      return `urn:li:person:${userId}`;
    } catch (error) {
      throw new Error('Failed to get LinkedIn user URN');
    }
  }

  /**
   * Upload media assets
   */
  private async uploadMedia(mediaUrls: string[]): Promise<any[]> {
    // LinkedIn media upload is complex, this is a simplified version
    // In production, you'd need to:
    // 1. Register upload
    // 2. Upload binary data
    // 3. Confirm upload

    return mediaUrls.map((url) => ({
      status: 'READY',
      description: {
        text: 'Image',
      },
      media: 'urn:li:digitalmediaAsset:placeholder', // Would be real asset URN
      title: {
        text: 'Image',
      },
    }));
  }

  /**
   * Handle LinkedIn-specific errors
   */
  protected handleApiError(error: any): PlatformPostResponse {
    const baseError = super.handleApiError(error);

    // LinkedIn-specific error handling
    if (error.response?.data?.serviceErrorCode === 0) {
      return {
        success: false,
        error: 'LinkedIn API quota exceeded',
        rateLimitReset: baseError.rateLimitReset,
      };
    }

    return baseError;
  }
}

/**
 * Factory function to create LinkedIn client
 */
export function createLinkedInClient(account: SocialAccount): LinkedInClient {
  return new LinkedInClient(account);
}
