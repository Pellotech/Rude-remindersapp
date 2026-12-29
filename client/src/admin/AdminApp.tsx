// Bold Box admin console: its own site (admin.rudeboxreminders.com or /console), sidebar navigation.
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard, Users, Send, Crown, Gauge, ToggleLeft, ThumbsUp, UserCog, ScrollText,
  Lock, LogOut, Loader2, Shield, Search, Clock, LayoutGrid, FlaskConical, BarChart3, Image as ImageIcon, Drama,
} from "lucide-react";
import { apiRequest, setAuthToken, clearAuthToken, getAuthToken } from "@/lib/queryClient";
import { apiErrorText } from "@/lib/admin";
import { palette } from "@/lib/theme";
import { WindTunnel } from "@/components/admin/WindTunnel";
import { AdminCosts } from "@/components/admin/AdminCosts";
import { AdminFeatureFlags } from "@/components/admin/AdminFeatureFlags";
import { AdminHits } from "@/components/admin/AdminHits";
import { DevWhitelist } from "@/components/dev/DevWhitelist";
import { AppPages } from "./AppPages";
import { ReminderLab } from "./ReminderLab";
import { ModePictures } from "./ModePictures";
import { ModeCharacters } from "./ModeCharacters";

const GOLD = palette.gold;
const SESSION_KEY = "dev_space_session";
const card = { background: palette.uiCard, border: `1px solid ${palette.uiSeparator}` } as const;

type Me = { email: string; role: string; perms: string[]; needsPasscode: boolean };
type PageDef = { id: string; label: string; icon: any; perm: string; group: string; render?: () => JSX.Element; soon?: boolean };

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl p-4" style={card}>{children}</div>;
}

function Dashboard() {
  const { data, isLoading, error } = useQuery<any>({ queryKey: ["/api/console/dashboard"] });
  if (isLoading) return <Loader2 className="h-6 w-6 animate-spin" style={{ color: GOLD }} />;
  if (error || !data) return <p style={{ color: palette.red }}>Couldn't load the dashboard.</p>;
  const tiles = [
    ["Users", data.users.total], ["New today", data.users.today], ["New this week", data.users.week],
    ["Paying", data.users.paid], ["Premium list", data.users.whitelisted], ["Reminders", data.reminders.total],
    ["Reminders today", data.reminders.today], ["Completed", data.reminders.completed],
  ];
  const max = Math.max(1, ...data.signups.map((s: any) => s.n));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tiles.map(([l, v]) => (
          <div key={l as string} className="rounded-xl p-4" style={card}>
            <div className="text-2xl font-bold text-white">{v as number}</div>
            <div className="text-xs mt-1" style={{ color: palette.uiLabel3 }}>{l}</div>
          </div>
        ))}
      </div>
      <Panel>
        <div className="text-sm font-semibold text-white mb-3">Signups, last 14 days</div>
        <div className="flex items-end gap-1.5 h-28">
          {data.signups.map((s: any) => (
            <div key={s.day} className="flex-1 flex flex-col items-center justify-end h-full" title={`${s.day}: ${s.n}`}>
              <div className="w-full rounded-t" style={{ height: `${(s.n / max) * 100}%`, minHeight: s.n ? 4 : 1, background: GOLD }} />
            </div>
          ))}
        </div>
      </Panel>
      <Panel>
        <div className="text-sm font-semibold text-white mb-2">Needs attention</div>
        {data.attention.length === 0
          ? <p className="text-sm" style={{ color: palette.uiLabel3 }}>Nothing right now.</p>
          : data.attention.map((a: any, i: number) => <p key={i} className="text-sm text-white">• {a.text}</p>)}
      </Panel>
    </div>
  );
}

