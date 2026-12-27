// ─────────────────────────────────────────────────────────────────────────────
// The "wind tunnel": the creator sends a message to one user — as an email, as
// a personal reminder inside their account, or both.
//
// Delivery time can be:
//   now        – straight away
//   user_local – a wall-clock time in THE USER'S time zone (write it at 1 PM,
//                have it land at 6 PM their time). Uses the zone the user's
//                phone last reported (users.time_zone).
//   my_time    – an exact instant the admin page worked out from the admin's own clock
//
// A personal reminder is saved straight into the user's reminder list with the
// delivery time as its time. Their phone then schedules its own alert for it
// the next time the app opens (client/src/lib/notificationResync.ts), exactly
// like a reminder made by Siri. Emails go out from a once-a-minute check here.
// ─────────────────────────────────────────────────────────────────────────────
import fs from "fs";
import path from "path";
import { and, desc, eq, lte, sql } from "drizzle-orm";
import { db } from "../db";
import { creatorMessages, reminders, users, type CreatorMessage } from "@shared/schema";
import { sendMail } from "./mailer";
import { reminderService } from "./reminderService";
import { fromWall, getStoredZone, toWall, type Zone } from "../utils/userTime";
import { checkContent } from "./moderationService";
import { storage } from "../storage";

export type TimeMode = "now" | "user_local" | "my_time";
export type DeliverVia = "reminder" | "email" | "both";

const MAX_DAYS_AHEAD = 60;

// ── Staff safeguards ─────────────────────────────────────────────────────────
// Owners (the creator emails) can send anything. Staff messages are screened,
// limited per day, and (unless the owner turns it off) held for approval.
export type SenderRole = "owner" | "staff";

const LINK_ALLOW = (process.env.WIND_TUNNEL_LINK_ALLOW || "rudeboxreminders.com")
  .split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
const STAFF_DAILY_CAP = Number(process.env.WIND_TUNNEL_STAFF_DAILY_CAP) > 0 ? Number(process.env.WIND_TUNNEL_STAFF_DAILY_CAP) : 20;

/** What staff may not put in a message: contact details and links outside the allowed list. */
export function findBlockedContent(text: string): string | null {
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(text)) return "email addresses";
  for (const run of text.match(/\+?\d[\d\s().-]{7,}\d/g) ?? []) {
    if (run.replace(/\D/g, "").length >= 9) return "phone numbers or long ID numbers";
  }
  const links = text.match(/(?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|co|app|me|ly|gg|xyz|info|biz|ru|cn|tk|link|click|top|site|online|dev|ai)\b[^\s]*/gi) ?? [];
  for (const l of links) {
    const host = l.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#:]/)[0].toLowerCase();
    if (!LINK_ALLOW.some((d) => host === d || host.endsWith("." + d))) return "links to other sites";
  }
  return null;
}

/** Throws a plain-English Error when a staff message shouldn't go out. */
export async function screenStaffMessage(subject: string, body: string): Promise<void> {
  const text = `${subject}\n${body}`;
  const blocked = findBlockedContent(text);
  if (blocked) throw new Error(`Staff messages can't include ${blocked}.`);
  const mod = await checkContent(text);
  if (mod.flagged) throw new Error("That message was blocked by the content check. Reword it and try again.");
}

async function enforceStaffCap(staffId: string): Promise<void> {
  const r = await db.execute(sql`SELECT COUNT(*) AS c FROM creator_messages WHERE created_by = ${staffId} AND created_at >= now() - interval '24 hours'`);
  if (Number((r.rows[0] as any)?.c ?? 0) >= STAFF_DAILY_CAP) {
    throw new Error(`Daily send limit reached (${STAFF_DAILY_CAP}). Try again tomorrow.`);
  }
}

/** Staff messages wait for an owner unless the "wind_tunnel_approval" flag has been switched off. */
export async function approvalRequired(): Promise<boolean> {
  try {
    const flag = await storage.getFeatureFlag("wind_tunnel_approval");
    return flag ? flag.enabled : true;
  } catch {
    return true;
  }
}

