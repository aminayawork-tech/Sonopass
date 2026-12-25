// Anonymous tap analytics for the admin heatmap (/admin/heatmap).
// Records which screens are opened and where people tap (positions only, never what they type), with a
// random install ID that is not linked to their account. Events queue on the device and upload in small
// batches, so taps made offline appear once the app reconnects.
import { getSupabase } from '@/lib/supabase/client';
import { storePlatform } from '@/lib/platform';

export type AnalyticsPlatform = 'web' | 'ios' | 'android';
type Env = 'prod' | 'test';

type EventRow = {
  platform: AnalyticsPlatform;
  env: Env;
  install_id: string;
  session_id: string;
  screen: string;
  kind: 'view' | 'tap' | 'event';
  name?: string;
  detail?: string;
  ref?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  x?: number;
  y?: number;
  layer?: 'content' | 'fixed';
  vw?: number;
  vh?: number;
  pro?: boolean;
  country?: string;
  created_at: string;
  day: string;
};

const QUEUE_KEY = 'sonopass_analytics_queue';
const INSTALL_KEY = 'sonopass_analytics_install';
const SESSION_KEY = 'sonopass_analytics_session';
const ERROR_KEY = 'sonopass_analytics_error';
const MAX_QUEUE = 800;
const FLUSH_MS = 10000;
const SESSION_IDLE_MS = 30 * 60 * 1000;

let started = false;
let queue: EventRow[] = [];
let flushing = false;
let currentScreen = '/';
// Whether the person using the app is a Pro member (null until their plan is known)
let memberPro: boolean | null = null;

export function setAnalyticsMember(pro: boolean | null) {
  memberPro = pro;
}

// Country (2-letter code) for the dashboard's Top countries. This site is a
// static export with no server of its own, so it asks sonobuddy.com, which
// reads it from Vercel's edge (no IP or city). Looked up once a day and kept
// on the device; events go without it until it's known.
const COUNTRY_KEY = 'sonopass_analytics_country';
const GEO_URL = 'https://www.sonobuddy.com/api/geo/';
let country: string | undefined;
async function loadCountry() {
  try {
    const saved = JSON.parse(safeGet(COUNTRY_KEY) || 'null') as { c: string | null; at: number } | null;
    if (saved && Date.now() - saved.at < 24 * 60 * 60 * 1000) { country = saved.c ?? undefined; return; }
    const res = await fetch(GEO_URL, { cache: 'no-store' });
    if (!res.ok) return;
    const { country: c } = (await res.json()) as { country: string | null };
    country = c && /^[A-Z]{2}$/.test(c) ? c : undefined;
    safeSet(COUNTRY_KEY, JSON.stringify({ c: country ?? null, at: Date.now() }));
  } catch { /* offline: try again next launch */ }
}

function randomId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function safeGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSet(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
}

function installId(): string {
  let id = safeGet(INSTALL_KEY);
  if (!id) {
    id = randomId();
    safeSet(INSTALL_KEY, id);
  }
  return id;
}

// A new session after 30 minutes without activity
function sessionId(): string {
  const now = Date.now();
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null') as { id: string; at: number } | null;
    if (saved && now - saved.at < SESSION_IDLE_MS) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: saved.id, at: now }));
      return saved.id;
    }
    const id = randomId();
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id, at: now }));
    return id;
  } catch {
    return 'nosession';
  }
}

export function analyticsPlatform(): AnalyticsPlatform {
  return storePlatform() ?? 'web';
}

// Test data: TestFlight / Xcode builds (flag set by the iOS app), local development, previews
function analyticsEnv(): Env {
  if (typeof window === 'undefined') return 'prod';
  const w = window as unknown as { __sonopassEnv?: string };
  if (w.__sonopassEnv === 'test') return 'test';
  // The store apps load their screens from "localhost" too, so only check the address on the website
  if (analyticsPlatform() !== 'web') return 'prod';
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.vercel.app')) return 'test';
  return 'prod';
}

export function normalizeScreen(pathname: string): string {
  return (pathname || '/').replace(/\.html$/, '').replace(/\/$/, '') || '/';
}

