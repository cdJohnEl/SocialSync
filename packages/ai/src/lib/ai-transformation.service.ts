/**
 * SocialSync AI - Content Transformation Service
 * Main service for transforming content ideas into platform-specific posts
 */

import OpenAI from 'openai';
import {
  AITransformationRequest,
  AITransformationResponse,
  Platform,
  TransformedContent,
  BrandVoiceProfile,
} from '@socialsync/types';
import {
  TRANSFORMATION_PROMPT,
  BASE_SYSTEM_PROMPT,
} from '../prompts/transformation.prompts';
import {
  validateTransformedContent,
  formatValidationError,
  validateContentQuality,
  validateBrandVoiceConsistency,
} from '../validators/transformation.validator';

export interface AIConfig {
  openaiApiKey: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeout?: number;
}

export interface TransformationResult {
  success: boolean;
  content?: TransformedContent;
  confidence: number;
  suggestions?: string[];
  warnings?: string[];
  error?: string;
}

export class ContentTransformationService {
  private openai: OpenAI;
  private model: string;
  private temperature: number;
  private maxTokens: number;

  constructor(config: AIConfig) {
    this.openai = new OpenAI({
      apiKey: config.openaiApiKey,
      timeout: config.timeout || 30000,
    });

    this.model = config.model || 'gpt-4-turbo-preview';
    this.temperature = config.temperature || 0.7;
    this.maxTokens = config.maxTokens || 2000;
  }

