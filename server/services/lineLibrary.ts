// The creator's library of intro / landing lines, managed in the admin console (Reminder Lab).
//   Free users:    lines are picked at random and wrapped around the stock message.
//   Premium users: lines are given to the AI as style examples (it writes its own, never copies).
// A line may contain {task}, which is replaced with the user's task text.
import { pool } from "../db";

export type LineTier = "free" | "premium" | "both";
export type LineKind = "intro" | "landing";
export interface Line { id: string; tier: LineTier; level: number | null; kind: LineKind; text: string; active: boolean; created_by: string | null; created_at: string }

let ready: Promise<void> | null = null;
export function ensureLineTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS message_lines (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          tier text NOT NULL DEFAULT 'both',
          level integer,
          kind text NOT NULL DEFAULT 'intro',
          text text NOT NULL,
          active boolean NOT NULL DEFAULT TRUE,
          created_by text,
          created_at timestamptz NOT NULL DEFAULT NOW()
        )`);
      await pool.query(`CREATE INDEX IF NOT EXISTS message_lines_pick ON message_lines (active, kind, level)`);
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

export const MAX_LINE = 240;
const TIERS = ["free", "premium", "both"];
const KINDS = ["intro", "landing"];

export function validateLine(input: { tier?: any; level?: any; kind?: any; text?: any }): { ok: true; value: { tier: LineTier; level: number | null; kind: LineKind; text: string } } | { ok: false; message: string } {
  const text = String(input.text ?? "").replace(/\s+/g, " ").trim();
  if (text.length < 3) return { ok: false, message: "Line is too short" };
  if (text.length > MAX_LINE) return { ok: false, message: `Keep each line under ${MAX_LINE} characters` };
  if (!TIERS.includes(input.tier)) return { ok: false, message: "Pick Free, Premium or Both" };
  if (!KINDS.includes(input.kind)) return { ok: false, message: "Pick Intro or Landing" };
  const level = input.level === null || input.level === undefined || input.level === "" || input.level === "any" ? null : Number(input.level);
  if (level !== null && !(Number.isInteger(level) && level >= 1 && level <= 5)) return { ok: false, message: "Level must be 1 to 5 or Any" };
  return { ok: true, value: { tier: input.tier, level, kind: input.kind, text } };
}

export async function listLines(f: { tier?: string; level?: string; kind?: string; q?: string } = {}): Promise<Line[]> {
  await ensureLineTables();
  const where: string[] = []; const p: any[] = [];
  if (f.tier && TIERS.includes(f.tier)) { p.push(f.tier); where.push(`tier = $${p.length}`); }
  if (f.kind && KINDS.includes(f.kind)) { p.push(f.kind); where.push(`kind = $${p.length}`); }
  if (f.level === "any") where.push(`level IS NULL`);
  else if (f.level && /^[1-5]$/.test(f.level)) { p.push(Number(f.level)); where.push(`level = $${p.length}`); }
  if (f.q) { p.push(`%${f.q.toLowerCase()}%`); where.push(`lower(text) LIKE $${p.length}`); }
  const r = await pool.query(`SELECT * FROM message_lines ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT 500`, p);
  return r.rows as Line[];
}

const fill = (t: string, task: string) => t.replace(/\{task\}/gi, task);

/** Active lines for one audience at one level (level-specific lines plus "any level" lines). Never throws. */
async function activeFor(audience: "free" | "premium", level: number, kind?: LineKind): Promise<Line[]> {
  try {
    await ensureLineTables();
    const r = await pool.query(
      `SELECT * FROM message_lines WHERE active = TRUE AND tier IN ($1, 'both') AND (level IS NULL OR level = $2) ${kind ? "AND kind = $3" : ""}`,
      kind ? [audience, level, kind] : [audience, level],
    );
    return r.rows as Line[];
  } catch (e) { console.error("[Lines] load failed:", e); return []; }
}

const pick = <T,>(a: T[]): T | undefined => a[Math.floor(Math.random() * a.length)];

/**
 * Free users: dress the stock messages with library lines.
 * Messages alternate: with an intro, with a landing, with both, untouched, so the stock text still shows up.
 * An intro that contains {task} is used as a whole message on its own.
 */
export async function decorateForFree(messages: string[], level: number, task: string): Promise<string[]> {
  const [intros, landings] = await Promise.all([activeFor("free", level, "intro"), activeFor("free", level, "landing")]);
  if (!intros.length && !landings.length) return messages;
  return messages.map((m, i) => {
    const mode = i % 4; // 0 intro, 1 landing, 2 both, 3 untouched
    const intro = mode === 0 || mode === 2 ? pick(intros) : undefined;
    const landing = mode === 1 || mode === 2 ? pick(landings) : undefined;
    if (intro && /\{task\}/i.test(intro.text)) return landing ? `${fill(intro.text, task)} ${fill(landing.text, task)}` : fill(intro.text, task);
    return [intro && fill(intro.text, task), m, landing && fill(landing.text, task)].filter(Boolean).join(" ");
  });
}

/** Premium users: a few of the creator's lines, handed to the AI as examples of the voice. */
export async function examplesForPremium(level: number, task: string, n = 6): Promise<string[]> {
  const all = await activeFor("premium", level);
  return all.sort(() => Math.random() - 0.5).slice(0, n).map((l) => fill(l.text, task));
}
