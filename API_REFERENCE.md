# SocialSync AI - API Reference

Complete API documentation for all packages and services.

## Table of Contents

- [@socialsync/types](#socialsynctypes)
- [@socialsync/ai](#socialsyncai)
- [@socialsync/queue](#socialsyncqueue)
- [@socialsync/api](#socialsyncapi-platform-clients)

---

## @socialsync/types

Shared TypeScript types and interfaces used across all packages.

### Enums

#### Platform
```typescript
enum Platform {
  LINKEDIN = 'LINKEDIN',
  TWITTER = 'TWITTER',
  INSTAGRAM = 'INSTAGRAM',
  TIKTOK = 'TIKTOK',
  FACEBOOK = 'FACEBOOK'
}
```

#### PostStatus
```typescript
enum PostStatus {
  DRAFT = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  POSTING = 'POSTING',
  POSTED = 'POSTED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED'
}
```

#### JobType
```typescript
enum JobType {
  POST = 'post',
  RETRY = 'retry',
  BATCH = 'batch',
  ENGAGEMENT = 'engagement',
  ANALYTICS_SYNC = 'analytics_sync',
  TOKEN_REFRESH = 'token_refresh'
}
```

### Interfaces

#### User
```typescript
interface User {
  id: string;
  email: string;
  emailVerified?: Date;
  name?: string;
  image?: string;
  password?: string;
  createdAt: Date;
  updatedAt: Date;
}
```

#### SocialAccount
```typescript
interface SocialAccount {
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
```

#### Post
```typescript
interface Post {
  id: string;
  userId: string;
  accountId?: string;
  platform: Platform;
  status: PostStatus;
  originalIdea: string;
  transformedContent: Record<Platform, PlatformContent>;
  hashtags?: string[];
  mediaUrls?: string[];
  scheduledFor?: Date;
  postedAt?: Date;
  externalPostId?: string;
  likes: number;
  comments: number;
  shares: number;
  impressions: number;
  clicks: number;
  createdAt: Date;
  updatedAt: Date;
}
```

#### BrandVoiceProfile
```typescript
interface BrandVoiceProfile {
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
  createdAt: Date;
  updatedAt: Date;
}
```

---

## @socialsync/ai

AI services for content transformation and engagement.

### ContentTransformationService

#### Constructor
```typescript
constructor(config: AIConfig)
```

**Parameters:**
- `config.openaiApiKey` (string) - OpenAI API key
- `config.model` (string, optional) - Model to use (default: 'gpt-4-turbo-preview')
- `config.temperature` (number, optional) - Temperature for generation (default: 0.7)
- `config.maxTokens` (number, optional) - Max tokens in response (default: 2000)

#### Methods

##### transformContent
```typescript
async transformContent(request: AITransformationRequest): Promise<TransformationResult>
```

Transforms a raw content idea into platform-specific posts.

**Parameters:**
- `request.originalIdea` (string) - The raw content idea
- `request.platforms` (Platform[]) - Target platforms
- `request.brandVoice` (BrandVoiceProfile, optional) - User's brand voice
- `request.context` (object, optional) - Additional context

**Returns:**
```typescript
{
  success: boolean;
  content?: TransformedContent;
  confidence: number;
  suggestions?: string[];
  warnings?: string[];
  error?: string;
}
```

**Example:**
```typescript
const result = await aiService.transformContent({
  originalIdea: "5 productivity hacks",
  platforms: [Platform.LINKEDIN, Platform.TWITTER],
  brandVoice: userProfile,
  context: {
    industry: "Technology",
    targetAudience: "Startup founders"
  }
});
```

##### transformWithRetry
```typescript
async transformWithRetry(
  request: AITransformationRequest,
  maxRetries?: number
): Promise<TransformationResult>
```

Same as `transformContent` but automatically retries on validation failure.

##### transformBatch
```typescript
async transformBatch(requests: AITransformationRequest[]): Promise<TransformationResult[]>
```

Transforms multiple content ideas in batch.

##### getTransformationStats
```typescript
async getTransformationStats(content: TransformedContent): Promise<{
  characterCounts: Record<string, number>;
  hashtagCounts: Record<string, number>;
  estimatedEngagement: Record<string, 'low' | 'medium' | 'high'>;
}>
```

Returns statistics about transformed content.

### EngagementReplyService

#### Constructor
```typescript
constructor(config: EngagementAIConfig)
```

**Parameters:**
- `config.openaiApiKey` (string) - OpenAI API key
- `config.model` (string, optional) - Model to use
- `config.temperature` (number, optional) - Temperature (default: 0.8)

#### Methods

##### generateReplies
```typescript
async generateReplies(request: AIEngagementRequest): Promise<EngagementResult>
```

Generates reply suggestions for a social media comment.

**Parameters:**
- `request.comment` (string) - The comment to reply to
- `request.brandVoice` (BrandVoiceProfile) - User's brand voice
- `request.platform` (Platform) - Target platform
- `request.context` (object, optional) - Post content context

**Returns:**
```typescript
{
  success: boolean;
  replies?: string[];
  confidence?: number;
  sentiment?: 'positive' | 'negative' | 'neutral';
  error?: string;
}
```

**Example:**
```typescript
const result = await engagementService.generateReplies({
  comment: "This is so helpful!",
  brandVoice: userProfile,
  platform: Platform.LINKEDIN,
  context: {
    postContent: "Original post content..."
  }
});
```

##### generateAutoReply
```typescript
async generateAutoReply(
  request: AIEngagementRequest,
  threshold?: number
): Promise<{
  shouldAutoReply: boolean;
  reply?: string;
  confidence?: number;
  reason?: string;
}>
```

Determines whether to auto-reply based on confidence threshold.

##### analyzeSentiment
```typescript
async analyzeSentiment(comment: string): Promise<{
  sentiment: 'positive' | 'negative' | 'neutral';
  confidence: number;
  topics: string[];
}>
```

Analyzes comment sentiment standalone.

---

## @socialsync/queue

Job queue and rate limiting services.

### SocialQueueService

#### Constructor
```typescript
constructor(config: QueueConfig)
```

**Parameters:**
- `config.redis` (Redis) - Redis connection
- `config.concurrency` (number, optional) - Worker concurrency (default: 5)
- `config.maxRetries` (number, optional) - Max retry attempts (default: 3)
- `config.retryBackoff` (boolean, optional) - Use exponential backoff (default: true)

#### Methods

##### schedulePost
```typescript
async schedulePost(data: JobData): Promise<JobResult>
```

Schedules a social media post with rate limiting.

**Parameters:**
- `data.userId` (string) - User ID
- `data.accountId` (string) - Social account ID
- `data.platform` (Platform) - Target platform
- `data.type` (JobType) - Job type
- `data.payload` (any) - Job payload (transformed content)
- `data.scheduledFor` (Date, optional) - When to post
- `data.priority` (JobPriority, optional) - Job priority
- `data.maxAttempts` (number, optional) - Max retry attempts

**Returns:**
```typescript
{
  success: boolean;
  scheduledFor?: Date;
  error?: string;
}
```

**Example:**
```typescript
const result = await queueService.schedulePost({
  userId: 'user_123',
  accountId: 'linkedin_456',
  platform: Platform.LINKEDIN,
  type: JobType.POST,
  payload: transformedContent.linkedin,
  scheduledFor: new Date('2024-01-15T09:00:00Z'),
  priority: JobPriority.HIGH
});
```

##### scheduleBatch
```typescript
async scheduleBatch(jobsData: JobData[]): Promise<JobResult[]>
```

Schedules multiple posts with intelligent rate limiting.

##### schedulePostWithRetry
```typescript
async schedulePostWithRetry(
  data: JobData,
  preferredTime: Date,
  timeWindow: { start: Date; end: Date }
): Promise<JobResult>
```

Schedules post with automatic time adjustment if rate limited.

##### cancelJob
```typescript
async cancelJob(jobId: string): Promise<boolean>
```

Cancels a scheduled job.

##### getJobStatus
```typescript
async getJobStatus(jobId: string): Promise<{
  id: string;
  status: JobStatus;
  data?: any;
  result?: any;
  error?: string;
} | null>
```

Gets current status of a job.

##### getQueueStats
```typescript
async getQueueStats(): Promise<{
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
}>
```

Returns queue statistics.

##### pause / resume
```typescript
async pause(): Promise<void>
async resume(): Promise<void>
```

Pauses or resumes job processing.

##### close
```typescript
async close(): Promise<void>
```

Graceful shutdown of queue service.

### PlatformRateLimiter

#### Methods

##### checkRateLimit
```typescript
async checkRateLimit(config: RateLimitConfig): Promise<RateLimitState>
```

Checks if request is allowed and updates counter.

**Parameters:**
- `config.platform` (Platform) - Platform to check
- `config.accountId` (string) - Account ID
- `config.window` ('15min' | '1hour' | '1day') - Time window
- `config.maxRequests` (number, optional) - Max requests (uses platform default)

**Returns:**
```typescript
{
  remaining: number;
  resetAt: Date;
  isLimited: boolean;
  waitTime?: number;  // seconds until reset
}
```

##### getRateLimitState
```typescript
async getRateLimitState(config: RateLimitConfig): Promise<RateLimitState>
```

Gets current rate limit state without consuming a request.

##### scheduleWithRateLimit
```typescript
async scheduleWithRateLimit(
  jobData: any,
  config: RateLimitConfig,
  options?: JobsOptions
): Promise<void>
```

Adds delay to job based on rate limits.

##### scheduleBatchWithRateLimit
```typescript
async scheduleBatchWithRateLimit(
  jobsData: any[],
  config: RateLimitConfig,
  options?: JobsOptions
): Promise<void>
```

Schedules batch with staggered delays.

##### getStats
```typescript
async getStats(config: RateLimitConfig): Promise<{
  currentUsage: number;
  maxRequests: number;
  utilizationPercent: number;
  resetAt: Date;
}>
```

Returns rate limit statistics for monitoring.

---

## @socialsync/api (Platform Clients)

All platform clients implement the `BasePlatformClient` interface.

### BasePlatformClient Interface

```typescript
interface BasePlatformClient {
  postContent(content: string, mediaUrls?: string[]): Promise<PlatformPostResponse>;
  postThread(threadItems: string[]): Promise<PlatformPostResponse>;
  replyToComment(commentId: string, replyText: string): Promise<PlatformCommentResponse>;
  getPostAnalytics(postId: string): Promise<PlatformAnalyticsResponse>;
  refreshAccessToken(): Promise<boolean>;
  validateAccessToken(): Promise<boolean>;
  getAccountInsights(): Promise<{
    followers: number;
    engagement: number;
    reach: number;
  }>;
}
```

### LinkedInClient

#### Factory Function
```typescript
function createLinkedInClient(account: SocialAccount): LinkedInClient
```

#### Methods

##### postContent
Posts content to LinkedIn with optional media.

**Parameters:**
- `content` (string) - Post content (1,300-3,000 characters)
- `mediaUrls` (string[], optional) - Image URLs to upload

**Returns:**
```typescript
{
  success: boolean;
  postId?: string;
  postUrl?: string;
  error?: string;
  rateLimitReset?: Date;
}
```

**Example:**
```typescript
const client = createLinkedInClient(account);
const result = await client.postContent(
  "My professional post...",
  ["https://example.com/image.jpg"]
);
```

##### postThread
Creates a multi-slide post (LinkedIn doesn't have native threads).

### TwitterClient

#### Factory Function
```typescript
function createTwitterClient(account: SocialAccount): TwitterClient
```

#### Methods

##### postContent
Posts a tweet (max 280 characters).

**Parameters:**
- `content` (string) - Tweet content
- `mediaUrls` (string[], optional) - Image/video URLs

##### postThread
Posts a thread (2-5 tweets).

**Parameters:**
- `threadItems` (string[]) - Array of tweets (each max 280 chars)

**Example:**
```typescript
const client = createTwitterClient(account);
const result = await client.postThread([
  "1/5 Here's a thread about productivity...",
  "2/5 First point...",
  "3/5 Second point...",
  "4/5 Third point...",
  "5/5 Follow for more!"
]);
```

### MetaClient (Instagram/Facebook)

#### Factory Function
```typescript
function createMetaClient(account: SocialAccount): MetaClient
```

#### Methods

##### postContent
Posts to Instagram or Facebook.

**Parameters:**
- `content` (string) - Caption/post text
- `mediaUrls` (string[]) - Required for Instagram, optional for Facebook

**Note:** Instagram posts must include media. Facebook posts can be text-only.

### TikTokClient

#### Factory Function
```typescript
function createTikTokClient(account: SocialAccount): TikTokClient
```

#### Methods

##### postContent
Posts a video to TikTok.

**Parameters:**
- `content` (string) - Video caption (150-300 characters)
- `mediaUrls` (string[]) - Video URL (required)

**Note:** TikTok posts must include video media.

---

## Common Response Types

### PlatformPostResponse
```typescript
{
  success: boolean;
  postId?: string;
  postUrl?: string;
  error?: string;
  rateLimitReset?: Date;
}
```

### PlatformCommentResponse
```typescript
{
  success: boolean;
  commentId?: string;
  error?: string;
}
```

### PlatformAnalyticsResponse
```typescript
{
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
```

---

## Error Handling

All services handle errors gracefully and return structured error responses:

```typescript
// Example error response
{
  success: false,
  error: "Rate limit exceeded. Try again in 15 minutes.",
  rateLimitReset: new Date("2024-01-15T10:00:00Z")
}
```

### Common Error Types

1. **Rate Limit Errors** (429)
   - `rateLimitReset` field included
   - Automatic retry with delay

2. **Authentication Errors** (401)
   - Token refresh attempted
   - User notified to re-authenticate

3. **Validation Errors**
   - Detailed error message
   - Suggestions for fixing

4. **Network Errors**
   - Automatic retry with backoff
   - Timeout after 3 attempts

---

## Usage Examples

See `/examples/complete-workflow.ts` for a comprehensive end-to-end example.

---

For more information, see:
- [Architecture Documentation](./ARCHITECTURE.md)
- [Quick Start Guide](./QUICKSTART.md)
- [README](./README.md)