function Bars({ rows, label, value }: { rows: any[]; label: (r: any) => string; value: (r: any) => number }) {
  const max = Math.max(1, ...rows.map(value));
  return (
    <div className="flex items-end gap-1.5 h-28">
      {rows.map((r, i) => (
        <div key={i} className="flex-1 flex flex-col items-center justify-end h-full" title={`${label(r)}: ${value(r)}`}>
          <div className="w-full rounded-t" style={{ height: `${(value(r) / max) * 100}%`, minHeight: value(r) ? 4 : 1, background: GOLD }} />
          <div className="text-[10px] mt-1 truncate w-full text-center" style={{ color: palette.uiLabel3 }}>{label(r)}</div>
        </div>
      ))}
    </div>
  );
}

function UsagePage() {
  const { data, isLoading, error } = useQuery<any>({ queryKey: ["/api/console/usage"] });
  if (isLoading) return <Loader2 className="h-6 w-6 animate-spin" style={{ color: GOLD }} />;
  if (error || !data) return <p style={{ color: palette.red }}>Couldn't load usage.</p>;
  const t = data.totals;
  const tiles: [string, string | number, string?][] = [
    ["Active today", data.active.dau, "made a reminder in 24h"], ["Active this week", data.active.wau], ["Active this month", data.active.mau],
    ["Activated", `${t.activationPct}%`, `${t.usersWithReminder} of ${t.users} users made a reminder`],
    ["Completion rate", `${t.completionPct}%`, "reminders marked done"], ["It Hit rate", `${t.hitPct}%`, "of completed reminders"],
    ["Avg per active user", t.avgPerActiveUser, "reminders"], ["Free users at limit", t.freeAtLimit, "15+ reminders this month (upgrade group)"],
  ];
  return (
    <div className="space-y-4">
      <p className="text-xs" style={{ color: palette.uiLabel3 }}>"Active" means created a reminder. App opens and screen visits aren't tracked yet.</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tiles.map(([l, v, sub]) => (
          <div key={l} className="rounded-xl p-4" style={card}>
            <div className="text-2xl font-bold text-white">{v}</div>
            <div className="text-xs mt-1 text-white">{l}</div>
            {sub && <div className="text-[11px] mt-0.5" style={{ color: palette.uiLabel3 }}>{sub}</div>}
          </div>
        ))}
      </div>
      <Panel><div className="text-sm font-semibold text-white mb-3">Reminders created per week</div>
        <Bars rows={data.weekly} label={(r) => r.week.slice(5)} value={(r) => r.reminders} /></Panel>
      <Panel><div className="text-sm font-semibold text-white mb-3">Active users per week</div>
        <Bars rows={data.weekly} label={(r) => r.week.slice(5)} value={(r) => r.activeUsers} /></Panel>
      <div className="grid md:grid-cols-2 gap-4">
        <Panel><div className="text-sm font-semibold text-white mb-3">Rudeness levels</div>
          <Bars rows={data.rudeness} label={(r) => `L${r.level}`} value={(r) => r.n} /></Panel>
        <Panel><div className="text-sm font-semibold text-white mb-2">Top voices</div>
          {data.voices.map((v: any) => <p key={v.voice} className="text-sm text-white flex justify-between"><span>{v.voice}</span><span style={{ color: palette.uiLabel3 }}>{v.n}</span></p>)}
          <p className="text-xs pt-3" style={{ color: palette.uiLabel3 }}>Multi-day reminders: {t.multiDay} · From the creator: {t.fromCreator}</p></Panel>
      </div>
    </div>
  );
}

