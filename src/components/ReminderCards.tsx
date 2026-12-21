'use client';

import { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import GradientIcon from '@/components/GradientIcon';
import { formatTime, getReminderSettings, markRemindersAsked, remindersSupported, setReminders, type ReminderSettings } from '@/lib/reminders';
import { trackEvent } from '@/lib/analytics';
import type { UserStats } from '@/lib/userStats';

const TIMES: [number, number][] = [[8, 0], [12, 0], [19, 0], [21, 0]];

function finishedAQuickTen(stats: UserStats | null): boolean {
  return Object.values(stats?.modalities ?? {}).some((m) => (m.examScores ?? []).some((e) => e.exam === 'quick-10'));
}

// Offered once, on the dashboard, after the student finishes their first Quick 10
export function ReminderPrompt({ stats }: { stats: UserStats | null }) {
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [time, setTime] = useState<[number, number]>([19, 0]);
  const [busy, setBusy] = useState(false);
  useEffect(() => setSettings(getReminderSettings()), []);

  if (!settings || settings.asked || !remindersSupported() || !finishedAQuickTen(stats)) return null;

  const dismiss = () => {
    markRemindersAsked();
    trackEvent('reminder_permission', 'not-now');
    setSettings({ ...settings, asked: true });
  };
  const accept = async () => {
    setBusy(true);
    const next = await setReminders(true, time[0], time[1]);
    trackEvent('reminder_permission', next.enabled ? 'granted' : 'declined');
    setSettings(next);
    setBusy(false);
  };

  return (
    <div className="surface rounded-[22px] p-5 relative">
      <button onClick={dismiss} aria-label="Not now" className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center rounded-full text-slate-400 active:bg-slate-100">
        <X size={16} />
      </button>
      <div className="flex gap-3 pr-6">
        <GradientIcon icon={Bell} gradient="amber" size={40} />
        <div>
          <p className="text-[15.5px] font-extrabold text-ink leading-tight">Want a reminder for tomorrow’s set?</p>
          <p className="text-[13px] text-slate-500 mt-1 leading-snug">One a day at most, and none if you’ve already studied. Change or turn it off any time in Account.</p>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2 mt-4">
        {TIMES.map(([h, m]) => {
          const on = time[0] === h && time[1] === m;
          return (
            <button
              key={h}
              onClick={() => setTime([h, m])}
              className={`h-9 rounded-xl text-[12.5px] font-bold transition-colors ${on ? 'text-white' : 'bg-slate-100 text-slate-600'}`}
              style={on ? { backgroundColor: '#2ea873' } : undefined}
            >
              {formatTime(h, m)}
            </button>
          );
        })}
      </div>
      <div className="flex gap-3 mt-4">
        <button onClick={dismiss} className="btn-secondary flex-1 h-11 rounded-2xl text-[14px] font-bold">Not now</button>
        <button onClick={accept} disabled={busy} className="btn-primary flex-1 h-11 rounded-2xl text-[14px] font-bold disabled:opacity-60">
          {busy ? 'One moment…' : 'Remind me'}
        </button>
      </div>
    </div>
  );
}

// Settings on the Account screen
export function ReminderSettingsCard() {
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => setSettings(getReminderSettings()), []);
  if (!settings || !remindersSupported()) return null;

  const update = async (enabled: boolean, hour = settings.hour, minute = settings.minute) => {
    setBusy(true);
    const next = await setReminders(enabled, hour, minute);
    setBlocked(enabled && !next.enabled);
    setSettings(next);
    setBusy(false);
  };

  const value = `${String(settings.hour).padStart(2, '0')}:${String(settings.minute).padStart(2, '0')}`;

  return (
    <div className="surface rounded-[22px] p-5 mt-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <GradientIcon icon={Bell} gradient="amber" size={36} />
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-ink">Daily study reminder</p>
            <p className="text-[12.5px] text-slate-500">{settings.enabled ? `On · ${formatTime(settings.hour, settings.minute)}` : 'Off'}</p>
          </div>
        </div>
        <button
          role="switch"
          aria-checked={settings.enabled}
          aria-label="Daily study reminder"
          disabled={busy}
          onClick={() => update(!settings.enabled)}
          className="relative w-[50px] h-[30px] rounded-full transition-colors shrink-0 disabled:opacity-60"
          style={{ backgroundColor: settings.enabled ? '#2ea873' : '#cbd5e1' }}
        >
          <span className="absolute top-[3px] w-6 h-6 rounded-full bg-white shadow transition-all" style={{ left: settings.enabled ? 23 : 3 }} />
        </button>
      </div>
      {settings.enabled && (
        <label className="flex items-center justify-between mt-4 pt-4 border-t border-slate-100">
          <span className="text-[14px] font-semibold text-ink">Time</span>
          <input
            type="time"
            value={value}
            onChange={(e) => {
              const [h, m] = e.target.value.split(':').map(Number);
              if (!Number.isNaN(h) && !Number.isNaN(m)) void update(true, h, m);
            }}
            className="text-[14px] font-bold text-ink bg-slate-100 rounded-xl px-3 h-9"
          />
        </label>
      )}
      {blocked && (
        <p className="text-[12.5px] text-amber-700 bg-amber-50 rounded-xl p-3 mt-3">
          Notifications are turned off for SonoBuddy Prep. Turn them on in your phone’s Settings, then try again.
        </p>
      )}
      <p className="text-[12px] text-slate-400 mt-3 leading-snug">At most one a day, skipped on days you’ve studied. If you take a break, they slow down and then stop.</p>
    </div>
  );
}
