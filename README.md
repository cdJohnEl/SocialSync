# SocialSync AI - Architecture & Implementation Guide

## 🏗️ Architecture Overview

SocialSync AI is built as a **monorepo** using **Turborepo** with the following structure:

```
SocialSync/
├── apps/
│   ├── web/              # Next.js 14+ frontend (App Router, Tailwind, Shadcn/UI)
│   └── api/              # Node.js backend API
├── packages/
│   ├── types/            # Shared TypeScript types & interfaces
│   ├── db/               # Prisma database schema & client
│   ├── ui/               # Shared React components
│   ├── ai/               # AI transformation service
│   ├── queue/            # BullMQ job queue & rate limiting
│   └── api/              # Platform API clients
└── turbo.json            # Turborepo configuration
```

## 📊 Database Schema (Prisma)

### Core Models

**User**
- Authentication & profile data
- Relations to all user-owned entities

**SocialAccount**
- Connected platform accounts (LinkedIn, Twitter, Instagram, TikTok, Facebook)
- OAuth tokens & refresh logic
- Account status & API scopes

**Post**
- Content ideas & platform-specific transformations
- Scheduling & posting status
- Engagement metrics tracking
- Job queue integration

**BrandVoiceProfile**
- Tone, style, vocabulary preferences
- Platform-specific post length settings
- AI training data

**ScheduledJob**
- Queue job management
- Retry logic & backoff configuration
- Job dependencies

**RateLimit**
- Per-platform rate limit tracking
- Window-based usage counters
- Error tracking

## 🤖 The "One-to-Many" Transformer

### Architecture

```typescript
// Input: Raw content idea
const request: AITransformationRequest = {
  originalIdea: "5 productivity hacks that changed my life",
  platforms: [Platform.LINKEDIN, Platform.TWITTER, Platform.INSTAGRAM],
  brandVoice: userBrandProfile,
  context: {
    industry: "Technology",
    targetAudience: "Startup founders & professionals",
    goals: ["Build authority", "Drive engagement"]
  }
};

// AI Processing
const result = await transformationService.transformContent(request);

// Output: Platform-optimized content
{
  linkedin: {
    content: "Professional 1,500-word post with structured insights...",
    hashtags: ["#Productivity", "#StartupLife", "#TechTips"],
    structure: { hook, body, cta }
  },
  twitter: {
    content: "Punchy 240-character hook...",
    isThread: true,
    threadItems: ["5 tweets forming complete story"]
  },
  instagram: {
    content: "Visual-first caption with emojis...",
    hashtags: ["#ProductivityHacks", "#LifeHacks", ...25 more],
    captionStyle: "educational"
  },
  tiktok: {
    content: "Quick, energetic video description...",
    hashtags: ["#Productivity", "#TechTok", "#LifeHacks"],
    trendingSounds: ["@popular_sound"]
  }
}
```

### Key Features

**Platform-Specific Optimization**
- LinkedIn: Professional, structured (hook → value → CTA), 1,300-3,000 chars
- Twitter: Punchy, hook-driven, supports threads, 280 chars per tweet
- Instagram: Visual-first, emoji-heavy, 15-30 hashtags, 1,000-2,200 chars
- TikTok: Trend-driven, short captions, 3-5 hashtags, 150-300 chars

**Quality Validation**
- Character limit enforcement
- Brand voice consistency checking
- Engagement prediction scoring
- Automatic re-try on validation failure

## ⏰ Unified Scheduler

### Calendar View Architecture

```typescript
// Drag-and-drop scheduling
interface ScheduleSlot {
  start: Date;
  end: Date;
  available: boolean;
  posts: Post[];
}

// Conflict detection
interface ScheduleConflict {
  existingPost: Post;
  requestedTime: Date;
  suggestedAlternative: Date;
}

// Smart scheduling with rate limits
const result = await queueService.schedulePostWithRetry(
  jobData,
  preferredTime,
  timeWindow  // Allow flexible scheduling within window
);
```

### Features

- **Visual calendar** with drag-and-drop post management
- **Smart conflict resolution** with alternative time suggestions
- **Multi-post preview** for coordinated campaigns
- **Time zone optimization** based on audience insights
- **Bulk scheduling** for batch operations

## 🎯 Autonomous Engagement Co-Pilot

### Architecture