function excluded(screen: string) {
  if (screen.startsWith('/admin')) return true;
  if (typeof window === 'undefined') return true;
  // The admin heatmap preview loads screens in a frame; never count those
  if (window.self !== window.top) return true;
  return false;
}

// The element that scrolls the page: <main> on screens with the bottom bar, #app-scroll in the store
// app, otherwise the document. Shared with the heatmap overlay so positions line up.
export function pageScroller(): HTMLElement {
  const main = document.querySelector('main');
  if (main && main.scrollHeight > main.clientHeight + 1 && getComputedStyle(main).overflowY !== 'visible') return main;
  const app = document.getElementById('app-scroll');
  if (app && app.scrollHeight > app.clientHeight + 1 && getComputedStyle(app).overflowY !== 'visible') return app;
  return (document.scrollingElement as HTMLElement) || document.documentElement;
}

function insideFixed(el: Element | null): boolean {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const pos = getComputedStyle(n).position;
    if (pos === 'fixed' || pos === 'sticky') return true;
  }
  return false;
}

function push(row: Omit<EventRow, 'platform' | 'env' | 'install_id' | 'session_id' | 'created_at' | 'day'>) {
  const now = new Date();
  queue.push({
    platform: analyticsPlatform(),
    env: analyticsEnv(),
    install_id: installId(),
    session_id: sessionId(),
    created_at: now.toISOString(),
    day: now.toISOString().slice(0, 10),
    ...(memberPro === null ? {} : { pro: memberPro }),
    ...(country ? { country } : {}),
    ...row,
  });
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  safeSet(QUEUE_KEY, JSON.stringify(queue));
}

// Website only: where this visit came from (another site's domain, a ?utm_source= tag, or "direct").
// Recorded once, on the first screen of each visit. Only the domain is kept, never the full address.
const REF_KEY = 'sonopass_analytics_ref_done';
export type Utm = { utm_source?: string; utm_medium?: string; utm_campaign?: string; utm_content?: string };
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const;

// UTM tags on the current address, cleaned up (lowercase, short, safe characters)
export function currentUtm(): Utm {
  const out: Utm = {};
  if (typeof window === 'undefined') return out;
  const params = new URLSearchParams(window.location.search);
  for (const k of UTM_KEYS) {
    const v = params.get(k);
    if (v) out[k] = v.toLowerCase().replace(/[^a-z0-9._\-+ ]/g, '').trim().slice(0, 60) || undefined;
  }
  return out;
}

function visitSource(): { ref: string; utm: Utm } | undefined {
  if (analyticsPlatform() !== 'web') return undefined;
  try {
    if (sessionStorage.getItem(REF_KEY)) return undefined;
    sessionStorage.setItem(REF_KEY, '1');
  } catch {
    return undefined;
  }
  const utm = currentUtm();
  if (utm.utm_source) return { ref: utm.utm_source, utm };
  return { ref: referrerHost(), utm };
}

function referrerHost(): string {
  try {
    const host = new URL(document.referrer).hostname.replace(/^www\./, '');
    if (host && host !== window.location.hostname.replace(/^www\./, '')) return host.slice(0, 60);
  } catch {
    // no referrer
  }
  return 'direct';
}

export function trackScreen(pathname: string) {
  const screen = normalizeScreen(pathname);
  currentScreen = screen;
  if (!started || excluded(screen)) return;
  const src = visitSource();
  push({ screen, kind: 'view', ...(src ? { ref: src.ref, ...src.utm } : {}) });
}

// Named moments for the dashboard: paywall funnel (paywall_view / _unlock / _purchase / _dismiss) and
// finished study sessions (session_done). `detail` is a screen path or a short label, never user text.
export function trackEvent(name: string, detail?: string) {
  if (typeof window === 'undefined') return;
  const screen = currentScreen || normalizeScreen(window.location.pathname);
  if (!started || excluded(screen)) return;
  push({ screen, kind: 'event', name, ...(detail ? { detail: detail.slice(0, 80) } : {}) });
}

