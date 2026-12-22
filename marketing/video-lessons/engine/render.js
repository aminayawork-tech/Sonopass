// Renders a video lesson's frames: node render.js <spec.json> <framesDir> [segDursJSON] [--keys t1,t2,...]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const FPS = 24;
(async () => {
  const [specPath, outDir, dursArg, keysFlag, keysArg] = process.argv.slice(2);
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const durs = dursArg && dursArg !== '-' ? JSON.parse(dursArg) : null;
  if (outDir !== '-') fs.mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', (e) => console.error('page error:', e.message));
  await p.addInitScript(([s, d]) => { window.SPEC = s; if (d) window.SEG_DURS = d; }, [spec, durs]);
  await p.goto('file://' + path.join(__dirname, 'lesson.html'));
  await p.waitForTimeout(800);
  const total = await p.evaluate(() => window.TOTAL);
  // Refuse to render if any on-screen text still shows raw markup (e.g. a literal <br> or **)
  const leaks = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('.scene').forEach((sc, i) => {
      sc.style.opacity = 1;
      const t = sc.innerText;
      const m = t.match(/<\/?[a-z][^>]*>|\*\*|&[a-z]+;/i);
      if (m) out.push(`segment ${i + 1}: "${m[0]}"`);
      sc.style.opacity = 0;
    });
    return out;
  });
  if (leaks.length) {
    console.error('Raw markup on screen: ' + leaks.join(', '));
    process.exit(2);
  }
  if (keysFlag === '--keys') {
    const ts = keysArg.split(',').map(Number);
    for (const t of ts) {
      await p.evaluate((t) => window.setT(t), t);
      await p.screenshot({ path: path.join(outDir, `key-${t}.jpg`), type: 'jpeg', quality: 80 });
    }
  } else if (outDir === '-') {
    // Stream JPEG frames to stdout (piped into ffmpeg), so nothing is written to disk
    const n = Math.ceil(total * FPS);
    for (let i = 0; i < n; i++) {
      await p.evaluate((t) => window.setT(t), i / FPS);
      const buf = await p.screenshot({ type: 'jpeg', quality: 88 });
      if (!process.stdout.write(buf)) await new Promise((r) => process.stdout.once('drain', r));
    }
  } else {
    const n = Math.ceil(total * FPS);
    for (let i = 0; i < n; i++) {
      await p.evaluate((t) => window.setT(t), i / FPS);
      await p.screenshot({ path: path.join(outDir, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 88 });
    }
  }
  if (outDir !== '-') console.log(JSON.stringify({ total }));
  await b.close();
})();
