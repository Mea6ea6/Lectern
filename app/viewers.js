'use strict';
/* Lectern — Viewer drivers: PDF, PPTX, images, DOCX, text, XLSX.  One of the app/*.js files that Lectern.html loads in this order:
   core.js, drive.js, errors.js, list.js, queue.js, thumbs.js, viewers.js, viewer-ui.js, viewer-queue.js, viewer-timer.js, viewer-input.js, extras.js, link.js, presenter.js, companion.js, start.js. They are plain scripts that share one global scope
   (no modules, so it also works from a file:// address on a flash drive). The map of everything is at the top of core.js. */

/* ---------------------------------------------------------------------
   7. VIEWERS
   Each file type has its own class. They all offer the same things:
     open(file)      open the file
     go(where)       'first' | 'prev' | 'next' | 'last'
     goTo(i)         jump to page/slide/sheet number i (0-based)
     seek(ratio)     jump to a place 0..1 (used by the progress bar)
     label()         text like "Slide 3 of 12"
     progress()      0..1 for the progress bar
     atStart/atEnd   are we at the beginning / the end?
     refit()         re-fit after a size / zoom / rotation change
     renderThumb()   draw one overview thumbnail
     destroy()       clean up
     inkKey()        which page the pen drawing belongs to; inkAnchor() the element it is measured against
   Shared view settings (zoom, fit, rotation) arrive as `this.view`.
   --------------------------------------------------------------------- */

class BaseViewer {
  constructor(content, stage, view) {
    // Where we draw. A viewer that was closed while its file was still loading (double click, quick Esc, next file)
    // must not draw afterwards into the screen that now belongs to another file, so writes stop once it is destroyed.
    this.dead = false;
    this.content = content;
    this.stage = stage;         // the scrollable area around it
    this.view = view;           // { zoom, fit: 'page' | 'width', rot: 0 | 90 | 180 | 270 }
    this.onChange = () => {};   // tells the window to refresh label and buttons
    this.canFit = false;
    this.canRotate = false;
    this.hasOverview = false;
    this.defaultFit = 'page';
    this.canDraw = true;        // pen / marker allowed
    this.isMedia = false;       // video / audio have their own tiny controls
  }

  // Pen drawing: which page it belongs to, and the element it is anchored to (so it follows zoom and scroll)
  inkKey() { return this.index; }
  inkAnchor() { return this.content; }

  // Space available for the page (the content has padding around it; in fullscreen it has none)
  free() {
    const cs = getComputedStyle(this.content);
    const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    return {
      w: Math.max(100, this.stage.clientWidth - padX),
      h: Math.max(100, this.stage.clientHeight - padY),
    };
  }

  get count() { return 1; }
  get index() { return 0; }
  notesFor() { return ''; }          // speaker notes of page i (PPTX / ODP)
  get hasNotes() { return false; }
  goTo() {}
  go(where) {
    const i = this.index, last = this.count - 1;
    this.goTo(clamp({ first: 0, prev: i - 1, next: i + 1, last }[where], 0, last));
  }
  seek(ratio) { if (this.count > 1) this.goTo(Math.round(ratio * (this.count - 1))); }
  label() { return ''; }
  caption(i) { return String(i + 1); }
  progress() { return this.count > 1 ? this.index / (this.count - 1) : 1; }
  atStart() { return this.index <= 0; }
  atEnd() { return this.index >= this.count - 1; }
  currentIndex() { return this.index; }
  refit() {}
  get thumbRatio() { return 0.75; }          // height / width of an overview thumbnail
  async renderThumb() {}
  put(...nodes) { if (!this.dead) this.content.replaceChildren(...nodes); }          // every draw goes through here
  destroy() { this.content.replaceChildren(); this.dead = true; }
}

/* ----- PDF: one page at a time ----- */
class PdfViewer extends BaseViewer {
  constructor(...args) {
    super(...args);
    this.canFit = true; this.canRotate = true; this.hasOverview = true;
  }

  async open(file) {
    await lib('pdf');
    const data = new Uint8Array(await file.arrayBuffer());
    this.doc = await pdfjsLib.getDocument({ data }).promise;
    this.total = this.doc.numPages;
    this.page = 1;
    this.shown = 0;            // the page that is really on the screen (a new one takes a moment to draw)
    this.drawId = 0;
    const first = await this.doc.getPage(1);
    const v = first.getViewport({ scale: 1 });
    this.ratio = v.height / v.width;
    await this.draw();
  }

  get count() { return this.total; }
  get index() { return this.page - 1; }
  get thumbRatio() { return this.ratio || 1.4; }
  inkKey() { return this.shown; }
  inkAnchor() { return this.content.firstElementChild; }
  label() { return 'Page ' + this.page + ' of ' + this.total; }

  goTo(i) {
    const page = clamp(i, 0, this.total - 1) + 1;
    if (page === this.page) return;
    this.page = page;
    this.onChange();
    this.draw();
  }

  async draw(keepScroll) {
    const myId = ++this.drawId;                    // if we're asked again while drawing, the older draw is dropped
    const page = await this.doc.getPage(this.page);
    if (myId !== this.drawId) return;

    const rotation = (page.rotate + this.view.rot) % 360;
    const base = page.getViewport({ scale: 1, rotation });
    const free = this.free();
    const fit = this.view.fit === 'width'
      ? free.w / base.width
      : Math.min(free.w / base.width, free.h / base.height);
    const cssScale = fit * this.view.zoom;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    // Never ask for a canvas bigger than browsers can handle
    const scale = Math.min(cssScale * dpr, 8192 / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale, rotation });

    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-page';
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = Math.floor(base.width * cssScale) + 'px';
    canvas.style.height = Math.floor(base.height * cssScale) + 'px';

    if (this.task) this.task.cancel();
    this.task = page.render({ canvasContext: canvas.getContext('2d'), viewport, background: '#fff' });
    try { await this.task.promise; }
    catch (err) { if (err && err.name === 'RenderingCancelledException') return; throw err; }
    if (myId !== this.drawId) return;

