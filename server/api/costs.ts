// Costs and safeguards for the admin side: what AI and storage are costing, and the AI off switch.
// The numbers and limits live in server/services/costGuard.ts.
import type { Express } from "express";
import { getAuthUserId, isAdmin, requireDevSession, isAuthenticated } from "./shared";
import { getCostSummary, setAiSwitch, limits } from "../services/costGuard";
import { FREE_MONTHLY_LIMIT, POST_TRIAL_FREE_MONTHLY_LIMIT, PREMIUM_MONTHLY_LIMIT } from "../utils/premiumCheck";

// Every cap in force, in plain words, for the console's "Limits in force" panel.
function capsList(aiUsd24h: number) {
  const l = limits();
  const staffCap = Number(process.env.WIND_TUNNEL_STAFF_DAILY_CAP) > 0 ? Number(process.env.WIND_TUNNEL_STAFF_DAILY_CAP) : 20;
  const code = "Change in the code (server/utils/premiumCheck.ts)";
  return [
    { group: "Reminders per month", label: "Free (during the free trial)", value: String(FREE_MONTHLY_LIMIT), change: code },
    { group: "Reminders per month", label: "Free (after the trial)", value: String(POST_TRIAL_FREE_MONTHLY_LIMIT), change: code },
    { group: "Reminders per month", label: "Premium", value: String(PREMIUM_MONTHLY_LIMIT), change: code },
    { group: "AI", label: "AI calls per user per day", value: String(l.aiDailyCapPerUser), change: "Railway variable AI_DAILY_CAP_PER_USER" },
    { group: "AI", label: "AI spend per day, whole app", value: `$${l.aiDailyBudgetUsd}`, used: `$${aiUsd24h.toFixed(2)} used in the last 24 hours`, change: "Railway variable AI_DAILY_BUDGET_USD" },
    { group: "Photos and video", label: "Storage per free user", value: `${l.uploadQuotaFreeMb} MB`, change: "Railway variable UPLOAD_QUOTA_FREE_MB" },
    { group: "Photos and video", label: "Storage per premium user", value: `${l.uploadQuotaPremiumMb} MB`, change: "Railway variable UPLOAD_QUOTA_PREMIUM_MB" },
    { group: "Photos and video", label: "Uploads per user per day", value: String(l.uploadsPerDay), change: "Railway variable UPLOADS_PER_DAY" },
    { group: "Wind tunnel", label: "Sends per staff member per day", value: String(staffCap), change: "Railway variable WIND_TUNNEL_STAFF_DAILY_CAP" },
  ];
}

export function registerCostRoutes(app: Express) {
  const guard = [isAuthenticated, isAdmin, requireDevSession] as const;

  app.get("/api/admin/costs", ...guard, async (_req: any, res) => {
    try {
      const summary: any = await getCostSummary();
      res.json({ ...summary, caps: capsList(Number(summary?.ai?.last24h?.usd ?? 0)) });
    } catch (err) {
      console.error("[Costs] summary failed:", err);
      res.status(500).json({ message: "Failed to load costs" });
    }
  });

  app.post("/api/admin/costs/ai-switch", ...guard, async (req: any, res) => {
    try {
      if (typeof req.body?.enabled !== "boolean") return res.status(400).json({ message: "enabled must be true or false" });
      await setAiSwitch(req.body.enabled, String(getAuthUserId(req) ?? "admin"));
      res.json({ ok: true, enabled: req.body.enabled });
    } catch (err) {
      console.error("[Costs] switch failed:", err);
      res.status(500).json({ message: "Could not change the AI switch" });
    }
  });
}
