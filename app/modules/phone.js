'use strict';
/* Lectern — "From phone": files sent from a phone, no cable and no account.

   HOW IT WORKS (read this first)
     1. This screen asks Lectern's own server first, else PeerJS Cloud (a free public service) for a "mailbox" named  lectern-<6 digits>.
        PeerJS Cloud only passes the first few hundred bytes (the handshake). It never sees a file.
     2. The popup shows the 6 digits and a QR code with  <PHONE_URL>#<6 digits>.
     3. The phone opens that page (send/index.html), connects to the mailbox and says hello.
     4. A person at the screen presses "Allow". Only then the phone may send files.
     5. The files travel straight from the phone to this page (WebRTC data channel) in 60 KB pieces.
        Each finished file is put together and added to the file list like a file from "Add files".

   MESSAGES  (text = JSON, files = raw ArrayBuffer pieces; both go over one channel, in order)
     phone -> screen   {t:'hello', name, dev, sid}  the phone is here (name = typed by the person, dev = "Pixel 7 · Chrome · Android 14")
                       {t:'name', name}            the person typed or changed the name while the question is open
                       {t:'file', id, name, size}  a file starts;  then ArrayBuffer pieces;  then
                       {t:'end', id}               the file is complete
                       {t:'cancel', id}            the person took a file back
     screen -> phone   {t:'ok', max, exts, admin}  allowed; the limits the phone should respect; admin = it may stay connected
                       {t:'no'} / {t:'busy'} / {t:'bye'}
                       {t:'ack', id} / {t:'err', id, why}   a file arrived / was refused ('size' | 'type' | 'many' | 'full')

   SESSIONS: every phone that says hello is a session. Allow asks: "keep this phone connected?"
     - a "guest" (box not ticked) has one-time access: it ends when the window is closed or the phone leaves;
     - an "admin" (box ticked) stays when the window is closed: the phone keeps sending in the background while someone presents,
       a small mark in the header shows it, and the window can be opened again to see it, add another phone or disconnect it.
     The code stays alive as long as any admin phone is connected, so other phones can scan it too (their access is one-time).

   SAFETY: the code is random and lives only while the window is open or an admin phone is connected; nothing is accepted before "Allow";
   names are cleaned; only file types Lectern can open are taken; size limits per file and per visit.

   Needs internet on both devices. The phone page lives on the Vercel site, so the flash-drive copy works too (it only needs internet).
   The handshake servers (and the TURN helper) are listed in modules/net.js — nothing else knows about them.
   Loaded on demand with lib('phone') (see core.js). */

const PHONE_URL = 'https://lectern-wheat.vercel.app/send/';
const PHONE_MAX_BYTES = 500 * 1024 * 1024;       // per file
const PHONE_MAX_FILES = 40;                      // per visit of the popup
const PHONE_MAX_TOTAL = 1.5 * 1024 * 1024 * 1024;   // all files of one visit together: they are kept in memory
const PHONE = { server: 0, peer: null, code: '', view: '', sessions: [], token: 0, showQr: false };
// one session per phone: { conn, label, dev, sid, state: 'hello' | 'allowed', admin, ever, files: [], away: timer }

function phoneNewCode() {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(100000 + (n[0] % 900000));
}
const phoneSpaced = (code) => code.slice(0, 3) + ' ' + code.slice(3);

/* ----- Opening and closing ----- */
function phoneOpen() {
  $('phoneDlg').hidden = false;
  PHONE.showQr = false;
  if (PHONE.peer) phoneRefresh();                        // an admin phone keeps the code alive: just show what is going on
  else phoneStart();
}
// The window closes. Guests (one-time access) leave; an admin phone stays in the background, otherwise everything ends.
function phoneClose() {
  $('phoneDlg').hidden = true;
  PHONE.showQr = false;
  PHONE.sessions.filter((x) => !phoneStays(x)).forEach((x) => phoneDrop(x, true));
  if (!PHONE.sessions.length) phoneStop();
  phoneMark();
}
$('phoneDlg').addEventListener('pointerdown', (e) => { if (e.target === $('phoneDlg')) phoneClose(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('phoneDlg').hidden) { e.preventDefault(); e.stopImmediatePropagation(); phoneClose(); }
}, true);

