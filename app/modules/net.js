/* Where "From phone" connects. Used by the screen (modules/phone.js) and by the phone page (send/index.html).
   servers: tried in this order. The first is Lectern's own small server (see server/README.md); the empty object is the free public PeerJS Cloud,
            used when the own server cannot be reached (so the feature keeps working if the server is down).
   ice:     helpers that let a phone and a screen find each other (STUN) and, if the Wi-Fi forbids a direct line, pass the data through (TURN).
            The files are encrypted end to end (WebRTC); the TURN server only forwards unreadable bytes.
   The TURN password is not secret (it is in a public page); the server limits how much one session may use. To change it, edit server/docker-compose.yml and here. */
const LECTERN_NET = {
  servers: [
    { host: '31-169-124-79.sslip.io', port: 443, path: '/', secure: true },
    {},
  ],
  ice: [
    { urls: 'stun:31.169.124.79:3478' },
    { urls: ['turn:31.169.124.79:3478?transport=udp', 'turn:31.169.124.79:3478?transport=tcp'], username: 'lectern', credential: '4803eaac71f4fbb8618d4f79' },
    { urls: 'stun:stun.l.google.com:19302' },
  ],
};

// The list of servers to try (a test can use its own: localStorage.lecternPeer = one server object or a list of them)
function lecternServers() {
  try {
    const own = JSON.parse(localStorage.getItem('lecternPeer') || 'null');
    if (Array.isArray(own) && own.length) return own;
    if (own && own.host) return [own];
  } catch (e) { /* the usual list */ }
  return LECTERN_NET.servers;
}

// Settings for new peerjs.Peer(...) when server number i is used.
// The own relay (TURN) is only offered together with the own server: if that server is away, a dead relay would only make every connection slower.
function lecternPeerOptions(i) {
  const opt = Object.assign({}, lecternServers()[i] || {});
  const own = !!opt.host && opt.host === LECTERN_NET.servers[0].host;
  const mine = (u) => [].concat(u.urls).some((x) => String(x).indexOf('31.169.124.79') >= 0);
  opt.config = { iceServers: LECTERN_NET.ice.filter((s) => own || !mine(s)) };
  return opt;
}

// Which servers answer right now: a list of server numbers, best first. Lectern's own server gets a quick look (2.5 s, remembered for a minute),
// so a server that is switched off costs almost nothing instead of making every scan wait for a time-out.
let lecternProbe = null;
function lecternOwnAnswers() {
  const own = LECTERN_NET.servers[0];
  if (!own || !own.host) return Promise.resolve(false);
  if (lecternProbe && Date.now() - lecternProbe.at < 60000) return lecternProbe.ok;
  const ok = new Promise((done) => {
    const stop = new AbortController();
    const timer = setTimeout(() => { stop.abort(); done(false); }, 2500);
    fetch('https://' + own.host + ':' + (own.port || 443) + '/', { mode: 'no-cors', cache: 'no-store', signal: stop.signal })
      .then(() => { clearTimeout(timer); done(true); }, () => { clearTimeout(timer); done(false); });
  });
  lecternProbe = { at: Date.now(), ok };
  return ok;
}
async function lecternAliveServers() {
  const all = lecternServers();
  let overridden = false;
  try { overridden = !!localStorage.getItem('lecternPeer'); } catch (e) { /* the usual list */ }
  const list = all.map((_, i) => i);
  if (overridden || all !== LECTERN_NET.servers) return list;                 // a test's own list: no probing
  return (await lecternOwnAnswers()) ? list : list.filter((i) => i !== 0);
}
