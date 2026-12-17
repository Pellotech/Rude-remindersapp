import { useState } from "react";

import { palette, appColor } from "@/lib/theme";
import { Trans } from "react-i18next";
import { tr } from "@/i18n";
const STORAGE_KEY = 'create_form_tooltip_seen';
const FIRST_SEEN_KEY = 'create_form_tooltip_first_seen_at';
const EXPIRY_MS = 3 * 24 * 60 * 60 * 1000; // stops showing 3 days after first seen

/**
 * useCreateTooltip — owns the "should the first-timer tip show?" logic.
 * Shows until dismissed, or until 3 days after it was first seen.
 */
export function useCreateTooltip() {
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (localStorage.getItem(STORAGE_KEY)) return false;
    let firstSeen = localStorage.getItem(FIRST_SEEN_KEY);
    if (!firstSeen) {
      firstSeen = String(Date.now());
      localStorage.setItem(FIRST_SEEN_KEY, firstSeen);
    }
    if (Date.now() - parseInt(firstSeen, 10) > EXPIRY_MS) {
      localStorage.setItem(STORAGE_KEY, 'true');
      return false;
    }
    return true;
  });

  const dismiss = () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    setVisible(false);
  };

  return { visible, dismiss };
}

/**
 * CreateTooltip — one-time "First reminder?" tip shown above the tabs.
 * Identical on free and premium.
 */
export function CreateTooltip({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div style={{
      background: 'var(--cg-widget, white)',
      border: `2px solid ${palette.gold}`,
      borderRadius: '12px',
      padding: '10px 12px',
      fontSize: '11px',
      color: appColor('tooltipText'),
      display: 'flex',
      alignItems: 'flex-start',
      gap: '8px',
      position: 'relative',
    }} data-testid="card-create-tooltip">
      <img
        src="/rudy/Rudy_leaning_2_transparent.png"
        alt="Reem"
        style={{ width: 36, height: 36, mixBlendMode: 'var(--cg-blend, multiply)' as any, flexShrink: 0 }}
      />
      <span style={{ flex: 1, paddingRight: 16 }}>
        <Trans i18nKey="tip.firstReminder" components={{ b: <strong /> }} />
      </span>
      <button
        onClick={onDismiss}
        style={{ position: 'absolute', top: 6, right: 8, background: 'none', border: 'none', fontSize: '14px', cursor: 'pointer', color: appColor('tipClose'), lineHeight: 1 }}
        data-testid="button-dismiss-create-tooltip"
        aria-label={tr("tip.dismiss")}
      >✕</button>
    </div>
  );
}

export default CreateTooltip;
