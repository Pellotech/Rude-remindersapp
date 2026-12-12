import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, X } from "lucide-react";
import { palette } from "@/lib/theme";

/**
 * IntroTour — Reem's guided tour. Plays on a dummy copy of the screens, so nothing is saved
 * and no real reminder or notification is created. Covers Create (8 steps), Reminder Bank (2) and Stats Bank (2);
 * Settings stops get added after.
 */
const RUDY_BASE = "/rudy/";
const REEM_POSES = [
  "Rudy_confident_arms_crossed_transparent.png", // 0 intro
  "Rudy_punching_forward_transparent.png",       // 1 date book
  "Rudy_walking_transparent.png",                // 2 swipe down
  "Rudy_sitting_upright_transparent.png",        // 3 typing
  "Rudy_smirk_content_transparent.png",          // 4 date + time
  "Rudy_mischief_smirk_transparent.png",         // 5 rudeness
  "Rudy_idle_smile_transparent.png",             // 6 photo
  "Rudy_thumbs_up_smile_transparent.png",        // 7 create
  "Rudy_leaning_transparent.png",                // 8 reminder bank
  "Rudy_standing_arms_crossed_sideways_transparent.png", // 9 did it / missed
  "Rudy_relaxing_leaning_transparent.png",       // 10 stats journey
  "big_fist_bump_standing_transparent.png",      // 11 levels + tiles
].map((f) => `${RUDY_BASE}${f}`);

const LINES = [
  "Oh good, you showed up. I'm Reem. I'll show you around once. After that, you're on your own.",
  "This is the date book. Pick the day you want nagging. Flip the pages left and right. It's not hard.",
  "Swipe down to reach the next widget. Down. With your thumb. Yes, that one.",
  "Tell me what to nag you about. Watch, I'll type something your cat would care about.",
  "Pick a day, then a time. Tomorrow at 6. A stamp lands once you're locked in. Satisfying, isn't it?",
  "Slide this to set how rude I get. Gentle, or the kind your mother warned you about.",
  "Add a photo if you like. I'll wave it at you when it's time. Proof you had a plan.",
  "Now hit Create. Go on, I'll wait. Not for long.",
  "Welcome to the Reminder Bank. Everything you've promised lives here, upcoming and past. Search it when you forget what you swore to do.",
  "Did it? Tap the tick. Skipped it? Tap the cross. Be honest, I'll know. Logged ones clear after 24 hours.",
  "This is the Stats Bank. Your journey in a chart: this week, 10 weeks, this year. Numbers don't lie. Unlike you.",
  "Start as a Rookie. Hit 66 days and you're a Champion. Streaks, best day, completion rate. All here, all judging you.",
];
const DONE_LINE = "There. Was that so hard? Your cat says thank you. Next stop: the Reminder Bank.";
const TOTAL = LINES.length;
const REMINDER_TEXT = "Buy food for your cat";

interface IntroTourProps {
  isOpen: boolean;
  onClose: () => void;
}

const card: React.CSSProperties = {
  background: "#fff",
  borderRadius: 16,
  padding: "12px 14px",
  border: `1.5px solid ${palette.lineLight}`,
  marginBottom: 10,
  fontSize: 14,
  color: palette.ink,
  transition: "opacity .25s, box-shadow .25s, border-color .25s",
};
const hl: React.CSSProperties = { borderColor: palette.redDeep, boxShadow: "0 0 0 4px rgba(183,13,13,.14)" };
const dim: React.CSSProperties = { opacity: 0.35 };
const chip = (on: boolean): React.CSSProperties => ({
  display: "inline-block", padding: "5px 11px", borderRadius: 10, fontSize: 13, marginRight: 6, marginTop: 6,
  background: on ? palette.ink : palette.sand, color: on ? "#fff" : palette.textSoft, transition: "all .25s",
});

