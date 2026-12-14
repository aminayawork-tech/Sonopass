// Builds a Markdown report of the analytics for /admin/heatmap → Export, to read or hand to an
// assistant for review. Everything here is anonymous: install and session IDs are random and are
// never written to the report; only counts, screens, event names and short labels are.
import type { SupabaseClient } from '@supabase/supabase-js';

export type ExportRange = 7 | 30 | 90 | 0; // 0 = all time

type Row = {
  day: string;
  created_at: string;
  install_id: string;
  session_id: string;
  screen: string;
  kind: 'view' | 'tap' | 'event';
  name: string | null;
  detail: string | null;
  ref: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  x: number | null;
  y: number | null;
  layer: 'content' | 'fixed' | null;
  vh: number | null;
};

type PurchaseRow = { day: string; product_id: string; price: number | null; currency: string | null; env: string; is_test: boolean; platform: string };

const SOURCES = [
  { label: 'iOS app (live)', platform: 'ios', env: 'prod' },
  { label: 'Android app (live)', platform: 'android', env: 'prod' },
  { label: 'Website (live)', platform: 'web', env: 'prod' },
  { label: 'iOS test (TestFlight / Xcode)', platform: 'ios', env: 'test' },
  { label: 'Android test', platform: 'android', env: 'test' },
  { label: 'Website test (previews / localhost)', platform: 'web', env: 'test' },
] as const;

const PAGE = 1000;
const MAX_ROWS = 60000;
const SESSION_GAP_CAP_MS = 30 * 60 * 1000;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (day: string, n: number) => isoDay(new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000));
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');
const esc = (v: string | null | undefined) => (v ?? '—').replace(/\|/g, '/').replace(/\n/g, ' ');
const n0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toLocaleString('en-US') : '—');

