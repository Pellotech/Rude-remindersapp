// The three tiny phones in the home header: Main · Mini · Quick.
// Tap = switch layout. Long-press = pin it as the one the app opens on (★); long-press again to unpin.
import { useEffect, useRef, useState } from "react";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n";
import { HOME_LAYOUTS, LAYOUT_PIN_EVENT, getPinnedLayout, setPinnedLayout, type HomeLayout } from "./layoutPrefs";

const LONG_MS = 600;

function Screen({ kind }: { kind: HomeLayout }) {
  // 21 × 39 drawing area inside the phone frame
  const ink = "rgb(var(--app-layout-phone-ink))";
  const bar = "rgb(var(--app-layout-phone-bar))";
  return (
    <svg viewBox="0 0 21 39" width="100%" height="100%" aria-hidden="true">
      {kind === "main" && (
        <>
          <rect x="3" y="5" width="15" height="9" rx="2" fill={ink} opacity=".45" />
          <rect x="3" y="16" width="15" height="9" rx="2" fill={ink} opacity=".7" />
          <rect x="3" y="27" width="15" height="9" rx="2" fill={ink} />
          <circle cx="19.3" cy="12" r=".9" fill={bar} /><circle cx="19.3" cy="16" r=".9" fill={bar} opacity=".5" /><circle cx="19.3" cy="20" r=".9" fill={bar} opacity=".5" />
        </>
      )}
      {kind === "mini" && (
        <>
          <rect x="2.5" y="4" width="10" height="7" rx="1.2" fill={ink} opacity=".7" />
          <path d="M14 4h4.5v15.5H10.5V12.5H14z" fill={ink} opacity=".5" />
          <path d="M2.5 12.5h6.5v7H6v7H2.5z" fill={ink} />
          <rect x="7.5" y="21" width="11" height="5.5" rx="1.2" fill={ink} opacity=".8" />
          <rect x="2.5" y="30" width="16" height="4.5" rx="1.5" fill={bar} />
        </>
      )}
      {kind === "quick" && (
        <>
          <rect x="2.5" y="4" width="16" height="6" rx="2" fill={ink} opacity=".75" />
          <rect x="2.5" y="12.5" width="16" height="4.5" rx="1.5" fill="none" stroke={ink} strokeWidth="1" />
          <rect x="2.5" y="20" width="16" height="6" rx="1.5" fill={ink} opacity=".35" />
          <path d="M5 26v-2M7.5 26v-1M10 26v-1M12.5 26v-1M15 26v-1M17 26v-2" stroke={ink} strokeWidth=".7" />
          <path d="M10.5 20v6" stroke="rgb(var(--app-layout-picked))" strokeWidth="1" />
          <rect x="2.5" y="30" width="16" height="4.5" rx="1.5" fill={bar} />
        </>
      )}
    </svg>
  );
}

export function LayoutPicker({ value, onChange, className }: { value: HomeLayout; onChange: (v: HomeLayout) => void; className?: string }) {
  const [pinned, setPinned] = useState<HomeLayout | null>(getPinnedLayout);
  useEffect(() => {
    const h = () => setPinned(getPinnedLayout());
    window.addEventListener(LAYOUT_PIN_EVENT, h);
    return () => window.removeEventListener(LAYOUT_PIN_EVENT, h);
  }, []);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longFired = useRef(false);
  const isTablet = typeof window !== "undefined" && window.innerWidth >= 768;
  const k = isTablet ? 1.4 : 1;

  const press = (v: HomeLayout) => {
    longFired.current = false;
    timer.current = setTimeout(() => {
      longFired.current = true;
      const next = pinned === v ? null : v;
      setPinnedLayout(next);
      Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
      window.dispatchEvent(new CustomEvent("rr-reem-say", { detail: {
        text: next ? String(tr("layout.pinned", { name: tr(`layout.${v}`) })) : String(tr("layout.unpinned")),
        pose: "standingArmsCrossedSideways",
      } }));
    }, LONG_MS);
  };
  const release = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };

  return (
    <div role="group" data-tour="layouts" aria-label={String(tr("layout.picker"))} className={cn("flex items-end", className)} style={{ gap: 6 * k }}>
      {HOME_LAYOUTS.map((v) => {
        const on = v === value;
        return (
          <button
            key={v}
            type="button"
            aria-label={String(tr(`layout.${v}`))}
            aria-pressed={on}
            onPointerDown={() => press(v)}
            onPointerUp={release}
            onPointerLeave={release}
            onPointerCancel={release}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => { if (longFired.current) { longFired.current = false; return; } if (!on) { Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); onChange(v); } }}
            className={cn("rr-layout-phone", on && "rr-layout-phone-on")}
            style={{ width: 25 * k, height: 43 * k }}
          >
            <span className="rr-layout-screen"><Screen kind={v} /></span>
            {pinned === v && <span className="rr-layout-star" aria-hidden="true">★</span>}
          </button>
        );
      })}
    </div>
  );
}

export default LayoutPicker;
