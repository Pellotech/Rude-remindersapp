// "Mode pictures" (owners only): the five pictures above the mode wheel.
// Upload a new picture for any mode, and tune how all of them look (size, edge blur, fade, glow).
// Saved on the server, so every app picks it up (see server/api/modePictures.ts, lib/modeCanvas.ts).
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Upload, RotateCcw, Save } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { apiErrorText } from "@/lib/admin";
import { palette } from "@/lib/theme";
import { RudenessCanvas } from "@/components/RudenessCanvas";
import { RUDENESS_LABELS, REEL_ORDER } from "@/components/RudenessSlider";
import { useModeCanvas, lookFor, pictureSrc, DEFAULT_LOOK, type ModeLook, type ModeLookSettings } from "@/lib/modeCanvas";

const GOLD = palette.gold;
const card = { background: palette.uiCard, border: `1px solid ${palette.uiSeparator}` } as const;

type NumKey = { [K in keyof ModeLook]: ModeLook[K] extends number ? K : never }[keyof ModeLook];
const SLIDERS: { k: NumKey; label: string; min: number; max: number; unit: string; group: string }[] = [
  { k: "height", label: "Height", min: 80, max: 300, unit: "px", group: "Size" },
  { k: "zoom", label: "Zoom", min: 50, max: 200, unit: "%", group: "Size" },
  { k: "y", label: "Up / down", min: -60, max: 60, unit: "px", group: "Size" },
  { k: "blur", label: "Edge blur strength", min: 0, max: 30, unit: "px", group: "Edge blur" },
  { k: "blurSides", label: "Blur width, sides", min: 0, max: 100, unit: "px", group: "Edge blur" },
  { k: "blurTopBottom", label: "Blur width, top/bottom", min: 0, max: 80, unit: "px", group: "Edge blur" },
  { k: "solid", label: "Solid centre", min: 0, max: 100, unit: "%", group: "Fade out" },
  { k: "reach", label: "Fade reach", min: 25, max: 100, unit: "%", group: "Fade out" },
  { k: "topBottomFade", label: "Top/bottom fade", min: 0, max: 40, unit: "%", group: "Fade out" },
  { k: "tint", label: "Colour glow behind", min: 0, max: 60, unit: "%", group: "Glow" },
];

