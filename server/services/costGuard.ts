// ─────────────────────────────────────────────────────────────────────────────
// Cost guard: keeps paid services (AI text, file storage) from running away.
//
//  • Every AI call is logged (tokens + estimated dollars) in ai_usage.
//  • Before an AI call: the off switch (feature flag "ai_enabled"), a per-user
//    daily limit and a whole-app daily budget are checked. When any is hit the
//    callers fall back to the built-in lines, so users never see an error.
//  • Uploads are counted per user (upload_log) against a storage quota and a
//    daily upload limit.
//
// Limits can be changed with environment variables (defaults below). Dollar
// figures are ESTIMATES from token counts — check them against the provider bills.
// ─────────────────────────────────────────────────────────────────────────────
import { sql } from "drizzle-orm";
import { db } from "../db";
import { storage } from "../storage";
import { isUserPremium } from "../utils/premiumCheck";

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? n : d;
};

export const limits = () => ({
  aiDailyCapPerUser: num(process.env.AI_DAILY_CAP_PER_USER, 60),         // AI calls per user per rolling 24h
  aiDailyBudgetUsd: num(process.env.AI_DAILY_BUDGET_USD, 5),             // whole app, rolling 24h
  deepseekInputUsdPerM: num(process.env.DEEPSEEK_INPUT_USD_PER_M, 0.28), // estimate — verify on DeepSeek's pricing page
  deepseekOutputUsdPerM: num(process.env.DEEPSEEK_OUTPUT_USD_PER_M, 0.42),
  uploadQuotaFreeMb: num(process.env.UPLOAD_QUOTA_FREE_MB, 100),
  uploadQuotaPremiumMb: num(process.env.UPLOAD_QUOTA_PREMIUM_MB, 1024),
  uploadsPerDay: num(process.env.UPLOADS_PER_DAY, 40),
});

