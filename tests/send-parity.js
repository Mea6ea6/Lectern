#!/usr/bin/env node
/* The phone page must look like the main site:  node tests/send-parity.js   (no browser needed)
   Reads the colours, shadows and radii in send/index.html and compares them with app/style.css. */
const fs = require('fs'), path = require('path');
const css = fs.readFileSync(path.join(__dirname, '../app/style.css'), 'utf8');
const send = fs.readFileSync(path.join(__dirname, '../send/index.html'), 'utf8');
let failed = 0;
const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (note ? '   ' + note : '')); };
const norm = (v) => v.replace(/\s+/g, ' ').replace(/#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3\b/gi, '#$1$2$3').toLowerCase().trim();
// "--name: value" inside a block that starts at `start` (first match) and ends at the first "}" after it
function vars(text, start) {
  const i = text.indexOf(start); if (i < 0) return {};
  const block = text.slice(i, text.indexOf('}', i)), out = {};
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = norm(m[2]);
  return out;
}
// surfaces written as "26 26 26" in the site are "#1a1a1a" on the phone page
const rgbTriple = (v) => (/^(\d+) (\d+) (\d+)$/.test(v) ? '#' + v.split(' ').map((n) => (+n).toString(16).padStart(2, '0')).join('') : v);
const site = { light: vars(css, ':root, [data-theme="light"] {'), dark: vars(css, '[data-theme="dark"] {'), root: vars(css, ':root {\n  --r-lg') };
const siteVal = (theme, name) => {
  const v = site[theme][name]; if (!v) return undefined;
  if (v.startsWith('rgb(var(')) return rgbTriple(site[theme][v.match(/var\((--[a-z0-9-]+)\)/)[1]]);
  return v.replace(/,\s*inset .*$/, '').trim();      // the glass highlight on the site is 0 unless the Glass slider is used
};
const phoneLight = vars(send, ':root {');
const dm = send.indexOf('prefers-color-scheme: dark'); const phoneDark = vars(send.slice(dm), ':root {');
const pairs = [['--bg', '--bg'], ['--surface', '--surface'], ['--surface-2', '--surface-2'], ['--surface-3', '--surface-3'], ['--ink', '--ink'], ['--ink-soft', '--ink-soft'], ['--on-ink', '--on-ink'], ['--sh-1', '--sh-1'], ['--sh-3', '--sh-3'], ['--dash', '--dash']];
for (const [theme, phone] of [['light', phoneLight], ['dark', phoneDark]])
  for (const [mine, theirs] of pairs) check(theme + ' ' + mine, norm(phone[mine] || '') === norm(siteVal(theme, theirs) || '?'), phone[mine] + ' vs ' + siteVal(theme, theirs));
check('--r-md equals the site', phoneLight['--r-md'] === site.root['--r-md'], phoneLight['--r-md'] + ' vs ' + site.root['--r-md']);
check('--r-lg equals the site', phoneLight['--r-lg'] === site.root['--r-lg']);
check('same font file', /inter-latin-wght-normal\.woff2/.test(send) && /inter-latin-wght-normal\.woff2/.test(fs.readFileSync(path.join(__dirname, '../app/fonts.css'), 'utf8')));
check('no round 14–16 px corners left on the phone page', !/border-radius:\s*1[4-6]px/.test(send));
check('no old variable names left', !/var\(--(soft|card|line|btn|btn-ink)\)/.test(send));
console.log(failed ? '\n' + failed + ' check(s) failed' : '\nPhone page matches the site');
process.exit(failed ? 1 : 0);
