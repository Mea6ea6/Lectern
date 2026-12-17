#!/usr/bin/env node
/* "From phone", end to end:  node tests/phone.js
   Two pages in one browser: the screen (Lectern.html) and the phone (send/index.html). A local PeerJS server stands in for PeerJS Cloud.
   Needs:  npm install peer  (any folder that is in NODE_PATH)  +  playwright and Chromium like run.js. Without `peer` the test says so and stops. */
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
let PeerServer; try { ({ PeerServer } = require('peer')); } catch (e) { console.log('tests/phone.js skipped: the "peer" package is not installed (npm install peer)'); process.exit(0); }
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
const web = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]).replace(/^\/$/, '/Lectern.html');
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let failed = 0;
const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (note ? '   ' + note : '')); };
const sha = (buf) => crypto.createHash('sha1').update(buf).digest('hex');
(async () => {
  const peerServer = PeerServer({ port: 9187, path: '/', host: '0.0.0.0' });
  await new Promise((ok) => web.listen(0, ok));
  const base = 'http://localhost:' + web.address().port;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lectern-phone-'));
  const files = {
    pdf: path.join(root, 'tests/fixtures/page.pdf'),
    docx: path.join(root, 'tests/fixtures/charts-shapes.docx'),
    big: path.join(tmp, 'big-video.mp4'),
    bad: path.join(tmp, 'program.exe'),
    huge: path.join(tmp, 'huge-video.mp4'),
    dropme: path.join(tmp, 'cancel-me.pdf'),
    mid: path.join(tmp, 'dropped-line.mp4'),
  };
  if (!fs.existsSync(files.docx)) files.docx = fs.readdirSync(path.join(root, 'tests/fixtures')).map((n) => path.join(root, 'tests/fixtures', n)).find((n) => n.endsWith('.docx'));
  fs.writeFileSync(files.big, crypto.randomBytes(25 * 1024 * 1024));
  fs.writeFileSync(files.bad, 'MZ not a lesson');
  fs.writeFileSync(files.huge, crypto.randomBytes(60 * 1024 * 1024));
  fs.writeFileSync(files.mid, crypto.randomBytes(40 * 1024 * 1024));
  fs.copyFileSync(files.pdf, files.dropme);
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('lecternPeer', JSON.stringify({ host: 'localhost', port: 9187, path: '/' })); } catch (e) { /* fine */ } });
  const board = await ctx.newPage();
  const phone = await ctx.newPage(); await phone.setViewportSize({ width: 390, height: 780 });
  const errs = [];
  board.on('pageerror', (e) => errs.push('board: ' + e.message)); phone.on('pageerror', (e) => errs.push('phone: ' + e.message));
  const shots = process.env.SHOTS;
  const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png') }); };
  try {
    await board.goto(base + '/Lectern.html'); await board.waitForTimeout(600);
    await board.click('#btnPhone2');   // the empty start screen
    await board.waitForSelector('.ph-code', { timeout: 15000 }).catch(async (e) => { console.log('popup:', JSON.stringify(await board.evaluate(() => { const m = document.getElementById('phoneDlg'), c = document.querySelector('.ph-code'), r = c.getBoundingClientRect(), cs = getComputedStyle(m); return { hidden: m.hidden, cls: m.className, vis: cs.visibility, op: cs.opacity, disp: cs.display, w: r.width, h: r.height }; }))); throw e; });
    const code = (await board.textContent('.ph-code')).replace(/\D/g, '');
    check('the screen shows a 6-digit code and a QR code', /^\d{6}$/.test(code) && !!(await board.$('.ph-qr svg path')));
    await shot(board, 'board-1-waiting');

    await phone.goto(base + '/send/'); await phone.waitForTimeout(300);
    check('the phone page asks for the number when opened without a link', await phone.evaluate(() => document.body.dataset.s) === 'code');
    await shot(phone, 'phone-1-code');
    await phone.fill('#codeIn', '000000'); await phone.click('#codeGo');
    await phone.waitForFunction(() => document.body.dataset.s === 'notfound', null, { timeout: 15000 });
    check('a wrong number says "Number not found"', true);
    await shot(phone, 'phone-2-notfound');

    await phone.goto(base + '/send/#' + code);
    await board.waitForSelector('text=wants to send files', { timeout: 15000 });
    check('the screen asks before anything is accepted', true);
    await shot(board, 'board-2-approve');
    await shot(phone, 'phone-3-waiting');
    await board.click('.phone-dialog .btn-primary');
    await phone.waitForFunction(() => document.body.dataset.s === 'ready', null, { timeout: 15000 });
    check('after "Allow" the phone can choose files', true);
    await shot(phone, 'phone-4-ready');

    await phone.setInputFiles('#inDocs', [files.pdf, files.docx, files.bad, files.big]);
    await phone.waitForFunction(() => [...document.querySelectorAll('#list li .st')].length === 4 && [...document.querySelectorAll('#list li .st')].every((s) => /Sent|Can|Too|Not/.test(s.textContent)), null, { timeout: 90000 });
    const answers = await phone.evaluate(() => [...document.querySelectorAll('#list li')].map((li) => li.querySelector('.nm').textContent + ': ' + li.querySelector('.st').textContent));
    console.log('       phone says:', answers.join(' | '));
    await shot(phone, 'phone-5-sent');
    await board.waitForTimeout(500);
    await shot(board, 'board-3-received');

    const got = await board.evaluate(() => state.files.map((e) => e.name));
    check('pdf, docx and the big video are in the list', ['page.pdf', path.basename(files.docx), 'big-video.mp4'].every((n) => got.includes(n)), got.join(', '));
    check('a type Lectern can’t open is refused', !got.includes('program.exe') && answers.some((a) => a.startsWith('program.exe') && /open/.test(a)));
    for (const [n, f] of [['page.pdf', files.pdf], ['big-video.mp4', files.big]]) {
      const hash = await board.evaluate(async (name) => { const e = state.files.find((x) => x.name === name); const b = new Uint8Array(await e.file.arrayBuffer()); const d = await crypto.subtle.digest('SHA-1', b); return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join(''); }, n);
      check(n + ' arrived byte for byte', hash === sha(fs.readFileSync(f)));
    }
    // a waiting file can be taken back, and so can one that is on its way
    await phone.evaluate(() => document.getElementById('list').replaceChildren());      // start with an empty list
    await phone.setInputFiles('#inDocs', [files.huge, files.dropme]);
    await phone.waitForFunction(() => document.querySelectorAll('#list li').length === 2, null, { timeout: 60000 });
    await phone.locator('#list li', { hasText: 'cancel-me.pdf' }).locator('.x').click();
    check('a waiting file shows "Cancelled"', /Cancelled/.test(await phone.locator('#list li', { hasText: 'cancel-me.pdf' }).locator('.st').textContent()));
    await phone.waitForFunction(() => { const li = [...document.querySelectorAll('#list li')].find((l) => l.textContent.includes('huge-video')); return li && /^[1-9]\d?%$/.test(li.querySelector('.st').textContent); }, null, { timeout: 60000 });
    await phone.locator('#list li', { hasText: 'huge-video.mp4' }).locator('.x').click();
    check('a file on its way can be stopped', /Cancelled/.test(await phone.locator('#list li', { hasText: 'huge-video.mp4' }).locator('.st').textContent()));
    await board.waitForFunction(() => document.body.innerText.includes('Cancelled on the phone'), null, { timeout: 15000 });
    const afterCancel = await board.evaluate(() => state.files.map((e) => e.name));
    check('neither cancelled file reached the screen, and the screen says so', !afterCancel.includes('cancel-me.pdf') && !afterCancel.includes('huge-video.mp4'));

    // the line drops while a file is being sent: the phone reconnects by itself, the screen does not ask Allow again, the file arrives whole
    await phone.setInputFiles('#inDocs', [files.mid]);
    await phone.waitForFunction(() => { const li = [...document.querySelectorAll('#list li')].find((l) => l.textContent.includes('dropped-line')); return li && /^(?:[1-9]|[1-4]\d)%$/.test(li.querySelector('.st').textContent); }, null, { timeout: 60000 });
    await board.evaluate(() => PHONE.sessions[0].conn.close());
    await phone.waitForFunction(() => { const li = [...document.querySelectorAll('#list li')].find((l) => l.textContent.includes('dropped-line')); return li && /Sent/.test(li.querySelector('.st').textContent); }, null, { timeout: 90000 });
    check('after a dropped line the phone reconnects and finishes the file', true);
    check('the screen did not ask "Allow" again', !(await board.evaluate(() => document.body.innerText.includes('wants to send files'))));
    const hashMid = await board.evaluate(async () => { const e = state.files.find((x) => x.name === 'dropped-line.mp4'); const b = new Uint8Array(await e.file.arrayBuffer()); const d = await crypto.subtle.digest('SHA-1', b); return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join(''); });
    check('the resent file arrived byte for byte', hashMid === sha(fs.readFileSync(files.mid)));
    // drag and drop onto the phone page (a computer)
    const pdfB64 = fs.readFileSync(files.pdf).toString('base64');
    await phone.evaluate((b64) => { const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'dropped-here.pdf', { type: 'application/pdf' })); document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, pdfB64);
    await phone.waitForFunction(() => { const li = [...document.querySelectorAll('#list li')].find((l) => l.textContent.includes('dropped-here')); return li && /Sent/.test(li.querySelector('.st').textContent); }, null, { timeout: 30000 });
    check('a file dropped on the page is sent', await board.evaluate(() => state.files.some((e) => e.name === 'dropped-here.pdf')));
    // the phone keeps its own log
    const plog = await phone.evaluate(() => localStorage.getItem('lecternSendLog') || '');
    check('the phone log knows about the connection, the drop and the sent files', /"k":"connected"/.test(plog) && /line-lost/.test(plog) && /"k":"sent"/.test(plog) && !/dropped-line|huge-video|cancel-me/.test(plog));
    // a second phone while the first is connected: it is asked about too, and gets one-time access
    const phone2 = await ctx.newPage(); await phone2.setViewportSize({ width: 390, height: 780 });
    await phone2.goto(base + '/send/#' + code);
    await board.waitForSelector('text=wants to send files', { timeout: 15000 });
    check('a second phone is asked about too, and the question says which phone it is', /A phone|Pixel|Chrome|Chromium|Linux|Headless/i.test(await board.textContent('.phone-box')));
    check('the question has a "keep connected" box, off by default', await board.evaluate(() => document.getElementById('phoneKeep') && !document.getElementById('phoneKeep').checked));
    await board.click('.phone-dialog .btn-primary');
    await phone2.waitForFunction(() => document.body.dataset.s === 'ready', null, { timeout: 15000 });
    check('the second phone (one-time) can send', /One-time/i.test(await phone2.evaluate(() => (document.getElementById('stay') || {}).textContent || '')));
    // closing the popup lets one-time phones go
    await board.keyboard.press('Escape');
    await phone.waitForFunction(() => document.body.dataset.s === 'closed', null, { timeout: 15000 });
    await phone2.waitForFunction(() => document.body.dataset.s === 'closed', null, { timeout: 15000 });
    check('closing the window disconnects one-time phones', true);
    await phone2.close();
    await shot(phone, 'phone-6-closed');
    // refuse
    await board.click('#btnPhone');
    await board.waitForSelector('.ph-code'); const code2 = (await board.textContent('.ph-code')).replace(/\D/g, '');
    check('a new session gets a new code', code2 !== code);
    await phone.goto(base + '/send/#' + code2);
    await board.waitForSelector('text=wants to send files');
    await board.click('.phone-dialog .btn:not(.btn-primary)');
    await phone.waitForFunction(() => ['denied', 'closed'].includes(document.body.dataset.s), null, { timeout: 15000 });
    check('"Close" instead of "Allow" keeps the phone out', true, await phone.evaluate(() => document.body.dataset.s));
    // an admin phone stays when the window is closed and keeps sending in the background
    await board.click('#btnPhone');
    await board.waitForSelector('.ph-code'); const code5 = (await board.textContent('.ph-code')).replace(/\D/g, '');
    const phone5 = await ctx.newPage(); await phone5.setViewportSize({ width: 390, height: 780 });
    await phone5.goto(base + '/send/#' + code5);
    await board.waitForSelector('text=wants to send files', { timeout: 15000 });
    await phone5.fill('#nameIn', 'Igor test phone');
    await board.waitForSelector('text=Igor test phone wants to send files', { timeout: 10000 });
    check('the name typed on the phone shows up on the screen at once', true);
    await shot(board, 'board-6-admin-approve');
    await board.click('.ph-keep'); await board.click('.phone-dialog .btn-primary');
    await phone5.waitForFunction(() => document.body.dataset.s === 'ready', null, { timeout: 15000 });
    check('an admin phone is told it stays connected', /stays connected/i.test(await phone5.evaluate(() => (document.getElementById('stay') || {}).textContent || '')));
    await board.keyboard.press('Escape');
    await board.waitForTimeout(800);
    check('an admin phone stays after the window is closed (and the header shows it)', await phone5.evaluate(() => document.body.dataset.s) === 'ready' && await board.evaluate(() => { const m = document.getElementById('phoneMark'); return !!m && !m.hidden && /Igor test phone/.test(m.textContent); }));
    await phone5.setInputFiles('#inDocs', [files.pdf]);
    await phone5.waitForFunction(() => /Sent/.test((document.querySelector('#list li .st') || {}).textContent || ''), null, { timeout: 30000 });
    check('the admin phone sends a file while the window is closed', true);
    // the phone page is reloaded (a phone may do it when the person comes back to the browser): still the same phone, nobody is asked
    await phone5.reload();
    await phone5.waitForFunction(() => document.body.dataset.s === 'ready', null, { timeout: 20000 }).catch(async (e) => { console.log('STATE', await phone5.evaluate(() => document.body.dataset.s + ' ' + location.href + ' ' + document.body.innerText.slice(0, 200)), await board.evaluate(() => JSON.stringify(PHONE.sessions.map((x) => [x.state, !!x.conn, x.sid])))); throw e; });
    await board.click('#phoneMark'); await board.waitForSelector('.ph-list');
    check('a reloaded phone page comes back as the same phone (one entry, no new question)', await board.evaluate(() => PHONE.sessions.length === 1 && !document.getElementById('phoneKeep')));
    await board.keyboard.press('Escape');
    // the mark reopens the list; another phone is a guest while the admin stays
    await board.click('#phoneMark');
    await board.waitForSelector('.ph-list');
    await shot(board, 'board-7-admin-list');
    check('the mark opens the list of phones', /Igor test phone/.test(await board.textContent('.ph-list')));
    await board.click('text=Add another phone');
    await board.waitForSelector('.ph-code');
    const code5b = (await board.textContent('.ph-code')).replace(/\D/g, '');
    check('the code stays the same while an admin phone is connected', code5b === code5);
    await board.keyboard.press('Escape');
    await board.click('#phoneMark'); await board.click('.ph-list .q-clear-btn');
    await phone5.waitForFunction(() => document.body.dataset.s === 'closed', null, { timeout: 15000 });
    check('"Disconnect" lets the admin phone go', true);
    await board.keyboard.press('Escape').catch(() => {});

    // the screen opened from a flash drive (file://) must work the same
    const flash = await ctx.newPage();
    await flash.goto('file://' + path.join(root, 'Lectern.html')); await flash.waitForTimeout(600);
    await flash.click('#btnPhone2');
    await flash.waitForSelector('.ph-code', { timeout: 15000 });
    const code3 = (await flash.textContent('.ph-code')).replace(/\D/g, '');
    const phone3 = await ctx.newPage(); await phone3.setViewportSize({ width: 390, height: 780 });
    await phone3.goto(base + '/send/#' + code3);
    await flash.waitForSelector('text=wants to send files', { timeout: 15000 });
    await flash.click('.phone-dialog .btn-primary');
    await phone3.waitForFunction(() => document.body.dataset.s === 'ready', null, { timeout: 15000 });
    await phone3.setInputFiles('#inDocs', [files.pdf]);
    await phone3.waitForFunction(() => /Sent/.test((document.querySelector('#list li .st') || {}).textContent || ''), null, { timeout: 30000 });
    check('the screen opened from a flash drive (file://) receives a file too', await flash.evaluate(() => state.files.some((e) => e.name === 'page.pdf')));

    // Lectern's own server is down: the screen and the phone both move on to the public one
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx2.addInitScript(() => { try { localStorage.setItem('lecternPeer', JSON.stringify([{ host: 'localhost', port: 9, path: '/' }, { host: 'localhost', port: 9187, path: '/' }])); } catch (e) { /* fine */ } });
    const board4 = await ctx2.newPage(), phone4 = await ctx2.newPage();
    board4.on('pageerror', (e) => errs.push('board4: ' + e.message)); phone4.on('pageerror', (e) => errs.push('phone4: ' + e.message));
    await board4.goto(base + '/Lectern.html'); await board4.waitForTimeout(600);
    await board4.click('#btnPhone2');
    await board4.waitForSelector('.ph-code', { timeout: 20000 });
    const code4 = (await board4.textContent('.ph-code')).replace(/\D/g, '');
    check('the first server is dead: the screen still gets a code (from the second)', /^\d{6}$/.test(code4) && await board4.evaluate(() => PHONE.server) === 1);
    // a phone that types the number has to find the right server by itself
    await phone4.goto(base + '/send/'); await phone4.waitForTimeout(300);
    await phone4.fill('#codeIn', code4); await phone4.click('#codeGo');
    await board4.waitForSelector('text=wants to send files', { timeout: 30000 });
    check('a typed number finds the screen on the second server', true);
    await board4.waitForTimeout(11000);                       // longer than the short wait: allowing late must still work
    await board4.click('.phone-dialog .btn-primary');
    await phone4.waitForFunction(() => document.body.dataset.s === 'ready', null, { timeout: 15000 });
    check('allowing late (after the short wait) still connects', true);
    // the QR link names the server
    const qrHash = await board4.evaluate(() => PHONE_URL + '#' + PHONE.code + (PHONE.server ? '.' + PHONE.server : ''));
    check('the QR link carries the server number', /#\d{6}\.1$/.test(qrHash), qrHash.slice(-9));
  } catch (e) { check('test run', false, e.message.split('\n')[0] + ' @ ' + (e.stack.split('\n').find((l) => l.includes('phone.js')) || '').trim()); }
  check('no script errors', !errs.length, errs.join(' | '));
  await browser.close(); try { peerServer.close(); } catch (e) { /* fine */ } web.close();
  console.log(failed ? '\n' + failed + ' check(s) failed' : '\nAll phone checks passed');
  process.exit(failed ? 1 : 0);
})();