function Scene({ step, created }: { step: number; created: boolean }) {
  const [typed, setTyped] = useState(0);
  const [pickDay, setPickDay] = useState(false);
  const [pickHour, setPickHour] = useState(false);
  const [level, setLevel] = useState(20);

  useEffect(() => {
    setTyped(0); setPickDay(false); setPickHour(false); setLevel(20);
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (step === 3) {
      for (let n = 1; n <= REMINDER_TEXT.length; n++) timers.push(setTimeout(() => setTyped(n), 500 + n * 70));
    }
    if (step === 4) {
      timers.push(setTimeout(() => setPickDay(true), 700));
      timers.push(setTimeout(() => setPickHour(true), 1500));
    }
    if (step === 5) timers.push(setTimeout(() => setLevel(72), 500));
    return () => timers.forEach(clearTimeout);
  }, [step]);

  const dateBook = (
    <div style={{ ...card, ...(step === 1 ? hl : step === 4 ? hl : dim) }}>
      <b>Date book</b>
      <div style={{ marginTop: 6, fontSize: 12, color: palette.textMuted }}>Mon 8 · Tue 9 · Wed 10</div>
      {step === 4 && (
        <div>
          <span style={chip(pickDay)}>Tomorrow</span>
          <span style={chip(pickHour)}>6 PM</span>
          {pickHour && (
            <span style={{ display: "inline-block", marginLeft: 8, border: `2px solid ${palette.redDeep}`, color: palette.redDeep, borderRadius: 6, padding: "1px 7px", fontSize: 12, transform: "rotate(-8deg)", fontFamily: "Georgia, serif" }}>
              LET'S GET IT
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (step === 8)
    return (
      <>
        <div style={{ ...card, ...hl, padding: "9px 12px", color: palette.textMuted }}>🔍 Search reminders</div>
        <div style={{ fontSize: 12, fontWeight: 700, color: palette.textSoft, margin: "4px 2px" }}>Upcoming (1)</div>
        <div style={card}><b>{REMINDER_TEXT}</b><div style={{ fontSize: 12, color: palette.textMuted, marginTop: 2 }}>Tomorrow · 6 PM</div></div>
        <div style={{ fontSize: 12, fontWeight: 700, color: palette.textSoft, margin: "4px 2px" }}>Past (1)</div>
        <div style={{ ...card, ...dim }}><b>Call your mother</b><div style={{ fontSize: 12, color: palette.textMuted, marginTop: 2 }}>Yesterday · 5 PM</div></div>
      </>
    );
  if (step === 9)
    return (
      <>
        <div style={{ fontSize: 12, fontWeight: 700, color: palette.textSoft, margin: "4px 2px" }}>Past (1)</div>
        <div style={{ ...card, ...hl }}>
          <b>Call your mother</b>
          <div style={{ fontSize: 12, color: palette.textMuted, marginTop: 2 }}>Yesterday · 5 PM</div>
          <div style={{ display: "flex", gap: 10, marginTop: 10, alignItems: "center" }}>
            <span style={{ background: palette.green, color: "#fff", borderRadius: 10, padding: "6px 16px", fontWeight: 700 }}>✓ Did it</span>
            <span style={{ background: palette.redDeep, color: "#fff", borderRadius: 10, padding: "6px 16px", fontWeight: 700 }}>✗ Missed</span>
            <span style={{ marginLeft: "auto", fontSize: 12, color: palette.textMuted }}>🗑</span>
          </div>
        </div>
      </>
    );
  if (step === 10)
    return (
      <div style={{ ...card, ...hl }}>
        <b style={{ color: palette.gold }}>My Journey</b>
        <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
          <span style={chip(true)}>This Week</span><span style={chip(false)}>10 Weeks</span><span style={chip(false)}>This Year</span>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 90, marginTop: 14 }}>
          {[30, 55, 40, 75, 60, 90, 70].map((h, i) => (
            <div key={i} style={{ flex: 1, height: `${h}%`, background: i === 5 ? palette.redDeep : palette.gold, borderRadius: 4 }} />
          ))}
        </div>
      </div>
    );
  if (step === 11)
    return (
      <>
        <div style={{ ...card, ...hl }}>
          <b>🌱 Rookie</b>
          <div style={{ marginTop: 8, height: 8, background: palette.sand, borderRadius: 4 }}><div style={{ width: "35%", height: 8, background: palette.green, borderRadius: 4 }} /></div>
          <div style={{ fontSize: 12, color: palette.textMuted, marginTop: 6 }}>Next: 💪 Getting There at 7 days. Top: 🏆 Champion at 66.</div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {[["Completion rate", "82%"], ["Current streak", "5"], ["Best day", "Tue"], ["Total done", "23"]].map(([l, v]) => (
            <div key={l} style={{ ...card, marginBottom: 0, ...hl }}><div style={{ fontSize: 11, color: palette.textMuted }}>{l}</div><b style={{ fontSize: 18 }}>{v}</b></div>
          ))}
        </div>
      </>
    );
  if (step === 0) return <><div style={{ ...card, ...dim }}>Rudeness slider</div><div style={{ ...card, ...dim }}>Date book</div><div style={{ ...card, ...dim }}>Photo and voice</div></>;
  if (step === 1 || step === 4) return dateBook;
  if (step === 2)
    return (
      <>
        <div style={{ ...card, ...dim }}>Date book</div>
        <div style={{ ...card, ...hl }}><b>Next widget</b><div style={{ marginTop: 6, fontSize: 12, color: palette.textMuted }}>Everything lives in this stack</div></div>
        <div style={{ textAlign: "center", fontSize: 28, color: palette.redDeep, animation: "tourBob 1s ease-in-out infinite" }}>↓</div>
      </>
    );
  if (step === 3)
    return (
      <div style={{ ...card, ...hl }}>
        <b>What should I nag you about?</b>
        <div style={{ marginTop: 8, background: palette.creamLight, borderRadius: 10, padding: "9px 10px", minHeight: 38 }}>
          {REMINDER_TEXT.slice(0, typed)}{typed < REMINDER_TEXT.length ? "|" : ""}
        </div>
      </div>
    );
  if (step === 5)
    return (
      <div style={{ ...card, ...hl }}>
        <b>How rude am I?</b>
        <div style={{ marginTop: 12, height: 8, background: palette.sand, borderRadius: 4 }}>
          <div style={{ width: `${level}%`, height: 8, background: palette.redDeep, borderRadius: 4, transition: "width 1.2s ease-out" }} />
        </div>
        <div style={{ marginTop: 6, fontSize: 12, color: palette.textMuted }}>{level > 60 ? "Pretty rude" : "Polite. Boring."}</div>
      </div>
    );
  if (step === 6)
    return (
      <div style={{ ...card, ...hl }}>
        <b>Add a photo</b>
        <div style={{ marginTop: 8, display: "flex", gap: 10, alignItems: "center" }}>
          <div style={{ width: 52, height: 52, borderRadius: 10, background: palette.gold, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "#fff", textAlign: "center" }}>cat food</div>
          <span style={{ fontSize: 13, color: palette.textSoft }}>attached</span>
        </div>
      </div>
    );
  return (
    <>
      <div style={card}>
        <b>{REMINDER_TEXT}</b>
        <div style={{ fontSize: 12, color: palette.textMuted, marginTop: 2 }}>Tomorrow · 6 PM · Pretty rude</div>
      </div>
      <div style={{ textAlign: "center" }}>
        <span style={{ display: "inline-block", background: palette.navy, color: "#fff", borderRadius: 12, padding: "10px 34px", fontWeight: 700, fontSize: 15, ...(created ? {} : { boxShadow: "0 0 0 4px rgba(27,42,94,.2)" }) }}>
          Create Reminder
        </span>
      </div>
      {created && (
        <div style={{ marginTop: 14, background: palette.ink, color: "#fff", borderRadius: 16, padding: 10, display: "flex", gap: 10, alignItems: "center", animation: "tourPop .35s ease-out" }}>
          <svg width="64" height="64" viewBox="0 0 64 64" style={{ flexShrink: 0, borderRadius: 12, background: "#F5EDE0" }} aria-label="Cat staring at an empty bowl">
            <polygon points="16,26 18,10 28,20" fill="#E0A458" />
            <polygon points="48,26 46,10 36,20" fill="#E0A458" />
            <ellipse cx="32" cy="30" rx="17" ry="15" fill="#E0A458" />
            <ellipse cx="25.5" cy="28" rx="3" ry="3.6" fill="#fff" />
            <ellipse cx="38.5" cy="28" rx="3" ry="3.6" fill="#fff" />
            <ellipse cx="25.5" cy="28.5" rx="1.3" ry="2.6" fill="#111827" />
            <ellipse cx="38.5" cy="28.5" rx="1.3" ry="2.6" fill="#111827" />
            <polygon points="30,34 34,34 32,37" fill="#C53B3B" />
            <line x1="14" y1="33" x2="24" y2="35" stroke="#111827" strokeWidth="1" />
            <line x1="50" y1="33" x2="40" y2="35" stroke="#111827" strokeWidth="1" />
            <path d="M12 52 h40 l-5 8 h-30 z" fill="#B8904F" />
            <ellipse cx="32" cy="52" rx="20" ry="3" fill="#6B3410" />
          </svg>
          <div style={{ fontSize: 13, lineHeight: 1.35 }}>
            <div style={{ fontSize: 11, opacity: 0.65, marginBottom: 2 }}>Rude Box Reminders · now</div>
            <b>Buy food for your cat</b>
            <div style={{ marginTop: 2 }}>I know pet food ain't cheap, but the price of snuggles is going up as we speak. You better hurry.</div>
          </div>
        </div>
      )}
    </>
  );
}

export function IntroTour({ isOpen, onClose }: IntroTourProps) {
  const [step, setStep] = useState(0);
  const [created, setCreated] = useState(false);

  useEffect(() => {
    if (isOpen) { setStep(0); setCreated(false); }
  }, [isOpen]);

  if (!isOpen || typeof document === "undefined") return null;

  const last = step === TOTAL - 1;
  const next = () => {
    if (step === 7 && !created) setCreated(true);
    else if (!last) setStep(step + 1);
    else onClose();
  };
  const back = () => { if (step > 0) { setStep(step - 1); setCreated(false); } };
  const line = step === 7 && created ? DONE_LINE : LINES[step];
  const btn = last ? "Finish" : step === 7 && !created ? "Create it" : "Next";
  const tabIdx = step < 8 ? 0 : step < 10 ? 1 : 2;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reem's tour"
      style={{
        position: "fixed", inset: 0, zIndex: 10000, background: palette.creamLight, display: "flex", flexDirection: "column",
        paddingTop: "calc(env(safe-area-inset-top) + 10px)", paddingBottom: "calc(env(safe-area-inset-bottom) + 14px)",
      }}
    >
      <style>{`@keyframes tourBob{0%,100%{transform:translateY(0)}50%{transform:translateY(8px)}}@keyframes rudyEntrance{from{opacity:0;transform:translateY(14px) scale(.95)}to{opacity:1;transform:none}}@keyframes tourPop{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:none}}`}</style>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px 6px" }}>
        <div style={{ display: "flex", gap: 5 }}>
          {Array.from({ length: TOTAL }).map((_, i) => (
            <div key={i} style={{ height: 6, width: i === step ? 22 : 8, borderRadius: 3, background: i === step ? palette.gold : i < step ? palette.green : palette.lineLight, transition: "all .25s" }} />
          ))}
        </div>
        <button onClick={onClose} aria-label="Cancel tour" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 14, color: palette.textMuted, background: "none", border: "none", padding: "6px 4px" }}>
          Cancel tour <X size={16} />
        </button>
      </div>

      <div style={{ padding: "0 16px 6px", fontSize: 12, color: palette.textFaint }}>Demo</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 4, padding: "0 16px 6px" }}>
        {["Main page", "Reminder Bank", "Stats Bank"].map((t, i) => (
          <div key={t} style={{ textAlign: "center", fontSize: 13, padding: "7px 2px", borderRadius: 10, background: i === tabIdx ? "#fff" : palette.sand, color: i === tabIdx ? palette.ink : palette.textMuted, fontWeight: i === tabIdx ? 700 : 400, border: i === tabIdx ? `1.5px solid ${palette.gold}` : "1.5px solid transparent", transition: "all .25s" }}>
            {t}
          </div>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "4px 16px" }}>
        <Scene step={step} created={created} />
      </div>

      <div style={{ padding: "8px 16px 0" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
          <img key={step} src={REEM_POSES[step]} alt="Reem" style={{ width: 84, height: "auto", flexShrink: 0, mixBlendMode: "multiply", animation: "rudyEntrance 0.4s ease-out" }} />
          <div style={{ background: "#fff", border: `1.5px solid ${palette.ink}`, borderRadius: 14, padding: "10px 12px", fontSize: 15, lineHeight: 1.4, color: palette.ink, marginBottom: 8 }}>
            {line}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
          <button onClick={back} style={{ visibility: step > 0 ? "visible" : "hidden", fontSize: 15, color: palette.brown, background: "none", border: `1.5px solid ${palette.gold}`, borderRadius: 10, padding: "9px 18px" }}>
            Back
          </button>
          <button onClick={next} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 15, fontWeight: 700, color: "#fff", background: palette.gold, border: "none", borderRadius: 10, padding: "10px 22px" }}>
            {btn} <ArrowRight size={16} />
          </button>
        </div>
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
