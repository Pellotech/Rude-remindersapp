// "Mode characters" (owners only, behind the console passcode): who Reem is in each of the five modes.
// The AI reads the character, the Always / Never rules and the example lines for every Premium reminder,
// and makes as many responses (and sentences per response) as set here. See server/services/modeCharacters.ts.
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, RotateCcw, Undo2, Sparkles, Minus, Plus } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { apiErrorText } from "@/lib/admin";
import { palette } from "@/lib/theme";

type Character = { character: string; always: string[]; never: string[]; examples: string[]; names: string[]; namesMen: string[]; namesWomen: string[]; nameUse: string; lines: number; responses: number };
type All = Record<"1" | "2" | "3" | "4" | "5", Character>;
const MODES: { k: keyof All; name: string; emoji: string }[] = [
  { k: "1", name: "Sympathy", emoji: "😊" }, { k: "2", name: "Motivational", emoji: "🔥" }, { k: "3", name: "Sarcastic", emoji: "😏" },
  { k: "4", name: "Bold Mode", emoji: "😤" }, { k: "5", name: "Rude Mode", emoji: "💀" },
];
const GOLD = palette.gold;
const card = { background: palette.uiCard, border: `1px solid ${palette.uiSeparator}` } as const;
const field = { background: palette.uiRaised, border: `1px solid ${palette.uiSeparator}`, color: "#fff" } as const;
const toLines = (a: string[]) => a.join("\n");
const fromLines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