/** Creates what the wind tunnel needs. Safe to run on every start. */
export async function ensureWindTunnelTables(): Promise<void> {
  try {
    await db.execute(sql`ALTER TABLE reminders ADD COLUMN IF NOT EXISTS from_creator boolean DEFAULT false`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS creator_messages (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        kind varchar(16) NOT NULL,
        user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        user_code varchar(10),
        to_email varchar,
        subject text NOT NULL,
        body text NOT NULL,
        deliver_at timestamp NOT NULL,
        time_mode varchar(16) NOT NULL,
        time_zone_used varchar(64),
        status varchar(16) NOT NULL DEFAULT 'scheduled',
        reminder_id varchar,
        error text,
        created_by varchar,
        created_at timestamp DEFAULT now(),
        sent_at timestamp
      )`);
    await db.execute(sql`ALTER TABLE creator_messages ADD COLUMN IF NOT EXISTS voice_url text`);
    await db.execute(sql`ALTER TABLE creator_messages ADD COLUMN IF NOT EXISTS sender_label text`);
    await db.execute(sql`ALTER TABLE creator_messages ADD COLUMN IF NOT EXISTS read_aloud boolean DEFAULT true`);
    await db.execute(sql`ALTER TABLE reminders ADD COLUMN IF NOT EXISTS creator_label text`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS creator_messages_due_idx ON creator_messages (status, deliver_at)`);
  } catch (err) {
    console.error("❌ Wind tunnel tables could not be ensured:", err instanceof Error ? err.message : err);
  }
}

function zoneLabel(zone: Zone): string | null {
  return zone === null ? null : String(zone);
}

/** "2026-12-06 18:30" — the user's wall clock right now. */
function localNowText(zone: Zone): string | null {
  if (zone === null) return null;
  return toWall(new Date(), zone).toISOString().slice(0, 16).replace("T", " ");
}

/** Finds a user by their 10-digit code or by email. */
export async function lookupUser(query: string) {
  const q = query.trim();
  if (!q) return null;
  const where = /^\d{10}$/.test(q) ? eq(users.userCode, q) : eq(sql`lower(${users.email})`, q.toLowerCase());
  const [u] = await db.select().from(users).where(where).limit(1);
  if (!u) return null;
  const zone = await getStoredZone(u.id);
  return {
    id: u.id,
    userCode: u.userCode ?? null,
    email: u.email,
    name: u.nickname || u.firstName || null,
    timeZone: zoneLabel(zone),
    localNow: localNowText(zone),
    language: u.language ?? "en",
  };
}

export interface SendInput {
  userId: string;
  via: DeliverVia;
  subject: string;   // email subject / reminder title
  body: string;
  timeMode: TimeMode;
  localDate?: string;   // YYYY-MM-DD  (user_local)
  localTime?: string;   // HH:mm       (user_local)
  atIso?: string;       // ISO instant (my_time)
  createdBy: string;
  role?: SenderRole;    // default owner
  voiceUrl?: string;    // a voice note (owner only); attached to the reminder
  senderLabel?: string; // the name/title the user sees as the sender (empty: "the Bold Box team")
  readAloud?: boolean;  // reminder: Reem reads it out loud when it pops up (default on)
}

/** Works out the real instant to deliver at. Throws a plain-English Error when it can't. */
export async function resolveDeliverAt(input: Pick<SendInput, "userId" | "timeMode" | "localDate" | "localTime" | "atIso">): Promise<{ at: Date; zoneUsed: string | null }> {
  const now = Date.now();
  let at: Date;
  let zoneUsed: string | null = null;

  if (input.timeMode === "now") {
    at = new Date(now);
  } else if (input.timeMode === "my_time") {
    at = new Date(String(input.atIso ?? ""));
    if (isNaN(at.getTime())) throw new Error("Pick a date and time.");
  } else if (input.timeMode === "user_local") {
    const zone = await getStoredZone(input.userId);
    if (zone === null) {
      throw new Error("This user's time zone isn't known yet. Ask them to open the app once, or use \"my time\" instead.");
    }
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.localDate ?? "");
    const t = /^(\d{2}):(\d{2})$/.exec(input.localTime ?? "");
    if (!d || !t) throw new Error("Pick a date and time.");
    const wall = new Date(Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2], 0));
    if (isNaN(wall.getTime())) throw new Error("That date or time isn't valid.");
    at = fromWall(wall, zone);
    zoneUsed = zoneLabel(zone);
  } else {
    throw new Error("Unknown time option.");
  }

  if (input.timeMode !== "now" && at.getTime() < now - 60_000) throw new Error("That time is already in the past.");
  if (at.getTime() > now + MAX_DAYS_AHEAD * 86_400_000) throw new Error(`Pick a time within the next ${MAX_DAYS_AHEAD} days.`);
  return { at, zoneUsed };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function emailHtml(greetingName: string | null, subject: string, body: string): string {
  const paras = escapeHtml(body).split(/\n{2,}/).map((p) => `<p style="color:#374151;font-size:16px;line-height:1.55;margin:0 0 14px;">${p.replace(/\n/g, "<br>")}</p>`).join("");
  return `
    <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:32px;">
      <h2 style="color:#1B2A5E;margin:0 0 18px;">${escapeHtml(subject)}</h2>
      ${greetingName ? `<p style="color:#374151;font-size:16px;margin:0 0 14px;">Hi ${escapeHtml(greetingName)},</p>` : ""}
      ${paras}
      <p style="color:#9CA3AF;font-size:12px;margin-top:28px;">Sent by Bold Box Reminders</p>
    </div>`;
}

