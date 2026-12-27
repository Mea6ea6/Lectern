#!/usr/bin/env node
/* Small parts checked on their own:  node tests/units.js     (needs playwright + Chromium)
   the lesson timer (digits, + button), the RTF reader, the service worker file list, the phone-receive size limit,
   and the text viewer's zoom (the shared ScrollViewer.refit). */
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
  // The service worker must not carry the tests or the self-check data in its first download
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const core = sw.slice(sw.indexOf('CORE'), sw.indexOf('LATER'));
  check('the service worker does not pre-cache tests/', !/\/tests\//.test(core) && !/tests\//.test(core));
  check('selftest-data is fetched later, not at install', !/selftest-data/.test(core) && /selftest-data/.test(sw));

  const { chromium } = require('playwright');
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:' + server.address().port + '/');
  await page.waitForSelector('#pickFiles', { state: 'attached' });

  // Files are copied into memory, so a drive can be pulled out: the copy is the same file, and a file that cannot be read says why
  const pinned = await page.evaluate(async () => {
    const mk = (n, t) => new File([t], n, { lastModified: 5 });
    addFiles([mk('a.txt', 'hello'), mk('b.txt', 'world')], true);
    await pinFiles();
    const e = state.files.find((x) => x.name === 'a.txt');
    const out = { pinned: e.pinned, same: await e.file.text(), mem: !!e.file._mem, mod: e.file.lastModified, count: state.files.length };
    state.files = []; render();
    return out;
  });
  check('files are copied into memory and read back the same', pinned.pinned && pinned.same === 'hello' && pinned.mem && pinned.mod === 5 && pinned.count === 2);
  const msg = await page.evaluate(() => { const err = new Error('The requested file could not be read'); err.name = 'NotReadableError'; return explainError(err, { size: 5 })[0]; });
  check('a file that can no longer be read says the drive is not available', /can.t be read/.test(msg));

  // Timer: three fields; typing digits and the + button change them
  await page.evaluate(() => openTimerDialog());
  await page.waitForSelector('#timerBody input');
  const inputs = page.locator('#timerBody input');
  check('timer: three fields', await inputs.count() === 3);
  await page.waitForFunction(() => document.activeElement === document.querySelectorAll('#timerBody input')[1]);     // (the minutes field takes the focus 60 ms after opening)
  await inputs.first().click();
  await page.waitForFunction(() => { const i = document.activeElement; return i && i.selectionEnd > i.selectionStart; });     // (the field selects its digits a moment after the click)
  await page.keyboard.type('12');
  check('timer: typed digits land in the field', (await inputs.first().inputValue()) === '12');
  const values = () => page.evaluate(() => [...document.querySelectorAll('#timerBody .timer-input')].map((i) => i.value).join(':'));
  const before = await values();
  await page.locator('#timerBody .timer-step').first().click();
  check('timer: a step button changes a field', (await values()) !== before, before + ' → ' + (await values()));

  // RTF: bold, colour, centring and a second paragraph
  const rtf = await page.evaluate(async () => {
    await lib('rtf');
    const src = '{\\rtf1\\ansi{\\colortbl;\\red255\\green0\\blue0;}\\pard\\qc\\b Hello\\b0  \\cf1 red\\cf0\\par\\pard\\i second\\i0 para\\par}';
    const root = document.createElement('div'); rtfRender(new TextEncoder().encode(src), root); return root.innerHTML;
  });
  check('rtf: two paragraphs', (rtf.match(/<p/g) || []).length === 2);
  check('rtf: bold, red and centred', /font-weight: 700/.test(rtf) && /rgb\(255, 0, 0\)/.test(rtf) && /text-align: center/.test(rtf));
  check('rtf: italic', /font-style: italic/.test(rtf));

  // Text viewer zoom keeps the reading place
  await page.evaluate(() => {
    const dt = new DataTransfer(); dt.items.add(new File(['line\n'.repeat(4000)], 'long.txt', { type: 'text/plain' }));
    const input = document.getElementById('pickFiles'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForFunction(() => state.files.length === 1);
  await page.evaluate(() => openViewer(state.files[0]));
  await page.waitForFunction(() => V.driver && V.driver.host, null, { timeout: 10000 });
  const ratio = await page.evaluate(() => {
    V.driver.stage.scrollTop = (V.driver.stage.scrollHeight - V.driver.stage.clientHeight) / 2;
    const r0 = V.driver.scrollRatio(); V.view.zoom = 1.5; V.driver.refit();
    return [r0, V.driver.scrollRatio(), V.driver.host.style.zoom];
  });
  check('text: zoom keeps the reading place', Math.abs(ratio[0] - ratio[1]) < 0.02, ratio.join(' / '));
  check('text: zoom is applied', String(ratio[2]) === '1.5');

  // Double tap: zoomed in or out → back to 100%; at 100% → closer
  const taps = await page.evaluate(() => {
    const out = [];
    for (const z of [2.5, 0.5, 1, 1.5]) { V.view.zoom = z; doubleTapZoom(300, 300); out.push(V.view.zoom); }
    return out;
  });
  check('double tap: zoomed in or out goes back to 100%, at 100% it zooms in', taps[0] === 1 && taps[1] === 1 && taps[2] === 1.5 && taps[3] === 1, taps.join(' / '));

  // Quick page turns: the copy of the old page starts where the page really is, not halfway across the screen
  await page.evaluate(() => closeViewer && closeViewer());
  await page.setInputFiles('#pickFiles', path.join(__dirname, 'fixtures', 'multi-page.pdf'));
  await page.waitForFunction(() => state.files.some((e) => e.name === 'multi-page.pdf'));
  await page.evaluate(() => openViewer(state.files.find((e) => e.name === 'multi-page.pdf')));
  await page.waitForFunction(() => V.driver && V.driver.count === 8, null, { timeout: 15000 });
  await page.waitForTimeout(800);
  const starts = [];
  for (const wait of [30, 90, 300, 20]) {
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(wait);
    starts.push(await page.evaluate(() => { const c = document.querySelector('.page-ghosts > *'); const w = V.stage.parentElement.getBoundingClientRect(); return c ? Math.round(c.getBoundingClientRect().left - w.left) : null; }));
  }
  check('quick turns: the old page is never measured off to the side', starts.every((x) => x === null || x < 400), starts.join(' / '));
  check('quick turns: only one old page on the screen', await page.evaluate(() => document.querySelectorAll('.page-ghosts').length) <= 1);

  // anonymous statistics: only fixed codes, a file type, version and browser name — never a file name or message
  const tel = await page.evaluate(() => {
    savePref('fv-stats', '1');
    state.files = [{ name: 'Secret report.docx', size: 5 }];
    logEvent('open-failed', 'Cannot open Secret report.docx at C:\\Users\\Igor\\x', { ext: 'docx', size: 5, errName: 'Error' });
    logEvent('open-failed', 'again', { ext: 'docx' });
    logEvent('promise', 'Secret report.docx broke');
    const p = JSON.stringify(telPayload()); savePref('fv-stats', '0'); Tel.counts = {};
    return p;
  });
  check('stats: payload has codes, counts, file type, version and browser', /"c":"open-failed","n":2,"x":"docx"/.test(tel) && /"c":"script-error","n":1/.test(tel) && /"v":"1\.0\.0"/.test(tel) && /"b":"/.test(tel), tel);
  check('stats: payload never holds a file name or a path (the short log lines are cleaned)', !/Secret|report|Users|Igor/.test(tel), tel);
  check('stats: the cleaned log lines travel along', /"l":\[\{"k":"open-failed","m":"Cannot open <file>\.docx at <path>"/.test(tel), tel);
  check('stats: nothing is collected while the answer is not yes', await page.evaluate(() => { logEvent('open-failed', 'x', { ext: 'pdf' }); return Object.keys(Tel.counts).length === 0; }));

  // a file that would not open: offered only when small enough, sent only after the person confirms, without its name
  const sent = await page.evaluate(async () => {
    const small = { name: 'Секрет.docx', size: 5, file: new File(['hello'], 'Секрет.docx') }, big = { name: 'a.pdf', size: 9e6, file: small.file };
    const ok = [telFileOK(small), telFileOK(big)];
    window.fetch = (u, o) => { window.__sent = { u, h: o.headers, n: o.body.size, name: o.body.name }; return Promise.resolve({ ok: true }); };
    telSendFile(small);
    const before = window.__sent || null;
    document.querySelector('.modal .btn-primary').click();
    await new Promise((r) => setTimeout(r, 100));
    return { ok, before, sent: window.__sent };
  });
  check('send file: small file offered, big one not', sent.ok[0] === true && sent.ok[1] === false, JSON.stringify(sent.ok));
  check('send file: nothing leaves before the confirmation', sent.before === null);
  check('send file: sent once confirmed, with its type and no name in the headers', sent.sent && sent.sent.h['X-Lectern-Ext'] === 'docx' && !/Секрет/.test(JSON.stringify(sent.sent.h)) && sent.sent.n === 5, JSON.stringify(sent.sent));

  check('no script errors', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  console.log(failed ? '\n' + failed + ' check(s) failed' : '\nAll unit checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
