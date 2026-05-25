/**
 * SocialSync AI - Complete End-to-End Workflow Example
 *
 * This example demonstrates the full pipeline from content idea
 * to posting across multiple platforms with intelligent rate limiting.
 */

import { ContentTransformationService, createTransformationService } from '@socialsync/ai';
import { SocialQueueService, createSocialQueue } from '@socialsync/queue';
import { createLinkedInClient, createTwitterClient, createMetaClient } from '@socialsync/api';
import { Platform, JobType, JobPriority } from '@socialsync/types';
import Redis from 'ioredis';

// ============================================================================
// 1. INITIALIZATION
// ============================================================================

const redis = new Redis({
  host: 'localhost',
  port: 6379,
  maxRetriesPerRequest: 3,
});

const aiService = createTransformationService({
  openaiApiKey: process.env.OPENAI_API_KEY!,
  model: 'gpt-4-turbo-preview',
  temperature: 0.7,
});

const queueService = createSocialQueue({
  redis,
  concurrency: 5,
  maxRetries: 3,
  retryBackoff: true,
});

// ============================================================================
// 2. USER INPUT
// ============================================================================

const rawIdea = `I just discovered that the key to productivity isn't time management—it's energy management.
After tracking my work for 30 days, I found that my most productive hours were 6-9 AM, not the evenings I used to force myself to work.
The biggest lesson? Work with your biology, not against it.`;

const userBrandVoice = {
  name: 'Professional Tech',
  tone: ['insightful', 'authentic', 'data-driven'],
  writingStyle: 'professional' as const,
  vocabulary: ['productivity', 'energy management', 'data-driven', 'insights'],
  avoidWords: ['hustle', 'grind', 'never sleep'],
  emojiUsage: 'minimal' as const,
  hashtagStrategy: 'moderate' as const,
  postLength: {
    [Platform.LINKEDIN]: { min: 1500, max: 2500, optimal: 2000 },
    [Platform.TWITTER]: { min: 200, max: 280, optimal: 240 },
    [Platform.INSTAGRAM]: { min: 1000, max: 1800, optimal: 1386 },
  },
};

const platforms = [Platform.LINKEDIN, Platform.TWITTER, Platform.INSTAGRAM];

// ============================================================================
// 3. TRANSFORMATION
// ============================================================================

async function transformContent() {
  console.log('🤖 Transforming content for platforms...');

  const transformationResult = await aiService.transformContent({
    originalIdea: rawIdea,
    platforms,
    brandVoice: userBrandVoice,
    context: {
      industry: 'Technology & Productivity',
      targetAudience: 'Startup founders, knowledge workers, professionals',
      goals: ['Build authority', 'Share learnings', 'Drive engagement'],
    },
  });

  if (!transformationResult.success) {
    console.error('❌ Transformation failed:', transformationResult.error);
    return null;
  }

  console.log('✅ Content transformed successfully!');
  console.log('📊 Confidence:', transformationResult.confidence);
  console.log('💡 Suggestions:', transformationResult.suggestions);
  console.log('⚠️ Warnings:', transformationResult.warnings);

  return transformationResult.content;
}

// ============================================================================
// 4. SCHEDULING
// ============================================================================