function RevenuePage() {
  const { data, isLoading, error } = useQuery<any>({ queryKey: ["/api/console/revenue"] });
  const [q, setQ] = useState("");
  const [res, setRes] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  if (isLoading) return <Loader2 className="h-6 w-6 animate-spin" style={{ color: GOLD }} />;
  if (error || !data) return <p style={{ color: palette.red }}>Couldn't load revenue.</p>;
  const w = data.webhook, l = data.last30;
  const usd = (n: number) => `$${n.toFixed(2)}`;
  const check = async () => {
    setBusy(true); setMsg(""); setRes(null);
    try { setRes(await apiRequest(`/api/console/revenue/check?q=${encodeURIComponent(q.trim())}`)); }
    catch (e: any) { setMsg(apiErrorText(e)); }
    setBusy(false);
  };
  const fix = async () => {
    setBusy(true); setMsg("");
    try { const j = await apiRequest("/api/console/revenue/resync", { method: "POST", body: { userId: res.user.id } }); setRes({ ...res, ...j }); qc.invalidateQueries({ queryKey: ["/api/console/revenue"] }); setMsg("Database now matches RevenueCat."); }
    catch (e: any) { setMsg(apiErrorText(e)); }
    setBusy(false);
  };
  const tiles: [string, string | number, string?][] = [
    ["Paying subscribers", data.subscribers.active, "premium list members not counted"],
    ["Ending soon", data.subscribers.ending, "auto-renew off, still active"],
    ["New (30d)", l.newSubs], ["Renewals (30d)", l.renewals],
    ["Lost (30d)", l.expirations, "subscriptions that expired"],
    ["Gross (30d)", usd(l.gross), "before store fee"],
    ["Est. take-home (30d)", usd(l.net), "after store fee, estimated"],
    ["Refunds (30d)", usd(l.refunds)],
  ];
  return (
    <div className="space-y-4">
      <Panel>
        <div className="text-sm font-semibold text-white mb-1">Is RevenueCat connected?</div>
        {w.total === 0 ? (
          <p className="text-sm" style={{ color: palette.red }}>
            No RevenueCat events have reached this server yet. Premium only updates when someone buys through the app, and renewals/expirations are missed.
            In RevenueCat: Project settings → Integrations → Webhooks → URL https://api.rudeboxreminders.com/api/webhooks/revenuecat, with an Authorization header equal to REVENUECAT_WEBHOOK_SECRET.
          </p>
        ) : (
          <p className="text-sm text-white">{w.total} events received · last {new Date(w.lastAt).toLocaleString()}{w.sandbox ? ` · ${w.sandbox} sandbox (test) events excluded from money` : ""}{w.unmatched ? ` · ${w.unmatched} could not be matched to a user` : ""}</p>
        )}
        <p className="text-xs mt-2" style={{ color: palette.uiLabel3 }}>
          Webhook secret {w.secretSet ? "set" : "NOT SET (webhooks are rejected in production)"} · RevenueCat API key {w.apiKeySet ? "set" : "NOT SET (checks below can't run)"}
        </p>
      </Panel>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tiles.map(([label, v, sub]) => (
          <div key={label} className="rounded-xl p-4" style={card}>
            <div className="text-2xl font-bold text-white">{v}</div>
            <div className="text-xs mt-1 text-white">{label}</div>
            {sub && <div className="text-[11px] mt-0.5" style={{ color: palette.uiLabel3 }}>{sub}</div>}
          </div>
        ))}
      </div>
      <Panel><div className="text-sm font-semibold text-white mb-3">Gross revenue per day (30 days)</div>
        <Bars rows={data.daily} label={(r) => r.day} value={(r) => Math.round(r.usd)} /></Panel>
      <Panel>
        <div className="text-sm font-semibold text-white mb-2">Check a user against RevenueCat</div>
        <div className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="email or user id" className="flex-1 rounded-lg px-3 py-2 text-sm text-white" style={{ background: palette.uiRaised }} />
          <button disabled={busy || !q.trim()} onClick={check} className="rounded-lg px-4 py-2 text-sm font-semibold" style={{ background: GOLD, color: "#000" }}>Check</button>
        </div>
        {msg && <p className="text-sm mt-2 text-white">{msg}</p>}
        {res && (
          <div className="mt-3 text-sm text-white space-y-1">
            <p>{res.user.email}</p>
            <p>RevenueCat says: <b>{res.revenueCat.premium ? "premium" : "free"}</b>{res.revenueCat.entitlements.map((e: any) => ` · ${e.product} until ${e.expires ? new Date(e.expires).toLocaleDateString() : "no end"}`).join("")}</p>
            <p>Our database says: <b>{res.database.premium ? "premium" : "free"}</b> ({res.database.status}/{res.database.plan}{res.database.endsAt ? `, ends ${new Date(res.database.endsAt).toLocaleDateString()}` : ""})</p>
            <p style={{ color: res.match ? "#4ade80" : palette.red }}>{res.match ? "They match." : "MISMATCH."}</p>
            {!res.match && <button disabled={busy} onClick={fix} className="rounded-lg px-4 py-2 text-sm font-semibold" style={{ background: GOLD, color: "#000" }}>Fix from RevenueCat</button>}
          </div>
        )}
      </Panel>
      <Panel>
        <div className="text-sm font-semibold text-white mb-2">Recent events</div>
        {data.recent.length === 0 && <p className="text-sm" style={{ color: palette.uiLabel3 }}>Nothing yet.</p>}
        {data.recent.map((e: any) => (
          <p key={e.id} className="text-xs text-white flex flex-wrap gap-x-3 py-1 border-b" style={{ borderColor: palette.uiSeparator }}>
            <span style={{ color: palette.uiLabel3 }}>{new Date(e.event_at).toLocaleString()}</span>
            <b>{e.type}</b><span>{e.email ?? "unknown user"}</span><span>{e.product_id ?? ""}</span>
            {e.price != null && <span>{usd(e.price)}</span>}{e.environment === "SANDBOX" && <span style={{ color: GOLD }}>sandbox</span>}
            <span style={{ color: palette.uiLabel3 }}>{e.applied ?? ""}</span>
          </p>
        ))}
      </Panel>
    </div>
  );
}

