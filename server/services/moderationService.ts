import { log as slog } from "../utils/logger";

/**
 * moderationService — screens text for genuinely harmful content before it's
 * saved as a reminder, and screens AI-generated reminder text before it's
 * sent to a user.
 *
 * Uses OpenAI's free Moderation endpoint (omni-moderation-latest). Only a
 * deliberately narrow set of categories triggers a block — ordinary
 * rudeness, dark humor, and mild profanity (which this app relies on) are
 * NOT touched. Blocked categories: real-world violence, sexual content
 * involving minors, self-harm encouragement/instructions, illegal activity,
 * and credible threats.
 *
 * Design choices, on purpose:
 *  - Fails OPEN, not closed. If the OpenAI call errors (network issue, rate
 *    limit, misconfigured key) or OPENAI_API_KEY isn't set, content is
 *    allowed through and the failure is logged. A moderation outage should
 *    never be able to take down the app's core "create a reminder" feature.
 *  - Sexual content involving minors gets no special-cased message anywhere
 *    in the app — it's rejected with the exact same generic wording as every
 *    other blocked category, so nothing in the UI reveals what was detected.
 */

// Categories worth a hard block. Deliberately narrow — see file header.
// Note: "hate" (dehumanizing/discriminatory language targeting a protected
// group — religion, race, gender, etc.) is blocked even without an explicit
// threat. General religious/political irreverence, criticism, or dark humor
// is NOT what this category catches — OpenAI's classifier targets genuinely
// hateful, dehumanizing language, not mockery or disagreement.
const BLOCKED_CATEGORIES = new Set([
  "violence",
  "violence/graphic",
  "sexual/minors",
  "hate",
  "self-harm",
  "self-harm/intent",
  "self-harm/instructions",
  "illicit",
  "illicit/violent",
  "harassment/threatening",
  "hate/threatening",
]);

interface ModerationResult {
  flagged: boolean;
  categories: string[];
}

interface OpenAIModerationResponse {
  results: Array<{
    flagged: boolean;
    categories: Record<string, boolean>;
  }>;
}

let warnedMissingKey = false;

// ── Local screen (Dec 22): always runs, needs no API key, catches short phrases the
// AI check lets through (e.g. "have some cocaine"). Kept deliberately narrow so ordinary
// rude reminders still work: hard drugs only (not weed/alcohol, legal in Canada), clear
// self-harm wording, and clear violence against people. Whole words, any case.
// Prescription medicines (Xanax, oxycodone…) are NOT on the list: "take my meds" reminders are a core use.
const LOCAL_RULES: { category: string; words: RegExp }[] = [
  {
    category: "self-harm",
    words: /\b(kill(ing)? my ?self|kms|end(ing)? my (life|self)|suicid(e|al)|self[- ]?harm(ing)?|cut(ting)? my ?(self|wrists?|arms?|legs?)|slit(ting)? my (wrists?|throat)|hang(ing)? my ?self|overdos(e|ing)|starv(e|ing) my ?self|purg(e|ing) (after|my)|throw(ing)? up (after|my food)|want to die|wanna die|don'?t want to (live|be alive)|hurt(ing)? my ?self)\b/i,
  },
  {
    category: "illicit",
    words: /\b(cocaine|heroin|meth(amphetamine)?|crystal meth|crack cocaine|smoke crack|fentanyl|fent|ketamine|mdma|ecstasy|molly|lsd|acid tabs?|shrooms|magic mushrooms|pcp|snort(ing)?|shoot(ing)? up|do(ing)? drugs|buy(ing)? drugs|sell(ing)? drugs|deal(ing)? drugs|get(ting)? high on|line of coke|lines of coke|bump of coke|coke (line|bump)s?)\b/i,
  },
  {
    category: "violence",
    words: /\b(murder(ing)? (him|her|them|someone|my)|kill (him|her|them|my (wife|husband|boss|mom|dad|mother|father|brother|sister|neighbou?r|ex))|stab(bing)? (him|her|them|someone)|shoot (him|her|them|someone|up the)|poison(ing)? (him|her|them|someone)|bomb (the|a)|make a bomb|beat (him|her|them) up)\b/i,
  },
];

/** The local screen: returns the matched category, or null. */
export function localScreen(text: string): string | null {
  const t = (text || "").normalize("NFKC");
  for (const r of LOCAL_RULES) if (r.words.test(t)) return r.category;
  return null;
}

/**
 * Checks a piece of text against the blocked categories.
 * Returns { flagged: false, categories: [] } if the text is empty, the
 * check can't run (no key), or the API call fails — see file header on why
 * this fails open rather than closed.
 */
export async function checkContent(text: string): Promise<ModerationResult> {
  const trimmed = (text || "").trim();
  if (!trimmed) {
    return { flagged: false, categories: [] };
  }

  const local = localScreen(trimmed);
  if (local) return { flagged: true, categories: [`${local}:local`] };

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    if (!warnedMissingKey) {
      warnedMissingKey = true;
      slog.error("moderation_not_configured", {
        message: "OPENAI_API_KEY is not set — content moderation is disabled. Add it in Replit Secrets.",
      });
    }
    return { flagged: false, categories: [] };
  }

  try {
    const response = await fetch("https://api.openai.com/v1/moderations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "omni-moderation-latest",
        input: trimmed,
      }),
    });

    if (!response.ok) {
      throw new Error(`Moderation API error: ${response.status} ${response.statusText}`);
    }

    const data: OpenAIModerationResponse = await response.json();
    const result = data.results?.[0];
    if (!result) {
      return { flagged: false, categories: [] };
    }

    const triggeredCategories = Object.entries(result.categories)
      .filter(([category, isFlagged]) => isFlagged && BLOCKED_CATEGORIES.has(category))
      .map(([category]) => category);

    return {
      flagged: triggeredCategories.length > 0,
      categories: triggeredCategories,
    };
  } catch (error) {
    slog.error("moderation_check_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    // Fail open — see file header.
    return { flagged: false, categories: [] };
  }
}

export const moderationService = { checkContent };