async function schedulePosts(content: any) {
  console.log('⏰ Scheduling posts...');

  // Optimal posting times (would be calculated based on audience analytics)
  const scheduleTimes = {
    [Platform.LINKEDIN]: new Date('2024-01-15T09:00:00Z'), // 9 AM EST
    [Platform.TWITTER]: new Date('2024-01-15T09:15:00Z'),   // 9:15 AM EST
    [Platform.INSTAGRAM]: new Date('2024-01-15T12:00:00Z'), // 12 PM EST (lunch)
  };

  const jobs = [
    {
      userId: 'user_123',
      accountId: 'linkedin_acc_456',
      platform: Platform.LINKEDIN,
      type: JobType.POST as JobType,
      payload: content.linkedin,
      scheduledFor: scheduleTimes[Platform.LINKEDIN],
      priority: JobPriority.HIGH,
    },
    {
      userId: 'user_123',
      accountId: 'twitter_acc_789',
      platform: Platform.TWITTER,
      type: JobType.POST as JobType,
      payload: content.twitter,
      scheduledFor: scheduleTimes[Platform.TWITTER],
      priority: JobPriority.URGENT, // Twitter is real-time
    },
    {
      userId: 'user_123',
      accountId: 'instagram_acc_101',
      platform: Platform.INSTAGRAM,
      type: JobType.POST as JobType,
      payload: content.instagram,
      scheduledFor: scheduleTimes[Platform.INSTAGRAM],
      priority: JobPriority.NORMAL,
    },
  ];

  const results = await queueService.scheduleBatch(jobs);

  console.log('✅ Posts scheduled:');
  results.forEach((result, i) => {
    console.log(`  ${platforms[i]}: ${result.success ? '✅' : '❌'}`);
    if (result.error) console.log(`    Error: ${result.error}`);
  });

  return results;
}

// ============================================================================
// 5. POSTING (handled by queue workers)
// ============================================================================

// Register platform-specific processors
queueService.registerProcessor(JobType.POST, async (job) => {
  const { platform, payload, accountId } = job.data;

  console.log(`📤 Posting to ${platform}...`);

  // In a real implementation, you would:
  // 1. Fetch the social account from database
  // 2. Create the appropriate platform client
  // 3. Call the postContent method
  // 4. Store the external post ID
  // 5. Update the post status

  try {
    // Mock implementation
    switch (platform) {
      case Platform.LINKEDIN:
        // const linkedinClient = createLinkedInClient(account);
        // const result = await linkedinClient.postContent(payload.content, payload.mediaUrls);
        console.log(`✅ LinkedIn posted: ${payload.content.substring(0, 50)}...`);
        break;

      case Platform.TWITTER:
        // const twitterClient = createTwitterClient(account);
        // const result = payload.isThread
        //   ? await twitterClient.postThread(payload.threadItems)
        //   : await twitterClient.postContent(payload.content);
        console.log(`✅ Twitter posted: ${payload.content.substring(0, 50)}...`);
        break;

      case Platform.INSTAGRAM:
        // const instagramClient = createMetaClient(account);
        // const result = await instagramClient.postContent(payload.content, payload.mediaUrls);
        console.log(`✅ Instagram posted: ${payload.content.substring(0, 50)}...`);
        break;

      default:
        throw new Error(`Unsupported platform: ${platform}`);
    }

    return {
      success: true,
      postId: `mock_${platform}_${Date.now()}`,
      postUrl: `https://${platform}.com/post/mock`,
    };
  } catch (error) {
    console.error(`❌ Failed to post to ${platform}:`, error);
    throw error; // Will trigger retry logic
  }
});

// ============================================================================
// 6. ENGAGEMENT (handling comments)
// ============================================================================

async function handleEngagement(postId: string, platform: Platform) {
  console.log(`💬 Checking for engagement on ${postId}...`);

  // In a real implementation, you would:
  // 1. Fetch recent comments via platform API
  // 2. Analyze sentiment
  // 3. Generate reply suggestions
  // 4. Auto-reply if confidence is high
  // 5. Store draft replies for approval

  const mockComment = "This is so helpful! I've been struggling with evening productivity.";

  // Generate reply suggestions
  const engagementService = require('@socialsync/ai').createEngagementService({
    openaiApiKey: process.env.OPENAI_API_KEY!,
  });

  const replyResult = await engagementService.generateReplies({
    comment: mockComment,
    postContent: rawIdea,
    brandVoice: userBrandVoice,
    platform,
  });

  if (replyResult.success && replyResult.replies) {
    console.log('✅ Generated reply suggestions:');
    replyResult.replies.forEach((reply, i) => {
      console.log(`  ${i + 1}. ${reply}`);
    });
    console.log(`🎯 Sentiment: ${replyResult.sentiment} (${Math.round(replyResult.confidence! * 100)}% confidence)`);
  }
}