function onTap(e: MouseEvent) {
  const screen = currentScreen;
  if (excluded(screen)) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const x = Math.round((e.clientX / Math.max(1, vw)) * 1000) / 1000;
  if (insideFixed(e.target as Element)) {
    // Fixed bars: measure from whichever screen edge is closer (bottom bars stay at the bottom)
    const y = e.clientY > vh / 2 ? e.clientY - vh : e.clientY;
    push({ screen, kind: 'tap', x, y: Math.round(y), layer: 'fixed', vw, vh });
    return;
  }
  const scroller = pageScroller();
  const isDoc = scroller === document.scrollingElement || scroller === document.documentElement;
  const top = isDoc ? 0 : scroller.getBoundingClientRect().top;
  const y = e.clientY - top + (isDoc ? window.scrollY : scroller.scrollTop);
  push({ screen, kind: 'tap', x, y: Math.round(y), layer: 'content', vw, vh });
}

// Sends queued events now (used right before leaving the site, e.g. sonopass.com/get → App Store)
export async function flushNow(timeoutMs = 1200) {
  await Promise.race([flush(), new Promise((r) => setTimeout(r, timeoutMs))]);
}

async function flush() {
  if (flushing || queue.length === 0) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const supabase = getSupabase();
  if (!supabase) return;
  flushing = true;
  const batch = queue.slice(0, 200);
  try {
    // Newer columns first; if the database hasn't been updated yet, retry without them (oldest last)
    const withoutCountry = batch.map(({ country: _k, ...rest }) => rest);
    const withoutPro = withoutCountry.map(({ pro: _p, ...rest }) => rest);
    const noUtm = withoutPro.map(({ utm_source: _a, utm_medium: _b, utm_campaign: _c, utm_content: _e, ...rest }) => rest);
    const basic = noUtm.filter((e) => e.kind !== 'event').map(({ name: _n, detail: _d, ref: _r, ...rest }) => rest);
    let error: { message: string } | null = null;
    for (const rows of [batch, withoutCountry, withoutPro, noUtm, basic]) {
      ({ error } = rows.length ? await supabase.from('analytics_events').insert(rows) : { error: null });
      if (!error) break;
    }
    if (!error) {
      queue = queue.slice(batch.length);
      safeSet(QUEUE_KEY, JSON.stringify(queue));
      try { localStorage.removeItem(ERROR_KEY); } catch { /* ignore */ }
    } else {
      // Shown on /admin/heatmap so a refused upload is visible instead of silently showing 0
      safeSet(ERROR_KEY, JSON.stringify({ at: new Date().toISOString(), message: error.message || String(error) }));
    }
  } catch {
    // offline or blocked: keep the queue and try again later
  } finally {
    flushing = false;
  }
}

export function startAnalytics() {
  if (started || typeof window === 'undefined') return;
  if (window.self !== window.top) return; // heatmap preview frame
  started = true;
  void loadCountry();
  try {
    const saved = JSON.parse(safeGet(QUEUE_KEY) || '[]');
    if (Array.isArray(saved)) queue = saved.slice(-MAX_QUEUE);
  } catch {
    queue = [];
  }
  document.addEventListener('click', onTap, { capture: true, passive: true });
  window.setInterval(() => void flush(), FLUSH_MS);
  window.addEventListener('online', () => void flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush();
  });
  void flush();
}

// For the dashboard: why this browser's uploads are failing (if they are) and how many events wait
export function uploadStatus(): { waiting: number; error: { at: string; message: string } | null } {
  let error = null;
  let waiting = 0;
  try { error = JSON.parse(safeGet(ERROR_KEY) || 'null'); } catch { /* ignore */ }
  try { waiting = (JSON.parse(safeGet(QUEUE_KEY) || '[]') as unknown[]).length; } catch { /* ignore */ }
  return { waiting, error };
}

// Purchases for the dashboard's revenue numbers (price before Apple's / Google's cut)
export async function logPurchase(productId: string, price: number | null, currency: string | null) {
  const platform = analyticsPlatform();
  if (platform === 'web') return;
  const supabase = getSupabase();
  if (!supabase) return;
  try {
    await supabase.from('purchases').insert({
      platform,
      env: analyticsEnv(),
      install_id: installId(),
      product_id: productId,
      price,
      currency,
    });
  } catch {
    // Never let analytics get in the way of a purchase
  }
}
