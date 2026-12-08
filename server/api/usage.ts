// Usage analytics for the admin console. Built only from data the app already stores
// (reminders, ai_usage, upload_log) — no extra tracking.
import { pool } from "../db";

const n = (v: any) => Number(v ?? 0);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

export async function appUsage() {
  const q = async (sql: string, params: any[] = []) => (await pool.query(sql, params)).rows;
  const [[act], [tot], weekly, rudeness, voices, [lim]] = await Promise.all([
    q(`SELECT COUNT(DISTINCT user_id) FILTER (WHERE created_at > NOW() - INTERVAL '1 day')::int AS dau,
              COUNT(DISTINCT user_id) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::int AS wau,
              COUNT(DISTINCT user_id) FILTER (WHERE created_at > NOW() - INTERVAL '30 days')::int AS mau
       FROM reminders`),
    q(`SELECT (SELECT COUNT(*) FROM users)::int AS users,
              COUNT(*)::int AS reminders,
              COUNT(DISTINCT user_id)::int AS users_with_reminder,
              COUNT(*) FILTER (WHERE completed = TRUE)::int AS completed,
              COUNT(*) FILTER (WHERE hit_confirmed = TRUE)::int AS hits,
              COUNT(*) FILTER (WHERE COALESCE(is_multi_day, FALSE))::int AS multi_day,
              COUNT(*) FILTER (WHERE COALESCE(from_creator, FALSE))::int AS from_creator
       FROM reminders`),
    q(`SELECT to_char(w, 'YYYY-MM-DD') AS week,
              (SELECT COUNT(*)::int FROM reminders r WHERE r.created_at >= w AND r.created_at < w + INTERVAL '7 days') AS reminders,
              (SELECT COUNT(DISTINCT user_id)::int FROM reminders r WHERE r.created_at >= w AND r.created_at < w + INTERVAL '7 days') AS active_users
       FROM generate_series(date_trunc('week', NOW()) - INTERVAL '7 weeks', date_trunc('week', NOW()), INTERVAL '1 week') w ORDER BY w`),
    q(`SELECT rudeness_level AS level, COUNT(*)::int AS n FROM reminders GROUP BY rudeness_level ORDER BY rudeness_level`),
    q(`SELECT COALESCE(voice_character, 'default') AS voice, COUNT(*)::int AS n FROM reminders GROUP BY 1 ORDER BY n DESC LIMIT 8`),
    // Free users (not paying, not on the premium list) who made 15+ reminders this calendar month: the upgrade-pressure group.
    q(`SELECT COUNT(*)::int AS n FROM (
         SELECT r.user_id FROM reminders r JOIN users u ON u.id = r.user_id
         WHERE r.created_at >= date_trunc('month', NOW())
           AND NOT (u.subscription_status = 'active' AND u.subscription_plan = 'premium')
           AND NOT EXISTS (SELECT 1 FROM premium_whitelist w WHERE lower(w.email) = lower(u.email))
         GROUP BY r.user_id HAVING COUNT(*) >= 15) t`),
  ]);
  const users = n(tot.users), withR = n(tot.users_with_reminder);
  return {
    active: { dau: n(act.dau), wau: n(act.wau), mau: n(act.mau) },
    totals: {
      users, reminders: n(tot.reminders), usersWithReminder: withR,
      activationPct: pct(withR, users),
      completionPct: pct(n(tot.completed), n(tot.reminders)),
      hitPct: pct(n(tot.hits), n(tot.completed)),
      avgPerActiveUser: withR ? Math.round((n(tot.reminders) / withR) * 10) / 10 : 0,
      multiDay: n(tot.multi_day), fromCreator: n(tot.from_creator),
      freeAtLimit: n(lim.n),
    },
    weekly: weekly.map((r: any) => ({ week: r.week, reminders: n(r.reminders), activeUsers: n(r.active_users) })),
    rudeness: rudeness.map((r: any) => ({ level: n(r.level), n: n(r.n) })),
    voices: voices.map((r: any) => ({ voice: r.voice, n: n(r.n) })),
  };
}

export async function userUsage(userId: string) {
  const q = async (sql: string) => (await pool.query(sql, [userId])).rows;
  const [[s], weekly, [voice], [ai], [up]] = await Promise.all([
    q(`SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '30 days')::int AS last30,
              COUNT(*) FILTER (WHERE completed = TRUE)::int AS completed,
              COUNT(*) FILTER (WHERE hit_confirmed = TRUE)::int AS hits,
              ROUND(AVG(rudeness_level)::numeric, 1) AS avg_rudeness,
              COUNT(DISTINCT created_at::date) FILTER (WHERE created_at > NOW() - INTERVAL '30 days')::int AS active_days_30,
              MIN(created_at) AS first_at, MAX(created_at) AS last_at
       FROM reminders WHERE user_id = $1`),
    q(`SELECT to_char(w, 'YYYY-MM-DD') AS week,
              (SELECT COUNT(*)::int FROM reminders r WHERE r.user_id = $1 AND r.created_at >= w AND r.created_at < w + INTERVAL '7 days') AS n
       FROM generate_series(date_trunc('week', NOW()) - INTERVAL '7 weeks', date_trunc('week', NOW()), INTERVAL '1 week') w ORDER BY w`),
    q(`SELECT COALESCE(voice_character, 'default') AS voice FROM reminders WHERE user_id = $1 GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 1`),
    q(`SELECT COUNT(*)::int AS calls, COALESCE(SUM(est_cost_usd), 0) AS usd FROM ai_usage WHERE user_id = $1 AND created_at > NOW() - INTERVAL '30 days'`),
    q(`SELECT COUNT(*)::int AS files, COALESCE(SUM(bytes), 0) AS bytes FROM upload_log WHERE user_id = $1`),
  ]);
  const total = n(s?.total);
  return {
    total, last30: n(s?.last30), completionPct: pct(n(s?.completed), total), hits: n(s?.hits),
    avgRudeness: s?.avg_rudeness == null ? null : Number(s.avg_rudeness),
    activeDays30: n(s?.active_days_30), firstAt: s?.first_at ?? null, lastAt: s?.last_at ?? null,
    topVoice: voice?.voice ?? null,
    weekly: weekly.map((r: any) => ({ week: r.week, n: n(r.n) })),
    ai30: { calls: n(ai?.calls), usd: Math.round(n(ai?.usd) * 10000) / 10000 },
    uploads: { files: n(up?.files), mb: Math.round((n(up?.bytes) / 1048576) * 10) / 10 },
  };
}
