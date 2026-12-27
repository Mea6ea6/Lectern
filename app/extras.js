'use strict';
/* Lectern — Tooltips, bookmarks, speaker notes.  One of the app/*.js files that Lectern.html loads in this order:
   core.js, drive.js, errors.js, list.js, queue.js, thumbs.js, viewers.js, viewer-ui.js, viewer-queue.js, viewer-timer.js, viewer-input.js, extras.js, link.js, presenter.js, companion.js, start.js. They are plain scripts that share one global scope
   (no modules, so it also works from a file:// address on a flash drive). The map of everything is at the top of core.js. */

/* =====================================================================
   Tooltips: small designed hints instead of the browser's plain ones.
   Any element with a title (or an icon-only button with an aria-label) gets one;
   it appears after a short pause (like macOS: about 0.7 s), and the next one right away.
   A title ending in "(Key)" or "(Key or Key)" shows the keys as little keycaps.
   ===================================================================== */
const Tip = (function () {
  const el = $('tip');
  const DELAY = 700;
  const canHover = window.matchMedia && matchMedia('(hover: hover)').matches;
  let timer = 0, target = null, visible = false;
  const KEYS = /^(.*?)\s*\(([^()\s]{1,10}(?:\s+or\s+[^()\s]{1,10})*)\)\s*$/;

  function adopt(root) {
    if (!root || root.nodeType !== 1) return;
    const list = root.matches('[title], button[aria-label]') ? [root] : [];
    list.push(...root.querySelectorAll('[title], button[aria-label]'));
    for (const n of list) {
      if (n.classList.contains('card')) continue;                    // the card shows its own name; the browser's hint helps with long names
      const title = n.getAttribute('title');
      if (title) {
        n.dataset.tip = title;
        n.removeAttribute('title');
        if (!n.hasAttribute('aria-label') && !n.textContent.trim()) n.setAttribute('aria-label', title.replace(/\s*\([^()]*\)\s*$/, ''));
      } else if (!n.dataset.tip && !n.textContent.trim() && n.getAttribute('aria-label')) {
        n.dataset.tip = n.getAttribute('aria-label');
      }
    }
  }
  adopt(document.body);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'attributes') adopt(r.target); else r.addedNodes.forEach(adopt);
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['title'] });

  function hide() {
    clearTimeout(timer);
    target = null;
    if (visible) { visible = false; el.classList.remove('show'); el.setAttribute('aria-hidden', 'true'); }
  }
  // A copy of the tooltip as it looks right now (even half faded) that fades out on its own and removes itself
  function ghostOfCurrent() {
    const cs = getComputedStyle(el), o = parseFloat(cs.opacity);
    if (!(o > 0.05)) return false;
    const g = el.cloneNode(true);
    g.removeAttribute('id'); g.classList.remove('show'); g.classList.add('tip-ghost');
    g.style.transition = 'none'; g.style.opacity = String(o); g.style.transform = cs.transform;
    document.body.appendChild(g);
    requestAnimationFrame(() => requestAnimationFrame(() => { g.style.transition = ''; g.style.opacity = '0'; }));
    setTimeout(() => g.remove(), 260);
    return true;
  }
  function show(node) {
    if (!node.isConnected || !node.matches(':hover')) return;
    const raw = node.dataset.tip || '';
    const m = raw.match(KEYS);
    const label = m ? m[1] : raw;
    const keys = m ? m[2].split(/\s+or\s+/) : [];
    if (!keys.length && label.trim().toLowerCase() === node.textContent.trim().toLowerCase()) return;   // the button already says it
    const ghosted = ghostOfCurrent();                          // the old tooltip fades out while this one fades in
    el.style.transitionDelay = ghosted ? '.07s' : '0s';
    if (ghosted) { el.style.transition = 'none'; el.style.opacity = '0'; }   // start the new one from invisible, not from the half-faded old one
    el.replaceChildren(h('span', '', label), ...keys.map((k) => h('kbd', '', k)));
    const r = node.getBoundingClientRect();
    el.style.left = '0px'; el.style.top = '0px';
    const w = el.offsetWidth, hh = el.offsetHeight;
    let y = r.top - hh - 12, below = false;
    if (y < 8) { y = r.bottom + 12; below = true; }
    el.style.setProperty('--ty', below ? '-4px' : '4px');
    const left = clamp(r.left + r.width / 2 - w / 2, 8, window.innerWidth - w - 8);
    el.style.left = left + 'px';
    el.style.setProperty('--ax', clamp(r.left + r.width / 2 - left, 12, w - 12) + 'px');     // the little arrow points at the middle of the button
    el.classList.toggle('below', below);
    el.style.top = y + 'px';
    visible = true;
    el.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => { el.style.transition = ''; el.style.opacity = ''; el.classList.add('show'); });
  }

  if (canHover) {
    document.addEventListener('mouseover', (e) => {
      const t = e.target.closest ? e.target.closest('[data-tip]') : null;
      if (t === target) return;
      hide();
      if (!t) return;
      target = t;
      timer = setTimeout(() => show(t), DELAY);                              // every new button starts the wait again

    }, true);
    document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) hide(); }, true);
    ['pointerdown', 'keydown', 'wheel', 'scroll', 'blur'].forEach((ev) => window.addEventListener(ev, hide, true));
  }
  return { hide };
})();

