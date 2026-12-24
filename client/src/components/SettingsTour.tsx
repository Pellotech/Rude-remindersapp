import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "wouter";
import { ArrowRight, X, User, SlidersHorizontal, LayoutGrid, Type, Globe, Mic, CreditCard, LifeBuoy, Volume2, VolumeX } from "lucide-react";
import { palette } from "@/lib/theme";
import { getPlatformInfo } from "@/utils/platformDetection";

/**
 * SettingsTour — Reem's walkthrough of the Settings list. Opens the first time someone visits Settings:
 * Reem asks first, and only walks through the rows if they say yes. Plays on stand-in rows.
 * Reem talks each stop out loud (ElevenLabs "Reem voice on point": client/public/audio/settings-tour/en/<key>.mp3).
 * Options is two stops: "Your Reem" and "Your screens". Email alerts aren't offered, so they aren't mentioned.
 */
const POSE = (f: string) => `/rudy/${f}_transparent.png`;
const VOICE_SRC = (key: string) => `/audio/settings-tour/en/${key}.mp3`;
const MUTE_KEY = "rr_tour_muted"; // shared with the main tour

type Row = {
  key: string; title: string; icon: React.ReactNode; line: string; pose: string; iosOnly?: boolean;
  /** this stop opens the real page; Reem talks from a panel at the bottom while it shows */
  page?: string;
  /** scroll the real page to this (top of page when missing) */
  scrollTo?: string;
  /** later scrolls while Reem talks: [selector, from ms] */
  scrollLater?: [string, number][];
};
const ALL_ROWS: Row[] = [
  { key: "personal", title: "Personal information", icon: <User size={18} />, pose: "Rudy_punching_forward", page: "/settings/personal",
    line: "Your name, nickname and password live here. So does Delete Account, but please don't. I'd take it personally." },
  { key: "reem", title: "Options: your Reem", icon: <SlidersHorizontal size={18} />, pose: "Rudy_walking", page: "/settings/notifications", scrollTo: '[data-tour="pref-top"]', scrollLater: [['[data-tour="pref-toggles"]', 6500]],
    line: "In Options, you set me up. Pick the mode I start in, and which voice reads your reminders out loud. Need a gentler me? Turn on Nice Reem Mode. On Premium, Rude Mode Always Unlocked skips the hold. Otherwise, once you open it, it stays open for 25 minutes." },
  { key: "screens", title: "Options: your screens", icon: <LayoutGrid size={18} />, pose: "Rudy_relaxing_leaning", page: "/settings/notifications", scrollTo: '[data-tour="open-on"]',
    line: "Also in Options: pick which screen the app opens on. Main, Quick, the Full page, or whatever you used last. And the backdrop: Light, Concrete Grey, or Auto, which follows your phone's dark mode." },
  { key: "display", title: "Text size and time zone", icon: <Type size={18} />, pose: "Rudy_sitting_upright",
    line: "Make the letters bigger and set your time zone, so I nudge you at the right hour and not at 3am." },
  { key: "language", title: "Language", icon: <Globe size={18} />, pose: "Rudy_smirk_content",
    line: "Pick a language and I'll cheer you on, or roast you, in it. Or let your phone decide." },
  { key: "siri", title: "Siri shortcuts", icon: <Mic size={18} />, pose: "Rudy_mischief_smirk", iosOnly: true,
    line: "Make reminders by talking to Siri. Three quick setup steps. Lazy people love this one, and I mean that kindly." },
  { key: "billing", title: "Payment and billing", icon: <CreditCard size={18} />, pose: "Rudy_leaning",
    line: "Your plan, when it renews, how to manage or cancel it, and the legal fine print nobody reads." },
  { key: "help", title: "Help and support", icon: <LifeBuoy size={18} />, pose: "Rudy_idle_smile",
    line: "Stuck? Answers, bug reports, feature ideas, and a replay of my tour. I'm always happy to do it again." },
];

interface Props { isOpen: boolean; onClose: () => void; skipAsk?: boolean }