const phoneStays = (x) => x.admin && x.state === 'allowed';     // does this phone outlive the window?

// Ends everything: tells every phone, closes the mailbox
function phoneStop() {
  PHONE.token++;
  PHONE.sessions.slice().forEach((x) => phoneDrop(x, true));
  try { if (PHONE.peer) PHONE.peer.destroy(); } catch (e) { /* already gone */ }
  PHONE.peer = null; PHONE.code = '';
  phoneMark();
}

// One phone leaves the list (and is told, unless it left by itself)
function phoneDrop(x, tell) {
  clearTimeout(x.away);
  try { if (tell && x.conn && x.conn.open) x.conn.send(JSON.stringify({ t: 'bye' })); } catch (e) { /* already gone */ }
  const conn = x.conn; x.conn = null;
  try { if (tell && conn) setTimeout(() => conn.close(), 300); } catch (e) { /* gone */ }
  PHONE.sessions = PHONE.sessions.filter((y) => y !== x);
}

// The small mark in the header while an admin phone is connected (and a way back into the window)
function phoneMark() {
  const live = PHONE.sessions.filter(phoneStays);
  let pill = document.getElementById('phoneMark');
  if (!live.length) { if (pill) pill.hidden = true; return; }
  if (!pill) {
    pill = h('button', 'link-pill phone-mark');
    pill.id = 'phoneMark'; pill.type = 'button';
    pill.append(h('i', 'dot'), h('span', 'lp-text'));
    pill.onclick = phoneOpen;
    const status = document.getElementById('status');
    status.parentNode.insertBefore(pill, status);
  }
  pill.hidden = false;
  const here = live.filter((x) => x.conn);
  pill.classList.toggle('off', !here.length);
  pill.querySelector('.lp-text').textContent = live.length === 1 ? (phoneWho(live[0]) + (here.length ? '' : ' (away)')) : live.length + ' phones';
  pill.title = 'Phones that stay connected: ' + live.map(phoneWho).join(', ') + '. Click to see them.';
}

/* ----- Getting a code ----- */
async function phoneStart() {
  phoneStop();
  const token = PHONE.token;
  if (!navigator.onLine) { logEvent('phone', 'offline'); return phoneShow('offline'); }
  phoneShow('starting');
  const order = await lecternAliveServers();            // Lectern's own server first (if it answers), then the public one
  if (token !== PHONE.token) return;
  let lastErr = null;
  for (let k = 0; k < order.length; k++) {
    const si = order[k];
    for (let i = 0; i < 6; i++) {                       // a code that is taken is replaced by another one
      const code = phoneNewCode();
      try {
        await phoneListen(code, token, si, k < order.length - 1 ? 7000 : 12000);
        if (token === PHONE.token) { PHONE.server = si; phoneShow('waiting'); }
        return;
      } catch (err) {
        if (token !== PHONE.token) return;
        if (err && err.type === 'unavailable-id') continue;
        lastErr = err;
        logEvent('phone', 'server ' + si + ' failed: ' + ((err && (err.type || err.message)) || '?'));
        break;                                          // this server is not reachable: the next one
      }
    }
  }
  phoneShow('error', lastErr);
}

function phoneListen(code, token, si, wait) {
  return new Promise((ok, fail) => {
    const peer = new peerjs.Peer('lectern-' + code, lecternPeerOptions(si));
    let opened = false;
    const giveUp = setTimeout(() => { if (!opened) { try { peer.destroy(); } catch (e) { /* fine */ } fail({ type: 'timeout' }); } }, wait);
    peer.on('open', () => {
      clearTimeout(giveUp);
      opened = true;
      if (token !== PHONE.token) { peer.destroy(); return ok(); }
      PHONE.peer = peer; PHONE.code = code;
      ok();
    });
    peer.on('connection', (conn) => phoneOnConnection(conn, token));
    peer.on('disconnected', () => { if (opened && token === PHONE.token) try { peer.reconnect(); } catch (e) { /* the service is away: the next message shows it */ } });
    peer.on('error', (err) => {
      clearTimeout(giveUp);
      if (!opened) { try { peer.destroy(); } catch (e) { /* fine */ } return fail(err); }
      console.warn('PeerJS:', err);
    });
  });
}