async function deliverEmailRow(row: CreatorMessage): Promise<void> {
  try {
    const [u] = await db.select().from(users).where(eq(users.id, row.userId));
    if (!u?.email) throw new Error("User has no email address.");
    let attachments: { filename: string; content: Buffer }[] | undefined;
    if (row.voiceUrl) {
      const file = String(row.voiceUrl).split("/").pop() || "";
      if (!/^\d{13}-[0-9a-f]{16}\.(m4a|mp3|ogg|wav|aac|weba)$/i.test(file)) throw new Error("The voice note file name isn't valid.");
      try {
        attachments = [{ filename: `voice-note${file.slice(file.lastIndexOf("."))}`, content: await fs.promises.readFile(path.join(process.cwd(), "attached_assets", file)) }];
      } catch {
        throw new Error("The voice note file is no longer available.");
      }
    }
    await sendMail({
      to: u.email,
      subject: row.subject,
      html: emailHtml(u.nickname || u.firstName || null, row.subject, row.body + (attachments ? "\n\n(Voice note attached.)" : "")),
      text: row.body,
      attachments,
    });
    await db.update(creatorMessages).set({ status: "sent", sentAt: new Date(), error: null }).where(eq(creatorMessages.id, row.id));
    console.log(`[WindTunnel] email ${row.id} sent`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[WindTunnel] email ${row.id} failed:`, msg);
    await db.update(creatorMessages).set({ status: "failed", error: msg.slice(0, 500) }).where(eq(creatorMessages.id, row.id));
  }
}

/** Atomically takes a due email so two server copies can never both send it. */
async function claim(id: string): Promise<CreatorMessage | null> {
  const rows = await db
    .update(creatorMessages)
    .set({ status: "sending" })
    .where(and(eq(creatorMessages.id, id), eq(creatorMessages.status, "scheduled")))
    .returning();
  return rows[0] ?? null;
}

/** Creates the message(s). Returns the log rows that were written. */
export async function sendCreatorMessage(input: SendInput): Promise<CreatorMessage[]> {
  const [user] = await db.select().from(users).where(eq(users.id, input.userId));
  if (!user) throw new Error("User not found.");
  const { at, zoneUsed } = await resolveDeliverAt(input);

  let pending = false;
  if (input.role === "staff") {
    await screenStaffMessage(input.subject, input.senderLabel ? `${input.body}\n${input.senderLabel}` : input.body);
    await enforceStaffCap(input.createdBy);
    pending = await approvalRequired();
  }

  const base = {
    userId: user.id,
    userCode: user.userCode ?? null,
    toEmail: user.email,
    subject: input.subject,
    body: input.body,
    deliverAt: at,
    timeMode: input.timeMode,
    timeZoneUsed: zoneUsed,
    createdBy: input.createdBy,
    voiceUrl: input.voiceUrl ?? null,
    senderLabel: input.senderLabel ?? null,
    readAloud: input.readAloud !== false,
  };
  const written: CreatorMessage[] = [];

  if (input.via === "reminder" || input.via === "both") {
    // "Now" gets a minute's head start so the reminder is still in the future when it lands.
    const when = input.timeMode === "now" ? new Date(Date.now() + 60_000) : at;
    if (pending) {
      const [log] = await db.insert(creatorMessages).values({ ...base, kind: "reminder", deliverAt: when, status: "pending_approval" }).returning();
      written.push(log);
    } else {
      const [rem] = await db.insert(reminders).values({
        userId: user.id,
        title: input.subject,
        rudeMessage: input.body,
        originalMessage: input.body,
        rudenessLevel: 3,
        scheduledFor: when,
        attachments: input.voiceUrl ? [input.voiceUrl] : [],
        fromCreator: true,
        creatorLabel: input.senderLabel ?? null,
        browserNotification: true,
        voiceNotification: input.readAloud !== false,
        emailNotification: false,
      }).returning();
      const [log] = await db.insert(creatorMessages).values({ ...base, kind: "reminder", deliverAt: when, reminderId: rem.id }).returning();
      written.push(log);
      if (when.getTime() - Date.now() < 20 * 86_400_000) reminderService.scheduleReminder(rem);
    }
  }

  if (input.via === "email" || input.via === "both") {
    const [log] = await db.insert(creatorMessages).values({ ...base, kind: "email", ...(pending ? { status: "pending_approval" } : {}) }).returning();
    if (pending) {
      written.push(log);
    } else if (input.timeMode === "now") {
      const taken = await claim(log.id);
      if (taken) await deliverEmailRow(taken);
      const [fresh] = await db.select().from(creatorMessages).where(eq(creatorMessages.id, log.id));
      written.push(fresh ?? log);
    } else {
      written.push(log);
    }
  }
  return written;
}

/** Cancels something that hasn't gone out yet. */
export async function cancelCreatorMessage(id: string): Promise<boolean> {
  const rows = await db
    .update(creatorMessages)
    .set({ status: "cancelled" })
    .where(and(eq(creatorMessages.id, id), sql`${creatorMessages.status} IN ('scheduled', 'pending_approval')`))
    .returning();
  const row = rows[0];
  if (!row) return false;
  if (row.reminderId) {
    reminderService.unscheduleReminder(row.reminderId);
    await db.delete(reminders).where(and(eq(reminders.id, row.reminderId), eq(reminders.fromCreator, true), eq(reminders.completed, false)));
  }
  return true;
}

/** Owner approves a staff message that was held back; it then goes out as normal. */
export async function approveCreatorMessage(id: string): Promise<boolean> {
  const taken = await db
    .update(creatorMessages)
    .set({ status: "approving" })
    .where(and(eq(creatorMessages.id, id), eq(creatorMessages.status, "pending_approval")))
    .returning();
  const row = taken[0];
  if (!row) return false;
  try {
    const soonest = new Date(Date.now() + (row.kind === "reminder" ? 60_000 : 0));
    const deliverAt = row.deliverAt.getTime() < soonest.getTime() ? soonest : row.deliverAt;
    if (row.kind === "reminder") {
      const [rem] = await db.insert(reminders).values({
        userId: row.userId,
        title: row.subject,
        rudeMessage: row.body,
        originalMessage: row.body,
        rudenessLevel: 3,
        scheduledFor: deliverAt,
        fromCreator: true,
        creatorLabel: row.senderLabel ?? null,
        browserNotification: true,
        voiceNotification: row.readAloud !== false,
        emailNotification: false,
      }).returning();
      await db.update(creatorMessages).set({ status: "scheduled", reminderId: rem.id, deliverAt }).where(eq(creatorMessages.id, id));
      if (deliverAt.getTime() - Date.now() < 20 * 86_400_000) reminderService.scheduleReminder(rem);
    } else {
      await db.update(creatorMessages).set({ status: "scheduled", deliverAt }).where(eq(creatorMessages.id, id));
    }
    return true;
  } catch (err) {
    await db.update(creatorMessages).set({ status: "pending_approval" }).where(eq(creatorMessages.id, id));
    throw err;
  }
}

export async function rejectCreatorMessage(id: string): Promise<boolean> {
  const rows = await db
    .update(creatorMessages)
    .set({ status: "rejected" })
    .where(and(eq(creatorMessages.id, id), eq(creatorMessages.status, "pending_approval")))
    .returning();
  return rows.length > 0;
}

export async function listCreatorMessages(limit = 100) {
  const rows = await db
    .select({ m: creatorMessages, email: users.email })
    .from(creatorMessages)
    .leftJoin(users, eq(users.id, creatorMessages.userId))
    .orderBy(desc(creatorMessages.createdAt))
    .limit(limit);
  return rows.map((r) => ({ ...r.m, email: r.email ?? r.m.toEmail }));
}

/** Once a minute: send emails that have come due, and mark delivered reminders as sent. */
async function tick(): Promise<void> {
  try {
    const now = new Date();
    const due = await db
      .select({ id: creatorMessages.id })
      .from(creatorMessages)
      .where(and(eq(creatorMessages.kind, "email"), eq(creatorMessages.status, "scheduled"), lte(creatorMessages.deliverAt, now)))
      .limit(50);
    for (const { id } of due) {
      const row = await claim(id);
      if (row) await deliverEmailRow(row);
    }
    await db
      .update(creatorMessages)
      .set({ status: "sent", sentAt: now })
      .where(and(eq(creatorMessages.kind, "reminder"), eq(creatorMessages.status, "scheduled"), lte(creatorMessages.deliverAt, now)));
    // An email stuck in "sending" for 10+ minutes means the server restarted mid-send: let it be retried by hand.
    await db
      .update(creatorMessages)
      .set({ status: "failed", error: "Interrupted while sending (server restarted). Send it again if needed." })
      .where(and(eq(creatorMessages.status, "sending"), lte(creatorMessages.createdAt, new Date(now.getTime() - 10 * 60_000)), lte(creatorMessages.deliverAt, new Date(now.getTime() - 10 * 60_000))));
  } catch (err) {
    console.warn("[WindTunnel] check failed:", err instanceof Error ? err.message : err);
  }
}

export function startWindTunnelScheduler(): void {
  void tick();
  setInterval(tick, 60_000);
}