    this.put(canvas);          // swap the whole picture at once — no flicker
    this.shown = this.page - 1;
    if (!keepScroll) this.stage.scrollTo(0, 0);
    this.onChange();
  }

  refit() { if (this.doc) this.draw(true); }

  async renderThumb(i, el) {
    const page = await this.doc.getPage(i + 1);
    el.replaceChildren(await pdfCanvas(page, 260 * Math.min(window.devicePixelRatio || 1, 2)));
  }

  destroy() {
    this.drawId++;
    if (this.task) this.task.cancel();
    if (this.doc) this.doc.destroy();
    super.destroy();
  }
}

/* ----- Shared base for things drawn in a box that we scale and rotate: slides and images ----- */
class BoxViewer extends BaseViewer {
  constructor(...args) {
    super(...args);
    this.canFit = true; this.canRotate = true;
  }

  setupBox(W, H, extraClass) {
    this.W = W; this.H = H;
    this.holder = h('div', 'slide-holder' + (extraClass ? ' ' + extraClass : ''));
    this.box = h('div', 'slide-box');
    this.box.style.width = W + 'px';
    this.box.style.height = H + 'px';
    this.holder.appendChild(this.box);
    this.put(this.holder);
  }

  inkAnchor() { return this.holder; }

  refit() {
    if (!this.holder) return;
    const rot = this.view.rot;
    const swap = rot % 180 !== 0;
    const w = swap ? this.H : this.W;               // size after rotation (before scaling)
    const hh = swap ? this.W : this.H;
    const free = this.free();
    const fit = this.view.fit === 'width' ? free.w / w : Math.min(free.w / w, free.h / hh);
    const s = fit * this.view.zoom;

    this.holder.style.width = Math.floor(w * s) + 'px';
    this.holder.style.height = Math.floor(hh * s) + 'px';
    // Rotate around the corner, then slide back into view
    const move = {
      0: '',
      90: 'translate(' + this.H * s + 'px,0) rotate(90deg) ',
      180: 'translate(' + this.W * s + 'px,' + this.H * s + 'px) rotate(180deg) ',
      270: 'translate(0,' + this.W * s + 'px) rotate(270deg) ',
    }[rot];
    this.box.style.transform = move + 'scale(' + s + ')';
  }
}

/* ----- PPTX speaker notes: read straight from the file (ppt/notesSlides), one text per slide ----- */
// Some presentations (Keynote / Canva / many templates) do not paint the background themselves but point at the theme's
// "background style" (<p:bgRef idx="1003">). The slide renderer reads that as a plain colour (black here) and loses the
// picture. So before loading, such a reference is rewritten into an ordinary picture background (<p:bgPr><a:blipFill>).
// Returns true when something was changed.
async function pptxThemeBackgrounds(zip) {
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const dirOf = (path) => path.slice(0, path.lastIndexOf('/') + 1);
  const resolve = (from, target) => {                       // 'ppt/slides/' + '../media/a.png' -> 'ppt/media/a.png'
    const parts = (target.startsWith('/') ? target.slice(1) : dirOf(from) + target).split('/'), out = [];
    for (const p of parts) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
    return out.join('/');
  };
  const relsPath = (part) => dirOf(part) + '_rels/' + part.slice(part.lastIndexOf('/') + 1) + '.rels';
  const readRels = async (part) => {
    const f = zip.file(relsPath(part)); if (!f) return [];
    const xml = await f.async('string'), list = [];
    for (const m of xml.matchAll(/<Relationship\b[^>]*>/g)) {
      const id = (m[0].match(/\bId="([^"]*)"/) || [])[1], type = (m[0].match(/\bType="([^"]*)"/) || [])[1], target = (m[0].match(/\bTarget="([^"]*)"/) || [])[1];
      if (id && target) list.push({ id, type: type || '', target: resolve(part, target) });
    }
    return list;
  };
  const kind = (rels, word) => rels.find((r) => r.type.endsWith('/' + word));
  const bgImage = {};                                         // theme part -> [image path or null, ...] for styles 1001, 1002, 1003
  const themeImages = async (theme) => {
    if (bgImage[theme]) return bgImage[theme];
    const xml = await zip.file(theme).async('string'), rels = await readRels(theme);
    const list = (xml.match(/<a:bgFillStyleLst>([\s\S]*?)<\/a:bgFillStyleLst>/) || [, ''])[1];
    const items = list.match(/<a:(solidFill|gradFill|blipFill|noFill|pattFill)\b[\s\S]*?<\/a:\1>/g) || [];
    return (bgImage[theme] = items.map((it) => {
      if (!it.startsWith('<a:blipFill')) return null;
      const id = (it.match(/r:embed="([^"]*)"/) || [])[1], r = rels.find((x) => x.id === id);
      return r ? r.target : null;
    }));
  };
  const themeOf = async (part) => {                           // slide -> layout -> master -> theme
    let cur = part;
    for (let i = 0; i < 3; i++) {
      const rels = await readRels(cur), th = kind(rels, 'theme');
      if (th) return th.target;
      const up = kind(rels, 'slideLayout') || kind(rels, 'slideMaster');
      if (!up) return null;
      cur = up.target;
    }
    return null;
  };
  let changed = false;
  const parts = Object.keys(zip.files).filter((n) => /^ppt\/(slides|slideLayouts|slideMasters)\/[^/]+\.xml$/.test(n));
  for (const part of parts) {
    let xml = await zip.file(part).async('string');
    const m = xml.match(/<p:bg>\s*<p:bgRef\b[^>]*\bidx="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/p:bgRef>)\s*<\/p:bg>/);
    if (!m || +m[1] < 1001) continue;
    const theme = await themeOf(part); if (!theme) continue;
    const img = (await themeImages(theme))[+m[1] - 1001];
    if (!img) continue;                                       // a plain colour or gradient: the renderer copes with those
    const id = 'rIdLecternBg';
    const relPath = relsPath(part);
    const from = dirOf(part).split('/').filter(Boolean), to = img.split('/');
    let k = 0; while (k < from.length && k < to.length - 1 && from[k] === to[k]) k++;
    const rel = from.slice(k).map(() => '..').concat(to.slice(k)).join('/');         // path of the image as seen from the part
    const entry = '<Relationship Id="' + id + '" Type="' + R_NS + '/image" Target="' + rel + '"/>';
    const old = zip.file(relPath) ? await zip.file(relPath).async('string') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    zip.file(relPath, old.replace('</Relationships>', entry + '</Relationships>'));
    xml = xml.replace(m[0], '<p:bg><p:bgPr><a:blipFill rotWithShape="1"><a:blip xmlns:r="' + R_NS + '" r:embed="' + id + '"/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>');
    zip.file(part, xml);
    changed = true;
  }
  return changed;
}

async function pptxNotes(zip) {
  const text = async (n) => { const f = zip.file(n); return f ? f.async('string') : ''; };
  const dom = (x) => new DOMParser().parseFromString(x, 'application/xml');
  const resolve = (base, target) => {
    if (target.startsWith('/')) return target.slice(1);
    const parts = base.split('/'); parts.pop();
    for (const seg of target.split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg); }
    return parts.join('/');
  };
  const rels = async (path) => {
    const dir = path.split('/'), file = dir.pop();
    const xml = await text(dir.join('/') + '/_rels/' + file + '.rels');
    const out = [];
    if (xml) for (const r of dom(xml).getElementsByTagName('Relationship')) {
      out.push({ id: r.getAttribute('Id'), type: r.getAttribute('Type') || '', target: resolve(path, r.getAttribute('Target') || '') });
    }
    return out;
  };
  const pres = dom(await text('ppt/presentation.xml'));
  const presRels = await rels('ppt/presentation.xml');
  const notes = [];
  for (const sld of pres.getElementsByTagName('p:sldId')) {
    const slide = (presRels.find((r) => r.id === sld.getAttribute('r:id')) || {}).target;
    let note = '';
    const link = slide ? (await rels(slide)).find((r) => /\/notesSlide$/.test(r.type)) : null;
    if (link) {
      const d = dom(await text(link.target));
      for (const sp of d.getElementsByTagName('p:sp')) {
        const ph = sp.getElementsByTagName('p:ph')[0];
        if (!ph || ph.getAttribute('type') !== 'body') continue;
        note = [...sp.getElementsByTagName('a:p')]
          .map((p) => [...p.getElementsByTagName('a:t')].map((t) => t.textContent).join(''))
          .join('\n').trim();
      }
    }
    notes.push(note);
  }
  return notes;
}

