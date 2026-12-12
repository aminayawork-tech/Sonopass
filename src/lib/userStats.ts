import { markLocalProgressChanged, PROGRESS_CHANGED_EVENT, PROGRESS_REPLACED_EVENT } from './progressSync';
import { isNativeApp } from './platform';
import { performMigrationIfNeeded, getDefaultStats as getDefaultStatsFromMigration, getDefaultModalityStats, type NewUserStats } from './migration';

const STORAGE_KEY = 'sonopass_stats';

// Export the new multi-modality stats type
export type UserStats = NewUserStats;

// Modality-specific stats structure
export interface ModalityStats {
  xp: number;
  level: number;
  totalAnswered: number;
  totalCorrect: number;
  correctStreak: number;
  categoryStats: Record<string, { answered: number; correct: number }>;
  examScores: { exam: string; score: number; total: number; date: string }[];
  lastStudyDate: string;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  scope: 'global' | 'modality'; // Global or modality-specific
  modality?: string; // If modality-specific, which modality
}

export const BADGES: Badge[] = [
  // Global badges (shared across all modalities)
  { id: 'first_answer', name: 'First Steps', description: 'Answer your first question', icon: '🎯', scope: 'global' },
  { id: 'streak_3', name: 'On a Roll', description: '3-day study streak', icon: '🔥', scope: 'global' },
  { id: 'streak_7', name: 'Week Warrior', description: '7-day study streak', icon: '⚡', scope: 'global' },

  // Vascular modality badges
  { id: 'vascular_perfect_10', name: 'Perfect 10', description: 'Score 100% on Quick 10', icon: '💎', scope: 'modality', modality: 'vascular' },
  { id: 'vascular_halfway', name: 'Halfway There', description: 'Answer 95 questions', icon: '🏔️', scope: 'modality', modality: 'vascular' },
  { id: 'vascular_centurion', name: 'Centurion', description: 'Answer 100 questions', icon: '💯', scope: 'modality', modality: 'vascular' },
  { id: 'vascular_cerebrovascular_master', name: 'Brain Specialist', description: '80%+ in Cerebrovascular (10+ Qs)', icon: '🧠', scope: 'modality', modality: 'vascular' },
  { id: 'vascular_physics_master', name: 'Physics Pro', description: '80%+ in Physics & Instrumentation (10+ Qs)', icon: '📡', scope: 'modality', modality: 'vascular' },
  { id: 'vascular_exam1_complete', name: 'Exam 1 Done', description: 'Complete Mock Exam 1', icon: '📋', scope: 'modality', modality: 'vascular' },
  { id: 'vascular_exam2_complete', name: 'Exam 2 Done', description: 'Complete Mock Exam 2', icon: '📝', scope: 'modality', modality: 'vascular' },
  { id: 'vascular_level_5', name: 'Rising Star', description: 'Reach Level 5', icon: '⭐', scope: 'modality', modality: 'vascular' },
  { id: 'vascular_level_10', name: 'Expert', description: 'Reach Level 10', icon: '🏆', scope: 'modality', modality: 'vascular' },
];

export function getStats(): UserStats {
  if (typeof window === 'undefined') return getDefaultStatsFromMigration();

  // Perform migration if needed (converts old format to new)
  const migrated = performMigrationIfNeeded();
  if (migrated) {
    return migrated;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultStatsFromMigration();
    const stats = JSON.parse(raw) as UserStats;

    // Ensure modalities object exists
    if (!stats.modalities) {
      stats.modalities = { vascular: getDefaultModalityStats() };
    }

    // Hearts refill on the clock, not only when the next question is answered
    if (refreshHearts(stats)) saveStats(stats);

    return stats;
  } catch {
    return getDefaultStatsFromMigration();
  }
}

/**
 * Get stats for the current modality
 */
