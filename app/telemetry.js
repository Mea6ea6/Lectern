'use strict';
/* Lectern — anonymous error statistics (OFF until the person says yes; the core stays fully offline).
   What can leave the computer, and nothing else:
     v     the app version              b / os   browser family + major version, system family (Chrome 120 · Windows)
     lite  whether Lite mode is on      e        a list of { c: code, n: how many times, x: file type }
   A code is one of the fixed words in TEL_CODES below — never a message, a file name, a path or any file content.
   Sent at most once per visit (when the page is left), only while online, only to TELEMETRY.url, with navigator.sendBeacon.
   While TELEMETRY.url is empty, or the person said no, no code is even collected and the setting is hidden. */

const TELEMETRY = { url: 'https://lectern-wheat.vercel.app/api/stat' };            // e.g. 'https://lectern-wheat.vercel.app/api/stat' (the Vercel copy of this project has the receiver in api/stat.js)
const APP_VERSION = '1.0.0';

// The short dictionary: every kind of event has one code and one plain meaning (shown to the person in the consent window)
const TEL_CODES = {
  'open-failed': 'A file could not be opened (only its type, like pdf or docx, is kept)',
  'slow-open':   'A file took longer than 4 seconds to open (only its type)',
  'script-error': 'The program hit an unexpected error',
  'load-failed': 'A part of the program did not load',
  'phone':       'The From phone connection had a problem',
  'storage':     'The browser would not save a setting',
  'pin':         'Files could not be copied into memory',
};
const TEL_EXT = /^[a-z0-9]{1,8}$/;
const TEL_KIND_TO_CODE = { 'open-failed': 'open-failed', 'slow-open': 'slow-open', error: 'script-error', promise: 'script-error', load: 'load-failed', phone: 'phone', storage: 'storage', pin: 'pin' };

const Tel = { counts: {}, sent: false };

function telState() { return loadPref('fv-stats', 'ask'); }           // 'ask' | '1' | '0'
function telOn() { return !!TELEMETRY.url && telState() === '1'; }

// Called by logEvent (log.js) for every problem; keeps only a code and a file type
function telNote(kind, extra) {
  if (!telOn()) return;
  const code = TEL_KIND_TO_CODE[kind];
  if (!code) return;
  const ext = extra && typeof extra.ext === 'string' && TEL_EXT.test(extra.ext) ? extra.ext : '';
  const key = code + '|' + ext;
  if (!Tel.counts[key] && Object.keys(Tel.counts).length >= 20) return;
  Tel.counts[key] = (Tel.counts[key] || 0) + 1;
}

// "Chrome 120", "Firefox 121", "Safari 17", "Edge 120" · "Windows", "macOS", "Android", "iOS", "Linux" — nothing finer
function telBrowser() {
  const u = navigator.userAgent;
  const m = /(Edg|OPR|Firefox|FxiOS|CriOS|Chrome|Version)\/(\d+)/.exec(u);
  const name = !m ? 'Other' : m[1] === 'Edg' ? 'Edge' : m[1] === 'OPR' ? 'Opera' : /Fx/.test(m[1]) ? 'Firefox' : m[1] === 'CriOS' ? 'Chrome' : m[1] === 'Version' ? 'Safari' : m[1];
  const os = /Android/.test(u) ? 'Android' : /iPhone|iPad|iPod/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'macOS' : /Linux|CrOS/.test(u) ? 'Linux' : 'Other';
  return { b: name + (m ? ' ' + m[2] : ''), os };
}

// Exactly what would be sent (the consent window shows it too)
function telPayload() {
  const env = telBrowser();
  const e = Object.keys(Tel.counts).map((k) => { const [c, x] = k.split('|'); const o = { c, n: Tel.counts[k] }; if (x) o.x = x; return o; });
  return { v: APP_VERSION, b: env.b, os: env.os, lite: document.body.classList.contains('lite') ? 1 : 0, e };
}

function telFlush() {
  if (Tel.sent || !telOn() || !navigator.onLine || !Object.keys(Tel.counts).length) return;
  Tel.sent = true;
  try { navigator.sendBeacon(TELEMETRY.url, JSON.stringify(telPayload())); } catch (e) { /* never a problem for the person */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') telFlush(); });
addEventListener('pagehide', telFlush);

function telApply() {
  const btn = $('sStats');
  if (!btn) return;
  btn.hidden = !TELEMETRY.url;
  btn.setAttribute('aria-pressed', String(telState() === '1'));
}

// The window: plain words, the exact list of what is sent, two equal answers. The left button only closes (= "No thanks").
function telAsk() {
  const box = h('div', 'tel-ask');
  box.append(h('div', 'info-name', 'Send anonymous error statistics?'));
  box.append(h('p', 'tel-text', 'When something goes wrong, Lectern can tell the developer which kind of problem it was, so it can be fixed. Lectern itself keeps working fully offline.'));
  const list = h('ul', 'tel-list');
  [['Sent', 'a problem code (like “file could not be opened”), its file type (like pdf), how many times, the app version, the browser and system name'],
   ['Never sent', 'file names, file contents, folders, your name, anything you typed']].forEach(([a, b]) => { const li = h('li'); li.append(h('b', '', a + ': '), document.createTextNode(b)); list.append(li); });
  box.append(list);
  box.append(h('p', 'tel-text tel-sub', 'You can change this any time in More ▸ Anonymous statistics.'));
  const actions = h('div', 'modal-actions');
  const no = h('button', 'btn', 'No thanks'); no.type = 'button';
  no.onclick = () => { savePref('fv-stats', '0'); telApply(); closeModal(); };
  const yes = h('button', 'btn btn-primary', 'Send statistics'); yes.type = 'button';
  yes.onclick = () => { savePref('fv-stats', '1'); telApply(); closeModal(); };
  actions.append(no, yes);
  box.append(actions);
  openModal(box, { cls: 'about' });
}

if ($('sStats')) $('sStats').onclick = () => {
  if (telState() === '1') { savePref('fv-stats', '0'); Tel.counts = {}; telApply(); showToast('Statistics are off', 2200); }
  else telAsk();
};
telApply();
// First launch: ask once, a little after the start, never over an open file
if (TELEMETRY.url && telState() === 'ask') setTimeout(() => { if (V.el.hidden && telState() === 'ask' && !document.querySelector('.modal')) telAsk(); }, 4000);
