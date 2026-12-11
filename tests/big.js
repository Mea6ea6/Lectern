#!/usr/bin/env node
/* Heavy and empty files:  node tests/big.js     (needs playwright + Chromium, and python-docx + python-pptx for making the files)
   - a Word file with ONE paragraph of 300 000 characters opens in seconds (the end of that paragraph is left out and the person is told),
   - a PowerPoint file with no slides says so clearly,
   - a CSV with 300 000 rows shows the first rows at once, stays small in memory, and "Load 50,000 more rows" reads further. */
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/Lectern.html'));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
let failed = 0;
const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (note ? '   ' + note : '')); };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lectern-big-'));
  cp.execFileSync('python3', ['-c', `
import docx, pptx, random
d = docx.Document(); d.add_paragraph('First line'); d.add_paragraph(('word ' * 60000)[:300000]); d.add_paragraph('Last line'); d.save('${dir}/long300k.docx')
pptx.Presentation().save('${dir}/zero.pptx')
with open('${dir}/rows300k.csv', 'w') as f:
    f.write('id,name,value\\n')
    for i in range(300000): f.write('%d,name%d,%.4f\\n' % (i, i, random.random()))
`]);
  const { chromium } = require('playwright');
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch();
  const open = async (name) => {
    const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto('http://localhost:' + server.address().port + '/');
    await page.waitForSelector('#pickFiles', { state: 'attached' });
    await page.setInputFiles('#pickFiles', path.join(dir, name));
    await page.waitForFunction(() => state.files.length === 1);
    const t0 = Date.now();
    await page.evaluate(() => openViewer(state.files[0]));
    await page.waitForFunction(() => { const m = document.getElementById('vMsg'); return (m && !m.hidden && !/Opening/.test(m.innerText)) || document.querySelector('.docx-host section, .sheet-host table'); }, null, { timeout: 40000 });
    return { page, ms: Date.now() - t0, errs };
  };
  try {
    let r = await open('long300k.docx');
    check('a 300 000-character paragraph opens in under 8 s', r.ms < 8000, r.ms + ' ms');
    await r.page.waitForFunction(() => /extremely long/.test(document.body.innerText), null, { timeout: 8000 }).then(() => check('the person is told the end was left out', true), () => check('the person is told the end was left out', false));
    check('the lines around it are there', await r.page.evaluate(() => /First line/.test(document.body.innerText) && /Last line/.test(document.body.innerText)));
    check('no script errors (docx)', !r.errs.length, r.errs.join(' | ')); await r.page.close();

    r = await open('zero.pptx');
    check('a presentation without slides says so', /no slides/i.test(await r.page.locator('#vMsg').innerText()));
    await r.page.close();

    r = await open('rows300k.csv');
    check('a 300 000-row CSV opens quickly', r.ms < 6000, r.ms + ' ms');
    const heap = await r.page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1048576));
    check('and stays small in memory (under 150 MB of page memory)', heap < 150, heap + ' MB');
    check('it says it is showing the first rows of a bigger file', /first 2,000 rows of a bigger file/.test(await r.page.locator('.sheet-note').innerText()));
    for (let i = 0; i < 9; i++) await r.page.locator('.sheet-note button').click();                 // 9 x 2 000 more rows = the 20 000 read so far
    check('"Show more rows" reaches the end of what was read', /Load 50,000 more rows/.test(await r.page.locator('.sheet-note button').innerText()), await r.page.locator('.sheet-note').innerText());
    await r.page.locator('.sheet-note button').click();
    await r.page.waitForFunction(() => /first 2,000 rows/.test((document.querySelector('.sheet-note') || {}).innerText || ''));
    for (let i = 0; i < 34; i++) await r.page.locator('.sheet-note button').click();                // 2 000 more rows at a time: 70 000 rows are now read
    const nrows = await r.page.evaluate(() => document.querySelectorAll('.sheet-host tr').length), noteNow = await r.page.locator('.sheet-note').innerText();
    check('"Load 50,000 more rows" reads further into the file', nrows > 60000, nrows + ' rows; ' + noteNow);
    check('no script errors (csv)', !r.errs.length, r.errs.join(' | ')); await r.page.close();
  } catch (e) { check('test run', false, e.message.split('\n')[0]); }
  await browser.close(); server.close();
  console.log(failed ? '\n' + failed + ' check(s) failed' : '\nHeavy files handled');
  process.exit(failed ? 1 : 0);
})();
