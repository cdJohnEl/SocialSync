// Core Platform Types
export enum Platform {
  LINKEDIN = 'LINKEDIN',
  TWITTER = 'TWITTER',
  INSTAGRAM = 'INSTAGRAM',
  TIKTOK = 'TIKTOK',
  FACEBOOK = 'FACEBOOK'
}

export enum PostStatus {
  DRAFT = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  POSTING = 'POSTING',
  POSTED = 'POSTED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED'
}

export enum JobStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  RETRYING = 'RETRYING',
  CANCELLED = 'CANCELLED'
}

export enum JobPriority {
  LOW = 'LOW',
  NORMAL = 'NORMAL',
  HIGH = 'HIGH',
  URGENT = 'URGENT'
}

export enum AccountStatus {
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  REVOKED = 'REVOKED',
  RATE_LIMITED = 'RATE_LIMITED',
  ERROR = 'ERROR'
}

// User & Authentication Types
export interface User {
  id: string;
  email: string;
  emailVerified?: Date;
  name?: string;
  image?: string;
  password?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SocialAccount {
  id: string;
  userId: string;
  platform: Platform;
  platformId: string;
  username: string;
  accessToken: string;
  refreshToken?: string;
  tokenExpires?: Date;
  status: AccountStatus;
  scopes: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

// Content Transformation Types
export interface PlatformContent {
  platform: Platform;
  content: string;
  hashtags: string[];
  mediaUrls?: string[];
  metadata?: Record<string, any>;
}

export interface LinkedInContent extends PlatformContent {
  platform: Platform.LINKEDIN;
  content: string;
  hashtags: string[];
  structure?: {
    hook: string;
    body: string[];
    cta: string;
  };
}

export interface TwitterContent extends PlatformContent {
  platform: Platform.TWITTER;
  content: string;
  hashtags: string[];
  isThread?: boolean;
  threadItems?: string[];
}

export interface InstagramContent extends PlatformContent {
  platform: Platform.INSTAGRAM;
  content: string;
  hashtags: string[];
  mediaUrls: string[];
  captionStyle: 'inspirational' | 'educational' | 'entertaining' | 'promotional';
}

export interface TikTokContent extends PlatformContent {
  platform: Platform.TIKTOK;
  content: string;
  hashtags: string[];
  videoDescription: string;
  trendingSounds?: string[];
}

export interface TransformedContent {
  linkedin: LinkedInContent;
  twitter: TwitterContent;
  instagram: InstagramContent;
  tiktok: TikTokContent;
}

// Post Types
export interface Post {
  id: string;
  userId: string;
  accountId?: string;
  platform: Platform;
  status: PostStatus;
  originalIdea: string;
  transformedContent: Record<Platform, PlatformContent>;
  hashtags?: string[];
  mediaUrls?: string[];
  threadItems?: Record<string, any>;
  scheduledFor?: Date;
  postedAt?: Date;
  externalPostId?: string;
  likes: number;
  comments: number;
  shares: number;
  impressions: number;
  clicks: number;
  jobId?: string;
  retryCount: number;
  errorMessage?: string;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePostInput {
  originalIdea: string;
  platforms: Platform[];
  scheduledFor?: Date;
  mediaUrls?: string[];
  brandVoiceProfileId?: string;
}

export interface UpdatePostInput {
  id: string;
  status?: PostStatus;
  scheduledFor?: Date;
  transformedContent?: Partial<TransformedContent>;
}

// Brand Voice Types
export interface BrandVoiceProfile {
  id: string;
  userId: string;
  name: string;
  description?: string;
  tone: string[];
  writingStyle: 'formal' | 'casual' | 'technical' | 'friendly' | 'humorous';
  vocabulary: string[];
  avoidWords: string[];
  postLength: Record<Platform, PostLengthPreference>;
  emojiUsage: 'none' | 'minimal' | 'moderate' | 'heavy';
  hashtagStrategy: 'none' | 'minimal' | 'moderate' | 'heavy';
  ctaStyle?: string;
  samplePosts?: Record<string, any>;
  customPrompt?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PostLengthPreference {
  min: number;
  max: number;
  optimal: number;
}

export interface CreateBrandVoiceInput {
  name: string;
  description?: string;
  tone: string[];
  writingStyle: BrandVoiceProfile['writingStyle'];
  vocabulary: string[];
  avoidWords: string[];
  emojiUsage: BrandVoiceProfile['emojiUsage'];
  hashtagStrategy: BrandVoiceProfile['hashtagStrategy'];
  samplePosts?: string[];
}

// Job Queue Types
export interface ScheduledJob {
  id: string;
  userId: string;
  postId?: string;
  type: JobType;
  status: JobStatus;
  priority: JobPriority;
  scheduledFor: Date;
  startedAt?: Date;
  completedAt?: Date;
  payload: JobPayload;
  result?: Record<string, any>;
  error?: string;
  attempts: number;
  maxAttempts: number;
  backoff?: BackoffConfig;
  dependsOn: string[];
  dependentJobs: string[];
  createdAt: Date;
  updatedAt: Date;
}

export enum JobType {
  POST = 'post',
  RETRY = 'retry',
  BATCH = 'batch',
  ENGAGEMENT = 'engagement',
  ANALYTICS_SYNC = 'analytics_sync',
  TOKEN_REFRESH = 'token_refresh'
}

export interface JobPayload {
  postId?: string;
  accountId?: string;
  platform?: Platform;
  data?: Record<string, any>;
}

export interface BackoffConfig {
  type: 'exponential' | 'linear' | 'fixed';
  baseDelay: number;
  maxDelay: number;
  factor?: number;
}

// Rate Limiting Types
export interface RateLimit {
  id: string;
  accountId: string;
  platform: Platform;
  remaining: number;
  resetAt: Date;
  window: RateLimitWindow;
  totalRequests: number;
  totalErrors: number;
  lastErrorAt?: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type RateLimitWindow = '15min' | '1hour' | '1day';

export interface RateLimitConfig {
  platform: Platform;
  limits: RateLimitTier[];
}

export interface RateLimitTier {
  window: RateLimitWindow;
  maxRequests: number;
  retryAfter?: number;
}

// Engagement Types
export interface EngagementRule {
  id: string;
  userId: string;
  name: string;
  isEnabled: boolean;
  platforms: Platform[];
  keywords: string[];
  sentiment?: 'positive' | 'negative' | 'neutral' | 'all';
  minFollowers?: number;
  autoReply: boolean;
  responseTemplate: string;
  aiGenerated: boolean;
  responseDelay?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface EngagementResponse {
  id: string;
  postId: string;
  platform: Platform;
  platformCommentId: string;
  commentAuthor: string;
  commentText: string;
  responseText: string;
  status: 'drafted' | 'posted' | 'approved' | 'rejected';
  postedAt?: Date;
  confidence?: number;
  matchedRule?: string;
  createdAt: Date;
  updatedAt: Date;
}

// Analytics Types
export interface Analytics {
  id: string;
  userId: string;
  postId?: string;
  platform?: Platform;
  date: Date;
  posts: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  totalImpressions: number;
  totalClicks: number;
  engagementRate?: number;
  clickThroughRate?: number;
  followersGained: number;
  followersLost: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PlatformAnalytics {
  platform: Platform;
  dateRange: {
    start: Date;
    end: Date;
  };
  metrics: {
    posts: number;
    totalLikes: number;
    totalComments: number;
    totalShares: number;
    totalImpressions: number;
    avgEngagementRate: number;
  };
  topPosts: Post[];
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, any>;
  };
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    hasMore?: boolean;
  };
}

export interface PlatformApiError {
  platform: Platform;
  code: string;
  message: string;
  rateLimitReset?: Date;
  retryable: boolean;
}

// Scheduler Types
export interface ScheduleSlot {
  start: Date;
  end: Date;
  available: boolean;
  posts: Post[];
}

export interface ScheduleConflict {
  existingPost: Post;
  requestedTime: Date;
  suggestedAlternative: Date;
}

// AI Types
export interface AITransformationRequest {
  originalIdea: string;
  platforms: Platform[];
  brandVoice?: BrandVoiceProfile;
  context?: {
    industry?: string;
    targetAudience?: string;
    goals?: string[];
    recentPosts?: string[];
  };
}

export interface AITransformationResponse {
  success: boolean;
  content: TransformedContent;
  confidence: number;
  suggestions?: string[];
  warnings?: string[];
}

export interface AIEngagementRequest {
  comment: string;
  brandVoice: BrandVoiceProfile;
  platform: Platform;
  context?: {
    postContent: string;
  };
}

export interface AIEngagementResponse {
  suggestedReplies: string[];
  confidence: number;
  sentiment: 'positive' | 'negative' | 'neutral';
}

// Webhook Types
export interface WebhookEvent {
  id: string;
  type: WebhookType;
  platform: Platform;
  data: Record<string, any>;
  timestamp: Date;
}

export enum WebhookType {
  COMMENT_ADDED = 'comment_added',
  POST_PUBLISHED = 'post_published',
  POST_FAILED = 'post_failed',
  TOKEN_EXPIRED = 'token_expired',
  RATE_LIMIT_HIT = 'rate_limit_hit'
}

// Utility Types
export type WithRequired<T, K extends keyof T> = T & { [P in K]-?: T[P] };
export type PartialBy<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
export type MaybePromise<T> = T | Promise<T>;
