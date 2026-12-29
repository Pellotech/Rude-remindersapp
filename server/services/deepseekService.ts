import { languageInfo, type LanguageCode } from "@shared/languages";
import { requireAi, recordAiUsage } from "./costGuard";
import { getModeCharacter, type ModeCharacter } from "./modeCharacters";

interface DeepSeekResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface ReminderContext {
  task: string;
  category: string;
  rudenessLevel: number;
  gender?: string;
  genderSpecificReminders?: boolean;
  culturalBackground?: string;
  timeOfDay: string;
  clientLocalTime?: string;
  /** Write the messages in this language (default English) */
  language?: LanguageCode;
  /** Who the call is for, so AI use can be counted per user */
  userId?: string;
  /** The creator's own lines (premium library) — shown to the AI as examples of the voice */
  styleExamples?: string[];
  /** The person's nickname (or first name): Reem may use it about once per reminder */
  userName?: string;
  /** Console "Try it": use this (unsaved) character instead of the saved one */
  character?: ModeCharacter;
}

export class DeepSeekService {
  private apiKey: string;
  private baseUrl = 'https://api.deepseek.com/v1';

  constructor() {
    this.apiKey = process.env.DEEPSEEK_API_KEY || '';
    if (!this.apiKey) {
      throw new Error('DEEPSEEK_API_KEY environment variable is required');
    }
  }

  async generatePersonalizedResponses(context: ReminderContext, count: number = 4): Promise<string[]> {
    try {
      // The mode's character (console → Mode characters) decides the voice and how many responses are made
      const ch = context.character ?? await getModeCharacter(context.rudenessLevel);
      count = ch.responses;
      const prompt = this.buildPrompt(context, count, ch);

      // Use client's local time if provided; fall back to server UTC only as last resort
      const currentDateTimeStr = context.clientLocalTime || new Date().toLocaleString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });

      await requireAi(context.userId);
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [
            {
              role: 'system',
              content: `The current date and time for the user is: ${currentDateTimeStr}. Use this to make your reminder message time-aware and accurate. Do NOT assume it is night, morning, or any specific time of day unless it matches this timestamp. Never say "before you sleep", "tonight", "this morning" etc. unless the current time actually supports that.\n\nYou are a motivational reminder assistant that generates fresh, personalized reminder messages. Be creative, engaging, and avoid repetitive patterns.${context.language && context.language !== 'en' ? `\n\nWrite every message in ${languageInfo(context.language).english}. Use natural, everyday ${languageInfo(context.language).english} the way a witty native speaker talks, not a word-for-word translation of English.` : ''}`
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.85,
          max_tokens: Math.min(900, 120 + count * ch.lines * 60)
        })
      });

      if (!response.ok) {
        throw new Error(`DeepSeek API error: ${response.status} ${response.statusText}`);
      }

      const data: DeepSeekResponse = await response.json();
      void recordAiUsage({ userId: context.userId, service: 'responses', usage: data.usage });
      const content = data.choices[0]?.message?.content;
      
      if (!content) {
        throw new Error('No content received from DeepSeek API');
      }

      const parsed = this.parseResponses(content, count, context.language);
      return this.scoreAndRankResponses(parsed, context.rudenessLevel, context.task).slice(0, count);
    } catch (error) {
      const { log: slog } = await import('../utils/logger');
      slog.error('ai_generation_failed', {
        provider: 'deepseek',
        task: context.task,
        rudenessLevel: context.rudenessLevel,
        retryCount: 0,
        error: error instanceof Error ? error.message : String(error),
      });
      // Fallback to basic responses if API fails
      return this.generateFallbackResponses(context, count);
    }
  }

  private buildPrompt(context: ReminderContext, count: number, ch: ModeCharacter): string {
    const { task, category, rudenessLevel, gender, genderSpecificReminders, timeOfDay } = context;
    
    
    // Gender only when the person chose "Man" or "Woman" in Personal Info (it turns genderSpecificReminders on)
    const g = genderSpecificReminders && (gender === 'male' || gender === 'female') ? gender : null;
    const allNames = [...(ch.names ?? []), ...(g === 'male' ? ch.namesMen ?? [] : g === 'female' ? ch.namesWomen ?? [] : [])];
    const name = (context.userName || '').trim().slice(0, 40);
    const personBlock = [
      name ? `- Their name is ${name}. Use it in about one of the ${count} messages (never in all of them)${ch.nameUse ? `, the way this character would: ${ch.nameUse.replace(/\{name\}/g, name)}` : ''}.` : '',
      g ? `- They are a ${g === 'male' ? 'man' : 'woman'}. Gendered ways of addressing them are welcome when they fit this character${g === 'male' ? ' (e.g. "big guy")' : ' (e.g. "come on, girl")'}, never in every message.` : '- Do not assume their gender: no gendered words like "girl", "bro", "sir" or "ma\'am".',
      allNames.length ? `- Now and then (not in every message) call them one of these names: ${allNames.join(', ')}. Use each name at most once.` : '',
    ].filter(Boolean).join('\n');

    const examples = [...ch.examples, ...(context.styleExamples ?? [])].slice(0, 16);
    const styleBlock = examples.length
      ? `\nExample lines in this mode's voice are below. Study the voice, rhythm and humour, then write NEW lines in the same spirit. Never copy them word for word:\n${examples.map((l) => `- ${l}`).join('\n')}\n`
      : '';

    return `Generate ${count} unique, personalized reminder messages for this task: "${task}"

Context:
- Category: ${category}
- Mode: level ${rudenessLevel} of 5 (character below)
- Time: ${timeOfDay}

ABOUT THE PERSON:
${personBlock}

CHARACTER (this is who you are in this mode; stay in it for every message):
${ch.character}

Requirements:
1. Each message must start with a DIFFERENT opening word or phrase. Do NOT start more than one message with the same word. If you use "Time to" or "Don't forget" use it maximum once across all ${count} messages.
2. Each message is ${ch.lines === 1 ? "exactly ONE short sentence (or a few punchy fragments)" : `${ch.lines} short sentences at most`}. Keep it tight.
3. Mention the actual task in your own natural words, woven into the sentence. NEVER put the task in quotation marks and never copy it word for word. If the task has typos or doubled letters (e.g. "get sstuff done"), write the corrected version ("get your stuff done").
4. Consider the category (${category}) and make every message fresh, personal and specific, never generic.
${ch.always.length ? `5. ALWAYS: ${ch.always.join("; ")}.\n` : ""}6. NEVER: ${[...ch.never, "real people's names, or pretending to be or quoting a real person"].join("; ")}.

${context.language && context.language !== 'en' ? `LANGUAGE: Write all ${count} messages in ${languageInfo(context.language).english}. Keep the task wording recognisable. Carry the same character and humour into ${languageInfo(context.language).english}; the rules about English openers apply to their ${languageInfo(context.language).english} equivalents.

` : ''}${styleBlock}
Format: Return exactly ${count} messages, one per line, numbered 1-${count}.`;
  }

  private parseResponses(content: string, expectedCount: number, language?: LanguageCode): string[] {
    // Chinese, Japanese and Korean pack a full sentence into fewer characters
    const minLength = language === 'zh' || language === 'ja' || language === 'ko' ? 4 : 10;
    // Extract numbered responses from the AI output
    const lines = content.split('\n').filter(line => line.trim());
    const responses: string[] = [];
    
    for (const line of lines) {
      // Match patterns like "1. message" or "1) message" or just "message"
      const match = line.match(/^\d+[.)]\s*(.+)$/) || [null, line.trim()];
      if (match[1] && match[1].length > minLength) { // Ensure meaningful response
        // no quoted task: drop quotation marks the AI wrapped around a phrase inside the line
        // (apostrophes like "don't" are left alone; a line fully wrapped in quotes loses them too)
        const unquoted = match[1].replace(/["“”«»„]([^"“”«»„]{1,80})["“”«»„]/g, "$1").replace(/^["“”]+|["“”]+$/g, "").trim();
        responses.push(unquoted);
      }
    }

    // If we don't get enough responses, pad with variations
    while (responses.length < expectedCount && responses.length > 0) {
      const base = responses[responses.length % responses.length];
      responses.push(base.replace(/Time to/, 'Now\'s the time to'));
    }

    return responses.slice(0, expectedCount);
  }

  private generateFallbackResponses(context: ReminderContext, count: number): string[] {
    const { task, rudenessLevel } = context;
    
    if (rudenessLevel === 1) {
      return [
        `I know it's not always easy, but ${task} is worth it — and so are you.`,
        `Long day? Even a small step toward ${task} counts. I believe in you.`,
        `It's okay if you're not feeling it. Just start on ${task}. You've got more in you than you think.`,
        `Be kind to yourself today, and when you're ready, ${task}. You've got this.`,
      ].slice(0, count);
    }

    const fallbacks = [
      `Time to ${task} - your future self will thank you!`,
      `Ready to tackle ${task}? Let's make it happen!`,
      `${task} is calling your name - time to answer!`,
      `Every moment you put off ${task} is a missed opportunity!`
    ];

    if (rudenessLevel >= 4) {
      fallbacks.push(
        `Seriously, ${task} isn't going to do itself!`,
        `Stop procrastinating and just ${task} already!`
      );
    }

    return fallbacks.slice(0, count);
  }

  private scoreResponse(message: string, rudenessLevel: number, taskText: string): number {
    let score = 0;

    const weakOpeners = ['Time to', "It's time", "Don't forget", 'Reminder:', 'Just a reminder'];
    if (weakOpeners.some(o => message.startsWith(o))) score -= 1;

    const taskWords = taskText.toLowerCase().split(' ');
    if (taskWords.some(w => w.length > 3 && message.toLowerCase().includes(w))) score += 2;

    if (message.includes('?')) score += 1;

    if (rudenessLevel >= 4 && message.includes(',')) score += 1;

    const words = message.split(' ').length;
    if (words >= 8 && words <= 25) score += 1;

    return score;
  }

  private scoreAndRankResponses(responses: string[], rudenessLevel: number, taskText: string): string[] {
    if (responses.length <= 2) return responses;

    const scored = responses.map((msg, idx) => ({
      msg,
      idx,
      score: this.scoreResponse(msg, rudenessLevel, taskText),
    }));

    scored.sort((a, b) => b.score - a.score);

    const top2 = scored.slice(0, 2).sort((a, b) => a.idx - b.idx);
    const rest = scored.slice(2).sort((a, b) => a.idx - b.idx);

    return [...top2.map(x => x.msg), ...rest.map(x => x.msg)];
  }

  /**
   * Translates short app messages into another language, keeping the tone
   * (sarcastic stays sarcastic) and any emoji. Returns null on any failure so
   * callers can fall back to English.
   */
  async translateLines(lines: string[], language: LanguageCode): Promise<string[] | null> {
    if (lines.length === 0) return [];
    const target = languageInfo(language).english;
    try {
      await requireAi();
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [
            {
              role: 'system',
              content: `You translate short messages from a cheeky reminder app into ${target}. Keep the meaning, tone and humour (kind stays kind, sarcastic stays sarcastic, savage stays savage), and keep emoji. Sound like a natural, witty native ${target} speaker, not a literal translation. Keep the user's own task wording recognisable. Reply with only a JSON array of strings: the translations, in the same order and the same count as the input.`
            },
            { role: 'user', content: JSON.stringify(lines) }
          ],
          temperature: 0.3,
          max_tokens: Math.min(4000, 200 + lines.join(' ').length * 3)
        })
      });
      if (!response.ok) throw new Error(`DeepSeek API error: ${response.status}`);
      const data: DeepSeekResponse = await response.json();
      void recordAiUsage({ service: 'translation', usage: data.usage });
      const content = data.choices[0]?.message?.content ?? '';
      const jsonText = content.slice(content.indexOf('['), content.lastIndexOf(']') + 1);
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed) || parsed.length !== lines.length || !parsed.every((s) => typeof s === 'string' && s.trim())) {
        throw new Error('translation came back in the wrong shape');
      }
      return parsed.map((s: string) => s.trim());
    } catch (error) {
      const { log: slog } = await import('../utils/logger');
      slog.error('ai_translation_failed', {
        provider: 'deepseek',
        language,
        count: lines.length,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  async testConnection(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [
            {
              role: 'user',
              content: 'Say "API connection successful" if you can read this.'
            }
          ],
          max_tokens: 50
        })
      });

      return response.ok;
    } catch (error) {
      console.error('DeepSeek connection test failed:', error);
      return false;
    }
  }
}