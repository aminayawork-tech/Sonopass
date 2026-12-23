// Abdomen (AB) teaching diagrams for lesson.html. Same conventions as DIAGRAMS there: SVG,
// elements with class "fx" fade in at data-at (fraction of the segment), "draw" paths draw in.
// Transverse views: anterior at the top, patient's right on the screen's left.
(function () {
  const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size ?? 22}" font-weight="${o.w ?? 800}" fill="${o.fill ?? '#0E1726'}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.cls ? ` class="${o.cls}" data-at="${o.at}"` : ''}>${s}</text>`;
  const foot = (s, y = 668) => `<text x="450" y="${y}" text-anchor="middle" font-size="18" fill="#94a3b8">${s}</text>`;
  const usBox = (x, y, w, h, fill, inner = '') => `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="${fill}"/>${inner}</g>`;
  const arrowDefs = (id, color) => `<defs><marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${color}"/></marker></defs>`;

  window.ABD_DIAGRAMS = {
    // Couinaud segments, frontal view. Hepatic veins (blue) run between segments; the portal plane
    // (dashed) splits upper from lower tiers.
    couinaud: () => `<svg viewBox="0 0 900 680" width="100%" height="100%">
      <path d="M 50 230 C 40 110, 260 60, 450 70 C 640 80, 840 110, 870 180 C 870 280, 760 360, 640 420 C 520 480, 420 570, 280 595 C 150 615, 60 500, 50 230 Z" fill="#fde7dc" stroke="#b45309" stroke-width="5"/>
      <rect x="420" y="20" width="56" height="110" rx="20" fill="#93c5fd" stroke="#2563eb" stroke-width="4"/>
      ${T(448, 16, 'IVC', { size: 20, anchor: 'middle', fill: '#1d4ed8' })}
      <g class="fx" data-at=".05"><ellipse cx="448" cy="170" rx="40" ry="28" fill="#fef3c7" stroke="#d97706" stroke-width="4"/>${T(448, 180, '1', { size: 28, anchor: 'middle', fill: '#b45309' })}
        ${T(40, 40, '1 = caudate: drains straight into the IVC', { size: 19, fill: '#b45309' })}</g>
      <g stroke="#2563eb" stroke-width="9" stroke-linecap="round" fill="none">
        <path class="draw" data-at=".12" data-len-t=".12" d="M 430 110 L 150 520"/>
        <path class="draw" data-at=".16" data-len-t=".12" d="M 452 125 L 470 565"/>
        <path class="draw" data-at=".2" data-len-t=".12" d="M 466 110 L 760 420"/>
      </g>
      <g class="fx" data-at=".14" font-size="19" font-weight="800" fill="#1d4ed8"><text x="200" y="350">RHV</text><text x="480" y="540">MHV</text><text x="560" y="170">LHV</text></g>
      <path class="fx" data-at=".3" d="M 55 300 L 655 300 M 655 300 L 870 200" stroke="#0E1726" stroke-width="4" stroke-dasharray="14 10" fill="none"/>
      ${T(62, 290, 'Portal plane', { size: 18, w: 700, fill: '#475569', cls: 'fx', at: '.3' })}
      <g font-size="40" font-weight="800" fill="#0E1726">
        <text class="fx" data-at=".42" x="120" y="240">7</text><text class="fx" data-at=".42" x="95" y="420">6</text>
        <text class="fx" data-at=".5" x="375" y="255">8</text><text class="fx" data-at=".5" x="300" y="455">5</text>
        <text class="fx" data-at=".58" x="495" y="255">4a</text><text class="fx" data-at=".58" x="510" y="420">4b</text>
        <text class="fx" data-at=".66" x="720" y="205">2</text><text class="fx" data-at=".66" x="765" y="322">3</text>
      </g>
      ${foot("Teaching diagram · frontal view, patient's right on the left · not to scale")}</svg>`,

    // Diffuse liver disease: three sonographic looks side by side
    liverdx: () => {
      const dots = (x0, y0, ring) => Array.from({ length: 14 }, (_, i) => {
        const x = x0 + 30 + ((i * 67) % 200), y = y0 + 40 + ((i * 43) % 260);
        return ring ? `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="#f8fafc" stroke-width="4"/>` : `<circle cx="${x}" cy="${y}" r="7" fill="#1f2937" opacity=".5"/>`;
      }).join('');
      const coarse = Array.from({ length: 70 }, (_, i) => `<circle cx="${640 + ((i * 37) % 230)}" cy="${120 + ((i * 53) % 300)}" r="${5 + (i % 4) * 3}" fill="${i % 3 ? '#9aa3b2' : '#4b5563'}"/>`).join('');
      return `<svg viewBox="0 85 900 580" width="100%" height="100%">
        <defs><linearGradient id="fatg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e5e7eb"/><stop offset=".55" stop-color="#9ca3af"/><stop offset="1" stop-color="#1f2937"/></linearGradient></defs>
        <g class="fx" data-at=".05">${usBox(20, 100, 260, 340, 'url(#fatg)', dots(20, 100, false))}${T(150, 490, 'Fatty', { anchor: 'middle', size: 28 })}${T(150, 524, 'Bright · deep liver fades', { anchor: 'middle', size: 19, w: 600, fill: '#475569' })}${T(150, 550, 'Portal walls hidden', { anchor: 'middle', size: 19, w: 600, fill: '#475569' })}</g>
        <g class="fx" data-at=".35">${usBox(320, 100, 260, 340, '#374151', dots(320, 100, true))}${T(450, 490, 'Acute hepatitis', { anchor: 'middle', size: 28 })}${T(450, 524, 'Dark parenchyma', { anchor: 'middle', size: 19, w: 600, fill: '#475569' })}${T(450, 550, 'Bright portal walls: starry sky', { anchor: 'middle', size: 19, w: 600, fill: '#475569' })}</g>
        <g class="fx" data-at=".62"><path d="M 620 120 q 20 -26 40 0 q 20 -26 40 0 q 20 -26 40 0 q 20 -26 40 0 q 20 -26 40 0 q 20 -26 40 0 L 880 440 L 620 440 Z" fill="#6b7280"/>${coarse}${T(750, 490, 'Cirrhosis', { anchor: 'middle', size: 28 })}${T(750, 524, 'Nodular surface, coarse', { anchor: 'middle', size: 19, w: 600, fill: '#475569' })}${T(750, 550, 'Big caudate, small right lobe', { anchor: 'middle', size: 19, w: 600, fill: '#475569' })}</g>
        ${foot('Teaching diagram · not real images', 600)}</svg>`;
    },

    // TIPS: stent from right portal vein to right hepatic vein; branch flow reverses toward the shunt
    tips: () => `<svg viewBox="0 0 900 680" width="100%" height="100%">${arrowDefs('tp', '#2563eb')}${arrowDefs('tr', '#e11d48')}
      <path d="M 60 220 C 60 100, 300 70, 470 80 C 640 90, 820 120, 850 190 C 830 260, 700 330, 560 410 C 450 480, 350 560, 220 570 C 110 580, 60 460, 60 220 Z" fill="#fde7dc" stroke="#b45309" stroke-width="5"/>
      <rect x="440" y="20" width="60" height="100" rx="20" fill="#93c5fd" stroke="#2563eb" stroke-width="4"/>${T(470, 16, 'IVC', { size: 20, anchor: 'middle', fill: '#1d4ed8' })}
      <path d="M 450 100 L 230 260" stroke="#60a5fa" stroke-width="16" stroke-linecap="round"/>${T(330, 150, 'Right hepatic vein', { size: 19, fill: '#1d4ed8', anchor: 'end' })}
      <path d="M 470 660 L 470 450 M 470 450 L 300 380 M 470 450 L 640 340" stroke="#7c3aed" stroke-width="22" stroke-linecap="round" fill="none"/>
      ${T(450, 640, 'Main portal vein', { size: 20, fill: '#6d28d9', anchor: 'end' })}${T(170, 420, 'Right PV', { size: 19, fill: '#6d28d9' })}${T(660, 330, 'Left PV', { size: 19, fill: '#6d28d9' })}
      <path class="fx" data-at=".1" d="M 300 380 C 270 340, 250 300, 240 270" stroke="#2ea873" stroke-width="30" stroke-linecap="round" fill="none" opacity=".9"/>
      ${T(300, 330, 'TIPS stent', { size: 22, fill: '#17885a', cls: 'fx', at: '.1' })}
      <path class="draw" data-at=".3" data-len-t=".15" d="M 500 640 L 500 480" stroke="#e11d48" stroke-width="7" marker-end="url(#tr)"/>
      ${T(520, 560, 'Velocity rises', { size: 20, fill: '#be123c', cls: 'fx', at: '.3' })}
      <path class="draw" data-at=".5" data-len-t=".15" d="M 600 345 L 500 400" stroke="#2563eb" stroke-width="7" marker-end="url(#tp)"/>
      ${T(600, 470, 'Branch flow reverses', { size: 20, fill: '#1d4ed8', cls: 'fx', at: '.5' })}${T(600, 494, 'toward the shunt (expected)', { size: 18, w: 600, fill: '#475569', cls: 'fx', at: '.5' })}
      ${T(880, 668, 'Teaching diagram · not to scale', { size: 18, w: 400, fill: '#94a3b8', anchor: 'end' })}</svg>`,

    // Biliary tree: intrahepatic ducts → hepatic ducts → CHD; cystic duct joins to form the CBD
    biliary: () => `<svg viewBox="0 0 900 680" width="100%" height="100%">
      <g stroke="#16a34a" stroke-linecap="round" fill="none">
        <path class="draw" data-at=".04" data-len-t=".12" d="M 200 70 L 330 200 M 260 40 L 330 200 M 680 70 L 470 200 M 620 40 L 470 200" stroke-width="9"/>
        <path class="draw" data-at=".1" data-len-t=".1" d="M 330 200 L 400 250 M 470 200 L 400 250" stroke-width="13"/>
        <path class="draw" data-at=".18" data-len-t=".12" d="M 400 250 L 400 360" stroke-width="15"/>
        <path class="draw" data-at=".45" data-len-t=".18" d="M 400 360 L 410 590" stroke-width="15"/>
      </g>
      <g class="fx" data-at=".3"><path d="M 150 520 C 100 470, 130 340, 210 330 C 260 325, 290 350, 300 380 C 320 420, 230 560, 150 520 Z" fill="#dcfce7" stroke="#16a34a" stroke-width="5"/>
        <path d="M 290 365 C 320 350, 340 380, 360 362 S 390 365, 400 360" stroke="#16a34a" stroke-width="8" fill="none"/>
        ${T(110, 600, 'Gallbladder', { size: 22 })}${T(385, 318, 'Cystic duct (valves of Heister)', { size: 18, w: 700, fill: '#475569', anchor: 'end' })}</g>
      <path class="fx" data-at=".55" d="M 350 500 C 380 460, 520 470, 560 520 C 600 580, 520 650, 420 640 C 350 630, 320 560, 350 500 Z" fill="#fef3c7" stroke="#d97706" stroke-width="4" opacity=".85"/>
      ${T(570, 600, 'Pancreatic head', { size: 19, w: 700, fill: '#b45309', cls: 'fx', at: '.55' })}
      ${T(700, 50, 'Intrahepatic ducts', { size: 20, cls: 'fx', at: '.04' })}${T(500, 250, 'R + L hepatic ducts', { size: 20, cls: 'fx', at: '.1' })}
      ${T(420, 320, 'Common hepatic duct', { size: 20, cls: 'fx', at: '.18' })}${T(430, 440, 'Common bile duct', { size: 22, fill: '#15803d', cls: 'fx', at: '.45' })}
      ${foot('Teaching diagram · frontal view')}</svg>`,

    // Porta hepatis transverse: the Mickey Mouse sign
    mickey: () => `<svg viewBox="0 0 900 680" width="100%" height="100%">
      <rect x="120" y="60" width="660" height="520" rx="30" fill="#1f2937"/>
      <circle class="fx" data-at=".05" cx="450" cy="390" r="120" fill="#0b0f16" stroke="#cbd5e1" stroke-width="5"/>
      <circle class="fx" data-at=".3" cx="300" cy="225" r="58" fill="#0b0f16" stroke="#86efac" stroke-width="5"/>
      <circle class="fx" data-at=".45" cx="600" cy="225" r="44" fill="#0b0f16" stroke="#fca5a5" stroke-width="5"/>
      ${T(450, 400, 'Main portal vein', { anchor: 'middle', fill: '#f8fafc', cls: 'fx', at: '.05' })}${T(450, 428, '(the face)', { anchor: 'middle', size: 18, w: 600, fill: '#94a3b8', cls: 'fx', at: '.05' })}
      ${T(300, 140, 'CBD', { anchor: 'middle', size: 26, fill: '#86efac', cls: 'fx', at: '.3' })}${T(300, 160, '', { anchor: 'middle' })}
      ${T(600, 150, 'Hepatic artery', { anchor: 'middle', size: 24, fill: '#fca5a5', cls: 'fx', at: '.45' })}
      ${T(140, 620, 'Anterior ↑ · patient\'s right on the left', { size: 19, w: 700, fill: '#475569' })}
      ${T(450, 560, 'CBD: anterior + lateral · artery: anterior + medial', { anchor: 'middle', size: 20, w: 700, fill: '#e2e8f0', cls: 'fx', at: '.6' })}
      ${foot('Teaching diagram · transverse at the porta hepatis')}</svg>`,

    // Gallbladder: stone vs sludge vs WES
    gbfindings: () => {
      const gb = (x) => `<path d="M ${x + 20} 220 C ${x + 20} 120, ${x + 240} 120, ${x + 240} 220 L ${x + 240} 320 C ${x + 240} 400, ${x + 20} 400, ${x + 20} 320 Z" fill="#0b0f16" stroke="#cbd5e1" stroke-width="5"/>`;
      return `<svg viewBox="0 70 900 610" width="100%" height="100%">
        <rect x="0" y="80" width="900" height="460" rx="24" fill="#1f2937"/>
        <g class="fx" data-at=".05">${gb(20)}<path d="M 110 372 A 32 32 0 0 1 170 372" stroke="#f8fafc" stroke-width="10" fill="none"/><rect x="112" y="400" width="56" height="140" fill="#05070b"/>
          ${T(150, 590, 'Stone', { anchor: 'middle', size: 28 })}${T(150, 620, 'Clean shadow · rolls', { anchor: 'middle', size: 18, w: 600, fill: '#475569' })}</g>
        <g class="fx" data-at=".38">${gb(320)}<path d="M 345 335 L 555 335 L 556 350 C 540 395, 360 395, 344 350 Z" fill="#6b7280"/>
          ${T(450, 590, 'Sludge', { anchor: 'middle', size: 28 })}${T(450, 620, 'Layers · no shadow', { anchor: 'middle', size: 18, w: 600, fill: '#475569' })}</g>
        <g class="fx" data-at=".66"><path d="M 640 170 C 700 150, 820 150, 870 170" stroke="#cbd5e1" stroke-width="10" fill="none"/><path d="M 650 200 C 700 182, 820 182, 860 200" stroke="#f8fafc" stroke-width="14" fill="none"/><rect x="650" y="210" width="210" height="330" fill="#05070b"/>
          ${T(680, 150, 'W', { size: 22, fill: '#e2e8f0' })}${T(680, 245, 'E', { size: 22, fill: '#e2e8f0' })}${T(740, 380, 'S', { size: 22, fill: '#94a3b8' })}
          ${T(755, 590, 'WES sign', { anchor: 'middle', size: 28 })}${T(755, 620, 'Wall · Echo · Shadow', { anchor: 'middle', size: 18, w: 600, fill: '#475569' })}</g>
        ${foot('Teaching diagram')}</svg>`;
    },

    // Gallbladder wall: comet tails (adenomyomatosis) vs a polyp
    comet: () => `<svg viewBox="0 0 900 680" width="100%" height="100%">
      <rect x="0" y="80" width="900" height="420" rx="24" fill="#1f2937"/>
      <rect x="20" y="300" width="400" height="40" fill="#9ca3af"/><rect x="20" y="100" width="400" height="200" fill="#0b0f16"/>
      <g class="fx" data-at=".1">${[110, 220, 320].map((x) => `<circle cx="${x}" cy="318" r="9" fill="#f8fafc"/><path d="M ${x - 14} 326 L ${x} 470 L ${x + 14} 326 Z" fill="rgba(248,250,252,.75)"/>`).join('')}
        ${T(220, 550, 'Comet tails from the wall', { anchor: 'middle', size: 24 })}${T(220, 580, 'Adenomyomatosis (benign)', { anchor: 'middle', size: 19, w: 600, fill: '#475569' })}</g>
      <rect x="480" y="300" width="400" height="40" fill="#9ca3af"/><rect x="480" y="100" width="400" height="200" fill="#0b0f16"/>
      <g class="fx" data-at=".5"><path d="M 640 300 C 640 240, 720 240, 720 300 Z" fill="#cbd5e1"/>
        ${T(680, 550, 'Fixed bump, no shadow', { anchor: 'middle', size: 24 })}${T(680, 580, 'Polyp: size and shape decide', { anchor: 'middle', size: 19, w: 600, fill: '#475569' })}</g>
      ${foot('Teaching diagram · dependent wall at the bottom', 640)}</svg>`,

    // Where the ducts stop dilating: hilum vs distal
    obstruction: () => `<svg viewBox="0 0 900 680" width="100%" height="100%">
      <g stroke-linecap="round" fill="none">
        <path d="M 120 60 L 250 190 M 180 30 L 250 190 M 420 60 L 330 190 M 380 30 L 330 190" stroke="#16a34a" stroke-width="16"/>
        <path d="M 250 190 L 290 230 M 330 190 L 290 230" stroke="#16a34a" stroke-width="14"/><path d="M 290 230 L 300 620" stroke="#16a34a" stroke-width="8"/>
        <path d="M 560 60 L 690 190 M 620 30 L 690 190 M 860 60 L 770 190 M 820 30 L 770 190" stroke="#16a34a" stroke-width="16"/>
        <path d="M 690 190 L 730 230 M 770 190 L 730 230" stroke="#16a34a" stroke-width="18"/><path d="M 730 230 L 740 560" stroke="#16a34a" stroke-width="22"/>
        <path d="M 750 600 L 860 560" stroke="#d97706" stroke-width="14"/>
      </g>
      <g class="fx" data-at=".1"><rect x="255" y="215" width="70" height="28" rx="8" fill="#e11d48"/>${T(80, 300, 'Hilum blocked', { size: 26, fill: '#be123c' })}${T(80, 330, 'Intrahepatics dilated,', { size: 19, w: 700, fill: '#475569' })}${T(80, 354, 'common duct normal', { size: 19, w: 700, fill: '#475569' })}${T(80, 390, 'Klatskin · Mirizzi', { size: 22 })}</g>
      <g class="fx" data-at=".5"><rect x="700" y="560" width="80" height="30" rx="8" fill="#e11d48"/>${T(470, 380, 'Distal blocked', { size: 26, fill: '#be123c' })}${T(470, 410, 'CBD dilated (+ pancreatic', { size: 19, w: 700, fill: '#475569' })}${T(470, 434, 'duct: double-duct sign)', { size: 19, w: 700, fill: '#475569' })}${T(470, 470, 'Stone · pancreatic', { size: 22 })}${T(470, 498, 'head · ampulla', { size: 22 })}${T(800, 640, 'Pancreatic duct', { size: 17, w: 700, fill: '#b45309', anchor: 'middle' })}</g>
      ${foot('Teaching diagram · the level is where dilated meets normal', 670)}</svg>`,

    // Pancreas, transverse: vascular landmarks
    pancreas: () => `<svg viewBox="0 0 900 680" width="100%" height="100%">
      <path class="fx" data-at=".02" d="M 90 330 C 70 230, 200 200, 280 230 C 340 250, 380 230, 430 220 C 540 200, 680 170, 820 190 C 860 200, 860 250, 820 260 C 700 280, 560 300, 460 320 C 400 335, 360 380, 300 400 C 200 430, 110 420, 90 330 Z" fill="#fef3c7" stroke="#d97706" stroke-width="5"/>
      <g class="fx" data-at=".02" font-size="21" font-weight="800" fill="#b45309"><text x="120" y="330">Head</text><text x="350" y="270">Neck</text><text x="560" y="255">Body</text><text x="740" y="228">Tail</text></g>
      <path class="draw" data-at=".15" data-len-t=".15" d="M 820 270 C 700 300, 560 320, 450 335" stroke="#3b82f6" stroke-width="16" stroke-linecap="round" fill="none"/>
      ${T(640, 350, 'Splenic vein (behind body + tail)', { size: 19, fill: '#1d4ed8', cls: 'fx', at: '.15' })}
      <circle class="fx" data-at=".25" cx="410" cy="350" r="26" fill="#3b82f6"/>${T(360, 420, 'SMV / confluence', { size: 19, fill: '#1d4ed8', cls: 'fx', at: '.25' })}
      <g class="fx" data-at=".38"><circle cx="440" cy="460" r="28" fill="#fff" stroke="#e5e7eb" stroke-width="10"/><circle cx="440" cy="460" r="17" fill="#ef4444"/>${T(480, 468, 'SMA (bright fat collar)', { size: 19, fill: '#b91c1c' })}</g>
      <path class="fx" data-at=".5" d="M 300 520 C 360 505, 420 505, 470 520" stroke="#60a5fa" stroke-width="12" stroke-linecap="round" fill="none"/>${T(110, 500, 'L renal vein →', { size: 17, w: 700, fill: '#1d4ed8', cls: 'fx', at: '.5' })}
      <circle class="fx" data-at=".5" cx="470" cy="580" r="44" fill="#ef4444"/>${T(530, 590, 'Aorta', { size: 21, fill: '#b91c1c', cls: 'fx', at: '.5' })}
      <ellipse class="fx" data-at=".58" cx="230" cy="560" rx="64" ry="34" fill="#3b82f6"/>${T(100, 620, 'IVC (behind the head)', { size: 19, fill: '#1d4ed8', cls: 'fx', at: '.58' })}
      <g class="fx" data-at=".7"><circle cx="170" cy="250" r="12" fill="#ef4444"/>${T(40, 205, 'GDA: anterior', { size: 19, fill: '#b91c1c' })}<circle cx="160" cy="385" r="14" fill="#16a34a"/>${T(30, 455, 'CBD: posterior', { size: 19, fill: '#15803d' })}</g>
      ${foot("Teaching diagram · transverse, anterior up, patient's right on the left", 668)}</svg>`,

    // Cystic-looking mass near the pancreas: pseudocyst vs pseudoaneurysm
    yinyang: () => `<svg viewBox="0 0 900 680" width="100%" height="100%">
      <rect x="0" y="60" width="900" height="460" rx="24" fill="#1f2937"/>
      <g class="fx" data-at=".05"><circle cx="230" cy="290" r="150" fill="#0b0f16" stroke="#cbd5e1" stroke-width="5"/><path d="M 120 470 L 340 470" stroke="#e5e7eb" stroke-width="0"/>
        ${T(230, 580, 'Pseudocyst', { anchor: 'middle', size: 28 })}${T(230, 612, 'Anechoic · no internal color flow', { anchor: 'middle', size: 19, w: 600, fill: '#475569' })}</g>
      <g class="fx" data-at=".45"><circle cx="670" cy="290" r="150" fill="#2563eb"/><path d="M 670 140 A 150 150 0 0 1 670 440 A 75 75 0 0 1 670 290 A 75 75 0 0 0 670 140 Z" fill="#dc2626"/>
        ${T(670, 580, 'Pseudoaneurysm', { anchor: 'middle', size: 28, fill: '#be123c' })}${T(670, 612, 'Swirling yin-yang flow: do not drain', { anchor: 'middle', size: 19, w: 600, fill: '#475569' })}</g>
      ${foot('Teaching diagram · color Doppler', 660)}</svg>`,
  };
})();