// ── One tour for the whole app (it moves between pages, so it can't live inside one) ──
const OPEN_EVENT = "rr-settings-tour";
export function openSettingsTour(opts?: { skipAsk?: boolean }) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { skipAsk: !!opts?.skipAsk } }));
}
export function SettingsTourHost() {
  const [open, setOpen] = useState<{ skipAsk: boolean } | null>(null);
  useEffect(() => {
    const h = (e: Event) => setOpen({ skipAsk: !!(e as CustomEvent).detail?.skipAsk });
    window.addEventListener(OPEN_EVENT, h);
    return () => window.removeEventListener(OPEN_EVENT, h);
  }, []);
  return <SettingsTour isOpen={!!open} skipAsk={open?.skipAsk} onClose={() => setOpen(null)} />;
}
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function SettingsTour({ isOpen, onClose, skipAsk }: Props) {
  const rows = ALL_ROWS.filter((r) => !r.iosOnly || getPlatformInfo().isIOS);
  // step -1 = the question, 0..rows.length-1 = the rows, rows.length = the sign-off
  const [step, setStep] = useState(-1);
  useEffect(() => { if (isOpen) setStep(skipAsk ? 0 : -1); }, [isOpen, skipAsk]);
  const [location, setLocation] = useLocation();
  const home = useRef<string | null>(null); // the page the tour started on; it comes back here
  // start: banner ad steps aside (free users); end: back to where it started, banner returns
  useEffect(() => {
    if (!isOpen) return;
    home.current = location;
    (window as any).__rrTour = true;
    window.dispatchEvent(new CustomEvent("rr-tour-start"));
    return () => {
      if (home.current) setLocation(home.current);
      home.current = null;
      (window as any).__rrTour = false;
      window.dispatchEvent(new CustomEvent("rr-tour-end"));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  const live = step >= 0 && step < rows.length ? rows[step].page : undefined;
  // a "live" stop opens the real page and scrolls to its part; the other stops go back to where the tour started
  useEffect(() => {
    if (!isOpen || step < -1) return;
    const r = step >= 0 && step < rows.length ? rows[step] : null;
    const want = r?.page || home.current;
    let stop = false;
    const timers: number[] = [];
    (async () => {
      if (want && location !== want) { setLocation(want); await sleep(350); }
      if (stop || !r?.page) return;
      const go = (sel?: string) => {
        const el = sel ? (document.querySelector(sel) as HTMLElement | null) : null;
        if (el) { const y = el.getBoundingClientRect().top + window.scrollY - 130; window.scrollTo({ top: Math.max(0, y), behavior: "smooth" }); }
        else window.scrollTo({ top: 0, behavior: "smooth" });
      };
      go(r.scrollTo);
      // as he gets to the toggles, the page slides down to them
      for (const [sel, ms] of r.scrollLater || []) timers.push(window.setTimeout(() => { if (!stop) go(sel); }, ms));
    })();
    return () => { stop = true; timers.forEach(clearTimeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, step]);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; } });
  const audio = useRef<HTMLAudioElement | null>(null);
  const voiceKey = step === -1 ? "ask" : step >= rows.length ? "done" : rows[step]?.key;
  // each stop plays its clip; it stops on Next / Back / Cancel
  useEffect(() => {
    audio.current?.pause();
    if (!isOpen || muted || !voiceKey) return;
    const a = new Audio(VOICE_SRC(voiceKey));
    audio.current = a;
    a.play().catch(() => {});
    return () => { a.pause(); };
  }, [isOpen, muted, voiceKey]);
  const toggleMute = () => { const m = !muted; setMuted(m); try { localStorage.setItem(MUTE_KEY, m ? "1" : "0"); } catch {} };
  const retryVoice = () => { const a = audio.current; if (a && a.paused && !muted && a.currentTime === 0) a.play().catch(() => {}); };
  if (!isOpen || typeof document === "undefined") return null;

  const end = rows.length;
  const asking = step === -1;
  const done = step === end;
  const line = asking
    ? "Settings, the grown-up part. Want me to walk you through it, or are you happy to explore on your own?"
    : done
    ? "That's the lot. We push you to be your best, not into a locker. Now go make a reminder."
    : rows[step].line;
  const pose = asking ? "Rudy_confident_arms_crossed" : done ? "Rudy_thumbs_up_smile" : rows[step].pose;

  const topBar = (onDark: boolean) => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px 6px" }}>
      <div style={{ display: "flex", gap: 5, ...(onDark ? { background: "rgba(0,0,0,.55)", padding: "6px 8px", borderRadius: 10 } : {}) }}>
        {!asking && Array.from({ length: end + 1 }).map((_, i) => (
          <div key={i} style={{ height: 6, width: i === step ? 22 : 8, borderRadius: 3, background: i === step ? palette.gold : i < step ? palette.green : palette.lineLight, transition: "all .25s" }} />
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, ...(onDark ? { background: "rgba(0,0,0,.55)", borderRadius: 14, padding: "0 6px" } : {}) }}>
        <button onClick={toggleMute} aria-label={muted ? "Turn Reem's voice on" : "Mute Reem"} style={{ display: "flex", alignItems: "center", padding: "6px 6px", color: onDark ? "#fff" : palette.textMuted, background: "none", border: "none" }}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button onClick={onClose} aria-label="Cancel tour" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 14, color: onDark ? "#fff" : palette.textMuted, background: "none", border: "none", padding: "6px 4px" }}>
          Cancel tour <X size={16} />
        </button>
      </div>
    </div>
  );
  const primary: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, fontSize: 15, fontWeight: 700, color: "#fff", background: palette.gold, border: "none", borderRadius: 10, padding: "10px 22px" };
  const ghost: React.CSSProperties = { fontSize: 15, color: palette.brown, background: "none", border: `1.5px solid ${palette.gold}`, borderRadius: 10, padding: "9px 18px" };

  const reemTalks = (compact = false) => (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
      <img key={pose} src={POSE(pose)} alt="Reem" style={{ width: compact ? 58 : 84, height: "auto", flexShrink: 0, mixBlendMode: "multiply", animation: "rudyEntrance 0.4s ease-out" }} />
      <div style={{ background: "#fff", border: `1.5px solid ${palette.ink}`, borderRadius: 14, padding: compact ? "7px 10px" : "10px 12px", fontSize: compact ? 13.5 : 15, lineHeight: 1.35, color: palette.ink, marginBottom: compact ? 4 : 8 }}>{line}</div>
    </div>
  );
  const backNext = (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
      <button onClick={() => setStep(step - 1)} style={{ ...ghost, visibility: step > 0 ? "visible" : "hidden" }}>Back</button>
      <button onClick={() => (done ? onClose() : setStep(step + 1))} style={primary}>{done ? "Finish" : "Next"} <ArrowRight size={16} /></button>
    </div>
  );

  // On the real page: the page shows (hands off), Reem talks from a panel at the bottom
  if (live) {
    return createPortal(
      <div role="dialog" aria-modal="true" aria-label="Reem's Settings tour" onPointerDown={retryVoice}
        style={{ position: "fixed", inset: 0, zIndex: 10000, display: "flex", flexDirection: "column", justifyContent: "space-between", paddingTop: "calc(env(safe-area-inset-top) + 10px)", touchAction: "none" }}>
        <style>{`@keyframes rudyEntrance{from{opacity:0;transform:translateY(14px) scale(.95)}to{opacity:1;transform:none}}`}</style>
        {topBar(true)}
        <div style={{ width: "100%", maxWidth: 640, margin: "0 auto", background: palette.creamLight, borderRadius: "18px 18px 0 0", boxShadow: "0 -8px 24px rgba(0,0,0,.35)", padding: "8px 14px calc(env(safe-area-inset-bottom) + 10px)" }}>
          {reemTalks(true)}
          {backNext}
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Reem's Settings tour" onPointerDown={retryVoice}
      style={{ position: "fixed", inset: 0, zIndex: 10000, background: palette.creamLight, display: "flex", flexDirection: "column", paddingInline: "max(0px, calc((100vw - 640px) / 2))", paddingTop: "calc(env(safe-area-inset-top) + 10px)", paddingBottom: "calc(env(safe-area-inset-bottom) + 14px)" }}>
      <style>{`@keyframes rudyEntrance{from{opacity:0;transform:translateY(14px) scale(.95)}to{opacity:1;transform:none}}`}</style>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px 6px" }}>
        <div style={{ display: "flex", gap: 5 }}>
          {!asking && Array.from({ length: end + 1 }).map((_, i) => (
            <div key={i} style={{ height: 6, width: i === step ? 22 : 8, borderRadius: 3, background: i === step ? palette.gold : i < step ? palette.green : palette.lineLight, transition: "all .25s" }} />
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <button onClick={toggleMute} aria-label={muted ? "Turn Reem's voice on" : "Mute Reem"} style={{ display: "flex", alignItems: "center", padding: "6px 6px", color: palette.textMuted, background: "none", border: "none" }}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button onClick={onClose} aria-label="Cancel tour" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 14, color: palette.textMuted, background: "none", border: "none", padding: "6px 4px" }}>
          Cancel tour <X size={16} />
        </button>
        </div>
      </div>
      <div style={{ padding: "0 16px 6px", fontSize: 12, color: palette.textFaint }}>Demo</div>

      <div style={{ flex: 1, overflowY: "auto", padding: "4px 16px" }}>
        <div style={{ background: "#fff", borderRadius: 14, border: `1.5px solid ${palette.lineLight}`, overflow: "hidden" }}>
          {rows.map((r, i) => {
            const on = i === step;
            return (
              <div key={r.key} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 14px", fontSize: 15, color: palette.ink, borderTop: i ? `1px solid ${palette.line}` : "none", opacity: asking || done || on ? 1 : 0.35, background: on ? "#FFF3F0" : "#fff", boxShadow: on ? `inset 0 0 0 2px ${palette.redDeep}` : "none", transition: "all .25s" }}>
                <span style={{ color: palette.textSoft }}>{r.icon}</span>{r.title}
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ padding: "8px 16px 0" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
          <img key={pose} src={POSE(pose)} alt="Reem" style={{ width: 84, height: "auto", flexShrink: 0, mixBlendMode: "multiply", animation: "rudyEntrance 0.4s ease-out" }} />
          <div style={{ background: "#fff", border: `1.5px solid ${palette.ink}`, borderRadius: 14, padding: "10px 12px", fontSize: 15, lineHeight: 1.4, color: palette.ink, marginBottom: 8 }}>{line}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
          {asking ? (
            <>
              <button onClick={onClose} style={ghost}>I'll manage</button>
              <button onClick={() => setStep(0)} style={primary}>Show me <ArrowRight size={16} /></button>
            </>
          ) : (
            <>
              <button onClick={() => setStep(step - 1)} style={{ ...ghost, visibility: step > 0 ? "visible" : "hidden" }}>Back</button>
              <button onClick={() => (done ? onClose() : setStep(step + 1))} style={primary}>{done ? "Finish" : "Next"} <ArrowRight size={16} /></button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
