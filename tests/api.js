'use strict';
/* The two receivers on Vercel (api/stat.js, api/report.js), run here with fake request / response objects and a fake Blob store. node tests/api.js */
const Module = require('module'), path = require('path');
const puts = []; let listed = 0;
const fake = { put: async (name, body, opt) => { puts.push({ name, n: body.length, opt }); return {}; }, list: async () => ({ blobs: new Array(listed).fill({}) }) };
const orig = Module._load;
Module._load = function (req, ...a) { return req === '@vercel/blob' ? fake : orig.call(this, req, ...a); };
const logs = []; const log = console.log; console.log = (...a) => logs.push(a.join(' '));
const stat = require(path.join(__dirname, '../api/stat.js')), report = require(path.join(__dirname, '../api/report.js'));
let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; log((ok ? '  ok   ' : '  FAIL ') + name + (extra ? '   ' + extra : '')); };
const call = async (fn, method, headers, body, ip) => {
  const res = { code: 0, h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, end() { return this; } };
  await fn({ method, headers: { 'x-forwarded-for': ip || '1.1.1.1', ...headers }, body, socket: {} }, res);
  return res.code;
};
const good = { v: '1.0.0', b: 'Chrome 120', os: 'Windows', lite: 0, e: [{ c: 'open-failed', n: 2, x: 'docx' }], l: [{ k: 'open-failed', m: 'Cannot open <file>.docx' }] };
(async () => {
  check('stat: a good report is accepted and logged', await call(stat, 'POST', {}, JSON.stringify(good)) === 204 && logs.some((l) => /LECTERN_STAT/.test(l) && /open-failed/.test(l)));
  check('stat: a report as text/plain (sendBeacon) works', await call(stat, 'POST', {}, JSON.stringify(good), '2.2.2.2') === 204);
  check('stat: an unknown code is refused', await call(stat, 'POST', {}, { ...good, e: [{ c: 'my-secret', n: 1 }] }, '3.3.3.3') === 400);
  check('stat: a strange file type is refused', await call(stat, 'POST', {}, { ...good, e: [{ c: 'phone', n: 1, x: '../etc' }] }, '3.3.3.3') === 400);
  check('stat: a wrong method is refused', await call(stat, 'GET', {}, null, '3.3.3.3') === 405);
  let last = 0; for (let i = 0; i < 31; i++) last = await call(stat, 'POST', {}, good, '9.9.9.9');
  check('stat: the 31st report in an hour from one address is refused', last === 429);

  const ok = (ip) => call(report, 'POST', { 'x-lectern-ext': 'docx', 'x-lectern-ver': '1.0.0' }, Buffer.from('hello'), ip);
  check('report: a file is stored privately under a name without the original', await ok('4.4.4.4') === 204 && puts.length === 1 && puts[0].opt.access === 'private' && /^reports\/\d{4}-\d\d-\d\d-v1\.0\.0\.docx$/.test(puts[0].name));
  check('report: a file without a type is refused', await call(report, 'POST', { 'x-lectern-ext': '' }, Buffer.from('x'), '5.5.5.5') === 400);
  check('report: a file over 4 MB is refused', await call(report, 'POST', { 'x-lectern-ext': 'pdf' }, Buffer.alloc(4000001), '5.5.5.5') === 400);
  check('report: a text body (not bytes) is refused', await call(report, 'POST', { 'x-lectern-ext': 'pdf' }, 'abc', '5.5.5.5') === 400);
  let r = 0; for (let i = 0; i < 6; i++) r = await ok('6.6.6.6');
  check('report: the 6th file in an hour from one address is refused', r === 429);
  listed = 100;
  check('report: nothing more is taken after 100 files in a day', await ok('7.7.7.7') === 429);
  console.log = log;
  console.log(failed ? '\n' + failed + ' check(s) failed' : '\nAll API checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.log = log; console.error(e); process.exit(2); });
