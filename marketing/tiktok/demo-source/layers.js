const { chromium } = require('playwright');
const D = process.argv[2];
const caps = [
  'Studying for your<br><b>registry exam?</b>',
  'Stuck? Tap a <b>hint</b>',
  'Every answer explains <b>why</b>',
  'Search any term,<br>get the <b>definition</b>',
  '…and every practice<br>question that <b>uses it</b>',
  'Mock exams timed<br>like the <b>real one</b>',
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  const shot = async (qs, name, transparent) => { await p.goto(`file://${D}/layer.html?${qs}`); await p.waitForTimeout(400); await p.screenshot({ path: `${D}/${name}.png`, omitBackground: !!transparent }); };
  await shot('k=bg', 'L_bg'); await shot('k=mask', 'L_mask'); await shot('k=top', 'L_top', true); await shot('k=end', 'L_end');
  for (let i = 0; i < caps.length; i++) await shot('k=cap&text=' + encodeURIComponent(caps[i]), `L_cap${i}`, true);
  await b.close();
})();