// Weighted: 70% accuracy, 20% coverage of 500 questions, +5 for a 7+ day streak
export function getRegistryReadiness(stats: UserStats): number {
  const modalityStats = getCurrentModalityStats(stats);
  if (modalityStats.totalAnswered === 0) return 0;
  const accuracy = (modalityStats.totalCorrect / modalityStats.totalAnswered) * 100;
  const coverage = (modalityStats.totalAnswered / 500) * 100;
  const consistencyBonus = stats.streak > 7 ? 5 : 0;
  return Math.min(100, Math.round(accuracy * 0.7 + coverage * 0.2 + consistencyBonus));
}

// The registry picked in the app (ModalityContext stores it here); stats are kept per registry
function selectedModalityId(stats: UserStats): string {
  try {
    const id = typeof window !== 'undefined' ? localStorage.getItem('sonopass_selected_modality') : null;
    if (id) return id;
  } catch {
    // storage unavailable
  }
  return stats.currentModality || 'vascular';
}

export function getCurrentModalityStats(stats: UserStats, modalityId?: string): ModalityStats {
  const id = modalityId || selectedModalityId(stats);
  // A registry you haven't studied yet starts empty (not saved until you answer something)
  return stats.modalities[id] ?? (stats.modalities[id] = getDefaultModalityStats());
}

export function saveStats(stats: UserStats): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  markLocalProgressChanged();
}

function getToday(): string {
  return new Date().toISOString().split('T')[0];
}

function getYesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().split('T')[0];
}

function updateStreak(stats: UserStats): void {
  const today = getToday();
  const modalityStats = getCurrentModalityStats(stats);

  // Update global streak
  if (stats.lastStudyDate !== today) {
    if (stats.lastStudyDate === getYesterday()) {
      stats.streak += 1;
    } else {
      stats.streak = 1;
    }
    stats.lastStudyDate = today;
  }

  // Update modality-specific last study date
  modalityStats.lastStudyDate = today;
}

export const MAX_HEARTS = 5;
export const HEART_REFILL_MS = 6 * 60 * 60 * 1000;
export const STREAK_HEART_EVERY = 5;
export const SHARE_HEART_REWARD = 2;

// Returns true when the hearts were refilled
function refreshHearts(stats: UserStats): boolean {
  if (typeof stats.hearts !== 'number' || Number.isNaN(stats.hearts)) stats.hearts = MAX_HEARTS;
  if (stats.hearts >= MAX_HEARTS) return false;
  const lastRefill = new Date(stats.lastHeartRefill).getTime();
  // A missing or unreadable timestamp would otherwise block refills forever
  if (!Number.isFinite(lastRefill) || Date.now() - lastRefill >= HEART_REFILL_MS) {
    stats.hearts = MAX_HEARTS;
    stats.lastHeartRefill = new Date().toISOString();
    return true;
  }
  return false;
}

// The refill clock starts when you first drop below full, not at the last refill.
function loseHeart(stats: UserStats): void {
  if (stats.hearts <= 0) return;
  if (stats.hearts >= MAX_HEARTS) stats.lastHeartRefill = new Date().toISOString();
  stats.hearts -= 1;
}

function gainHearts(stats: UserStats, amount: number): number {
  const before = stats.hearts;
  stats.hearts = Math.min(MAX_HEARTS, stats.hearts + amount);
  return stats.hearts - before;
}

export function getHeartRefillAt(stats: UserStats): number | null {
  if (stats.hearts >= MAX_HEARTS) return null;
  const last = new Date(stats.lastHeartRefill).getTime();
  return Number.isFinite(last) ? last + HEART_REFILL_MS : Date.now();
}

export function spendHintHeart(): UserStats | null {
  const stats = getStats();
  refreshHearts(stats);
  if (stats.hearts <= 0) {
    saveStats(stats);
    return null;
  }
  loseHeart(stats);
  saveStats(stats);
  return stats;
}

// In-app purchase: fill hearts back up to MAX_HEARTS
export function refillHeartsFromPurchase(): UserStats {
  const stats = getStats();
  refreshHearts(stats);
  stats.hearts = MAX_HEARTS;
  stats.lastHeartRefill = new Date().toISOString();
  saveStats(stats);
  return stats;
}

