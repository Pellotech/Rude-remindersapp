// "App pages": flip through every real screen as Free / Premium / Logged out, on a true-size iPhone or iPad.
// The screen is the real app running in its own frame (an iframe on this site) at the device's exact size, so
// it lays itself out exactly like on that device (phone vs iPad layout, text wrapping, pop-ups), then the whole
// device is scaled down to fit your monitor. Buttons are live: it's your real account and data.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCw, Smartphone, Tablet } from 'lucide-react';
import { PAGES, ViewMode } from '@/components/dev/PagePreview';
import { palette } from '@/lib/theme';

const GOLD = palette.gold;
const card = { background: palette.uiCard, border: `1px solid ${palette.uiSeparator}` } as const;

type Device = 'iphone' | 'ipad';
// iPhone 16 Pro (393 × 852 points) and iPad Air 11" (820 × 1180 points), the sizes the app is laid out for
const DEVICES: Record<Device, { label: string; w: number; h: number; radius: number; bezel: number; status: number; home: number; island: boolean }> = {
  iphone: { label: 'iPhone', w: 393, h: 852, radius: 55, bezel: 12, status: 54, home: 34, island: true },
  ipad: { label: 'iPad', w: 820, h: 1180, radius: 22, bezel: 18, status: 24, home: 20, island: false },
};

function StatusBar({ d }: { d: typeof DEVICES[Device] }) {
  return (
    <div style={{ height: d.status, background: '#000', color: '#fff', display: 'flex', alignItems: d.island ? 'center' : 'flex-end', justifyContent: 'space-between', padding: d.island ? '6px 34px 0' : '0 22px 4px', fontFamily: '-apple-system, system-ui, sans-serif', fontWeight: 600, fontSize: d.island ? 17 : 13, position: 'relative' }}>
      <span>9:41</span>
      {d.island && <span style={{ position: 'absolute', left: '50%', top: 11, transform: 'translateX(-50%)', width: 124, height: 36, borderRadius: 20, background: '#000', boxShadow: '0 0 0 1px #111' }} />}
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 12 }}>{[4, 6, 9, 12].map((h) => <i key={h} style={{ width: 3, height: h, background: '#fff', borderRadius: 1 }} />)}</span>
        <span style={{ width: 25, height: 12, border: '1.5px solid #fff', borderRadius: 4, padding: 1.5, boxSizing: 'border-box' }}><i style={{ display: 'block', width: '80%', height: '100%', background: '#fff', borderRadius: 1.5 }} /></span>
      </span>
    </div>
  );
}

export function AppPages() {
  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState<ViewMode>('free');
  const [device, setDevice] = useState<Device>('iphone');
  const [reload, setReload] = useState(0);
  const page = PAGES[idx];
  const groups = useMemo(() => Array.from(new Set(PAGES.map((p) => p.group))), []);
  const d = DEVICES[device];

  const go = (i: number) => {
    const n = (i + PAGES.length) % PAGES.length;
    setIdx(n);
    if (PAGES[n].bestAs) setMode(PAGES[n].bestAs!);
  };

  // Scale the whole device to fit the space we have (never bigger than real size)
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 400, h: 800 });
  useEffect(() => {
    const measure = () => setRoom({ w: box.current?.clientWidth ?? 400, h: Math.max(420, window.innerHeight - 250) });
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const outerW = d.w + d.bezel * 2, outerH = d.h + d.bezel * 2;
  const scale = Math.min(1, room.w / outerW, room.h / outerH);

  const path = page.path ? (mode === 'loggedOut' && page.path === '/' ? '/login' : page.path) : `/__preview/${page.id}`;
  const src = `${path}${path.includes('?') ? '&' : '?'}rr_preview=${mode}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {/* View as */}
        <div className="flex flex-1 min-w-[260px] rounded-xl p-1 gap-1" style={card}>
          {([['free', 'Free'], ['premium', 'Premium 👑'], ['loggedOut', 'Logged out']] as [ViewMode, string][]).map(([m, label]) => (
            <button key={m} onClick={() => setMode(m)}
              className="flex-1 rounded-lg py-2 text-sm font-semibold transition-colors"
              style={{ background: mode === m ? GOLD : 'transparent', color: mode === m ? palette.ink : palette.uiLabel4 }}
              data-testid={`view-as-${m}`}>
              {label}
            </button>
          ))}
        </div>
        {/* Device */}
        <div className="flex rounded-xl p-1 gap-1" style={card}>
          {(['iphone', 'ipad'] as Device[]).map((k) => (
            <button key={k} onClick={() => setDevice(k)} className="rounded-lg px-3 py-2 text-sm font-semibold flex items-center gap-1.5"
              style={{ background: device === k ? GOLD : 'transparent', color: device === k ? palette.ink : palette.uiLabel4 }} data-testid={`device-${k}`}>
              {k === 'iphone' ? <Smartphone className="h-4 w-4" /> : <Tablet className="h-4 w-4" />} {DEVICES[k].label}
            </button>
          ))}
        </div>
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
        <button onClick={() => setReload((n) => n + 1)} className="rounded-lg p-2.5" style={card} aria-label="Reload the screen" title="Reload"><RotateCw className="h-5 w-5 text-white" /></button>
      </div>
      <div className="flex items-center justify-between text-xs px-1" style={{ color: palette.uiLabel2 }}>
        <span>{idx + 1} / {PAGES.length} · {page.group}</span>
        <span>{d.label} {d.w} × {d.h} · {Math.round(scale * 100)}% · live: buttons do real things</span>
      </div>
      {page.note && <p className="text-xs px-1" style={{ color: palette.uiLabel3 }}>💡 {page.note}</p>}

      {/* The device: real size inside, scaled to fit */}
      <div ref={box} className="w-full flex justify-center">
        <div style={{ width: outerW * scale, height: outerH * scale }}>
          <div style={{
            width: outerW, height: outerH, transform: `scale(${scale})`, transformOrigin: 'top left',
            background: '#0b0b0c', borderRadius: d.radius + d.bezel, padding: d.bezel,
            boxShadow: '0 0 0 2px #3a3a3c, 0 18px 50px rgba(0,0,0,.55)',
          }}>
            <div style={{ width: d.w, height: d.h, borderRadius: d.radius, overflow: 'hidden', background: '#000', display: 'flex', flexDirection: 'column' }}>
              <StatusBar d={d} />
              <iframe
                key={`${src}-${device}-${reload}`}
                src={src}
                title={`${page.label} on ${d.label}`}
                style={{ width: d.w, height: d.h - d.status - d.home, border: 0, display: 'block', background: '#fff' }}
                data-testid="device-preview"
              />
              <div style={{ height: d.home, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ width: device === 'iphone' ? 134 : 200, height: 5, borderRadius: 3, background: '#fff', opacity: 0.85 }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
