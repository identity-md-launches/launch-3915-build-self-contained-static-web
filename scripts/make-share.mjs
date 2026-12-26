// Renders public/og.png and public/icon-180.png from the built page's own ring and stylesheet.
// Run `npm run build` first, then this, then build again so dist/ picks the images up.
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const { chromium } = await import(process.env.IMD_PLAYWRIGHT ?? 'playwright-core');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.route('**/*', (route) => {
  const { host, pathname } = new URL(route.request().url());
  if (host !== 'portal.test') return route.abort();
  const file = pathname === '/' ? '/index.html' : pathname;
  try {
    return route.fulfill({ contentType: types[extname(file)] ?? 'application/octet-stream', body: readFileSync(`dist${file}`) });
  } catch {
    return route.fulfill({ status: 404 });
  }
});
await page.goto('http://portal.test/');
await page.getByRole('radio', { name: 'Seven Voices' }).check({ force: true });
await page.evaluate(() => {
  const ring = document.querySelector('.hero .ring').outerHTML;
  document.body.innerHTML = `
    <div style="position:absolute;inset:40px 46px 46px 40px;display:grid;grid-template-columns:1fr 470px;align-items:center;gap:30px;padding:0 44px 0 56px;background:var(--paper);border:3px solid var(--ink);box-shadow:10px 10px 0 var(--ink)">
      <div><h1 style="font-size:92px">Play it.<br>Mint it.<br><em>Bind it.</em></h1>
      <p style="margin-top:26px;font-size:27px;line-height:1.35;color:var(--ink-2)">Twelve-beat Sound Worlds,<br>stored whole on Sepolia</p></div>
      ${ring.replace('class="ring"', 'class="ring" style="max-width:none"')}
    </div>`;
});
await page.screenshot({ path: 'public/og.png' });
await page.setViewportSize({ width: 180, height: 180 });
await page.setContent(`<body style="margin:0">${readFileSync('public/favicon.svg', 'utf8').replace('<svg ', '<svg width="180" height="180" style="display:block" ')}</body>`);
await page.screenshot({ path: 'public/icon-180.png' });
await browser.close();
