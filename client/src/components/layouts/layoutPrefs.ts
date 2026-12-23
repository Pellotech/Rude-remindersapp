// Which home screen layout is showing (Main / Mini / Quick), and which one the app opens on.
//   rr_layout_last  – the layout used last (the app opens on it by default)
//   rr_layout_pin   – a pinned favourite ("" = open on the last one used)
// Pinning: long-press a tiny phone in the header, or Settings → Options → Open on.
export type HomeLayout = "main" | "mini" | "quick";
// Order of the three tiny phones and their names (Dec 22):
//   "mini"  = Main (the widget puzzle board) — first, the main page
//   "quick" = Quick — second
//   "main"  = Full page (the full widget deck) — third
// (The ids stay as they were so saved choices keep working.)
export const HOME_LAYOUTS: HomeLayout[] = ["mini", "quick", "main"];

const LAST_KEY = "rr_layout_last";
const PIN_KEY = "rr_layout_pin";
export const LAYOUT_PIN_EVENT = "rr-layout-pin-changed";

const isLayout = (v: unknown): v is HomeLayout => v === "main" || v === "mini" || v === "quick";

export function getPinnedLayout(): HomeLayout | null {
  try { const v = localStorage.getItem(PIN_KEY); return isLayout(v) ? v : null; } catch { return null; }
}
export function setPinnedLayout(v: HomeLayout | null) {
  try { localStorage.setItem(PIN_KEY, v ?? ""); } catch {}
  window.dispatchEvent(new CustomEvent(LAYOUT_PIN_EVENT, { detail: v }));
}
export function getLastLayout(): HomeLayout {
  try { const v = localStorage.getItem(LAST_KEY); return isLayout(v) ? v : "mini"; } catch { return "mini"; } // new users start on Main (the puzzle board)
}
export function setLastLayout(v: HomeLayout) {
  try { localStorage.setItem(LAST_KEY, v); } catch {}
}
/** The layout to open the app on: the pinned favourite, or else the last one used. */
export function startLayout(): HomeLayout {
  return getPinnedLayout() ?? getLastLayout();
}

// ── The chosen mode is shared by all three layouts and kept between visits ──
const MODE_KEY = "rr_current_mode";
export function getSavedMode(): number | null {
  try {
    const n = parseInt(localStorage.getItem(MODE_KEY) || "", 10);
    if (!(n >= 1 && n <= 5)) return null;
    // Rude Mode asks for the 2-second hold again on a fresh visit (unless always unlocked)
    // Rude Mode stays open 15 minutes after the hold, even if the app was closed; after that it asks again
    if (n === 5 && localStorage.getItem("rude_always_unlocked") !== "true" && !(Date.now() < Number(localStorage.getItem("rr_rude_open_until") || 0))) return 3;
    return n;
  } catch { return null; }
}
export function saveMode(n: number) {
  try { localStorage.setItem(MODE_KEY, String(n)); } catch {}
}
