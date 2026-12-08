// Reminder Lab: the creator's library of intro / landing lines (Free, Premium or Both) + a live tester.
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2, Plus, Play } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { apiErrorText } from "@/lib/admin";
import { palette } from "@/lib/theme";

const GOLD = palette.gold;
const card = { background: palette.uiCard, border: `1px solid ${palette.uiSeparator}` } as const;
const LEVELS = [["any", "Any level"], ["1", "1 Sympathy"], ["2", "2 Motivational"], ["3", "3 Sarcastic"], ["4", "4 Harsh"], ["5", "5 Savage"]] as const;
const TIER_LABEL: Record<string, string> = { free: "Free", premium: "Premium 👑", both: "Both" };
const sel = "rounded-lg px-3 py-2.5 text-sm text-white outline-none";

function Library() {
  const qc = useQueryClient();
  const [f, setF] = useState({ tier: "", level: "", kind: "", q: "" });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const key = `/api/console/lines${qs ? `?${qs}` : ""}`;
  const { data, isLoading } = useQuery<any>({ queryKey: [key] });
  const refresh = () => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/api/console/lines") });

  const [form, setForm] = useState({ kind: "intro", tier: "both", level: "any", text: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const add = useMutation({
    mutationFn: () => apiRequest("/api/console/lines", { method: "POST", body: { kind: form.kind, tier: form.tier, level: form.level, texts: form.text.split("\n").map((t) => t.trim()).filter(Boolean) } }),
    onSuccess: (r: any) => {
      setMsg({ ok: true, text: `Added ${r.added} line${r.added === 1 ? "" : "s"}${r.skipped?.length ? ` · skipped: ${r.skipped.join("; ")}` : ""}` });
      setForm({ ...form, text: "" }); refresh();
    },
    onError: (e) => setMsg({ ok: false, text: apiErrorText(e) }),
  });
  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) => apiRequest(`/api/console/lines/${id}`, { method: "PATCH", body }),
    onSuccess: refresh, onError: (e) => setMsg({ ok: false, text: apiErrorText(e) }),
  });
  const del = useMutation({ mutationFn: (id: string) => apiRequest(`/api/console/lines/${id}`, { method: "DELETE" }), onSuccess: refresh });

  return (
    <div className="space-y-4">
      <div className="rounded-xl p-4 space-y-3" style={card}>
        <div className="text-sm font-semibold text-white">Add lines</div>
        <p className="text-xs" style={{ color: palette.uiLabel3 }}>
          <b>Intro</b> = opens the message ("Hey champ, I know it's been a rough day…"). <b>Landing</b> = closes it ("…now go.").
          Free users get these wrapped around the stock message. For Premium they are examples of your voice that the AI learns from (it writes its own).
          Use <code>{"{task}"}</code> to place the user's task inside a line, e.g. "Hey champ, rough day, but {"{task}"} still needs doing." A line with {"{task}"} stands alone as a whole message.
        </p>
        <div className="flex flex-wrap gap-2">
          <select className={sel} style={card} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="intro">Intro</option><option value="landing">Landing</option></select>
          <select className={sel} style={card} value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}><option value="both">Free + Premium</option><option value="free">Free only</option><option value="premium">Premium only</option></select>
          <select className={sel} style={card} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>{LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
        <textarea value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} rows={4} placeholder={"One line per row. Paste many at once.\nHey champ, I know it's been a rough day."}
          className="w-full rounded-lg px-3 py-2.5 text-sm text-white outline-none" style={card} />
        <div className="flex items-center gap-3">
          <button onClick={() => add.mutate()} disabled={!form.text.trim() || add.isPending} className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-40" style={{ background: GOLD, color: palette.ink }}>
            <Plus className="h-4 w-4" />{add.isPending ? "Adding…" : "Add"}
          </button>
          {msg && <span className="text-xs" style={{ color: msg.ok ? palette.uiLabel4 : palette.red }}>{msg.text}</span>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <select className={sel} style={card} value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })}><option value="">All audiences</option><option value="free">Free</option><option value="premium">Premium</option><option value="both">Both</option></select>
        <select className={sel} style={card} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="">Intros + landings</option><option value="intro">Intros</option><option value="landing">Landings</option></select>
        <select className={sel} style={card} value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}><option value="">All levels</option>{LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <input className={`${sel} flex-1 min-w-[160px]`} style={card} placeholder="Search lines" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
      </div>

      <div className="rounded-xl overflow-hidden" style={card}>
        {isLoading ? <div className="p-4"><Loader2 className="h-5 w-5 animate-spin" style={{ color: GOLD }} /></div> :
          (data?.rows ?? []).length === 0 ? <p className="p-4 text-sm" style={{ color: palette.uiLabel3 }}>No lines yet. Add your first above.</p> :
          (data.rows as any[]).map((l) => (
            <div key={l.id} className="flex items-start gap-3 px-3 py-2.5 border-t first:border-t-0" style={{ borderColor: palette.uiSeparator, opacity: l.active ? 1 : 0.45 }}>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-white break-words">{l.text}</p>
                <p className="text-[11px] mt-0.5" style={{ color: palette.uiLabel3 }}>
                  {l.kind === "intro" ? "Intro" : "Landing"} · {TIER_LABEL[l.tier]} · {l.level ? LEVELS[l.level][1] : "Any level"}
                </p>
              </div>
              <select className="rounded-md px-1.5 py-1 text-xs text-white" style={card} value={l.tier} onChange={(e) => patch.mutate({ id: l.id, body: { tier: e.target.value } })} title="Who gets it">
                <option value="both">Both</option><option value="free">Free</option><option value="premium">Premium</option>
              </select>
              <button onClick={() => patch.mutate({ id: l.id, body: { active: !l.active } })} className="text-xs rounded-md px-2 py-1" style={card}>{l.active ? "On" : "Off"}</button>
              <button onClick={() => del.mutate(l.id)} aria-label="Delete line"><Trash2 className="h-4 w-4" style={{ color: palette.red }} /></button>
            </div>
          ))}
      </div>
    </div>
  );
}

