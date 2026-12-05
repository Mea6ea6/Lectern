#!/usr/bin/env node
/* Checks the presenter view with two real windows: the presentation window and the companion (the panel with the buttons).
     node tests/presenter.js      (needs playwright and Chromium, like run.js)
   It walks the path that went wrong before: a document -> a video -> a song -> a document again, takes a file out of the queue,
   and after every step checks that the panel keeps the same order and does not lose its preview or its buttons. */
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), fixtures = path.join(__dirname, 'fixtures');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0].split('#')[0]).replace(/^\/$/, '/Lectern.html'));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
let failed = 0;
const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok || !note ? '' : '   ' + note)); };

(async () => {
  const { chromium } = require('playwright');
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('fv-companion-help-off', '1'); } catch (e) { /* no storage */ } });
  const errors = [];
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push('presenter: ' + e.message));
  await p.goto('http://localhost:' + server.address().port + '/Lectern.html');
  await p.setInputFiles('#pickFolder', fixtures);
  await p.waitForFunction(() => state.files && state.files.length > 5);
  const wait = (w, ms) => w.waitForTimeout(ms);
  await p.evaluate(() => {
    for (const n of ['page.pdf', 'v1.webm', 'tone.mp3', 'shapes-smartart.pptx']) queueToggle(state.files.find((e) => e.name === n));
    openViewer(state.files.find((e) => e.name === 'page.pdf'));
  });
  await wait(p, 2500);
  const popup = p.waitForEvent('popup');
  await p.evaluate(() => presenterStart());
  const q = await popup; q.on('pageerror', (e) => errors.push('companion: ' + e.message));
  await q.setViewportSize({ width: 1100, height: 760 }); await wait(q, 800);
  await q.setInputFiles('#pickFolder', fixtures);                      // the companion needs a file of its own to be in a viewer
  await q.waitForFunction(() => state.files && state.files.length > 5);
  await q.evaluate(() => openViewer(state.files.find((e) => e.name === 'notes.txt')));
  await q.waitForFunction(() => document.getElementById('pv') && !document.getElementById('pv').classList.contains('idle'), null, { timeout: 15000 }).catch(() => {});

  const view = () => q.evaluate(() => {
    const pv = document.getElementById('pv'), live = pv.querySelector('.pv-live'), shown = (s) => { const e = pv.querySelector(s); return !!e && e.offsetParent !== null; };
    return {
      idle: pv.classList.contains('idle'), media: pv.classList.contains('is-media'), noNotes: pv.classList.contains('no-notes'),
      title: document.getElementById('pvTitle').textContent,
      order: [...live.children].map((e) => e.id || e.className.split(' ')[0]).join(','),
      preview: !!document.getElementById('pvNow').firstElementChild, docBar: shown('.pv-doc'), mediaBar: shown('.pv-media'), strip: shown('#pvStrip'),
      notes: shown('.pv-notes-block'), slides: document.querySelectorAll('#pvStrip .pv-tile').length, files: [...document.querySelectorAll('#pvStrip .pv-file')].map((e) => e.textContent.trim().replace(/\s+/g, ' ')),
    };
  });
  const pauseMedia = () => p.evaluate(() => { const d = V.driver; if (d && d.isMedia && d.el && d.el.pause) d.el.pause(); });
  const ORDER = 'pvNow,pv-ctl,pv-ctl,pvStrip,pvNotesBlock';

  let v = await view();
  check('A document: the panel is up, in the fixed order', !v.idle && v.order === ORDER, JSON.stringify(v));
  check('A document: page buttons, no player, slides in the strip, no notes block', v.docBar && !v.mediaBar && v.slides > 0 && !v.notes && v.noNotes, JSON.stringify(v));
  check('A document: the other files of the queue are in the same row', v.files.length >= 3, JSON.stringify(v.files));

  const openFromStrip = async (name) => {
    await q.locator('.pv-file:not(.current) .pv-fbtn', { hasText: name }).first().click();
    await wait(q, 1200); await pauseMedia(); await wait(q, 600);
    return view();
  };
  v = await openFromStrip('v1');
  check('Video: the right file opened', /v1/.test(v.title) && await p.evaluate(() => V.entry.name) === 'v1.webm', v.title);
  check('Video: the player instead of the page buttons, same order, preview kept', v.media && v.mediaBar && !v.docBar && v.order === ORDER && v.preview && !v.notes, JSON.stringify(v));
  check('Video: the files of the queue stay in the row', v.files.length >= 3, JSON.stringify(v.files));

  v = await openFromStrip('tone');
  check('Song: the right file opened', /tone/.test(v.title) && await p.evaluate(() => V.entry.name) === 'tone.mp3', v.title);
  check('Song: the preview does not disappear when the kind of media changes', v.preview && v.media && v.mediaBar && v.order === ORDER, JSON.stringify(v));

  await q.locator('.pv-file:has-text("shapes") .pv-fx').evaluate((e) => e.click());   // the cross shows only on hover; the click itself is what is checked
  await wait(q, 900); await pauseMedia();
  v = await view();
  check('Cross on a file: it leaves the queue', !v.files.some((f) => /shapes/.test(f)) && v.files.length >= 2, JSON.stringify(v.files));

  v = await openFromStrip('page');
  check('Back to a document: page buttons and slides again, the panel never went empty', !v.idle && !v.media && v.docBar && v.slides > 0 && v.order === ORDER && v.preview, JSON.stringify(v));

  check('No script errors in either window', errors.length === 0, errors.join(' | '));
  await browser.close(); server.close();
  console.log('\n' + (failed ? failed + ' problem(s)' : 'All presenter checks passed'));
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