/* ----- PPTX: made ready for the slide library ----- */
// Some programs (a script that re-saves the file, an export) write the XML with the prefixes ns0:, ns1: … instead of
// p:, a:, r:. PowerPoint does not mind, but the slide library and our own readers look for "p:sldId" and the like.
// So the well-known namespaces get their usual prefixes back. Returns true when a part was changed.
const OOXML_PREFIX = {
  'http://schemas.openxmlformats.org/presentationml/2006/main': 'p',
  'http://schemas.openxmlformats.org/drawingml/2006/main': 'a',
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships': 'r',
  'http://schemas.openxmlformats.org/drawingml/2006/chart': 'c',
  'http://schemas.openxmlformats.org/drawingml/2006/diagram': 'dgm',
  'http://schemas.openxmlformats.org/drawingml/2006/picture': 'pic',
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main': 'w',
  'http://schemas.openxmlformats.org/spreadsheetml/2006/main': 'x',
  'http://schemas.openxmlformats.org/package/2006/relationships': '',            // the lists of links and of content types use no prefix at all
  'http://schemas.openxmlformats.org/package/2006/content-types': '',
};
async function ooxmlPrefixes(zip) {
  let changed = false;
  for (const f of zip.file(/\.(xml|rels)$/)) {
    let xml = await f.async('string');
    const head = xml.slice(0, 4000), declared = [...head.matchAll(/xmlns:(ns\d+)="([^"]+)"/g)];
    if (!declared.length) continue;
    let out = xml;
    for (const [, from, uri] of declared) {
      const to = OOXML_PREFIX[uri];
      if (to === undefined || new RegExp(to ? 'xmlns:' + to + '=' : '\\sxmlns="').test(out)) continue;   // not a known one, or the usual prefix is taken
      out = out.replace(new RegExp('xmlns:' + from + '=', 'g'), to ? 'xmlns:' + to + '=' : 'xmlns=')
        .replace(new RegExp('(</?)' + from + ':', 'g'), '$1' + (to ? to + ':' : ''))
        .replace(new RegExp('(\\s)' + from + ':(?=[\\w-]+=)', 'g'), '$1' + (to ? to + ':' : ''));
    }
    if (out !== xml) { zip.file(f.name, out); changed = true; }
  }
  return changed;
}

// [Content_Types].xml sometimes lists parts that are not in the file (leftovers of a script: slideMaster2 … 12 of a one-master
// file). PowerPoint ignores them, the slide library tries to read each one and fails. They are taken out of the list.
async function ooxmlDanglingParts(zip) {
  const f = zip.file('[Content_Types].xml');
  if (!f) return false;
  const xml = await f.async('string');
  const out = xml.replace(/<Override\b[^>]*\bPartName="\/([^"]+)"[^>]*\/>/g, (all, part) => (zip.file(part) ? all : ''));
  if (out === xml) return false;
  zip.file('[Content_Types].xml', out);
  return true;
}

// The file as the slide library should get it, with the slide proportions (16:9, 4:3 …) and the zip (for the notes).
/* PowerPoint keeps pictures pasted from Excel and Word (tables, charts) as EMF / WMF metafiles, which a browser cannot draw.
   Each one is turned into a PNG (small library, loaded only when a deck has such a picture) and every reference to it is updated. */
async function pptxMetafiles(zip) {
  const names = Object.keys(zip.files).filter((n) => /^ppt\/media\/[^/]+\.(emf|wmf)$/i.test(n));
  if (!names.length) return false;
  await lib('emf');
  const renamed = new Map();
  for (const n of names) {
    try {
      const png = await EmfConverter.toPng(await zip.file(n).async('arraybuffer'), 1600);
      if (!png) continue;
      const to = 'ppt/media/image-metafile-' + (renamed.size + 1) + '.png';       // the viewer library only reads files called ppt/media/image…
      zip.file(to, png.split(',')[1], { base64: true });
      zip.remove(n);
      renamed.set(n.split('/').pop(), to.split('/').pop());
    } catch (err) { console.warn('Metafile picture skipped', n, err); }
  }
  if (!renamed.size) return false;
  for (const n of Object.keys(zip.files).filter((x) => x.endsWith('.rels'))) {
    let xml = await zip.file(n).async('string'), changed = false;
    for (const [from, to] of renamed) { const next = xml.split('/' + from + '"').join('/' + to + '"'); if (next !== xml) { xml = next; changed = true; } }
    if (changed) zip.file(n, xml);
  }
  return true;
}

