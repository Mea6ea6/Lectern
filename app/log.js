'use strict';
/* Lectern — the problem log.
   Loaded first, so it can see everything that goes wrong afterwards:
     - script errors and promise errors nobody caught,
     - things that did not load (a script, picture, video, font),
     - console.error / console.warn from the app itself,
     - files that could not be opened (logEvent from viewer-ui.js) and files that opened slowly,
     - From-phone connection problems.
   The log is kept in this browser (localStorage, the last 300 lines) and in memory when storage is blocked.
   With the person's yes (More ▸ Anonymous statistics) the kinds and short cleaned lines go to the developer (telemetry.js). logDownload() in the console still saves the whole log as a text file.
   Privacy: file NAMES are never written, only the type (pdf, docx…), the size and the error text. Folder paths in error texts are cut. */

const LOG_KEY = 'lecternLog', LOG_MAX = 300, LOG_SLOW_MS = 4000;
const Log = { lines: [], stats: {}, since: new Date().toISOString(), names: new Set() };     // names: every file name seen this session, to hide it from texts

(function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOG_KEY) || 'null');
    if (saved && Array.isArray(saved.lines)) { Log.lines = saved.lines.slice(-LOG_MAX); Log.stats = saved.stats || {}; Log.since = saved.since || Log.since; }
  } catch (e) { /* storage is blocked or broken: the log lives in memory only */ }
})();

// Written to storage at most once a second (a flood of warnings must not mean a flood of writes), and at once when the page is left
let logTimer = 0;
function logWrite() {
  logTimer = 0;
  try { localStorage.setItem(LOG_KEY, JSON.stringify({ since: Log.since, stats: Log.stats, lines: Log.lines })); } catch (e) { /* full or blocked: fine */ }
}
function logSave() { if (!logTimer) logTimer = setTimeout(logWrite, 1000); }
addEventListener('pagehide', () => { if (logTimer) { clearTimeout(logTimer); logWrite(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && logTimer) { clearTimeout(logTimer); logWrite(); } });

// Cuts folder paths and file:// addresses out of a text, so the log does not say where the person keeps things
function logClean(text) {
  let t = String(text == null ? '' : text);
  if (typeof state === 'object' && state && Array.isArray(state.files)) for (const f of state.files) if (f.name) Log.names.add(f.name);
  for (const name of Log.names) if (name.length > 2 && t.includes(name)) t = t.split(name).join('<file>.' + ((name.split('.').pop() || '').toLowerCase().slice(0, 8)));
  return t
    .replace(/(?:file|blob):\/\/\/?[^\s)'"]*?\/((?:app|Files)\/[^\s)'"]*|Lectern\.html[^\s)'"]*)/g, '$1')
    .replace(/(?:file|blob):\/\/[^\s)'"]*/g, '<local>')
    .replace(/\b[A-Za-z]:\\[^\s)'"]*/g, '<path>')
    .replace(/\/(?:Users|home|Volumes|media|mnt)\/[^\s)'"]*/g, '<path>')
    .slice(0, 600);
}

// kind: short word (error, promise, load, console, open-failed, slow-open, phone…)  ·  text: what happened  ·  extra: small object (ext, size…)
function logEvent(kind, text, extra) {
  const msg = logClean(text), last = Log.lines[Log.lines.length - 1];
  if (last && last.k === kind && last.m === msg) { last.n = (last.n || 1) + 1; last.t2 = new Date().toISOString(); }
  else {
    const line = { t: new Date().toISOString(), k: kind, m: msg };
    if (extra) line.x = extra;
    Log.lines.push(line);
    if (Log.lines.length > LOG_MAX) Log.lines.splice(0, Log.lines.length - LOG_MAX);
  }
  logSave();
  if (typeof telNote === 'function') telNote(kind, extra, msg);       // telemetry.js: a code and a file type, if the person said yes
}

// Counts how many files of each type opened or failed: the failure rate says more than single lines
function logOpened(entry, ok, ms, err) {
  const ext = ((entry.name.split('.').pop() || '?').toLowerCase()).slice(0, 8);
  const s = Log.stats[ext] || (Log.stats[ext] = { ok: 0, fail: 0 });
  s[ok ? 'ok' : 'fail']++;
  if (!ok) logEvent('open-failed', (err && (err.message || err.name)) || 'unknown error', { ext, size: entry.size, viewer: entry.viewer, errName: err && err.name });
  else if (ms > LOG_SLOW_MS) logEvent('slow-open', Math.round(ms) + ' ms', { ext, size: entry.size, viewer: entry.viewer });
  else logSave();
}

window.addEventListener('error', (e) => {
  const t = e.target;
  if (t && t !== window && (t.src || t.href)) logEvent('load', 'Could not load <' + t.tagName.toLowerCase() + '> ' + (t.src || t.href));    // a script / picture / video / font that did not arrive
  else logEvent('error', (e.message || 'error') + (e.filename ? ' @ ' + e.filename + ':' + e.lineno : ''), e.error && e.error.stack ? { stack: logClean(String(e.error.stack).split('\n').slice(0, 4).join(' | ')) } : null);
}, true);
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  logEvent('promise', (r && (r.message || r.name)) || String(r), r && r.stack ? { stack: logClean(String(r.stack).split('\n').slice(0, 4).join(' | ')) } : null);
});
['error', 'warn'].forEach((level) => {
  const orig = console[level].bind(console);
  console[level] = (...args) => {
    orig(...args);
    try { logEvent('console.' + level, args.map((a) => (a && a.message) || (typeof a === 'object' ? '[object]' : String(a))).join(' ')); } catch (e) { /* never break the app for the log */ }
  };
});

// The text file
function logReport() {
  const q = (s) => { try { return matchMedia(s).matches; } catch (e) { return false; } };
  const libs = typeof libLoads === 'object' ? Object.keys(libLoads).join(', ') : '?';
  const head = [
    'Lectern problem log',
    'Saved: ' + new Date().toISOString() + '   Collecting since: ' + Log.since,
    'Address type: ' + location.protocol + '//' + (location.protocol === 'file:' ? '(flash drive)' : location.host),
    'Browser: ' + navigator.userAgent,
    'Screen: ' + screen.width + 'x' + screen.height + ' @' + devicePixelRatio + ', window ' + innerWidth + 'x' + innerHeight + ', touch ' + (q('(pointer: coarse)') ? 'yes' : 'no') + ', installed app ' + (q('(display-mode: standalone)') ? 'yes' : 'no'),
    'Memory (GB, rough): ' + (navigator.deviceMemory || '?') + '   Cores: ' + (navigator.hardwareConcurrency || '?') + '   Online: ' + navigator.onLine + '   Language: ' + navigator.language,
    'Loaded libraries this session: ' + libs,
    '',
    'Files opened by type (ok / failed):',
  ];
  const types = Object.keys(Log.stats).sort();
  if (!types.length) head.push('  (none yet)');
  types.forEach((k) => head.push('  ' + k + ': ' + Log.stats[k].ok + ' / ' + Log.stats[k].fail));
  head.push('', 'Events (' + Log.lines.length + '):');
  const body = Log.lines.map((l) => l.t + '  ' + l.k + (l.n > 1 ? ' ×' + l.n : '') + '  ' + l.m + (l.x ? '  ' + JSON.stringify(l.x) : ''));
  return head.concat(body.length ? body : ['  (nothing went wrong)']).join('\n') + '\n';
}

function logDownload() {
  const url = URL.createObjectURL(new Blob([logReport()], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'lectern-log-' + new Date().toISOString().slice(0, 10) + '.txt';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