  /**
   * Transform a raw content idea into platform-specific posts
   */
  async transformContent(request: AITransformationRequest): Promise<TransformationResult> {
    try {
      const prompt = this.buildTransformationPrompt(request);

      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: BASE_SYSTEM_PROMPT },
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
      const validationResult = validateTransformedContent(parsedContent);

      if (!validationResult.success) {
        return {
          success: false,
          error: `Validation failed: ${formatValidationError(validationResult.error)}`,
          confidence: 0,
        };
      }

      const validatedContent = validationResult.data;
      const qualityChecks = this.performQualityChecks(validatedContent, request);

      return {
        success: true,
        content: validatedContent,
        confidence: this.calculateConfidence(validatedContent, qualityChecks),
        suggestions: qualityChecks.suggestions,
        warnings: qualityChecks.warnings,
      };
    } catch (error) {
      return this.handleError(error);
    }
  }

  /**
   * Build the transformation prompt with all context
   */
  private buildTransformationPrompt(request: AITransformationRequest): string {
    const additionalContext = this.buildAdditionalContext(request.context);

    return TRANSFORMATION_PROMPT({
      originalIdea: request.originalIdea,
      platforms: request.platforms.map((p) => p.toString()),
      brandVoice: request.brandVoice,
      additionalContext,
    });
  }

  /**
   * Build additional context string from request context
   */
  private buildAdditionalContext(context?: any): string {
    if (!context) return '';

    const parts: string[] = [];

    if (context.industry) {
      parts.push(`**Industry:** ${context.industry}`);
    }

    if (context.targetAudience) {
      parts.push(`**Target Audience:** ${context.targetAudience}`);
    }

    if (context.goals && context.goals.length > 0) {
      parts.push(`**Content Goals:**\n${context.goals.map((g: string) => `- ${g}`).join('\n')}`);
    }

    if (context.recentPosts && context.recentPosts.length > 0) {
      parts.push(`**Recent Posts for Consistency:**\n${context.recentPosts.slice(0, 3).join('\n\n')}`);
    }

    return parts.join('\n\n');
  }

  /**
   * Perform quality checks on transformed content
   */
  private performQualityChecks(
    content: TransformedContent,
    request: AITransformationRequest
  ): { suggestions: string[]; warnings: string[] } {
    const suggestions: string[] = [];
    const warnings: string[] = [];

    // Check each platform
    Object.entries(content).forEach(([platform, platformContent]) => {
      const qualityResult = validateContentQuality(
        platformContent.content,
        platformContent.platform
      );

      if (!qualityResult.isValid) {
        warnings.push(
          `${platform}: ${qualityResult.issues.slice(0, 2).join(', ')}`
        );
      }

      if (qualityResult.score < 80) {
        suggestions.push(
          `${platform}: Consider revising for better quality (${qualityResult.score}/100)`
        );
      }

      // Check brand voice consistency
      if (request.brandVoice) {
        const consistencyResult = validateBrandVoiceConsistency(
          platformContent.content,
          request.brandVoice
        );

        if (!consistencyResult.isConsistent) {
          warnings.push(
            `${platform}: Brand voice violations - ${consistencyResult.violations.slice(0, 2).join(', ')}`
          );
        }

        if (consistencyResult.matches.length > 0) {
          suggestions.push(
            `${platform}: Good brand voice alignment with ${consistencyResult.matches.length} vocabulary matches`
          );
        }
      }
    });

    return { suggestions, warnings };
  }

  /**
   * Calculate overall confidence score
   */
  private calculateConfidence(
    content: TransformedContent,
    qualityChecks: { suggestions: string[]; warnings: string[] }
  ): number {
    let baseConfidence = 0.85;

    // Reduce confidence based on warnings
    const warningPenalty = qualityChecks.warnings.length * 0.05;
    baseConfidence -= warningPenalty;

    // Reduce confidence based on excessive suggestions
    const suggestionPenalty = Math.max(0, (qualityChecks.suggestions.length - 3) * 0.02);
    baseConfidence -= suggestionPenalty;

    return Math.max(0.1, Math.min(1.0, baseConfidence));
  }

  /**
   * Transform with automatic retry on validation failure
   */
  async transformWithRetry(
    request: AITransformationRequest,
    maxRetries: number = 2
  ): Promise<TransformationResult> {
    let lastResult: TransformationResult | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const result = await this.transformContent(request);

      if (result.success) {
        return result;
      }

      lastResult = result;

      // If validation failed, try with stricter instructions
      if (attempt < maxRetries && result.error?.includes('Validation failed')) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
        continue;
      }

      break;
    }

    return lastResult || {
      success: false,
      error: 'Max retries exceeded',
      confidence: 0,
    };
  }

  /**
   * Batch transform multiple ideas
   */
  async transformBatch(requests: AITransformationRequest[]): Promise<TransformationResult[]> {
    const results: TransformationResult[] = [];

    for (const request of requests) {
      const result = await this.transformWithRetry(request);
      results.push(result);

      // Small delay between requests to avoid rate limits
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    return results;
  }

  /**
   * Handle errors gracefully
   */
  private handleError(error: unknown): TransformationResult {
    if (error instanceof Error) {
      // OpenAI API errors
      if (error.message.includes('rate_limit')) {
        return {
          success: false,
          error: 'Rate limit exceeded. Please try again in a moment.',
          confidence: 0,
        };
      }

      if (error.message.includes('insufficient_quota')) {
        return {
          success: false,
          error: 'API quota exceeded. Please check your billing.',
          confidence: 0,
        };
      }

      return {
        success: false,
        error: `AI service error: ${error.message}`,
        confidence: 0,
      };
    }

    return {
      success: false,
      error: 'Unknown error occurred during content transformation',
      confidence: 0,
    };
  }

  /**
   * Get transformation statistics
   */
  async getTransformationStats(content: TransformedContent): Promise<{
    characterCounts: Record<string, number>;
    hashtagCounts: Record<string, number>;
    estimatedEngagement: Record<string, 'low' | 'medium' | 'high'>;
  }> {
    const stats: any = {
      characterCounts: {},
      hashtagCounts: {},
      estimatedEngagement: {},
    };

    Object.entries(content).forEach(([platform, platformContent]) => {
      stats.characterCounts[platform] = platformContent.content.length;
      stats.hashtagCounts[platform] = platformContent.hashtags.length;

      // Simple engagement estimation based on content quality
      const quality = validateContentQuality(
        platformContent.content,
        platformContent.platform
      );
      stats.estimatedEngagement[platform] =
        quality.score >= 80 ? 'high' : quality.score >= 60 ? 'medium' : 'low';
    });

    return stats;
  }
}

// Factory function for easy instantiation
export function createTransformationService(config: AIConfig): ContentTransformationService {
  return new ContentTransformationService(config);
}