/* A table pasted from Excel often sits in the slide as an embedded Excel object: the slide only keeps a picture of it. The viewer library shows nothing for
   such an object, so the picture is put on the slide as an ordinary picture (same place, same size). */
async function pptxOleObjects(zip) {
  let changed = false;
  const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main', NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  for (const n of Object.keys(zip.files).filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x))) {
    const xml = await zip.file(n).async('string');
    if (!xml.includes('presentationml/2006/ole')) continue;
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) continue;
    let done = false;
    for (const gd of Array.from(doc.getElementsByTagNameNS(NS_A, 'graphicData'))) {
      if (!/presentationml\/2006\/ole$/.test(gd.getAttribute('uri') || '')) continue;
      const frame = gd.parentNode.parentNode;                                          // p:graphicFrame
      let box = frame; while (box.parentNode && box.parentNode.localName === 'Choice' || (box.parentNode && box.parentNode.localName === 'Fallback')) box = box.parentNode.parentNode;   // the whole mc:AlternateContent
      const root = box.localName === 'AlternateContent' ? box : frame;
      const pic = root.getElementsByTagNameNS(NS_P, 'pic')[0];
      const xfrm = frame.getElementsByTagNameNS(NS_P, 'xfrm')[0] || (pic && pic.getElementsByTagNameNS(NS_A, 'xfrm')[0]);
      const blip = pic && pic.getElementsByTagNameNS(NS_A, 'blip')[0];
      if (!blip || !xfrm) continue;
      const embed = blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || blip.getAttribute('r:embed');
      if (!embed) continue;
      const off = xfrm.getElementsByTagNameNS(NS_A, 'off')[0], ext = xfrm.getElementsByTagNameNS(NS_A, 'ext')[0];
      if (!off || !ext) continue;
      const out = new DOMParser().parseFromString('<p:pic xmlns:p="' + NS_P + '" xmlns:a="' + NS_A + '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:nvPicPr><p:cNvPr id="' + (9000 + (Math.random() * 900 | 0)) + '" name="Embedded object"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="' + embed + '"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="' + off.getAttribute('x') + '" y="' + off.getAttribute('y') + '"/><a:ext cx="' + ext.getAttribute('cx') + '" cy="' + ext.getAttribute('cy') + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>', 'application/xml').documentElement;
      root.parentNode.replaceChild(doc.importNode(out, true), root);
      done = true;
    }
    if (done) { zip.file(n, new XMLSerializer().serializeToString(doc)); changed = true; }
  }
  return changed;
}

/* PowerPoint's default table look ("Medium Style 2 – Accent 1") is built into PowerPoint, so a deck made by other programs may use it without describing it.
   When the file does not describe it, the description is added, so the table gets its header colour, stripes and white lines. */
const TABLE_STYLE_DEFAULT = '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}';
async function pptxTableStyle(zip) {
  let used = false;
  for (const n of Object.keys(zip.files).filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x))) { if ((await zip.file(n).async('string')).includes(TABLE_STYLE_DEFAULT)) { used = true; break; } }
  if (!used) return false;
  const path = 'ppt/tableStyles.xml', f = zip.file(path);
  if (!f) return false;
  let xml = await f.async('string');
  if (xml.includes('styleId="' + TABLE_STYLE_DEFAULT + '"')) return false;          // (the id also appears in def="…", which only names the default)
  const clr = (v, t) => '<a:solidFill><a:schemeClr val="' + v + '">' + (t ? '<a:tint val="' + t + '"/>' : '') + '</a:schemeClr></a:solidFill>';
  const line = (w) => '<a:ln w="' + w + '" cmpd="sng">' + clr('lt1') + '</a:ln>';
  const txt = (b, c) => '<a:tcTxStyle' + (b ? ' b="on"' : '') + '><a:fontRef idx="minor"><a:prstClr val="black"/></a:fontRef><a:schemeClr val="' + c + '"/></a:tcTxStyle>';
  const band = '<a:tcStyle><a:tcBdr/><a:fill>' + clr('accent1', 40000) + '</a:fill></a:tcStyle>';
  const strong = (edge) => txt(true, 'lt1') + '<a:tcStyle><a:tcBdr>' + (edge ? '<a:' + edge[0] + '>' + line(38100) + '</a:' + edge[0] + '>' : '') + '</a:tcBdr><a:fill>' + clr('accent1') + '</a:fill></a:tcStyle>';
  const style = '<a:tblStyle styleId="' + TABLE_STYLE_DEFAULT + '" styleName="Medium Style 2 - Accent 1"><a:wholeTbl>' + txt(false, 'dk1') + '<a:tcStyle><a:tcBdr>' +
    ['left', 'right', 'top', 'bottom', 'insideH', 'insideV'].map((e) => '<a:' + e + '>' + line(12700) + '</a:' + e + '>').join('') +
    '</a:tcBdr><a:fill>' + clr('accent1', 20000) + '</a:fill></a:tcStyle></a:wholeTbl><a:band1H>' + band + '</a:band1H><a:band2H><a:tcStyle><a:tcBdr/></a:tcStyle></a:band2H><a:band1V>' + band + '</a:band1V><a:band2V><a:tcStyle><a:tcBdr/></a:tcStyle></a:band2V><a:lastCol>' + strong() + '</a:lastCol><a:firstCol>' + strong() + '</a:firstCol><a:lastRow>' + strong(['top']) + '</a:lastRow><a:firstRow>' + strong(['bottom']) + '</a:firstRow></a:tblStyle>';
  if (/<a:tblStyleLst[^>]*\/>/.test(xml)) xml = xml.replace(/<a:tblStyleLst([^>]*)\/>/, '<a:tblStyleLst$1>' + style + '</a:tblStyleLst>');
  else if (xml.includes('</a:tblStyleLst>')) xml = xml.replace('</a:tblStyleLst>', style + '</a:tblStyleLst>');
  else return false;
  zip.file(path, xml);
  return true;
}

