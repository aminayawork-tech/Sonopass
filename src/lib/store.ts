// In-app purchases through Apple (StoreKit 2) and Google Play Billing, with no third-party service.
// Prices come from App Store Connect / Play Console, already localized for each user.
import { isNativeApp } from '@/lib/platform';
import { logPurchase } from '@/lib/analytics';

export type PaidPlan = 'monthly' | 'yearly' | 'lifetime';

// Must match the product IDs created in App Store Connect and Play Console (see MOBILE_BUILD.md)
// Monthly and Yearly are auto-renewable subscriptions in the same subscription group (Apple), so a
// subscriber can switch between them; Lifetime is a non-consumable one-time purchase.
export const PRODUCT_IDS: Record<PaidPlan, string> = {
  monthly: 'sonopass_pro_monthly',
  yearly: 'sonopass_pro_yearly',
  lifetime: 'sonopass_pro_lifetime',
};
// Google Play base plan of each subscription
const ANDROID_BASE_PLAN: Partial<Record<PaidPlan, string>> = { monthly: 'monthly', yearly: 'yearly' };
const SUBSCRIPTIONS: PaidPlan[] = ['monthly', 'yearly'];
export const isSubscription = (plan: PaidPlan) => SUBSCRIPTIONS.includes(plan);

// The $0.99 Hearts Refill (sonopass_hearts_refill) was retired when hearts became daily hints:
// Pro now includes unlimited hints. The product stays in the stores but the app no longer sells it.

// Shown on the web and until the store answers
export const FALLBACK_PRICES: Record<PaidPlan, string> = { monthly: '$12.99', yearly: '$39.99', lifetime: '$79.99' };

// A store price with its number (for per-month and savings maths) and any free trial
export interface StorePrice {
  priceString: string;
  price: number | null;
  currencySymbol: string | null;
  currencyCode: string | null; // ISO code from the store, e.g. 'USD', 'PHP'
  trialDays: number | null; // free trial length, when the store offers one to this account
}

const CACHE_KEY = 'sonopass_store_pro';

// Records a completed purchase (with its store price) for the admin dashboard. Never throws.
async function recordPurchase(productId: string, kind: 'subs' | 'inapp') {
  try {
    const { NativePurchases, PURCHASE_TYPE } = await plugin();
    const { products } = await NativePurchases.getProducts({
      productIdentifiers: [productId],
      productType: kind === 'subs' ? PURCHASE_TYPE.SUBS : PURCHASE_TYPE.INAPP,
    });
    const p = products.find((x) => x.identifier === productId) as { price?: number; currencyCode?: string } | undefined;
    await logPurchase(productId, typeof p?.price === 'number' ? p.price : null, p?.currencyCode ?? null);
  } catch {
    await logPurchase(productId, null, null);
  }
}

async function plugin() {
  const mod = await import('@capgo/native-purchases');
  return mod;
}

function isAndroid() {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
}

export function storeAvailable(): boolean {
  return isNativeApp();
}

export function cachedStorePro(): boolean {
  try {
    return localStorage.getItem(CACHE_KEY) === '1';
  } catch {
    return false;
  }
}

