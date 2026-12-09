// RevenueCat webhook handling + revenue reporting for the admin console.
// Every webhook event is stored once (dedupe by RevenueCat event id) so the console can show real revenue,
// and the user's premium status follows the event rules in applyEvent().
import { pool } from "../db";
import { storage } from "../storage";

let ready: Promise<void> | null = null;
export function ensureRevenueTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS revenue_events (
          id TEXT PRIMARY KEY,
          user_id TEXT,
          app_user_id TEXT,
          type TEXT NOT NULL,
          product_id TEXT,
          store TEXT,
          environment TEXT,
          period_type TEXT,
          price_usd NUMERIC,
          currency TEXT,
          price_local NUMERIC,
          takehome NUMERIC,
          cancel_reason TEXT,
          expires_at TIMESTAMPTZ,
          event_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          applied TEXT
        )`);
      await pool.query(`CREATE INDEX IF NOT EXISTS revenue_events_event_at ON revenue_events(event_at DESC)`);
      await pool.query(`CREATE INDEX IF NOT EXISTS revenue_events_user ON revenue_events(user_id)`);
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

const GRANT = new Set(["INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "UNCANCELLATION", "NON_RENEWING_PURCHASE"]);
const PAID = ["INITIAL_PURCHASE", "RENEWAL", "NON_RENEWING_PURCHASE"];
const ms = (v: any) => (typeof v === "number" && isFinite(v) ? new Date(v) : null);

// Find the real user id: RevenueCat may report an anonymous id first and our id as an alias.
async function resolveUser(ev: any): Promise<string | null> {
  const ids: string[] = [ev.app_user_id, ev.original_app_user_id, ...(Array.isArray(ev.aliases) ? ev.aliases : [])]
    .filter((x: any) => typeof x === "string" && x && !x.startsWith("$RCAnonymousID"));
  for (const id of Array.from(new Set(ids))) {
    if (await storage.getUser(id)) return id;
  }
  return null;
}

/** Store the event and update the user. Returns what happened (for logs). Safe to call twice with the same event. */
export async function handleRevenueCatEvent(ev: any): Promise<string> {
  await ensureRevenueTables();
  const type = String(ev.type || "UNKNOWN");
  const expires = ms(ev.expiration_at_ms);
  const userId = await resolveUser(ev);
  const id = String(ev.id || `${type}:${ev.app_user_id}:${ev.event_timestamp_ms ?? Date.now()}`);

  // Dedupe: RevenueCat retries failed webhooks, and the same event must not count twice.
  const ins = await pool.query(
    `INSERT INTO revenue_events (id, user_id, app_user_id, type, product_id, store, environment, period_type,
        price_usd, currency, price_local, takehome, cancel_reason, expires_at, event_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     ON CONFLICT (id) DO NOTHING RETURNING id`,
    [id, userId, ev.app_user_id ?? null, type, ev.product_id ?? null, ev.store ?? null, ev.environment ?? null,
     ev.period_type ?? null, ev.price ?? null, ev.currency ?? null, ev.price_in_purchased_currency ?? null,
     ev.takehome_percentage ?? null, ev.cancel_reason ?? null, expires, ms(ev.event_timestamp_ms) ?? new Date()],
  );
  if (!ins.rowCount) return "duplicate";
  if (!userId) { await mark(id, "no_matching_user"); return "no_matching_user"; }

  const now = new Date();
  let result = "logged_only";
  if (GRANT.has(type)) {
    await storage.updateUser(userId, {
      subscriptionStatus: "active",
      subscriptionPlan: "premium",
      revenueCatEntitlements: { ids: ev.entitlement_ids ?? [], product: ev.product_id ?? null },
      subscriptionEndsAt: expires, // null = no end date (lifetime)
    } as any);
    result = "premium_on";
  } else if (type === "CANCELLATION") {
    // Cancellation = auto-renew switched off. They paid until the period ends, so premium stays until then.
    // A refund arrives as a cancellation whose end date is already past: that one removes premium now.
    if (!expires || expires <= now) {
      await storage.updateUser(userId, {
        subscriptionStatus: "canceled", subscriptionPlan: "free", revenueCatEntitlements: {}, subscriptionEndsAt: now,
      } as any);
      result = "premium_off_refund";
    } else {
      await storage.updateUser(userId, { subscriptionEndsAt: expires } as any);
      result = "will_end_at_period_end";
    }
  } else if (type === "EXPIRATION") {
    const u: any = await storage.getUser(userId);
    // Ignore a late/out-of-order expiration if they have already renewed past it.
    if (u?.subscriptionEndsAt && expires && new Date(u.subscriptionEndsAt) > expires && new Date(u.subscriptionEndsAt) > now) {
      result = "ignored_already_renewed";
    } else {
      await storage.updateUser(userId, {
        subscriptionStatus: "canceled", subscriptionPlan: "free", revenueCatEntitlements: {}, subscriptionEndsAt: now,
      } as any);
      result = "premium_off";
    }
  }
  // BILLING_ISSUE, SUBSCRIPTION_PAUSED, TRANSFER, etc.: recorded for the console only. RevenueCat keeps the
  // entitlement through its grace period and sends EXPIRATION when access actually ends.
  await mark(id, result);
  return result;
}
const mark = (id: string, applied: string) => pool.query(`UPDATE revenue_events SET applied = $2 WHERE id = $1`, [id, applied]);

export async function revenueSummary() {
  await ensureRevenueTables();
  const q = async (sql: string) => (await pool.query(sql)).rows;
  const prod = `COALESCE(environment,'PRODUCTION') <> 'SANDBOX'`;
  const [[c], [subs], daily, recent, [health]] = await Promise.all([
    q(`SELECT
         COUNT(*) FILTER (WHERE type='INITIAL_PURCHASE')::int AS new_subs,
         COUNT(*) FILTER (WHERE type='RENEWAL')::int AS renewals,
         COUNT(*) FILTER (WHERE type='EXPIRATION')::int AS expirations,
         COUNT(*) FILTER (WHERE type='CANCELLATION' AND COALESCE(price_usd,0) >= 0)::int AS cancellations,
         COUNT(*) FILTER (WHERE type='BILLING_ISSUE')::int AS billing_issues,
         COALESCE(SUM(price_usd) FILTER (WHERE type = ANY('{${PAID.join(",")}}')),0)::float AS gross,
         COALESCE(SUM(price_usd * COALESCE(takehome,0.7)) FILTER (WHERE type = ANY('{${PAID.join(",")}}')),0)::float AS net,
         COALESCE(SUM(-price_usd) FILTER (WHERE type='CANCELLATION' AND price_usd < 0),0)::float AS refunds
       FROM revenue_events WHERE ${prod} AND event_at > NOW() - INTERVAL '30 days'`),
    q(`SELECT
         COUNT(*) FILTER (WHERE subscription_status='active' AND subscription_plan='premium'
                           AND (subscription_ends_at IS NULL OR subscription_ends_at > NOW()))::int AS active,
         COUNT(*) FILTER (WHERE subscription_status='active' AND subscription_plan='premium'
                           AND subscription_ends_at > NOW())::int AS ending
       FROM users u
       WHERE NOT EXISTS (SELECT 1 FROM premium_whitelist w WHERE lower(w.email) = lower(u.email))`),
    q(`SELECT to_char(d,'MM-DD') AS day,
              COALESCE((SELECT SUM(price_usd)::float FROM revenue_events e WHERE ${prod} AND e.type = ANY('{${PAID.join(",")}}')
                         AND e.event_at >= d AND e.event_at < d + INTERVAL '1 day'),0) AS usd
       FROM generate_series(date_trunc('day', NOW()) - INTERVAL '29 days', date_trunc('day', NOW()), INTERVAL '1 day') d ORDER BY d`),
    q(`SELECT e.id, e.type, e.product_id, e.store, e.environment, e.price_usd::float AS price, e.applied, e.event_at, u.email
       FROM revenue_events e LEFT JOIN users u ON u.id = e.user_id ORDER BY e.event_at DESC LIMIT 25`),
    q(`SELECT COUNT(*)::int AS total, MAX(received_at) AS last_at,
              COUNT(*) FILTER (WHERE environment='SANDBOX')::int AS sandbox,
              COUNT(*) FILTER (WHERE applied='no_matching_user')::int AS unmatched
       FROM revenue_events`),
  ]);
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return {
    webhook: { total: health.total, lastAt: health.last_at, sandbox: health.sandbox, unmatched: health.unmatched,
               secretSet: !!process.env.REVENUECAT_WEBHOOK_SECRET, apiKeySet: !!process.env.REVENUECAT_SECRET_KEY },
    subscribers: { active: subs.active, ending: subs.ending },
    last30: { newSubs: c.new_subs, renewals: c.renewals, expirations: c.expirations, cancellations: c.cancellations,
              billingIssues: c.billing_issues, gross: r2(c.gross), net: r2(c.net - 0), refunds: r2(c.refunds) },
    daily, recent,
  };
}

/** Ask RevenueCat directly what a user has, and compare with our database. */
export async function checkUserWithRevenueCat(userId: string) {
  if (!process.env.REVENUECAT_SECRET_KEY) throw new Error("REVENUECAT_SECRET_KEY is not set on the server");
  const r = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${process.env.REVENUECAT_SECRET_KEY}`, "Content-Type": "application/json" },
  });
  if (!r.ok) throw new Error(`RevenueCat answered ${r.status}`);
  const sub = (await r.json())?.subscriber ?? {};
  const ents = sub.entitlements ?? {};
  const live = Object.entries(ents).filter(([, e]: any) => e.expires_date === null || new Date(e.expires_date) > new Date());
  const latest = live.map(([, e]: any) => (e.expires_date ? new Date(e.expires_date).getTime() : Infinity));
  const ends = latest.length ? (latest.includes(Infinity) ? null : new Date(Math.max(...latest))) : null;
  const u: any = await storage.getUser(userId);
  const dbPremium = u?.subscriptionStatus === "active" && u?.subscriptionPlan === "premium" &&
    (!u.subscriptionEndsAt || new Date(u.subscriptionEndsAt) > new Date());
  return {
    revenueCat: { premium: live.length > 0, entitlements: live.map(([k, e]: any) => ({ id: k, product: e.product_identifier, expires: e.expires_date })), ends },
    database: { status: u?.subscriptionStatus, plan: u?.subscriptionPlan, endsAt: u?.subscriptionEndsAt ?? null, premium: !!dbPremium },
    match: live.length > 0 === !!dbPremium,
  };
}

/** Make our database match RevenueCat for one user (used by the console's "Fix from RevenueCat" button). */
export async function resyncUserFromRevenueCat(userId: string) {
  const c = await checkUserWithRevenueCat(userId);
  if (c.revenueCat.premium) {
    await storage.updateUser(userId, { subscriptionStatus: "active", subscriptionPlan: "premium", subscriptionEndsAt: c.revenueCat.ends } as any);
  } else {
    await storage.updateUser(userId, { subscriptionStatus: "canceled", subscriptionPlan: "free", revenueCatEntitlements: {}, subscriptionEndsAt: new Date() } as any);
  }
  return checkUserWithRevenueCat(userId);
}
