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
     phone -> screen   {t:'hello', name}           the phone is here
                       {t:'file', id, name, size}  a file starts;  then ArrayBuffer pieces;  then
                       {t:'end', id}               the file is complete
     screen -> phone   {t:'ok', max, exts}         allowed; the limits the phone should respect
                       {t:'no'} / {t:'busy'} / {t:'bye'}
                       {t:'ack', id} / {t:'err', id, why}   a file arrived / was refused ('size' | 'type' | 'many')

   SAFETY: the code is random and lives only while this popup is open; one phone at a time; nothing is accepted before "Allow";
   names are cleaned; only file types Lectern can open are taken; size limit per file.

   Needs internet on both devices. The phone page lives on the Vercel site, so the flash-drive copy works too (it only needs internet).
   The handshake servers (and the TURN helper) are listed in modules/net.js — nothing else knows about them.
   Loaded on demand with lib('phone') (see core.js). */

const PHONE_URL = 'https://lectern-wheat.vercel.app/send/';
const PHONE_MAX_BYTES = 500 * 1024 * 1024;       // per file
const PHONE_MAX_FILES = 40;                      // per visit of the popup
const PHONE_MAX_TOTAL = 1.5 * 1024 * 1024 * 1024;   // all files of one visit together: they are kept in memory
const PHONE = { server: 0, peer: null, conn: null, code: '', view: '', files: [], phoneName: '', helloTimer: 0, openTimer: 0, token: 0 };

function phoneNewCode() {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(100000 + (n[0] % 900000));
}
const phoneSpaced = (code) => code.slice(0, 3) + ' ' + code.slice(3);

/* ----- Opening and closing ----- */
function phoneOpen() {
  $('phoneDlg').hidden = false;
  phoneStart();
}
function phoneClose() {
  phoneStop();
  $('phoneDlg').hidden = true;
}
$('phoneDlg').addEventListener('pointerdown', (e) => { if (e.target === $('phoneDlg')) phoneClose(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('phoneDlg').hidden) { e.preventDefault(); e.stopImmediatePropagation(); phoneClose(); }
}, true);

// Ends the session: tells the phone, closes the mailbox
function phoneStop() {
  PHONE.token++;
  clearTimeout(PHONE.helloTimer); clearTimeout(PHONE.openTimer);
  try { if (PHONE.conn && PHONE.conn.open) PHONE.conn.send(JSON.stringify({ t: 'bye' })); } catch (e) { /* already gone */ }
  try { if (PHONE.peer) PHONE.peer.destroy(); } catch (e) { /* already gone */ }
  PHONE.peer = PHONE.conn = null;
  PHONE.files = [];
  PHONE.phoneName = ''; PHONE.sid = ''; PHONE.phoneEver = false;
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
function phoneOnConnection(conn, token) {
  if (token !== PHONE.token) { conn.close(); return; }
  if (PHONE.conn) {                                      // one phone at a time … except the same phone coming back after a drop (same sid): the old line is dead, this one replaces it
    conn.on('data', (data) => {
      let m = null; try { m = typeof data === 'string' ? JSON.parse(data) : null; } catch (e) { /* not a hello */ }
      if (!m || m.t !== 'hello') return;
      if (m.sid && m.sid === PHONE.sid && PHONE.allowed) {
        const old = PHONE.conn; PHONE.conn = null; try { old.close(); } catch (e) { /* gone */ }
        logEvent('phone', 'the same phone came back');
        phoneOnConnection(conn, token); phoneOnData(conn, data);
      } else { try { conn.send(JSON.stringify({ t: 'busy' })); } catch (e) { /* fine */ } setTimeout(() => conn.close(), 400); }
    });
    return;
  }
  PHONE.conn = conn;
  PHONE.allowed = false;
  clearTimeout(PHONE.helloTimer);
  PHONE.helloTimer = setTimeout(() => { if (PHONE.conn === conn && !PHONE.allowed) phoneStart(); }, 20000);   // it never said hello: back to waiting
  conn.on('data', (data) => phoneOnData(conn, data));
  conn.on('close', () => {
    if (PHONE.conn !== conn) return;
    const had = PHONE.files.length;
    PHONE.conn = null;
    PHONE.files.forEach((f) => { if (f.state === 'receiving') { f.state = 'error'; f.why = 'The phone disconnected'; } });
    if (!$('phoneDlg').hidden && PHONE.peer) phoneShow(had ? 'ended' : 'waiting');
  });
}

function phoneSend(conn, obj) { try { conn.send(JSON.stringify(obj)); } catch (e) { /* the phone left */ } }

function phoneOnData(conn, data) {
  if (conn !== PHONE.conn) return;
  if (typeof data !== 'string') return phoneOnPiece(conn, data);
  let msg;
  try { msg = JSON.parse(data); } catch (e) { return; }
  if (!msg || typeof msg !== 'object') return;
  if (msg.t === 'hello' && !PHONE.allowed && PHONE.view !== 'approve') {
    PHONE.phoneName = String(msg.name || 'A phone').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 40) || 'A phone';
    clearTimeout(PHONE.helloTimer);
    const sid = String(msg.sid || '').slice(0, 24);
    if (sid && sid === PHONE.sid && PHONE.phoneEver) { PHONE.files = PHONE.files.filter((f) => f.why !== 'The phone disconnected'); return phoneAllow(); }         // the phone that was allowed a moment ago, back after a dropped connection: no second question, its list stays
    PHONE.sid = sid; PHONE.files = []; PHONE.phoneEver = false;
    phoneShow('approve');
  } else if (PHONE.allowed && msg.t === 'file') phoneOnFileStart(conn, msg);
  else if (PHONE.allowed && msg.t === 'end') phoneOnFileEnd(conn, msg);
  else if (PHONE.allowed && msg.t === 'cancel') {                      // the person took a file back on the phone
    const f = PHONE.files.find((x) => x.id === String(msg.id) && x.state === 'receiving');
    if (f) { f.state = 'error'; f.why = 'Cancelled on the phone'; f.chunks = []; phoneShow('connected'); }
  }
}

