'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import type { HeatPoint } from '@/components/HeatmapOverlay';

// Admin-only dashboard (AccessGuard lets only admin accounts open /admin pages): where people tap,
// shown on the real screen, plus purchases and revenue. Data comes from src/lib/analytics.ts.

type SourceKey = 'web' | 'ios' | 'android' | 'ios_test' | 'android_test';
const SOURCES: { key: SourceKey; label: string; platform: 'web' | 'ios' | 'android'; test: boolean }[] = [
  { key: 'web', label: 'Website', platform: 'web', test: false },
  { key: 'ios', label: 'iOS app', platform: 'ios', test: false },
  { key: 'android', label: 'Android app', platform: 'android', test: false },
  { key: 'ios_test', label: 'iOS TestFlight (test data)', platform: 'ios', test: true },
  { key: 'android_test', label: 'Android test purchases', platform: 'android', test: true },
];

const PRODUCTS: Record<string, { name: string; full: number }> = {
  sonopass_pro_monthly: { name: 'Pro Monthly', full: 9.99 },
  sonopass_pro_lifetime: { name: 'Pro Lifetime', full: 49.99 },
  sonopass_hearts_refill: { name: 'Hearts Refill', full: 0.99 },
};

type Purchase = { id: number; day: string; product_id: string; price: number | null; currency: string | null; env: string; is_test: boolean; created_at: string };
type ScreenRow = { screen: string; sessions: number; views: number; taps: number };

const money = (n: number) => `$${n.toFixed(2)}`;
const todayStr = () => new Date().toISOString().slice(0, 10);

function priceLabel(p: Purchase) {
  const prod = PRODUCTS[p.product_id];
  const name = prod?.name ?? p.product_id;
  if (p.price == null) return `${name} (price unknown)`;
  const cur = p.currency && p.currency !== 'USD' ? ` ${p.currency}` : '';
  const sale = prod && (!p.currency || p.currency === 'USD') && p.price < prod.full - 0.001;
  return `${name} · ${sale ? 'Sale price' : 'Full price'} (${money(p.price)}${cur})`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-extrabold uppercase tracking-widest" style={{ color: '#4fd49a' }}>{label}</p>
      <p className="text-[30px] font-extrabold text-white mt-1 tabular-nums">{value}</p>
    </div>
  );
}

