// Mode pictures: the five pictures above the mode wheel (one per mode) and how they look.
// The owner changes them in the console ("Mode pictures"); every app reads them from here.
//   GET  /api/mode-canvas              public: look settings + which modes have an uploaded picture
//   GET  /api/mode-pictures/:level     public: the uploaded picture (cached; the app adds ?v=<version>)
//   PUT  /api/console/mode-canvas      owner: save the look settings
//   POST /api/console/mode-pictures/:level   owner: upload a picture (raw image body)
//   DELETE /api/console/mode-pictures/:level owner: go back to the built-in picture
import express, { type Express } from "express";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { requireStaff } from "./console";

const SETTINGS_KEY = "mode_canvas";
const MAX_BYTES = 6 * 1024 * 1024;
const OK_TYPES = ["image/png", "image/jpeg", "image/webp"];

// Look settings, clamped so a bad value can't break the home screen
export interface ModeCanvasLook {
  height: number; zoom: number; y: number;
  solid: number; reach: number; topBottomFade: number; rectFade: boolean; fadeOut: boolean;
  blur: number; blurSides: number; blurTopBottom: number;
  tint: number; shadow: boolean;
}
export const DEFAULT_LOOK: ModeCanvasLook = {
  // the owner's chosen look (Dec 25)
  height: 176, zoom: 100, y: 0, solid: 92, reach: 100, topBottomFade: 2, rectFade: true, fadeOut: true,
  blur: 2, blurSides: 7, blurTopBottom: 5, tint: 31, shadow: true,
};
const num = (v: any, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };
function cleanLook(v: any): ModeCanvasLook {
  const d = DEFAULT_LOOK; v = v || {};
  return {
    height: num(v.height, 80, 320, d.height), zoom: num(v.zoom, 50, 200, d.zoom), y: num(v.y, -80, 80, d.y),
    solid: num(v.solid, 0, 100, d.solid), reach: num(v.reach, 20, 100, d.reach), topBottomFade: num(v.topBottomFade, 0, 50, d.topBottomFade),
    rectFade: !!v.rectFade, fadeOut: v.fadeOut === undefined ? d.fadeOut : !!v.fadeOut,
    blur: num(v.blur, 0, 40, d.blur), blurSides: num(v.blurSides, 0, 120, d.blurSides), blurTopBottom: num(v.blurTopBottom, 0, 120, d.blurTopBottom),
    tint: num(v.tint, 0, 80, d.tint), shadow: v.shadow === undefined ? d.shadow : !!v.shadow,
  };
}
/** Saved per mode: { all: look } or { "1": look, … "5": look } */
function cleanSettings(v: any): Record<string, ModeCanvasLook> {
  const out: Record<string, ModeCanvasLook> = {};
  if (v && typeof v === "object") for (const k of ["all", "1", "2", "3", "4", "5"]) if (v[k]) out[k] = cleanLook(v[k]);
  if (!Object.keys(out).length) out.all = { ...DEFAULT_LOOK };
  return out;
}

export async function ensureModePictureTables(): Promise<void> {
  try {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS mode_pictures (
      level integer PRIMARY KEY, mime varchar(40) NOT NULL, data bytea NOT NULL, updated_at timestamp DEFAULT now())`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS app_settings (
      key varchar(64) PRIMARY KEY, value jsonb NOT NULL, updated_at timestamp DEFAULT now())`);
  } catch (e) {
    console.error("[ModePictures] table setup failed:", e);
  }
}

export function registerModePictureRoutes(app: Express) {
  app.get("/api/mode-canvas", async (_req, res) => {
    try {
      const s: any = await db.execute(sql`SELECT value FROM app_settings WHERE key = ${SETTINGS_KEY}`);
      const p: any = await db.execute(sql`SELECT level, extract(epoch from updated_at)::bigint AS v FROM mode_pictures`);
      const pictures: Record<string, number> = {};
      for (const r of p.rows || []) pictures[String(r.level)] = Number(r.v);
      res.set("Cache-Control", "no-cache");
      res.json({ settings: cleanSettings(s.rows?.[0]?.value), pictures });
    } catch (e) {
      console.error("[ModePictures] read failed:", e);
      res.json({ settings: { all: DEFAULT_LOOK }, pictures: {} });
    }
  });

  app.get("/api/mode-pictures/:level", async (req, res) => {
    const level = Number(req.params.level);
    if (!(level >= 1 && level <= 5)) return res.status(404).end();
    try {
      const r: any = await db.execute(sql`SELECT mime, data FROM mode_pictures WHERE level = ${level}`);
      const row = r.rows?.[0];
      if (!row) return res.status(404).end();
      res.set("Content-Type", row.mime);
      res.set("Cache-Control", "public, max-age=31536000, immutable"); // the app asks with ?v=<version>
      res.send(row.data);
    } catch (e) {
      console.error("[ModePictures] picture read failed:", e);
      res.status(500).end();
    }
  });

  app.put("/api/console/mode-canvas", requireStaff("modepics"), async (req: any, res) => {
    try {
      const value = cleanSettings(req.body?.settings);
      await db.execute(sql`INSERT INTO app_settings (key, value, updated_at) VALUES (${SETTINGS_KEY}, ${JSON.stringify(value)}::jsonb, now())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`);
      res.json({ ok: true, settings: value });
    } catch (e) {
      console.error("[ModePictures] save settings failed:", e);
      res.status(500).json({ message: "Couldn't save the settings" });
    }
  });

  app.post("/api/console/mode-pictures/:level", requireStaff("modepics"),
    express.raw({ type: () => true, limit: MAX_BYTES }), async (req: any, res) => {
      const level = Number(req.params.level);
      const mime = String(req.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!(level >= 1 && level <= 5)) return res.status(400).json({ message: "Mode must be 1 to 5" });
      if (!OK_TYPES.includes(mime)) return res.status(400).json({ message: "Use a PNG, JPEG or WebP picture" });
      const buf: Buffer = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 100) return res.status(400).json({ message: "No picture received" });
      try {
        await db.execute(sql`INSERT INTO mode_pictures (level, mime, data, updated_at) VALUES (${level}, ${mime}, ${buf}, now())
          ON CONFLICT (level) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, updated_at = now()`);
        res.json({ ok: true });
      } catch (e) {
        console.error("[ModePictures] upload failed:", e);
        res.status(500).json({ message: "Couldn't save the picture" });
      }
    });

  app.delete("/api/console/mode-pictures/:level", requireStaff("modepics"), async (req: any, res) => {
    const level = Number(req.params.level);
    try {
      await db.execute(sql`DELETE FROM mode_pictures WHERE level = ${level}`);
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ message: "Couldn't remove the picture" });
    }
  });
}
