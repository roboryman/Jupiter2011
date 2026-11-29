#!/usr/bin/env node
/* ============================================================================
 *  LINK PREVIEW & ICON  (tools/make_og.js)
 * ============================================================================
 *  Draws img/og.jpg (1200x630, the picture shown when the link is shared)
 *  and img/icon-180.png (the home-screen icon) with the same code as the
 *  in-game share card (js/share.js), so they always match the game.
 *
 *      node tools/make_og.js
 *
 *  Needs Node.js and Playwright (npm i -g playwright; npx playwright install
 *  chromium). Not needed to play the game: the pictures are committed.
 * ========================================================================== */

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png' };

// A tiny local server, so the page loads its fonts the way the game does.
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`http://localhost:${port}/`);
  await page.evaluate(() => document.fonts.ready);
  for (const [name, layout, type] of [['og.jpg', 'link', 'image/jpeg'], ['icon-180.png', 'icon', 'image/png']]) {
    const url = await page.evaluate(([l, t]) => J.share.draw(document.createElement('canvas'), {}, l).toDataURL(t, 0.9), [layout, type]);
    fs.writeFileSync(path.join(ROOT, 'img', name), Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote img/' + name);
  }
  await browser.close();
  server.close();
});