export default function HeatmapAdminPage() {
  const supabase = getSupabase();
  const [source, setSource] = useState<SourceKey>('ios');
  const [day, setDay] = useState(todayStr());
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [screens, setScreens] = useState<ScreenRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [points, setPoints] = useState<HeatPoint[]>([]);
  const [showHeat, setShowHeat] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const src = SOURCES.find((s) => s.key === source)!;
  const env = src.test ? 'test' : 'prod';

  const load = useCallback(async () => {
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // Purchases: real ones are prod and not moved to test; the test views show test builds and moved rows
      let purchaseRows: Purchase[] = [];
      if (src.platform !== 'web') {
        let q = supabase.from('purchases').select('id, day, product_id, price, currency, env, is_test, created_at').eq('platform', src.platform).order('created_at', { ascending: false }).limit(5000);
        q = src.test ? q.or('env.eq.test,is_test.eq.true') : q.eq('env', 'prod').eq('is_test', false);
        const { data, error: e } = await q;
        if (e) throw e;
        purchaseRows = (data ?? []) as Purchase[];
      }
      setPurchases(purchaseRows);

      const { data: screenData, error: e2 } = await supabase.rpc('analytics_screens', { p_platform: src.platform, p_env: env, p_day: day });
      if (e2) throw e2;
      const rows = ((screenData ?? []) as ScreenRow[]).map((r) => ({ ...r, sessions: Number(r.sessions), views: Number(r.views), taps: Number(r.taps) }));
      setScreens(rows);
      setSelected((cur) => (cur && rows.some((r) => r.screen === cur) ? cur : rows[0]?.screen ?? null));
    } catch (err) {
      setError((err as Error).message || 'Could not load analytics. Did you run the tap analytics SQL in Supabase?');
    } finally {
      setLoading(false);
    }
  }, [supabase, src.platform, src.test, env, day]);

  useEffect(() => {
    void load();
  }, [load]);

  // Taps for the selected screen
  useEffect(() => {
    if (!supabase || !selected) {
      setPoints([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('analytics_events')
        .select('x, y, layer')
        .eq('platform', src.platform)
        .eq('env', env)
        .eq('day', day)
        .eq('screen', selected)
        .eq('kind', 'tap')
        .limit(4000);
      if (!cancelled) setPoints(((data ?? []) as HeatPoint[]).filter((p) => p.x != null && p.y != null));
    })();
    return () => { cancelled = true; };
  }, [supabase, selected, src.platform, env, day]);

  // Send the taps to the preview frame whenever they change or the frame (re)loads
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

  const totals = useMemo(() => {
    const sum = (rows: Purchase[]) => rows.reduce((t, p) => t + (p.price ?? 0), 0);
    const todays = purchases.filter((p) => p.day === day);
    return { all: purchases.length, allRevenue: sum(purchases), dayCount: todays.length, dayRevenue: sum(todays) };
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

  const firstDay = purchases.length ? purchases[purchases.length - 1].day : null;
  const sessionsTotal = screens.reduce((t, r) => t + r.sessions, 0);
  const viewsTotal = screens.reduce((t, r) => t + r.views, 0);
  const tapsTotal = screens.reduce((t, r) => t + r.taps, 0);

  return (
    <div className="min-h-screen px-5 py-10" style={{ backgroundColor: '#0A111D', color: '#E2E8F0' }}>
      <div className="max-w-6xl mx-auto">
        <h1 className="text-[26px] font-extrabold text-white tracking-tight">Tap Analytics</h1>
        <p className="text-[14px] text-slate-400 mt-1">
          Where people tap, shown on the real screen. Offline taps queue on the device and appear once the app reconnects, so recent numbers may lag.
        </p>

        <div className="flex flex-wrap items-center gap-3 mt-6">
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as SourceKey)}
            className="h-10 px-3 rounded-xl text-[14px] text-white border border-slate-700"
            style={{ backgroundColor: '#111A2B' }}
          >
            {SOURCES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <input
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value || todayStr())}
            className="h-10 px-3 rounded-xl text-[14px] text-white border border-slate-700"
            style={{ backgroundColor: '#111A2B', colorScheme: 'dark' }}
          />
          <button onClick={() => void load()} className="h-10 px-5 rounded-xl text-[14px] font-bold text-white" style={{ backgroundColor: '#2E9BE6' }}>
            {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>

        {error && <p className="mt-4 text-[13px] text-red-400">{error}</p>}

        {/* Insights */}
        <h2 className="text-[18px] font-extrabold text-white mt-8">Insights</h2>
        <p className="text-[13px] text-slate-400 mt-1">
          {src.platform === 'web'
            ? 'Purchases happen in the iPhone and Android apps, so the website has no purchases.'
            : `Across every day on record for the ${src.label}${firstDay ? ` (${firstDay} – ${todayStr()})` : ''}.`}
        </p>
        {src.platform !== 'web' && (
          <>
            <div className="mt-3 rounded-2xl border px-5 py-4 flex flex-wrap gap-10" style={{ borderColor: '#1F6F52', backgroundColor: '#0F1E1C' }}>
              <Stat label="Purchases · all time" value={String(totals.all)} />
              <Stat label={`Revenue · all time (before ${src.platform === 'ios' ? "Apple's" : "Google's"} cut)`} value={money(totals.allRevenue)} />
            </div>

            <div className="mt-4 rounded-2xl border border-slate-800 px-5 py-4" style={{ backgroundColor: '#0E1626' }}>
              <p className="text-[12px] font-bold uppercase tracking-widest text-slate-300">Purchases by day</p>
              <p className="text-[12px] text-slate-500 mt-1">
                Compare with {src.platform === 'ios' ? 'App Store Connect → Sales and Trends' : 'Play Console → Financial reports'}.
                {src.test
                  ? ' Use “Move 1 back” to return a purchase to the real numbers.'
                  : ` If one of these was your own test purchase, use “Move 1 to test” to take it out of the real numbers. It goes to the ${src.platform === 'ios' ? 'iOS TestFlight (test data)' : 'Android test purchases'} view, so it can be moved back.`}
              </p>
              {byDay.length === 0 && <p className="text-[13px] text-slate-500 mt-4">No purchases yet.</p>}
              <div className="mt-2 divide-y divide-slate-800">
                {byDay.map((g) => (
                  <div key={`${g.day}-${g.label}`} className="flex items-center gap-4 py-3">
                    <span className="w-28 text-[14px] text-white tabular-nums">{g.day}</span>
                    <span className="flex-1 text-[14px] text-slate-300">{g.label}</span>
                    <span className="w-8 text-right text-[14px] font-bold text-white tabular-nums">{g.ids.length}</span>
                    <button
                      onClick={() => void moveRow(g.ids[0], !src.test)}
                      className="px-3 py-1.5 rounded-lg text-[12px] font-bold border"
                      style={{ color: '#FACC15', borderColor: '#854D0E' }}
                    >
                      {src.test ? 'Move 1 back' : 'Move 1 to test'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 rounded-2xl border px-5 py-4 flex flex-wrap gap-10" style={{ borderColor: '#1F6F52', backgroundColor: '#0F1E1C' }}>
              <Stat label={`Purchases · ${day}`} value={String(totals.dayCount)} />
              <Stat label={`Revenue · ${day} (before ${src.platform === 'ios' ? "Apple's" : "Google's"} cut)`} value={money(totals.dayRevenue)} />
            </div>
          </>
        )}

        {/* Screens + heat preview */}
        <div className="mt-8 grid gap-8 md:grid-cols-[280px_1fr]">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-widest text-slate-300">Screens</p>
            <p className="text-[12px] text-slate-500 mt-1">{sessionsTotal} sessions · {viewsTotal} views · {tapsTotal} taps</p>
            <div className="mt-3 space-y-1.5">
              {screens.length === 0 && <p className="text-[13px] text-slate-500">No activity on {day}.</p>}
              {screens.map((r) => (
                <button
                  key={r.screen}
                  onClick={() => setSelected(r.screen)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left font-mono text-[13px]"
                  style={{ backgroundColor: selected === r.screen ? '#123456' : '#111A2B', color: selected === r.screen ? '#7CC4FF' : '#E2E8F0' }}
                >
                  <span className="truncate">{r.screen}</span>
                  <span className="shrink-0 ml-2 tabular-nums"><b className="text-white">{r.views}</b> <span className="text-slate-500">/ {r.taps}</span></span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mt-2">views / taps</p>
          </div>

          <div>
            <div className="flex items-center justify-between max-w-[390px]">
              <p className="text-[12px] font-bold uppercase tracking-widest text-slate-300">Screen · {selected ?? '—'}</p>
              <label className="flex items-center gap-2 text-[13px] text-slate-300">
                <input type="checkbox" checked={showHeat} onChange={(e) => setShowHeat(e.target.checked)} /> Show heat
              </label>
            </div>
            {selected ? (
              <div className="mt-3 rounded-[28px] overflow-hidden border-[6px] border-slate-800 bg-white" style={{ width: 402, height: 856 }}>
                <iframe
                  ref={frameRef}
                  key={selected}
                  src={`${selected}?heatmap=1`}
                  title={`Preview of ${selected}`}
                  onLoad={sendHeat}
                  style={{ width: 390, height: 844, border: 0 }}
                />
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-slate-500">Pick a screen to see where people tap.</p>
            )}
            <p className="text-[11px] text-slate-500 mt-2 max-w-[390px]">
              {points.length} taps on this screen on {day}. Positions are scaled to a phone-sized preview, so spots near the edges are approximate.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
