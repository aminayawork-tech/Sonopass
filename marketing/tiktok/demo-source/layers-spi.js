const { chromium } = require('playwright');
const D = process.argv[2];
const caps = [
  'Studying for the<br><b>SPI exam?</b>',
  'Stuck? Tap a <b>hint</b>',
  'Every answer explains <b>why</b>',
  'Search any physics term,<br>get the <b>definition</b>',
  '…and every practice<br>question that <b>uses it</b>',
  'SPI mock exams:<br><b>110 questions, 2 hours</b>',
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  const shot = async (qs, name, transparent) => { await p.goto(`file://${D}/layer.html?${qs}`); await p.waitForTimeout(400); await p.screenshot({ path: `${D}/${name}.png`, omitBackground: !!transparent }); };
  
  for (let i = 0; i < caps.length; i++) await shot('k=cap&text=' + encodeURIComponent(caps[i]), `LS_cap${i}`, true);
  await b.close();
})();