/* ----- A phone connects ----- */
const phoneClean = (t, max) => String(t || '').replace(/[^\p{L}\p{N} ._()·+-]/gu, '').trim().slice(0, max);
const phoneWho = (x) => x.label || x.dev || 'A phone';
function phoneSend(conn, obj) { try { conn.send(JSON.stringify(obj)); } catch (e) { /* the phone left */ } }

function phoneOnConnection(conn, token) {
  if (token !== PHONE.token) { conn.close(); return; }
  let x = null;                                          // the session, once the phone has said hello
  const wait = setTimeout(() => { if (!x) try { conn.close(); } catch (e) { /* gone */ } }, 20000);       // never said hello: dropped
  conn.on('data', (data) => {
    if (x) return phoneOnData(x, conn, data);
    let m = null; try { m = typeof data === 'string' ? JSON.parse(data) : null; } catch (e) { /* not a hello */ }
    if (!m || m.t !== 'hello') return;
    clearTimeout(wait);
    x = phoneHello(conn, m);
  });
  conn.on('close', () => { clearTimeout(wait); if (x) phoneLeft(x, conn); });
}

function phoneHello(conn, m) {
  const sid = String(m.sid || '').slice(0, 24);
  const label = phoneClean(m.name, 30), dev = phoneClean(m.dev, 60);
  if (PHONE.sessions.length >= 8 && !(sid && PHONE.sessions.some((y) => y.sid === sid))) { phoneSend(conn, { t: 'busy' }); setTimeout(() => { try { conn.close(); } catch (e) { /* gone */ } }, 300); return null; }     // not an endless list of phones
  // the same phone coming back after a drop (same sid): the old line is dead, the new one takes its place and nobody is asked again
  const back = sid && PHONE.sessions.find((y) => y.sid === sid);
  if (back) {
    clearTimeout(back.away);
    const old = back.conn; back.conn = conn; try { if (old && old !== conn) old.close(); } catch (e) { /* gone */ }
    back.label = label || back.label; back.dev = dev || back.dev;
    back.files = back.files.filter((f) => f.why !== 'The phone disconnected');
    logEvent('phone', 'the same phone came back');
    if (back.state === 'allowed') { phoneSend(conn, phoneOk(back)); phoneRefresh(); phoneMark(); }
    else phoneAsk();
    return back;
  }
  const x = { conn, label, dev, sid, state: 'hello', admin: false, ever: false, files: [], away: 0 };
  PHONE.sessions.push(x);
  phoneAsk();
  return x;
}

const phoneOk = (x) => ({ t: 'ok', max: PHONE_MAX_BYTES, exts: Object.keys(EXT_TO_KIND).concat(SUB_EXT), admin: !!x.admin });

// A question is waiting: the window opens by itself (it may have been closed while an admin phone works in the background)
function phoneAsk() {
  $('phoneDlg').hidden = false;
  phoneRefresh();
}

// The line of a phone dropped (the phone may come back by itself within a few minutes)
function phoneLeft(x, conn) {
  if (x.conn !== conn) return;                           // an older line, already replaced
  x.conn = null;
  x.files.forEach((f) => { if (f.state === 'receiving') { f.state = 'error'; f.why = 'The phone disconnected'; f.chunks = []; } });
  if (x.state !== 'allowed') phoneDrop(x, false);        // never allowed: gone
  else x.away = setTimeout(() => { phoneDrop(x, false); phoneRefresh(); phoneMark(); if (!PHONE.sessions.length && $('phoneDlg').hidden) phoneStop(); }, 5 * 60000);       // the person may have left the browser for a while
  phoneRefresh(); phoneMark();
}