export function canClaimShareReward(stats: UserStats): boolean {
  return stats.hearts < MAX_HEARTS && stats.lastShareReward !== getToday();
}

export function claimShareReward(): { stats: UserStats; gained: number } {
  const stats = getStats();
  refreshHearts(stats);
  if (!canClaimShareReward(stats)) return { stats, gained: 0 };
  const gained = gainHearts(stats, SHARE_HEART_REWARD);
  stats.lastShareReward = getToday();
  saveStats(stats);
  return { stats, gained };
}

export function addXP(amount: number, modality?: string): { stats: UserStats; leveledUp: boolean } {
  const stats = getStats();
  const modalityId = modality || stats.currentModality || 'vascular';
  const modalityStats = getCurrentModalityStats(stats);

  const oldLevel = modalityStats.level;
  modalityStats.xp += amount;
  modalityStats.level = Math.floor(modalityStats.xp / 500) + 1;

  saveStats(stats);
  return { stats, leveledUp: modalityStats.level > oldLevel };
}

export function recordAnswer(
  correct: boolean,
  category: string,
  modality?: string,
  options: { hearts?: boolean } = {}
): { stats: UserStats; xpGained: number; newBadges: string[]; heartEarned: boolean } {
  const useHearts = options.hearts !== false;
  const stats = getStats();
  const modalityId = modality || stats.currentModality || 'vascular';

  // Ensure modality stats exist
  if (!stats.modalities[modalityId]) {
    stats.modalities[modalityId] = getDefaultModalityStats();
  }

  const modalityStats = stats.modalities[modalityId];

  refreshHearts(stats);
  updateStreak(stats);

  // Update modality-specific stats
  modalityStats.totalAnswered += 1;

  // Category tracking (modality-specific)
  if (!modalityStats.categoryStats[category]) {
    modalityStats.categoryStats[category] = { answered: 0, correct: 0 };
  }
  modalityStats.categoryStats[category].answered += 1;

  let xpGained = 0;
  let heartEarned = false;

  if (correct) {
    modalityStats.totalCorrect += 1;
    modalityStats.categoryStats[category].correct += 1;
    modalityStats.correctStreak += 1;
    // XP: base 10 + streak bonus
    xpGained = modalityStats.correctStreak >= 3 ? 15 : 10;
    modalityStats.xp += xpGained;
    modalityStats.level = Math.floor(modalityStats.xp / 500) + 1;
    if (useHearts && modalityStats.correctStreak % STREAK_HEART_EVERY === 0) {
      heartEarned = gainHearts(stats, 1) > 0;
    }
  } else {
    // Wrong answers never cost a heart; hearts are only spent on hints
    modalityStats.correctStreak = 0;
  }

  const newBadges = checkBadges(stats, modalityId);
  saveStats(stats);
  return { stats, xpGained, newBadges, heartEarned };
}

export function recordExamComplete(
  exam: string,
  score: number,
  total: number,
  modality?: string
): { stats: UserStats; xpGained: number; newBadges: string[] } {
  const stats = getStats();
  const modalityId = modality || stats.currentModality || 'vascular';

  // Ensure modality stats exist
  if (!stats.modalities[modalityId]) {
    stats.modalities[modalityId] = getDefaultModalityStats();
  }

  const modalityStats = stats.modalities[modalityId];

  modalityStats.examScores.push({
    exam,
    score,
    total,
    date: new Date().toISOString(),
  });
  // Completion bonus only for a passing score (70%+), so finishing with wrong answers earns nothing extra
  const xpGained = total > 0 && score / total >= 0.7 ? 50 : 0;
  modalityStats.xp += xpGained;
  modalityStats.level = Math.floor(modalityStats.xp / 500) + 1;

  const newBadges = checkBadges(stats, modalityId);
  saveStats(stats);
  return { stats, xpGained, newBadges };
}

