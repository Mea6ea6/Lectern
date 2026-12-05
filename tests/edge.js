#!/usr/bin/env node
/* Awkward files, one by one:  node tests/edge.js     (needs playwright + Chromium like run.js, and qpdf, python-pptx, openpyxl for the files)
   Each file is added the way a person adds it ("Add files") and opened; the check says what must happen: it opens, or it is refused politely with a clear message,
   or (a file Lectern does not know) a notice is shown and no card appears. */
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0].split('#')[0]).replace(/^\/$/, '/Lectern.html'));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
// name -> what must happen:  open  |  an error text that must appear
const CASES = [
  ['Курсовая работа (финал) №2.pdf', 'open'],
  ['Доклад по психологии — итог.docx', 'open'],
  ['таблица  с  двойными  пробелами.csv', 'open'],
  ['locked.pdf', 'password'],
  ['cut.zip', 'damaged'], ['cut.pptx', 'damaged'], ['cut.docx', 'damaged'], ['cut.xlsx', 'damaged'], ['cut.pdf', 'damaged'],
  ['big.xlsx', 'open'],
  ['with-video.pptx', 'open'],
];
// Playwright's own file chooser drops files whose names are not plain ASCII, so the files go in as a browser would hand them over: File objects set on the input, then its change event
async function addFiles(page, dir, names) {
  const files = names.map((n) => ({ name: n, b64: fs.readFileSync(path.join(dir, n)).toString('base64') }));
  await page.evaluate((list) => {
    const dt = new DataTransfer();
    for (const f of list) { const bin = atob(f.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); dt.items.add(new File([u8], f.name)); }
    const input = document.getElementById('pickFiles'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  }, files);
}
let failed = 0;
const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (note ? '   ' + note : '')); };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lectern-edge-'));
  const made = cp.spawnSync('python3', [path.join(__dirname, 'build-edge-cases.py'), dir], { stdio: 'inherit' });
  if (made.status) { console.error('Could not make the files'); process.exit(2); }
  const { chromium } = require('playwright');
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:' + server.address().port + '/Lectern.html');
  // 1. a file Lectern does not know: a notice, no card
  await addFiles(page, dir, ['Telegram_Web', 'download.crdownload']);
  await page.waitForTimeout(500);
  const note = await page.evaluate(() => ({ toast: document.getElementById('toast').textContent, shown: document.getElementById('toast').classList.contains('show'), files: state.files.length }));
  check('Unknown files: a notice is shown', note.shown && /were not added/.test(note.toast), note.toast);
  check('Unknown files: no card is made for them', note.files === 0);
  await addFiles(page, dir, ['Telegram_Web']);
  await page.waitForTimeout(400);
  const one = await page.evaluate(() => document.getElementById('toast').textContent);
  check('One unknown file: its name is in the notice', /Telegram_Web can.t be opened here/.test(one), one);
  // 2. the awkward files that Lectern does know
  await addFiles(page, dir, CASES.map(([n]) => n));
  await page.waitForFunction((n) => state.files.length >= n, CASES.length, { timeout: 20000 });
  for (const [name, want] of CASES) {
    const t0 = Date.now();
    await page.evaluate((n) => openViewer(state.files.find((e) => e.name === n)), name);
    let r;
    try {
      await page.waitForFunction(() => !document.getElementById('vMsg').hidden || (V.driver && V.driver.count > 0), null, { timeout: 60000 });
      await page.waitForTimeout(300);
      r = await page.evaluate(() => ({ msg: document.getElementById('vMsg').hidden ? '' : document.getElementById('vMsg').innerText.replace(/\s+/g, ' '), count: V.driver ? V.driver.count : 0, drawn: !!V.content.querySelector('canvas,img,svg,table,p,pre,div,video') }));
    } catch (e) { r = { msg: 'did not finish in 60 s: ' + String(e.message).split('\n')[0] + ' | ' + JSON.stringify(await page.evaluate(() => ({ hidden: document.getElementById('vMsg').hidden, text: document.getElementById('vMsg').innerText.slice(0, 80), driver: !!V.driver, open: !document.getElementById('viewer').hidden }))), count: 0 }; }
    const ms = Date.now() - t0;
    if (want === 'open') check(name, !r.msg && r.count > 0 && r.drawn, (r.msg ? r.msg.slice(0, 100) : r.count + ' page(s)') + ' · ' + ms + ' ms');
    else check(name, !r.msg.startsWith('did not finish') && r.msg.toLowerCase().includes(want), r.msg ? r.msg.slice(0, 100) : 'it opened but should have been refused');
    await page.evaluate(() => closeViewer()); await page.waitForTimeout(300);
  }
  if (errors.length) { console.log('\nScript errors:'); errors.forEach((e) => { failed++; console.log('  ' + e); }); }
  await browser.close(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log('\n' + (failed ? failed + ' problem(s)' : 'All awkward files handled'));
  process.exit(failed ? 1 : 0);
})();