function phoneOnData(x, conn, data) {
  if (conn !== x.conn) return;
  if (typeof data !== 'string') return phoneOnPiece(x, data);
  let msg;
  try { msg = JSON.parse(data); } catch (e) { return; }
  if (!msg || typeof msg !== 'object') return;
  if (msg.t === 'name') { x.label = phoneClean(msg.name, 30); phoneRefresh(); phoneMark(); }
  else if (x.state !== 'allowed') return;
  else if (msg.t === 'file') phoneOnFileStart(x, msg);
  else if (msg.t === 'end') phoneOnFileEnd(x, msg);
  else if (msg.t === 'cancel') {                          // the person took a file back on the phone
    const f = x.files.find((y) => y.id === String(msg.id) && y.state === 'receiving');
    if (f) { f.state = 'error'; f.why = 'Cancelled on the phone'; f.chunks = []; phoneRefresh(); }
  }
}

function phoneAllow(x, admin) {
  if (!x.conn) return;
  // the same phone that came back as a new one (its page was reloaded): the old, away entry with the same name and model is replaced
  for (const y of PHONE.sessions.slice()) {
    if (y !== x && !y.conn && y.state === 'allowed' && y.dev === x.dev && y.label === x.label) { x.files = y.files.concat(x.files); clearTimeout(y.away); PHONE.sessions = PHONE.sessions.filter((z) => z !== y); }
  }
  x.state = 'allowed'; x.ever = true; x.admin = !!admin;
  phoneSend(x.conn, phoneOk(x));
  PHONE.showQr = false;
  phoneRefresh(); phoneMark();
}