function UsersPage({ canWrite }: { canWrite: boolean }) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const { data, isLoading } = useQuery<any>({ queryKey: [`/api/console/users?q=${encodeURIComponent(term)}&limit=50`] });
  const detail = useQuery<any>({ queryKey: [`/api/console/users/${open}`], enabled: !!open });
  return (
    <div className="space-y-3">
      <form onSubmit={(e) => { e.preventDefault(); setTerm(q.trim()); }} className="flex gap-2">
        <div className="flex-1 flex items-center gap-2 rounded-lg px-3" style={card}>
          <Search className="h-4 w-4" style={{ color: palette.uiLabel3 }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search email, name or 10-digit user ID"
            className="flex-1 bg-transparent py-2.5 text-sm text-white outline-none" />
        </div>
        <button className="rounded-lg px-4 text-sm font-semibold" style={{ background: GOLD, color: palette.ink }}>Search</button>
      </form>
      {isLoading ? <Loader2 className="h-6 w-6 animate-spin" style={{ color: GOLD }} /> : (
        <div className="rounded-xl overflow-x-auto" style={card}>
          <table className="w-full text-sm text-left">
            <thead style={{ color: palette.uiLabel3 }}><tr>
              {["Email", "Name", "Plan", "Reminders", "Joined"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
            </tr></thead>
            <tbody>
              {(data?.rows ?? []).map((u: any) => (
                <tr key={u.id} onClick={() => setOpen(u.id)} className="cursor-pointer hover:bg-white/5 text-white border-t" style={{ borderColor: palette.uiSeparator }}>
                  <td className="px-3 py-2">{u.email}{u.email_verified === false && <span className="ml-2 text-xs" style={{ color: palette.uiLabel3 }}>unverified</span>}</td>
                  <td className="px-3 py-2">{[u.first_name, u.last_name].filter(Boolean).join(" ") || "—"}</td>
                  <td className="px-3 py-2">{u.whitelisted || (u.subscription_status === "active" && u.subscription_plan === "premium") ? "👑 Premium" : "Free"}</td>
                  <td className="px-3 py-2">{u.reminder_count}</td>
                  <td className="px-3 py-2">{u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-3 py-2 text-xs" style={{ color: palette.uiLabel3 }}>{data?.total ?? 0} user(s) match</div>
        </div>
      )}
      {open && (
        <Panel>
          <div className="flex justify-between mb-2">
            <div className="font-semibold text-white">User detail</div>
            <button onClick={() => setOpen(null)} className="text-xs" style={{ color: palette.uiLabel3 }}>Close</button>
          </div>
          {detail.isLoading || !detail.data ? <Loader2 className="h-5 w-5 animate-spin" style={{ color: GOLD }} /> : (
            <div className="text-sm text-white space-y-1">
              <p>{detail.data.user.email} · ID {detail.data.user.user_code ?? "—"}</p>
              <p style={{ color: palette.uiLabel3 }}>
                {detail.data.user.country ?? "no country"} · {detail.data.user.language ?? "en"} · {detail.data.user.time_zone ?? "no time zone"} ·
                plan {detail.data.user.subscription_plan}/{detail.data.user.subscription_status}{detail.data.whitelisted ? " · on premium list" : ""}
              </p>
              {detail.data.usage && (
                <div className="pt-3 space-y-2">
                  <p className="font-semibold">Usage</p>
                  <p style={{ color: palette.uiLabel3 }}>
                    {detail.data.usage.total} reminders ({detail.data.usage.last30} in 30 days) · {detail.data.usage.completionPct}% completed · {detail.data.usage.hits} It Hit ·
                    avg rudeness {detail.data.usage.avgRudeness ?? "—"} · {detail.data.usage.activeDays30} active days in 30 · favourite voice {detail.data.usage.topVoice ?? "—"}
                  </p>
                  <p style={{ color: palette.uiLabel3 }}>
                    First reminder {detail.data.usage.firstAt ? new Date(detail.data.usage.firstAt).toLocaleDateString() : "—"} · last {detail.data.usage.lastAt ? new Date(detail.data.usage.lastAt).toLocaleDateString() : "—"} ·
                    AI {detail.data.usage.ai30.calls} calls / ${detail.data.usage.ai30.usd} (30d) · uploads {detail.data.usage.uploads.files} files, {detail.data.usage.uploads.mb} MB
                  </p>
                  <Bars rows={detail.data.usage.weekly} label={(r: any) => r.week.slice(5)} value={(r: any) => r.n} />
                </div>
              )}
              <p className="pt-2 font-semibold">Latest reminders</p>
              {detail.data.reminders.length === 0 ? <p style={{ color: palette.uiLabel3 }}>None</p> :
                detail.data.reminders.map((r: any) => (
                  <p key={r.id}>{r.from_creator ? "💌 " : ""}{r.title} <span style={{ color: palette.uiLabel3 }}>· level {r.rudeness_level} · {r.completed ? "done" : "open"}</span></p>
                ))}
              {!canWrite && <p className="text-xs pt-2" style={{ color: palette.uiLabel3 }}>Your role is read-only here.</p>}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

function StaffPage() {
  const qc = useQueryClient();
  const { data } = useQuery<any>({ queryKey: ["/api/console/staff"] });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("support");
  const [msg, setMsg] = useState("");
  const add = useMutation({
    mutationFn: () => apiRequest("/api/console/staff", { method: "POST", body: { email, role } }),
    onSuccess: () => { setEmail(""); setMsg(""); qc.invalidateQueries({ queryKey: ["/api/console/staff"] }); },
    onError: (e) => setMsg(apiErrorText(e)),
  });
  const remove = useMutation({
    mutationFn: (em: string) => apiRequest("/api/console/staff", { method: "DELETE", body: { email: em } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/console/staff"] }),
  });
  return (
    <div className="space-y-4">
      <Panel>
        <div className="text-sm font-semibold text-white mb-2">Add staff</div>
        <p className="text-xs mb-3" style={{ color: palette.uiLabel3 }}>
          They need a Bold Box account with this email. Admin: users, premium, wind tunnel, costs, flags. Support: users only. Viewer: read-only dashboard, users, costs.
        </p>
        <div className="flex flex-wrap gap-2">
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@email.com"
            className="flex-1 min-w-[200px] rounded-lg px-3 py-2.5 text-sm text-white outline-none" style={card} />
          <select value={role} onChange={(e) => setRole(e.target.value)} className="rounded-lg px-3 py-2.5 text-sm text-white" style={card}>
            <option value="admin">Admin</option><option value="support">Support</option><option value="viewer">Viewer</option>
          </select>
          <button onClick={() => add.mutate()} disabled={!email || add.isPending} className="rounded-lg px-4 text-sm font-semibold disabled:opacity-40" style={{ background: GOLD, color: palette.ink }}>Add</button>
        </div>
        {msg && <p className="text-xs mt-2" style={{ color: palette.red }}>{msg}</p>}
      </Panel>
      <Panel>
        <div className="text-sm font-semibold text-white mb-2">Team</div>
        {(data?.owners ?? []).map((o: string) => <p key={o} className="text-sm text-white">👑 {o} <span style={{ color: palette.uiLabel3 }}>· owner</span></p>)}
        {(data?.staff ?? []).filter((s: any) => s.active).map((s: any) => (
          <p key={s.email} className="text-sm text-white flex items-center justify-between py-1">
            <span>{s.email} <span style={{ color: palette.uiLabel3 }}>· {s.role}</span></span>
            <button onClick={() => remove.mutate(s.email)} className="text-xs" style={{ color: palette.red }}>Remove</button>
          </p>
        ))}
      </Panel>
    </div>
  );
}

function AuditPage() {
  const { data, isLoading } = useQuery<any>({ queryKey: ["/api/console/audit?limit=200"] });
  if (isLoading) return <Loader2 className="h-6 w-6 animate-spin" style={{ color: GOLD }} />;
  const rows = data?.rows ?? [];
  return (
    <div className="rounded-xl overflow-x-auto" style={card}>
      <table className="w-full text-sm text-left">
        <thead style={{ color: palette.uiLabel3 }}><tr>{["When", "Who", "Action", "Target", "Detail"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-4" style={{ color: palette.uiLabel3 }}>Nothing logged yet.</td></tr>}
          {rows.map((r: any) => (
            <tr key={r.id} className="text-white border-t" style={{ borderColor: palette.uiSeparator }}>
              <td className="px-3 py-2 whitespace-nowrap">{new Date(r.created_at).toLocaleString()}</td>
              <td className="px-3 py-2">{r.actor_email}</td><td className="px-3 py-2">{r.action}</td>
              <td className="px-3 py-2">{r.target ?? ""}</td><td className="px-3 py-2">{r.detail ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Soon({ what }: { what: string }) {
  return <Panel><p className="text-sm text-white flex items-center gap-2"><Clock className="h-4 w-4" style={{ color: GOLD }} /> {what} is coming in the next stage.</p></Panel>;
}

function Gate({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState(""); const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      const r: any = await apiRequest("/api/auth/login", { method: "POST", body: { email, password: pw } });
      if (r?.authToken) await setAuthToken(r.authToken);
      onDone();
    } catch (x) { setErr(apiErrorText(x, "Login failed")); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "#000" }}>
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl p-6 space-y-3" style={card}>
        <Shield className="h-10 w-10 mx-auto" style={{ color: GOLD }} />
        <h1 className="text-xl font-bold text-white text-center">Bold Box Admin</h1>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="Email" autoComplete="username"
          className="w-full rounded-lg px-3 py-3 text-sm text-white outline-none" style={card} />
        <input value={pw} onChange={(e) => setPw(e.target.value)} type="password" placeholder="Password" autoComplete="current-password"
          className="w-full rounded-lg px-3 py-3 text-sm text-white outline-none" style={card} />
        {err && <p className="text-xs" style={{ color: palette.red }}>{err}</p>}
        <button disabled={busy || !email || !pw} className="w-full rounded-lg py-3 font-semibold disabled:opacity-40" style={{ background: GOLD, color: palette.ink }}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}

function PasscodeGate({ onDone, msg }: { onDone: () => void; msg?: string }) {
  const [code, setCode] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState(msg ?? "");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      const r: any = await apiRequest("/api/admin/dev-space/unlock", { method: "POST", body: { passcode: code } });
      if (r?.token) localStorage.setItem(SESSION_KEY, r.token);
      onDone();
    } catch (x) { setErr(apiErrorText(x, "Wrong passcode")); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "#000" }}>
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl p-6 space-y-3" style={card}>
        <Lock className="h-10 w-10 mx-auto" style={{ color: GOLD }} />
        <h1 className="text-xl font-bold text-white text-center">Owner passcode</h1>
        <input value={code} onChange={(e) => setCode(e.target.value)} type="password" placeholder="Passcode" autoFocus
          className="w-full rounded-lg px-3 py-3 text-sm text-white outline-none" style={card} />
        {err && <p className="text-xs" style={{ color: palette.red }}>{err}</p>}
        <button disabled={busy || !code} className="w-full rounded-lg py-3 font-semibold disabled:opacity-40" style={{ background: GOLD, color: palette.ink }}>{busy ? "Checking…" : "Unlock"}</button>
      </form>
    </div>
  );
}

export default function AdminApp() {
  const qc = useQueryClient();
  const [stage, setStage] = useState<"loading" | "login" | "passcode" | "denied" | "ready">("loading");
  const [me, setMe] = useState<Me | null>(null);
  const [page, setPage] = useState<string>(() => location.hash.replace("#", "") || "dashboard");
  const [note, setNote] = useState<string>();

  const boot = async () => {
    if (!getAuthToken()) return setStage("login");
    try {
      const m: Me = (await apiRequest("/api/console/me", { method: "GET" })) as any;
      setMe(m);
      if (m.needsPasscode) {
        const s: any = await apiRequest("/api/admin/dev-space/status", { method: "GET" });
        if (!s?.unlocked) return setStage("passcode");
      }
      setStage("ready");
    } catch (e) {
      const t = String((e as any)?.message ?? "");
      if (t.startsWith("403")) setStage("denied"); else { await clearAuthToken(); setStage("login"); }
    }
  };
  useEffect(() => { boot(); }, []);
  // A locked owner session (401 DEV_LOCKED) from any page sends us back to the passcode screen.
  useEffect(() => {
    const t = setInterval(async () => {
      if (stage !== "ready" || !me?.needsPasscode) return;
      try { const s: any = await apiRequest("/api/admin/dev-space/status", { method: "GET" }); if (!s?.unlocked) { setNote("Locked after inactivity"); setStage("passcode"); } } catch {}
    }, 60000);
    return () => clearInterval(t);
  }, [stage, me]);
  useEffect(() => { location.hash = page; }, [page]);

  const logout = async () => {
    try { await apiRequest("/api/admin/dev-space/lock", { method: "POST" }); } catch {}
    localStorage.removeItem(SESSION_KEY); await clearAuthToken(); qc.clear(); setMe(null); setStage("login");
  };

  if (stage === "loading") return <div className="min-h-screen flex items-center justify-center" style={{ background: "#000" }}><Loader2 className="h-8 w-8 animate-spin" style={{ color: GOLD }} /></div>;
  if (stage === "login") return <Gate onDone={boot} />;
  if (stage === "passcode") return <PasscodeGate msg={note} onDone={boot} />;
  if (stage === "denied" || !me) return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "#000" }}>
      <div className="max-w-sm rounded-2xl p-6 text-center space-y-3" style={card}>
        <Shield className="h-10 w-10 mx-auto" style={{ color: palette.red }} />
        <h1 className="text-xl font-bold text-white">No access</h1>
        <p className="text-sm" style={{ color: palette.uiLabel3 }}>This account isn't on the staff list. Ask an owner to add you.</p>
        <button onClick={logout} className="w-full rounded-lg py-3 text-white" style={{ background: palette.uiRaised }}>Sign out</button>
      </div>
    </div>
  );

  const can = (p: string) => me.perms.includes(p);
  const pages: PageDef[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, perm: "dashboard", group: "Overview", render: () => <Dashboard /> },
    { id: "users", label: "Users", icon: Users, perm: "users.read", group: "People", render: () => <UsersPage canWrite={can("users.write")} /> },
    { id: "usage", label: "Usage", icon: BarChart3, perm: "usage", group: "People", render: () => <UsagePage /> },
    { id: "wind", label: "Wind tunnel", icon: Send, perm: "wind", group: "People", render: () => <WindTunnel /> },
    { id: "premium", label: "Premium list", icon: Crown, perm: "premium", group: "Money", render: () => <DevWhitelist /> },
    { id: "revenue", label: "Revenue", icon: Crown, perm: "revenue", group: "Money", render: () => <RevenuePage /> },
    { id: "costs", label: "AI & costs", icon: Gauge, perm: "costs", group: "Money", render: () => <AdminCosts /> },
    { id: "hits", label: "“It Hit” feedback", icon: ThumbsUp, perm: "flags", group: "Content", render: () => <AdminHits /> },
    { id: "flags", label: "Feature flags", icon: ToggleLeft, perm: "flags", group: "System", render: () => <AdminFeatureFlags /> },
    { id: "apppages", label: "App pages", icon: LayoutGrid, perm: "apppages", group: "App", render: () => <AppPages /> },
    { id: "lab", label: "Reminder lab", icon: FlaskConical, perm: "apppages", group: "App", render: () => <ReminderLab /> },
    { id: "modechars", label: "Mode characters", icon: Drama, perm: "modechars", group: "App", render: () => <ModeCharacters /> },
    { id: "modepics", label: "Mode pictures", icon: ImageIcon, perm: "modepics", group: "App", render: () => <ModePictures /> },
    { id: "staff", label: "Staff", icon: UserCog, perm: "staff", group: "System", render: () => <StaffPage /> },
    { id: "audit", label: "Audit log", icon: ScrollText, perm: "audit", group: "System", render: () => <AuditPage /> },
  ];
  const visible = pages.filter((p) => can(p.perm));
  const current = visible.find((p) => p.id === page) ?? visible[0];
  const groups = Array.from(new Set(visible.map((p) => p.group)));

  return (
    <div className="min-h-screen flex" style={{ background: "#000" }}>
      <aside className="w-56 shrink-0 p-3 space-y-4 border-r hidden md:block" style={{ borderColor: palette.uiSeparator }}>
        <div className="flex items-center gap-2 px-2 pt-1"><Shield className="h-5 w-5" style={{ color: GOLD }} /><span className="font-bold text-white">Bold Box Admin</span></div>
        {groups.map((g) => (
          <div key={g}>
            <div className="px-2 text-[11px] uppercase tracking-wide mb-1" style={{ color: palette.uiLabel2 }}>{g}</div>
            {visible.filter((p) => p.group === g).map((p) => (
              <button key={p.id} onClick={() => setPage(p.id)} className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-left"
                style={{ background: current?.id === p.id ? GOLD : "transparent", color: current?.id === p.id ? palette.ink : palette.uiLabel4 }}>
                <p.icon className="h-4 w-4" />{p.label}
              </button>
            ))}
          </div>
        ))}
      </aside>
      <main className="flex-1 min-w-0">
        <header className="flex items-center justify-between gap-3 px-4 py-3 border-b" style={{ borderColor: palette.uiSeparator }}>
          <div>
            <select value={current?.id} onChange={(e) => setPage(e.target.value)} className="md:hidden rounded-lg px-2 py-1.5 text-sm text-white mr-2" style={card}>
              {visible.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            <span className="text-lg font-bold text-white hidden md:inline">{current?.label}</span>
          </div>
          <div className="flex items-center gap-3 text-xs" style={{ color: palette.uiLabel3 }}>
            <span>{me.email} · {me.role}</span>
            <button onClick={logout} className="flex items-center gap-1 rounded-lg px-2.5 py-1.5" style={card}><LogOut className="h-3.5 w-3.5" /> Sign out</button>
          </div>
        </header>
        <div className="p-4 max-w-6xl">{current?.render?.()}</div>
      </main>
    </div>
  );
}
