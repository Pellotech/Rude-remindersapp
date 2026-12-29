// Admin console API (/api/console/*): staff roles, audit log, dashboard, users.
// Separate from the mobile app. Owners = ADMIN_EMAILS; everyone else needs an active row in `staff`.
import type { Express } from "express";
import { pool } from "../db";
import { storage } from "../storage";
import { listLines, validateLine, ensureLineTables, MAX_LINE } from "../services/lineLibrary";
import { moderationService } from "../services/moderationService";
import { smartResponseService } from "../services/smartResponseService";
import { revenueSummary, checkUserWithRevenueCat, resyncUserFromRevenueCat, ensureRevenueTables } from "../services/revenue";
import { appUsage, userUsage } from "./usage";
import { getAuthUserId, isAuthenticated, ADMIN_EMAILS } from "./shared";

export type StaffRole = "owner" | "admin" | "support" | "viewer";
export const ROLES: StaffRole[] = ["owner", "admin", "support", "viewer"];

// What each role may do. Owner can do everything.
export type Perm =
  | "dashboard" | "users.read" | "users.write" | "premium" | "wind"
  | "costs" | "flags" | "staff" | "audit" | "apppages" | "usage" | "revenue"
  | "modepics" // mode pictures above the wheel: owners only
  | "modechars"; // Reem's five mode characters for the AI: owners only
const PERMS: Record<StaffRole, Perm[]> = {
  owner: ["dashboard", "users.read", "users.write", "premium", "wind", "costs", "flags", "staff", "audit", "apppages", "usage", "revenue", "modepics", "modechars"],
  admin: ["dashboard", "users.read", "users.write", "premium", "wind", "costs", "flags", "audit", "apppages", "usage", "revenue"],
  support: ["dashboard", "users.read", "users.write"],
  viewer: ["dashboard", "users.read", "costs", "usage"],
};
export const permsFor = (role: StaffRole) => PERMS[role];