// ============================================================================
// 7. ANALYTICS
// ============================================================================

async function fetchAnalytics(postId: string, platform: Platform) {
  console.log(`📊 Fetching analytics for ${postId}...`);

  // In a real implementation, you would:
  // 1. Call the platform's analytics API
  // 2. Store metrics in database
  // 3. Calculate engagement rates
  // 4. Update dashboards

  const mockMetrics = {
    likes: Math.floor(Math.random() * 1000) + 100,
    comments: Math.floor(Math.random() * 100) + 10,
    shares: Math.floor(Math.random() * 50) + 5,
    impressions: Math.floor(Math.random() * 10000) + 1000,
  };

  const engagementRate = ((mockMetrics.likes + mockMetrics.comments + mockMetrics.shares) / mockMetrics.impressions * 100).toFixed(2);

  console.log('📈 Metrics:');
  console.log(`  Likes: ${mockMetrics.likes}`);
  console.log(`  Comments: ${mockMetrics.comments}`);
  console.log(`  Shares: ${mockMetrics.shares}`);
  console.log(`  Impressions: ${mockMetrics.impressions}`);
  console.log(`  Engagement Rate: ${engagementRate}%`);

  return mockMetrics;
}

// ============================================================================
// 8. MAIN WORKFLOW
// ============================================================================

async function main() {
  try {
    console.log('🚀 SocialSync AI - Complete Workflow\n');

    // Step 1: Transform content
    const content = await transformContent();
    if (!content) return;

    console.log('\n📄 Transformed Content:');
    console.log('\n--- LinkedIn ---');
    console.log(content.linkedin.content);
    console.log('\n--- Twitter ---');
    console.log(content.twitter.content);
    console.log('\n--- Instagram ---');
    console.log(content.instagram.content);

    // Step 2: Schedule posts
    const scheduleResults = await schedulePosts(content);

    // Step 3: Simulate posting (in real scenario, queue workers handle this)
    console.log('\n⏳ Queue workers processing jobs...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Step 4: Handle engagement
    console.log('\n💬 Engagement processing...');
    await handleEngagement('mock_post_id', Platform.LINKEDIN);

    // Step 5: Fetch analytics
    console.log('\n📊 Analytics update...');
    await fetchAnalytics('mock_post_id', Platform.LINKEDIN);

    // Step 6: Queue statistics
    console.log('\n📊 Queue Statistics:');
    const queueStats = await queueService.getQueueStats();
    console.log(`  Waiting: ${queueStats.waiting}`);
    console.log(`  Active: ${queueStats.active}`);
    console.log(`  Completed: ${queueStats.completed}`);
    console.log(`  Failed: ${queueStats.failed}`);

    // Step 7: Rate limit statistics
    console.log('\n🚦 Rate Limit Status:');
    const rateLimiter = queueService.getRateLimiter();
    const linkedInStats = await rateLimiter.getStats({
      platform: Platform.LINKEDIN,
      accountId: 'linkedin_acc_456',
      window: '1hour',
    });
    console.log(`  LinkedIn: ${linkedInStats.currentUsage}/${linkedInStats.maxRequests} (${linkedInStats.utilizationPercent.toFixed(1)}%)`);
    console.log(`  Resets at: ${linkedInStats.resetAt.toISOString()}`);

    console.log('\n✅ Workflow complete!');

  } catch (error) {
    console.error('❌ Workflow failed:', error);
  } finally {
    // Cleanup
    await queueService.close();
    await redis.quit();
  }
}

// Run the workflow
if (require.main === module) {
  main().catch(console.error);
}

export { main };
