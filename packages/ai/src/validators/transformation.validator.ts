/**
 * SocialSync AI - Response Validators
 * Zod schemas for validating AI-generated content
 */

import { z } from 'zod';
import { Platform } from '@socialsync/types';

// Base platform content schema
const PlatformContentSchema = z.object({
  platform: z.nativeEnum(Platform),
  content: z.string().min(1, 'Content cannot be empty'),
  hashtags: z.array(z.string()).min(1, 'At least one hashtag required').max(30, 'Too many hashtags'),
});

// LinkedIn-specific schema
const LinkedInContentSchema = PlatformContentSchema.extend({
  platform: z.literal(Platform.LINKEDIN),
  content: z.string().min(100, 'LinkedIn posts should be substantial').max(3000, 'LinkedIn max 3000 chars'),
  hashtags: z.array(z.string()).min(3, 'LinkedIn needs 3-5 hashtags').max(5, 'LinkedIn max 5 hashtags'),
  structure: z.object({
    hook: z.string().min(10, 'Hook too short'),
    body: z.array(z.string()).min(1, 'Body required'),
    cta: z.string().min(5, 'CTA required'),
  }).optional(),
});

// Twitter-specific schema
const TwitterContentSchema = PlatformContentSchema.extend({
  platform: z.literal(Platform.TWITTER),
  content: z.string().max(280, 'Twitter max 280 characters'),
  hashtags: z.array(z.string()).min(2, 'Twitter needs 2-4 hashtags').max(4, 'Twitter max 4 hashtags'),
  isThread: z.boolean().default(false),
  threadItems: z.array(z.string().max(280)).optional(),
}).refine(
  (data) => !data.isThread || (data.threadItems && data.threadItems.length >= 2),
  { message: 'Thread items required when isThread is true' }
);

// Instagram-specific schema
const InstagramContentSchema = PlatformContentSchema.extend({
  platform: z.literal(Platform.INSTAGRAM),
  content: z.string().min(80, 'Instagram captions should be substantial').max(2200, 'Instagram max 2200 chars'),
  hashtags: z.array(z.string()).min(15, 'Instagram needs 15-30 hashtags').max(30, 'Instagram max 30 hashtags'),
  captionStyle: z.enum(['inspirational', 'educational', 'entertaining', 'promotional']),
});

// TikTok-specific schema
const TikTokContentSchema = PlatformContentSchema.extend({
  platform: z.literal(Platform.TIKTOK),
  content: z.string().min(50, 'TikTok captions should be engaging').max(300, 'TikTok max 300 chars'),
  hashtags: z.array(z.string()).min(3, 'TikTok needs 3-5 hashtags').max(5, 'TikTok max 5 hashtags'),
  videoDescription: z.string().min(20, 'Video description required'),
  trendingSounds: z.array(z.string()).optional(),
});

// Main transformation response schema
export const TransformedContentSchema = z.object({
  linkedin: LinkedInContentSchema,
  twitter: TwitterContentSchema,
  instagram: InstagramContentSchema,
  tiktok: TikTokContentSchema,
});

// Engagement response schema
export const EngagementResponseSchema = z.object({
  suggestedReplies: z.array(z.string()).min(3, 'Need 3 reply options').max(3, 'Exactly 3 replies required'),
  confidence: z.number().min(0, 'Confidence must be 0-1').max(1, 'Confidence must be 0-1'),
  sentiment: z.enum(['positive', 'negative', 'neutral']),
});

// AI response wrapper
export const AITransformationResponseSchema = z.object({
  success: z.boolean(),
  content: TransformedContentSchema.optional(),
  confidence: z.number().min(0).max(1).optional(),
  suggestions: z.array(z.string()).optional(),
  warnings: z.array(z.string()).optional(),
  error: z.string().optional(),
});

// Validation helpers
export function validateTransformedContent(data: unknown) {
  return TransformedContentSchema.safeParse(data);
}

export function validateEngagementResponse(data: unknown) {
  return EngagementResponseSchema.safeParse(data);
}