```typescript
// Analyze incoming comment
const analysis = await engagementService.analyzeSentiment(comment);
// { sentiment: 'positive', confidence: 0.85, topics: ['productivity', 'tips'] }

// Generate contextual replies
const replies = await engagementService.generateReplies({
  comment: "This changed how I work! Thanks for sharing.",
  postContent: originalPost,
  brandVoice: userProfile,
  platform: Platform.LINKEDIN
});

// Output: 3 varied reply options
{
  replies: [
    "Appreciative: So glad it helped! 🚀 What was your biggest takeaway?",
    "Value-add: You're welcome! If you liked this, check out thread #2 for more...",
    "Engaging: Thank you! Which of the 5 hacks resonated most with you?"
  ],
  confidence: 0.82,
  sentiment: 'positive'
}

// Auto-reply with approval threshold
const autoReply = await engagementService.generateAutoReply(request, 0.8);
if (autoReply.shouldAutoReply) {
  await platformClient.replyToComment(commentId, autoReply.reply);
}
```

### Features

- **Sentiment analysis** for prioritizing responses
- **Contextual replies** based on brand voice & post content
- **Multi-option generation** (appreciative, value-add, engaging)
- **Auto-reply with confidence thresholds**
- **Keyword & follower filtering** for engagement rules

## 🔄 Multi-Platform API Integration

### Unified Client Interface

```typescript
// All platforms implement the same interface
interface BasePlatformClient {
  postContent(content: string, mediaUrls?: string[]): Promise<PlatformPostResponse>;
  postThread(threadItems: string[]): Promise<PlatformPostResponse>;
  replyToComment(commentId: string, replyText: string): Promise<PlatformCommentResponse>;
  getPostAnalytics(postId: string): Promise<PlatformAnalyticsResponse>;
  refreshAccessToken(): Promise<boolean>;
}

// Factory usage
const client = createPlatformClient(account);
const result = await client.postContent(transformedContent);
```

### Platform Clients

**LinkedInClient**
- Posts to LinkedIn UGC API
- Supports rich text & media
- Carousel/document posts for thread-like content

**TwitterClient**
- Twitter API v2 integration
- Native thread support (2-5 tweets)
- Media upload & hashtag optimization

**MetaClient**
- Instagram & Facebook via Graph API
- Instagram business account posting
- Facebook page posting

**TikTokClient**
- Video upload via POST endpoint
- Caption & hashtag optimization
- Trending sound suggestions

## 🚦 Rate Limit Strategy (Redis + BullMQ)

### Problem

Posting to multiple platforms simultaneously can trigger API rate limits:
- LinkedIn: 100 requests/15min → accounts get flagged
- Twitter: 300 posts/15min → posting throttled
- Instagram: 60 actions/15min → temporary bans

### Solution: Intelligent Rate Limiting

```typescript
// 1. Window-based rate limiting in Redis
const rateLimiter = new PlatformRateLimiter(redis, queue);

// Check rate limit before scheduling
const state = await rateLimiter.checkRateLimit({
  platform: Platform.LINKEDIN,
  accountId: 'acc_123',
  window: '1hour',
  maxRequests: 400
});

// {
//   remaining: 35,
//   resetAt: new Date('2024-01-15T15:00:00Z'),
//   isLimited: false,
//   waitTime: undefined
// }

// 2. Automatic delay calculation
if (state.isLimited) {
  // Job automatically delayed until reset
  await queue.schedulePost(jobData, {
    delay: state.waitTime * 1000 + 1000  // Buffer
  });
}

// 3. Staggered batch posting
await rateLimiter.scheduleBatchWithRateLimit([
  { platform: Platform.TWITTER, content: 'Tweet 1' },
  { platform: Platform.TWITTER, content: 'Tweet 2' },
  { platform: Platform.TWITTER, content: 'Tweet 3' }
], config);
// Automatically spreads tweets across safe intervals
```

### Rate Limit Configuration

```typescript
export const PLATFORM_RATE_LIMITS: Record<Platform, Record<Window, number>> = {
  [Platform.LINKEDIN]: {
    '15min': 100,   // 100 requests per 15 minutes
    '1hour': 400,   // 400 requests per hour
    '1day': 9600    // ~9,600 requests per day
  },
  [Platform.TWITTER]: {
    '15min': 300,   // 300 posts per 15 minutes (Free tier)
    '1hour': 1200,  // 1,200 posts per hour
    '1day': 2400    // 2,400 posts per day
  },
  [Platform.INSTAGRAM]: {
    '15min': 60,    // 60 actions per 15 minutes
    '1hour': 240,   // 240 actions per hour
    '1day': 5760    // ~5,760 actions per day
  },
  // ... TikTok, Facebook similar
};
```

