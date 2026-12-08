// "App pages": flip through every real screen as Free / Premium / Logged out (moved here from Dev Space).
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { PagePreview, PAGES, ViewMode } from '@/components/dev/PagePreview';
import { palette } from '@/lib/theme';

const GOLD = palette.gold;
const card = { background: palette.uiCard, border: `1px solid ${palette.uiSeparator}` } as const;

export function AppPages() {
  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState<ViewMode>('free');
  const [popupClosed, setPopupClosed] = useState(false);
  const page = PAGES[idx];
  const groups = useMemo(() => Array.from(new Set(PAGES.map((p) => p.group))), []);

  const go = (i: number) => {
    const n = (i + PAGES.length) % PAGES.length;
    setIdx(n);
    setPopupClosed(false);
    if (PAGES[n].bestAs) setMode(PAGES[n].bestAs!);
  };

  return (
    <div className="space-y-3">
      {/* View as */}
      <div className="flex rounded-xl p-1 gap-1" style={card}>
        {([['free', 'Free'], ['premium', 'Premium 👑'], ['loggedOut', 'Logged out']] as [ViewMode, string][]).map(([m, label]) => (
          <button key={m} onClick={() => { setMode(m); setPopupClosed(false); }}
            className="flex-1 rounded-lg py-2 text-sm font-semibold transition-colors"
            style={{ background: mode === m ? GOLD : 'transparent', color: mode === m ? palette.ink : palette.uiLabel4 }}
            data-testid={`view-as-${m}`}>
            {label}
          </button>
        ))}
      </div>

      {/* Page picker + flip arrows */}
      <div className="flex items-center gap-2">
        <button onClick={() => go(idx - 1)} className="rounded-lg p-2.5" style={card} aria-label="Previous page"><ChevronLeft className="h-5 w-5 text-white" /></button>
        <select value={page.id} onChange={(e) => go(PAGES.findIndex((p) => p.id === e.target.value))}
          className="flex-1 min-w-0 rounded-lg px-3 py-2.5 text-sm text-white outline-none" style={{ ...card, background: palette.uiCard }}
          data-testid="select-dev-page">
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {PAGES.filter((p) => p.group === g).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </optgroup>
          ))}
        </select>
        <button onClick={() => go(idx + 1)} className="rounded-lg p-2.5" style={card} aria-label="Next page"><ChevronRight className="h-5 w-5 text-white" /></button>
      </div>
      <div className="flex items-center justify-between text-xs px-1" style={{ color: palette.uiLabel2 }}>
        <span>{idx + 1} / {PAGES.length} · {page.group}</span>
        <span>Live — buttons do real things</span>
      </div>
      {page.note && <p className="text-xs px-1" style={{ color: palette.uiLabel3 }}>💡 {page.note}</p>}

      {page.render && popupClosed ? (
        <div className="mx-auto flex flex-col items-center justify-center gap-3 rounded-[32px]" style={{ maxWidth: 390, height: 300, border: `3px dashed ${GOLD}` }}>
          <p className="text-sm" style={{ color: palette.uiLabel3 }}>Pop-up closed</p>
          <button onClick={() => setPopupClosed(false)} className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold" style={{ background: GOLD, color: palette.ink }}>
            <RotateCcw className="h-4 w-4" /> Show it again
          </button>
        </div>
      ) : (
        <PagePreview page={page} mode={mode} onClosePopup={() => setPopupClosed(true)} />
      )}
    </div>
  );
}