async function pptxPrepare(file) {
  await lib('pptx');
  let buf = await file.arrayBuffer(), ratio = 9 / 16, zip = null, slides = 0;
  try {
    zip = await JSZip.loadAsync(buf);
    let edited = await ooxmlPrefixes(zip);
    if (await ooxmlDanglingParts(zip)) edited = true;
    const xml = await zip.file('ppt/presentation.xml').async('string');
    const cx = xml.match(/<p:sldSz[^>]*\scx="(\d+)"/);
    const cy = xml.match(/<p:sldSz[^>]*\scy="(\d+)"/);
    if (cx && cy) ratio = Number(cy[1]) / Number(cx[1]);
    slides = (xml.match(/<p:sldId\s/g) || []).length;       // how many slides the file says it has (to notice if the viewer library lost some)
    if (await pptxThemeBackgrounds(zip)) edited = true;
    try { if (await pptxOleObjects(zip)) edited = true; if (await pptxTableStyle(zip)) edited = true; } catch (err) { console.warn('Objects/table style skipped', err); }
    try { if (await pptxMetafiles(zip)) edited = true; } catch (err) { console.warn('Metafiles skipped', err); }
    try { await lib('office'); if (await OFC.pptxDiagrams(zip)) edited = true; if (await OFC.pptxCharts(zip)) edited = true; } catch (err) { console.warn('SmartArt skipped', err); }
    if (edited) buf = await zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' });
  } catch (e) { /* assume 16:9, original file */ }
  return { buf, ratio, zip, slides };
}

/* ----- PPTX: one slide at a time ----- */
class PptxViewer extends BoxViewer {
  constructor(...args) { super(...args); this.hasOverview = true; }

  async open(file) {
    const { buf, ratio, zip, slides } = await pptxPrepare(file);
    this.buf = buf;

    this.setupBox(1280, Math.round(1280 * ratio));
    this.previewer = pptxPreview.init(this.box, { width: this.W, height: this.H, mode: 'slide' });
    await this.previewer.load(this.buf);
    this.total = this.previewer.slideCount;
    if (!this.total) {                                                    // opens, but there is nothing to show
      const err = new Error('no slides');
      err.friendly = ['This presentation has no slides', slides ? 'Its slides are damaged and could not be read. Open it in PowerPoint and save it again.' : 'The file is a valid presentation but it contains no slides. Open it in PowerPoint and check that it has slides.'];
      throw err;
    }
    if (slides > this.total) showToast('Only ' + this.total + ' of ' + slides + ' slides could be shown — the rest are damaged. Open the file in PowerPoint and save it again.', 7000);
    this.notes = zip ? await pptxNotes(zip).catch(() => []) : [];
    this.cur = 0;
    this.show();
    this.refit();
  }

  get count() { return this.total; }
  get index() { return this.cur; }
  get thumbRatio() { return this.H / this.W; }
  notesFor(i) { return (this.notes && this.notes[i]) || ''; }
  get hasNotes() { return !!this.notes && this.notes.some(Boolean); }
  label() { return 'Slide ' + (this.cur + 1) + ' of ' + this.total; }

  show() {
    this.previewer.removeCurrentSlide();
    this.previewer.renderSingleSlide(this.cur);
    this.onChange();
  }
  goTo(i) {
    i = clamp(i, 0, this.total - 1);
    if (i === this.cur) return;
    this.cur = i;
    this.show();
  }

  // Overview: slides are drawn by a second, hidden previewer so the visible slide never flickers
  async renderThumb(i, el) {
    this.thumbChain = (this.thumbChain || Promise.resolve()).then(async () => {
      if (!this.thumbPv) {
        this.thumbHost = h('div');
        Object.assign(this.thumbHost.style, { position: 'fixed', left: '-20000px', top: '0', width: this.W + 'px', height: this.H + 'px' });
        document.body.appendChild(this.thumbHost);
        this.thumbPv = pptxPreview.init(this.thumbHost, { width: this.W, height: this.H, mode: 'slide' });
        await this.thumbPv.load(this.buf);
      }
      this.thumbPv.removeCurrentSlide();
      this.thumbPv.renderSingleSlide(i);
      const box = slideCopy(this.thumbHost, this.W, this.H, el.clientWidth || 220);
      if (box) el.replaceChildren(box);
    }).catch((err) => console.warn('Thumbnail failed:', err));
    return this.thumbChain;
  }

  destroy() {
    try { if (this.previewer) this.previewer.destroy(); } catch (e) { /* fine */ }
    try { if (this.thumbPv) this.thumbPv.destroy(); } catch (e) { /* fine */ }
    if (this.thumbHost) this.thumbHost.remove();
    super.destroy();
  }
}

/* ----- Image ----- */
class ImageViewer extends BoxViewer {
  async open(file) {
    this.url = URL.createObjectURL(imageBlob(file));
    const img = new Image();
    img.src = this.url;
    await img.decode();
    this.setupBox(img.naturalWidth || 1000, img.naturalHeight || 700, 'image-holder');
    this.box.appendChild(img);
    this.refit();
  }
  label() { return this.W + ' × ' + this.H + ' px'; }
  destroy() { if (this.url) URL.revokeObjectURL(this.url); super.destroy(); }
}

