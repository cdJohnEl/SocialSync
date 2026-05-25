/**
 * SocialSync AI - Content Transformation Prompts
 * Optimized prompts for transforming raw ideas into platform-specific content
 */

export const BASE_SYSTEM_PROMPT = `You are an expert social media content strategist who specializes in adapting content for different platforms. You understand:

- Each platform's unique culture, algorithm, and best practices
- How to maintain brand voice while optimizing for engagement
- Current trends and hashtag strategies for each platform
- The importance of hooks, structure, and calls-to-action
- How to work within character limits while maximizing impact

Your transformations should:
1. Capture the core message and value proposition
2. Adapt tone and format for each platform's audience
3. Use platform-specific features optimally (threads, carousels, etc.)
4. Include relevant, trending hashtags when appropriate
5. Maintain authenticity and avoid generic content`;

export const TRANSFORMATION_PROMPT = (context: {
  originalIdea: string;
  platforms: string[];
  brandVoice?: any;
  additionalContext?: string;
}) => `Transform this content idea into platform-optimized posts:

**Original Idea:**
${context.originalIdea}

${context.brandVoice ? `
**Brand Voice Guidelines:**
- Tone: ${context.brandVoice.tone?.join(', ') || 'Professional and engaging'}
- Writing Style: ${context.brandVoice.writingStyle || 'Balanced'}
- Vocabulary: ${context.brandVoice.vocabulary?.join(', ') || 'Industry standard'}
- Avoid: ${context.brandVoice.avoidWords?.join(', ') || 'None'}
- Emoji Usage: ${context.brandVoice.emojiUsage || 'Moderate'}
- Hashtag Strategy: ${context.brandVoice.hashtagStrategy || 'Moderate'}
` : ''}

${context.additionalContext ? `
**Additional Context:**
${context.additionalContext}
` : ''}

Generate optimized content for: ${context.platforms.join(', ')}.

For each platform, provide:
1. **Hook/Opening**: Grab attention immediately
2. **Main Content**: Deliver value clearly
3. **Call-to-Action**: Drive specific engagement
4. **Hashtags**: 3-8 relevant, trending tags
5. **Structure Notes**: Any platform-specific formatting

Respond as a valid JSON object with this exact structure:
{
  "linkedin": {
    "platform": "LINKEDIN",
    "content": "string",
    "hashtags": ["string"],
    "structure": {
      "hook": "string",
      "body": ["string"],
      "cta": "string"
    }
  },
  "twitter": {
    "platform": "TWITTER",
    "content": "string",
    "hashtags": ["string"],
    "isThread": boolean,
    "threadItems": ["string"] // if isThread is true
  },
  "instagram": {
    "platform": "INSTAGRAM",
    "content": "string",
    "hashtags": ["string"],
    "captionStyle": "inspirational|educational|entertaining|promotional"
  },
  "tiktok": {
    "platform": "TIKTOK",
    "content": "string",
    "hashtags": ["string"],
    "videoDescription": "string",
    "trendingSounds": ["string"]
  }
}`;

export const LINKEDIN_SPECIFIC_GUIDANCE = `**LinkedIn Optimization:**
- Length: 1,300-3,000 characters (optimal: 1,500-2,000)
- Structure: Clear hook → Value → CTA
- Professional but conversational tone
- Use line breaks and emoji for readability
- Focus on insights, lessons, or actionable advice
- Tag relevant people/companies when appropriate
- Include 3-5 hashtags, mix of broad and niche`;

export const TWITTER_SPECIFIC_GUIDANCE = `**Twitter/X Optimization:**
- Single post: Under 280 characters (optimal: 200-240)
- Thread option: Break longer content into 2-5 tweets
- Punchy, opinionated, or news-driven
- Strong hook in first tweet
- Use threads for storytelling (threadMustContinue at end)
- 2-4 hashtags, mostly at end
- Tag relevant accounts for reach
- Consider current trends and conversations`;

export const INSTAGRAM_SPECIFIC_GUIDANCE = `**Instagram Optimization:**
- Length: 1,000-2,200 characters (optimal: 1,386)
- Visual-first approach (assume image/video accompanies)
- Emojis: Use moderately (5-10 spread throughout)
- Hooks: First line crucial (stops the scroll)
- Line breaks every 1-2 sentences
- CTA: Ask question or direct action
- 20-30 hashtags mix (5 broad, 15 targeted, 10 niche)
- Stories and carousel mentions when relevant`;

export const TIKTOK_SPECIFIC_GUIDANCE = `**TikTok Optimization:**
- Length: 150-300 characters for caption
- Trending sounds: Suggest popular audio
- Hook-driven video description
- 3-5 hashtags, mostly trending and niche
- Focus on entertainment value or quick tips
- CTA: Follow for more, duet this, stitch this
- Consider current challenges and trends`;

export const ENGAGEMENT_REPLY_PROMPT = (context: {
  comment: string;
  postContent: string;
  brandVoice: any;
  platform: string;
}) => `Generate a thoughtful reply to this social media comment.

**Original Post:**
${context.postContent}

**Comment to Reply To:**
${context.comment}

**Platform:** ${context.platform}

**Brand Voice:**
- Tone: ${context.brandVoice.tone?.join(', ') || 'Professional and friendly'}
- Style: ${context.brandVoice.writingStyle || 'Balanced'}
- Vocabulary: ${context.brandVoice.vocabulary?.join(', ') || 'None specified'}

**Guidelines:**
- Keep it authentic and conversational
- Add value, don't just say "thanks!"
- Match the commenter's sentiment
- Include relevant emoji (1-2 max)
- Ask a follow-up question when appropriate
- Keep it under 280 characters for Twitter, 500 for others
- Avoid: ${context.brandVoice.avoidWords?.join(', ') || 'None'}

Generate 3 varied options:
1. **Appreciative**: Gratitude-focused
2. **Value-add**: Adds insight or resource
3. **Engaging**: Asks follow-up question

Respond as valid JSON:
{
  "suggestedReplies": [
    "string",
    "string",
    "string"
  ],
  "confidence": 0.0-1.0,
  "sentiment": "positive|negative|neutral"
}`;

export const CONTENT_IMPROVEMENT_PROMPT = (content: string, platform: string) => `Analyze and improve this ${platform} post:

**Original Content:**
${content}

Provide:
1. **Strengths**: What works well (2-3 points)
2. **Weaknesses**: What could be better (2-3 points)
3. **Improved Version**: Optimized post
4. **Improvement Rationale**: Why changes were made
5. **Engagement Prediction**: Expected performance (low/medium/high)

Respond as valid JSON.`;
