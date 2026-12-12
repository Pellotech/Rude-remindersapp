import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, X, User, Bell, Type, Globe, Mic, CreditCard, LifeBuoy } from "lucide-react";
import { palette } from "@/lib/theme";
import { getPlatformInfo } from "@/utils/platformDetection";

/**
 * SettingsTour — Reem's walkthrough of the Settings list. Opens the first time someone visits Settings:
 * Reem asks first, and only walks through the rows if they say yes. Plays on stand-in rows.
 */
const POSE = (f: string) => `/rudy/${f}_transparent.png`;

type Row = { key: string; title: string; icon: React.ReactNode; line: string; pose: string; iosOnly?: boolean };
const ALL_ROWS: Row[] = [
  { key: "personal", title: "Personal information", icon: <User size={18} />, pose: "Rudy_punching_forward",
    line: "Your name, nickname and password live here. So does Delete Account, but please don't. I'd take it personally." },
  { key: "notifications", title: "Options", icon: <Bell size={18} />, pose: "Rudy_walking",
    line: "Push, email and voice alerts, how rude I start out, which voice reads to you, and Nice Reem Mode for when you need a gentler me. Most of what you can tweak lives here." },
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

export function SettingsTour({ isOpen, onClose, skipAsk }: Props) {
  const rows = ALL_ROWS.filter((r) => !r.iosOnly || getPlatformInfo().isIOS);
  // step -1 = the question, 0..rows.length-1 = the rows, rows.length = the sign-off
  const [step, setStep] = useState(-1);
  useEffect(() => { if (isOpen) setStep(skipAsk ? 0 : -1); }, [isOpen, skipAsk]);
  if (!isOpen || typeof document === "undefined") return null;

  const end = rows.length;
  const asking = step === -1;
  const done = step === end;
  const line = asking
    ? "Settings, the grown-up part. Want a quick walk-through, or are you happy to explore on your own?"
    : done
    ? "That's the lot. We're pushing you to your best, but not pushing you into a locker. We motivate you to do the stuff you want to do and don't want to do. We're kind of obsessed."
    : rows[step].line;
  const pose = asking ? "Rudy_confident_arms_crossed" : done ? "Rudy_thumbs_up_smile" : rows[step].pose;

  const primary: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, fontSize: 15, fontWeight: 700, color: "#fff", background: palette.gold, border: "none", borderRadius: 10, padding: "10px 22px" };
  const ghost: React.CSSProperties = { fontSize: 15, color: palette.brown, background: "none", border: `1.5px solid ${palette.gold}`, borderRadius: 10, padding: "9px 18px" };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Reem's Settings tour"
      style={{ position: "fixed", inset: 0, zIndex: 10000, background: palette.creamLight, display: "flex", flexDirection: "column", paddingTop: "calc(env(safe-area-inset-top) + 10px)", paddingBottom: "calc(env(safe-area-inset-bottom) + 14px)" }}>
      <style>{`@keyframes rudyEntrance{from{opacity:0;transform:translateY(14px) scale(.95)}to{opacity:1;transform:none}}`}</style>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px 6px" }}>
        <div style={{ display: "flex", gap: 5 }}>
          {!asking && Array.from({ length: end + 1 }).map((_, i) => (
            <div key={i} style={{ height: 6, width: i === step ? 22 : 8, borderRadius: 3, background: i === step ? palette.gold : i < step ? palette.green : palette.lineLight, transition: "all .25s" }} />
          ))}
        </div>
        <button onClick={onClose} aria-label="Cancel tour" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 14, color: palette.textMuted, background: "none", border: "none", padding: "6px 4px" }}>
          Cancel tour <X size={16} />
        </button>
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