export async function ensureCostTables(): Promise<void> {
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ai_usage (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id varchar REFERENCES users(id) ON DELETE SET NULL,
        service varchar(40) NOT NULL,
        prompt_tokens integer NOT NULL DEFAULT 0,
        completion_tokens integer NOT NULL DEFAULT 0,
        est_cost_usd numeric(12,6) NOT NULL DEFAULT 0,
        created_at timestamp NOT NULL DEFAULT now()
      )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS ai_usage_created_idx ON ai_usage (created_at)`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS ai_usage_user_idx ON ai_usage (user_id, created_at)`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS upload_log (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        filename text NOT NULL,
        bytes bigint NOT NULL DEFAULT 0,
        kind varchar(8) NOT NULL DEFAULT 'image',
        created_at timestamp NOT NULL DEFAULT now()
      )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS upload_log_user_idx ON upload_log (user_id, created_at)`);
  } catch (err) {
    console.error("❌ Cost tables could not be ensured:", err instanceof Error ? err.message : err);
  }
}

// ── AI ───────────────────────────────────────────────────────────────────────

let switchCache = { at: 0, on: true };

/** The master off switch. No flag saved yet means AI is on. */
export async function aiSwitchOn(): Promise<boolean> {
  if (Date.now() - switchCache.at < 30_000) return switchCache.on;
  try {
    const flag = await storage.getFeatureFlag("ai_enabled");
    switchCache = { at: Date.now(), on: flag ? flag.enabled : true };
  } catch {
    /* keep the last known value */
  }
  return switchCache.on;
}

export async function setAiSwitch(on: boolean, by: string): Promise<void> {
  await storage.setFeatureFlag("ai_enabled", on, by, "Master switch for paid AI text. Off = built-in lines only.");
  switchCache = { at: Date.now(), on };
}

export interface AiGate {
  ok: boolean;
  reason?: "switch_off" | "user_cap" | "daily_budget";
}

/** Call before an AI request. userId is optional (translations have no single user). */
export async function aiAllowed(userId?: string | null): Promise<AiGate> {
  try {
    if (!(await aiSwitchOn())) return { ok: false, reason: "switch_off" };
    const lim = limits();
    const spent = await db.execute(sql`SELECT COALESCE(SUM(est_cost_usd), 0) AS s FROM ai_usage WHERE created_at >= now() - interval '24 hours'`);
    if (Number((spent.rows[0] as any)?.s ?? 0) >= lim.aiDailyBudgetUsd) return { ok: false, reason: "daily_budget" };
    if (userId) {
      const c = await db.execute(sql`SELECT COUNT(*) AS c FROM ai_usage WHERE user_id = ${userId} AND created_at >= now() - interval '24 hours'`);
      if (Number((c.rows[0] as any)?.c ?? 0) >= lim.aiDailyCapPerUser) return { ok: false, reason: "user_cap" };
    }
    return { ok: true };
  } catch (err) {
    // Never break the app because the guard itself had a problem.
    console.warn("[CostGuard] AI check failed, allowing:", err instanceof Error ? err.message : err);
    return { ok: true };
  }
}

export class AiPausedError extends Error {
  constructor(public reason: string) {
    super(`AI paused (${reason})`);
  }
}

/** Throws AiPausedError when AI shouldn't run, so the caller's existing fallback takes over. */
export async function requireAi(userId?: string | null): Promise<void> {
  const g = await aiAllowed(userId);
  if (!g.ok) throw new AiPausedError(g.reason ?? "paused");
}

/** Logs one AI call. Never throws. */
export async function recordAiUsage(opts: {
  userId?: string | null;
  service: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
}): Promise<void> {
  try {
    const lim = limits();
    const p = Math.max(0, Math.round(opts.usage?.prompt_tokens ?? 0));
    const c = Math.max(0, Math.round(opts.usage?.completion_tokens ?? 0));
    const cost = (p * lim.deepseekInputUsdPerM + c * lim.deepseekOutputUsdPerM) / 1_000_000;
    await db.execute(sql`
      INSERT INTO ai_usage (user_id, service, prompt_tokens, completion_tokens, est_cost_usd)
      VALUES (${opts.userId ?? null}, ${opts.service}, ${p}, ${c}, ${cost.toFixed(6)})`);
  } catch (err) {
    console.warn("[CostGuard] could not log AI usage:", err instanceof Error ? err.message : err);
  }
}

// ── Uploads ──────────────────────────────────────────────────────────────────

export async function storageUsedBytes(userId: string): Promise<number> {
  const r = await db.execute(sql`SELECT COALESCE(SUM(bytes), 0) AS b FROM upload_log WHERE user_id = ${userId}`);
  return Number((r.rows[0] as any)?.b ?? 0);
}

export interface UploadVerdict {
  ok: boolean;
  message?: string;
}

/** Checks a file that was just received. The caller deletes the file when ok is false. */
export async function checkUpload(userId: string, bytes: number): Promise<UploadVerdict> {
  try {
    const lim = limits();
    const premium = await isUserPremium(userId);
    const quota = (premium ? lim.uploadQuotaPremiumMb : lim.uploadQuotaFreeMb) * 1024 * 1024;
    const used = await storageUsedBytes(userId);
    if (used + bytes > quota) {
      return {
        ok: false,
        message: premium
          ? "You've used all your photo and video space."
          : "You've used all your free photo and video space. Upgrade for more, or remove some attachments.",
      };
    }
    const today = await db.execute(sql`SELECT COUNT(*) AS c FROM upload_log WHERE user_id = ${userId} AND created_at >= now() - interval '24 hours'`);
    if (Number((today.rows[0] as any)?.c ?? 0) >= lim.uploadsPerDay) {
      return { ok: false, message: "That's a lot of uploads for one day. Try again tomorrow." };
    }
    return { ok: true };
  } catch (err) {
    console.warn("[CostGuard] upload check failed, allowing:", err instanceof Error ? err.message : err);
    return { ok: true };
  }
}

export async function recordUpload(userId: string, filename: string, bytes: number, mimetype: string): Promise<void> {
  try {
    await db.execute(sql`
      INSERT INTO upload_log (user_id, filename, bytes, kind)
      VALUES (${userId}, ${filename}, ${Math.round(bytes)}, ${mimetype.startsWith("video/") ? "video" : "image"})`);
  } catch (err) {
    console.warn("[CostGuard] could not log upload:", err instanceof Error ? err.message : err);
  }
}

// ── Numbers for the admin Costs page ────────────────────────────────────────

export async function getCostSummary() {
  const lim = limits();
  const q = async (query: any) => (await db.execute(query)).rows as any[];

  const [today] = await q(sql`SELECT COALESCE(SUM(est_cost_usd),0) AS usd, COUNT(*) AS calls FROM ai_usage WHERE created_at >= now() - interval '24 hours'`);
  const [month] = await q(sql`SELECT COALESCE(SUM(est_cost_usd),0) AS usd, COUNT(*) AS calls FROM ai_usage WHERE created_at >= now() - interval '30 days'`);
  const byService = await q(sql`
    SELECT service, COUNT(*) AS calls, COALESCE(SUM(est_cost_usd),0) AS usd
    FROM ai_usage WHERE created_at >= now() - interval '30 days' GROUP BY service ORDER BY usd DESC`);
  const byDay = await q(sql`
    SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, COUNT(*) AS calls, COALESCE(SUM(est_cost_usd),0) AS usd
    FROM ai_usage WHERE created_at >= now() - interval '14 days' GROUP BY 1 ORDER BY 1`);
  const topUsers = await q(sql`
    SELECT u.email AS email, u.user_code AS code, COUNT(*) AS calls, COALESCE(SUM(a.est_cost_usd),0) AS usd
    FROM ai_usage a JOIN users u ON u.id = a.user_id
    WHERE a.created_at >= now() - interval '30 days'
    GROUP BY u.email, u.user_code ORDER BY usd DESC LIMIT 10`);
  const [store] = await q(sql`SELECT COALESCE(SUM(bytes),0) AS bytes, COUNT(*) AS files FROM upload_log`);
  const topStorage = await q(sql`
    SELECT u.email AS email, u.user_code AS code, COUNT(*) AS files, COALESCE(SUM(l.bytes),0) AS bytes
    FROM upload_log l JOIN users u ON u.id = l.user_id
    GROUP BY u.email, u.user_code ORDER BY bytes DESC LIMIT 10`);

  const n = (v: any) => Number(v ?? 0);
  return {
    aiSwitchOn: await aiSwitchOn(),
    limits: lim,
    ai: {
      last24h: { usd: n(today?.usd), calls: n(today?.calls) },
      last30d: { usd: n(month?.usd), calls: n(month?.calls) },
      byService: byService.map((r) => ({ service: r.service, calls: n(r.calls), usd: n(r.usd) })),
      byDay: byDay.map((r) => ({ day: r.day, calls: n(r.calls), usd: n(r.usd) })),
      topUsers: topUsers.map((r) => ({ email: r.email, code: r.code, calls: n(r.calls), usd: n(r.usd) })),
    },
    storage: {
      totalBytes: n(store?.bytes),
      files: n(store?.files),
      topUsers: topStorage.map((r) => ({ email: r.email, code: r.code, files: n(r.files), bytes: n(r.bytes) })),
    },
  };
}
