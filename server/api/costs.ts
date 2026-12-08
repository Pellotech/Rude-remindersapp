// Costs and safeguards for the admin side: what AI and storage are costing, and the AI off switch.
// The numbers and limits live in server/services/costGuard.ts.
import type { Express } from "express";
import { getAuthUserId, isAdmin, requireDevSession, isAuthenticated } from "./shared";
import { getCostSummary, setAiSwitch } from "../services/costGuard";

export function registerCostRoutes(app: Express) {
  const guard = [isAuthenticated, isAdmin, requireDevSession] as const;

  app.get("/api/admin/costs", ...guard, async (_req: any, res) => {
    try {
      res.json(await getCostSummary());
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