export function ModePictures() {
  const qc = useQueryClient();
  const { data, isLoading } = useModeCanvas();
  const [level, setLevel] = useState(3);
  const [sameForAll, setSameForAll] = useState(true);
  const [draft, setDraft] = useState<ModeLookSettings | null>(null);
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // start from what's saved
  useEffect(() => {
    if (data && !draft) {
      setDraft(data.settings);
      setSameForAll(!["1", "2", "3", "4", "5"].some((k) => (data.settings as any)[k]));
    }
  }, [data, draft]);

  const look = lookFor(draft ?? undefined, level);
  const setLook = (patch: Partial<ModeLook>) => {
    setDraft((d) => {
      const cur = d ?? {};
      if (sameForAll) return { all: { ...lookFor(cur, level), ...patch } };
      const next: any = { ...cur };
      for (const l of [1, 2, 3, 4, 5]) next[String(l)] = lookFor(cur, l); // split out each mode once
      next[String(level)] = { ...next[String(level)], ...patch };
      delete next.all;
      return next;
    });
  };

  const save = useMutation({
    mutationFn: () => apiRequest("/api/console/mode-canvas", { method: "PUT", body: { settings: draft } }),
    onSuccess: () => { setMsg("Saved. Apps pick it up the next time they open."); qc.invalidateQueries({ queryKey: ["/api/mode-canvas"] }); },
    onError: (e) => setMsg(apiErrorText(e, "Couldn't save")),
  });
  const upload = useMutation({
    mutationFn: (f: File) => apiRequest(`/api/console/mode-pictures/${level}`, { method: "POST", body: f, headers: { "Content-Type": f.type } }),
    onSuccess: () => { setMsg("New picture uploaded."); qc.invalidateQueries({ queryKey: ["/api/mode-canvas"] }); },
    onError: (e) => setMsg(apiErrorText(e, "Upload failed")),
  });
  const revert = useMutation({
    mutationFn: () => apiRequest(`/api/console/mode-pictures/${level}`, { method: "DELETE" }),
    onSuccess: () => { setMsg("Back to the built-in picture."); qc.invalidateQueries({ queryKey: ["/api/mode-canvas"] }); },
    onError: (e) => setMsg(apiErrorText(e, "Couldn't remove it")),
  });

  const name = (l: number) => RUDENESS_LABELS.find((x) => x.level === l)!;
  const hasUpload = !!data?.pictures?.[String(level)];
  const groups = useMemo(() => Array.from(new Set(SLIDERS.map((s) => s.group))), []);
  const dirty = JSON.stringify(draft) !== JSON.stringify(data?.settings);

  // Don't lose tuned settings: warn before leaving the page while there are unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  if (isLoading || !draft) return <Loader2 className="h-6 w-6 animate-spin" style={{ color: GOLD }} />;

  return (
    <div className="space-y-3">
      {/* The sliders only change this preview until saved: make that impossible to miss */}
      {dirty && (
        <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3" style={{ background: GOLD, color: palette.ink }}>
          <span className="text-sm font-semibold">Unsaved changes. The app still shows the old look until you save.</span>
          <button onClick={() => save.mutate()} disabled={save.isPending} className="flex items-center gap-1 rounded-lg px-4 py-2 text-sm font-bold" style={{ background: palette.ink, color: GOLD }}>
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save for everyone
          </button>
        </div>
      )}
      {msg && !dirty && <div className="rounded-xl px-4 py-2 text-sm" style={{ ...card, color: palette.uiLabel4 }}>{msg}</div>}
      {/* Mode picker (reel order) */}
      <div className="flex flex-wrap gap-1 rounded-xl p-1" style={card}>
        {REEL_ORDER.map((l) => (
          <button key={l} onClick={() => setLevel(l)} className="flex-1 rounded-lg px-2 py-2 text-sm font-semibold whitespace-nowrap"
            style={{ background: level === l ? GOLD : "transparent", color: level === l ? palette.ink : palette.uiLabel4 }}>
            {name(l).emoji} {name(l).label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {/* Live preview, cream like the app */}
        <div className="rounded-xl p-4" style={card}>
          <div className="mx-auto rounded-[22px] p-3" style={{ maxWidth: 360, background: palette.cream }}>
            <div className="rolodex-top-slot" style={{ height: look.height }}>
              <RudenessCanvas level={level} lookOverride={draft} />
            </div>
            <div className="mt-2 rounded-2xl px-3 py-4 text-center text-sm font-semibold" style={{ background: palette.creamLight, color: palette.brown ?? "#6B3410" }}>
              {name(level).label} {name(level).emoji}
            </div>
          </div>

          {/* The picture itself */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <img src={pictureSrc(level, data?.pictures)} alt="" className="h-12 w-20 rounded object-cover" style={{ background: palette.uiRaised }} />
            <div className="flex-1 text-xs" style={{ color: palette.uiLabel2 }}>
              {hasUpload ? "Uploaded picture" : "Built-in picture"} · PNG, JPEG or WebP, up to 6 MB. Wide pictures (16:9) work best; see-through PNGs get the colour glow.
            </div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.currentTarget.value = ""; }} />
            <button onClick={() => fileRef.current?.click()} disabled={upload.isPending}
              className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold" style={{ background: GOLD, color: palette.ink }}>
              {upload.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} New picture
            </button>
            {hasUpload && (
              <button onClick={() => revert.mutate()} disabled={revert.isPending}
                className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm" style={{ background: palette.uiRaised, color: palette.uiLabel4 }}>
                <RotateCcw className="h-4 w-4" /> Use built-in
              </button>
            )}
          </div>
        </div>

        {/* Look settings */}
        <div className="rounded-xl p-4 space-y-3" style={card}>
          <label className="flex items-center gap-2 text-sm text-white">
            <input type="checkbox" checked={sameForAll} onChange={(e) => {
              const on = e.target.checked; setSameForAll(on);
              if (on) setDraft({ all: lookFor(draft, level) }); // the mode on screen becomes the look for all five
            }} />
            Same look for all 5 modes
          </label>
          {groups.map((g) => (
            <div key={g}>
              <p className="text-xs uppercase tracking-wide mb-1" style={{ color: palette.uiLabel2 }}>{g}</p>
              {SLIDERS.filter((s) => s.group === g).map((s) => (
                <label key={s.k} className="grid items-center gap-2 py-1 text-sm" style={{ gridTemplateColumns: "150px 1fr 56px", color: palette.uiLabel4 }}>
                  <span>{s.label}</span>
                  <input type="range" min={s.min} max={s.max} value={look[s.k]} onChange={(e) => setLook({ [s.k]: Number(e.target.value) } as any)} />
                  <span className="text-right tabular-nums">{look[s.k]}{s.unit}</span>
                </label>
              ))}
            </div>
          ))}
          <div className="flex flex-wrap gap-4 text-sm" style={{ color: palette.uiLabel4 }}>
            <label className="flex items-center gap-2"><input type="checkbox" checked={look.fadeOut} onChange={(e) => setLook({ fadeOut: e.target.checked })} /> Fade out edges</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={look.rectFade} onChange={(e) => setLook({ rectFade: e.target.checked })} /> Straight-edged fade</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={look.shadow} onChange={(e) => setLook({ shadow: e.target.checked })} /> Soft shadow</label>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button onClick={() => save.mutate()} disabled={!dirty || save.isPending}
              className="flex items-center gap-1 rounded-lg px-4 py-2 text-sm font-semibold"
              style={{ background: dirty ? GOLD : palette.uiRaised, color: dirty ? palette.ink : palette.uiLabel2 }}>
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save for everyone
            </button>
            <button onClick={() => { setDraft({ all: { ...DEFAULT_LOOK } }); setSameForAll(true); }}
              className="rounded-lg px-3 py-2 text-sm" style={{ background: palette.uiRaised, color: palette.uiLabel4 }}>
              Reset to default look
            </button>
            {msg && <span className="text-xs" style={{ color: palette.uiLabel2 }}>{msg}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ModePictures;
