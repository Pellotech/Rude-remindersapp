import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, X } from "lucide-react";
import { palette, appColor } from "@/lib/theme";
import { useNotificationContext } from "@/components/NotificationProvider";
import { RUDENESS_COLORS, REEL_ORDER } from "@/components/RudenessSlider";

/**
 * IntroTour — Reem takes over the REAL Main page. He walks in from the side, the rest of the screen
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
async function pickDate() {
  if (q('[data-tour="book-clear"]:not([disabled])')) return; // already picked
  q('[data-tour="book-next"]')?.click();
  await sleep(900);
  q('[data-tour="book-select"]')?.click();
  await sleep(900);
  const hours = Array.from(document.querySelectorAll('[data-tour="date"] [data-hour]:not([disabled])')) as HTMLElement[];
  (hours[Math.min(2, hours.length - 1)])?.click();
}
const deckIndexOf = (el: Element) => {
  const c = el.closest(".rolodex-card");
  return c ? Array.from(document.querySelectorAll(".rolodex-card")).indexOf(c) : -1;
};

type Step = { line: string; pose: string; at?: "above" | "below"; target?: string; act?: () => Promise<void> | void; next?: string; ask?: boolean; spanDown?: boolean };

// The three home screens: flash Mini and Quick for a moment, then back to Main (the rest of the tour uses Main)
let peekToken = 0;
const peek = (v: "mini" | "quick" | null) => window.dispatchEvent(new CustomEvent("rr-tour-peek", { detail: v }));
const showLayouts = async () => {
  const me = ++peekToken;
  for (const v of ["mini", "quick"] as const) {
    if (me !== peekToken) return;
    peek(v);
    await sleep(1800);
  }
  if (me === peekToken) peek(null);
};
const STEPS: Step[] = [
  { pose: "Rudy_confident_arms_crossed", line: "Hi, I'm Reem, and I'm so glad you're here. Give me a minute and I'll show you around. Hands off, though. I've got this." },
  { pose: "Rudy_leaning", target: '[data-tour="layouts"]', spanDown: true, act: showLayouts,
    line: "Three ways to make a reminder: Quick, Mini and the full Main page. Tap a little phone up top to switch any time." },
  { pose: "Rudy_relaxing_leaning", at: "below", target: '[data-tour="slider"]', act: () => moveSlider(4),
    line: "Spin this to pick my mode. Sympathy in the middle, Bold on the right, Sarcastic on the left. Keep spinning left and you might find something your mother warned you about. Your call, and you can change it any time." },
  { pose: "Rudy_standing_arms_crossed_sideways", at: "above", target: '[data-tour="title"]', act: typeReminder,
    line: "Tell me what you need a nudge about. I'll type something your cat would care about." },
  { pose: "Rudy_leaning", at: "below", target: '[data-tour="date"]', act: pickDate,
    line: "Now pick a day and time in the date book. Flip, tap Select, and a stamp lands when you're locked in. Satisfying, right?" },
  { pose: "Rudy_sitting_bench", at: "below", target: '[data-tour="extras"]',
    line: "Voice, photos and quotes live here. Add a photo and I'll show it to you when it's time. A little motivation never hurt." },
  { pose: "Rudy_thumbs_up_smile", at: "above", target: '[data-tour="create"]', next: "Create it",
    line: "Now hit Create. Go on, you've got this. I'll wait. Not for long." },
  { pose: "Rudy_smirk_content",
    line: "We motivate you to do the stuff you want to do and don't want to do. We're kind of obsessed." },
  { pose: "Rudy_idle_smile", ask: true,
    line: "Do you want to continue on to the Settings part, or is that too much for your attention to handle? I know you have to go on to another boring app soon." },
];

interface IntroTourProps { isOpen: boolean; onClose: () => void; onSettings?: () => void }

export function IntroTour({ isOpen, onClose, onSettings }: IntroTourProps) {
  const [step, setStep] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [hole, setHole] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  // slide the highlight between steps, but not while the page itself is moving (it would trail behind)
  const [glide, setGlide] = useState(true);
  // Reem's stage, same as the side Reem: he walks in, talks, and walks back out
  const [stage, setStage] = useState<"walkIn" | "talking" | "walkOut">("walkIn");
  const saved = useRef<{ title: string; level: number } | null>(null);
  const notif = useNotificationContext() as any;

  // ── start / finish: take over, then put everything back ──
  useEffect(() => {
    if (!isOpen) return;
    (window as any).__rrTour = true;
    window.dispatchEvent(new CustomEvent("rr-tour-start")); // free users: the banner ad steps aside so it can't cover Next
    setStep(0); setHidden(false); setStage("walkIn");
    saved.current = { title: titleInput()?.value || "", level: sliderLevel() };
    window.scrollTo({ top: 0 });
    const t = setTimeout(() => setStage("talking"), 700);
    return () => {
      clearTimeout(t);
      const s = saved.current;
      const el = titleInput();
      if (el && s) setInputValue(el, s.title);
      q('[data-tour="book-clear"]:not([disabled])')?.click();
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
    (async () => {
      const el = s.target ? q(s.target) : null;
      if (el) { const k = deckIndexOf(el); if (k >= 0) window.dispatchEvent(new CustomEvent("rr-deck-go", { detail: k })); }
      await sleep(800);
      if (!stop) await s.act?.();
    })();
    return () => { stop = true; peekToken++; peek(null); };
  }, [isOpen, step]);

  // ── follow the real element with the spotlight ──
  useEffect(() => {
    if (!isOpen) return;
    let raf = 0;
    let prevEl: Element | null = null;
    let prevTop = 0;
    const tick = () => {
      const sel = STEPS[step].target;
      const el = sel ? q(sel) : null;
      const r = el ? el.getBoundingClientRect() : null;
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

  if (!isOpen || typeof document === "undefined") return null;
  // while the pretend reminder is showing, keep a clear Finish button on top of it
  if (hidden) {
    return createPortal(
      <button
        onClick={() => notif?.closeNotification?.()}
        style={{ position: "fixed", left: 24, right: 24, bottom: "calc(env(safe-area-inset-bottom) + 18px)", zIndex: 100000, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 16, fontWeight: 700, color: appColor("tourButtonText"), background: appColor("tourButton"), border: "none", borderRadius: 14, padding: "14px 22px", boxShadow: "0 6px 18px rgba(0,0,0,.35)" }}
      >
        Finish <ArrowRight size={18} />
      </button>,
      document.body,
    );
  }

  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  const showPopup = async () => {
    setHidden(true);
    const fake: any = {
      id: "__tour__", title: REMINDER_TEXT, originalMessage: REMINDER_TEXT, rudeMessage: CAT_LINE, responses: [],
      rudenessLevel: 4, attachments: [CAT_URI], scheduledFor: new Date(Date.now() + 86400000).toISOString(),
      voiceCharacter: "default", hitConfirmed: false, hitAt: null, motivationalQuote: null, completed: false,
    };
    notif?.showNotification?.(fake);
    for (let i = 0; i < 20 && !document.querySelector("[role=dialog]"); i++) await sleep(150);
    while (document.querySelector("[role=dialog]")) await sleep(250);
    setStep(STEPS.length - 2);
    setHidden(false);
  };
  // walk out like the side Reem (flipped, same speed), then really close
  const finish = (after?: () => void) => { setStage("walkOut"); setTimeout(() => { onClose(); after?.(); }, 550); };
  const next = () => {
    if (last) finish();
    else if (step === STEPS.length - 3) void showPopup();
    else setStep(step + 1);
  };
  const back = () => { if (step > 0) setStep(step - 1); };

  const edge = RUDENESS_COLORS[sliderLevel()] || appColor("reemCardEdge");
  // Where Reem stands: beside the thing he's describing (above or below it), or the usual top-left spot
  const FIG = 150;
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
    <div style={{ position: "fixed", inset: 0, zIndex: 10000, touchAction: "none", userSelect: "none" }} aria-label="Reem's tour">
      <style>{`@keyframes rudyEntrance{from{opacity:0;transform:translateY(14px) scale(.95)}to{opacity:1;transform:none}}`}</style>

      {/* dim everything except the part Reem is talking about; touches stop here */}
      {hole ? (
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
        <button onClick={() => finish()} aria-label="Cancel tour" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 14, color: appColor("tourCancelText"), background: appColor("tourCancel"), border: "none", borderRadius: 14, padding: "6px 12px" }}>
          Cancel tour <X size={16} />
        </button>
      </div>

      {/* Reem: the same walk-in, figure and speech bubble as the side Reem (see .reem-pop in index.css) */}
      <div className={`reem-pop reem-pop-${stage}`} dir="ltr" style={{ pointerEvents: "none", ...(popTop !== undefined && stage === "talking" ? { top: popTop } : {}), transition: "top .55s cubic-bezier(.3,.8,.3,1)" }}>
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
    if (count < maxShows) {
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
