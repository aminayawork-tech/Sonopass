#!/usr/bin/env node
// Sends a personal feedback email to each SonoPass member, one at a time, through Resend.
// Members who used the app in the last 14 days get the "still using it" email; everyone else gets the
// "did we miss the mark?" email. Replies go to your inbox (REPLY_TO), so people can just hit reply.
//
// Runs on your computer only. Keys come from environment variables and are never saved in the repo.
//
//   SUPABASE_URL               https://zpbsfeozmsnqkqonfhcx.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY  Supabase → Project Settings → API keys → service_role (secret)
//   RESEND_API_KEY             Resend → API Keys
//   FROM                       e.g. "Your Name from SonoPass <support@sonopass.com>" (a verified Resend domain)
//   REPLY_TO                   the inbox you read, e.g. support@sonopass.com
//   SIGN_AS                    the name you sign with, e.g. "Your Name"
//
// Usage (nothing is sent without --send):
//   node scripts/feedback-emails.js                         preview: who gets which email, and one sample of each
//   node scripts/feedback-emails.js --test you@example.com  send both versions to yourself only
//   node scripts/feedback-emails.js --send                  send to everyone not emailed before
// Options:
//   --only active | --only inactive   just one group
//   --limit 5                         at most this many emails this run (good for a first small batch)
//   --skip-hidden                     skip Apple "Hide My Email" addresses (see the note below)
//
// Apple "Hide My Email" addresses (…@privaterelay.appleid.com) only accept mail from domains registered
// in Apple Developer → Certificates, IDs & Profiles → Services → Sign in with Apple for Email Communication.
// Add sonopass.com and your FROM address there first, or use --skip-hidden.
//
// Everyone emailed is remembered in scripts/.feedback-sent.json (not committed), so running --send
// again never emails the same person twice. Admin accounts are always skipped.

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { createClient } = require('@supabase/supabase-js');

const ACTIVE_DAYS = 14;
const SENT_FILE = path.join(__dirname, '.feedback-sent.json');
const REGISTRY_NAMES = {
  spi: 'SPI', vascular: 'RVT', abdomen: 'Abdomen', obgyn: 'OB/GYN', cardiac: 'Adult Echo',
  breast: 'Breast', pediatric: 'Pediatric', 'fetal-echo': 'Fetal Echo', msk: 'MSK',
};

// ---------- options ----------
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const SEND = flag('--send');
const TEST_TO = value('--test');
const ONLY = value('--only');
const LIMIT = value('--limit') ? Number(value('--limit')) : Infinity;
const SKIP_HIDDEN = flag('--skip-hidden');

const env = (k) => (process.env[k] || '').trim();
const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SIGN_AS'].filter((k) => !env(k));
if (SEND || TEST_TO) missing.push(...['RESEND_API_KEY', 'FROM', 'REPLY_TO'].filter((k) => !env(k)));
if (missing.length) {
  console.error(`Missing: ${missing.join(', ')}. See the top of scripts/feedback-emails.js.`);
  process.exit(1);
}
if (ONLY && !['active', 'inactive'].includes(ONLY)) {
  console.error('--only must be "active" or "inactive"');
  process.exit(1);
}

// ---------- the two emails (plain text on purpose: it reads like a personal note) ----------
function activeEmail({ first, exam, pro }) {
  const examLine = exam
    ? `1. You're studying for ${exam}. When is your exam?`
    : '1. Which exam are you studying for, and when is it?';
  return {
    subject: 'Quick question from the SonoPass founder',
    text: `Hi ${first},

I'm ${env('SIGN_AS')}, the founder of SonoPass. I read every reply myself, and what members tell me decides what I build next.

Could you give me 2 minutes of honest feedback? Just hit reply. Short answers are perfect:

${examLine}
2. What's the most useful part of SonoPass for you so far?
3. What's missing or frustrating? What made you think "I wish it did X"?
4. What else have you used or paid for to prep (Pegasus, ESP, URR, a textbook, YouTube...)? What did it cost, and was it worth it?

${pro
    ? "Thank you for being a Pro member. It genuinely keeps SonoPass going."
    : "As a thank-you, I'll send you a free month of SonoPass Pro."}

Good luck with your studying,
${env('SIGN_AS')}
Founder, SonoPass

P.S. If you'd rather not get emails like this, just reply "no thanks" and I won't write again.`,
  };
}

function inactiveEmail({ first }) {
  return {
    subject: 'Did SonoPass miss the mark?',
    text: `Hi ${first},

I'm ${env('SIGN_AS')}, the founder of SonoPass. I noticed you created an account but haven't been back. No hard feelings, I'd just really like to know why.

Was it something missing, something confusing, the price, or did you just get busy? One line is plenty, just hit reply.

It'll directly shape what I build next. Thank you!

${env('SIGN_AS')}
Founder, SonoPass

P.S. If you'd rather not get emails like this, just reply "no thanks" and I won't write again.`,
  };
}

// ---------- helpers ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isHidden = (email) => /@privaterelay\.appleid\.com$/i.test(email);

function firstName(user, profile) {
  const meta = user.user_metadata || {};
  const raw = (profile && profile.display_name) || meta.full_name || meta.name || meta.given_name || '';
  const first = String(raw).trim().split(/\s+/)[0];
  // Ignore usernames and emails used as names
  if (!first || first.length > 20 || /[@\d_]/.test(first)) return 'there';
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function loadSent() {
  try {
    return JSON.parse(fs.readFileSync(SENT_FILE, 'utf8'));
  } catch {
    return {};
  }
}

async function sendEmail(to, { subject, text }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('FROM'), to: [to], reply_to: env('REPLY_TO'), subject, text }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (a) => { rl.close(); resolve(a.trim()); }));
}