export function formatValidationError(error: z.ZodError): string {
  return error.errors
    .map((err) => `${err.path.join('.')}: ${err.message}`)
    .join(', ');
}

// Content quality validators
export function validateContentQuality(content: string, platform: Platform): {
  isValid: boolean;
  issues: string[];
  score: number;
} {
  const issues: string[] = [];
  let score = 100;

  // Check for empty content
  if (!content || content.trim().length === 0) {
    return { isValid: false, issues: ['Content is empty'], score: 0 };
  }

  // Platform-specific quality checks
  switch (platform) {
    case Platform.LINKEDIN:
      if (content.length < 200) {
        issues.push('LinkedIn content is too short for optimal engagement');
        score -= 20;
      }
      if (!content.includes('\n\n')) {
        issues.push('Add line breaks for better readability');
        score -= 10;
      }
      break;

    case Platform.TWITTER:
      if (content.length > 280) {
        issues.push('Content exceeds Twitter character limit');
        score -= 50;
      }
      if (content.length < 50) {
        issues.push('Content might be too short to drive engagement');
        score -= 15;
      }
      break;

    case Platform.INSTAGRAM:
      if (content.length < 100) {
        issues.push('Instagram captions work best when longer');
        score -= 15;
      }
      if (!content.includes('?') && !content.includes('!')) {
        issues.push('Add questions or exclamations for engagement');
        score -= 10;
      }
      break;

    case Platform.TIKTOK:
      if (content.length > 300) {
        issues.push('Content exceeds TikTok caption limit');
        score -= 50;
      }
      if (content.split(' ').length < 10) {
        issues.push('Too brief - add more context');
        score -= 20;
      }
      break;
  }

  // Universal quality checks
  const hashtagCount = (content.match(/#/g) || []).length;
  if (hashtagCount === 0) {
    issues.push('No hashtags found - add relevant tags');
    score -= 15;
  }

  const emojiCount = (content.match(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}]/gu) || []).length;
  if (emojiCount > 10) {
    issues.push('Too many emojis - reduce for better readability');
    score -= 10;
  }

  return {
    isValid: score >= 60,
    issues,
    score: Math.max(0, score),
  };
}

// Brand voice validator
export function validateBrandVoiceConsistency(
  content: string,
  brandVoice: {
    vocabulary?: string[];
    avoidWords?: string[];
    emojiUsage?: string;
  }
): {
  isConsistent: boolean;
  violations: string[];
  matches: string[];
} {
  const violations: string[] = [];
  const matches: string[] = [];

  // Check for avoided words
  if (brandVoice.avoidWords && brandVoice.avoidWords.length > 0) {
    const lowerContent = content.toLowerCase();
    brandVoice.avoidWords.forEach((word) => {
      if (lowerContent.includes(word.toLowerCase())) {
        violations.push(`Contains avoided word: "${word}"`);
      }
    });
  }

  // Check for vocabulary matches
  if (brandVoice.vocabulary && brandVoice.vocabulary.length > 0) {
    const lowerContent = content.toLowerCase();
    brandVoice.vocabulary.forEach((word) => {
      if (lowerContent.includes(word.toLowerCase())) {
        matches.push(`Uses vocabulary word: "${word}"`);
      }
    });
  }

  // Check emoji usage
  if (brandVoice.emojiUsage) {
    const emojiCount = (content.match(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}]/gu) || []).length;

    switch (brandVoice.emojiUsage) {
      case 'none':
        if (emojiCount > 0) {
          violations.push('Contains emojis when none should be used');
        }
        break;
      case 'minimal':
        if (emojiCount > 3) {
          violations.push('Too many emojis for minimal usage setting');
        }
        break;
      case 'moderate':
        if (emojiCount > 8 || emojiCount < 2) {
          violations.push('Emoji count outside moderate range (2-8)');
        }
        break;
      case 'heavy':
        if (emojiCount < 5) {
          violations.push('Too few emojis for heavy usage setting');
        }
        break;
    }
  }

  return {
    isConsistent: violations.length === 0,
    violations,
    matches,
  };
}
