// Asks for an App Store / Google Play rating with the stores' own pop-up, only at happy moments.
// Apple shows its pop-up at most 3 times a year per person and Google applies its own quota, and either
// may decide not to show it, so these rules decide when it is *worth asking*, not when it appears.
import { isNativeApp } from '@/lib/platform';
import { trackEvent } from '@/lib/analytics';

export type RatingMoment = 'great-score' | 'deck-complete' | 'pro-unlocked' | 'streak';

const KEY = 'sonopass_rating';
const MIN_DAYS_SINCE_INSTALL = 3;   // let people get to know the app first
const MIN_SESSIONS_DONE = 3;        // and finish a few study sessions
const DAYS_BETWEEN_ASKS = 120;      // then ask again no more than about 3 times a year
const MAX_ASKS = 3;

type State = { firstSeen: number; sessionsDone: number; lastAsked: number; asks: number };

function load(): State {
  const fresh: State = { firstSeen: Date.now(), sessionsDone: 0, lastAsked: 0, asks: 0 };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as State | null;
    if (s && typeof s.firstSeen === 'number') return { ...fresh, ...s };
  } catch {
    // ignore
  }
  save(fresh);
  return fresh;
}

function save(s: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

const DAY = 24 * 60 * 60 * 1000;

// Call when a study session finishes (Quick 10, Study Mode, a mock exam or a flashcard deck)
export function noteSessionDone(what?: string) {
  if (typeof window === 'undefined') return;
  trackEvent('session_done', what);
  const s = load();
  s.sessionsDone += 1;
  save(s);
}

function eligible(s: State, moment: RatingMoment): boolean {
  const now = Date.now();
  if (s.asks >= MAX_ASKS) return false;
  if (s.lastAsked && now - s.lastAsked < DAYS_BETWEEN_ASKS * DAY) return false;
  // Unlocking Pro is a strong signal on its own; other moments need some history first
  if (moment === 'pro-unlocked') return true;
  return now - s.firstSeen >= MIN_DAYS_SINCE_INSTALL * DAY && s.sessionsDone >= MIN_SESSIONS_DONE;
}

// Ask for a rating if this is a good moment. Waits a beat so the happy screen is seen first.
export function maybeAskForRating(moment: RatingMoment, delayMs = 1800) {
  if (typeof window === 'undefined' || !isNativeApp()) return;
  const s = load();
  if (!eligible(s, moment)) return;
  s.lastAsked = Date.now();
  s.asks += 1;
  save(s);
  window.setTimeout(async () => {
    try {
      const { InAppReview } = await import('@capacitor-community/in-app-review');
      await InAppReview.requestReview();
    } catch {
      // The store decides whether to show it; never let it get in the way of studying
    }
  }, delayMs);
}

// Record that the app has been opened, so the "days since install" clock starts on first use
export function initRating() {
  if (typeof window === 'undefined') return;
  load();
}
