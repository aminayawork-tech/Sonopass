const { chromium } = require('playwright');
const FPS = 24;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const durs = process.env.SEG_DURS ? JSON.parse(process.env.SEG_DURS) : null;
  if (durs) await p.addInitScript((d) => { window.SEG_DURS = d; }, durs);
  await p.goto('file:///home/user/Sonopass/marketing/video-lessons/carotid-anatomy/video.html'); await p.waitForTimeout(800);
  const total = await p.evaluate(() => window.TOTAL);
  const n = Math.ceil(total * FPS);
  for (let i = 0; i < n; i++) {
    await p.evaluate((t) => window.setT(t), i / FPS);
    await p.screenshot({ path: `${process.env.FRAMES_DIR || __dirname + '/frames'}/f${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 88 });
  }
  console.log('frames', n, 'seconds', total.toFixed(1));
  await b.close();
})();