/* ----- Shared base for scrolling content (DOCX, text) ----- */
class ScrollViewer extends BaseViewer {
  inkKey() { return 'doc'; }
  scrollRatio() {
    const max = this.stage.scrollHeight - this.stage.clientHeight;
    return max > 0 ? this.stage.scrollTop / max : 0;
  }
  // "Next" scrolls almost a screen; "first" and "last" jump
  go(where) {
    const st = this.stage;
    const step = st.clientHeight * 0.9;
    const top = { first: 0, prev: st.scrollTop - step, next: st.scrollTop + step, last: st.scrollHeight }[where];
    st.scrollTo({ top, behavior: where === 'prev' || where === 'next' ? 'smooth' : 'auto' });
  }
  seek(ratio) { this.stage.scrollTop = ratio * (this.stage.scrollHeight - this.stage.clientHeight); }
  progress() { return this.scrollRatio(); }
  // How big the text is drawn: the person's zoom (a viewer with a page width of its own overrides this)
  scale() { return this.view.zoom; }
  // Re-draw at the current size and keep the reading place
  refit() {
    if (!this.host) return;
    const before = this.scrollRatio();
    this.host.style.zoom = this.scale();
    this.stage.scrollTop = before * (this.stage.scrollHeight - this.stage.clientHeight);     // (not seek(): some viewers read it as a section)
    this.onChange();
  }
  label() { return 'Read ' + Math.round(this.scrollRatio() * 100) + '%'; }
  atStart() { return this.stage.scrollTop <= 2; }
  atEnd() { return this.stage.scrollTop + this.stage.clientHeight >= this.stage.scrollHeight - 2; }
  listenScroll() {
    this.onScroll = () => this.onChange();
    this.stage.addEventListener('scroll', this.onScroll, { passive: true });
  }
  destroy() {
    if (this.onScroll) this.stage.removeEventListener('scroll', this.onScroll);
    super.destroy();
  }
}

/* ----- DOCX pagination -----
   docx-preview starts a new page only at a hard page break, so the text between two breaks is one very tall "page".
   This cuts such a page into real sheets (the way Word lays them out): paragraphs and table rows that do not fit are
   moved to the next sheet, a long paragraph is split between two lines (never leaving one line alone), headings stay
   with the text after them, and a dark gap is drawn between the sheets. Returns how many sheets the page became. */
const DOCX_GAP = 28;
// Pictures anchored to a paragraph ("relative to paragraph"): put them at the paragraph's top + the offset
function placeAnchors(sec) {
  const list = sec.querySelectorAll('[data-dx-para]');
  if (!list.length) return;
  const t0 = sec.getBoundingClientRect().top;
  list.forEach((a) => {
    const p = a.closest('p');
    if (p) a.style.top = 'calc(' + (p.getBoundingClientRect().top - t0) + 'px + ' + a.getAttribute('data-dx-para') + ')';
  });
}
/* ----- Cutting a long Word section into real sheets (helpers first, then paginateDocx) ----- */
const dxMk = (tag, cls) => { const e = document.createElement(tag); e.className = cls; return e; };
const dxRel = (sec, el) => { const r = el.getBoundingClientRect(), t = sec.getBoundingClientRect().top; return { top: r.top - t, bottom: r.bottom - t }; };

// The lines of a paragraph, measured on the screen: [{ top, bottom }] (px from the top of the section)
function docxLineBoxes(sec, el) {
  const hidden = Array.from(el.querySelectorAll('[data-dx-abs]'));
  hidden.forEach((a) => { a.dataset.dxDisp = a.style.display; a.style.display = 'none'; });
  const range = document.createRange();
  range.selectNodeContents(el);
  const t0 = sec.getBoundingClientRect().top;
  const rects = Array.from(range.getClientRects()).filter((r) => r.height > 2).sort((a, b) => a.top - b.top || a.left - b.left);
  hidden.forEach((a) => { a.style.display = a.dataset.dxDisp; delete a.dataset.dxDisp; });
  const lines = [];
  for (const r of rects) {
    const top = r.top - t0, bottom = r.bottom - t0, last = lines[lines.length - 1];
    if (last && top < last.top + (last.bottom - last.top) * 0.6) { last.top = Math.min(last.top, top); last.bottom = Math.max(last.bottom, bottom); }
    else lines.push({ top, bottom });
  }
  // Glyph boxes of neighbouring lines can overlap (single line spacing): use evenly spaced line boxes instead
  if (lines.length > 1) {
    const gaps = lines.slice(1).map((l, i) => l.top - lines[i].top).filter((g) => g > 1).sort((a, b) => a - b);
    const d = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
    if (d) lines.forEach((l) => { if (l.bottom - l.top <= d * 1.3) { const c = (l.top + l.bottom) / 2; l.top = c - d / 2; l.bottom = c + d / 2; } });
  }
  return lines;
}

// Put `el` (with a spacer in front of it) exactly at `target` (px from the top of the section)
function docxPlaceAt(sec, el, spacer, target) {
  spacer.style.height = '0px';
  let t = dxRel(sec, el).top;
  spacer.style.height = Math.max(0, target - t) + 'px';
  t = dxRel(sec, el).top;
  if (Math.abs(t - target) > 0.5) spacer.style.height = Math.max(0, parseFloat(spacer.style.height) + target - t) + 'px';
}

// The things that are moved as one piece: paragraphs, table rows, other blocks (text in columns stays whole)
function docxUnits(articles) {
  const units = [];
  for (const art of articles) {
    if (art.style.columnCount && art.style.columnCount !== '1') { units.push({ kind: 'block', box: art, src: art, off: 0 }); continue; }
    for (const el of Array.from(art.children)) {
      if (el.tagName === 'TABLE') Array.from(el.rows).forEach((tr) => units.push({ kind: 'row', box: tr }));
      else units.push({ kind: el.tagName === 'P' ? 'p' : 'block', box: el, src: el, off: 0 });
    }
  }
  return units;
}
const docxIsHeading = (u) => u.kind === 'p' && /heading|title|заголов/i.test(u.box.className + ' ' + (u.box.getAttribute('data-style') || ''));

// A paragraph is cut in two: the first part stays (clipped to hA), the second is a clipped copy (hB) that starts the next sheet. Returns { clone, wrap, spacer, mb }
function docxSplitParagraph(u, hA, hB) {
  const clone = u.src.cloneNode(true);
  clone.removeAttribute('id');
  clone.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
  clone.querySelectorAll('[data-dx-abs]').forEach((e) => e.remove());
  clone.classList.add('dx-clone');
  const mb = u.mb !== undefined ? u.mb : (parseFloat(getComputedStyle(u.box).marginBottom) || 0);
  Object.assign(clone.style, { marginTop: (u.off - hA) + 'px', marginBottom: '0px', boxSizing: 'border-box' });
  const wrap = dxMk('div', 'dx-part');
  Object.assign(wrap.style, { overflow: 'hidden', height: hB + 'px', marginBottom: mb + 'px' });
  wrap.appendChild(clone);
  const spacer = dxMk('div', 'dx-sp');
  Object.assign(u.box.style, { boxSizing: 'border-box', height: hA + 'px', overflow: 'hidden', marginBottom: '0px' });
  u.box.after(spacer, wrap);
  return { clone, wrap, spacer, mb };
}

