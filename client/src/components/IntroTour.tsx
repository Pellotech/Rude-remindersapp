import { useState, useEffect, useRef } from "react";
import { previewAs } from "@/lib/previewMode";
import { createPortal } from "react-dom";
import { ArrowRight, X, Volume2, VolumeX } from "lucide-react";
import { palette, appColor } from "@/lib/theme";
import { useNotificationContext } from "@/components/NotificationProvider";
import { RUDENESS_COLORS, REEL_ORDER } from "@/components/RudenessSlider";

/**
 * IntroTour — Reem takes over the REAL Main (puzzle) screen and talks you through it out loud
 * (ElevenLabs voice "Reem voice on point", clips in client/public/audio/tour/en/01–12.mp3).
 * He opens the real pieces, spins the real wheel, types into the real box and flips the real date book,
 * then shows the Quick screen, the screen switcher and the two Bank tabs.
 *
 * Older notes: Reem takes over the REAL Main page. He walks in from the side, the rest of the screen
 * dims, and he scrolls the real widgets, types into the real box, flips the real date book and moves
 * the real slider. Touches are blocked while he talks. At the end the real reminder pop-up shows a pretend
 * reminder (nothing is saved), and everything he touched is put back.
 *
 * It finds the parts of the screen by data-tour="…" markers (ReminderForm.tsx, BookDatePicker.tsx).
 * This version covers the Main page; Reminder Bank, Stats Bank and Settings stops come next.
 */
const POSE = (f: string) => `/rudy/${f}_transparent.png`;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const q = (sel: string) => document.querySelector(sel) as HTMLElement | null;

const CAT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 64 64"><rect width="64" height="64" fill="#F5EDE0"/>' +
  '<polygon points="16,26 18,10 28,20" fill="#E0A458"/><polygon points="48,26 46,10 36,20" fill="#E0A458"/><ellipse cx="32" cy="30" rx="17" ry="15" fill="#E0A458"/>' +
  '<ellipse cx="25.5" cy="28" rx="3" ry="3.6" fill="#fff"/><ellipse cx="38.5" cy="28" rx="3" ry="3.6" fill="#fff"/>' +
  '<ellipse cx="25.5" cy="28.5" rx="1.3" ry="2.6" fill="#111827"/><ellipse cx="38.5" cy="28.5" rx="1.3" ry="2.6" fill="#111827"/>' +
  '<polygon points="30,34 34,34 32,37" fill="#C53B3B"/><line x1="14" y1="33" x2="24" y2="35" stroke="#111827"/><line x1="50" y1="33" x2="40" y2="35" stroke="#111827"/>' +
  '<path d="M12 52 h40 l-5 8 h-30 z" fill="#B8904F"/><ellipse cx="32" cy="52" rx="20" ry="3" fill="#6B3410"/></svg>';
