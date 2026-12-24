import { DeepSeekService } from './deepseekService.js';
import { requireAi, recordAiUsage } from './costGuard.js';
import { getUserLanguage } from '../utils/userLanguage';
import { localizeText } from './localize';
import { zonedHour } from "../utils/userTime";
import { isUserPremium } from '../utils/premiumCheck.js';
import { storage } from '../storage.js';
// Same built-in quote lists the app uses (sports, historical, entrepreneurs, scientists, motivational)
import { QuotesService } from '../../client/src/services/quotesService';

interface QuoteGenerationContext {
  category?: string;
  ethnicity?: string;
  gender?: string;
  timeOfDay?: string;
}

export class PremiumQuotesService {
  private deepseekService: DeepSeekService | null = null;

  constructor() {
    try {
      this.deepseekService = new DeepSeekService();
    } catch (error) {
      console.warn('DeepSeek service not available for quotes:', error);
      this.deepseekService = null;
    }
  }

  /**
   * Get a personalized quote for the user
   * Premium users get AI-generated quotes, free users get pre-made cultural quotes
   */
  async getPersonalizedQuote(userId: string, context: QuoteGenerationContext = {}): Promise<string> {
    const quote = await this.getPersonalizedQuoteInEnglish(userId, context);
    return localizeText(quote, await getUserLanguage(userId));
  }

  // Real quotes only (Dec 24): the AI no longer writes quotes (it invented lines and put famous names on them).
  // Every user, free or Premium, gets a real quote from the checked list for the style they picked.
  private async getPersonalizedQuoteInEnglish(_userId: string, context: QuoteGenerationContext = {}): Promise<string> {
    return this.getFallbackQuote(_userId, context);
  }

  /**
   * Generate AI-powered quotes using DeepSeek
   */
  private async generateAIQuote(userId: string, context: QuoteGenerationContext): Promise<string | null> {
    if (!this.deepseekService) return null;

    try {
      const user = await storage.getUser(userId);
      const now = new Date();
      const timeOfDay = this.getTimeOfDay(now);

      const prompt = this.buildQuotePrompt({
        ...context,
        ethnicity: context.ethnicity || user?.ethnicity || undefined,
        gender: context.gender || user?.gender || undefined,
        timeOfDay: context.timeOfDay || timeOfDay
      });

      await requireAi(userId);
      const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`
        },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [
            {
              role: 'system',
              content: 'You are a motivational quote generator that creates inspiring, personalized quotes. Generate only the quote and attribution, nothing else.'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.8,
          max_tokens: 150
        })
      });

      if (!response.ok) {
        throw new Error(`DeepSeek API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      void recordAiUsage({ userId, service: 'quotes', usage: data.usage });
      const content = data.choices[0]?.message?.content?.trim();
      
      if (content) {
        return content;
      }
    } catch (error) {
      console.error('Error generating AI quote:', error);
    }

    return null;
  }

  /**
   * Build a prompt for AI quote generation
   */
  private buildQuotePrompt(context: QuoteGenerationContext): string {
    const { category, ethnicity, gender, timeOfDay } = context;
    
    let prompt = `Generate a motivational quote that is:
- Inspiring and uplifting
- Brief but impactful (1-2 sentences max)
- Relevant to ${timeOfDay || 'daily motivation'}`;

    if (category) {
      prompt += `\n- Related to ${category} (work, health, personal growth, etc.)`;
    }

    if (ethnicity) {
      prompt += `\n- Culturally resonant for someone from a ${ethnicity} background`;
    }

    if (gender) {
      prompt += `\n- Appropriate and inspiring for a ${gender} individual`;
    }



    prompt += `\n\nFormat: "Quote text" - Author Name
Example: "The best time to plant a tree was 20 years ago. The second best time is now." - Chinese Proverb

Generate ONE unique quote now:`;

    return prompt;
  }

  /**
   * Get fallback quote from static cultural/historical quotes
   */
  private getFallbackQuote(_userId: string, context: QuoteGenerationContext): string {
    const { category, ethnicity } = context;
    const cats = QuotesService.getCategories();

    // 1. The style they picked (Sports Champions, Historical Leaders, …): a real quote from it
    if (category && cats.includes(category.toLowerCase())) {
      const quote = QuotesService.getRandomQuote(category.toLowerCase());
      if (quote) return QuotesService.formatQuote(quote);
    }

    // 2. No style, but cultural quotes turned on: a traditional proverb from that background
    const proverbs: Record<string, string[]> = {
      african: [
        '"If you want to go fast, go alone. If you want to go far, go together." - African proverb',
        '"However far the stream flows, it never forgets its source." - Yoruba proverb',
      ],
      asian: [
        '"Fall seven times, stand up eight." - Japanese proverb',
        '"A journey of a thousand miles begins with a single step." - Lao Tzu',
      ],
      hispanic: [
        '"El que no arriesga, no gana." (Whoever doesn\'t take a risk doesn\'t win) - Spanish proverb',
        '"Camarón que se duerme, se lo lleva la corriente." (The shrimp that falls asleep is carried off by the current) - Mexican proverb',
      ],
    };
    const list = ethnicity ? proverbs[ethnicity.toLowerCase()] : undefined;
    if (list?.length) return list[Math.floor(Math.random() * list.length)];

    // 3. Anything else: a real quote from any style
    const all = cats.flatMap((c) => QuotesService.getQuotesByCategory(c));
    return QuotesService.formatQuote(all[Math.floor(Math.random() * all.length)]);
  }

  /**
   * Helper method to determine time of day for context
   */
  private getTimeOfDay(date: Date): string {
    const hour = zonedHour(date);
    if (hour < 6) return 'early morning';
    if (hour < 12) return 'morning';
    if (hour < 17) return 'afternoon';
    if (hour < 21) return 'evening';
    return 'night';
  }
}

// Export singleton instance
export const premiumQuotesService = new PremiumQuotesService();