// A whole unit moves to the next sheet (a table row gets a spacer row)
function docxMoveToNextSheet(sec, u, target) {
  const spacer = u.kind === 'row' ? dxMk('tr', 'dx-sp') : dxMk('div', 'dx-sp');
  if (u.kind === 'row') {
    const td = document.createElement('td');
    td.colSpan = 99; td.style.cssText = 'padding:0;border:0;height:0';
    spacer.appendChild(td);
  } else u.box.style.marginTop = '0px';
  u.box.before(spacer);
  if (u.kind === 'row') {
    const td = spacer.firstChild;
    const t0 = dxRel(sec, u.box).top;
    td.style.height = Math.max(0, target - t0) + 'px';
    const t1 = dxRel(sec, u.box).top;
    if (Math.abs(t1 - target) > 0.5) td.style.height = Math.max(0, parseFloat(td.style.height) + target - t1) + 'px';
  } else docxPlaceAt(sec, u.box, spacer, target);
}

function paginateDocx(sec, P) {
  const articles = Array.from(sec.querySelectorAll(':scope > article'));
  if (!articles.length) return 1;
  if (sec.offsetHeight <= P + 3) return 1;
  const cs = getComputedStyle(sec);
  const padT = parseFloat(cs.paddingTop) || 0, padB = parseFloat(cs.paddingBottom) || 0;
  const G = DOCX_GAP, pitch = P + G;
  if (P - padT - padB < 120) return 1;
  const rel = (el) => dxRel(sec, el);
  const contentTop = (k) => k * pitch + padT;
  const contentBottom = (k) => k * pitch + P - padB;

  const units = docxUnits(articles);
  let k = 0;
  for (let i = 0; i < units.length; i++) {
    let u = units[i];
    for (let guard = 0; guard < 300; guard++) {
      const r = rel(u.box), bottom = contentBottom(k);
      const atTop = r.top <= contentTop(k) + 2;
      let fits = r.bottom <= bottom + 0.5;
      // a heading must not be the last thing on a sheet: its first line of text has to fit as well
      if (fits && docxIsHeading(u) && i + 1 < units.length && !atTop) {
        const nx = units[i + 1], nb = nx.kind === 'p' ? (docxLineBoxes(sec, nx.box)[0] || rel(nx.box)).bottom : rel(nx.box).bottom;
        if (nb > bottom + 0.5) fits = false;
      }
      if (fits) break;

      if (u.kind === 'p') {
        const all = docxLineBoxes(sec, u.src), br = rel(u.box);
        const lines = all.filter((l) => l.top >= br.top - 1 && l.top < br.bottom - 1);
        const L = lines.length;
        let m = lines.filter((l) => l.bottom <= bottom + 0.5).length;
        if (L >= 4) { if (m < 2 && !atTop) m = 0; else if (L - m < 2) m = L - 2; }
        else if (!atTop) m = 0;
        if (m >= 1 && m < L) {                              // split between line m-1 and line m
          const cut = (lines[m - 1].bottom + lines[m].top) / 2;
          const hA = cut - br.top, hB = br.bottom - cut;
          const part = docxSplitParagraph(u, hA, hB);
          k++;
          docxPlaceAt(sec, part.wrap, part.spacer, contentTop(k));
          u = units[i] = { kind: 'p', box: part.wrap, src: part.clone, off: u.off - hA, mb: part.mb };
          continue;
        }
        if (m === 0 && atTop) break;                        // does not fit even on an empty sheet: leave it
      } else if (atTop) break;                              // taller than a whole sheet: leave it

      k++;
      docxMoveToNextSheet(sec, u, contentTop(k));
    }
  }
  const pages = k + 1;
  if (pages > 1) {
    sec.style.minHeight = (pages * P + k * G) + 'px';
    for (let j = 0; j < k; j++) {
      const band = dxMk('div', 'dx-gap');
      Object.assign(band.style, { top: (j * pitch + P) + 'px', height: G + 'px' });
      sec.appendChild(band);
    }
  }
  sec.dataset.dxPages = String(pages);
  sec.dataset.dxPitch = String(pitch);
  return pages;
}

/* ----- DOCX: one long scrolling document ----- */
/* A single paragraph of hundreds of thousands of characters (a whole book pasted as one paragraph) makes the page layout crawl or freeze:
   100 000 characters take about 8 s, 300 000 never finish. Above DOCX_PARA_LIMIT the rest of that paragraph is left out. Returns { buf, cut } (cut = characters left out). */
const DOCX_PARA_LIMIT = 30000;
async function docxTrimLong(buf) {
  try {
    const zip = await JSZip.loadAsync(buf);
    const part = zip.file('word/document.xml');
    if (!part) return { buf, cut: 0 };
    let xml = await part.async('string'), cut = 0;
    if (xml.length < DOCX_PARA_LIMIT) return { buf, cut: 0 };
    xml = xml.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, (p) => {
      if (p.length < DOCX_PARA_LIMIT) return p;
      let seen = 0;
      return p.replace(/(<w:t(?: [^>]*)?>)([^<]*)(<\/w:t>)/g, (m, a, t, c) => {
        if (seen >= DOCX_PARA_LIMIT) { cut += t.length; return a + c; }
        const room = DOCX_PARA_LIMIT - seen;
        if (t.length <= room) { seen += t.length; return m; }
        cut += t.length - room; seen = DOCX_PARA_LIMIT;
        return a + t.slice(0, room) + '…' + c;
      });
    });
    if (!cut) return { buf, cut: 0 };
    zip.file('word/document.xml', xml);
    return { buf: await zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' }), cut };
  } catch (err) { console.warn('Long paragraph check skipped', err); return { buf, cut: 0 }; }
}

class DocxViewer extends ScrollViewer {
  constructor(...args) {
    super(...args);
    this.canFit = true; this.hasOverview = true;
    this.defaultFit = 'page';
  }