/* =====================================================================
   Bookmarks: M marks or unmarks the current page; , and . jump to the previous / next mark.
   Marks are remembered per file (name + size) on this computer; they show on the progress bar
   and in the overview.
   ===================================================================== */
const Marks = (function () {
  let all = {};
  function load() {                                          // { key: { a: [pages], t } }; the first versions stored a bare array
    try { all = JSON.parse(localStorage.getItem('fv-marks') || '{}') || {}; } catch (e) { all = {}; }
    for (const k in all) if (Array.isArray(all[k])) all[k] = { a: all[k], t: 0 };
  }
  load();
  let sig = '';
  const key = () => (V.entry ? V.entry.path + '|' + V.entry.size : '');
  const total = (d) => (d.pages && d.pages.length > 1 ? d.pages.length : d.count);
  const usable = () => { const d = V.driver; return !!d && !d.isMedia && $('vMsg').hidden && total(d) > 1; };
  const list = () => { const m = all[key()]; return m && !m.d && m.a ? m.a : []; };
  function save() {
    const keys = Object.keys(all);
    if (keys.length > 300) keys.sort((a, b) => all[a].t - all[b].t).slice(0, keys.length - 300).forEach((k) => delete all[k]);
    savePref('fv-marks', JSON.stringify(all));
    drivePush();
  }
  function ratio(d, i, n) {                                  // where the mark of page i sits on the progress bar
    if (d instanceof ScrollViewer && d.pages && d.pages[i]) {
      const st = d.stage, room = st.scrollHeight - st.clientHeight;
      const top = d.pages[i].getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop;
      return room > 0 ? clamp(top / room, 0, 1) : 0;
    }
    return n > 1 ? i / (n - 1) : 0;
  }
  function toggle() {
    if (!usable()) { showToast('Bookmarks need a file with pages'); return; }
    const i = V.driver.currentIndex(), k = key(), arr = list().slice();
    const at = arr.indexOf(i);
    if (at >= 0) arr.splice(at, 1); else arr.push(i);
    arr.sort((a, b) => a - b);
    all[k] = arr.length ? { a: arr, t: Date.now() } : { d: 1, t: Date.now() };
    save(); sig = ''; refresh();
    showToast(at >= 0 ? 'Bookmark removed' : 'Bookmarked ' + V.driver.label().replace(/ of \d+$/, '').toLowerCase());
  }
  function jump(dir) {
    if (!usable()) return;
    const cur = V.driver.currentIndex(), arr = list();
    const to = dir > 0 ? arr.find((i) => i > cur) : arr.slice().reverse().find((i) => i < cur);
    if (to === undefined) { showToast(arr.length ? 'No more bookmarks' : 'No bookmarks yet — press {M}'); return; }
    V.driver.goTo(to);
  }
  function refresh() {
    const ok = usable(), d = V.driver;
    $('vMark').disabled = !ok;
    $('vMark').setAttribute('aria-pressed', String(ok && list().includes(d.currentIndex())));
    const arr = ok ? list() : [];
    const s = key() + '|' + arr.join(',') + '|' + (ok ? total(d) + '|' + V.view.zoom + '|' + V.view.fit + '|' + (d.stage ? d.stage.scrollHeight : 0) : '');
    if (s === sig) return;
    sig = s;
    $('vMarks').replaceChildren(...arr.map((i) => { const t = document.createElement('i'); t.style.left = (ratio(d, i, total(d)) * 100) + '%'; return t; }));
  }
  return { toggle, jump, refresh, has: (i) => list().includes(i), reload() { load(); sig = ''; refresh(); } };
})();
$('vMark').onclick = () => Marks.toggle();

