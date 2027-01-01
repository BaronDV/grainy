// Redraws icons/. Run: node tools/make-icons.js
const path = require('path'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  for (const s of [180, 192, 512]) {
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style><svg viewBox="0 0 100 100"><defs><linearGradient id="m" x2="0" y2="1"><stop stop-color="#f4f3ef"/><stop offset="1" stop-color="#b3b2ac"/></linearGradient><radialGradient id="g" cx=".38" cy=".32"><stop stop-color="#7fa6b8"/><stop offset=".45" stop-color="#1e3946"/><stop offset="1" stop-color="#05090b"/></radialGradient></defs>
      <path fill="#1a1a19" d="M0 0h100v100H0z"/><path fill="url(#m)" d="M0 0h100v31H0z"/><path fill="#171716" d="M16 13h17v9H16z"/><circle cx="76" cy="17" r="6.500" fill="#dc2a2a"/><circle cx="50" cy="59" r="29" fill="url(#m)"/><circle cx="50" cy="59" r="24" fill="#0c0c0c"/><circle cx="50" cy="59" r="16.500" fill="url(#g)"/><circle cx="44" cy="52" r="3.400" fill="#fff" opacity=".8"/></svg>`);
    await p.screenshot({ path: path.join(__dirname, '../icons', s + '.png') });
  }
  await b.close();
})();
