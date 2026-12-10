#!/usr/bin/env node
/* The problem log:  node tests/log.js     (needs playwright + Chromium)
   A broken file is opened, a script error and a failed load are provoked, then "Save problem log" is pressed and the saved text is checked:
   the problems are in it, the file NAME and folder paths are not. */
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/Lectern.html'));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
let failed = 0;
const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (note ? '   ' + note : '')); };
(async () => {
  const { chromium } = require('playwright');
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1200, height: 800 } });
  const page = await ctx.newPage();
  await page.goto('http://localhost:' + server.address().port + '/');
  await page.waitForSelector('#pickFiles', { state: 'attached' });

  // 1. a damaged DOCX with a private-looking name
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(300).fill(65)], 'Тайный план Игоря.docx'));
    const input = document.getElementById('pickFiles'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForFunction(() => state.files.length === 1, null, { timeout: 10000 });
  await page.evaluate(() => openViewer(state.files[0]));
  await page.waitForFunction(() => !document.getElementById('vMsg').hidden && !/Opening/.test(document.getElementById('vMsg').innerText), null, { timeout: 20000 });
  const title = await page.locator('#vMsg .state-title').innerText();
  check('the damaged file is refused politely', /damaged|Could not open/i.test(title), title);

  // 2. a script error, a rejected promise and a script that does not load
  await page.evaluate(() => {
    setTimeout(() => { throw new Error('test-boom'); }, 0);
    Promise.reject(new Error('test-nobody-caught-this'));
    const s = document.createElement('script'); s.src = 'app/lib/does-not-exist.js'; document.head.appendChild(s);
    console.warn('test-warning from', 'file:///Users/igor/Documents/secret/app/core.js:12');
  });
  await page.waitForTimeout(500);

  // 3. save it
  await page.evaluate(() => closeViewer());
  const text = await page.evaluate(() => logReport());
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => logDownload())]);
  const saved = fs.readFileSync(await dl.path(), 'utf8');
  check('the file has a dated name', /^lectern-log-\d{4}-\d\d-\d\d\.txt$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  check('the failed open is listed with its type and size', /open-failed.*"ext":"docx","size":300/.test(saved));
  check('the count by type shows docx 0 ok / 1 failed', /docx: 0 \/ 1/.test(saved));
  check('a script error is listed', /error .*test-boom/.test(saved));
  check('a rejected promise is listed', /promise .*test-nobody-caught-this/.test(saved));
  check('a script that did not load is listed', /load .*does-not-exist\.js/.test(saved));
  check('a warning is listed', /console\.warn .*test-warning/.test(saved));
  check('the file name is NOT in the log', !/Тайный|Игоря/.test(saved), (saved.match(/.*(Тайный|Игоря).*/) || [''])[0].slice(0, 300));
  check('folder paths are NOT in the log', !/Users\/igor|secret\//.test(saved));
  check('the browser and screen are described', /Browser: .*\n.*Screen: \d+x\d+/.test(saved));
  check('same text from logReport() and the saved file (apart from the time)', text.split('\n').length === saved.split('\n').length);

  // 4. the menu item
  await page.click('#btnSettings');
  check('More has "Save problem log"', await page.locator('#sLog').isVisible());
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#sLog')]);
  check('the menu item saves the file', /^lectern-log-/.test(dl2.suggestedFilename()));

  // 5. the log is kept after a reload
  await page.reload(); await page.waitForSelector('#pickFiles', { state: 'attached' });
  check('the log survives a reload', await page.evaluate(() => Log.lines.some((l) => l.k === 'open-failed')));
  await browser.close(); server.close();
  console.log(failed ? '\n' + failed + ' check(s) failed' : '\nAll log checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