/* =====================================================================
   Speaker notes (PPTX and ODP): N opens a side panel with the notes of the slide on screen.
   ===================================================================== */
const Notes = { open: false };
function notesFill() {
  const d = V.driver;
  if (!Notes.open || !d) return;
  const i = d.currentIndex(), text = d.notesFor(i);
  $('notesTitle').textContent = 'Notes · slide ' + (i + 1);
  $('notesBody').textContent = text || 'No notes for this slide.';
  $('notesBody').classList.toggle('empty', !text);
}
function notesRefresh() {
  const d = V.driver, has = !!d && !!d.hasNotes && $('vMsg').hidden;
  $('mNotes').hidden = !has || (typeof Link !== 'undefined' && Link.role === 'companion');
  if (Notes.open && !has) notesToggle(false);
  else notesFill();
}
function notesToggle(force) {
  const d = V.driver;
  if (!d || !d.hasNotes) { if (force !== false) showToast('This file has no speaker notes'); return; }
  Notes.open = force === undefined ? !Notes.open : !!force;
  $('notes').hidden = !Notes.open;
  V.el.classList.toggle('notes-open', Notes.open);
  notesFill();
}
function notesReset() {
  Notes.open = false;
  $('notes').hidden = true;
  V.el.classList.remove('notes-open');
}
$('notesClose').onclick = () => notesToggle(false);
$('mNotes').onclick = () => { closeMenu(); notesToggle(); };


/* ----- "From phone" (loaded only when the button is pressed: app/modules/phone.js) ----- */
// No internet: the button is not offered (the phone and the screen both need it)
function syncPhoneButtons() { $('btnPhone').hidden = $('btnPhone2').hidden = !navigator.onLine; }
window.addEventListener('online', syncPhoneButtons); window.addEventListener('offline', syncPhoneButtons);
syncPhoneButtons();
$('btnPhone').onclick = $('btnPhone2').onclick = async () => {
  try { await lib('phone'); phoneOpen(); }
  catch (err) { console.error(err); showToast('This part of Lectern could not be loaded. Check that the whole Lectern folder was copied.', 3500); }
};

/* ----- "Open online version": only in a copy opened from a flash drive or a disk (file://) ----- */
if (location.protocol === 'file:') {
  $('sOnline').hidden = false;
  $('sOnline').onclick = () => openOutside('https://lectern-wheat.vercel.app/');
}

// More ▸ Save problem log (log.js)
$('sLog').onclick = () => { logDownload(); showToast('Log saved. Send the file to the developer', 3200); };