const CAT_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(CAT_SVG)}`;
const REMINDER_TEXT = "Buy food for your cat";
const CAT_LINE = "Your cat Mittens has been staring at this empty bowl for 40 minutes. I know pet food ain't cheap, but the price of snuggles is going up as we speak. You better hurry.";

// ── driving the real screen ───────────────────────────────────────────────────
function setInputValue(el: HTMLInputElement, v: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  set.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
const titleInput = () => q('[data-tour="title"] input') as HTMLInputElement | null;
const thumb = () => q('[data-tour="slider"] [role="slider"]');
const sliderLevel = () => Number(thumb()?.getAttribute("aria-valuenow") || 3);
async function moveSlider(to: number) {
  const t = thumb();
  if (!t) return;
  t.focus();
  for (let i = 0; i < 6 && sliderLevel() !== to; i++) {
    const at = (REEL_ORDER as readonly number[]).indexOf(sliderLevel()), want = (REEL_ORDER as readonly number[]).indexOf(to);
    t.dispatchEvent(new KeyboardEvent("keydown", { key: at < want ? "ArrowRight" : "ArrowLeft", bubbles: true }));
    await sleep(380);
  }
  t.blur();
}
async function typeReminder() {
  const el = titleInput();
  if (!el) return;
  setInputValue(el, "");
  for (let n = 1; n <= REMINDER_TEXT.length; n++) { setInputValue(el, REMINDER_TEXT.slice(0, n)); await sleep(70); }
}
// tap the Evening quick pick (or the last one still ahead today) inside `scope`
function tapEvening(scope: string) {
  const picks = Array.from(document.querySelectorAll(`${scope} .rr-qp-pick:not([disabled])`)) as HTMLElement[];
  (picks[picks.length - 1])?.click();
}
async function pickDate() {
  if (q('.rr-week-sel')) return; // already picked
  await sleep(1800);                                                     // "Tap a day in the week strip…"
  q('[data-tour="week-2"]')?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 0 }));
  q('[data-tour="week-2"]')?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: 0 })); // tomorrow: the book flips
  await sleep(1900);                                                     // "…Double-tap it, or hold it, to stamp it."
  window.dispatchEvent(new CustomEvent("rr-book-hold-demo", { detail: 2 })); // the hold ring fills, then the stamp lands
  await sleep(2600);                                                     // "Stamp a few days if you like."
  window.dispatchEvent(new CustomEvent("rr-book-hold-demo", { detail: 4 }));
  await sleep(1600);
  // the time: as Reem says "tap a time underneath" (the spotlight has moved down to the picks), tap Evening
  await sleep(1900); // "…Morning, Lunch, After work or Evening" — tap Evening
  tapEvening('[data-tour="date"]');
}
const deckIndexOf = (el: Element) => {
  const c = el.closest(".rolodex-card");
  return c ? Array.from(document.querySelectorAll(".rolodex-card")).indexOf(c) : -1;
};

type Step = {
  line: string; pose: string; voice: number; at?: "above" | "below"; target?: string;
  /** the spotlight moves along these [selector, from ms] while the step runs */
  targets?: [string, number][];
  act?: () => Promise<void> | void; next?: string; ask?: boolean; spanDown?: boolean;
  /** the Main piece whose window this step opens (other windows are closed first) */
  win?: "mode" | "remind" | "when" | "extras";
  /** the pretend reminder pops up; Reem only talks (no bubble) */
  popup?: boolean;
};

// ── the voice ──
const VOICE_SRC = (n: number) => `/audio/tour/en/${String(n).padStart(2, "0")}.mp3`;
const MUTE_KEY = "rr_tour_muted";
const readMuted = () => { try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; } };

// ── Main (puzzle) pieces: open one window, close the open one (Done keeps what Reem did) ──
const openWindow = () => q('[data-tour^="win-"][style*="display: flex"]');
const closeWindow = async () => { const w = openWindow(); if (w) { (w.querySelector(".rr-mini-done") as HTMLElement | null)?.click(); await sleep(350); } };
const openPiece = async (id: string) => {
  if (openWindow()?.getAttribute("data-tour") === `win-${id}`) return;
  await closeWindow();
  q(`[data-tour="piece-${id}"]`)?.click();
  await sleep(450);
};

// The other two screens: Quick stays up for its step; the switcher step flashes Quick and the Full page
let peekToken = 0;
const peek = (v: "main" | "quick" | null) => window.dispatchEvent(new CustomEvent("rr-tour-peek", { detail: v }));
const showQuick = async () => {
  ++peekToken; peek("quick");
  await sleep(4300); // "…and a quick pick for the time" — tap one on the Quick card
  tapEvening('[data-tour="quick-card"]');
  await sleep(2900); // "Double-tap or hold more days…" — hold Saturday: its ring fills, then it joins the set
  window.dispatchEvent(new CustomEvent("rr-quick-hold-demo", { detail: 2 }));
};
const showLayouts = async () => {
  const me = ++peekToken;
  await sleep(2600); // "Main is the puzzle…"
  for (const [v, ms] of [["quick", 2200], ["main", 2600]] as const) {
    if (me !== peekToken) return;
    peek(v);
    await sleep(ms);
  }
  if (me === peekToken) peek(null);
};
const STEPS: Step[] = [
  { voice: 1, pose: "Rudy_confident_arms_crossed",
    line: "Hey, I'm Reem. Welcome to Bold Box Reminders. Give me one minute and I'll show you around. Hands off, though… I've got this." },
  { voice: 2, pose: "Rudy_leaning", at: "below", target: ".rr-mini-board",
    line: "This is your Main screen. Four pieces make one reminder. Fill them in, lock it in, done." },
  { voice: 3, pose: "Rudy_relaxing_leaning", at: "above", win: "mode", target: '[data-tour="win-mode"]', act: () => moveSlider(4),
    line: "First, my mode. Spin the wheel to pick how I talk to you, from sweet Sympathy all the way to Bold. Keep spinning left and you'll find Rude Mode. You've been warned." },
  { voice: 4, pose: "Rudy_standing_arms_crossed_sideways", at: "above", win: "remind", target: '[data-tour="win-remind"]', act: typeReminder,
    line: "Next, tell me what you need a nudge about. Keep it short. Two sentences, tops." },
  { voice: 5, pose: "Rudy_leaning", at: "above", win: "when", act: pickDate,
    // the whole window, then the week strip (tap, then hold-to-stamp two days), then down to the quick picks
    targets: [['[data-tour="win-when"]', 0], ['[data-tour="win-when"] .rr-week', 1500], ['[data-tour="win-when"] .rr-qp', 9600]],
    line: "Tap a day in the week strip and the book flips there. Double-tap it, or hold it, to stamp it. Stamp a few days if you like. Then pick a time underneath: Morning, Lunch, After work or Evening. Or nudge it with plus and minus, 30 minutes at a time." },
  { voice: 6, pose: "Rudy_sitting_bench", at: "above", win: "extras", target: '[data-tour="win-extras"]',
    line: "Extras is where voice, photos and quotes live. Add a photo and I'll show it to you when it's time." },
  { voice: 7, pose: "Rudy_thumbs_up_smile", at: "above", target: '[data-tour="create"]', next: "Lock it in",
    line: "Then hit Lock it in. Go on, I'll wait. Not for long." },
  { voice: 8, pose: "Rudy_smirk_content", popup: true,
    line: "That's me, showing up right on time. Your reminder, your picture, and a little push from me. Later, you tell me if you got it done. Be honest." },
  { voice: 9, pose: "Rudy_leaning", at: "above", act: showQuick, // Reem moves above whatever is lit, so he never covers it
    targets: [['[data-tour="quick-card"]', 0], ['[data-tour="quick-card"] .rr-qp', 3600], ['[data-tour="quick-card"] .rr-day-chips', 6900], ['[data-tour="quick-timer"]', 10600]],
    line: "In a hurry? This is the Quick screen. Mode, words, a day, and a quick pick for the time, all on one card. Double-tap or hold more days to repeat it. And down here is Quick Reminder: ten seconds to thirty minutes, no date needed. Go ahead, give it a go." },
  { voice: 10, pose: "Rudy_leaning", at: "above", target: '[data-tour="layouts"]', act: showLayouts,
    line: "Up top are your three screens. Main is the puzzle, Quick is the fast lane, and the Full page has everything spread out. Switch any time, and press and hold one to make it your favourite." },
  { voice: 11, pose: "Rudy_relaxing_leaning", at: "below", target: '[data-tour="tabs"]',
    line: "Reminder Bank keeps every reminder you've set. Stats Bank shows how you're really doing." },
  { voice: 12, pose: "Rudy_idle_smile", ask: true,
    line: "We help you do the stuff you want to do, and the stuff you don't. Want me to show you Settings too?" },
];
// where the spotlight is right now (some steps move it partway through)
const targetOf = (s: Step, ms: number) => {
  if (!s.targets) return s.target;
  let sel = s.targets[0][0];
  for (const [t, from] of s.targets) if (ms >= from) sel = t;
  return sel;
};

interface IntroTourProps { isOpen: boolean; onClose: () => void; onSettings?: () => void }

export function IntroTour({ isOpen, onClose, onSettings }: IntroTourProps) {
  const [step, setStep] = useState(0);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [popH, setPopH] = useState(150);
  const scrolledTo = useRef<string | null>(null);
  const [hole, setHole] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  // slide the highlight between steps, but not while the page itself is moving (it would trail behind)
  const [glide, setGlide] = useState(true);
  // Reem's stage, same as the side Reem: he walks in, talks, and walks back out
  const [stage, setStage] = useState<"walkIn" | "talking" | "walkOut">("walkIn");
  const saved = useRef<{ title: string; level: number } | null>(null);
  const [muted, setMuted] = useState(readMuted);
  const audio = useRef<HTMLAudioElement | null>(null);
  const stepStart = useRef(0);
  const notif = useNotificationContext() as any;

  // ── start / finish: take over, then put everything back ──
  useEffect(() => {
    if (!isOpen) return;
    (window as any).__rrTour = true;
    window.dispatchEvent(new CustomEvent("rr-tour-start")); // free users: the banner ad steps aside so it can't cover Next
    setStep(0); setStage("walkIn");
    saved.current = { title: titleInput()?.value || "", level: sliderLevel() };
    window.scrollTo({ top: 0 });
    const t = setTimeout(() => setStage("talking"), 700);
    return () => {
      clearTimeout(t);
      audio.current?.pause();
      void closeWindow();
      const s = saved.current;
      const el = titleInput();
      if (el && s) setInputValue(el, s.title);
      window.dispatchEvent(new CustomEvent("rr-book-clear"));
      if (s) void moveSlider(s.level);
      window.scrollTo({ top: 0, behavior: "smooth" });
      setTimeout(() => { (window as any).__rrTour = false; window.dispatchEvent(new CustomEvent("rr-tour-end")); }, 2500);
    };
  }, [isOpen]);

  // ── each step: move the real deck to its widget, then do the action ──
  useEffect(() => {
    if (!isOpen) return;
    let stop = false;
    const s = STEPS[step];
    stepStart.current = Date.now();
    scrolledTo.current = null;
    (async () => {
      if (s.popup) {
        await closeWindow();
        notif?.showNotification?.({
          id: "__tour__", title: REMINDER_TEXT, originalMessage: REMINDER_TEXT, rudeMessage: CAT_LINE, responses: [],
          rudenessLevel: 4, attachments: [CAT_URI], scheduledFor: new Date(Date.now() + 86400000).toISOString(),
          voiceCharacter: "default", hitConfirmed: false, hitAt: null, motivationalQuote: null, completed: false,
        } as any);
        return;
      }
      if (s.win) await openPiece(s.win); else await closeWindow();
      const sel = targetOf(s, 0);
      const el = sel ? q(sel) : null;
      if (el) { const k = deckIndexOf(el); if (k >= 0) window.dispatchEvent(new CustomEvent("rr-deck-go", { detail: k })); }
      await sleep(s.win ? 350 : 800);
      if (!stop) await s.act?.();
    })();
    return () => { stop = true; peekToken++; peek(null); if (s.popup) notif?.closeNotification?.(); };
  }, [isOpen, step]);

  // ── follow the real element with the spotlight ──
  useEffect(() => {
    if (!isOpen) return;
    let raf = 0;
    let prevEl: Element | null = null;
    let prevTop = 0;
    const tick = () => {
      const sel = targetOf(STEPS[step], Date.now() - stepStart.current);
      const el = sel ? q(sel) : null;
      const r = el ? el.getBoundingClientRect() : null;
      if (popRef.current) { const h = popRef.current.offsetHeight; setPopH((p) => (Math.abs(p - h) > 2 ? h : p)); }
      // a target below the fold (or under Back / Next) is scrolled into the middle of the screen, once
      if (r && el && sel && scrolledTo.current !== sel && (r.bottom > window.innerHeight - 110 || r.top < 60)) {
        scrolledTo.current = sel;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      if (r && el) {
        const moving = el === prevEl && Math.abs(r.top - prevTop) > 1.5;
        setGlide(!moving);
        prevTop = r.top;
      }
      prevEl = el;
      setHole((prev) => {
        if (!r || r.width < 4) return prev === null ? prev : null;
        const nx = STEPS[step].spanDown
          ? { x: 8, y: r.top - 8, w: window.innerWidth - 16, h: Math.max(r.height + 16, window.innerHeight - r.top - 90) }
          : { x: r.left - 8, y: r.top - 8, w: r.width + 16, h: r.height + 16 };
        return prev && Math.abs(prev.x - nx.x) < 0.5 && Math.abs(prev.y - nx.y) < 0.5 && Math.abs(prev.w - nx.w) < 0.5 && Math.abs(prev.h - nx.h) < 0.5 ? prev : nx;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, step]);

  // ── Reem's voice: each step plays its clip once he's talking (stops on Next / Back / Cancel) ──
  useEffect(() => {
    if (!isOpen || stage !== "talking" || muted) { audio.current?.pause(); return; }
    const a = new Audio(VOICE_SRC(STEPS[step].voice));
    audio.current?.pause();
    audio.current = a;
    a.play().catch(() => {}); // a phone that blocks it plays it on the next tap (see onPointerDown below)
    return () => { a.pause(); };
  }, [isOpen, step, stage, muted]);
  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    try { localStorage.setItem(MUTE_KEY, m ? "1" : "0"); } catch {}
  };
  const retryVoice = () => { const a = audio.current; if (a && a.paused && !muted && a.currentTime === 0) a.play().catch(() => {}); };

  if (!isOpen || typeof document === "undefined") return null;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  // walk out like the side Reem (flipped, same speed), then really close
  const finish = (after?: () => void) => { setStage("walkOut"); setTimeout(() => { onClose(); after?.(); }, 550); };
  const next = () => {
    if (last) finish();
    else setStep(step + 1);
  };
  const back = () => { if (step > 0) setStep(step - 1); };

  const edge = RUDENESS_COLORS[sliderLevel()] || appColor("reemCardEdge");
  // Where Reem stands: beside the thing he's describing (above or below it), or the usual top-left spot
  const FIG = popH; // Reem + his bubble, measured
  const vh = window.innerHeight;
  let popTop: number | undefined;
  if (hole && s.at) {
    const below = hole.y + hole.h + 8;
    const above = hole.y - FIG - 8;
    if (s.at === "below" && below + FIG < vh - 96) popTop = below;
    else if (above > 70) popTop = above;
    else if (below + FIG < vh - 96) popTop = below;
  }
  const primary: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, fontSize: 15, fontWeight: 700, color: appColor("tourButtonText"), background: appColor("tourButton"), border: "none", borderRadius: 10, padding: "10px 22px" };
  const ghost: React.CSSProperties = { fontSize: 15, color: appColor("tourGhostText"), background: appColor("tourGhost"), border: `1.5px solid ${appColor("tourGhostBorder")}`, borderRadius: 10, padding: "9px 18px" };

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 100000, touchAction: "none", userSelect: "none", pointerEvents: "auto" }} aria-label="Reem's tour" onPointerDown={retryVoice}>
      <style>{`@keyframes rudyEntrance{from{opacity:0;transform:translateY(14px) scale(.95)}to{opacity:1;transform:none}}`}</style>

      {/* dim everything except the part Reem is talking about; touches stop here */}
      {s.popup ? null : hole ? (
        <div style={{ position: "fixed", left: hole.x, top: hole.y, width: hole.w, height: hole.h, borderRadius: 18, border: `2px solid ${palette.gold}`, boxShadow: "0 0 0 100vmax rgba(0,0,0,.62)", transition: glide ? "all .35s ease" : "none", pointerEvents: "none" }} />
      ) : (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.62)", pointerEvents: "none" }} />
      )}
      <div style={{ position: "fixed", inset: 0 }} />

      {/* top: progress and Cancel tour */}
      <div style={{ position: "fixed", left: 0, right: 0, top: 0, padding: "calc(env(safe-area-inset-top) + 8px) 16px 0", display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 2 }}>
        <div style={{ display: "flex", gap: 5 }}>
          {STEPS.map((_, i) => (
            <div key={i} style={{ height: 6, width: i === step ? 22 : 8, borderRadius: 3, background: i === step ? palette.gold : i < step ? palette.green : "rgba(255,255,255,.45)", transition: "all .25s" }} />
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button onClick={toggleMute} aria-label={muted ? "Turn Reem's voice on" : "Mute Reem"} style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 34, height: 30, color: appColor("tourCancelText"), background: appColor("tourCancel"), border: "none", borderRadius: 14 }}>
          {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
        <button onClick={() => finish()} aria-label="Cancel tour" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 14, color: appColor("tourCancelText"), background: appColor("tourCancel"), border: "none", borderRadius: 14, padding: "6px 12px" }}>
          Cancel tour <X size={16} />
        </button>
        </div>
      </div>

      {/* Reem: the same walk-in, figure and speech bubble as the side Reem (see .reem-pop in index.css) */}
      <div ref={popRef} className={`reem-pop reem-pop-${stage}`} dir="ltr" style={{ pointerEvents: "none", ...(popTop !== undefined && stage === "talking" ? { top: popTop } : {}), transition: "top .55s cubic-bezier(.3,.8,.3,1)" }}>
        <img
          src={stage === "talking" ? POSE(s.pose) : POSE("Rudy_walking")}
          alt="Reem"
          className={`reem-pop-figure${stage === "walkOut" ? " reem-pop-flip" : ""}`}
          draggable={false}
        />
        {stage === "talking" && (
          <div className="reem-pop-bubble" style={{ borderColor: edge, cursor: "default" }} role="status">
            <span className="reem-pop-tail" style={{ borderRightColor: edge }} />
            <span className="reem-pop-tail-inner" />
            <p className="reem-pop-line">{s.line}</p>
          </div>
        )}
      </div>

      {/* Back / Next, down where the thumb is */}
      <div style={{ position: "fixed", left: 16, right: 16, bottom: "calc(env(safe-area-inset-bottom) + 18px)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {s.ask ? (
          <>
            <button onClick={() => finish()} style={ghost}>Maybe later</button>
            <button onClick={() => finish(onSettings)} style={primary}>Show me Settings <ArrowRight size={16} /></button>
          </>
        ) : (
          <>
            <button onClick={back} style={{ ...ghost, visibility: step > 0 && stage === "talking" ? "visible" : "hidden" }}>Back</button>
            <button onClick={next} style={primary}>{s.next || "Next"} <ArrowRight size={16} /></button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

// Hook to manage intro tour state — shows the popup for the first `maxShows` visits
export function useIntroTour(opts?: { storageKey?: string; maxShows?: number }) {
  const storageKey = opts?.storageKey ?? 'introTourShownCount';
  const maxShows = opts?.maxShows ?? 1;
  const [showIntro, setShowIntro] = useState(false);

  useEffect(() => {
    // Backwards compat: migrate the legacy boolean flag for the main intro tour
    if (storageKey === 'introTourShownCount') {
      const legacy = localStorage.getItem('hasSeenIntroTour');
      if (legacy === 'true' && !localStorage.getItem(storageKey)) {
        localStorage.setItem(storageKey, String(maxShows));
      }
    }
    const count = parseInt(localStorage.getItem(storageKey) || '0', 10);
    if (count < maxShows && !previewAs()) { // never starts by itself inside the console's device preview
      const timer = setTimeout(() => setShowIntro(true), 1000);
      return () => clearTimeout(timer);
    }
  }, [storageKey, maxShows]);

  const closeIntro = () => {
    setShowIntro(false);
    const count = parseInt(localStorage.getItem(storageKey) || '0', 10);
    localStorage.setItem(storageKey, String(count + 1));
  };

  const showIntroManually = () => {
    setShowIntro(true);
  };

  return {
    showIntro,
    closeIntro,
    showIntroManually
  };
}
