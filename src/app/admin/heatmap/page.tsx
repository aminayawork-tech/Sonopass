'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, Download, X } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { uploadStatus } from '@/lib/analytics';
import { buildAnalyticsReport, downloadMarkdown, type ExportRange } from '@/lib/analyticsExport';
import type { HeatPoint } from '@/components/HeatmapOverlay';

// Admin-only analytics (AccessGuard lets only admin accounts open /admin pages), laid out like the
// SonoBuddy dashboard: Overview (all time) and Day sections, with cards that open details.
// Data: src/lib/analytics.ts, plus the SQL in supabase/migrations/20261205… and 20261207….

type SourceKey = 'ios' | 'android' | 'web' | 'ios_test' | 'android_test';
const SOURCES: { key: SourceKey; label: string; long: string; platform: 'web' | 'ios' | 'android'; test: boolean }[] = [
  { key: 'ios', label: 'iOS', long: 'the iOS app', platform: 'ios', test: false },
  { key: 'android', label: 'Android', long: 'the Android app', platform: 'android', test: false },
  { key: 'web', label: 'Website', long: 'the website', platform: 'web', test: false },
  { key: 'ios_test', label: 'iOS test', long: 'iOS TestFlight (test data)', platform: 'ios', test: true },
  { key: 'android_test', label: 'Android test', long: 'Android test builds', platform: 'android', test: true },
];

const PRODUCTS: Record<string, { name: string; full: number }> = {
  sonopass_pro_monthly: { name: 'Pro Monthly', full: 9.99 },
  sonopass_pro_lifetime: { name: 'Pro Lifetime', full: 79.99 },
  sonopass_pro_yearly: { name: 'Pro Yearly', full: 39.99 },
  sonopass_hearts_refill: { name: 'Hearts Refill', full: 0.99 },
};

type Purchase = { id: number; day: string; product_id: string; price: number | null; currency: string | null; env: string; is_test: boolean; created_at: string };
type ScreenRow = { screen: string; sessions: number; views: number; taps: number };
type Funnel = { views: number; unlock: number; purchased: number; dismissed: number };
type Overview = {
  first_day: string | null;
  sessions_month: number;
  sessions_prev: number;
  views_month: number;
  taps_month: number;
  views_by_month: { month: string; views: number }[];
  sessions_by_day: { day: string; sessions: number }[];
  top_pages: { screen: string; views: number }[];
  paywall: Funnel;
  paywall_triggers: { trigger: string | null; views: number }[];
  sources: { source: string; sessions: number }[];
};
type DayData = {
  sessions: number;
  views: number;
  taps: number;
  paywall: Funnel;
  top_trigger: { trigger: string | null; views: number } | null;
  activity: { what: string | null; count: number }[];
  journeys: string[][];
};

type Campaign = {
  utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; utm_content: string | null;
  visits: number; store_clicks: number; ios_clicks: number; android_clicks: number; paywall_views: number;
};

type Detail = 'purchases' | 'sessions' | 'views' | 'paywall' | 'sources' | 'pages' | 'heatmap' | 'journeys' | 'activity' | 'campaigns' | null;

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');

