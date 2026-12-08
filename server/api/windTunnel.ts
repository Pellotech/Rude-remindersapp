// Wind tunnel (creator → one user). Admin-only, behind the Developer Space lock.
// The logic lives in server/services/windTunnelService.ts.
import type { Express } from "express";
import { getAuthUserId, isAdmin, requireDevSession, isAuthenticated, ADMIN_EMAILS } from "./shared";
import { storage } from "../storage";
import {
  approveCreatorMessage,
  rejectCreatorMessage,
  cancelCreatorMessage,
  listCreatorMessages,
  lookupUser,
  sendCreatorMessage,
  type DeliverVia,
  type SenderRole,
  type TimeMode,
} from "../services/windTunnelService";

const VIA: DeliverVia[] = ["reminder", "email", "both"];
const MODES: TimeMode[] = ["now", "user_local", "my_time"];

/** The creator emails are owners; anyone else who ever gets in here is staff. */
async function roleOf(req: any): Promise<SenderRole> {
  const id = getAuthUserId(req);
  const user = id ? await storage.getUser(id) : undefined;
  return user?.email && ADMIN_EMAILS.includes(user.email.toLowerCase()) ? "owner" : "staff";
}

export function registerWindTunnelRoutes(app: Express) {
  const guard = [isAuthenticated, isAdmin, requireDevSession] as const;

  // Find a user by their 10-digit ID or email; also tells us their time zone and what time it is for them.
  app.get("/api/admin/wind-tunnel/lookup", ...guard, async (req: any, res) => {
    try {
      const q = String(req.query.q ?? "");
      const user = await lookupUser(q);
      if (!user) return res.status(404).json({ message: "No user with that ID or email." });
      res.json({ user });
    } catch (err) {
      console.error("[WindTunnel] lookup failed:", err);
      res.status(500).json({ message: "Lookup failed" });
    }
  });

  app.post("/api/admin/wind-tunnel/send", ...guard, async (req: any, res) => {
    try {
      const b = req.body ?? {};
      const subject = String(b.subject ?? "").trim();
      const body = String(b.body ?? "").trim();
      if (!b.userId || typeof b.userId !== "string") return res.status(400).json({ message: "Pick a user first." });
      if (!VIA.includes(b.via)) return res.status(400).json({ message: "Choose email, reminder or both." });
      if (!MODES.includes(b.timeMode)) return res.status(400).json({ message: "Choose when to send." });
      if (!subject || subject.length > 120) return res.status(400).json({ message: "Add a title (up to 120 characters)." });
      if (!body || body.length > 2000) return res.status(400).json({ message: "Add a message (up to 2000 characters)." });

      const sent = await sendCreatorMessage({
        userId: b.userId,
        via: b.via,
        subject,
        body,
        timeMode: b.timeMode,
        localDate: typeof b.localDate === "string" ? b.localDate : undefined,
        localTime: typeof b.localTime === "string" ? b.localTime : undefined,
        atIso: typeof b.atIso === "string" ? b.atIso : undefined,
        createdBy: String(getAuthUserId(req) ?? "admin"),
        role: await roleOf(req),
      });
      res.json({ sent });
    } catch (err: any) {
      // Errors we throw on purpose are plain-English; anything else stays vague for the page.
      const known = typeof err?.message === "string" && !/^(\w+Error|relation|column|connect)/i.test(err.message);
      console.error("[WindTunnel] send failed:", err);
      res.status(known ? 400 : 500).json({ message: known ? err.message : "Sending failed" });
    }
  });

  app.get("/api/admin/wind-tunnel/log", ...guard, async (_req: any, res) => {
    try {
      res.json({ messages: await listCreatorMessages(100) });
    } catch (err) {
      console.error("[WindTunnel] log failed:", err);
      res.status(500).json({ message: "Failed to load the log" });
    }
  });

  app.post("/api/admin/wind-tunnel/:id/approve", ...guard, async (req: any, res) => {
    try {
      if ((await roleOf(req)) !== "owner") return res.status(403).json({ message: "Only an owner can approve messages." });
      const ok = await approveCreatorMessage(String(req.params.id));
      if (!ok) return res.status(409).json({ message: "That message isn't waiting for approval." });
      res.json({ ok: true });
    } catch (err) {
      console.error("[WindTunnel] approve failed:", err);
      res.status(500).json({ message: "Approve failed" });
    }
  });

  app.post("/api/admin/wind-tunnel/:id/reject", ...guard, async (req: any, res) => {
    try {
      if ((await roleOf(req)) !== "owner") return res.status(403).json({ message: "Only an owner can reject messages." });
      const ok = await rejectCreatorMessage(String(req.params.id));
      if (!ok) return res.status(409).json({ message: "That message isn't waiting for approval." });
      res.json({ ok: true });
    } catch (err) {
      console.error("[WindTunnel] reject failed:", err);
      res.status(500).json({ message: "Reject failed" });
    }
  });

  app.post("/api/admin/wind-tunnel/:id/cancel", ...guard, async (req: any, res) => {
    try {
      const ok = await cancelCreatorMessage(String(req.params.id));
      if (!ok) return res.status(409).json({ message: "It has already gone out or was cancelled." });
      res.json({ ok: true });
    } catch (err) {
      console.error("[WindTunnel] cancel failed:", err);
      res.status(500).json({ message: "Cancel failed" });
    }
  });
}