### BullMQ Job Priorities

```typescript
// Priority queue ensures real-time platforms get preference
const priorities = {
  [Platform.TWITTER]: 1,      // Highest (real-time nature)
  [Platform.LINKEDIN]: 2,     // High (business hours)
  [Platform.FACEBOOK]: 3,     // Medium
  [Platform.INSTAGRAM]: 4,    // Lower (visual content)
  [Platform.TIKTOK]: 5        // Lowest (younger demographic)
};
```

### Key Features

**Preventive Rate Limiting**
- Check remaining quota before scheduling
- Automatic delay calculation
- Respect 429 responses with retry-after

**Intelligent Staggering**
- Batch posts spread evenly across windows
- Burst protection for simultaneous campaigns
- Platform-specific timing optimization

**Graceful Degradation**
- Queue pauses when limits hit
- Automatic retry with exponential backoff
- Fallback to alternative scheduling windows

**Monitoring & Alerting**
- Real-time rate limit state tracking
- Utilization percentage alerts
- Predictive capacity planning

## 🔧 Usage Example

```typescript
// 1. User provides raw idea
const input = "5 productivity hacks that transformed my workflow";

// 2. Transform for all platforms
const content = await aiService.transformContent({
  originalIdea: input,
  platforms: [Platform.LINKEDIN, Platform.TWITTER, Platform.INSTAGRAM],
  brandVoice: user.brandVoiceProfile
});

// 3. Schedule with intelligent rate limiting
const jobs = await queueService.scheduleBatch([
  {
    userId: user.id,
    platform: Platform.LINKEDIN,
    type: JobType.POST,
    payload: content.linkedin,
    scheduledFor: new Date('2024-01-15T09:00:00Z')
  },
  {
    userId: user.id,
    platform: Platform.TWITTER,
    type: JobType.POST,
    payload: content.twitter,
    scheduledFor: new Date('2024-01-15T09:05:00Z')
  },
  {
    userId: user.id,
    platform: Platform.INSTAGRAM,
    type: JobType.POST,
    payload: content.instagram,
    scheduledFor: new Date('2024-01-15T09:10:00Z')
  }
]);

// 4. Jobs automatically processed with rate limit awareness
// - Each platform's limits respected
// - Retries on failure
// - Updates stored in database
// - Analytics tracked
```

## 📦 Package Structure

**@socialsync/types**
- All shared TypeScript interfaces
- Enums for platform, status, job types
- Zod validation schemas

**@socialsync/ai**
- ContentTransformationService
- EngagementReplyService
- Prompt templates
- Response validators

**@socialsync/queue**
- SocialQueueService
- PlatformRateLimiter
- BullMQ worker & queue setup
- Redis integration

**@socialsync/api**
- LinkedInClient
- TwitterClient
- MetaClient (Instagram/Facebook)
- TikTokClient
- BasePlatformClient interface

**@socialsync/db**
- Prisma schema
- Database client
- Migrations

## 🚀 Getting Started

```bash
# Install dependencies
pnpm install

# Set up database
pnpm db:generate
pnpm db:push

# Start development servers
pnpm dev

# Build for production
pnpm build
```

## 🔑 Environment Variables

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/socialsync"

# Redis
REDIS_URL="redis://localhost:6379"

# AI Services
OPENAI_API_KEY="sk-..."

# OAuth Credentials
LINKEDIN_CLIENT_ID="..."
LINKEDIN_CLIENT_SECRET="..."
TWITTER_CLIENT_ID="..."
TWITTER_CLIENT_SECRET="..."
META_APP_ID="..."
META_APP_SECRET="..."
TIKTOK_CLIENT_KEY="..."
TIKTOK_CLIENT_SECRET="..."
```

## 🎯 Next Steps

1. **Complete frontend implementation** with Next.js App Router
2. **Add OAuth flow** for platform authentication
3. **Implement analytics dashboard** with engagement metrics
4. **Add webhook handlers** for real-time comment monitoring
5. **Deploy Redis cluster** for production rate limiting
6. **Set up monitoring** for queue health and API quotas

---

Built with ❤️ using TypeScript, Next.js, Prisma, BullMQ, and OpenAI.
