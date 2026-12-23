// How a reminder pops up: the normal card, or the newspaper front page.
// DEV ONLY for now (admin accounts in lib/admin.ts); not in the 1.3.0 release.
// Kept on this phone only: reminder id → "newspaper". No server change while it's a dev test.
export type PopupStyle = "popup" | "newspaper";
const KEY = "rr_popup_style_map";

function readMap(): Record<string, PopupStyle> {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; }
}
export function getPopupStyle(id: string | number | undefined | null): PopupStyle {
  if (id == null) return "popup";
  return readMap()[String(id)] === "newspaper" ? "newspaper" : "popup";
}
export function setPopupStyle(ids: (string | number)[], style: PopupStyle) {
  const m = readMap();
  for (const id of ids) { if (style === "newspaper") m[String(id)] = "newspaper"; else delete m[String(id)]; }
  const keys = Object.keys(m);
  if (keys.length > 300) for (const k of keys.slice(0, keys.length - 300)) delete m[k]; // keep it small
  try { localStorage.setItem(KEY, JSON.stringify(m)); } catch {}
}

// Past-tense headline: "Call mom" → "Local hero called mom". English only for now.
const PAST: Record<string, string> = {
  call: "called", go: "went", take: "took", buy: "bought", pay: "paid", do: "did", get: "got", make: "made",
  eat: "ate", drink: "drank", write: "wrote", send: "sent", run: "ran", see: "saw", meet: "met", feed: "fed",
  find: "found", bring: "brought", read: "read", drive: "drove", sleep: "slept", put: "put", hit: "hit",
  give: "gave", leave: "left", tell: "told", think: "thought", swim: "swam", ring: "rang", sell: "sold",
  stop: "stopped", plan: "planned", drop: "dropped", shop: "shopped", text: "texted", study: "studied", try: "tried",
  have: "had", be: "was", feel: "felt", keep: "kept", lose: "lost", say: "said", sit: "sat", spend: "spent",
  stand: "stood", teach: "taught", win: "won", hold: "held", hear: "heard", fly: "flew", forget: "forgot",
  begin: "began", build: "built", catch: "caught", choose: "chose", come: "came", cut: "cut", draw: "drew",
  fall: "fell", fight: "fought", grow: "grew", hide: "hid", know: "knew", lead: "led", lend: "lent", let: "let",
  light: "lit", mean: "meant", quit: "quit", ride: "rode", rise: "rose", set: "set", shake: "shook", shut: "shut",
  sing: "sang", speak: "spoke", steal: "stole", stick: "stuck", throw: "threw", understand: "understood",
  wake: "woke", wear: "wore", hug: "hugged", jog: "jogged", plug: "plugged", mop: "mopped", nap: "napped",
};
export function newsHeadline(title: string): string {
  const t = (title || "").trim().replace(/^(to|remember to|remind me to|don't forget to)\s+/i, "");
  if (!t) return "Local hero gets it done";
  const words = t.split(/\s+/);
  const v = words[0].toLowerCase();
  const past = PAST[v] ?? (v.endsWith("e") ? v + "d" : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + "ied" : v + "ed");
  return `Local hero ${past} ${words.slice(1).join(" ")}`.trim();
}