  async open(file) {
    await lib('docx');
    let buf = await file.arrayBuffer();
    // charts, shapes, SmartArt and Symbol bullets are turned into pictures / plain characters first (never fatal)
    try { await lib('office'); buf = await OFC.docxPrepare(buf); } catch (err) { console.warn('Word extras skipped', err); }
    const trimmed = await docxTrimLong(buf);
    buf = trimmed.buf;
    // (a moment later, so the "Press Esc" hint that comes with every first view does not replace it)
    if (trimmed.cut) setTimeout(() => { if (V.driver === this) showToast('One paragraph is extremely long: ' + trimmed.cut.toLocaleString('en-US') + ' characters at its end are not shown, so the page stays fast.', 8000); }, 2500);
    this.host = h('div', 'docx-host');
    this.put(this.host);
    await docx.renderAsync(buf, this.host, null, {
      className: 'docx', inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: false,
    });
    // A Word page that is only part of a "section" (long text between two hard page breaks) is cut into real sheets
    const sections = Array.from(this.host.querySelectorAll('section.docx'));
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { /* fine */ }
    await Promise.all(Array.from(this.host.querySelectorAll('img')).map((im) => (im.decode ? im.decode().catch(() => {}) : null)));
    this.natural = Math.max(...sections.map((p) => p.offsetWidth), 300);                 // page width at 100%
    const nominal = parseFloat(sections[0] && getComputedStyle(sections[0]).minHeight) || Math.min(...sections.map((p) => p.offsetHeight), 1123);
    this.pageH = Math.max(nominal, 300);
    const self = this;
    this.pages = [];
    for (const sec of sections) {
      let n = 1, pitch = this.pageH;
      try { n = paginateDocx(sec, this.pageH); } catch (err) { console.warn('Page layout failed', err); n = 1; }
      placeAnchors(sec);
      if (n > 1) pitch = Number(sec.dataset.dxPitch) || this.pageH;
      else if (sec.offsetHeight > this.pageH + 3) n = Math.ceil((sec.offsetHeight - 3) / this.pageH);   // could not be cut: count by height
      for (let k = 0; k < n; k++) {
        this.pages.push({
          sec, k, pitch,
          getBoundingClientRect() {
            const r = sec.getBoundingClientRect(), z = parseFloat(self.host.style.zoom) || 1, top = r.top + k * pitch * z;
            return { top, bottom: top + self.pageH * z, left: r.left, right: r.right, width: r.width, height: self.pageH * z };
          },
        });
      }
    }
    this.listenScroll();
    this.refit();
  }

  get count() { return this.pages ? this.pages.length : 1; }
  get thumbRatio() { return this.pageH / this.natural; }

  refit() {
    if (!this.host) return;
    const before = this.scrollRatio();
    const free = this.free();
    const byWidth = free.w / this.natural;
    const fit = this.view.fit === 'width' ? byWidth : Math.min(byWidth, free.h / (this.pageH + 24));
    this.host.style.zoom = Math.min(fit, 3) * this.view.zoom;
    this.stage.scrollTop = before * (this.stage.scrollHeight - this.stage.clientHeight);
    this.onChange();
  }

  // Which page is at the top of the screen right now
  currentIndex() {
    if (!this.pages || this.pages.length < 2) return 0;
    const edge = this.stage.getBoundingClientRect().top + this.stage.clientHeight * 0.35;
    let current = 0;
    this.pages.forEach((p, i) => { if (p.getBoundingClientRect().top <= edge) current = i; });
    return current;
  }

  label() {
    return this.pages.length > 1
      ? 'Page ' + (this.currentIndex() + 1) + ' of ' + this.pages.length
      : 'Read ' + Math.round(this.scrollRatio() * 100) + '%';
  }

  goTo(i) {
    const page = this.pages[clamp(i, 0, this.pages.length - 1)];
    if (!page) return;
    // the top bar floats over the stage: stop the page just below it
    const gap = Math.max(8, parseFloat(getComputedStyle(this.content).paddingTop) - 4);
    const top = page.getBoundingClientRect().top - this.stage.getBoundingClientRect().top + this.stage.scrollTop - gap;
    this.stage.scrollTo({ top, behavior: 'auto' });
  }

  async renderThumb(i, el) {
    const pg = this.pages[i];
    if (!pg) return;
    const wrapper = h('div', 'docx-wrapper');
    const clone = pg.sec.cloneNode(true);
    clone.style.cssText += ';margin:' + (-pg.k * pg.pitch) + 'px 0 0 0;box-shadow:none';
    wrapper.appendChild(clone);
    const host = h('div', 'clone-host docx-host');
    host.style.width = this.natural + 'px';
    host.style.height = this.pageH + 'px';
    host.style.overflow = 'hidden';
    host.style.transform = 'scale(' + ((el.clientWidth || 220) / this.natural) + ')';
    host.appendChild(wrapper);
    el.replaceChildren(host);
  }
}

/* ----- Plain text ----- */
class TextViewer extends ScrollViewer {
  async open(file) {
    const LIMIT = 1024 * 1024;                           // show the first 1 MB at most (more makes the page heavy: ~100 MB of memory per MB of text)
    const buffer = await file.slice(0, LIMIT).arrayBuffer();
    this.host = h('div', 'text-host');
    const page = h('div', 'text-page');
    const text = decodeText(buffer, file.size > LIMIT);
    const shown = this.format(text, file.size > LIMIT);       // subclasses may re-format the text (JSON)
    page.textContent = shown.text;
    this.host.appendChild(page);
    if (shown.note) this.host.appendChild(h('div', 'text-note', shown.note));
    else if (file.size > LIMIT) this.host.appendChild(h('div', 'text-note', 'Only the first 1 MB is shown.'));
    this.put(this.host);
    this.listenScroll();
    this.refit();
  }
  format(text) { return { text, note: '' }; }
}

// The spreadsheet viewer and the newer formats (xlsx, odp, odt, rtf, doc, ppt, heic, media, zip, json, epub) add themselves from app/modules/fmt-*.js and legacy.js
const VIEWER_CLASSES = { pdf: PdfViewer, pptx: PptxViewer, docx: DocxViewer, image: ImageViewer, text: TextViewer };
