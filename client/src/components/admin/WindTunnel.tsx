// Wind tunnel: send a message from the creator to ONE user — an email, a personal
// reminder inside their account, or both — now or at a time on THEIR clock.
// Server side: server/services/windTunnelService.ts
import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Wind, Search, Send, X } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { apiErrorText } from '@/lib/admin';
import { palette } from '@/lib/theme';

interface FoundUser {
  id: string;
  userCode: string | null;
  email: string;
  name: string | null;
  timeZone: string | null;
  localNow: string | null; // "YYYY-MM-DD HH:mm" on their clock
}
interface LogRow {
  id: string;
  kind: 'email' | 'reminder';
  email: string | null;
  subject: string;
  body: string;
  deliverAt: string;
  timeMode: string;
  timeZoneUsed: string | null;
  status: 'scheduled' | 'sending' | 'sent' | 'failed' | 'cancelled' | 'pending_approval' | 'approving' | 'rejected';
  error: string | null;
  createdAt: string | null;
}
type Via = 'reminder' | 'email' | 'both';
type Mode = 'now' | 'user_local' | 'my_time';

const card = { background: palette.uiCard, border: `1px solid ${palette.uiSeparator}` } as const;
const inputCls = 'w-full rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-ui-label-2 outline-none focus:ring-2 focus:ring-reem-gold';
const raised = { background: palette.uiRaised } as const;

/** Formats an instant on a given IANA zone's clock; falls back to your own clock. */
function fmt(iso: string, zone?: string | null): string {
  const d = new Date(iso);
  const opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  try {
    if (zone && !/^-?\d+$/.test(zone)) return d.toLocaleString(undefined, { ...opts, timeZone: zone });
  } catch { /* unknown zone name */ }
  return d.toLocaleString(undefined, opts);
}

/** Wall-clock time in an IANA zone → the real instant (preview only; the server does the real maths). */
function zonedToInstant(date: string, time: string, zone: string): Date | null {
  try {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), t = /^(\d{2}):(\d{2})$/.exec(time);
    if (!m || !t) return null;
    const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +t[1], +t[2]);
    const offsetAt = (ms: number) => {
      const p: Record<string, number> = {};
      for (const x of new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(ms)))
        if (x.type !== 'literal') p[x.type] = parseInt(x.value, 10);
      return (Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 60000;
    };
    let g = wall - offsetAt(wall) * 60000;
    g = wall - offsetAt(g) * 60000;
    return new Date(g);
  } catch { return null; }
}

const STATUS_STYLE: Record<LogRow['status'], { bg: string; fg: string; label: string }> = {
  scheduled: { bg: '#3B2F0B', fg: '#F5C451', label: 'Scheduled' },
  sending: { bg: '#3B2F0B', fg: '#F5C451', label: 'Sending' },
  sent: { bg: '#0F3B24', fg: '#4ADE80', label: 'Sent' },
  failed: { bg: '#4A1414', fg: '#F87171', label: 'Failed' },
  cancelled: { bg: '#2A2A2A', fg: '#9CA3AF', label: 'Cancelled' },
  pending_approval: { bg: '#3B2F0B', fg: '#F5C451', label: 'Needs approval' },
  approving: { bg: '#3B2F0B', fg: '#F5C451', label: 'Approving' },
  rejected: { bg: '#2A2A2A', fg: '#9CA3AF', label: 'Rejected' },
};