function phoneAllow() {
  if (!PHONE.conn) return;
  PHONE.allowed = true; PHONE.phoneEver = true;
  phoneSend(PHONE.conn, { t: 'ok', max: PHONE_MAX_BYTES, exts: Object.keys(EXT_TO_KIND).concat(SUB_EXT) });
  phoneShow('connected');
}

/* ----- Files arrive ----- */
const phoneCleanName = (n) => String(n || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_').slice(-120) || 'file';

function phoneOnFileStart(conn, msg) {
  const name = phoneCleanName(msg.name), size = Number(msg.size), id = String(msg.id || '').slice(0, 20);
  const refuse = (why, text) => { phoneSend(conn, { t: 'err', id, why }); PHONE.files.push({ id: '', name, state: 'error', why: text, size: 0, got: 0 }); phoneShow('connected'); };
  if (PHONE.files.filter((f) => f.id).length >= PHONE_MAX_FILES) return refuse('many', 'Too many files this time');
  if (!(size >= 0) || size > PHONE_MAX_BYTES) return refuse('size', 'Too big (the limit is ' + formatSize(PHONE_MAX_BYTES) + ')');
  const ext = getExt(name);
  if (!EXT_TO_KIND[ext] && !SUB_EXT.includes(ext)) return refuse('type', 'Lectern can’t open this type');
  const used = PHONE.files.reduce((n, f) => n + (f.state === 'receiving' || f.state === 'done' ? f.size : 0), 0);      // received files live in memory until the page is reloaded
  if (used + size > PHONE_MAX_TOTAL) return refuse('full', 'The screen is full (' + formatSize(PHONE_MAX_TOTAL) + ' per visit)');
  PHONE.files.forEach((f) => { if (f.state === 'receiving') f.state = 'error'; });             // a new file starts: an unfinished one is dropped
  PHONE.files.push({ id, name, size, got: 0, chunks: [], state: 'receiving', why: '' });
  phoneShow('connected');
}

function phoneOnPiece(conn, data) {
  const f = PHONE.files[PHONE.files.length - 1];
  if (!f || f.state !== 'receiving' || !(data instanceof ArrayBuffer)) return;
  f.got += data.byteLength;
  if (f.got > f.size) {                                   // more than announced: stop this file
    f.state = 'error'; f.why = 'Something went wrong'; f.chunks = [];
    phoneSend(conn, { t: 'err', id: f.id, why: 'size' });
    return phoneShow('connected');
  }
  f.chunks.push(data);
  phoneProgress(f);
}

function phoneOnFileEnd(conn, msg) {
  const f = PHONE.files.find((x) => x.id === String(msg.id) && x.state === 'receiving');
  if (!f) return;
  if (f.got !== f.size) { f.state = 'error'; f.why = 'The file did not arrive completely'; f.chunks = []; phoneSend(conn, { t: 'err', id: f.id, why: 'size' }); return phoneShow('connected'); }
  const file = new File(f.chunks, f.name, { lastModified: Date.now() });
  f.chunks = [];
  const before = state.files.length;
  addFiles([file], false);
  const made = state.files.find((e) => e.file === file);
  if (made) made.src = 'phone';                           // (the problem log says where a slow file came from)
  f.state = 'done';
  f.dup = state.files.length === before;                  // the same file was already in the list
  phoneSend(conn, { t: 'ack', id: f.id });
  phoneShow('connected');
}

/* ----- What the popup shows ----- */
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
  } else if (view === 'approve') {
    box.appendChild(stateNode(PHONE.phoneName + ' wants to send files', 'Allow it only if it is your phone. The number on the phone is ' + phoneSpaced(PHONE.code) + '.', { icon: 'i-phone' }));
    actions.appendChild(phoneButton('Allow', 'Let this phone send files', phoneAllow, true));
  } else if (view === 'connected' || view === 'ended') {
    box.appendChild(phoneList(view === 'ended'));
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

function phoneList(ended) {
  const wrap = h('div', 'ph-list');
  const head = h('div', 'ph-head');
  head.appendChild(h('span', 'ph-dot' + (ended ? ' off' : '')));
  head.appendChild(document.createTextNode(ended ? 'Phone disconnected' : PHONE.phoneName + ' connected'));
  wrap.appendChild(head);
  if (!PHONE.files.length) wrap.appendChild(h('p', 'ph-sub', 'Choose files on the phone. They will appear here and in the list.'));
  for (const f of PHONE.files) {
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
  if (PHONE.files.some((f) => f.state === 'done')) wrap.appendChild(h('p', 'ph-sub', 'Files stay in Lectern until the page is reloaded.'));
  return wrap;
}

function phoneProgress(f) {
  if (f.bar && f.size) f.bar.style.width = Math.min(100, (f.got / f.size) * 100) + '%';
}
