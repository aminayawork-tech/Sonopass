const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2];
const bank = JSON.parse(fs.readFileSync('/home/user/Sonopass/src/data/vascular/questions.json', 'utf8'));
const all = Object.values(bank).flat();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  for (let i = 0; i < 90; i++) { try { const r = await fetch('http://localhost:3458/terms'); if (r.ok) break; } catch {} await sleep(1000); }
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1170, height: 2532 }, deviceScaleFactor: 1, recordVideo: { dir: OUT, size: { width: 1170, height: 2532 } } });
  await ctx.route('https://example.supabase.co/**', (r) => r.fulfill({ status: 200, body: '[]' }));
  await ctx.addInitScript(() => {
    const d = new Date(); const day = d.toISOString().slice(0, 10);
    localStorage.setItem('sonopass_migration_v1', 'true');
    localStorage.setItem('sonopass_selected_modality', 'vascular');
    localStorage.setItem('sonopass_onboarding', JSON.stringify({ examFocus: 'vascular', examDate: null, completedAt: d.toISOString() }));
    localStorage.setItem('sonopass_stats', JSON.stringify({ currentModality: 'vascular', streak: 12, lastStudyDate: day, hearts: 5, lastHeartRefill: d.toISOString(), badges: ['first_answer','streak_3','streak_7','vascular_halfway','vascular_centurion','vascular_level_5'], modalities: { vascular: { xp: 2600, level: 6, totalAnswered: 248, totalCorrect: 184, correctStreak: 0, categoryStats: {}, examScores: [], lastStudyDate: day } } }));
    localStorage.setItem('sonopass_hide_sonobuddy', '1');
    localStorage.setItem('sonopass_rating', JSON.stringify({ asks: 99, lastAsk: Date.now() }));
  });
  const p = await ctx.newPage();
  const t0 = Date.now(); const marks = [];
  const mark = (name) => { marks.push({ name, t: (Date.now() - t0) / 1000 }); console.log(name, marks[marks.length - 1].t); };
  await p.goto('http://localhost:3458/terms');
  await p.evaluate(() => { document.body.innerHTML = ''; document.body.style.margin = '0'; document.body.style.background = '#F4F5F7'; });
  let f;
  const scene = async (url, wait = 2500) => {
    await p.evaluate((u) => { document.body.innerHTML = `<iframe id="f" src="${u}" style="position:fixed;left:0;top:0;width:390px;height:844px;border:0;background:#F4F5F7;transform:scale(3);transform-origin:0 0"></iframe>`; }, url);
    await sleep(wait);
    f = p.frames().find((x) => x.url().includes('heatmap=1'));
    await f.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = '.tapdot{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(14,23,38,.22);border:2px solid rgba(14,23,38,.35);pointer-events:none;z-index:99999;animation:tapdot .55s ease-out forwards}@keyframes tapdot{0%{transform:scale(.5);opacity:1}100%{transform:scale(1.25);opacity:0}}';
      document.head.appendChild(st);
      document.addEventListener('pointerdown', (e) => { const d = document.createElement('div'); d.className = 'tapdot'; d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 600); }, true);
    });
  };
  const tap = async (loc) => {
    const el = typeof loc === 'string' ? f.locator(loc).first() : loc;
    await el.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await sleep(250);
    await el.evaluate((e) => {
      const r = e.getBoundingClientRect();
      const d = document.createElement('div'); d.className = 'tapdot';
      d.style.left = (r.left + r.width / 2) + 'px'; d.style.top = (r.top + r.height / 2) + 'px';
      document.body.appendChild(d); setTimeout(() => d.remove(), 600);
      if (e.tagName === 'INPUT') e.focus(); else e.click();
    });
  };
  const scroll = async (dy, steps = 20) => { for (let i = 0; i < steps; i++) { await f.evaluate((d) => { const m = document.querySelector('main'); const el = m && m.scrollHeight > m.clientHeight + 1 ? m : (document.getElementById('app-scroll')?.scrollHeight > innerHeight ? document.getElementById('app-scroll') : document.scrollingElement); el.scrollBy(0, d); }, dy / steps); await sleep(25); } };

  // 1. Home
  await scene('/dashboard?heatmap=1&as=pro', 3000);
  await f.evaluate(() => { const h = document.querySelector('h1'); if (h) h.textContent = 'Good morning'; const btn = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Sign in'); const menu = document.querySelector('button[aria-label="Open menu"]'); if (btn && menu) { btn.className = menu.className; btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0E1726" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>'; } });
  mark('home'); await sleep(2200);
  await tap(f.getByText('Quick 10', { exact: true }));
  await sleep(500); mark('home_done');

  // 2. Quick 10: hint, then the right answer and the explanation
  await scene('/exam/quick-10?heatmap=1&as=pro', 3200);
  mark('quiz'); await sleep(1600);
  const qText = (await f.locator('h2, p').filter({ hasText: '?' }).first().innerText()).trim();
  const optTexts = await f.evaluate(() => [...document.querySelectorAll('button span.text-\\[15px\\]')].map((e) => e.textContent.trim()));
  const q = all.find((x) => x.question.trim() === qText) || all.find((x) => qText.startsWith(x.question.slice(0, 40)));
  const rightText = q ? q.options.find((o) => o.letter === q.correctAnswer).text.trim() : null;
  console.log('question found:', !!q, 'answer text:', rightText && rightText.slice(0, 40), '| on screen:', optTexts.includes(rightText));
  const hint = f.getByText('Use hint').first();
  if (await hint.count()) { await tap(hint); await sleep(2200); }
  const opt = rightText ? f.locator('button', { has: f.locator('span', { hasText: rightText }) }).first() : f.locator('button', { has: f.locator('span', { hasText: /^A$/ }) }).first();
  await tap(opt); mark('answered'); await sleep(1500);
  await scroll(420, 30); await sleep(2600); mark('quiz_done');

  // 3. Study Guide search
  await scene('/study-guide?heatmap=1&as=pro', 3200);
  mark('guide'); await sleep(800);
  const input = f.locator('input[placeholder^="Search"]');
  await tap(input);
  for (const ch of 'syncope') { await input.press(ch); await sleep(110); }
  mark('syncope'); await sleep(2300);
  await input.fill(''); await sleep(300);
  for (const ch of 'claudication') { await input.press(ch); await sleep(90); }
  mark('claudication'); await sleep(1800);
  await scroll(900, 45); await sleep(800);
  const qb = f.locator('button:has(svg.lucide-list-checks)').first();
  if (await qb.count()) { await tap(qb); await sleep(600); await scroll(260, 20); }
  await sleep(2200); mark('guide_done');

  // 4. Timed mock exam
  await scene('/exam/mock-1?heatmap=1&as=pro', 3200);
  mark('mock'); await sleep(1200);
  const start = f.getByText(/Start timed exam/i).first();
  if (await start.count()) { await tap(start); await sleep(1800); }
  mark('mockrun');
  const optB = f.locator('button', { has: f.locator('span', { hasText: /^B$/ }) }).first();
  if (await optB.count()) { await tap(optB); await sleep(900); }
  const flag = f.getByText('Flag', { exact: true }).first();
  if (await flag.count()) { await tap(flag); await sleep(900); }
  const grid = f.locator('button[aria-label="Question grid"]').first();
  if (await grid.count()) { await tap(grid); await sleep(2600); }
  mark('end');
  fs.writeFileSync(OUT + '/marks.json', JSON.stringify(marks));
  await ctx.close(); await b.close();
})();
