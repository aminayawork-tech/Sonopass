// Daily study reminders, scheduled on the phone (no server). Each time the app opens or goes to the
// background, the upcoming reminders are replaced with fresh ones built from the student's own data.
//
// Back-off without tracking anything extra: we schedule daily reminders for the next few days, then
// two more 3 days apart, then nothing (at most 5). Opening the app reschedules from scratch, so an active student always gets
// a daily reminder, and someone who stopped gets at most 5 over about 9 days, then silence.
import { isNativeApp } from './platform';
import { getStats, liveStreak, studiedToday, type UserStats } from './userStats';
import { dueIds, localDay } from './review';
import { getOnboarding, daysUntil } from './onboarding';
import modalitiesData from '@/data/modalities.json';

const KEY = 'sonobuddy_reminders';
const IDS = [7101, 7102, 7103, 7104, 7105];
const OFFSETS_DAYS = [0, 1, 2, 3, 6, 9]; // day 0 only if today's time hasn't passed and they haven't studied

export interface ReminderSettings {
  enabled: boolean;
  hour: number;
  minute: number;
  asked: boolean; // we've offered reminders once (yes or no)
}

const DEFAULTS: ReminderSettings = { enabled: false, hour: 19, minute: 0, asked: false };

export function getReminderSettings(): ReminderSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return { ...DEFAULTS };
}

function saveReminderSettings(s: ReminderSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

export function remindersSupported(): boolean {
  return isNativeApp();
}

export function formatTime(hour: number, minute: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

// The plugin is wrapped in an object on purpose: a Capacitor plugin answers to any property,
// including `then`, so returning it bare from an async function makes the promise wait forever.
async function plugin() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  return { LN: LocalNotifications };
}

// Never let a stuck native call hold up the app
function within<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

// Turns reminders on (asking the OS for permission) or off. Returns the saved settings;
// `enabled` is false if the student declined the system prompt.
export async function setReminders(enabled: boolean, hour?: number, minute?: number): Promise<ReminderSettings> {
  const prev = getReminderSettings();
  const next: ReminderSettings = { ...prev, asked: true, hour: hour ?? prev.hour, minute: minute ?? prev.minute, enabled };
  if (enabled && remindersSupported()) {
    try {
      const { LN } = await plugin();
      let perm = await LN.checkPermissions();
      // The system prompt waits for the student; give up after 2 minutes so the app never stalls
      if (perm.display !== 'granted') perm = await within(LN.requestPermissions(), 120_000, { display: 'denied' } as typeof perm);
      next.enabled = perm.display === 'granted';
    } catch {
      next.enabled = false;
    }
  }
  saveReminderSettings(next);
  await within(rescheduleReminders(), 5000, undefined);
  return next;
}

export function markRemindersAsked() {
  saveReminderSettings({ ...getReminderSettings(), asked: true });
}

function shortNameOf(id: string): string {
  const list = (modalitiesData as { modalities: { id: string; shortName: string }[] }).modalities;
  return list.find((m) => m.id === id)?.shortName ?? '';
}

function currentModalityId(stats: UserStats): string {
  try {
    return localStorage.getItem('sonopass_selected_modality') || stats.currentModality || 'vascular';
  } catch {
    return stats.currentModality || 'vascular';
  }
}

// The message for a reminder on a given day, from the first rule that applies
export function reminderText(stats: UserStats, modality: string, when: Date, first: boolean): { title: string; body: string } {
  const due = dueIds(stats, modality, localDay(when)).length;
  const examDays = daysUntil(getOnboarding().examDate);
  const daysAhead = Math.round((new Date(localDay(when)).getTime() - new Date(localDay()).getTime()) / 86400000);
  const examIn = examDays === null ? null : examDays - daysAhead;
  const name = shortNameOf(modality);
  const streak = liveStreak(stats);

  if (due >= 5) {
    const mins = Math.max(2, Math.round(due * 0.5));
    return { title: `${due} questions ready for review`, body: `Lock in what you missed. About ${mins} minutes.` };
  }
  if (examIn !== null && examIn > 0 && examIn <= 14) {
    return {
      title: `Your ${name ? `${name} ` : ''}exam is ${examIn} ${examIn === 1 ? 'day' : 'days'} away`,
      body: 'Today’s 10 questions are ready.',
    };
  }
  if (first && streak >= 3) {
    return { title: `Day ${streak + 1} of your streak`, body: 'Today’s 10 questions are ready.' };
  }
  return { title: 'Today’s 10 questions are ready', body: 'A few minutes now adds up by exam day.' };
}

let pending: Promise<void> | null = null;

// Replaces every scheduled reminder with fresh ones. Safe to call often.
export function rescheduleReminders(): Promise<void> {
  if (!remindersSupported()) return Promise.resolve();
  const run = async () => {
    try {
      const { LN } = await plugin();
      await LN.cancel({ notifications: IDS.map((id) => ({ id })) });
      const settings = getReminderSettings();
      if (!settings.enabled) return;
      const perm = await LN.checkPermissions();
      if (perm.display !== 'granted') return;

      const stats = getStats();
      const modality = currentModalityId(stats);
      const now = new Date();
      const doneToday = studiedToday(stats);
      const notifications = [];
      for (const offset of OFFSETS_DAYS) {
        if (notifications.length >= IDS.length) break;
        const at = new Date(now);
        at.setDate(at.getDate() + offset);
        at.setHours(settings.hour, settings.minute, 0, 0);
        if (offset === 0 && (doneToday || at.getTime() <= now.getTime() + 60_000)) continue;
        const text = reminderText(stats, modality, at, notifications.length === 0);
        notifications.push({
          id: IDS[notifications.length],
          title: text.title,
          body: text.body,
          schedule: { at, allowWhileIdle: true },
          extra: { route: '/dashboard' },
        });
      }
      if (notifications.length) await LN.schedule({ notifications });
    } catch {
      // Notifications unavailable; studying still works
    }
  };
  const guarded = () => within(run(), 10_000, undefined);
  pending = (pending ?? Promise.resolve()).then(guarded, guarded);
  return pending;
}
