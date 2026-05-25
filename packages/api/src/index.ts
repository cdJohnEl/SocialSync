/**
 * SocialSync API - Main Export
 * Exports all platform clients and utilities
 */

export { BasePlatformClient } from './clients/base-platform.client';
export {
  LinkedInClient,
  createLinkedInClient,
} from './clients/linkedin.client';
export {
  TwitterClient,
  createTwitterClient,
} from './clients/twitter.client';
export {
  MetaClient,
  createMetaClient,
} from './clients/meta.client';
export {
  TikTokClient,
  createTikTokClient,
} from './clients/tiktok.client';

export type {
  PlatformPostResponse,
  PlatformCommentResponse,
  PlatformAnalyticsResponse,
} from './clients/base-platform.client';
