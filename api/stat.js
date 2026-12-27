// Receives the anonymous statistics sent by Lectern (see app/telemetry.js). It stores nothing itself: a valid report is written to the
// function log (Vercel ▸ Logs, or the Vercel MCP runtime logs), one JSON line each. Anything that does not match the fixed format is dropped.
const CODES = new Set(['open-failed', 'slow-open', 'script-error', 'load-failed', 'phone', 'storage', 'pin', 'busy']);
const KINDS = new Set(['open-failed', 'slow-open', 'error', 'promise', 'load', 'phone', 'storage', 'pin', 'slow']);
const OK_STR = /^[A-Za-z0-9 .]{1,24}$/;
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).end();
  let b = req.body;
  try { if (typeof b === 'string') b = JSON.parse(b); } catch (e) { return res.status(400).end(); }
  if (!b || typeof b !== 'object' || !Array.isArray(b.e) || b.e.length > 20) return res.status(400).end();
  if (![b.v, b.b, b.os].every((s) => typeof s === 'string' && OK_STR.test(s))) return res.status(400).end();
  const e = [];
  for (const x of b.e) {
    if (!x || !CODES.has(x.c) || !Number.isInteger(x.n) || x.n < 1 || x.n > 1000) return res.status(400).end();
    if (x.x !== undefined && !/^[a-z0-9]{1,8}$/.test(x.x)) return res.status(400).end();
    e.push({ c: x.c, n: x.n, x: x.x });
  }
  const l = [];
  for (const x of Array.isArray(b.l) ? b.l.slice(0, 30) : []) {          // short log lines, already cleaned by the app; cut again here
    if (x && KINDS.has(x.k) && typeof x.m === 'string') l.push({ k: x.k, m: x.m.slice(0, 200) });
  }
  console.log('LECTERN_STAT ' + JSON.stringify({ v: b.v, b: b.b, os: b.os, lite: b.lite ? 1 : 0, e, l }));
  res.status(204).end();
};