// More ▸ About Lectern: who made it, the licence, and a quiet way to say thanks
// Opens a web address in the browser. A real link click works where window.open is blocked or ignored (an installed app window, some Safari / Firefox settings)
function openOutside(url) {
  const a = h('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  document.body.appendChild(a); a.click(); a.remove();
}
const ABOUT = {
  repo: 'https://github.com/Mea6ea6/Lectern',
  support: '',            // the donation page, e.g. 'https://github.com/sponsors/Mea6ea6' (needs GitHub Sponsors switched on). While it is empty the Support button is not shown. It only opens the link in the browser, nothing is loaded by itself
};
function openAbout() {
  const box = h('div');
  const head = h('div', 'info-head');
  const logo = h('div', 'info-thumb');
  const img = h('img');
  img.src = document.querySelector('link[rel="icon"]').getAttribute('href');     // (the flash copy keeps its icons in app/icons)
  img.alt = ''; img.style.cssText = 'width:100%;height:100%;object-fit:contain;background:none;box-shadow:none;border-radius:0';
  logo.style.cssText = 'background:none;box-shadow:none;width:120px;height:120px';
  logo.appendChild(img);
  head.append(logo, h('div', 'info-name', 'Lectern'));

  const rows = h('dl', 'info-rows');
  const addRow = (label, value) => rows.append(h('dt', '', label), h('dd', '', value));
  addRow('Version', '1.0.0');
  addRow('Author', 'Igor (Mea6ea6 on GitHub)');
  addRow('License', 'Free for personal, teaching and study use. Not for resale (PolyForm Noncommercial 1.0.0)');
  addRow('Made with', 'PDF.js, docx-preview, pptx-preview, SheetJS, JSZip, PeerJS and others. Full list in the README');
  addRow('Works', 'Offline. Your files stay on your own devices');

  const actions = h('div', 'modal-actions');
  const close = h('button', 'btn', 'Close');
  close.type = 'button'; close.title = 'Close this window (Esc)'; close.onclick = closeModal;
  const repo = h('a', 'btn', 'GitHub');                       // a real link, drawn like the other buttons
  repo.href = ABOUT.repo; repo.target = '_blank'; repo.rel = 'noopener noreferrer';
  repo.title = 'Open the project page: code, README and the full licence';
  actions.append(close, repo);
  if (ABOUT.support) {
    const thanks = h('a', 'btn btn-primary', 'Support');
    thanks.href = ABOUT.support; thanks.target = '_blank'; thanks.rel = 'noopener noreferrer';
    thanks.title = 'Support the author: opens the donation page in the browser';
    actions.appendChild(thanks);
  }
  box.append(head, rows, actions);
  openModal(box, { spaceCloses: true, cls: 'about' });
}
$('sAbout').onclick = openAbout;

// The home toolbar: when the "Open" group (Choose folder, Add files, From phone) does not fit next to the other groups it drops to a row of its own
// and starts at the left edge, instead of hanging off the right side of a narrow board.
(function toolbarFit() {
  const bar = $('toolbar');
  if (!bar || !window.ResizeObserver) return;
  let busy = false;
  const check = () => {
    if (busy || bar.hidden) return;
    busy = true;
    bar.classList.remove('tb-wrapped');                                     // measure the natural layout first
    const groups = [...bar.querySelectorAll('.tb-group')].filter((g) => g.offsetParent);
    const wrapped = groups.length > 1 && groups[groups.length - 1].offsetTop > groups[0].offsetTop + 4;
    bar.classList.toggle('tb-wrapped', wrapped);
    requestAnimationFrame(() => { busy = false; });
  };
  new ResizeObserver(check).observe(bar);
  window.addEventListener('resize', check);
  new MutationObserver(check).observe(bar, { subtree: true, attributes: true, attributeFilter: ['hidden'] });      // a button that appears or disappears (Reopen last folder, From phone)
  check();
})();

// For the problem log: moments when the page was stuck for a while (the board feeling "slow"). Only browsers that report long tasks (Chrome, Edge).
(function watchStalls() {
  if (!window.PerformanceObserver) return;
  let n = 0;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (e.duration < 500 || n >= 25) continue;
        n++;
        logEvent('slow', 'the page was busy for ' + Math.round(e.duration) + ' ms' + (V && V.el && !V.el.hidden ? ' (a file is open)' : ''));
      }
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) { /* this browser does not report them */ }
})();

// Compact home header: on a phone, a narrow or a short window the toolbar hides behind the ≡ button, so the files start right under one slim row.
(function compactBar() {
  const bar = $('homebar'), btn = $('btnMenu'), tb = $('toolbar'), st = $('status');
  if (!bar || !btn || !tb) return;
  const mq = window.matchMedia('(max-width: 820px), (max-height: 520px)');
  const count = document.createElement('span');
  count.className = 'tb-count';
  tb.insertBefore(count, tb.firstChild);
  const sync = () => {
    bar.classList.toggle('compact', mq.matches);
    btn.hidden = !mq.matches || tb.hidden;
    if (!mq.matches || tb.hidden) shut();
    count.textContent = st ? st.textContent : '';
  };
  function shut() { bar.classList.remove('tb-open'); btn.setAttribute('aria-expanded', 'false'); }
  btn.onclick = (e) => { e.stopPropagation(); const o = !bar.classList.contains('tb-open'); bar.classList.toggle('tb-open', o); btn.setAttribute('aria-expanded', String(o)); };
  document.addEventListener('click', (e) => { if (bar.classList.contains('tb-open') && !tb.contains(e.target) && !btn.contains(e.target)) shut(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('tb-open')) shut(); });
  (mq.addEventListener ? mq.addEventListener('change', sync) : mq.addListener(sync));
  new MutationObserver(sync).observe(tb, { attributes: true, attributeFilter: ['hidden'] });
  if (st) new MutationObserver(sync).observe(st, { childList: true, characterData: true, subtree: true });
  sync();
})();
