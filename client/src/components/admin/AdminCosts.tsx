// Costs and safeguards: what AI and photo storage are costing, the limits in force, and the AI off switch.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gauge } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { apiErrorText } from '@/lib/admin';
import { palette } from '@/lib/theme';

const card = { background: palette.uiCard, border: `1px solid ${palette.uiSeparator}` } as const;

interface Costs {
  caps: { group: string; label: string; value: string; used?: string; change: string }[];
  aiSwitchOn: boolean;
  limits: {
    aiDailyCapPerUser: number; aiDailyBudgetUsd: number;
    uploadQuotaFreeMb: number; uploadQuotaPremiumMb: number; uploadsPerDay: number;
    deepseekInputUsdPerM: number; deepseekOutputUsdPerM: number;
  };
  ai: {
    last24h: { usd: number; calls: number };
    last30d: { usd: number; calls: number };
    byService: { service: string; calls: number; usd: number }[];
    byDay: { day: string; calls: number; usd: number }[];
    topUsers: { email: string | null; code: string | null; calls: number; usd: number }[];
  };
  storage: {
    totalBytes: number; files: number;
    topUsers: { email: string | null; code: string | null; files: number; bytes: number }[];
  };
}

const usd = (n: number) => (n < 0.01 && n > 0 ? '<$0.01' : `$${n.toFixed(2)}`);
const mb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2)} GB` : `${(b / 1024 ** 2).toFixed(1)} MB`);

export function AdminCosts() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const q = useQuery<Costs>({ queryKey: ['/api/admin/costs'], queryFn: () => apiRequest('/api/admin/costs', { method: 'GET' }) as Promise<Costs> });

  const flip = useMutation({
    mutationFn: (enabled: boolean) => apiRequest('/api/admin/costs/ai-switch', { method: 'POST', body: JSON.stringify({ enabled }) }),
    onSuccess: (_d, enabled) => { toast({ title: enabled ? 'AI is on' : 'AI is off', description: enabled ? undefined : 'Users get the built-in lines until you turn it back on.' }); qc.invalidateQueries({ queryKey: ['/api/admin/costs'] }); },
    onError: (e) => toast({ title: "Couldn't change it", description: apiErrorText(e, 'Try again.'), variant: 'destructive' }),
  });

  const d = q.data;
  const label = { color: palette.uiLabel2 } as const;

  return (
    <div className="space-y-4">
      {d && d.caps && (
        <div className="rounded-xl p-4 space-y-3" style={card}>
          <div className="text-white font-semibold">Limits in force</div>
          {Array.from(new Set(d.caps.map((c) => c.group))).map((g) => (
            <div key={g} className="space-y-1">
              <div className="text-xs uppercase tracking-wide" style={label}>{g}</div>
              {d.caps.filter((c) => c.group === g).map((c) => (
                <div key={c.label} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <div className="text-white">{c.label}</div>
                    <div className="text-[11px]" style={label}>{c.used ? `${c.used} · ` : ''}{c.change}</div>
                  </div>
                  <div className="text-white font-semibold whitespace-nowrap">{c.value}</div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="rounded-xl p-4 space-y-3" style={card}>
        <div className="flex items-center gap-2 text-white font-semibold"><Gauge className="h-4 w-4" style={{ color: palette.gold }} />AI text</div>
        {q.isLoading && <div className="text-sm" style={label}>Loading…</div>}
        {q.isError && <div className="text-sm" style={{ color: '#F87171' }}>Couldn't load the numbers.</div>}
        {d && (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-white text-sm font-medium">{d.aiSwitchOn ? 'AI is on' : 'AI is off'}</div>
                <div className="text-xs" style={label}>Off means users get the built-in lines only. Takes effect within about 30 seconds.</div>
              </div>
              <button
                onClick={() => flip.mutate(!d.aiSwitchOn)}
                disabled={flip.isPending}
                className="text-sm px-3 py-1.5 rounded-lg whitespace-nowrap"
                style={d.aiSwitchOn ? { background: '#4A1414', color: '#F87171' } : { background: palette.gold, color: palette.ink }}
                data-testid="button-ai-switch"
              >
                {d.aiSwitchOn ? 'Turn AI off' : 'Turn AI on'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg p-3" style={{ background: '#000' }}>
                <div className="text-xs" style={label}>Last 24 hours</div>
                <div className="text-white text-lg font-semibold">{usd(d.ai.last24h.usd)}</div>
                <div className="text-xs" style={label}>{d.ai.last24h.calls} calls · limit {usd(d.limits.aiDailyBudgetUsd)}/day</div>
              </div>
              <div className="rounded-lg p-3" style={{ background: '#000' }}>
                <div className="text-xs" style={label}>Last 30 days</div>
                <div className="text-white text-lg font-semibold">{usd(d.ai.last30d.usd)}</div>
                <div className="text-xs" style={label}>{d.ai.last30d.calls} calls</div>
              </div>
            </div>
            <div className="text-xs" style={label}>
              Dollar figures are estimates from token counts (${d.limits.deepseekInputUsdPerM}/M in, ${d.limits.deepseekOutputUsdPerM}/M out). Compare with your DeepSeek bill.
              Each user is capped at {d.limits.aiDailyCapPerUser} AI calls per day. When a cap or the daily budget is hit, the app quietly uses the built-in lines.
            </div>
          </>
        )}
      </div>

      {d && d.ai.byService.length > 0 && (
        <div className="rounded-xl p-4 space-y-1" style={card}>
          <div className="text-white font-semibold text-sm mb-1">By feature, 30 days</div>
          {d.ai.byService.map((s) => (
            <div key={s.service} className="flex justify-between text-sm"><span style={label}>{s.service}</span><span className="text-white">{usd(s.usd)} · {s.calls} calls</span></div>
          ))}
        </div>
      )}

      {d && d.ai.topUsers.length > 0 && (
        <div className="rounded-xl p-4 space-y-1" style={card}>
          <div className="text-white font-semibold text-sm mb-1">Top AI users, 30 days</div>
          {d.ai.topUsers.map((u, i) => (
            <div key={i} className="flex justify-between text-sm gap-2"><span className="truncate" style={label}>{u.email ?? u.code}</span><span className="text-white whitespace-nowrap">{usd(u.usd)} · {u.calls}</span></div>
          ))}
        </div>
      )}

      <div className="rounded-xl p-4 space-y-2" style={card}>
        <div className="text-white font-semibold text-sm">Photo and video storage</div>
        {d && (
          <>
            <div className="text-white text-lg font-semibold">{mb(d.storage.totalBytes)} <span className="text-xs font-normal" style={label}>in {d.storage.files} files</span></div>
            <div className="text-xs" style={label}>
              Limits: {d.limits.uploadQuotaFreeMb} MB per free user, {d.limits.uploadQuotaPremiumMb} MB per premium user, {d.limits.uploadsPerDay} uploads a day.
            </div>
            {d.storage.topUsers.map((u, i) => (
              <div key={i} className="flex justify-between text-sm gap-2"><span className="truncate" style={label}>{u.email ?? u.code}</span><span className="text-white whitespace-nowrap">{mb(u.bytes)} · {u.files}</span></div>
            ))}
          </>
        )}
      </div>

      <div className="text-xs px-1" style={label}>
        Also set spending limits with each provider (DeepSeek, OpenAI, Railway, Resend). This page counts what the app sends; the providers' own limits are the hard stop.
      </div>
    </div>
  );
}
