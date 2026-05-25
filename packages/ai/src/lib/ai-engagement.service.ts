/**
 * SocialSync AI - Engagement Reply Service
 * AI-powered service for generating contextual replies to social media comments
 */

import OpenAI from 'openai';
import {
  AIEngagementRequest,
  AIEngagementResponse,
  Platform,
} from '@socialsync/types';
import { ENGAGEMENT_REPLY_PROMPT } from '../prompts/transformation.prompts';
import { validateEngagementResponse, formatValidationError } from '../validators/transformation.validator';

export interface EngagementAIConfig {
  openaiApiKey: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface EngagementResult {
  success: boolean;
  replies?: string[];
  confidence?: number;
  sentiment?: 'positive' | 'negative' | 'neutral';
  error?: string;
}

export class EngagementReplyService {
  private openai: OpenAI;
  private model: string;
  private temperature: number;
  private maxTokens: number;

  constructor(config: EngagementAIConfig) {
    this.openai = new OpenAI({
      apiKey: config.openaiApiKey,
      timeout: 30000,
    });

    this.model = config.model || 'gpt-4-turbo-preview';
    this.temperature = config.temperature || 0.8; // Higher temperature for creative replies
    this.maxTokens = config.maxTokens || 500;
  }

  /**
   * Generate reply suggestions for a social media comment
   */
  async generateReplies(request: AIEngagementRequest): Promise<EngagementResult> {
    try {
      const prompt = ENGAGEMENT_REPLY_PROMPT({
        comment: request.comment,
        postContent: request.context?.postContent || '',
        brandVoice: request.brandVoice,
        platform: request.platform.toString(),
      });

      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: `You are an expert social media community manager. Your replies are:
- Authentic and conversational
- Value-additive, not generic
- On-brand and platform-appropriate
- Designed to drive engagement and build community

Always provide 3 distinct reply options with different approaches.`,
          },
          { role: 'user', content: prompt },
        ],
        temperature: this.temperature,
        max_tokens: this.maxTokens,
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('Empty response from AI');
      }

      const parsedContent = JSON.parse(content);
      const validationResult = validateEngagementResponse(parsedContent);

      if (!validationResult.success) {
        return {
          success: false,
          error: `Validation failed: ${formatValidationError(validationResult.error)}`,
        };
      }

      const validatedContent = validationResult.data;

      return {
        success: true,
        replies: validatedContent.suggestedReplies,
        confidence: validatedContent.confidence,
        sentiment: validatedContent.sentiment,
      };
    } catch (error) {
      return this.handleError(error);
    }
  }

  /**
   * Batch generate replies for multiple comments
   */
  async generateBatchReplies(requests: AIEngagementRequest[]): Promise<EngagementResult[]> {
    const results: EngagementResult[] = [];

    for (const request of requests) {
      const result = await this.generateReplies(request);
      results.push(result);

      // Small delay to avoid rate limits
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    return results;
  }

  /**
   * Analyze comment sentiment (standalone method)
   */
  async analyzeSentiment(comment: string): Promise<{
    sentiment: 'positive' | 'negative' | 'neutral';
    confidence: number;
    topics: string[];
  }> {
    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-3.5-turbo', // Faster model for simple analysis
        messages: [
          {
            role: 'system',
            content: 'Analyze social media comments for sentiment and key topics. Respond as JSON.',
          },
          {
            role: 'user',
            content: `Analyze this comment: "${comment}"\n\nRespond as JSON: { "sentiment": "positive|negative|neutral", "confidence": 0-1, "topics": ["topic1", "topic2"] }`,
          },
        ],
        temperature: 0.3,
        max_tokens: 200,
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0]?.message?.content;
      return JSON.parse(content || '{}');
    } catch (error) {
      // Fallback to neutral on error
      return {
        sentiment: 'neutral',
        confidence: 0.5,
        topics: [],
      };
    }
  }

  /**
   * Generate auto-reply with approval workflow
   */
  async generateAutoReply(
    request: AIEngagementRequest,
    threshold: number = 0.8
  ): Promise<{
    shouldAutoReply: boolean;
    reply?: string;
    confidence?: number;
    reason?: string;
  }> {
    const result = await this.generateReplies(request);

    if (!result.success || !result.confidence) {
      return {
        shouldAutoReply: false,
        reason: 'Failed to generate replies',
      };
    }

    // Only auto-reply if confidence is high and sentiment is positive
    if (result.confidence >= threshold && result.sentiment === 'positive') {
      return {
        shouldAutoReply: true,
        reply: result.replies?.[0], // Use the first (best) reply
        confidence: result.confidence,
      };
    }

    return {
      shouldAutoReply: false,
      reason: `Confidence ${(result.confidence * 100).toFixed(0)}% below threshold or sentiment not positive (${result.sentiment})`,
    };
  }

  /**
   * Handle errors gracefully
   */
  private handleError(error: unknown): EngagementResult {
    if (error instanceof Error) {
      if (error.message.includes('rate_limit')) {
        return {
          success: false,
          error: 'Rate limit exceeded. Please try again later.',
        };
      }

      return {
        success: false,
        error: `Engagement AI error: ${error.message}`,
      };
    }

    return {
      success: false,
      error: 'Unknown error occurred generating replies',
    };
  }
}

// Factory function
export function createEngagementService(config: EngagementAIConfig): EngagementReplyService {
  return new EngagementReplyService(config);
}