/* ----- Files arrive ----- */
const phoneCleanName = (n) => String(n || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_').slice(-120) || 'file';
const phoneUsed = () => PHONE.sessions.reduce((n, x) => n + x.files.reduce((m, f) => m + (f.state === 'receiving' || f.state === 'done' ? f.size : 0), 0), 0);     // received files live in memory until the page is reloaded

function phoneOnFileStart(x, msg) {
  const conn = x.conn;
  const name = phoneCleanName(msg.name), size = Number(msg.size), id = String(msg.id || '').slice(0, 20);
  const refuse = (why, text) => { phoneSend(conn, { t: 'err', id, why }); x.files.push({ id: '', name, state: 'error', why: text, size: 0, got: 0 }); phoneRefresh(); };
  if (x.files.filter((f) => f.id).length >= PHONE_MAX_FILES) return refuse('many', 'Too many files this time');
  if (!(size >= 0) || size > PHONE_MAX_BYTES) return refuse('size', 'Too big (the limit is ' + formatSize(PHONE_MAX_BYTES) + ')');
  const ext = getExt(name);
  if (!EXT_TO_KIND[ext] && !SUB_EXT.includes(ext)) return refuse('type', 'Lectern can’t open this type');
  if (phoneUsed() + size > PHONE_MAX_TOTAL) return refuse('full', 'The screen is full (' + formatSize(PHONE_MAX_TOTAL) + ' per visit)');
  x.files.forEach((f) => { if (f.state === 'receiving') f.state = 'error'; });                // a new file starts: an unfinished one is dropped
  x.files.push({ id, name, size, got: 0, chunks: [], state: 'receiving', why: '' });
  phoneRefresh();
}

function phoneOnPiece(x, data) {
  const f = x.files[x.files.length - 1];
  if (!f || f.state !== 'receiving' || !(data instanceof ArrayBuffer)) return;
  f.got += data.byteLength;
  if (f.got > f.size) {                                   // more than announced: stop this file
    f.state = 'error'; f.why = 'Something went wrong'; f.chunks = [];
    phoneSend(x.conn, { t: 'err', id: f.id, why: 'size' });
    return phoneRefresh();
  }
  f.chunks.push(data);
  phoneProgress(f);
}

function phoneOnFileEnd(x, msg) {
  const f = x.files.find((y) => y.id === String(msg.id) && y.state === 'receiving');
  if (!f) return;
  if (f.got !== f.size) { f.state = 'error'; f.why = 'The file did not arrive completely'; f.chunks = []; phoneSend(x.conn, { t: 'err', id: f.id, why: 'size' }); return phoneRefresh(); }
  const file = new File(f.chunks, f.name, { lastModified: Date.now() });
  file._mem = true;                                       // already in memory
  f.chunks = [];
  const before = state.files.length;
  addFiles([file], false);
  const made = state.files.find((e) => e.file === file);
  if (made) made.src = 'phone';                           // (the problem log says where a slow file came from)
  f.state = 'done';
  f.dup = state.files.length === before;                  // the same file was already in the list
  phoneSend(x.conn, { t: 'ack', id: f.id });
  phoneRefresh();
}

/* ----- What the window shows ----- */
// Chooses the view: a question first, then the list of phones, otherwise the code
function phoneRefresh() {
  if ($('phoneDlg').hidden) return;
  if (PHONE.sessions.some((x) => x.state === 'hello')) return phoneShow('approve');
  if (PHONE.sessions.length && !PHONE.showQr) return phoneShow('connected');
  phoneShow('waiting');
}

function phoneShow(view, err) {
  PHONE.view = view;
  const box = h('div', 'phone-box');
  box.appendChild(h('h2', 'modal-title', 'From phone'));
  const actions = h('div', 'modal-actions');
  const close = h('button', 'btn', 'Close');
  close.type = 'button'; close.title = view === 'approve' ? 'Close and don’t allow this phone' : 'Close this window (Esc)';
  close.onclick = phoneClose;
  actions.appendChild(close);

  if (view === 'offline') {
    box.appendChild(stateNode('No internet', 'Sending from a phone needs internet on this screen and on the phone. Connect and try again.', { icon: 'i-phone' }));
    actions.appendChild(phoneButton('Try again', 'Check the connection again', phoneStart, true));
  } else if (view === 'starting') {
    box.appendChild(stateNode('Getting a code…', '', { spinner: true }));
  } else if (view === 'waiting') {
    box.appendChild(phoneQr());
    box.appendChild(h('div', 'ph-code', phoneSpaced(PHONE.code)));
    const how = h('p', 'ph-sub');
    how.append('Scan the code with the phone camera, or open ', h('b', '', PHONE_URL.replace(/^https:\/\//, '').replace(/\/$/, '')), ' and type the number.');
    box.appendChild(how);
    if (PHONE.sessions.length) {
      box.appendChild(h('p', 'ph-sub', 'Another phone gets one-time access: it ends when this window is closed.'));
      actions.appendChild(phoneButton('Back to the list', 'Show the connected phones', () => { PHONE.showQr = false; phoneRefresh(); }));
    }
  } else if (view === 'approve') {
    const x = PHONE.sessions.find((y) => y.state === 'hello');
    box.appendChild(stateNode(phoneWho(x) + ' wants to send files', 'Allow it only if it is your phone.', { icon: 'i-phone' }));
    const details = h('p', 'ph-sub ph-details');
    if (x.dev) details.append(h('b', null, x.dev), document.createElement('br'));      // the model, browser and system: so it is clear who is asking
    details.append('The number on the phone is ' + phoneSpaced(PHONE.code) + '.');
    box.appendChild(details);
    const keep = h('label', 'ch-check ph-keep');
    const tick = h('input'); tick.type = 'checkbox'; tick.id = 'phoneKeep';
    keep.append(tick, h('span', 'ch-box-mark'), h('span', null, 'Keep this phone connected: it can send more files later, while the class goes on'));
    keep.title = 'Without this, the phone is let go when this window is closed. Others can still scan the code, with one-time access.';
    box.appendChild(keep);
    const waiting = PHONE.sessions.filter((y) => y.state === 'hello').length - 1;
    if (waiting > 0) box.appendChild(h('p', 'ph-sub', waiting + (waiting === 1 ? ' more phone is' : ' more phones are') + ' waiting.'));
    actions.appendChild(phoneButton('Allow', 'Let this phone send files', () => phoneAllow(x, tick.checked), true));
  } else if (view === 'connected') {
    box.appendChild(phoneList());
    actions.appendChild(phoneButton('Add another phone', 'Show the code for another phone (one-time access)', () => { PHONE.showQr = true; phoneRefresh(); }));
  } else if (view === 'error') {
    const text = err && err.type === 'timeout' ? 'The connection service did not answer. Check the internet and try again.' : 'Could not get a code. Check the internet and try again.';
    box.appendChild(stateNode('Could not start', text, { icon: 'i-phone' }));
    actions.appendChild(phoneButton('Try again', 'Get a new code', phoneStart, true));
  }
  box.appendChild(actions);
  $('phoneBody').replaceChildren(box);
}

function phoneButton(label, tip, fn, primary) {
  const b = h('button', 'btn' + (primary ? ' btn-primary' : ''), label);
  b.type = 'button'; b.title = tip; b.onclick = fn;
  return b;
}

function phoneQr() {
  const wrap = h('div', 'ph-qr');
  wrap.setAttribute('aria-label', 'QR code for ' + PHONE_URL);
  const qr = qrcode(0, 'M');
  qr.addData(PHONE_URL + '#' + PHONE.code + (PHONE.server ? '.' + PHONE.server : ''));     // ".1" = the phone must use the second server
  qr.make();
  const n = qr.getModuleCount(), quiet = 2;
  let path = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += 'M' + (x + quiet) + ' ' + (y + quiet) + 'h1v1h-1z';
  const size = n + quiet * 2;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const bg = document.createElementNS(NS, 'rect');
  bg.setAttribute('width', size); bg.setAttribute('height', size); bg.setAttribute('fill', '#fff');
  const dots = document.createElementNS(NS, 'path');
  dots.setAttribute('d', path); dots.setAttribute('fill', '#000');
  svg.append(bg, dots);
  wrap.appendChild(svg);
  return wrap;
}

// Every allowed phone with its files
function phoneList() {
  const wrap = h('div', 'ph-list');
  for (const x of PHONE.sessions.filter((y) => y.state === 'allowed')) {
    const head = h('div', 'ph-head');
    head.appendChild(h('span', 'ph-dot' + (x.conn ? '' : ' off')));
    const who = h('div', 'ph-who');
    who.appendChild(h('div', 'ph-name-line', phoneWho(x) + (x.conn ? ' connected' : ' disconnected')));
    const more = [x.label ? x.dev : '', x.admin ? 'stays connected' : 'one-time access'].filter(Boolean).join('  ·  ');
    who.appendChild(h('div', 'ph-dev', more));
    head.appendChild(who);
    if (x.admin) {
      const off = h('button', 'btn q-clear-btn', 'Disconnect');
      off.type = 'button'; off.title = 'Let this phone go (it can scan again later)';
      off.onclick = () => { phoneDrop(x, true); if (!PHONE.sessions.length && !PHONE.peer) return; phoneRefresh(); phoneMark(); };
      head.appendChild(off);
    }
    wrap.appendChild(head);
    if (!x.files.length) wrap.appendChild(h('p', 'ph-sub', 'Choose files on the phone. They will appear here and in the list.'));
    for (const f of x.files) {
      const row = h('div', 'ph-row');
      row.appendChild(h('span', 'ph-name', f.name));
      const note = f.state === 'done' ? (f.dup ? 'Already in the list' : 'Added') : f.state === 'error' ? f.why : '';
      if (f.state === 'receiving') {
        const bar = h('span', 'ph-bar'); bar.appendChild(h('i'));
        row.appendChild(bar);
        f.bar = bar.firstChild;
        phoneProgress(f);
      } else row.appendChild(h('span', 'ph-note' + (f.state === 'error' ? ' bad' : ''), note));
      wrap.appendChild(row);
    }
  }
  if (PHONE.sessions.some((x) => x.files.some((f) => f.state === 'done'))) wrap.appendChild(h('p', 'ph-sub', 'Files stay in Lectern until the page is reloaded.'));
  return wrap;
}

function phoneProgress(f) {
  if (f.bar && f.size) f.bar.style.width = Math.min(100, (f.got / f.size) * 100) + '%';
}
