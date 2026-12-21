# SonoBuddy Prep: Retention Plan

Adapted from *SonoBuddy Registry Prep: User Retention Strategy*. This version is
based on what the app already has today, what's missing, and the smallest set of
changes that gives students a reason to come back every day.

---

## 1. Where we are today

### Already built (reuse it, don't rebuild it)

| Feature | Where it lives | Gap |
|---|---|---|
| Quick 10: free, one per day, same 10 questions all day | `freeQuota.ts`, `/exam/quick-10` | The questions are random. They don't use what the student got wrong. |
| Day streak, XP, levels | `userStats.ts`, dashboard | Nothing warns the student before a streak breaks, so it ends without them noticing. |
| Badges | `BADGES` in `userStats.ts` | Most badges are **RVT-only**. SPI, Abdomen, OB/GYN and the other registries have only 3 global badges. |
| Exam date (asked in onboarding) | `onboarding.ts`, dashboard countdown | Only shown as a countdown. No plan is built from it. |
| Accuracy by category and weakest topic | `/progress` | Hidden one screen deep. Not used to choose questions. |
| Registry readiness % | `getRegistryReadiness()` | 70% accuracy + 20% coverage. **Three correct answers already show 70%.** Needs a minimum number of questions and a clear explanation. |
| Daily hints (3 per day) | `HintsSheet` | Good daily refill. Not mentioned anywhere as a reason to return. |
| Analytics (sessions, taps, free vs Pro) | `analytics.ts`, heatmap | Doesn't measure return rates (D1, D7, D30). |

### Why there are zero triggers right now

1. **Nothing reaches the student outside the app.** There are no notifications of any kind.
2. **The app doesn't remember mistakes.** A wrong answer adds to the category totals and is then forgotten. There is no "questions due" queue to come back to.
3. **No clear "do this today" action.** The dashboard shows several equal tiles, so the student has to decide what to do.
4. **The exam date isn't used.** It's the student's strongest motivation and the app only shows it as a number.

---

## 2. Internal vs external triggers

The goal is for students to open the app **because of how they already feel**, not
because we pinged them. Notifications are training wheels until that habit forms.

| What the student feels (internal trigger) | What the app should offer within one tap |
|---|---|
| "My exam is coming and I'm not ready." | **Today's plan**: a ~10-minute session built for their exam date. |
| "I keep getting hemodynamics wrong." | **Fix my weak spot**: 5 questions from their weakest topic. |
| "I have 5 minutes in line or on break." | **Quick 10** or **Review due**: finishable in 3–5 minutes. |
| "Did I actually learn what I missed?" | **Review queue**: missed questions come back on a schedule. |
| "Am I making progress?" | **Weekly recap**: this week vs last week, per topic. |

Every notification should point at one of these, so the student learns the app
is the answer to that feeling.

---

## 3. Release 1: "Today" (P0) — built in version 3.0 (44)

These pieces work as one system. All of it runs **on the device**: no new server
and no push service.

### 3.1 Missed-question memory and review queue

- Save each question the student gets wrong, or answers using a hint: question ID, registry, when it's due, and its step.
- Review steps: **1 day → 3 days → 7 days → 21 days → done**.
  - Correct moves it to the next step.
  - Wrong sends it back to step 1.
- Store it with the existing stats, so it syncs across devices through `progressSync`.
- Dashboard shows: **"8 questions due for review."**

### 3.2 Smart Quick 10 (the daily challenge)

Keep the name and the free daily limit. Change how the 10 questions are chosen:

| Slot | Source |
|---|---|
| Up to 4 | Questions due for review |
| 3 | Weakest category (once there are at least 5 answers in it) |
| The rest | Questions the student hasn't seen yet |

Free users get this every day. **The daily habit stays free**, and Pro removes the limit.

### 3.3 One "Today" card on the dashboard

A single big card at the top with one button. It shows what's best right now, in this order:

1. Questions due for review.
2. Today's Quick 10, if not done yet.
3. "5 questions on {weakest topic}."
4. "Done for today ✓. Come back tomorrow for a new set."

The other tiles stay below it.

### 3.4 Reminders (on-device notifications)

Use `@capacitor/local-notifications`. Reminders are scheduled on the phone, so no server is needed.

- **When to ask:** after the student finishes their first Quick 10 ("Want a reminder for tomorrow's set?"). Never ask on first launch.
- **Control:** the student picks the time (default 7 pm), and can turn reminders off in Account.
- **Frequency:** at most **one per day**, and no reminder if they've already studied today.
- **Back-off:** if they ignore 3 in a row, drop to one every 3 days. After 2 more ignored, stop until they open the app.

Each time the app closes, replace tomorrow's reminder with one built from the student's own data, using the first one that applies:

| Condition | Message |
|---|---|
| Review due ≥ 5 | "8 questions are ready for review. About 4 minutes." |
| Exam within 14 days | "Your RVT exam is 12 days away. Today's set is ready." |
| Streak ≥ 3 | "Day 6 of your streak. Today's 10 questions are ready." |
| Otherwise | "Today's 10 questions are ready." |

No guilt and no false urgency. For example, never "You're going to lose everything!"

### 3.5 Streak that forgives

- One automatic **streak freeze per week**. Missing a single day doesn't reset the streak.
- Losing a long streak is the main reason students quit a habit app, so this softens that drop-off.

---

## 4. Release 2: exam plan and visible progress (P1)

- **Exam countdown plan**, using the exam date already collected:
  - 60+ days out: new questions across all topics.
  - 30 days out: weighted toward weak topics.
  - 14 days out: one mock exam per week, plus review.
  - 7 days out: final mock exam and review-only sessions.
  - The student can edit or remove the date.
- **Weekly recap card** (every Monday): questions answered, accuracy change by topic, and a "Focus this week" suggestion.
- **Fix the readiness score:**
  - Count a topic only after 10 or more answers.
  - Weight recent answers more.
  - Show "How this is calculated".
  - Label it **"Study progress estimate. Not a prediction of your exam result."**
- **Badges for every registry**, not just RVT. Examples: first mock exam, 80% in a topic, 100 questions, 10 questions cleared from review.

---

## 5. Release 3: variety (P2)

- **Question of the Day:** one hard question with its explanation. Can be shared as an image card, which also works as free marketing.
- **Home-screen widget** (iOS and Android) showing streak and review-due count. It's a passive trigger that's always visible.
- **Server push for students who've been away 3+ days.** This needs push infrastructure (APNs and FCM), so do it only after Release 1 shows reminders help.
- **Study groups and leaderboards:** later, and opt-in only.

---

## 6. Measuring it

Add these to the existing analytics:

| Event | When it fires |
|---|---|
| `today_card_tap` | Student taps the Today card. Records which action it showed. |
| `review_start` / `review_complete` | A review session starts or finishes. Records how many questions were cleared. |
| `quick10_complete` | Records how many answers came from the review queue vs new questions. |
| `reminder_permission` | Allowed or declined. |
| `reminder_open` | App opened from a reminder. |
| `streak_freeze_used` | A freeze kept the streak alive. |

Report:
- **D1, D7 and D30 return rates**, split by reminders on vs off.
- **Days studied per week.**
- **Free → Pro purchase**, split by days studied before purchase.

(Pro is a one-time Lifetime purchase, so "subscription cancellation" from the original plan doesn't apply.)

**Main success measure:** the share of students who study on 3 or more days in their first week.

---

## 7. Rules we keep

- Learning first. Streaks and badges reward studying, not app time.
- Every session can be finished in 5–10 minutes.
- Readiness is a study-progress estimate, never a pass prediction.
- Reminders need permission, are at most one per day, and use no guilt or fake urgency.
- The daily free habit stays free. Pro removes limits; it doesn't lock the habit.
- Only collect data the study features need. Review data stays with the student's existing progress.