function cacheStorePro(pro: boolean) {
  try {
    if (pro) localStorage.setItem(CACHE_KEY, '1');
    else localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}

export async function getStorePrices(): Promise<Partial<Record<PaidPlan, StorePrice>>> {
  if (!storeAvailable()) return {};
  try {
    const { NativePurchases, PURCHASE_TYPE } = await plugin();
    const [subs, inapp] = await Promise.all([
      NativePurchases.getProducts({ productIdentifiers: [PRODUCT_IDS.monthly, PRODUCT_IDS.yearly], productType: PURCHASE_TYPE.SUBS }),
      NativePurchases.getProducts({ productIdentifiers: [PRODUCT_IDS.lifetime], productType: PURCHASE_TYPE.INAPP }),
    ]);
    const prices: Partial<Record<PaidPlan, StorePrice>> = {};
    for (const plan of ['monthly', 'yearly', 'lifetime'] as PaidPlan[]) {
      const list = plan === 'lifetime' ? inapp.products : subs.products;
      const p = list.find((x) => x.identifier === PRODUCT_IDS[plan]) as
        | { priceString: string; price?: number; currencySymbol?: string; currencyCode?: string; introductoryPrice?: { price: number; numberOfPeriods: number; subscriptionPeriod?: { numberOfUnits: number; unitString?: string } } | null }
        | undefined;
      if (!p) continue;
      const intro = p.introductoryPrice;
      const unitDays = { day: 1, week: 7, month: 30, year: 365 }[intro?.subscriptionPeriod?.unitString ?? ''] ?? 0;
      const trialDays = intro && intro.price === 0 && unitDays ? unitDays * (intro.subscriptionPeriod?.numberOfUnits ?? 1) * Math.max(1, intro.numberOfPeriods || 1) : null;
      prices[plan] = { priceString: p.priceString, price: typeof p.price === 'number' ? p.price : null, currencySymbol: p.currencySymbol ?? null, currencyCode: p.currencyCode || null, trialDays };
    }
    return prices;
  } catch {
    return {};
  }
}

// Which plan this Apple ID / Google account currently owns, if any
export async function getStorePlan(): Promise<PaidPlan | null> {
  if (!storeAvailable()) return null;
  try {
    const { NativePurchases } = await plugin();
    // Google Play: purchases made outside the app (promo codes redeemed in the Play Store) must be
    // acknowledged by the app within 3 days or Google refunds them. restorePurchases acknowledges any
    // that aren't yet; it shows nothing to the user on Android.
    if (isAndroid()) {
      try {
        await NativePurchases.restorePurchases();
      } catch {
        // checked again next time
      }
    }
    const { purchases } = await NativePurchases.getPurchases({ onlyCurrentEntitlements: true });
    const valid = purchases.filter((t) => !t.revocationDate && (!isAndroid() || t.purchaseState === '1'));
    const has = (id: string) => valid.some((t) => t.productIdentifier === id);
    const active = (id: string) => valid.some((t) => t.productIdentifier === id && (isAndroid() || t.isActive !== false));
    const plan: PaidPlan | null = has(PRODUCT_IDS.lifetime) ? 'lifetime' : active(PRODUCT_IDS.yearly) ? 'yearly' : active(PRODUCT_IDS.monthly) ? 'monthly' : null;
    cacheStorePro(plan !== null);
    return plan;
  } catch {
    // Offline or store unavailable: keep what we knew last time
    return cachedStorePro() ? 'lifetime' : null;
  }
}

export type BuyResult = { ok: true } | { ok: false; cancelled: boolean; message: string };

export async function buy(plan: PaidPlan): Promise<BuyResult> {
  if (!storeAvailable()) {
    return { ok: false, cancelled: false, message: 'Pro is available in the SonoBuddy app for iPhone and Android.' };
  }
  try {
    const { NativePurchases, PURCHASE_TYPE } = await plugin();
    await NativePurchases.purchaseProduct({
      productIdentifier: PRODUCT_IDS[plan],
      productType: isSubscription(plan) ? PURCHASE_TYPE.SUBS : PURCHASE_TYPE.INAPP,
      ...(isSubscription(plan) && isAndroid() ? { planIdentifier: ANDROID_BASE_PLAN[plan] } : {}),
      quantity: 1,
    });
    const owned = await getStorePlan();
    if (!owned) return { ok: false, cancelled: false, message: 'The purchase is pending. Pro unlocks as soon as it completes.' };
    void recordPurchase(PRODUCT_IDS[plan], isSubscription(plan) ? 'subs' : 'inapp');
    return { ok: true };
  } catch (err) {
    const message = (err as Error)?.message ?? 'Purchase failed';
    const cancelled = /cancel/i.test(message);
    return { ok: false, cancelled, message: cancelled ? 'Purchase cancelled.' : message };
  }
}

export async function restore(): Promise<PaidPlan | null> {
  if (!storeAvailable()) return null;
  try {
    const { NativePurchases } = await plugin();
    await NativePurchases.restorePurchases();
  } catch {
    // fall through to a fresh check
  }
  return getStorePlan();
}

export async function manageSubscriptions() {
  if (!storeAvailable()) return;
  const { NativePurchases } = await plugin();
  await NativePurchases.manageSubscriptions();
}
