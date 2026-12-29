// Mode characters (owner only, behind the console passcode): read, save and try out Reem's five characters.
//   GET  /api/console/mode-characters        the saved characters (+ the built-in defaults)
//   PUT  /api/console/mode-characters        save all five
//   POST /api/console/mode-characters/try    { level, task, character } → what this (unsaved) character writes
import type { Express } from "express";
import { requireStaff, audit } from "./console";
import { getModeCharacters, saveModeCharacters, cleanCharacter, DEFAULT_CHARACTERS, savedAt } from "../services/modeCharacters";
import { DeepSeekService } from "../services/deepseekService";
import { getAuthUserId } from "./shared";

export function registerModeCharacterRoutes(app: Express) {
  app.get("/api/console/mode-characters", requireStaff("modechars"), async (_req, res) => {
    try { res.json({ characters: await getModeCharacters(), defaults: DEFAULT_CHARACTERS, savedAt: await savedAt() }); }
    catch (e) { console.error("[ModeCharacters] read failed:", e); res.status(500).json({ message: "Couldn't load the characters" }); }
  });

  app.put("/api/console/mode-characters", requireStaff("modechars"), async (req: any, res) => {
    try {
      const before = await getModeCharacters();
      const saved = await saveModeCharacters(req.body?.characters);
      const changed = (["1", "2", "3", "4", "5"] as const).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(saved[k]));
      await audit(req.staff, "modechars.save", changed.length ? `mode ${changed.join(", ")}` : "no change");
      res.json({ ok: true, characters: saved, savedAt: await savedAt() });
    } catch (e) { console.error("[ModeCharacters] save failed:", e); res.status(500).json({ message: "Couldn't save the characters" }); }
  });

  app.post("/api/console/mode-characters/try", requireStaff("modechars"), async (req: any, res) => {
    const level = Number(req.body?.level);
    const task = String(req.body?.task ?? "").trim().slice(0, 200);
    if (!(level >= 1 && level <= 5)) return res.status(400).json({ message: "Pick a mode" });
    if (!task) return res.status(400).json({ message: "Type a task to try" });
    let ai: DeepSeekService;
    try { ai = new DeepSeekService(); } catch { return res.status(503).json({ message: "The AI isn't set up on the server" }); }
    try {
      const character = cleanCharacter(req.body?.character, DEFAULT_CHARACTERS[String(level) as "1"]);
      const hour = new Date().getHours();
      const responses = await ai.generatePersonalizedResponses({
        task, category: "general", rudenessLevel: level, language: "en", character,
        userName: typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 40) : undefined,
        gender: req.body?.gender === "male" || req.body?.gender === "female" ? req.body.gender : undefined,
        genderSpecificReminders: req.body?.gender === "male" || req.body?.gender === "female",
        timeOfDay: hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening",
        userId: String(getAuthUserId(req) ?? ""),
      } as any, character.responses);
      res.json({ responses });
    } catch (e: any) { console.error("[ModeCharacters] try failed:", e); res.status(500).json({ message: e?.message || "The AI didn't answer" }); }
  });
}