function median(values: number[]) {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function duration(ms: number) {
  if (!ms || ms < 1000) return '<1s';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

function table(head: string[], rows: (string | number)[][]) {
  if (rows.length === 0) return '_No data._\n';
  const line = (cells: (string | number)[]) => `| ${cells.map((c) => (typeof c === 'number' ? n0(c) : c)).join(' | ')} |`;
  return [line(head), `| ${head.map(() => '---').join(' | ')} |`, ...rows.map(line)].join('\n') + '\n';
}

function countBy<T>(items: T[], key: (t: T) => string | null | undefined) {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = key(it);
    if (k == null || k === '') continue;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

async function fetchRows(supabase: SupabaseClient, platform: string, env: string, since: string | null) {
  const rows: Row[] = [];
  let truncated = false;
  for (let from = 0; ; from += PAGE) {
    let q = supabase
      .from('analytics_events')
      .select('day, created_at, install_id, session_id, screen, kind, name, detail, ref, utm_source, utm_medium, utm_campaign, x, y, layer, vh')
      .eq('platform', platform)
      .eq('env', env)
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (since) q = q.gte('day', since);
    const { data, error } = await q;
    if (error) throw error;
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE) break;
    if (rows.length >= MAX_ROWS) {
      truncated = true;
      break;
    }
  }
  return { rows, truncated };
}

function section(label: string, rows: Row[], purchases: PurchaseRow[], truncated: boolean, isWeb: boolean) {
  const out: string[] = [];
  out.push(`## ${label}\n`);
  if (rows.length === 0 && purchases.length === 0) {
    out.push('_No data in this period._\n');
    return out.join('\n');
  }
  if (truncated) out.push(`> Only the first ${n0(MAX_ROWS)} events of this period were exported; pick a shorter period for full numbers.\n`);

  const views = rows.filter((r) => r.kind === 'view');
  const taps = rows.filter((r) => r.kind === 'tap');
  const events = rows.filter((r) => r.kind === 'event');

  // Sessions
  type S = { id: string; install: string; start: number; end: number; screens: { screen: string; at: number }[]; events: Row[]; first: Row };
  const sessions = new Map<string, S>();
  for (const r of rows) {
    const at = Date.parse(r.created_at);
    let s = sessions.get(r.session_id);
    if (!s) {
      s = { id: r.session_id, install: r.install_id, start: at, end: at, screens: [], events: [], first: r };
      sessions.set(r.session_id, s);
    }
    s.start = Math.min(s.start, at);
    s.end = Math.max(s.end, at);
    if (r.kind === 'view') s.screens.push({ screen: r.screen, at });
    if (r.kind === 'event') s.events.push(r);
  }
  const sessionList = [...sessions.values()];
  for (const s of sessionList) s.screens.sort((a, b) => a.at - b.at);
  const installs = new Set(rows.map((r) => r.install_id));
  const withViews = sessionList.filter((s) => s.screens.length > 0);
  const bounced = withViews.filter((s) => s.screens.length === 1).length;

  out.push('### Summary\n');
  out.push(table(['Metric', 'Value'], [
    ['Devices / browsers (unique installs)', installs.size],
    ['Sessions (new after 30 min idle)', sessionList.length],
    ['Screen views', views.length],
    ['Taps', taps.length],
    ['Named events', events.length],
    ['Median session length', duration(median(sessionList.map((s) => s.end - s.start)))],
    ['Median screens per session', median(withViews.map((s) => s.screens.length)).toString()],
    ['Sessions that saw only one screen', `${n0(bounced)} (${pct(bounced, withViews.length)})`],
    ['Sessions per device', installs.size ? (sessionList.length / installs.size).toFixed(1) : '—'],
  ]));

  // Retention
  const daysByInstall = new Map<string, Set<string>>();
  for (const r of rows) {
    let set = daysByInstall.get(r.install_id);
    if (!set) daysByInstall.set(r.install_id, (set = new Set()));
    set.add(r.day);
  }
  const firstDay = new Map<string, string>();
  for (const [id, set] of daysByInstall) firstDay.set(id, [...set].sort()[0]);
  const today = isoDay(new Date());
  const returnRate = (offsetFrom: number, offsetTo: number) => {
    let eligible = 0;
    let returned = 0;
    for (const [id, first] of firstDay) {
      if (addDays(first, offsetTo) > today) continue;
      eligible++;
      const set = daysByInstall.get(id)!;
      for (let d = offsetFrom; d <= offsetTo; d++) {
        if (set.has(addDays(first, d))) {
          returned++;
          break;
        }
      }
    }
    return eligible ? `${pct(returned, eligible)} (${returned} of ${eligible})` : '— (too early)';
  };
  const multiDay = [...daysByInstall.values()].filter((s) => s.size >= 2).length;
  out.push('### Coming back\n');
  out.push('Counted per device, from the first day it appears in this period.\n');
  out.push(table(['Measure', 'Value'], [
    ['Came back the next day', returnRate(1, 1)],
    ['Came back within 7 days', returnRate(1, 7)],
    ['Came back between day 8 and 30', returnRate(8, 30)],
    ['Used it on 2+ different days', `${n0(multiDay)} of ${n0(installs.size)} (${pct(multiDay, installs.size)})`],
  ]));

  // By day
  const dayMap = new Map<string, { installs: Set<string>; sessions: Set<string>; views: number; taps: number; fresh: number }>();
  for (const r of rows) {
    let d = dayMap.get(r.day);
    if (!d) dayMap.set(r.day, (d = { installs: new Set(), sessions: new Set(), views: 0, taps: 0, fresh: 0 }));
    d.installs.add(r.install_id);
    d.sessions.add(r.session_id);
    if (r.kind === 'view') d.views++;
    if (r.kind === 'tap') d.taps++;
  }
  for (const first of firstDay.values()) {
    const d = dayMap.get(first);
    if (d) d.fresh++;
  }
  out.push('### By day\n');
  out.push(table(['Day', 'Devices', 'First seen this period', 'Sessions', 'Views', 'Taps'],
    [...dayMap.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([day, d]) => [day, d.installs.size, d.fresh, d.sessions.size, d.views, d.taps])));

  // Screens
  type Sc = { views: number; sessions: Set<string>; taps: number; time: number[]; exits: number; entries: number };
  const screens = new Map<string, Sc>();
  const sc = (name: string) => {
    let v = screens.get(name);
    if (!v) screens.set(name, (v = { views: 0, sessions: new Set(), taps: 0, time: [], exits: 0, entries: 0 }));
    return v;
  };
  for (const r of views) {
    const v = sc(r.screen);
    v.views++;
    v.sessions.add(r.session_id);
  }
  for (const r of taps) sc(r.screen).taps++;
  for (const s of withViews) {
    sc(s.screens[0].screen).entries++;
    sc(s.screens[s.screens.length - 1].screen).exits++;
    for (let i = 0; i < s.screens.length - 1; i++) {
      const gap = s.screens[i + 1].at - s.screens[i].at;
      if (gap > 0 && gap <= SESSION_GAP_CAP_MS) sc(s.screens[i].screen).time.push(gap);
    }
  }
  out.push('### Screens\n');
  out.push('Time on screen = median time until the next screen opened (last screens of a session are not timed). Exit = the last screen seen in a session.\n');
  out.push(table(['Screen', 'Views', 'Sessions', 'Taps', 'Taps / view', 'Median time', 'Entry', 'Exit', 'Exit rate'],
    [...screens.entries()].sort((a, b) => b[1].views - a[1].views).slice(0, 40).map(([name, v]) => [
      esc(name), v.views, v.sessions.size, v.taps, v.views ? (v.taps / v.views).toFixed(1) : '—', v.time.length ? duration(median(v.time)) : '—', v.entries, v.exits, pct(v.exits, v.sessions.size),
    ])));

  // Journeys and screen-to-screen moves
  const paths = countBy(withViews, (s) => {
    const seq: string[] = [];
    for (const x of s.screens) if (seq[seq.length - 1] !== x.screen) seq.push(x.screen);
    return seq.slice(0, 6).join(' → ') + (seq.length > 6 ? ' → …' : '');
  });
  out.push('### Most common journeys (first 6 screens of a session)\n');
  out.push(table(['Sessions', 'Journey'], paths.slice(0, 20).map(([p, c]) => [c, esc(p)])));

  const moves = new Map<string, number>();
  for (const s of withViews) {
    for (let i = 0; i < s.screens.length - 1; i++) {
      const a = s.screens[i].screen;
      const b = s.screens[i + 1].screen;
      if (a !== b) moves.set(`${a} → ${b}`, (moves.get(`${a} → ${b}`) ?? 0) + 1);
    }
  }
  out.push('### Most common next screen\n');
  out.push(table(['Times', 'From → to'], [...moves.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([m, c]) => [c, esc(m)])));

  // Named events
  if (events.length) {
    out.push('### Named events\n');
    const sessionsWith = (name: string) => new Set(events.filter((e) => e.name === name).map((e) => e.session_id)).size;
    out.push(table(['Event', 'Count', 'Sessions'], countBy(events, (e) => e.name).map(([name, c]) => [esc(name), c, sessionsWith(name)])));
    out.push('Top event details (event: detail):\n');
    out.push(table(['Count', 'Event', 'Detail'], countBy(events, (e) => (e.detail ? `${e.name}\u0000${e.detail}` : null)).slice(0, 40).map(([k, c]) => {
      const [name, detail] = k.split('\u0000');
      return [c, esc(name), esc(detail)];
    })));

    const pv = events.filter((e) => e.name === 'paywall_view');
    if (pv.length) {
      const by = (name: string) => events.filter((e) => e.name === name).length;
      out.push('### Paywall funnel\n');
      out.push(table(['Step', 'Count', 'Of paywall views'], [
        ['Paywall shown', pv.length, '100%'],
        ['Tapped a plan / unlock', by('paywall_unlock'), pct(by('paywall_unlock'), pv.length)],
        ['Purchased', by('paywall_purchase'), pct(by('paywall_purchase'), pv.length)],
        ['Closed without buying', by('paywall_dismiss'), pct(by('paywall_dismiss'), pv.length)],
      ]));
      const triggerOf = (e: Row) => (e.detail ?? '').split(':')[0] || '(unknown)';
      const buys = countBy(events.filter((e) => e.name === 'paywall_purchase'), triggerOf);
      const buyMap = new Map(buys);
      out.push('Where the paywall was opened from:\n');
      out.push(table(['Opened from', 'Views', 'Purchases', 'Rate'], countBy(pv, triggerOf).map(([t, c]) => [esc(t), c, buyMap.get(t) ?? 0, pct(buyMap.get(t) ?? 0, c)])));
      const plans = countBy(events.filter((e) => e.name === 'paywall_unlock'), (e) => (e.detail ?? '').split(':')[1] || '(unknown)');
      if (plans.length) out.push(table(['Plan tapped', 'Times'], plans.map(([p, c]) => [esc(p), c])));
    }
  }

  // Tap hot spots per screen (positions only)
  out.push('### Where people tap (busiest screens)\n');
  out.push('Areas: left/centre/right thirds of the width. Content taps are measured from the top of the scrolled page (in 200 px bands); fixed bars are the header (top) or bottom bars.\n');
  const tapScreens = countBy(taps, (t) => t.screen).slice(0, 12);
  const tapRows: (string | number)[][] = [];
  for (const [screen, total] of tapScreens) {
    const area = countBy(taps.filter((t) => t.screen === screen), (t) => {
      const col = t.x == null ? '?' : t.x < 1 / 3 ? 'left' : t.x < 2 / 3 ? 'centre' : 'right';
      if (t.layer === 'fixed') return `${(t.y ?? 0) < 0 ? 'bottom bar' : 'top bar'}, ${col}`;
      const band = Math.floor(Math.max(0, t.y ?? 0) / 200) * 200;
      return `${band}–${band + 200} px, ${col}`;
    }).slice(0, 4);
    tapRows.push([esc(screen), total, area.map(([a, c]) => `${a} (${c})`).join('; ')]);
  }
  out.push(table(['Screen', 'Taps', 'Busiest areas'], tapRows));

  // Website: where visits came from
  if (isWeb) {
    const sourceView = new Map<string, Row>();
    for (const r of views) if ((r.ref || r.utm_source) && !sourceView.has(r.session_id)) sourceView.set(r.session_id, r);
    const firstViews = [...sourceView.values()];
    out.push('### Where website visits came from\n');
    out.push(table(['Source', 'Visits'], countBy(firstViews, (r) => r.ref).slice(0, 25).map(([s, c]) => [esc(s), c])));
    const storeBySession = new Map<string, number>();
    for (const e of events) if (e.name === 'store_redirect') storeBySession.set(e.session_id, (storeBySession.get(e.session_id) ?? 0) + 1);
    const camp = new Map<string, { visits: number; store: number }>();
    for (const r of firstViews) {
      if (!r.utm_source) continue;
      const k = [r.utm_source, r.utm_medium ?? '—', r.utm_campaign ?? '—'].join(' / ');
      const v = camp.get(k) ?? { visits: 0, store: 0 };
      v.visits++;
      if (storeBySession.has(r.session_id)) v.store++;
      camp.set(k, v);
    }
    out.push('UTM campaigns (source / medium / campaign):\n');
    out.push(table(['Campaign', 'Visits', 'Went to a store', 'Rate'], [...camp.entries()].sort((a, b) => b[1].visits - a[1].visits).map(([k, v]) => [esc(k), v.visits, v.store, pct(v.store, v.visits)])));
    const stores = countBy(events.filter((e) => e.name === 'store_redirect'), (e) => e.detail);
    if (stores.length) out.push(table(['Sent to store', 'Times'], stores.map(([s, c]) => [esc(s), c])));
  }

  // Purchases
  if (purchases.length) {
    out.push('### Purchases\n');
    const byProduct = new Map<string, { count: number; revenue: number; currency: string }>();
    for (const p of purchases) {
      const v = byProduct.get(p.product_id) ?? { count: 0, revenue: 0, currency: p.currency ?? '' };
      v.count++;
      v.revenue += Number(p.price ?? 0);
      byProduct.set(p.product_id, v);
    }
    out.push(table(['Product', 'Purchases', 'Revenue (before store cut)'], [...byProduct.entries()].map(([id, v]) => [esc(id), v.count, `${v.revenue.toFixed(2)} ${v.currency}`.trim()])));
    out.push(table(['Day', 'Product', 'Price'], purchases.map((p) => [p.day, esc(p.product_id), p.price == null ? '—' : `${Number(p.price).toFixed(2)} ${p.currency ?? ''}`.trim()])));
    out.push(`Paying devices vs all devices: ${purchases.length} purchases across ${n0(installs.size)} devices seen in this period.\n`);
  }

  return out.join('\n');
}

export async function buildAnalyticsReport(
  supabase: SupabaseClient,
  range: ExportRange,
  includeTest: boolean,
  onProgress?: (msg: string) => void,
): Promise<string> {
  const today = isoDay(new Date());
  const since = range ? addDays(today, -(range - 1)) : null;
  const picked = SOURCES.filter((s) => includeTest || s.env === 'prod');

  let purchases: PurchaseRow[] = [];
  {
    let q = supabase.from('purchases').select('day, product_id, price, currency, env, is_test, platform').order('created_at', { ascending: true }).limit(10000);
    if (since) q = q.gte('day', since);
    const { data, error } = await q;
    if (!error) purchases = (data ?? []) as PurchaseRow[];
  }

  const parts: string[] = [];
  const overview: (string | number)[][] = [];
  for (const s of picked) {
    onProgress?.(`Loading ${s.label}…`);
    const { rows, truncated } = await fetchRows(supabase, s.platform, s.env, since);
    const own = purchases.filter((p) => p.platform === s.platform && (s.env === 'test' ? p.env === 'test' || p.is_test : p.env === 'prod' && !p.is_test));
    parts.push(section(s.label, rows, own, truncated, s.platform === 'web'));
    overview.push([
      s.label,
      new Set(rows.map((r) => r.install_id)).size,
      new Set(rows.map((r) => r.session_id)).size,
      rows.filter((r) => r.kind === 'view').length,
      rows.filter((r) => r.kind === 'tap').length,
      own.length,
    ]);
  }

  const head = [
    '# SonoBuddy analytics export',
    '',
    `- Exported: ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC`,
    `- Period: ${since ? `${since} to ${today} (${range} days)` : `all time to ${today}`}`,
    `- Sources: ${picked.map((s) => s.label).join(', ')}`,
    '- Anonymous data only: random install and session IDs (not included here), screens, tap positions, named events and in-app purchases. No names, emails or typed text.',
    '- A session ends after 30 minutes without activity. Days are UTC.',
    '- Until app build 31, store-app users were recorded as test data (the app\'s internal "localhost" address was mistaken for testing). Older live iOS/Android usage therefore sits under the test sources.',
    '',
    '## At a glance',
    '',
    table(['Source', 'Devices', 'Sessions', 'Views', 'Taps', 'Purchases'], overview),
  ].join('\n');

  return [head, ...parts].join('\n\n');
}

export function downloadMarkdown(markdown: string, filename: string) {
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
