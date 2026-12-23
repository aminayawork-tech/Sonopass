'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Layers, Timer, BookMarked, Target, Lightbulb, CloudUpload, Check, type LucideIcon } from 'lucide-react';
import GradientIcon, { type GradientName } from '@/components/GradientIcon';
import { useAuth } from '@/contexts/AuthContext';
import { buy, restore, getStorePrices, storeAvailable, FALLBACK_PRICES, isSubscription, type PaidPlan, type StorePrice } from '@/lib/store';
import { cn } from '@/lib/utils';
import { storePlatform } from '@/lib/platform';
import { styleFor } from '@/components/ModalitySelector';
import { celebratePro } from '@/components/ProCelebrationHost';
import { trackEvent } from '@/lib/analytics';
import modalitiesData from '@/data/modalities.json';

// Value stack: what each part of Pro would be worth on its own
const VALUE_STACK: { icon: LucideIcon; gradient: GradientName; label: string; value: number }[] = [
  { icon: Layers, gradient: 'blue', label: '3,200+ Practice Questions', value: 199 },
  { icon: Timer, gradient: 'violet', label: '20 Full-Length Mock Exams', value: 149 },
  { icon: BookMarked, gradient: 'amber', label: 'Flashcards for All 9 Registries', value: 79 },
  { icon: Target, gradient: 'emerald', label: 'Study Mode by Category', value: 59 },
  { icon: Lightbulb, gradient: 'orange', label: 'Unlimited Hints & Explanations', value: 49 },
  { icon: CloudUpload, gradient: 'cyan', label: 'Progress Synced Everywhere', value: 29 },
];

// Every registry Pro unlocks (the big difference from prep that's sold one exam at a time)
const SHORT_LABEL: Record<string, string> = {
  vascular: 'Vascular', spi: 'SPI', abdomen: 'Abdomen', obgyn: 'OB/GYN', cardiac: 'Adult Echo',
  breast: 'Breast', pediatric: 'Pediatric', 'fetal-echo': 'Fetal Echo', msk: 'MSK',
};
type ModalityRow = { id: string; name: string; icon: string; enabled?: boolean };
const ALL_REGISTRIES = ((Array.isArray(modalitiesData) ? modalitiesData : (modalitiesData as { modalities: ModalityRow[] }).modalities) as ModalityRow[])
  .filter((m) => m.enabled !== false);

// Plans on the paywall, in display order. Yearly is preselected.
const PLAN_ORDER: PaidPlan[] = ['yearly', 'lifetime', 'monthly'];
const PLAN_TITLE: Record<PaidPlan, string> = { yearly: 'Yearly', lifetime: 'Lifetime', monthly: 'Monthly' };

// Website only: the store apps never show these, because a store's prices are in the buyer's own
// currency and the paywall must match the store's checkout (Google Play Subscriptions policy)
const fallback = (plan: PaidPlan): StorePrice => ({
  priceString: FALLBACK_PRICES[plan],
  price: parseFloat(FALLBACK_PRICES[plan].replace(/[^0-9.]/g, '')),
  currencySymbol: '$',
  currencyCode: 'USD',
  trialDays: null,
});

// Monthly equivalent of the yearly price, formatted in the store's currency the way the device
// formats money. Null when the store didn't give a number and a currency code.
function perMonth(p: StorePrice): string | null {
  if (p.price === null || !p.currencyCode) return null;
  try {
    const fmt = new Intl.NumberFormat(undefined, { style: 'currency', currency: p.currencyCode });
    const digits = fmt.resolvedOptions().maximumFractionDigits ?? 2;
    const f = 10 ** digits;
    return fmt.format(Math.floor((p.price / 12) * f) / f);
  } catch {
    return null;
  }
}

// Saving of a year on Yearly vs 12 months on Monthly, rounded down so it's never overstated
function yearlySaving(y: StorePrice, m: StorePrice): number | null {
  if (y.price === null || m.price === null || m.price <= 0) return null;
  const pct = Math.floor((1 - y.price / (m.price * 12)) * 100);
  return pct >= 10 ? pct : null;
}