export function WindTunnel() {
  const { toast } = useToast();
  const qc = useQueryClient();

  const [q, setQ] = useState('');
  const [user, setUser] = useState<FoundUser | null>(null);
  const [via, setVia] = useState<Via>('reminder');
  const [subject, setSubject] = useState('');
  // Who the user sees it's from. Remembered on this device.
  const [senderLabel, setSenderLabel] = useState(() => { try { return localStorage.getItem('wt_sender_label') || ''; } catch { return ''; } });
  const [body, setBody] = useState('');
  const [readAloud, setReadAloud] = useState(true); // reminder: Reem reads it out loud when it pops up
  // Voice note (owner only): recorded here or chosen from a file; uploaded as soon as it is ready
  const [voiceUrl, setVoiceUrl] = useState('');
  const [voiceName, setVoiceName] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [mode, setMode] = useState<Mode>('user_local');
  const [localDate, setLocalDate] = useState('');
  const [localTime, setLocalTime] = useState('18:00');
  const [myTime, setMyTime] = useState('');

  const find = useMutation({
    mutationFn: (query: string) => apiRequest(`/api/admin/wind-tunnel/lookup?q=${encodeURIComponent(query)}`, { method: 'GET' }) as Promise<{ user: FoundUser }>,
    onSuccess: (r) => {
      setUser(r.user);
      // Start the date at "today" on THEIR clock.
      if (r.user.localNow) setLocalDate(r.user.localNow.slice(0, 10));
      if (!r.user.timeZone && mode === 'user_local') setMode('my_time');
    },
    onError: (e) => { setUser(null); toast({ title: 'Not found', description: apiErrorText(e, 'No user with that ID or email.'), variant: 'destructive' }); },
  });

  const log = useQuery<{ messages: LogRow[] }>({ queryKey: ['/api/admin/wind-tunnel/log'], staleTime: 0, refetchInterval: 30_000 });

  const preview = useMemo(() => {
    if (mode !== 'user_local' || !user?.timeZone || /^-?\d+$/.test(user.timeZone)) return null;
    const at = zonedToInstant(localDate, localTime, user.timeZone);
    return at ? `Lands ${fmt(at.toISOString(), user.timeZone)} for them · ${fmt(at.toISOString())} for you` : null;
  }, [mode, user, localDate, localTime]);

  const send = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = { userId: user!.id, via, subject, body, timeMode: mode };
      if (voiceUrl) payload.voiceUrl = voiceUrl;
      payload.readAloud = readAloud;
      if (senderLabel.trim()) { payload.senderLabel = senderLabel.trim(); try { localStorage.setItem('wt_sender_label', senderLabel.trim()); } catch {} }
      if (mode === 'user_local') { payload.localDate = localDate; payload.localTime = localTime; }
      if (mode === 'my_time') payload.atIso = myTime ? new Date(myTime).toISOString() : '';
      return apiRequest('/api/admin/wind-tunnel/send', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      toast({ title: mode === 'now' ? 'Sent 💨' : 'Scheduled 💨', description: `For ${user?.email}` });
      setSubject(''); setBody(''); setVoiceUrl(''); setVoiceName('');
      qc.invalidateQueries({ queryKey: ['/api/admin/wind-tunnel/log'] });
    },
    onError: (e) => toast({ title: "Couldn't send", description: apiErrorText(e, 'Try again'), variant: 'destructive' }),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/admin/wind-tunnel/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => { toast({ title: 'Cancelled' }); qc.invalidateQueries({ queryKey: ['/api/admin/wind-tunnel/log'] }); },
    onError: (e) => toast({ title: "Couldn't cancel", description: apiErrorText(e, 'It may already have gone out.'), variant: 'destructive' }),
  });

  const review = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) => apiRequest(`/api/admin/wind-tunnel/${id}/${action}`, { method: 'POST' }),
    onSuccess: (_d, v) => { toast({ title: v.action === 'approve' ? 'Approved' : 'Rejected' }); qc.invalidateQueries({ queryKey: ['/api/admin/wind-tunnel/log'] }); },
    onError: (e) => toast({ title: "Couldn't update it", description: apiErrorText(e, 'Try again.'), variant: 'destructive' }),
  });

  const uploadVoice = async (blob: Blob, label: string) => {
    setVoiceBusy(true);
    try {
      const r = await apiRequest('/api/admin/wind-tunnel/voice', { method: 'POST', body: blob, headers: { 'Content-Type': blob.type || 'audio/mp4' } }) as { url: string };
      setVoiceUrl(r.url); setVoiceName(label);
    } catch (e) {
      toast({ title: "Couldn't add the voice note", description: apiErrorText(e, 'Try again'), variant: 'destructive' });
    } finally { setVoiceBusy(false); }
  };
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // m4a plays everywhere; fall back to what the browser offers
      const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: (rec.mimeType || type || 'audio/mp4').split(';')[0] });
        uploadVoice(blob, 'Recording');
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
    } catch {
      toast({ title: 'Microphone not available', description: 'Allow the microphone, or choose an audio file instead.', variant: 'destructive' });
    }
  };
  const stopRecording = () => { recRef.current?.stop(); setRecording(false); };

  const canSend = !!user && subject.trim() && (body.trim() || voiceUrl) && !send.isPending && !voiceBusy && !recording
    && (mode !== 'user_local' || (!!user.timeZone && !!localDate && !!localTime))
    && (mode !== 'my_time' || !!myTime);

  const viaOptions: { id: Via; label: string; hint: string }[] = [
    { id: 'reminder', label: 'Reminder', hint: 'Appears in their app and alerts at the time' },
    { id: 'email', label: 'Email', hint: 'Sent to their account email' },
    { id: 'both', label: 'Both', hint: 'Reminder plus an email at the same time' },
  ];
  const modeOptions: { id: Mode; label: string }[] = [
    { id: 'user_local', label: 'Their clock' },
    { id: 'my_time', label: 'My clock' },
    { id: 'now', label: 'Now' },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-xl p-4 space-y-3" style={card}>
        <div className="flex items-center gap-2 text-white font-semibold"><Wind className="h-4 w-4 text-reem-gold" /> Wind Tunnel</div>
        <p className="text-xs text-ui-label-3 leading-relaxed">
          Send one message to one person. Find them by the 10-digit ID they read out to you (Settings → Personal Info) or by email.
        </p>

        <div className="flex gap-2">
          <input className={inputCls} style={raised} placeholder="10-digit ID or email" value={q} autoCapitalize="none" autoCorrect="off"
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) find.mutate(q.trim()); }} data-testid="input-wt-find" />
          <button onClick={() => q.trim() && find.mutate(q.trim())} disabled={!q.trim() || find.isPending}
            className="px-4 rounded-lg font-semibold text-sm disabled:opacity-50 flex items-center gap-1.5"
            style={{ background: palette.gold, color: palette.ink }} data-testid="button-wt-find">
            <Search className="h-4 w-4" />Find
          </button>
        </div>

        {user && (
          <div className="rounded-lg p-3 text-sm space-y-0.5" style={{ background: '#000', border: `1px solid ${palette.uiRaised}` }} data-testid="wt-user">
            <div className="text-white font-semibold">{user.name ? `${user.name} · ` : ''}{user.email}</div>
            <div style={{ color: palette.uiLabel3 }}>ID {user.userCode ?? '—'}</div>
            <div style={{ color: palette.uiLabel3 }}>
              {user.timeZone
                ? <>Time zone <span className="text-white">{user.timeZone}</span>{user.localNow && <> · it's <span className="text-white">{user.localNow.slice(11)}</span> for them now ({user.localNow.slice(0, 10)})</>}</>
                : 'Time zone not known yet (they haven\'t opened the app since the update) — use "My clock" or "Now".'}
            </div>
          </div>
        )}
      </div>

      {user && (
        <div className="rounded-xl p-4 space-y-4" style={card}>
          <div>
            <div className="text-xs mb-1.5" style={{ color: palette.uiLabel3 }}>Send as</div>
            <div className="grid grid-cols-3 gap-2">
              {viaOptions.map((o) => (
                <button key={o.id} onClick={() => setVia(o.id)} className="rounded-lg px-2 py-2 text-sm font-medium"
                  style={{ background: via === o.id ? palette.gold : palette.uiRaised, color: via === o.id ? palette.ink : '#fff' }} data-testid={`wt-via-${o.id}`}>
                  {o.label}
                </button>
              ))}
            </div>
            <div className="text-xs mt-1.5" style={{ color: palette.uiLabel2 }}>{viaOptions.find((o) => o.id === via)?.hint}</div>
          </div>

          {via !== 'email' && (
            <input className={inputCls} style={raised} maxLength={40} placeholder='From (shown to the user, e.g. Mo · Founder). Empty: the Bold Box team'
              value={senderLabel} onChange={(e) => setSenderLabel(e.target.value)} data-testid="input-wt-sender" />
          )}
          <input className={inputCls} style={raised} maxLength={120} placeholder={via === 'email' ? 'Email subject' : 'Title (shown on the reminder)'}
            value={subject} onChange={(e) => setSubject(e.target.value)} data-testid="input-wt-subject" />
          <textarea className={inputCls} style={{ ...raised, minHeight: 110 }} maxLength={2000} placeholder="Your message — delivered exactly as written"
            value={body} onChange={(e) => setBody(e.target.value)} data-testid="input-wt-body" />
          {via !== 'email' && (
            <label className="flex items-center gap-2 text-sm text-white" data-testid="toggle-wt-read-aloud">
              <input type="checkbox" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />
              Reem reads it out loud when it pops up
            </label>
          )}

          {(
            <div className="rounded-lg p-3" style={raised}>
              <div className="text-xs mb-2" style={{ color: palette.uiLabel3 }}>Voice note (owner account only). {via === 'email' ? 'Attached to the email.' : via === 'both' ? 'Plays in the reminder and is attached to the email.' : 'Plays in the reminder.'}</div>
              <div className="flex flex-wrap items-center gap-2">
                {!recording ? (
                  <button type="button" onClick={startRecording} disabled={voiceBusy} className="px-3 py-1.5 rounded text-sm"
                    style={{ background: palette.gold, color: palette.ink }} data-testid="button-wt-record">Record</button>
                ) : (
                  <button type="button" onClick={stopRecording} className="px-3 py-1.5 rounded text-sm text-white"
                    style={{ background: '#B91C1C' }} data-testid="button-wt-stop">Stop recording</button>
                )}
                <label className="px-3 py-1.5 rounded text-sm cursor-pointer" style={{ background: palette.uiRaised, color: '#fff', border: '1px solid rgba(255,255,255,.2)' }}>
                  Choose file
                  <input type="file" accept="audio/*" className="hidden" disabled={voiceBusy || recording}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadVoice(f, f.name); e.target.value = ''; }} data-testid="input-wt-voice-file" />
                </label>
                {voiceBusy && <span className="text-xs" style={{ color: palette.uiLabel2 }}>Uploading…</span>}
                {recording && <span className="text-xs" style={{ color: '#FCA5A5' }}>Recording…</span>}
                {voiceUrl && !voiceBusy && (
                  <span className="text-xs flex items-center gap-2" style={{ color: palette.uiLabel2 }}>
                    Ready: {voiceName}
                    <button type="button" className="underline" onClick={() => { setVoiceUrl(''); setVoiceName(''); }}>remove</button>
                  </span>
                )}
              </div>
              {voiceUrl && <audio controls src={voiceUrl} className="w-full mt-2" />}
            </div>
          )}

          <div>
            <div className="text-xs mb-1.5" style={{ color: palette.uiLabel3 }}>When</div>
            <div className="grid grid-cols-3 gap-2">
              {modeOptions.map((o) => {
                const disabled = o.id === 'user_local' && !user.timeZone;
                return (
                  <button key={o.id} onClick={() => !disabled && setMode(o.id)} disabled={disabled} className="rounded-lg px-2 py-2 text-sm font-medium disabled:opacity-40"
                    style={{ background: mode === o.id ? palette.gold : palette.uiRaised, color: mode === o.id ? palette.ink : '#fff' }} data-testid={`wt-mode-${o.id}`}>
                    {o.label}
                  </button>
                );
              })}
            </div>
            {mode === 'user_local' && (
              <div className="mt-2 space-y-1.5">
                <div className="flex gap-2">
                  <input type="date" className={inputCls} style={raised} value={localDate} onChange={(e) => setLocalDate(e.target.value)} data-testid="input-wt-date" />
                  <input type="time" className={inputCls} style={raised} value={localTime} onChange={(e) => setLocalTime(e.target.value)} data-testid="input-wt-time" />
                </div>
                <div className="text-xs" style={{ color: palette.uiLabel2 }}>{preview ?? 'Date and time as it will read on their clock.'}</div>
              </div>
            )}
            {mode === 'my_time' && (
              <div className="mt-2">
                <input type="datetime-local" className={inputCls} style={raised} value={myTime} onChange={(e) => setMyTime(e.target.value)} data-testid="input-wt-mytime" />
              </div>
            )}
          </div>

          {via !== 'email' && (
            <p className="text-xs leading-relaxed" style={{ color: palette.uiLabel2 }}>
              A reminder shows up in their list straight away. Their phone sets its alert the next time they open the app, so choose "Both" if they might not open it before it's due.
            </p>
          )}

          <button onClick={() => send.mutate()} disabled={!canSend} className="w-full rounded-lg py-3 font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            style={{ background: palette.gold, color: palette.ink }} data-testid="button-wt-send">
            <Send className="h-4 w-4" />{send.isPending ? 'Sending…' : mode === 'now' ? 'Send now' : 'Schedule it'}
          </button>
        </div>
      )}

      <div className="rounded-xl p-4 space-y-2" style={card}>
        <div className="text-white font-semibold text-sm">Sent & scheduled</div>
        {log.isLoading && <div className="text-sm" style={{ color: palette.uiLabel2 }}>Loading…</div>}
        {!log.isLoading && (log.data?.messages?.length ?? 0) === 0 && <div className="text-sm" style={{ color: palette.uiLabel2 }}>Nothing yet.</div>}
        {log.data?.messages?.map((m) => {
          const st = STATUS_STYLE[m.status] ?? STATUS_STYLE.scheduled;
          return (
            <div key={m.id} className="rounded-lg p-3 text-sm" style={{ background: '#000', border: `1px solid ${palette.uiRaised}` }} data-testid={`wt-log-${m.id}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-white font-medium truncate">{m.subject}</div>
                  <div className="text-xs truncate" style={{ color: palette.uiLabel3 }}>{m.kind === 'email' ? '✉️ Email' : '🔔 Reminder'} · {m.email}</div>
                </div>
                <span className="text-xs px-2 py-0.5 rounded-full whitespace-nowrap" style={{ background: st.bg, color: st.fg }}>{st.label}</span>
              </div>
              <div className="text-xs mt-1" style={{ color: palette.uiLabel2 }}>
                {m.status === 'scheduled' ? 'Lands' : 'Landed'} {fmt(m.deliverAt, m.timeZoneUsed)}{m.timeZoneUsed ? ` (their clock, ${m.timeZoneUsed})` : ''}
              </div>
              {m.error && <div className="text-xs mt-1" style={{ color: '#F87171' }}>{m.error}</div>}
              {m.status === 'pending_approval' && (
                <div className="mt-2">
                  <div className="text-xs whitespace-pre-wrap mb-2" style={{ color: palette.uiLabel2 }}>{m.body}</div>
                  <div className="flex gap-3">
                    <button onClick={() => review.mutate({ id: m.id, action: 'approve' })} disabled={review.isPending} className="text-xs px-3 py-1 rounded-md" style={{ background: palette.gold, color: palette.ink }} data-testid={`wt-approve-${m.id}`}>Approve</button>
                    <button onClick={() => review.mutate({ id: m.id, action: 'reject' })} disabled={review.isPending} className="text-xs" style={{ color: '#F87171' }} data-testid={`wt-reject-${m.id}`}>Reject</button>
                  </div>
                </div>
              )}
              {(m.status === 'scheduled' || m.status === 'pending_approval') && (
                <button onClick={() => cancel.mutate(m.id)} disabled={cancel.isPending} className="mt-2 text-xs flex items-center gap-1" style={{ color: '#F87171' }} data-testid={`wt-cancel-${m.id}`}>
                  <X className="h-3 w-3" />Cancel
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
