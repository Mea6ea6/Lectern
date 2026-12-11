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

// Settings for new peerjs.Peer(...) when server number i is used
function lecternPeerOptions(i) {
  const opt = Object.assign({}, lecternServers()[i] || {});
  opt.config = { iceServers: LECTERN_NET.ice };
  return opt;
}