function TryIt() {
  const [task, setTask] = useState("finish my homework");
  const [level, setLevel] = useState(3);
  const [tier, setTier] = useState<"free" | "premium">("free");
  const [out, setOut] = useState<{ responses: string[]; examples: string[] } | null>(null);
  const [err, setErr] = useState("");
  const run = useMutation({
    mutationFn: () => apiRequest("/api/console/lab/preview", { method: "POST", body: { task, level, tier } }),
    onSuccess: (r: any) => { setErr(""); setOut(r); }, onError: (e) => { setOut(null); setErr(apiErrorText(e)); },
  });
  return (
    <div className="space-y-4">
      <div className="rounded-xl p-4 space-y-3" style={card}>
        <div className="flex rounded-xl p-1 gap-1 w-fit" style={{ background: palette.uiRaised }}>
          {(["free", "premium"] as const).map((t) => (
            <button key={t} onClick={() => setTier(t)} className="rounded-lg px-4 py-1.5 text-sm font-semibold" style={{ background: tier === t ? GOLD : "transparent", color: tier === t ? palette.ink : palette.uiLabel4 }}>{t === "free" ? "Free" : "Premium 👑"}</button>
          ))}
        </div>
        <input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Type a reminder, e.g. take out the trash" className="w-full rounded-lg px-3 py-2.5 text-sm text-white outline-none" style={card} />
        <div className="flex flex-wrap items-center gap-2">
          <select className={sel} style={card} value={level} onChange={(e) => setLevel(Number(e.target.value))}>{LEVELS.slice(1).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <button onClick={() => run.mutate()} disabled={run.isPending || task.trim().length < 2} className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-40" style={{ background: GOLD, color: palette.ink }}>
            {run.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Generate
          </button>
          <span className="text-xs" style={{ color: palette.uiLabel3 }}>{tier === "premium" ? "Uses the AI (counts toward the daily AI budget)." : "Stock messages dressed with your Free lines."} Nothing is saved.</span>
        </div>
      </div>
      {err && <p className="text-sm" style={{ color: palette.red }}>{err}</p>}
      {out && (
        <div className="space-y-3">
          <div className="rounded-xl p-4 space-y-2" style={card}>
            {out.responses.length === 0 && <p className="text-sm" style={{ color: palette.uiLabel3 }}>No messages came back.</p>}
            {out.responses.map((r, i) => <p key={i} className="text-sm text-white">{i + 1}. {r}</p>)}
            <p className="text-xs pt-1" style={{ color: palette.uiLabel3 }}>Hit Generate again for a different draw.</p>
          </div>
          {tier === "premium" && (
            <div className="rounded-xl p-4" style={card}>
              <p className="text-sm font-semibold text-white mb-1">Your lines the AI was shown</p>
              {out.examples.length === 0 ? <p className="text-xs" style={{ color: palette.uiLabel3 }}>None for this level yet, so the AI wrote these on its own. Add Premium lines in the Library.</p> :
                out.examples.map((e, i) => <p key={i} className="text-xs" style={{ color: palette.uiLabel4 }}>• {e}</p>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ReminderLab() {
  const [tab, setTab] = useState<"library" | "try">("library");
  return (
    <div className="space-y-4">
      <div className="flex rounded-xl p-1 gap-1 w-fit" style={card}>
        {([["library", "Line library"], ["try", "Try it"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className="rounded-lg px-4 py-1.5 text-sm font-semibold" style={{ background: tab === id ? GOLD : "transparent", color: tab === id ? palette.ink : palette.uiLabel4 }}>{label}</button>
        ))}
      </div>
      {tab === "library" ? <Library /> : <TryIt />}
    </div>
  );
}