async function allUsers(supabase) {
  const users = [];
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return users;
}

async function table(supabase, name, columns) {
  const { data, error } = await supabase.from(name).select(columns);
  if (error) {
    console.warn(`(Couldn't read ${name}: ${error.message}. Continuing without it.)`);
    return [];
  }
  return data || [];
}

// ---------- main ----------
(async () => {
  const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

  const [users, admins, profiles, progress, devices, entitlements] = await Promise.all([
    allUsers(supabase),
    table(supabase, 'admins', 'user_id'),
    table(supabase, 'profiles', 'id, display_name, exam_focus'),
    table(supabase, 'user_progress', 'user_id, updated_at'),
    table(supabase, 'devices', 'user_id, last_seen_at'),
    table(supabase, 'entitlements', 'user_id, plan, status'),
  ]);

  const adminIds = new Set(admins.map((a) => a.user_id));
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const lastActive = new Map();
  const touch = (id, at) => {
    if (!at) return;
    const t = Date.parse(at);
    if (!lastActive.has(id) || t > lastActive.get(id)) lastActive.set(id, t);
  };
  for (const u of users) touch(u.id, u.last_sign_in_at || u.created_at);
  for (const p of progress) touch(p.user_id, p.updated_at);
  for (const d of devices) touch(d.user_id, d.last_seen_at);
  const proIds = new Set(entitlements.filter((e) => e.plan !== 'free' && e.status === 'active').map((e) => e.user_id));

  const cutoff = Date.now() - ACTIVE_DAYS * 86400000;
  const sent = loadSent();
  const skipped = { admin: 0, noEmail: 0, alreadySent: 0, hidden: 0 };
  const list = [];
  for (const u of users) {
    if (adminIds.has(u.id)) { skipped.admin++; continue; }
    if (!u.email) { skipped.noEmail++; continue; }
    if (sent[u.email.toLowerCase()]) { skipped.alreadySent++; continue; }
    if (SKIP_HIDDEN && isHidden(u.email)) { skipped.hidden++; continue; }
    const profile = profileById.get(u.id);
    const group = (lastActive.get(u.id) || 0) >= cutoff ? 'active' : 'inactive';
    if (ONLY && ONLY !== group) continue;
    const exam = profile && profile.exam_focus ? REGISTRY_NAMES[profile.exam_focus] || null : null;
    list.push({ email: u.email, group, first: firstName(u, profile), exam, pro: proIds.has(u.id), last: lastActive.get(u.id) });
  }
  list.sort((a, b) => (b.last || 0) - (a.last || 0));
  const batch = list.slice(0, LIMIT);

  // Preview
  const active = batch.filter((m) => m.group === 'active');
  const inactive = batch.filter((m) => m.group === 'inactive');
  console.log(`\nMembers: ${users.length}. Skipped: ${skipped.admin} admin, ${skipped.alreadySent} already emailed, ${skipped.noEmail} no email${SKIP_HIDDEN ? `, ${skipped.hidden} Hide My Email` : ''}.`);
  console.log(`This run: ${active.length} "still using it" + ${inactive.length} "did we miss the mark?" = ${batch.length} emails.\n`);
  for (const m of batch) {
    const day = m.last ? new Date(m.last).toISOString().slice(0, 10) : '—';
    console.log(`  ${m.group === 'active' ? 'ACTIVE  ' : 'INACTIVE'}  last seen ${day}  ${m.pro ? 'PRO ' : '    '} ${m.first.padEnd(12)} ${m.email}${isHidden(m.email) ? '  (Hide My Email)' : ''}`);
  }
  const sample = (m, make) => {
    const e = make(m);
    console.log(`\n----- Sample: ${e.subject} (to ${m.email}) -----\n${e.text}\n`);
  };
  if (active[0]) sample(active[0], activeEmail);
  if (inactive[0]) sample(inactive[0], inactiveEmail);

  // Test: both versions to yourself
  if (TEST_TO) {
    await sendEmail(TEST_TO, activeEmail({ first: 'there', exam: 'SPI', pro: false }));
    await sleep(600);
    await sendEmail(TEST_TO, inactiveEmail({ first: 'there' }));
    console.log(`Sent both test emails to ${TEST_TO}. Nobody else was emailed.`);
    return;
  }
  if (!SEND) {
    console.log('Preview only. Nothing was sent. Add --send to send these emails.');
    return;
  }
  if (batch.length === 0) {
    console.log('Nobody to email.');
    return;
  }

  const answer = await ask(`Send ${batch.length} emails now? Type "send" to continue: `);
  if (answer.toLowerCase() !== 'send') {
    console.log('Cancelled. Nothing was sent.');
    return;
  }

  let ok = 0;
  for (const m of batch) {
    try {
      await sendEmail(m.email, m.group === 'active' ? activeEmail(m) : inactiveEmail(m));
      sent[m.email.toLowerCase()] = { at: new Date().toISOString(), group: m.group };
      fs.writeFileSync(SENT_FILE, JSON.stringify(sent, null, 2));
      ok++;
      console.log(`  sent  ${m.email}`);
    } catch (err) {
      console.log(`  FAILED ${m.email}: ${err.message}`);
    }
    await sleep(600); // stays under Resend's default limit of 2 emails per second
  }
  console.log(`\nDone: ${ok} of ${batch.length} sent. Replies will arrive at ${env('REPLY_TO')}.`);
})().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