// What students typically spend elsewhere (approximate, US dollars: shown only when the buyer's
// store currency is USD, so the paywall never mixes currencies)
const ALTERNATIVES = [
  { label: 'Registry review seminar', price: '$300+' },
  { label: 'Other question-bank apps', price: 'up to $399' },
  { label: 'Review book (one exam)', price: '$60–$100' },
];

export default function OfferPanel({
  onPurchased,
  onContinueFree,
  continueFreeLabel = 'Continue with free',
}: {
  onPurchased?: () => void;
  onContinueFree?: () => void;
  continueFreeLabel?: string;
}) {
  const { notify, refreshPro } = useAuth();
  const platform = storePlatform();
  const account = platform === 'ios' ? 'Apple ID' : platform === 'android' ? 'Google Play account' : 'Apple ID or Google Play account';
  const [selected, setSelected] = useState<PaidPlan>('yearly');
  // In the store apps prices stay empty until the store answers (no placeholder dollar amounts)
  const [prices, setPrices] = useState<Partial<Record<PaidPlan, StorePrice>>>({});
  const [pricesFailed, setPricesFailed] = useState(false);
  const pricesReady = PLAN_ORDER.every((p) => prices[p]);
  const shownPlans = PLAN_ORDER.filter((p) => prices[p]);
  // Store apps show only prices that come from the store, exactly as the store formats them.
  // Google Play rejected any other amount (US-dollar comparisons, a computed monthly figure) as
  // "currency differences with prominent display price", even for buyers billed in USD.
  const [inStore, setInStore] = useState(true);
  useEffect(() => setInStore(storeAvailable()), []);
  const showUsd = !inStore && pricesReady;
  // The value-stack reveal plays once, when the list scrolls into view; switching plans afterwards
  // just pops the new price
  const revealDone = useRef(false);
  const stackRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = stackRef.current;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!el || reduce || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      revealDone.current = true;
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!inView) return;
    const t = setTimeout(() => { revealDone.current = true; }, 2200);
    return () => clearTimeout(t);
  }, [inView]);
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);

  // Paywall funnel for the admin dashboard: seen → tapped unlock → bought, or left without buying
  const paywallFrom = useRef('');
  const purchased = useRef(false);
  useEffect(() => {
    const from = (window.location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/').replace(/^\//, '') || 'home';
    paywallFrom.current = from;
    trackEvent('paywall_view', from);
    return () => {
      if (!purchased.current) trackEvent('paywall_dismiss', from);
    };
  }, []);

  useEffect(() => {
    loadPrices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function loadPrices() {
    if (!storeAvailable()) {
      setPrices({ monthly: fallback('monthly'), yearly: fallback('yearly'), lifetime: fallback('lifetime') });
      return;
    }
    setPricesFailed(false);
    getStorePrices().then((p) => {
      setPrices(p);
      if (!Object.keys(p).length) setPricesFailed(true);
      else if (!p[selected]) setSelected((PLAN_ORDER.find((x) => p[x]) ?? 'yearly') as PaidPlan);
    });
  }
  const sel = prices[selected];

  const handleBuy = async () => {
    setBusy('buy');
    trackEvent('paywall_unlock', `${paywallFrom.current}:${selected}`);
    const result = await buy(selected);
    setBusy(null);
    if (result.ok) {
      await refreshPro();
      purchased.current = true;
      trackEvent('paywall_purchase', `${paywallFrom.current}:${selected}`);
      celebratePro(false, onPurchased);
    } else if (!result.cancelled) {
      notify(result.message);
    }
  };

  const handleRestore = async () => {
    if (!storeAvailable()) {
      notify('Purchases made in the SonoBuddy app are restored from the app on your phone.');
      return;
    }
    setBusy('restore');
    const plan = await restore();
    await refreshPro();
    setBusy(null);
    if (plan) {
      celebratePro(true, onPurchased);
    } else {
      notify('No previous purchases were found for this account.');
    }
  };

  return (
    <div>
      {/* All registries in one plan */}
      <div className="bg-white rounded-[24px] p-4 mb-4" style={{ boxShadow: '0 10px 30px -18px rgba(14,23,38,0.35)' }}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[17px] font-extrabold text-ink tracking-tight leading-tight">
            All {ALL_REGISTRIES.length} registries. One plan.
          </p>
          <span className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider text-ink" style={{ backgroundColor: '#4fd49a' }}>
            Included
          </span>
        </div>
        <p className="text-[13px] text-slate-500 mt-1 leading-snug">
          Most exam prep is sold one registry at a time. Pro unlocks every one, now and for your next credential.
        </p>
        <div className="grid grid-cols-3 gap-2 mt-3">
          {ALL_REGISTRIES.map((m) => {
            const st = styleFor(m);
            return (
              <div key={m.id} className="flex flex-col items-center gap-1.5 rounded-2xl bg-slate-50 px-1 py-2.5">
                <GradientIcon icon={st.icon} gradient={st.gradient} size={30} />
                <span className="text-[11.5px] font-bold text-ink text-center leading-tight">{SHORT_LABEL[m.id] ?? m.name}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Value stack */}
      <div ref={stackRef} className="bg-white rounded-[24px] divide-y divide-slate-100 overflow-hidden" style={{ boxShadow: '0 10px 30px -18px rgba(14,23,38,0.35)' }}>
        {VALUE_STACK.map((v, i) => (
          <div key={v.label} className={cn('flex items-center gap-3 px-4 py-3', inView ? 'anim-row-in' : 'opacity-0')} style={{ animationDelay: `${i * 110}ms` }}>
            <GradientIcon icon={v.icon} gradient={v.gradient} size={36} />
            <span className="flex-1 text-[14.5px] font-bold text-ink leading-tight">{v.label}</span>
            {showUsd ? (
              <span className={cn('text-[14px] font-semibold text-slate-400 strike-reveal', !inView && 'strike-wait')} style={{ animationDelay: `${300 + i * 140}ms` }}>${v.value}</span>
            ) : (
              <Check size={16} strokeWidth={3} className="text-[#2ea873] shrink-0" />
            )}
          </div>
        ))}
      </div>

      {/* What it costs elsewhere */}
      {showUsd && <div className="mt-4 rounded-[20px] border border-slate-200 bg-white/60 px-4 py-3">
        <p className="eyebrow mb-2">What students usually pay</p>
        {ALTERNATIVES.map((a) => (
          <div key={a.label} className="flex items-center justify-between py-1">
            <span className="text-[13.5px] text-slate-600">{a.label}</span>
            <span className="text-[13.5px] font-bold text-slate-500">{a.price}</span>
          </div>
        ))}
      </div>}

      {/* Plans */}
      {!pricesReady && shownPlans.length === 0 && (
        <div className="mt-4 rounded-[20px] bg-white px-4 py-5 text-center" style={{ boxShadow: '0 10px 30px -18px rgba(14,23,38,0.35)' }}>
          {pricesFailed ? (
            <>
              <p className="text-[14px] font-semibold text-slate-600">Couldn’t load prices from the {platform === 'ios' ? 'App Store' : 'Play Store'}. Check your connection.</p>
              <button onClick={loadPrices} className="mt-2 text-[14px] font-bold text-[#2ea873]">Try again</button>
            </>
          ) : (
            <p className="text-[14px] font-semibold text-slate-400">Loading prices…</p>
          )}
        </div>
      )}
      <div className="mt-4 flex flex-col gap-2.5" role="radiogroup" aria-label="Choose a plan">
        {shownPlans.map((plan) => {
          const p = prices[plan]!;
          const on = selected === plan;
          const saving = plan === 'yearly' && prices.yearly && prices.monthly && prices.yearly.currencyCode === prices.monthly.currencyCode ? yearlySaving(prices.yearly, prices.monthly) : null;
          const pm = plan === 'yearly' && !inStore ? perMonth(p) : null;
          return (
            <button
              key={plan}
              role="radio"
              aria-checked={on}
              onClick={() => setSelected(plan)}
              className={cn('relative rounded-[20px] p-4 flex items-center gap-3 text-left border-2 transition-colors', on ? 'border-[#2ea873] bg-[#EEF9F3]' : 'border-transparent bg-white')}
              style={on ? undefined : { boxShadow: '0 10px 30px -18px rgba(14,23,38,0.35)' }}
            >
              <span className={cn('w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0', on ? 'border-[#2ea873]' : 'border-slate-300')} style={on ? { backgroundColor: '#2ea873' } : undefined}>
                {on && <Check size={13} strokeWidth={3.5} className="text-white" />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="text-[16px] font-extrabold text-ink">{PLAN_TITLE[plan]}</span>
                  {plan === 'yearly' && (
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold uppercase tracking-wider text-white" style={{ backgroundColor: '#2ea873' }}>
                      Best value{saving ? ` · Save ${saving}%` : ''}
                    </span>
                  )}
                </span>
                <span className="block text-[12.5px] text-slate-500 font-medium mt-0.5">
                  {plan === 'yearly'
                    ? p.trialDays ? `${p.trialDays}-day free trial, then billed yearly` : pm ? `Just ${pm} a month, billed yearly` : 'Billed yearly'
                    : plan === 'lifetime' ? 'Pay once, Pro forever' : 'Billed monthly, cancel anytime'}
                </span>
              </span>
              <span className="text-right shrink-0">
                <span className="block text-[18px] font-extrabold text-ink leading-tight">{p.priceString}</span>
                <span className="block text-[11.5px] text-slate-400 font-semibold">{plan === 'yearly' ? 'per year' : plan === 'monthly' ? 'per month' : 'one-time'}</span>
              </span>
            </button>
          );
        })}
      </div>

      <button
        onClick={handleBuy}
        disabled={busy !== null || !sel}
        className="btn-primary w-full py-4 rounded-2xl text-[16px] font-bold mt-4 disabled:opacity-60 active:scale-[0.98] transition-transform"
      >
        {busy === 'buy'
          ? 'Opening…'
          : selected === 'lifetime'
            ? 'Unlock Lifetime Access'
            : sel?.trialDays ? `Start ${sel.trialDays}-day free trial` : `Start ${PLAN_TITLE[selected]}`}
      </button>

      {onContinueFree && (
        <button onClick={onContinueFree} className="block w-full text-center text-[14px] font-semibold text-slate-500 mt-3">
          {continueFreeLabel}
        </button>
      )}

      <p className="text-[11.5px] text-slate-400 text-center mt-4 leading-relaxed">
        {!sel
          ? `Subscriptions renew automatically unless you cancel at least 24 hours before the end of the current period. Manage or cancel anytime in your ${account} settings.`
          : isSubscription(selected)
          ? `${sel.trialDays ? `Free for ${sel.trialDays} days, then ` : ''}${sel.priceString} per ${selected === 'yearly' ? 'year' : 'month'}, charged to your ${account}. Renews automatically unless you cancel at least 24 hours before the end of the current period. Manage or cancel anytime in your ${account} settings.`
          : `Lifetime is a single ${sel.priceString} payment charged to your ${account}. No subscription, nothing renews.`}
      </p>
      <div className="flex items-center justify-center gap-4 mt-2 text-[12px] font-semibold text-slate-400">
        <button onClick={handleRestore} disabled={busy !== null}>{busy === 'restore' ? 'Restoring…' : 'Restore purchases'}</button>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
      </div>
    </div>
  );
}