function CampaignTable({ rows, limit }: { rows: Campaign[]; limit?: number }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  if (rows.length === 0) {
    return <p className="text-[14px] text-slate-500">No tagged visits in the last 30 days. Build a link below and share it.</p>;
  }
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400">
            <th className="font-bold px-1 py-2">Source</th>
            <th className="font-bold px-1 py-2">Medium</th>
            <th className="font-bold px-1 py-2">Campaign</th>
            <th className="font-bold px-1 py-2">Content</th>
            <th className="font-bold px-1 py-2 text-right">Visits</th>
            <th className="font-bold px-1 py-2 text-right">Store clicks</th>
            <th className="font-bold px-1 py-2 text-right">Click rate</th>
            <th className="font-bold px-1 py-2 text-right">iOS / Android</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {shown.map((c, i) => (
            <tr key={i}>
              <td className="px-1 py-2.5 font-semibold">{c.utm_source}</td>
              <td className="px-1 py-2.5 text-slate-600">{c.utm_medium ?? '—'}</td>
              <td className="px-1 py-2.5 text-slate-600">{c.utm_campaign ?? '—'}</td>
              <td className="px-1 py-2.5 text-slate-600">{c.utm_content ?? '—'}</td>
              <td className="px-1 py-2.5 text-right font-bold tabular-nums">{c.visits}</td>
              <td className="px-1 py-2.5 text-right font-bold tabular-nums">{c.store_clicks}</td>
              <td className="px-1 py-2.5 text-right tabular-nums">{pct(Number(c.store_clicks), Number(c.visits))}</td>
              <td className="px-1 py-2.5 text-right tabular-nums text-slate-500">{c.ios_clicks} / {c.android_clicks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const DESTINATIONS = [
  { label: 'Download link (sonopass.com/get)', url: 'https://sonopass.com/get' },
  { label: 'Homepage', url: 'https://sonopass.com/' },
  { label: 'Blog', url: 'https://sonopass.com/blog' },
];
const SOURCE_PRESETS = ['tiktok', 'instagram', 'youtube', 'facebook', 'reddit', 'email', 'sonobuddy'];
const MEDIUM_PRESETS = ['social', 'bio', 'video', 'paid', 'email', 'referral', 'qr'];
const slug = (v: string) => v.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9._\-+]/g, '');

function LinkBuilder() {
  const [dest, setDest] = useState(DESTINATIONS[0].url);
  const [source, setSource] = useState('tiktok');
  const [medium, setMedium] = useState('bio');
  const [campaign, setCampaign] = useState('');
  const [content, setContent] = useState('');
  const [copied, setCopied] = useState(false);
  const params = new URLSearchParams();
  if (slug(source)) params.set('utm_source', slug(source));
  if (slug(medium)) params.set('utm_medium', slug(medium));
  if (slug(campaign)) params.set('utm_campaign', slug(campaign));
  if (slug(content)) params.set('utm_content', slug(content));
  const link = `${dest}${params.toString() ? `?${params.toString()}` : ''}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };
  const field = 'h-10 w-full px-3 rounded-xl border border-slate-200 bg-white text-[14px]';
  return (
    <div className="rounded-2xl bg-slate-50 p-4">
      <p className="text-[12px] font-extrabold uppercase tracking-widest text-slate-500">Build a tracked link</p>
      <div className="grid gap-3 mt-3 sm:grid-cols-2">
        <label className="text-[12px] font-semibold text-slate-500">Goes to
          <select className={field} value={dest} onChange={(e) => setDest(e.target.value)}>
            {DESTINATIONS.map((d) => <option key={d.url} value={d.url}>{d.label}</option>)}
          </select>
        </label>
        <label className="text-[12px] font-semibold text-slate-500">Source (where it&apos;s posted)
          <input className={field} list="utm-sources" value={source} onChange={(e) => setSource(e.target.value)} placeholder="tiktok" />
        </label>
        <label className="text-[12px] font-semibold text-slate-500">Medium (type of link)
          <input className={field} list="utm-mediums" value={medium} onChange={(e) => setMedium(e.target.value)} placeholder="bio" />
        </label>
        <label className="text-[12px] font-semibold text-slate-500">Campaign
          <input className={field} value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="intro-carousel" />
        </label>
        <label className="text-[12px] font-semibold text-slate-500 sm:col-span-2">Content (optional: which post or version)
          <input className={field} value={content} onChange={(e) => setContent(e.target.value)} placeholder="video-13-microseconds" />
        </label>
      </div>
      <datalist id="utm-sources">{SOURCE_PRESETS.map((v) => <option key={v} value={v} />)}</datalist>
      <datalist id="utm-mediums">{MEDIUM_PRESETS.map((v) => <option key={v} value={v} />)}</datalist>
      <div className="mt-4 flex items-center gap-2">
        <code className="flex-1 min-w-0 truncate rounded-xl bg-white border border-slate-200 px-3 py-2.5 text-[13px]">{link}</code>
        <button onClick={() => void copy()} className="shrink-0 h-10 px-4 rounded-xl text-[13px] font-bold text-white" style={{ backgroundColor: ACCENT }}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p className="text-[12px] text-slate-500 mt-2">Use lowercase and the same spelling every time (tiktok, not TikTok) so results group together.</p>
    </div>
  );
}

const money = (n: number) => `$${n.toFixed(2)}`;
const todayStr = () => new Date().toISOString().slice(0, 10);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;
const monthYear = () => {
  const d = new Date();
  return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const ACCENT = '#3abc83';

function priceLabel(p: Purchase) {
  const prod = PRODUCTS[p.product_id];
  const name = prod?.name ?? p.product_id;
  if (p.price == null) return `${name} (price unknown)`;
  const cur = p.currency && p.currency !== 'USD' ? ` ${p.currency}` : '';
  const sale = prod && (!p.currency || p.currency === 'USD') && p.price < prod.full - 0.001;
  return `${name} · ${sale ? 'Sale price' : 'Full price'} (${money(p.price)}${cur})`;
}

// Collapse repeats so a journey reads /home → /practice → /home
function tidyJourney(screens: string[]) {
  return screens.filter((s, i) => i === 0 || s !== screens[i - 1]);
}

function Card({ title, sub, onOpen, dark, children, className = '' }: { title: string; sub?: string; onOpen?: () => void; dark?: boolean; children: ReactNode; className?: string }) {
  return (
    <div
      className={`relative rounded-[22px] p-5 ${dark ? 'text-white' : 'bg-white text-[#0E1726]'} ${onOpen ? 'cursor-pointer transition-transform hover:-translate-y-0.5' : ''} ${className}`}
      style={dark ? { background: '#0E1726' } : { boxShadow: '0 1px 2px rgba(14,23,38,0.06), 0 8px 24px -18px rgba(14,23,38,0.3)' }}
      onClick={onOpen}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={`text-[11.5px] font-extrabold uppercase tracking-[0.08em] ${dark ? 'text-slate-300' : 'text-slate-500'}`}>{title}</p>
          {sub && <p className="text-[12px] text-slate-400 mt-0.5">{sub}</p>}
        </div>
        {onOpen && (
          <span className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${dark ? 'bg-white/10 text-white' : 'bg-slate-100 text-slate-500'}`}>
            <ArrowUpRight size={14} />
          </span>
        )}
      </div>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function Big({ value, after }: { value: string; after?: ReactNode }) {
  return (
    <p className="flex items-baseline gap-2.5">
      <span className="text-[34px] font-black tracking-tight tabular-nums leading-none">{value}</span>
      {after}
    </p>
  );
}

function Bar({ label, value, max, dark }: { label: string; value: number; max: number; dark?: boolean }) {
  const pct = max > 0 ? Math.max(value > 0 ? 3 : 0, Math.round((value / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-3 py-1.5">
      <span className="w-[110px] shrink-0 text-[13px] text-slate-600 truncate">{label}</span>
      <span className="flex-1 h-5 rounded-md bg-slate-100 overflow-hidden">
        <span className="block h-full rounded-md" style={{ width: `${pct}%`, backgroundColor: dark ? '#0E1726' : ACCENT }} />
      </span>
      <span className="w-12 text-right text-[13px] font-bold tabular-nums">{value}</span>
    </div>
  );
}

function ListBars({ rows, empty }: { rows: { label: string; value: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="text-[14px] text-slate-500">{empty}</p>;
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-mono truncate">{r.label}</span>
            <span className="font-bold tabular-nums ml-3">{r.value}</span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 mt-1.5 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${Math.round((r.value / max) * 100)}%`, backgroundColor: ACCENT }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Funnel({ f, dark }: { f: Funnel; dark?: boolean }) {
  const max = Math.max(1, f.views, f.unlock, f.purchased, f.dismissed);
  return (
    <div>
      <Bar label="Saw paywall" value={f.views} max={max} dark />
      <Bar label="Tapped unlock" value={f.unlock} max={max} dark={dark} />
      <Bar label="→ completed" value={f.purchased} max={max} dark={dark} />
      <Bar label="Dismissed" value={f.dismissed} max={max} dark={dark} />
    </div>
  );
}

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(14,23,38,0.45)' }} onClick={onClose}>
      <div
        className={`bg-white rounded-[24px] w-full ${wide ? 'max-w-5xl' : 'max-w-2xl'} max-h-[90vh] overflow-y-auto p-6 text-[#0E1726]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[20px] font-extrabold tracking-tight">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center"><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ExportModal({ supabase, onClose }: { supabase: NonNullable<ReturnType<typeof getSupabase>>; onClose: () => void }) {
  const [range, setRange] = useState<ExportRange>(30);
  const [includeTest, setIncludeTest] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setError(null);
    setBusy('Starting…');
    try {
      const md = await buildAnalyticsReport(supabase, range, includeTest, setBusy);
      downloadMarkdown(md, `sonopass-analytics-${range ? `${range}d` : 'all-time'}-${todayStr()}.md`);
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Export failed.');
    } finally {
      setBusy(null);
    }
  };
  const ranges: { value: ExportRange; label: string }[] = [
    { value: 7, label: 'Last 7 days' },
    { value: 30, label: 'Last 30 days' },
    { value: 90, label: 'Last 90 days' },
    { value: 0, label: 'All time' },
  ];
  return (
    <Modal title="Export analytics" onClose={busy ? () => undefined : onClose}>
      <p className="text-[14px] text-slate-600">
        Downloads a Markdown (.md) report for every app and the website: daily use, returning devices, screens, journeys,
        paywall funnel, tap areas, traffic sources and purchases. It contains no names, emails or IDs, so it&apos;s safe to share for review.
      </p>
      <p className="text-[12px] font-extrabold uppercase tracking-widest text-slate-500 mt-5 mb-2">Period</p>
      <div className="grid grid-cols-2 gap-2">
        {ranges.map((r) => (
          <button
            key={r.value}
            onClick={() => setRange(r.value)}
            className={`h-10 rounded-xl text-[14px] font-bold border ${range === r.value ? 'bg-[#0E1726] text-white border-[#0E1726]' : 'bg-white text-slate-700 border-slate-200'}`}
          >
            {r.label}
          </button>
        ))}
      </div>
      <label className="flex items-start gap-2.5 mt-4 text-[14px] text-slate-700">
        <input type="checkbox" className="mt-1" checked={includeTest} onChange={(e) => setIncludeTest(e.target.checked)} />
        <span>Include test data <span className="text-slate-500">(TestFlight and test builds; until build 31 this also held real app users)</span></span>
      </label>
      {error && <p className="mt-4 rounded-xl bg-red-50 text-red-700 text-[13px] px-3 py-2">{error}</p>}
      <button
        onClick={() => void run()}
        disabled={!!busy}
        className="mt-5 w-full h-11 rounded-full text-[15px] font-bold text-white flex items-center justify-center gap-2 disabled:opacity-70"
        style={{ backgroundColor: ACCENT }}
      >
        <Download size={16} /> {busy ?? 'Download .md'}
      </button>
    </Modal>
  );
}

export default function AnalyticsDashboard() {
  const supabase = getSupabase();
  const [source, setSource] = useState<SourceKey>('ios');
  const [day, setDay] = useState(todayStr());
  const [days, setDays] = useState<string[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [dayData, setDayData] = useState<DayData | null>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [screens, setScreens] = useState<ScreenRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [points, setPoints] = useState<HeatPoint[]>([]);
  // Heatmap: whose taps to show, and which version of the screen to preview
  const [member, setMember] = useState<'free' | 'pro' | 'all'>('all');
  const [memberNote, setMemberNote] = useState<string | null>(null);
  const [showHeat, setShowHeat] = useState(true);
  const [detail, setDetail] = useState<Detail>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [campaignNote, setCampaignNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upload, setUpload] = useState<ReturnType<typeof uploadStatus> | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const src = SOURCES.find((s) => s.key === source)!;
  const env = src.test ? 'test' : 'prod';
  const cut = src.platform === 'android' ? "Google's" : "Apple's";

  const load = useCallback(async () => {
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const args = { p_platform: src.platform, p_env: env };
      const [ov, dd, ds, sc] = await Promise.all([
        supabase.rpc('analytics_overview', args),
        supabase.rpc('analytics_day', { ...args, p_day: day }),
        supabase.rpc('analytics_days', args),
        supabase.rpc('analytics_screens', { ...args, p_day: day }),
      ]);
      const firstError = ov.error || dd.error || ds.error || sc.error;
      if (firstError) throw firstError;
      setOverview(ov.data as Overview);
      setDayData(dd.data as DayData);
      setDays(((ds.data ?? []) as { day: string }[]).map((r) => r.day));
      const rows = ((sc.data ?? []) as ScreenRow[]).map((r) => ({ ...r, sessions: Number(r.sessions), views: Number(r.views), taps: Number(r.taps) }));
      setScreens(rows);
      setSelected((cur) => (cur && rows.some((r) => r.screen === cur) ? cur : rows[0]?.screen ?? null));

      let purchaseRows: Purchase[] = [];
      if (src.platform !== 'web') {
        let q = supabase.from('purchases').select('id, day, product_id, price, currency, env, is_test, created_at').eq('platform', src.platform).order('created_at', { ascending: false }).limit(5000);
        q = src.test ? q.or('env.eq.test,is_test.eq.true') : q.eq('env', 'prod').eq('is_test', false);
        const { data, error: e } = await q;
        if (e) throw e;
        purchaseRows = (data ?? []) as Purchase[];
      }
      setPurchases(purchaseRows);

      // UTM campaigns (website). Loaded on its own so a missing SQL step doesn't break the rest
      if (src.platform === 'web') {
        const { data: cData, error: cErr } = await supabase.rpc('analytics_campaigns', { ...args, p_days: 30 });
        setCampaigns(cErr ? [] : ((cData ?? []) as Campaign[]));
        setCampaignNote(cErr ? 'Run supabase/migrations/20261208000000_utm_campaigns.sql in Supabase → SQL Editor to see campaigns.' : null);
      } else {
        setCampaigns([]);
        setCampaignNote(null);
      }
    } catch (err) {
      const msg = (err as Error).message || '';
      setError(/function|does not exist|schema cache/i.test(msg)
        ? 'The dashboard needs the latest analytics SQL. Run supabase/migrations/20261207000000_analytics_dashboard.sql in Supabase → SQL Editor.'
        : msg || 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  }, [supabase, src.platform, src.test, env, day]);

  useEffect(() => {
    void load();
    setUpload(uploadStatus());
  }, [load]);

  // Taps for the heatmap screen
  useEffect(() => {
    if (!supabase || !selected || detail !== 'heatmap') return;
    let cancelled = false;
    (async () => {
      let q = supabase
        .from('analytics_events')
        .select('x, y, layer')
        .eq('platform', src.platform).eq('env', env).eq('day', day).eq('screen', selected).eq('kind', 'tap');
      if (member !== 'all') q = q.eq('pro', member === 'pro');
      const { data, error } = await q.limit(4000);
      if (cancelled) return;
      setMemberNote(error && member !== 'all'
        ? 'Run supabase/migrations/20261213000000_analytics_member.sql in Supabase → SQL Editor to split free and Pro taps.'
        : null);
      setPoints(((data ?? []) as HeatPoint[]).filter((p) => p.x != null && p.y != null));
    })();
    return () => { cancelled = true; };
  }, [supabase, selected, src.platform, env, day, detail, member]);

  const sendHeat = useCallback(() => {
    frameRef.current?.contentWindow?.postMessage({ type: 'sonopass-heat', points, show: showHeat }, window.location.origin);
  }, [points, showHeat]);
  useEffect(() => {
    sendHeat();
    const onReady = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === 'sonopass-heat-ready') sendHeat();
    };
    window.addEventListener('message', onReady);
    return () => window.removeEventListener('message', onReady);
  }, [sendHeat]);

  const moveRow = async (id: number, toTest: boolean) => {
    if (!supabase) return;
    const { error: e } = await supabase.from('purchases').update({ is_test: toTest }).eq('id', id);
    if (e) setError(e.message);
    else void load();
  };

  const clearDay = async () => {
    if (!supabase) return;
    if (!window.confirm(`Delete all ${src.label} analytics for ${day}? Purchases are kept.`)) return;
    const { error: e } = await supabase.from('analytics_events').delete().eq('platform', src.platform).eq('env', env).eq('day', day);
    if (e) setError(e.message);
    else void load();
  };

  const totals = useMemo(() => {
    const sum = (rows: Purchase[]) => rows.reduce((t, p) => t + (p.price ?? 0), 0);
    const todays = purchases.filter((p) => p.day === day);
    return {
      count: purchases.length,
      revenue: sum(purchases),
      salesDays: new Set(purchases.map((p) => p.day)).size,
      dayCount: todays.length,
      dayRevenue: sum(todays),
    };
  }, [purchases, day]);

  const byDay = useMemo(() => {
    const groups = new Map<string, { day: string; label: string; ids: number[] }>();
    for (const p of purchases) {
      const label = priceLabel(p);
      const key = `${p.day}|${label}`;
      const g = groups.get(key) ?? { day: p.day, label, ids: [] };
      g.ids.push(p.id);
      groups.set(key, g);
    }
    return Array.from(groups.values()).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.label.localeCompare(b.label)));
  }, [purchases]);

  const ov = overview;
  const dd = dayData;
  const change = ov && ov.sessions_prev > 0 ? Math.round(((ov.sessions_month - ov.sessions_prev) / ov.sessions_prev) * 100) : null;
  const conversion = ov && ov.paywall.views > 0 ? (ov.paywall.purchased / ov.paywall.views) * 100 : null;
  const monthBars = ov?.views_by_month.slice(-4) ?? [];
  const monthMax = Math.max(1, ...monthBars.map((m) => m.views));
  const isApp = src.platform !== 'web';

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#F1F3F6', color: '#0E1726' }}>
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon-192.png" alt="" width={32} height={32} className="rounded-[9px]" />
            <p className="text-[17px] font-black tracking-tight truncate">
              Sono<span style={{ color: ACCENT }}>Buddy</span> <span className="text-slate-400 font-bold">Analytics</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-1 p-1 rounded-full bg-slate-100">
              {SOURCES.map((s) => (
                <button
                  key={s.key}
                  onClick={() => setSource(s.key)}
                  className={`px-3.5 py-1.5 rounded-full text-[13px] font-bold transition-colors ${source === s.key ? 'bg-[#0E1726] text-white' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <select value={source} onChange={(e) => setSource(e.target.value as SourceKey)} className="md:hidden h-9 px-2 rounded-xl border border-slate-200 text-[13px] bg-white">
              {SOURCES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
            <button onClick={() => setExportOpen(true)} className="h-10 px-4 rounded-full text-[14px] font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 flex items-center gap-1.5">
              <Download size={15} /> <span className="hidden sm:inline">Export</span>
            </button>
            <button onClick={() => void load()} className="h-10 px-5 rounded-full text-[14px] font-bold text-white" style={{ backgroundColor: ACCENT }}>
              {loading ? 'Loading…' : 'Refresh'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-10">
        {error && <p className="mb-6 rounded-2xl bg-red-50 text-red-700 text-[14px] px-4 py-3">{error}</p>}
        {upload?.error && (
          <p className="mb-6 rounded-2xl bg-amber-50 text-amber-800 text-[14px] px-4 py-3">
            This browser couldn&apos;t upload its visits ({upload.waiting} waiting). Supabase said: &ldquo;{upload.error.message}&rdquo;.
            {/permission denied/i.test(upload.error.message) && ' Run supabase/migrations/20261209000000_analytics_grants.sql in Supabase → SQL Editor.'}
          </p>
        )}

        {/* Overview */}
        <h1 className="text-[30px] font-black tracking-tight">Overview</h1>
        <p className="text-[14.5px] text-slate-500 mt-1">
          All time for {src.long}{ov?.first_day ? ` · ${ov.first_day} – ${todayStr()}` : ''}. Click any card for details.
        </p>

        <div className="grid gap-4 mt-6 sm:grid-cols-2 lg:grid-cols-4">
          <Card title="Revenue · all time" dark onOpen={isApp ? () => setDetail('purchases') : undefined}>
            <Big value={isApp ? money(totals.revenue) : '—'} />
            <p className="text-[13px] text-slate-400 mt-3">{isApp ? `before ${cut} cut` : 'Purchases happen in the apps'}</p>
          </Card>
          <Card title="Purchases · all time" onOpen={isApp ? () => setDetail('purchases') : undefined}>
            <Big value={isApp ? String(totals.count) : '—'} />
            <p className="text-[13px] text-slate-500 mt-3">{isApp ? `${totals.salesDays} days with sales · view by day` : 'Website has no purchases'}</p>
          </Card>
          <Card title={`Sessions · ${monthYear()}`} onOpen={() => setDetail('sessions')}>
            <Big
              value={String(ov?.sessions_month ?? 0)}
              after={change !== null && (
                <span className={`text-[12.5px] font-extrabold px-2 py-0.5 rounded-md ${change >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                  {change >= 0 ? '+' : ''}{change}%
                </span>
              )}
            />
            <p className="text-[13px] text-slate-500 mt-3">{ov?.views_month ?? 0} views · {ov?.taps_month ?? 0} taps</p>
          </Card>
          <Card title="Views by month" onOpen={() => setDetail('views')}>
            <div className="flex items-end gap-2 h-[58px]">
              {monthBars.length === 0 && <p className="text-[13px] text-slate-400">No views yet</p>}
              {monthBars.map((m) => (
                <div key={m.month} className="flex-1 flex flex-col items-center gap-1">
                  <div className="w-full rounded-md" style={{ height: `${Math.max(4, (m.views / monthMax) * 46)}px`, backgroundColor: ACCENT }} />
                  <span className="text-[10.5px] text-slate-400">{monthName(m.month)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="grid gap-4 mt-4 lg:grid-cols-3">
          <Card title="Paywall conversion" onOpen={() => setDetail('paywall')}>
            <Big value={conversion === null ? '—' : `${conversion.toFixed(1)}%`} after={<span className="text-[13px] text-slate-500">of paywall views bought</span>} />
            <div className="mt-4"><Funnel f={ov?.paywall ?? { views: 0, unlock: 0, purchased: 0, dismissed: 0 }} /></div>
          </Card>
          <Card title="Traffic sources · 30 days" onOpen={src.platform === 'web' ? () => setDetail('sources') : undefined}>
            {src.platform === 'web' ? (
              <ListBars rows={(ov?.sources ?? []).slice(0, 5).map((r) => ({ label: r.source, value: r.sessions }))} empty="No visits recorded yet." />
            ) : (
              <p className="text-[14.5px] text-slate-500 leading-relaxed">
                Website only. Switch to <button className="font-bold text-slate-800 underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); setSource('web'); }}>Website</button> to see where visitors come from.
              </p>
            )}
          </Card>
          <Card title="Top pages · all time" onOpen={() => setDetail('pages')}>
            <ListBars rows={(ov?.top_pages ?? []).slice(0, 5).map((r) => ({ label: r.screen, value: r.views }))} empty="No views yet." />
          </Card>
        </div>

        <div className="mt-4">
          <Card title="UTM campaigns · 30 days" sub="Visits from tagged links and how many went on to the App Store or Google Play" onOpen={() => setDetail('campaigns')}>
            {src.platform === 'web' ? (
              campaignNote ? <p className="text-[14px] text-amber-700">{campaignNote}</p> : <CampaignTable rows={campaigns} limit={6} />
            ) : (
              <p className="text-[14.5px] text-slate-500 leading-relaxed">
                Campaigns are tracked on the website (sonopass.com/get and every page), where tagged links land. Switch to{' '}
                <button className="font-bold text-slate-800 hover:underline" onClick={(e) => { e.stopPropagation(); setSource('web'); }}>Website</button>.
                Installs per campaign also appear in {src.platform === 'android' ? 'Play Console → Acquisition reports' : 'App Store Connect → Analytics → Acquisition'}.
              </p>
            )}
          </Card>
        </div>

        {/* Day */}
        <div className="flex flex-wrap items-end justify-between gap-4 mt-12">
          <div>
            <h2 className="text-[26px] font-black tracking-tight">Day</h2>
            <p className="text-[14.5px] text-slate-500 mt-1">One day of {src.long}. Offline taps arrive when the app reconnects.</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value || todayStr())}
              className="h-11 px-4 rounded-2xl bg-white border border-slate-200 text-[14px] font-semibold"
            />
            <select value={days.includes(day) ? day : ''} onChange={(e) => e.target.value && setDay(e.target.value)} className="h-11 px-3 rounded-2xl bg-white border border-slate-200 text-[14px] font-semibold">
              <option value="">Days with data</option>
              {days.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        </div>

        <div className="grid gap-4 mt-5 sm:grid-cols-2 lg:grid-cols-4">
          <Card title="Sessions"><Big value={String(dd?.sessions ?? 0)} /></Card>
          <Card title="Screen views"><Big value={String(dd?.views ?? 0)} /></Card>
          <Card title="Taps"><Big value={String(dd?.taps ?? 0)} /></Card>
          <Card title={`Sales · ${day}`} onOpen={isApp ? () => setDetail('purchases') : undefined}>
            <Big value={isApp ? String(totals.dayCount) : '—'} />
            <p className="text-[13px] text-slate-500 mt-3">{isApp ? `${money(totals.dayRevenue)} before ${cut} cut` : 'Purchases happen in the apps'}</p>
          </Card>
        </div>

        <div className="grid gap-4 mt-4 lg:grid-cols-3">
          <Card title="Screens · tap heatmap" sub="views / taps · click to see the heatmap" onOpen={screens.length ? () => setDetail('heatmap') : undefined} className="lg:row-span-2">
            {screens.length === 0 && <p className="text-[14px] text-slate-500">No activity on {day}.</p>}
            <div className="space-y-1">
              {screens.slice(0, 12).map((r) => (
                <button
                  key={r.screen}
                  onClick={(e) => { e.stopPropagation(); setSelected(r.screen); setDetail('heatmap'); }}
                  className="w-full flex items-center justify-between py-1 text-left font-mono text-[13px] hover:text-[#2ea873]"
                >
                  <span className="truncate">{r.screen}</span>
                  <span className="shrink-0 ml-3 tabular-nums"><b>{r.views}</b> <span className="text-slate-400">/ {r.taps}</span></span>
                </button>
              ))}
            </div>
          </Card>
          <Card title="Paywall today" onOpen={() => setDetail('paywall')}>
            <Funnel f={dd?.paywall ?? { views: 0, unlock: 0, purchased: 0, dismissed: 0 }} />
            {dd?.top_trigger?.trigger && (
              <p className="text-[13px] text-slate-500 mt-2">Top trigger: <b className="text-slate-800">{dd.top_trigger.trigger}</b> ({dd.top_trigger.views})</p>
            )}
          </Card>
          <Card title="Study sessions finished" onOpen={dd?.activity.length ? () => setDetail('activity') : undefined}>
            <ListBars rows={(dd?.activity ?? []).map((r) => ({ label: r.what ?? 'Other', value: Number(r.count) }))} empty="None recorded." />
          </Card>
          <Card title="Journeys" onOpen={dd?.journeys.length ? () => setDetail('journeys') : undefined} className="lg:col-span-2">
            {(dd?.journeys ?? []).length === 0 && <p className="text-[14px] text-slate-500">No sessions on {day}.</p>}
            <div className="space-y-1.5">
              {(dd?.journeys ?? []).slice(0, 4).map((j, i) => (
                <p key={i} className="font-mono text-[12.5px] text-slate-600 leading-relaxed">{tidyJourney(j).join(' → ')}</p>
              ))}
            </div>
          </Card>
        </div>

        <div className="flex justify-end mt-6">
          <button onClick={() => void clearDay()} className="px-4 py-2 rounded-full border border-red-200 text-red-600 text-[13px] font-semibold bg-white hover:bg-red-50">
            Clear {day} ({src.platform}{src.test ? ' test' : ''})
          </button>
        </div>
      </main>

      {/* Details */}
      {exportOpen && supabase && <ExportModal supabase={supabase} onClose={() => setExportOpen(false)} />}
      {detail === 'purchases' && (
        <Modal title="Purchases by day" onClose={() => setDetail(null)}>
          <p className="text-[13px] text-slate-500 mb-3">
            Compare with {src.platform === 'ios' ? 'App Store Connect → Sales and Trends' : 'Play Console → Financial reports'}.
            {src.test
              ? ' Use “Move 1 back” to return a purchase to the real numbers.'
              : ` If one of these was your own test purchase, use “Move 1 to test” to take it out of the real numbers. It goes to the ${src.platform === 'ios' ? 'iOS test' : 'Android test'} view, so it can be moved back.`}
          </p>
          {byDay.length === 0 && <p className="text-[14px] text-slate-500">No purchases yet.</p>}
          <div className="divide-y divide-slate-100">
            {byDay.map((g) => (
              <div key={`${g.day}-${g.label}`} className="flex items-center gap-4 py-3">
                <span className="w-28 text-[14px] font-semibold tabular-nums">{g.day}</span>
                <span className="flex-1 text-[14px] text-slate-600">{g.label}</span>
                <span className="w-8 text-right text-[14px] font-bold tabular-nums">{g.ids.length}</span>
                <button onClick={() => void moveRow(g.ids[0], !src.test)} className="px-3 py-1.5 rounded-lg text-[12px] font-bold border border-amber-300 text-amber-700 bg-amber-50">
                  {src.test ? 'Move 1 back' : 'Move 1 to test'}
                </button>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {detail === 'sessions' && (
        <Modal title="Sessions · last 30 days" onClose={() => setDetail(null)}>
          {change !== null && <p className="text-[13px] text-slate-500 mb-3">{monthYear()} so far vs the same days last month: {change >= 0 ? '+' : ''}{change}%.</p>}
          <ListBars rows={[...(ov?.sessions_by_day ?? [])].reverse().map((r) => ({ label: r.day, value: r.sessions }))} empty="No sessions in the last 30 days." />
        </Modal>
      )}

      {detail === 'views' && (
        <Modal title="Screen views by month" onClose={() => setDetail(null)}>
          <ListBars rows={[...(ov?.views_by_month ?? [])].reverse().map((r) => ({ label: `${monthName(r.month)} ${r.month.slice(0, 4)}`, value: r.views }))} empty="No views yet." />
        </Modal>
      )}

      {detail === 'paywall' && (
        <Modal title="Paywall" onClose={() => setDetail(null)}>
          <p className="text-[12px] font-extrabold uppercase tracking-widest text-slate-500">All time</p>
          <div className="mt-2"><Funnel f={ov?.paywall ?? { views: 0, unlock: 0, purchased: 0, dismissed: 0 }} /></div>
          <p className="text-[12px] font-extrabold uppercase tracking-widest text-slate-500 mt-6">Where people saw it (all time)</p>
          <div className="mt-3"><ListBars rows={(ov?.paywall_triggers ?? []).map((r) => ({ label: r.trigger ?? 'unknown', value: r.views }))} empty="Not seen yet." /></div>
          <p className="text-[12px] font-extrabold uppercase tracking-widest text-slate-500 mt-6">{day}</p>
          <div className="mt-2"><Funnel f={dd?.paywall ?? { views: 0, unlock: 0, purchased: 0, dismissed: 0 }} /></div>
        </Modal>
      )}

      {detail === 'sources' && (
        <Modal title="Traffic sources · 30 days" onClose={() => setDetail(null)}>
          <p className="text-[13px] text-slate-500 mb-4">Visits to sonopass.com by where they came from. Add ?utm_source=tiktok to links you share to see them here by name.</p>
          <ListBars rows={(ov?.sources ?? []).map((r) => ({ label: r.source, value: r.sessions }))} empty="No visits recorded yet." />
        </Modal>
      )}

      {detail === 'campaigns' && (
        <Modal title="UTM campaigns · 30 days" onClose={() => setDetail(null)} wide>
          {campaignNote ? <p className="text-[14px] text-amber-700 mb-4">{campaignNote}</p> : src.platform === 'web' && <CampaignTable rows={campaigns} />}
          <div className="mt-5"><LinkBuilder /></div>
          <p className="text-[12.5px] text-slate-500 mt-4 leading-relaxed">
            Links to sonopass.com/get pass the tags on to the stores too: Google Play shows them in Play Console → Acquisition reports,
            and the App Store shows the campaign name in App Store Connect → Analytics → Acquisition → Campaigns.
          </p>
        </Modal>
      )}

      {detail === 'pages' && (
        <Modal title="Top pages · all time" onClose={() => setDetail(null)}>
          <ListBars rows={(ov?.top_pages ?? []).map((r) => ({ label: r.screen, value: r.views }))} empty="No views yet." />
        </Modal>
      )}

      {detail === 'activity' && (
        <Modal title={`Study sessions finished · ${day}`} onClose={() => setDetail(null)}>
          <ListBars rows={(dd?.activity ?? []).map((r) => ({ label: r.what ?? 'Other', value: Number(r.count) }))} empty="None recorded." />
        </Modal>
      )}

      {detail === 'journeys' && (
        <Modal title={`Journeys · ${day}`} onClose={() => setDetail(null)}>
          <div className="space-y-2">
            {(dd?.journeys ?? []).map((j, i) => (
              <p key={i} className="font-mono text-[13px] text-slate-700 leading-relaxed border-b border-slate-100 pb-2">{tidyJourney(j).join(' → ')}</p>
            ))}
          </div>
        </Modal>
      )}

      {detail === 'heatmap' && (
        <Modal title={`Tap heatmap · ${day}`} onClose={() => setDetail(null)} wide>
          <div className="grid gap-6 md:grid-cols-[260px_1fr]">
            <div className="space-y-1">
              {screens.map((r) => (
                <button
                  key={r.screen}
                  onClick={() => setSelected(r.screen)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left font-mono text-[13px] ${selected === r.screen ? 'bg-[#0E1726] text-white' : 'hover:bg-slate-100'}`}
                >
                  <span className="truncate">{r.screen}</span>
                  <span className="shrink-0 ml-2 tabular-nums">{r.views} <span className="opacity-60">/ {r.taps}</span></span>
                </button>
              ))}
            </div>
            <div>
              <div className="flex items-center justify-between max-w-[402px]">
                <p className="text-[12px] font-extrabold uppercase tracking-widest text-slate-500">Screen · {selected ?? '—'}</p>
                <label className="flex items-center gap-2 text-[13px] text-slate-600">
                  <input type="checkbox" checked={showHeat} onChange={(e) => setShowHeat(e.target.checked)} /> Show heat
                </label>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-full bg-slate-100 mt-3 max-w-[402px]">
                {([['free', 'Free members'], ['pro', 'Pro members'], ['all', 'Everyone']] as const).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setMember(k)}
                    className={`flex-1 px-3 py-1.5 rounded-full text-[13px] font-bold transition-colors ${member === k ? 'bg-[#0E1726] text-white' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {selected && (
                <div className="mt-3 rounded-[30px] overflow-hidden border-[6px] border-[#0E1726] bg-white" style={{ width: 402, height: 856 }}>
                  <iframe ref={frameRef} key={`${selected}:${member}`} src={`${selected}?heatmap=1&as=${member === 'pro' ? 'pro' : 'free'}`} title={`Preview of ${selected}`} onLoad={sendHeat} style={{ width: 390, height: 844, border: 0 }} />
                </div>
              )}
              <p className="text-[12px] text-slate-500 mt-2 max-w-[402px]">
                {points.length} taps on this screen from {member === 'all' ? 'everyone' : member === 'pro' ? 'Pro members' : 'free members'}, shown on the {member === 'pro' ? 'Pro' : 'free'} version of the screen.
                {member === 'all' && ' Includes taps from before free and Pro were recorded separately.'}
                {' '}Positions are scaled to a phone-sized preview, so spots near the edges are approximate.
              </p>
              {memberNote && <p className="text-[12px] text-amber-700 bg-amber-50 rounded-xl px-3 py-2 mt-2 max-w-[402px]">{memberNote}</p>}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