function Stepper({ label, hint, value, min, max, onChange }: { label: string; hint: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const btn = "w-8 h-8 rounded-lg grid place-items-center disabled:opacity-30";
  return (
    <div>
      <div className="text-xs mb-1" style={{ color: palette.uiLabel2 }}>{label}</div>
      <div className="flex items-center gap-3">
        <button type="button" className={btn} style={field} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus className="h-4 w-4" /></button>
        <span className="text-lg font-bold text-white w-5 text-center">{value}</span>
        <button type="button" className={btn} style={field} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus className="h-4 w-4" /></button>
      </div>
      <div className="text-[11px] mt-1" style={{ color: palette.uiLabel3 }}>{hint}</div>
    </div>
  );
}

export function ModeCharacters() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery<{ characters: All; defaults: All; savedAt: string | null }>({ queryKey: ["/api/console/mode-characters"] });
  const [draft, setDraft] = useState<All | null>(null);
  const [mode, setMode] = useState<keyof All>("4");
  const [msg, setMsg] = useState("");
  const [task, setTask] = useState("call the dentist");
  const [tried, setTried] = useState<string[] | null>(null);
  // the three lists are edited as plain text (one per line), so typing a new line doesn't jump around
  type Lists = { always: string; never: string; examples: string; names: string; namesMen: string; namesWomen: string };
  const [text, setText] = useState<Lists>({ always: "", never: "", examples: "", names: "", namesMen: "", namesWomen: "" });
  const [tryName, setTryName] = useState("Mohammed");
  const [tryGender, setTryGender] = useState<"" | "male" | "female">("");

  useEffect(() => { if (data && !draft) setDraft(data.characters); }, [data, draft]);
  const cur = draft?.[mode];
  const listsOf = (c: Character): Lists => ({ always: toLines(c.always), never: toLines(c.never), examples: toLines(c.examples), names: toLines(c.names ?? []), namesMen: toLines(c.namesMen ?? []), namesWomen: toLines(c.namesWomen ?? []) });
  useEffect(() => { if (cur) setText(listsOf(cur)); setTried(null); }, [mode, draft === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch: Partial<Character>) => setDraft((d) => (d ? { ...d, [mode]: { ...d[mode], ...patch } } : d));
  const setList = (k: keyof Lists, v: string) => { setText((t) => ({ ...t, [k]: v })); set({ [k]: fromLines(v) } as any); };
  const replaceMode = (c: Character) => { set(c); setText(listsOf(c)); };

  const save = useMutation({
    mutationFn: () => apiRequest("/api/console/mode-characters", { method: "PUT", body: { characters: draft } }),
    onSuccess: (r: any) => { setMsg("Saved. New reminders use it within a minute."); setDraft(r.characters); qc.setQueryData(["/api/console/mode-characters"], (o: any) => ({ ...o, characters: r.characters, savedAt: r.savedAt })); },
    onError: (e) => setMsg(apiErrorText(e, "Couldn't save")),
  });
  const tryIt = useMutation({
    mutationFn: () => apiRequest("/api/console/mode-characters/try", { method: "POST", body: { level: Number(mode), task, character: cur, name: tryName, gender: tryGender } }),
    onSuccess: (r: any) => setTried(r.responses || []),
    onError: (e) => { setTried(null); setMsg(apiErrorText(e, "The try didn't work")); },
  });

  if (isLoading || !draft || !cur) return error ? <p className="text-sm" style={{ color: "#FCA5A5" }}>{apiErrorText(error, "Couldn't load")}</p> : <Loader2 className="h-5 w-5 animate-spin text-white" />;
  const dirty = JSON.stringify(draft) !== JSON.stringify(data!.characters);
  const modeDirty = JSON.stringify(draft[mode]) !== JSON.stringify(data!.characters[mode]);

  return (
    <div className="space-y-4 max-w-3xl">
      <p className="text-sm" style={{ color: palette.uiLabel2 }}>
        Who Reem is in each mode. The AI reads this for every Premium reminder. Describe the character with traits, not real people's names; the example lines teach the voice (the AI never copies them word for word). Free users keep their ready-made lines.
      </p>

      <div className="flex flex-wrap gap-2">
        {MODES.map((m) => {
          const changed = JSON.stringify(draft[m.k]) !== JSON.stringify(data!.characters[m.k]);
          return (
            <button key={m.k} type="button" onClick={() => setMode(m.k)} className="px-3.5 py-1.5 rounded-full text-sm font-semibold"
              style={mode === m.k ? { background: GOLD, color: palette.ink } : { ...field }}>
              {m.emoji} {m.name}{changed ? " •" : ""}
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl p-4 space-y-4" style={card}>
        <div>
          <div className="text-xs mb-1" style={{ color: palette.uiLabel2 }}>Character: who Reem is in this mode</div>
          <textarea value={cur.character} onChange={(e) => set({ character: e.target.value })} maxLength={1500} rows={5}
            className="w-full rounded-lg px-3 py-2 text-sm" style={field} data-testid="input-mc-character" />
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <div className="text-xs mb-1" style={{ color: palette.uiLabel2 }}>Always (one rule per line)</div>
            <textarea value={text.always} onChange={(e) => setList("always", e.target.value)} rows={5} className="w-full rounded-lg px-3 py-2 text-sm" style={field} />
          </div>
          <div>
            <div className="text-xs mb-1" style={{ color: palette.uiLabel2 }}>Never (one rule per line)</div>
            <textarea value={text.never} onChange={(e) => setList("never", e.target.value)} rows={5} className="w-full rounded-lg px-3 py-2 text-sm" style={field} />
            <div className="text-[11px] mt-1" style={{ color: palette.uiLabel3 }}>Always added for every mode: no real people's names, never pretending to be or quoting a real person.</div>
          </div>
        </div>

        <div>
          <div className="text-xs mb-1" style={{ color: palette.uiLabel2 }}>Names Reem calls the person in this mode (one per line, up to 15)</div>
          <textarea value={text.names} onChange={(e) => setList("names", e.target.value)} rows={3} className="w-full rounded-lg px-3 py-2 text-sm" style={field}
            placeholder={"champ\nboss"} data-testid="input-mc-names" />
          <div className="text-[11px] mt-1" style={{ color: palette.uiLabel3 }}>Used now and then, not in every response. Leave it empty and Reem won't use a nickname in this mode.</div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <div className="text-xs mb-1" style={{ color: palette.uiLabel2 }}>Extra names for men (one per line)</div>
            <textarea value={text.namesMen} onChange={(e) => setList("namesMen", e.target.value)} rows={2} className="w-full rounded-lg px-3 py-2 text-sm" style={field} placeholder={"big guy\nking"} />
          </div>
          <div>
            <div className="text-xs mb-1" style={{ color: palette.uiLabel2 }}>Extra names for women (one per line)</div>
            <textarea value={text.namesWomen} onChange={(e) => setList("namesWomen", e.target.value)} rows={2} className="w-full rounded-lg px-3 py-2 text-sm" style={field} placeholder={"girl\nqueen"} />
          </div>
        </div>
        <div className="text-[11px] -mt-2" style={{ color: palette.uiLabel3 }}>Only for people who picked "Man" or "Woman" in Personal Info. Everyone else gets no gendered words at all.</div>

        <div>
          <div className="text-xs mb-1" style={{ color: palette.uiLabel2 }}>How this mode says their own name ({"{name}"} = their nickname, or first name)</div>
          <input value={cur.nameUse ?? ""} onChange={(e) => set({ nameUse: e.target.value })} maxLength={300} className="w-full rounded-lg px-3 py-2 text-sm" style={field}
            placeholder={'Bark it like a drill sergeant: "{name}! Move!"'} data-testid="input-mc-name-use" />
          <div className="text-[11px] mt-1" style={{ color: palette.uiLabel3 }}>Reem uses their name in about one response per reminder.</div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Stepper label="Sentences per response" hint="1 = one punchy line" value={cur.lines} min={1} max={4} onChange={(n) => set({ lines: n })} />
          <Stepper label="Responses per reminder" hint="Reem reads the first 2 out loud" value={cur.responses} min={1} max={6} onChange={(n) => set({ responses: n })} />
        </div>

        <div>
          <div className="text-xs mb-1" style={{ color: palette.uiLabel2 }}>Example lines (one per line, up to 20) · {cur.examples.length}</div>
          <textarea value={text.examples} onChange={(e) => setList("examples", e.target.value)} rows={7} className="w-full rounded-lg px-3 py-2 text-sm" style={field} data-testid="input-mc-examples" />
        </div>

        <div className="rounded-xl p-3 space-y-2" style={{ background: palette.uiRaised }}>
          <div className="text-xs" style={{ color: palette.uiLabel2 }}>Try it: see what this mode writes (with your unsaved changes) before you save</div>
          <div className="flex flex-wrap gap-2 items-center text-xs" style={{ color: palette.uiLabel2 }}>
            Test as
            <input value={tryName} onChange={(e) => setTryName(e.target.value)} maxLength={40} className="rounded-lg px-2 py-1 text-sm w-32" style={field} placeholder="(no name)" />
            <select value={tryGender} onChange={(e) => setTryGender(e.target.value as any)} className="rounded-lg px-2 py-1 text-sm" style={field}>
              <option value="">Just their name</option><option value="male">Man</option><option value="female">Woman</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input value={task} onChange={(e) => setTask(e.target.value)} maxLength={200} className="flex-1 rounded-lg px-3 py-2 text-sm" style={field} placeholder="A task, e.g. call the dentist" />
            <button type="button" onClick={() => { setMsg(""); tryIt.mutate(); }} disabled={tryIt.isPending || !task.trim()}
              className="px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50" style={{ background: GOLD, color: palette.ink }}>
              {tryIt.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Try it
            </button>
          </div>
          {tried && (tried.length ? tried.map((t, i) => <div key={i} className="rounded-lg px-3 py-2 text-sm" style={{ background: "#fff", color: palette.ink }}>{t}</div>)
            : <div className="text-sm" style={{ color: palette.uiLabel2 }}>No lines came back. Try again.</div>)}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => { setMsg(""); save.mutate(); }} disabled={!dirty || save.isPending}
          className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 disabled:opacity-40" style={{ background: GOLD, color: palette.ink }}>
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save for everyone
        </button>
        <button type="button" onClick={() => replaceMode(data!.characters[mode])} disabled={!modeDirty}
          className="px-4 py-2 rounded-lg text-sm flex items-center gap-1.5 disabled:opacity-40 text-white" style={field}>
          <Undo2 className="h-4 w-4" /> Undo changes to this mode
        </button>
        <button type="button" onClick={() => replaceMode(data!.defaults[mode])}
          className="px-4 py-2 rounded-lg text-sm flex items-center gap-1.5 text-white" style={field}>
          <RotateCcw className="h-4 w-4" /> Back to the default character
        </button>
      </div>
      {msg && <p className="text-sm" style={{ color: palette.uiLabel2 }}>{msg}</p>}
      {data!.savedAt && <p className="text-xs" style={{ color: palette.uiLabel3 }}>Last saved {new Date(data!.savedAt).toLocaleString()}. Every save is in the Audit log.</p>}
    </div>
  );
}