function checkBadges(stats: UserStats, modalityId: string): string[] {
  const newBadges: string[] = [];
  const earned = new Set(stats.badges);
  const modalityStats = stats.modalities[modalityId];

  function award(id: string) {
    if (!earned.has(id)) {
      stats.badges.push(id);
      newBadges.push(id);
    }
  }

  // Global badges (check across all modalities)
  if (modalityStats.totalAnswered >= 1) award('first_answer');
  if (stats.streak >= 3) award('streak_3');
  if (stats.streak >= 7) award('streak_7');

  // Modality-specific badges
  const prefix = `${modalityId}_`;

  if (modalityStats.totalAnswered >= 95) award(`${prefix}halfway`);
  if (modalityStats.totalAnswered >= 100) award(`${prefix}centurion`);
  if (modalityStats.level >= 5) award(`${prefix}level_5`);
  if (modalityStats.level >= 10) award(`${prefix}level_10`);

  // Category mastery (modality-specific)
  if (modalityId === 'vascular') {
    const cerebro = modalityStats.categoryStats['Cerebrovascular'];
    if (cerebro && cerebro.answered >= 10 && cerebro.correct / cerebro.answered >= 0.8) {
      award(`${prefix}cerebrovascular_master`);
    }
    const physics = modalityStats.categoryStats['Physics & Instrumentation'];
    if (physics && physics.answered >= 10 && physics.correct / physics.answered >= 0.8) {
      award(`${prefix}physics_master`);
    }
  }

  // Exam completion badges (modality-specific)
  for (const es of modalityStats.examScores) {
    if (es.exam === 'mock-1') award(`${prefix}exam1_complete`);
    if (es.exam === 'mock-2') award(`${prefix}exam2_complete`);
    if (es.exam === 'quick-10' && es.total > 0 && es.score === es.total) award(`${prefix}perfect_10`);
  }

  return newBadges;
}

export function getBadgeInfo(id: string): Badge | undefined {
  return BADGES.find((b) => b.id === id);
}

// Keeps a screen's copy of the stats (hearts, XP, streak) current. Calls `onChange` whenever stats
// may have changed: saved on another screen, synced from another device, the app coming back to the
// foreground (phones resume the same screen, they don't reload it), and when the next heart refill is
// due while the screen stays open. Returns a function that stops listening.
export function subscribeStats(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let refillTimer: number | undefined;
  const scheduleRefill = () => {
    window.clearTimeout(refillTimer);
    const at = getHeartRefillAt(getStats());
    if (at === null) return;
    // Fire a moment after the refill time (capped so long waits still re-check now and then)
    const wait = Math.min(Math.max(at - Date.now() + 500, 500), 60 * 60 * 1000);
    refillTimer = window.setTimeout(() => {
      onChange();
      scheduleRefill();
    }, wait);
  };
  const refresh = () => {
    onChange();
    scheduleRefill();
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') refresh();
  };
  window.addEventListener(PROGRESS_CHANGED_EVENT, refresh);
  window.addEventListener(PROGRESS_REPLACED_EVENT, refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', onVisible);
  // Store app: coming back from the background
  let appListener: { remove: () => Promise<void> } | null = null;
  let disposed = false;
  if (isNativeApp()) {
    import('@capacitor/app')
      .then(async ({ App }) => {
        const h = await App.addListener('appStateChange', ({ isActive }) => { if (isActive) refresh(); });
        if (disposed) void h.remove();
        else appListener = h;
      })
      .catch(() => {});
  }
  scheduleRefill();
  return () => {
    disposed = true;
    window.clearTimeout(refillTimer);
    window.removeEventListener(PROGRESS_CHANGED_EVENT, refresh);
    window.removeEventListener(PROGRESS_REPLACED_EVENT, refresh);
    window.removeEventListener('focus', refresh);
    window.removeEventListener('pageshow', refresh);
    document.removeEventListener('visibilitychange', onVisible);
    void appListener?.remove();
  };
}