let ready: Promise<void> | null = null;
export function ensureConsoleTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS staff (
          email TEXT PRIMARY KEY,
          role TEXT NOT NULL DEFAULT 'viewer',
          active BOOLEAN NOT NULL DEFAULT TRUE,
          added_by TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS audit_log (
          id BIGSERIAL PRIMARY KEY,
          actor_email TEXT NOT NULL,
          actor_role TEXT,
          action TEXT NOT NULL,
          target TEXT,
          detail TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
      await pool.query(`CREATE INDEX IF NOT EXISTS audit_log_created ON audit_log(created_at DESC)`);
      await ensureRevenueTables();
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

export async function audit(actor: { email: string; role: string }, action: string, target?: string, detail?: string) {
  try {
    await ensureConsoleTables();
    await pool.query(
      `INSERT INTO audit_log (actor_email, actor_role, action, target, detail) VALUES ($1,$2,$3,$4,$5)`,
      [actor.email, actor.role, action, target ?? null, detail ?? null],
    );
  } catch (e) { console.error("[Console] audit write failed:", e); }
}

async function resolveStaff(userId: string): Promise<{ email: string; role: StaffRole } | null> {
  const user = await storage.getUser(userId);
  const email = user?.email?.toLowerCase();
  if (!email) return null;
  if (ADMIN_EMAILS.includes(email)) return { email, role: "owner" };
  await ensureConsoleTables();
  const r = await pool.query(`SELECT role FROM staff WHERE email = $1 AND active = TRUE`, [email]);
  if (!r.rows[0]) return null;
  const role = r.rows[0].role as StaffRole;
  return ROLES.includes(role) ? { email, role } : null;
}

// Guard: signed in + is staff + role allows `perm`. Puts req.staff = { email, role }.
export const requireStaff = (perm?: Perm) => async (req: any, res: any, next: any) => {
  try {
    const userId = getAuthUserId(req);
    if (!userId) return res.status(401).json({ message: "Not signed in" });
    const s = await resolveStaff(userId);
    if (!s) return res.status(403).json({ message: "Not staff" });
    if (perm && !PERMS[s.role].includes(perm)) return res.status(403).json({ message: "Your role can't do that" });
    // Owners must also have an unlocked passcode session (same as Dev Space).
    if (s.role === "owner") {
      const { checkDevSession } = await import("../devSpace");
      const { ok } = await checkDevSession(userId, req.get("x-dev-session") || undefined, true);
      if (!ok) return res.status(401).json({ message: "Console is locked", code: "DEV_LOCKED" });
    }
    req.staff = s;
    next();
  } catch (e) {
    console.error("[Console] guard failed:", e);
    res.status(500).json({ message: "Access check failed" });
  }
};

const num = (v: any) => Number(v ?? 0);

export function registerConsoleRoutes(app: Express) {
  // Who am I + what can I see (needs sign-in only, so the page can show the right gate)
  app.get("/api/console/me", isAuthenticated, async (req: any, res) => {
    try {
      const s = await resolveStaff(getAuthUserId(req) as string);
      if (!s) return res.status(403).json({ message: "Not staff" });
      res.json({ email: s.email, role: s.role, perms: PERMS[s.role], needsPasscode: s.role === "owner" });
    } catch (e) { res.status(500).json({ message: "Failed" }); }
  });

  app.get("/api/console/dashboard", isAuthenticated, requireStaff("dashboard"), async (_req, res) => {
    try {
      const q = async (sql: string) => (await pool.query(sql)).rows;
      const [[t], signups, [rem], [wl]] = await Promise.all([
        q(`SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::int AS week,
             COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 day')::int AS today,
             COUNT(*) FILTER (WHERE subscription_status = 'active' AND subscription_plan = 'premium')::int AS paid,
             COUNT(*) FILTER (WHERE COALESCE(email_verified, TRUE) = FALSE)::int AS unverified
           FROM users`),
        q(`SELECT to_char(d::date, 'YYYY-MM-DD') AS day,
             (SELECT COUNT(*)::int FROM users u WHERE u.created_at::date = d::date) AS n
           FROM generate_series(NOW() - INTERVAL '13 days', NOW(), INTERVAL '1 day') d ORDER BY d`),
        q(`SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 day')::int AS today,
             COUNT(*) FILTER (WHERE completed = TRUE)::int AS completed
           FROM reminders`),
        q(`SELECT COUNT(*)::int AS n FROM premium_whitelist`),
      ]);
      const attention: { level: "warn" | "info"; text: string }[] = [];
      if (num(t.unverified) > 0) attention.push({ level: "info", text: `${t.unverified} account(s) haven't verified their email` });
      res.json({
        users: { total: num(t.total), today: num(t.today), week: num(t.week), paid: num(t.paid), unverified: num(t.unverified), whitelisted: num(wl.n) },
        reminders: { total: num(rem.total), today: num(rem.today), completed: num(rem.completed) },
        signups: signups.map((r: any) => ({ day: r.day, n: num(r.n) })),
        attention,
      });
    } catch (e) { console.error("[Console] dashboard", e); res.status(500).json({ message: "Failed to load dashboard" }); }
  });

  // Users: search + paging
  app.get("/api/console/users", isAuthenticated, requireStaff("users.read"), async (req, res) => {
    try {
      const search = String(req.query.q ?? "").trim().toLowerCase();
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
      const offset = Math.max(0, Number(req.query.offset) || 0);
      const like = `%${search}%`;
      const rows = (await pool.query(
        `SELECT u.id, u.email, u.first_name, u.last_name, u.user_code, u.subscription_status, u.subscription_plan,
                u.email_verified, u.country, u.created_at,
                EXISTS (SELECT 1 FROM premium_whitelist w WHERE lower(w.email) = lower(u.email)) AS whitelisted,
                (SELECT COUNT(*)::int FROM reminders r WHERE r.user_id = u.id) AS reminder_count
         FROM users u
         WHERE $1 = '' OR lower(u.email) LIKE $2 OR lower(COALESCE(u.first_name,'')||' '||COALESCE(u.last_name,'')) LIKE $2 OR u.user_code = $1
         ORDER BY u.created_at DESC NULLS LAST LIMIT $3 OFFSET $4`,
        [search, like, limit, offset],
      )).rows;
      const total = num((await pool.query(
        `SELECT COUNT(*) AS n FROM users u WHERE $1 = '' OR lower(u.email) LIKE $2 OR lower(COALESCE(u.first_name,'')||' '||COALESCE(u.last_name,'')) LIKE $2 OR u.user_code = $1`,
        [search, like],
      )).rows[0].n);
      res.json({ total, rows });
    } catch (e) { console.error("[Console] users", e); res.status(500).json({ message: "Failed to load users" }); }
  });

  app.get("/api/console/users/:id", isAuthenticated, requireStaff("users.read"), async (req, res) => {
    try {
      const u = (await pool.query(
        `SELECT id, email, first_name, last_name, nickname, user_code, language, time_zone, country, age, gender,
                subscription_status, subscription_plan, subscription_ends_at, email_verified, created_at, updated_at
         FROM users WHERE id = $1`, [req.params.id])).rows[0];
      if (!u) return res.status(404).json({ message: "User not found" });
      const wl = (await pool.query(`SELECT 1 FROM premium_whitelist WHERE lower(email) = lower($1)`, [u.email])).rowCount! > 0;
      const reminders = (await pool.query(
        `SELECT id, title, rudeness_level, scheduled_for, completed, from_creator, created_at
         FROM reminders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, [u.id])).rows;
      const usage = PERMS[(req as any).staff.role as StaffRole].includes("usage") ? await userUsage(u.id) : null;
      res.json({ user: u, whitelisted: wl, reminders, usage });
    } catch (e) { console.error("[Console] user", e); res.status(500).json({ message: "Failed to load user" }); }
  });

  app.get("/api/console/revenue", isAuthenticated, requireStaff("revenue"), async (_req, res) => {
    try { res.json(await revenueSummary()); }
    catch (e) { console.error("[Console] revenue", e); res.status(500).json({ message: "Failed to load revenue" }); }
  });

  // Look a user up by email or id and compare our database with RevenueCat's live answer.
  app.get("/api/console/revenue/check", isAuthenticated, requireStaff("revenue"), async (req, res) => {
    try {
      const q = String(req.query.q || "").trim();
      if (!q) return res.status(400).json({ message: "Enter an email or user id" });
      const row = (await pool.query(`SELECT id, email FROM users WHERE id = $1 OR lower(email) = lower($1) LIMIT 1`, [q])).rows[0];
      if (!row) return res.status(404).json({ message: "No user with that email or id" });
      res.json({ user: row, ...(await checkUserWithRevenueCat(row.id)) });
    } catch (e: any) { res.status(502).json({ message: e.message || "Check failed" }); }
  });

  app.post("/api/console/revenue/resync", isAuthenticated, requireStaff("revenue"), async (req: any, res) => {
    try {
      const id = String(req.body?.userId || "");
      if (!id) return res.status(400).json({ message: "userId required" });
      const out = await resyncUserFromRevenueCat(id);
      await audit(req.staff, "revenue.resync", id, `premium now: ${out.database.premium}`);
      res.json(out);
    } catch (e: any) { res.status(502).json({ message: e.message || "Resync failed" }); }
  });

  app.get("/api/console/usage", isAuthenticated, requireStaff("usage"), async (_req, res) => {
    try { res.json(await appUsage()); }
    catch (e) { console.error("[Console] usage", e); res.status(500).json({ message: "Failed to load usage" }); }
  });

  // ── Reminder Lab: the creator's intro / landing line library + live tester ──
  app.get("/api/console/lines", isAuthenticated, requireStaff("apppages"), async (req, res) => {
    try { res.json({ max: MAX_LINE, rows: await listLines(req.query as any) }); }
    catch (e) { console.error("[Console] lines", e); res.status(500).json({ message: "Failed to load lines" }); }
  });

  // Add one line, or many at once ({ texts: [...] }, one per line in the form)
  app.post("/api/console/lines", isAuthenticated, requireStaff("apppages"), async (req: any, res) => {
    try {
      await ensureLineTables();
      const texts: string[] = Array.isArray(req.body?.texts) ? req.body.texts : [req.body?.text];
      if (texts.length > 100) return res.status(400).json({ message: "Add up to 100 lines at a time" });
      let added = 0; const skipped: string[] = [];
      for (const raw of texts) {
        const v = validateLine({ ...req.body, text: raw });
        if (!v.ok) { if (String(raw ?? "").trim()) skipped.push(`"${String(raw).slice(0, 40)}": ${v.message}`); continue; }
        const mod = await moderationService.checkContent(v.value.text);
        if (mod.flagged) { skipped.push(`"${v.value.text.slice(0, 40)}": blocked by the content check`); continue; }
        await pool.query(
          `INSERT INTO message_lines (tier, level, kind, text, created_by) VALUES ($1,$2,$3,$4,$5)`,
          [v.value.tier, v.value.level, v.value.kind, v.value.text, req.staff.email],
        );
        added++;
      }
      if (added) await audit(req.staff, "lines.add", `${added} line(s)`, `${req.body?.kind}/${req.body?.tier}/level ${req.body?.level ?? "any"}`);
      if (!added && skipped.length) return res.status(400).json({ message: skipped.join("; ") });
      res.json({ success: true, added, skipped });
    } catch (e) { console.error("[Console] add lines", e); res.status(500).json({ message: "Failed to add lines" }); }
  });

  app.patch("/api/console/lines/:id", isAuthenticated, requireStaff("apppages"), async (req: any, res) => {
    try {
      await ensureLineTables();
      const cur = (await pool.query(`SELECT * FROM message_lines WHERE id = $1`, [req.params.id])).rows[0];
      if (!cur) return res.status(404).json({ message: "Line not found" });
      const v = validateLine({ tier: req.body?.tier ?? cur.tier, level: "level" in (req.body ?? {}) ? req.body.level : cur.level, kind: req.body?.kind ?? cur.kind, text: req.body?.text ?? cur.text });
      if (!v.ok) return res.status(400).json({ message: v.message });
      if (v.value.text !== cur.text) {
        const mod = await moderationService.checkContent(v.value.text);
        if (mod.flagged) return res.status(400).json({ message: "Blocked by the content check" });
      }
      const active = typeof req.body?.active === "boolean" ? req.body.active : cur.active;
      await pool.query(`UPDATE message_lines SET tier=$1, level=$2, kind=$3, text=$4, active=$5 WHERE id=$6`,
        [v.value.tier, v.value.level, v.value.kind, v.value.text, active, req.params.id]);
      await audit(req.staff, "lines.edit", req.params.id, active !== cur.active ? (active ? "turned on" : "turned off") : "edited");
      res.json({ success: true });
    } catch (e) { console.error("[Console] edit line", e); res.status(500).json({ message: "Failed to update line" }); }
  });

  app.delete("/api/console/lines/:id", isAuthenticated, requireStaff("apppages"), async (req: any, res) => {
    try {
      await ensureLineTables();
      const r = await pool.query(`DELETE FROM message_lines WHERE id = $1 RETURNING text`, [req.params.id]);
      if (r.rowCount) await audit(req.staff, "lines.delete", req.params.id, String(r.rows[0].text).slice(0, 80));
      res.json({ success: true });
    } catch (e) { res.status(500).json({ message: "Failed to delete line" }); }
  });

  // Try it: what would a Free / Premium user get for this task? Nothing is saved.
  app.post("/api/console/lab/preview", isAuthenticated, requireStaff("apppages"), async (req: any, res) => {
    try {
      const task = String(req.body?.task ?? "").trim().slice(0, 200);
      const level = Number(req.body?.level) || 3;
      const tier = req.body?.tier === "premium" ? "premium" : "free";
      if (task.length < 2) return res.status(400).json({ message: "Type a task first" });
      if (!(level >= 1 && level <= 5)) return res.status(400).json({ message: "Level must be 1 to 5" });
      res.json(await smartResponseService.previewForLab(task, level, tier, getAuthUserId(req) as string));
    } catch (e: any) {
      console.error("[Console] lab preview", e);
      res.status(500).json({ message: e?.message?.includes("paused") ? "AI is switched off (see AI & costs)" : (e?.message || "Preview failed") });
    }
  });

  // Staff management (owner only)
  app.get("/api/console/staff", isAuthenticated, requireStaff("staff"), async (_req, res) => {
    const rows = (await pool.query(`SELECT email, role, active, added_by, created_at FROM staff ORDER BY created_at`)).rows;
    res.json({ owners: ADMIN_EMAILS, staff: rows });
  });

  app.post("/api/console/staff", isAuthenticated, requireStaff("staff"), async (req: any, res) => {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const role = String(req.body?.role ?? "") as StaffRole;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Enter a valid email" });
    if (!["admin", "support", "viewer"].includes(role)) return res.status(400).json({ message: "Role must be admin, support or viewer" });
    if (ADMIN_EMAILS.includes(email)) return res.status(400).json({ message: "That's already an owner" });
    await pool.query(
      `INSERT INTO staff (email, role, active, added_by) VALUES ($1,$2,TRUE,$3)
       ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role, active = TRUE`,
      [email, role, req.staff.email],
    );
    await audit(req.staff, "staff.add", email, `role=${role}`);
    res.json({ success: true });
  });

  app.delete("/api/console/staff", isAuthenticated, requireStaff("staff"), async (req: any, res) => {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    if (!email) return res.status(400).json({ message: "Email is required" });
    await pool.query(`UPDATE staff SET active = FALSE WHERE email = $1`, [email]);
    await audit(req.staff, "staff.remove", email);
    res.json({ success: true });
  });

  app.get("/api/console/audit", isAuthenticated, requireStaff("audit"), async (req, res) => {
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
    const rows = (await pool.query(
      `SELECT id, actor_email, actor_role, action, target, detail, created_at FROM audit_log ORDER BY created_at DESC LIMIT $1`, [limit])).rows;
    res.json({ rows });
  });
}
