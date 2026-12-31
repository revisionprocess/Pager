// The editor: state, history, drawing the canvas, touch gestures and sheets.
import { icon, PICKABLE } from './icons.js?v=20261230-6aa2264';
import { hit, place, insert, remove, setHeight, addRowBelow, rows, COLS } from './layout.js?v=20261230-6aa2264';
import { CTA_TEXT, CHART_SAMPLE, eventsInOrder, googleUrl, dateOf, chartRows, TYPES, THEMES, FONTS, newCard, nextName, videoLink, endAt, pageRows, SOCIALS, MENU_ICONS, newBlock, clean, cleanUrl, phoneUrl, emailUrl, socialUrl, uid, usedAssets } from './model.js?v=20261230-6aa2264';
import { MONTHS, DAYS, blockInner, blockStyle, headerInner, ctaInner, footerInner, menuItems, backdrop, siteStyle, renderSite, inkOn, contrast, backing, lastColor } from './render.js?v=20261230-6aa2264';
import { $, h, iconBtn, toast, sheet, closeSheet, sheetOpen, group, seg, toggle, field, stepper, slider, section, tabbed, swatches, rowsEditor } from './ui.js?v=20261230-6aa2264';
import { pick, importFile, importVideo, MAX_VIDEO } from './images.js?v=20261230-6aa2264';
import { makeFile, makeProject, readFile, unpack, slug } from './share.js?v=20261230-6aa2264';
import { makePdf } from './pdf.js?v=20261230-6aa2264';
import { VERSION, newer, update } from './version.js?v=20261230-6aa2264';
import * as store from './store.js?v=20261230-6aa2264';

let site, sel = null, undo = [], redo = [], lastKey = null, page, grid;
const block = (id = sel) => site.blocks.find((b) => b.id === id);
const ic = (n) => h('span', { className: 'i', html: icon(n) });

/** The app's mark: four squares' worth of dots. */
const MARK = '<svg class="mark" viewBox="0 0 18 18" aria-hidden="true"><circle cx="5" cy="5" r="3.2" fill="#ff5f57"/><circle cx="13" cy="5" r="3.2" fill="#febc2e"/><circle cx="5" cy="13" r="3.2" fill="#28c840"/><circle cx="13" cy="13" r="3.2" fill="#0a84ff"/></svg>';

/* ---------- state ---------- */
const snap = () => JSON.stringify({ name: site.name, theme: site.theme, header: site.header, cta: site.cta, footer: site.footer, end: site.end, blocks: site.blocks });

/** Every edit goes through here. Edits sharing a `key` (typing) undo as one step. */
function change(fn, key = null) {
  const before = snap();
  fn();
  if (snap() === before) return;
  if (!key || key !== lastKey) { undo.push(before); if (undo.length > 100) undo.shift(); }
  lastKey = key;
  redo = [];
  draw();
  save();
}
const edit = (id, patch, key) => change(() => { site.blocks = site.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)); }, key);

function travel(from, to) {
  if (!from.length) return;
  closeSheet();
  to.push(snap());
  Object.assign(site, JSON.parse(from.pop()));
  lastKey = null;
  if (!block()) sel = null;
  draw();
  save();
}

let saveT = null, unsaved = false;
// Other tabs with the same page open are told when it is saved, so none of them later puts back an old copy.
const tabs = window.BroadcastChannel ? new BroadcastChannel('page') : null;
let stale = false;
if (tabs) tabs.onmessage = (e) => { if (e.data === site?.id) { stale = true; catchUp(); } };
async function catchUp() {
  if (!stale || saveT || sheetOpen() || g || $('#editor').hidden) return;
  stale = false;
  const next = await store.get(site.id).catch(() => null), y = scrollY;
  if (next && !saveT) { await open(next); scrollTo(0, y); }
}
async function flush() {
  clearTimeout(saveT); saveT = null;
  order();
  try {
    await store.put({ ...site, updated: Date.now() });
    unsaved = false; stale = false;
    tabs?.postMessage(site.id);
  } catch {
    if (!unsaved) toast("This browser isn't saving your work. Use Publish to keep a copy.");
    unsaved = true;
  }
}
function save() { clearTimeout(saveT); saveT = setTimeout(flush, 400); }
addEventListener('pagehide', () => saveT && flush());
document.addEventListener('visibilitychange', () => { if (!document.hidden) catchUp(); else if (saveT) flush(); });

async function open(next) {
  if (saveT) await flush();
  site = clean(next);
  const use = usedAssets(site); // photos no longer used are dropped on open, so undo stays safe while editing
  for (const k of Object.keys(site.assets)) if (!(k in use)) delete site.assets[k];
  undo = []; redo = []; lastKey = null; sel = null;
  try { localStorage.setItem('fourby:last', site.id); } catch { /* private mode */ }
  $('#canvas').replaceChildren();
  draw(); order();
  // Events used to be drawn as a month; the list is shorter, so close the space that leaves.
  site.blocks.filter((b) => b.type === 'calendar' && b.auto).forEach((b) => autofit(b.id));
  undo = []; lastKey = null; chrome();
  scrollTo(0, 0);
}

/* ---------- drawing ---------- */
const cell = () => grid.clientWidth / COLS;
const press = (fn) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };
const setHTML = (el, html) => { if (el._html !== html) { el.innerHTML = html; el._html = html; } };

function draw(blocks = site.blocks) {
  if (!$('#canvas .site')) {
    $('#canvas').innerHTML = '<div class="site" data-editing><div class="back" style="display:contents"></div><div class="phone"><div class="page"><div class="head"></div><div class="grid"></div><div class="endbar" role="slider" tabindex="0" aria-valuemin="0" aria-orientation="vertical" aria-label="Page length in rows"></div><div class="ctaw" role="button" tabindex="0" aria-label="Call to action"></div><div class="foot" role="button" tabindex="0" aria-label="Footer"></div></div></div></div><div class="tip">Hold a block until it lifts to move it. Drag “Page ends here” to set how long your page is.</div>';
    page = $('#canvas .page'); grid = $('#canvas .grid');
    grid.addEventListener('pointerdown', down);
    grid.addEventListener('click', () => { const d = tapped; tapped = null; if (d) tap(d); });
    grid.addEventListener('contextmenu', (e) => e.preventDefault());
    $('.head', page).addEventListener('click', (e) => {
      const c = e.target.closest('[data-cell]');
      if (c) contactSheet(c.dataset.cell); else logoSheet();
    });
    endbar($('.endbar', page));
    $('.ctaw', page).addEventListener('click', () => footerSheet());
    $('.ctaw', page).addEventListener('keydown', press(() => footerSheet()));
    $('.foot', page).addEventListener('click', () => footerSheet(true));
    $('.foot', page).addEventListener('keydown', press(() => footerSheet(true)));
  }
  const root = $('#canvas .site'), css = siteStyle(site);
  if (root._css !== css) { root.setAttribute('style', css); root._css = css; }
  setHTML($('.head', page), headerInner(site, true, menuShown) || `<div class="hd">${icon('camera')}</div>`);

  setHTML($('.foot', page), footerInner(site));
  $('.foot', page).setAttribute('aria-label', `${$('.foot', page).textContent.trim()} Footer`.trim());
  setHTML($('.ctaw', page), ctaInner(site, true));
  setHTML($('.back', root), backdrop(site));

  const old = new Map([...grid.querySelectorAll('.b')].map((el) => [el.dataset.id, el]));
  for (const b of blocks) {
    let el = old.get(b.id);
    if (!el) {
      el = h('div', { className: 'b', tabIndex: 0, role: 'button' }, h('div', { className: 'c' }));
      el.dataset.id = b.id;
      el.addEventListener('keydown', keys);
      grid.append(el);
    }
    old.delete(b.id);
    const st = blockStyle(b);
    if (el._st !== st) { for (const kv of st.split(';')) el.style.setProperty(...kv.split(':')); el._st = st; }
    setHTML(el.firstChild, blockInner(b, site, true));
    const words = el.firstChild.textContent.replace(/\s+/g, ' ').trim();
    el.setAttribute('aria-label', `${words ? `${words.slice(0, 120)}, ` : ''}${TYPES[b.type].label} block`);
    el.classList.toggle('sel', b.id === sel);
    const rz = $('.rz', el);
    if (b.id === sel && !rz) el.append(h('div', { className: 'rz' }));
    else if (b.id !== sel) rz?.remove();
  }
  old.forEach((el) => el.remove());
  // While a block is in hand there is always a free row below to drop it in.
  const n = Math.max(rows(blocks), site.end, g?.mode ? rows(g.now) + 1 : 0);
  grid.style.setProperty('--rows', n);
  // Open space at the end of the page invites something to go there.
  const free = rows(blocks);
  let more = $('.more', grid);
  if (g?.mode || n <= free) more?.remove();
  else {
    if (!more) {
      more = h('button', { type: 'button', className: 'more', onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addSheet({ x: 0, y: rows(site.blocks) }); } } }, ic('plus'), 'Tap here to add content');
      grid.append(more);
    }
    more.style.setProperty('--at', free);
  }
  const bar = $('.endbar', page);
  bar.setAttribute('aria-valuenow', n); bar.setAttribute('aria-valuetext', `${n} row${n === 1 ? '' : 's'}`);
  setHTML(bar, `${icon('chevron-up')}<span>${bar.classList.contains('on') ? `${n} row${n === 1 ? '' : 's'}` : 'Page ends here'}</span>${icon('chevron-down')}`);
  chrome();
}

/** Keep blocks in reading order for keyboards and screen readers, once things have settled. */
function order() {
  if (g || !grid) return;
  const els = [...grid.querySelectorAll('.b')], at = new Map(site.blocks.map((b) => [b.id, b.y * COLS + b.x]));
  const want = [...els].sort((a, b) => at.get(a.dataset.id) - at.get(b.dataset.id));
  if (want.every((el, i) => el === els[i])) return;
  const had = grid.contains(document.activeElement) && document.activeElement;
  grid.append(...want, ...grid.querySelectorAll('.more'));
  if (had) had.focus({ preventScroll: true });
}

function chrome() {
  $('#top').replaceChildren(h('div', {},
    h('button', { type: 'button', className: 'name', onclick: sitesSheet, 'aria-label': `${site.name}. My pages` }, h('span', { className: 'dots4', html: MARK }), h('span', {}, site.name), ic('chevron-down')),
    h('button', { type: 'button', className: 'ib', 'aria-label': 'Undo', disabled: !undo.length, onclick: () => travel(undo, redo) }, ic('undo-2')),
    h('button', { type: 'button', className: 'ib', 'aria-label': 'Redo', disabled: !redo.length, onclick: () => travel(redo, undo) }, ic('redo-2')),
    h('button', { type: 'button', className: 'share', onclick: publishSheet }, 'Publish')));
  const btn = (i, label, onclick, className = '') => h('button', { type: 'button', className, onclick }, ic(i), label);
  $('#dock').replaceChildren(...(sel ? [
    block().type === 'slot' ? btn('plus', 'Add', () => editSheet(), 'main') : btn('pencil', 'Edit', () => editSheet(), 'main'),
    btn('copy', 'Copy', duplicate),
    btn('arrow-down-to-line', 'Space below', () => change(() => { const end = pageRows(site) + 1; site.blocks = addRowBelow(site.blocks, sel); site.end = end; })),
    btn('trash-2', 'Delete', removeSel, 'red'),
    btn('check', 'Done', () => select(null), 'ok'),
  ] : [
    btn('plus', 'Add', () => addSheet(), 'main'),
    btn('palette', 'Style', styleSheet),
    btn('link', 'Links', () => contactSheet()),
    btn('rectangle-horizontal', 'Footer', () => footerSheet()),
    btn('play', 'Preview', preview),
  ]));
}

function select(id) { if (sel !== id) { sel = id; lastKey = null; } draw(); }
function reveal(id) {
  requestAnimationFrame(() => {
    const el = grid.querySelector(`[data-id="${id}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect(), top = 64;
    const bottom = sheetOpen() ? innerHeight * 0.44 : innerHeight - 100;
    if (r.top < top || r.bottom > bottom) scrollBy({ top: r.top - top - 8, behavior: 'smooth' });
  });
}
function duplicate() {
  const b = block(), copy = { ...structuredClone(b), id: uid(), y: b.y + b.h };
  change(() => { site.blocks = place([...site.blocks, copy], copy.id, {}); sel = copy.id; });
  reveal(copy.id);
}
function removeSel() {
  const id = sel;
  closeSheet();
  change(() => { site.blocks = remove(site.blocks, id); sel = null; });
}

/** Text and lists take as many rows as their words need. */
function autofit(id, key) {
  const b = block(id), el = grid.querySelector(`[data-id="${id}"] .fitme`);
  if (!el || !b) return;
  const box = el.closest('.b');
  box.style.transition = 'none'; // measure where it is going, not halfway through growing
  const t = getComputedStyle(el.parentElement), gap = grid.clientWidth / COLS * b.h - el.closest('.in').offsetHeight;
  const need = Math.max(1, Math.ceil((el.offsetHeight + parseFloat(t.paddingTop) + parseFloat(t.paddingBottom) + gap - 3) / cell()));
  box.style.transition = '';
  const want = b.auto ? need : Math.max(b.h, need);
  if (want !== b.h) change(() => { site.blocks = setHeight(site.blocks, id, want); }, key);
}
const refit = (key) => site.blocks.filter((b) => 'auto' in b).forEach((b) => {
  const { auto, h: was } = b; // theme changes may only grow blocks, never pull the layout up
  const el = grid.querySelector(`[data-id="${b.id}"] .fitme`);
  if (el && el.offsetHeight > was * cell() - 2) { autofit(b.id, key); block(b.id).auto = auto; }
});

/* ---------- where the page ends ---------- */
function endbar(bar) {
  let d = null;
  const set = (n, from = site.blocks) => change(() => { Object.assign(site, endAt(from, n)); }, 'end');
  const track = () => set(d.n + Math.round((d.y - d.y0 + scrollY - d.sy) / cell()), d.blocks); // dragging back down brings plus signs back
  const roll = () => {
    if (!d) return;
    const dy = d.y - d.y0, v = d.y > innerHeight - 110 && dy > 10 ? 6 : d.y < 110 && dy < -10 ? -6 : 0;
    if (v) { scrollBy(0, v); track(); }
    requestAnimationFrame(roll);
  };
  bar.addEventListener('pointerdown', (e) => {
    if (sel) select(null);
    lastKey = null;
    d = { n: pageRows(site), blocks: site.blocks, y0: e.clientY, y: e.clientY, sy: scrollY };
    bar.setPointerCapture(e.pointerId);
    // Hold the scroll height: a page that shrinks mid-drag would slide out from under the finger.
    $('#canvas').style.minHeight = `${$('#canvas').offsetHeight}px`;
    bar.classList.add('on'); draw();
    requestAnimationFrame(roll);
  });
  bar.addEventListener('pointermove', (e) => { if (d) { d.y = e.clientY; track(); } });
  const stop = () => { if (!d) return; d = null; lastKey = null; bar.classList.remove('on'); $('#canvas').style.minHeight = ''; draw(); };
  bar.addEventListener('pointerup', stop);
  bar.addEventListener('pointercancel', stop);
  bar.addEventListener('keydown', (e) => { const v = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (v) { e.preventDefault(); set(pageRows(site) + v); } });
}

/* ---------- touch ---------- */
const HOLD = 750; // how long to press before a block lifts, so scrolling never drags one by accident
let g = null; // the gesture in progress
let tapped = null; // handled on click, so the same tap can't also hit a sheet it opens
function down(e) {
  if (g || e.button) return;
  tapped = null;
  const el = e.target.closest('.b');
  g = {
    id: el?.dataset.id, el, pid: e.pointerId, x: e.clientX, y: e.clientY, sy: scrollY, cx: e.clientX, cy: e.clientY,
    more: !!e.target.closest('.more'), mode: null, resize: !!e.target.closest('.rz'),
  };
  if (el && !g.resize) {
    g.timer = setTimeout(() => lift(), HOLD);
    g.cue = setTimeout(() => el.classList.add('hold'), 200); // it sinks a little while you wait
  }
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}
const unhold = (d) => { clearTimeout(d.timer); clearTimeout(d.cue); d.el?.classList.remove('hold'); };
function lift() {
  unhold(g);
  if (sheetOpen()) closeSheet();
  if (sel !== g.id) select(g.id);
  g.mode = g.resize ? 'resize' : 'move';
  g.base = site.blocks;
  g.b = block(g.id);
  g.now = g.base;
  if (g.mode === 'move') {
    g.el.classList.add('lift');
    g.ghost = h('div', { className: 'ghost', style: blockStyle(g.b) });
    grid.prepend(g.ghost);
    navigator.vibrate?.(8);
  }
  requestAnimationFrame(edgeScroll);
}
function move(e) {
  if (!g || e.pointerId !== g.pid) return;
  g.cx = e.clientX; g.cy = e.clientY;
  if (!g.mode) {
    if (Math.hypot(g.cx - g.x, g.cy - g.y) < (g.resize ? 4 : 10)) return;
    g.moved = true;
    if (g.resize) lift();
    else return unhold(g);
  }
  track();
}
function track() {
  const dx = g.cx - g.x, dy = g.cy - g.y + scrollY - g.sy, c = cell(), { b } = g;
  if (g.mode === 'move') {
    g.el.style.transform = `translate(${dx}px,${dy}px) scale(1.02)`;
    g.now = place(g.base, g.id, { x: b.x + Math.round(dx / c), y: b.y + Math.round(dy / c) });
    const t = g.now.find((k) => k.id === g.id);
    for (const kv of blockStyle(t).split(';')) g.ghost.style.setProperty(...kv.split(':'));
    draw(g.now.map((k) => (k.id === g.id ? b : k)));
  } else {
    const w = Math.min(COLS - b.x, Math.max(TYPES[b.type].min, b.w + Math.round(dx / c)));
    const ht = Math.max(1, b.h + Math.round(dy / c));
    g.now = place(g.base, g.id, { w, h: ht }, { tidy: false }).map((k) => (k.id === g.id && 'auto' in k && ht !== b.h ? { ...k, auto: false } : k));
    draw(g.now);
  }
}
function edgeScroll() {
  if (!g?.mode) return;
  const dy = g.cy - g.y; // only scroll toward an edge the finger is heading for
  const v = g.cy > innerHeight - 110 && dy > 10 ? 7 : g.cy < 110 && dy < -10 ? -7 : 0;
  if (v) { scrollBy(0, v); track(); }
  requestAnimationFrame(edgeScroll);
}
function up(e) {
  if (!g || e.pointerId !== g.pid) return;
  const d = g;
  unhold(d);
  g = null;
  removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
  if (d.mode) {
    d.el.classList.remove('lift');
    d.el.style.transform = '';
    d.ghost?.remove();
    if (e.type !== 'pointercancel') change(() => { site.blocks = d.now; });
    draw();
    if (d.mode === 'resize') autofit(d.id);
  } else if (e.type === 'pointerup' && !d.moved) tapped = d;
}
function tap(d) {
  if (d.id) {
    if (d.id === sel && !sheetOpen()) editSheet();
    else { closeSheet(); select(d.id); if (block().type === 'slot') editSheet(); else if (needsPhotos(block()) || needsVideo(block())) editSheet(); }
    return;
  }
  if (d.more) { closeSheet(); select(null); return addSheet({ x: 0, y: rows(site.blocks), col: Math.min(3, Math.floor((d.x - grid.getBoundingClientRect().left) / cell())) }); }
  if (sel || sheetOpen()) { closeSheet(); return select(null); }
  const r = grid.getBoundingClientRect();
  addSheet({ x: Math.min(3, Math.floor((d.x - r.left) / cell())), y: Math.floor((d.y - r.top) / cell()) });
}
// Once a block is in hand the page must not scroll under it.
document.addEventListener('touchmove', (e) => { if (g?.mode && e.cancelable) e.preventDefault(); }, { passive: false });

function keys(e) {
  const id = e.currentTarget.dataset.id, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (sel === id) editSheet(); else select(id); }
  if (sel !== id) return;
  if (e.key === 'Delete' || e.key === 'Backspace') removeSel();
  if (d) { e.preventDefault(); const b = block(); change(() => { site.blocks = place(site.blocks, id, { x: b.x + d[0], y: b.y + d[1] }); }); }
}
addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /INPUT|TEXTAREA/.test(e.target.tagName) || $('#editor').hidden) return;
  e.preventDefault();
  if (e.shiftKey) travel(redo, undo); else travel(undo, redo);
});

/* ---------- photos ---------- */
const needsPhotos = (b) => (b.type === 'image' && !b.src) || (b.images && !b.images.length);
const needsVideo = (b) => b.type === 'video' && !b.src && !videoLink(b.link);
async function fillVideo(id) {
  const home = site.id, [f] = await pick(false, 'video/*');
  if (!f) return;
  toast('Adding video…');
  try {
    const { url, poster, ratio } = await importVideo(f), b = block(id);
    if (!b || site.id !== home) return;
    const k = uid(), p = poster && uid();
    site.assets[k] = url; if (p) site.assets[p] = poster;
    change(() => {
      const first = !b.src;
      site.blocks = site.blocks.map((q) => (q.id === id ? { ...q, src: k, poster: p } : q));
      if (first && b.w === 4) site.blocks = setHeight(site.blocks, id, Math.min(6, Math.max(1, Math.round(4 * ratio))));
    });
    toast('Video added');
  } catch (e) {
    toast(e.message === 'too big' ? `That video is over ${MAX_VIDEO} MB. Trim it, or paste a YouTube or Vimeo link.` : "This browser can't play that video. Try an MP4, or paste a link.");
  }
}
async function addPhotos(multiple) {
  const home = site.id, files = await pick(multiple), out = [], fresh = {};
  if (files.length > 1) toast(`Adding ${files.length} photos…`);
  for (const f of files) {
    try {
      const { url, ratio } = await importFile(f), k = uid();
      fresh[k] = url;
      out.push({ k, ratio });
    } catch { toast(`Couldn't open ${f.name}. Try a JPG or PNG.`); }
  }
  if (site.id !== home) return []; // another page was opened meanwhile
  Object.assign(site.assets, fresh);
  return out;
}
async function fillPhotos(id) {
  const many = block(id).type !== 'image', got = await addPhotos(many), b = block(id);
  if (!got.length || !b) return;
  if (many) edit(id, { images: [...b.images, ...got.map((p) => p.k)] });
  else change(() => {
    const first = !b.src;
    site.blocks = site.blocks.map((k) => (k.id === id ? { ...k, src: got[0].k } : k));
    if (first && b.w === 4) site.blocks = setHeight(site.blocks, id, Math.min(6, Math.max(1, Math.round(4 * got[0].ratio))));
  });
}

/* ---------- sheets ---------- */
/** Add a block. Given an empty square, the new block takes its exact place and size. */
function addSheet(at) {
  const slot = at?.type === 'slot' && at;
  const { col, ...place0 } = at || {}; // small things land where the finger was, wide ones start at the left
  const spot = (at && place0) || (sel ? { x: 0, y: block().y + block().h } : { x: 0, y: rows(site.blocks) });
  const add = (type, extra = {}) => {
    const { min } = TYPES[type];
    let at4 = null, used = slot ? [slot] : [];
    if (slot && ['accordion', 'prices', 'calendar', 'chart'].includes(type)) { // these read best full width, so take in empty neighbors
      const wide = { id: '', x: 0, y: slot.y, w: COLS, h: slot.h }, met = site.blocks.filter((k) => hit(k, wide));
      if (met.every((k) => k.type === 'slot')) { at4 = { x: 0, w: COLS }; used = met; }
    }
    const b = newBlock(type, slot ? { ...extra, x: slot.x, y: slot.y, w: Math.max(min, slot.w), h: slot.h, ...at4 } : { ...spot, ...(col && TYPES[type].w === 1 ? { x: col } : {}), ...extra });
    if (slot && !at4 && 'auto' in b) b.auto = false; // keep the size of the square it fills
    const key = `add.${b.id}`;
    change(() => {
      site.blocks = slot ? place([...site.blocks.filter((k) => !used.includes(k)), b], b.id, {}) : insert(site.blocks, b, min);
      sel = b.id;
    }, key);
    autofit(b.id, key);
    editSheet(type === 'text');
    if (needsPhotos(b)) fillPhotos(b.id).then(() => sheetOpen() && sel === b.id && editSheet());
  };
  const hint = slot && { title: ['Add a title', 'heading-2', () => add('text', { style: 'h2' })], icon: ['Add an icon', 'smile', () => add('icon')] }[slot.hint];
  const tile = (label, i, on) => h('button', { type: 'button', onclick: on }, ic(i), label);
  sheet({
    title: 'Add', done: 'Cancel', body: h('div', { style: 'display:contents' },
      hint && h('button', { type: 'button', className: 'big', onclick: hint[2] }, ic(hint[1]), hint[0]),
      h('div', { className: 'tiles' },
        tile('H1 title', 'heading-1', () => add('text', { style: 'h1' })),
        tile('H2 title', 'heading-2', () => add('text', { style: 'h2' })),
        tile('Text', 'type', () => add('text')),
        ...['list', 'image', 'video', 'gallery', 'slides', 'button', 'accordion', 'calendar', 'prices', 'divider', 'icon', 'chart'].map((t) => tile(TYPES[t].label, TYPES[t].icon, () => add(t)))),
      slot && h('button', { type: 'button', className: 'line red', onclick: () => { sel = slot.id; removeSel(); } }, ic('trash-2'), 'Delete this square')),
  });
}

const linkCheck = (v) => (v.trim() && !cleanUrl(v) ? "That doesn't look like a link. Try something like example.com" : '');
const linkField = (value, on, label = 'Link') => field(label, value, on, { type: 'text', inputMode: 'url', autocapitalize: 'none', spellcheck: false, placeholder: 'Website, email or phone', check: linkCheck });

function iconPicker(label, value, on, optional, names = PICKABLE) {
  const box = h('div', { className: 'icons', role: 'group', 'aria-label': label });
  const add = (n, inner) => box.append(h('button', {
    type: 'button', 'aria-label': n ? n.replace(/-/g, ' ') : 'No icon', 'aria-pressed': String(n === value),
    onclick: (e) => { [...box.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); on(n); },
  }, inner));
  if (optional) add('', h('span', { className: 'none-i' }, 'None'));
  names.forEach((n) => add(n, ic(n)));
  return group(label, box);
}

/** One input in a row of a list, writing straight into its item. */
const entry = (it, k, label, changed, area, type = 'text') => h(area ? 'textarea' : 'input', {
  type: area ? null : type, value: it[k] || '', placeholder: label, 'aria-label': label, autocomplete: 'off', className: area === 'long' ? 'long' : area ? 'short' : '', rows: area === 'long' ? 6 : null,
  oninput: (e) => { it[k] = e.target.value; changed(); },
});

/** A month to tap days on, with the events listed below it. Only the editor shows the month; the page shows the list. */
function eventsEditor(b, save) {
  const items = structuredClone([...eventsInOrder(b), ...b.events.filter((e) => !dateOf(e.date))]), box = h('div', { style: 'display:contents' });
  const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const now = new Date(), today = iso(now.getFullYear(), now.getMonth(), now.getDate());
  const dated = items.filter((e) => e.date), first = dateOf((dated.find((e) => e.date >= today) || dated[dated.length - 1] || { date: today }).date);
  let y = first.getFullYear(), m = first.getMonth(), list;
  const month = h('div', { className: 'cal', role: 'group', 'aria-label': 'Calendar' });
  const changed = () => { save(structuredClone(items)); drawMonth(); };
  const turn = (d) => () => { const k = new Date(y, m + d, 1); y = k.getFullYear(); m = k.getMonth(); drawMonth(); };
  const show = (it) => {
    const row = list.querySelectorAll('.row')[items.indexOf(it)];
    row.querySelector('input').focus({ preventScroll: true });
    row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const pickDay = (date) => () => {
    let it = items.find((e) => e.date === date);
    if (!it) { it = { date, time: '', title: '', text: '', url: '' }; items.push(it); items.sort((p, q) => (p.date < q.date ? -1 : p.date > q.date ? 1 : 0)); changed(); drawList(); }
    show(it);
  };
  const drawMonth = () => {
    const on = new Set(items.map((e) => e.date)), n = new Date(y, m + 1, 0).getDate();
    month.replaceChildren(
      h('div', { className: 'cal-h' }, iconBtn('chevron-left', 'Earlier month', turn(-1)), h('strong', {}, `${MONTHS[m]} ${y}`), iconBtn('chevron-right', 'Later month', turn(1))),
      h('div', { className: 'cal-g' }, DAYS.map((d) => h('b', {}, d[0])), Array.from({ length: new Date(y, m, 1).getDay() }, () => h('i')),
        Array.from({ length: n }, (_, i) => {
          const date = iso(y, m, i + 1), has = on.has(date);
          return h('button', { type: 'button', className: `${has ? 'on' : ''}${date === today ? ' now' : ''}`, 'aria-label': `${MONTHS[m]} ${i + 1}${has ? ', has an event' : ''}`, onclick: pickDay(date) }, String(i + 1));
        })));
  };
  const drawList = () => {
    const next = rowsEditor('Events', items, {
      fixed: true, add: 'Add event', make: () => ({ date: today, time: '', title: '', text: '', url: '' }), on: changed,
      draw: (it, edited) => [entry(it, 'title', 'Event title', edited), h('div', { className: 'duo even' }, entry(it, 'date', 'Date', edited, false, 'date'), entry(it, 'time', 'Time, like 6:30 PM', edited)),
        entry(it, 'text', 'Description, shown when opened', edited, true), entry(it, 'url', 'Link (optional)', edited)],
    });
    if (list) list.replaceWith(next); else box.append(next);
    list = next;
  };
  box.append(month, h('div', { className: 'note' }, 'Tap a day to add an event. Visitors don’t see this month view: they get your events in date order, and tap one to read its description.'));
  drawMonth(); drawList();
  return box;
}

function photoStrip(id) {
  const b = block(id);
  const set = (images) => { edit(id, { images }); wrap.replaceWith(photoStrip(id)); };
  const wrap = h('div', { className: 'grp' },
    b.images.length > 0 && h('div', { className: 'pics' }, b.images.map((k, i) => h('div', {},
      h('img', { src: site.assets[k], alt: `Photo ${i + 1}` }),
      iconBtn('x', `Remove photo ${i + 1}`, () => set(b.images.filter((_, j) => j !== i))),
      i > 0 && iconBtn('chevron-left', `Move photo ${i + 1} earlier`, () => { const n = [...b.images]; n.splice(i - 1, 0, n.splice(i, 1)[0]); set(n); }, 'fwd')))),
    h('button', { type: 'button', className: 'line', onclick: () => fillPhotos(id).then(() => wrap.isConnected && wrap.replaceWith(photoStrip(id))) }, ic('plus'), 'Add photos'));
  return wrap;
}

function editSheet(focus) {
  const id = sel, b = block();
  if (b.type === 'slot') return addSheet(b);
  const set = (k, refitText) => (v) => { edit(id, { [k]: v }, `${id}.${k}`); if (refitText) autofit(id, `${id}.${k}`); };
  const looks = [['solid', 'Solid'], ['soft', 'Soft'], ['outline', 'Outline']];
  const parts = {
    text: () => [
      field('Text', b.text, set('text', true), { area: true, placeholder: 'Write something' }),
      seg('Style', [['h1', 'Title'], ['h2', 'Heading'], ['h3', 'Sub'], ['body', 'Body'], ['small', 'Small']], b.style, set('style', true)),
      h('div', { className: 'two' },
        seg('Align', [['left', 'Left', 'align-left'], ['center', 'Center', 'align-center'], ['right', 'Right', 'align-right']], b.align, set('align')),
        seg('Position', [['top', 'Top'], ['middle', 'Mid'], ['bottom', 'Low']], b.valign, set('valign'))),
    ],
    image: () => [
      h('button', { type: 'button', className: b.src ? 'line' : 'big', onclick: () => fillPhotos(id).then(() => sel === id && sheetOpen() && editSheet()) }, ic('image'), b.src ? 'Replace photo' : 'Choose photo'),
      seg('Fit', [['cover', 'Fill the squares'], ['contain', 'Show whole photo']], b.fit, set('fit')),
      seg('Shape', [['theme', 'Match style'], ['square', 'Square'], ['circle', 'Circle']], b.shape, set('shape')),
      toggle('Stretch to screen edge', b.bleed, set('bleed')),
      linkField(b.url, set('url'), 'Link when tapped'),
      field('Description', b.alt, set('alt'), { placeholder: 'For people who use screen readers' }),
    ],
    video: () => {
      const again = () => sel === id && sheetOpen() && editSheet();
      const cover = async () => { const [p] = await addPhotos(false); if (p) { edit(id, { poster: p.k }); again(); } };
      return [
        h('button', { type: 'button', className: b.src || b.link ? 'line' : 'big', onclick: () => fillVideo(id).then(again) }, ic('video'), b.src ? 'Replace video' : 'Choose video'),
        b.src && h('button', { type: 'button', className: 'line', onclick: () => { edit(id, { src: '', poster: '' }); again(); } }, 'Remove video'),
        !b.src && h('div', { className: 'note' }, `Up to ${MAX_VIDEO} MB, so a short clip. For anything longer, paste a link.`),
        !b.src && field('Or paste a link', b.link, set('link'), { type: 'text', inputMode: 'url', autocapitalize: 'none', spellcheck: false, placeholder: 'YouTube or Vimeo link', check: (v) => (v.trim() && !videoLink(v) ? "That doesn't look like a link to a video." : '') }),
        h('button', { type: 'button', className: 'line', onclick: cover }, ic('image'), b.poster ? 'Replace cover picture' : 'Choose cover picture'),
        seg('Fit', [['cover', 'Fill the squares'], ['contain', 'Show whole video']], b.fit, set('fit')),
        toggle('Stretch to screen edge', b.bleed, set('bleed')),
        field('Description', b.title, set('title'), { placeholder: 'For people who use screen readers' })];
    },
    button: () => [
      field('Label', b.text, set('text')), linkField(b.url, set('url')),
      seg('Look', looks, b.look, set('look')),
      seg('Size', [['slim', 'Slim'], ['fill', 'Fill the squares']], b.size, set('size')),
      iconPicker('Icon', b.icon, set('icon'), true),
    ],
    gallery: () => [photoStrip(id), seg('Photos per row', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], b.cols, set('cols'))],
    slides: () => [photoStrip(id), toggle('Play automatically', b.autoplay, set('autoplay')), toggle('Stretch to screen edge', b.bleed, set('bleed'))],
    list: () => [
      seg('Style', [['bullet', 'Bullets'], ['number', 'Numbers'], ['check', 'Checks'], ['rows', 'Rows']], b.marker, set('marker', true)),
      rowsEditor('Items', structuredClone(b.items), {
        add: 'Add item', make: () => ({ text: '', url: '' }), on: (items) => set('items', true)(structuredClone(items)),
        draw: (it, changed) => [
          h('input', { type: 'text', value: it.text, placeholder: 'Item', 'aria-label': 'Item', oninput: (e) => { it.text = e.target.value; changed(); } }),
          h('input', { type: 'text', value: it.url, placeholder: 'Link (optional)', 'aria-label': 'Link', inputMode: 'url', autocapitalize: 'none', oninput: (e) => { it.url = e.target.value; changed(); } })],
      }),
    ],
    accordion: () => [
      rowsEditor('Titles and text', structuredClone(b.items), {
        add: 'Add title', make: () => ({ title: '', text: '' }), on: (items) => set('items', true)(structuredClone(items)),
        draw: (it, changed) => [entry(it, 'title', 'Title', changed), entry(it, 'text', 'Text shown when opened', changed, 'long')],
      }),
      h('div', { className: 'note' }, 'Leave an empty line to start a new paragraph. Visitors tap a title to open or close its text; try it in Preview.')],
    calendar: () => [
      eventsEditor(b, (v) => set('events', true)(v)),
      section('Calendly or Google Calendar'),
      linkField(b.url, set('url', true), 'Calendly or other booking link'),
      field('Booking button text', b.book, set('book', true), { placeholder: 'Book a time' }),
      field('Google Calendar link', b.gcal, set('gcal', true), { type: 'text', inputMode: 'url', autocapitalize: 'none', spellcheck: false, placeholder: 'calendar.google.com/…',
        hint: 'Paste a booking page link, or the public link or calendar ID from that calendar’s settings. The calendar must be shared publicly for visitors to see it.',
        check: (v) => (!v.trim() || googleUrl(v) ? '' : /\/private-/i.test(v) ? 'That is the secret address, which would show everyone your private calendar. Use the public link instead.' : 'Use a link from Google Calendar') }),
      field('Google button text', b.gbook, set('gbook', true), { placeholder: 'View Google Calendar' }),
      h('div', { className: 'note' }, 'Each button shows once it has a link.')],
    chart: () => [
      seg('Style', [['bars', 'Bars'], ['columns', 'Columns'], ['line', 'Line'], ['donut', 'Donut']], b.look, set('look', true)),
      field('Title', b.title, set('title', true), { placeholder: 'What the chart shows' }),
      rowsEditor('Numbers', structuredClone(b.items), {
        add: 'Add number', make: () => ({ label: '', value: '' }), on: (v) => set('items', true)(structuredClone(v)),
        draw: (it, changed) => h('div', { className: 'duo' }, entry(it, 'label', 'Name', changed), entry(it, 'value', 'Number', changed)),
      }),
      h('div', { className: 'note' }, 'Type numbers the way they should look, like $1,200 or 45%. Donut suits parts of a whole; Line suits change over time.')],
    prices: () => [
      toggle('Tap an item to show its description', b.fold, set('fold', true)),
      rowsEditor('Sections and items', structuredClone(b.items), {
        add: 'Add item', make: () => ({ name: '', price: '', text: '' }), also: ['Add section name', () => ({ head: true, name: '' })],
        on: (items) => set('items', true)(structuredClone(items)),
        draw: (it, changed) => (it.head ? [entry(it, 'name', 'Section, like Starters or Repairs', changed)]
          : [h('div', { className: 'duo' }, entry(it, 'name', 'Item', changed), entry(it, 'price', 'Price', changed)), entry(it, 'text', 'Description', changed, true)]),
      })],
    icon: () => [linkField(b.url, set('url')), seg('Look', [['plain', 'Plain'], ['soft', 'Soft'], ['solid', 'Solid']], b.look, set('look')), iconPicker('Icon', b.icon, set('icon'))],
    divider: () => [seg('Look', [['line', 'Line'], ['dashed', 'Dashed'], ['dots', 'Dots'], ['space', 'Blank']], b.look, set('look')),
      slider('Thickness', b.thick, 1, 40, '', set('thick')), inkSwatches('Line color', b.color, set('color'))],
  };
  const size = (k, lo, hi) => stepper(k === 'w' ? 'Squares wide' : 'Squares tall', b[k], lo, hi, (v) => {
    change(() => {
      const now = block(id);
      site.blocks = k === 'h' ? setHeight(site.blocks, id, v) : place(site.blocks, id, { w: v, x: Math.min(now.x, COLS - v) });
      if (k === 'h' && 'auto' in now) site.blocks = site.blocks.map((q) => (q.id === id ? { ...q, auto: false } : q));
    });
    autofit(id);
    return block(id)[k];
  });
  const el = sheet({
    title: TYPES[b.type].label, modal: false, onclose: () => { lastKey = null; },
    body: h('div', { className: 'sh-form', style: 'display:contents' }, ...parts[b.type](),
      h('div', {}, size('w', TYPES[b.type].min, 4), size('h', 1, 60)),
      fillSwatches('Background', b.bg, set('bg', 'auto' in b)),
      !needsPhotos(b) && !['image', 'video', 'gallery', 'slides', 'divider'].includes(b.type) && inkSwatches(b.type === 'icon' ? 'Icon color' : 'Text color', b.color, set('color')),
      h('button', { type: 'button', className: 'line red', onclick: removeSel }, ic('trash-2'), 'Delete')),
  });
  if (focus) $('textarea', el)?.focus({ preventScroll: true });
  reveal(id);
}

function logoSheet() {
  select(null);
  const hd = site.header, set = (k, key) => (v) => change(() => { site.header = { ...site.header, [k]: v }; }, key);
  const choose = async () => { const [p] = await addPhotos(false); if (p) { set('src')(p.k); logoSheet(); } };
  const mode = (v) => { set('mode')(v); logoSheet(); };
  sheet({
    title: 'Logo', modal: false, onclose: () => { lastKey = null; }, body: h('div', { style: 'display:contents' },
      seg('Show', [['image', 'Photo'], ['text', 'Name'], ['none', 'Nothing']], hd.mode, mode),
      hd.mode === 'image' && h('button', { type: 'button', className: hd.src ? 'line' : 'big', onclick: choose }, ic('camera'), hd.src ? 'Replace photo' : 'Choose photo'),
      hd.mode === 'image' && seg('Shape', [['circle', 'Circle'], ['rounded', 'Rounded'], ['wide', 'Wide logo']], hd.shape, set('shape')),
      hd.mode === 'image' && h('div', { className: 'note' }, 'A wide logo is cropped to 4 squares wide and 2 tall. The phone, email and links buttons move below it.'),
      hd.mode === 'text' && field('Name', hd.title, set('title', 'title'), { placeholder: site.name })),
  });
  scrollTo({ top: 0, behavior: 'smooth' });
}

const inkSwatches = (label, value, on) => swatches(label, [['', 'Automatic', ''], ['accent', 'Accent', site.theme.accent], ['#ffffff', 'White', '#ffffff'], ['#1f1f1e', 'Black', '#1f1f1e']], value, on);
const fillSwatches = (label, value, on) => {
  const t = site.theme;
  return swatches(label, [['', 'None', ''], ['card', 'Card', `color-mix(in srgb,${t.fg} 8%,${t.bg})`], ['accent', 'Accent', t.accent]], value, on);
};

let menuShown = false; // the drop-down is held open on the canvas while it is being edited
let contactTab = 'phone';
function contactSheet(tab = contactTab) {
  select(null);
  contactTab = tab;
  const set = (k) => (v) => change(() => { site.header = { ...site.header, menu: { ...site.header.menu, [k]: v } }; }, `menu.${k}`);
  const setSocial = (k) => (v) => change(() => { const now = site.header.menu; site.header = { ...site.header, menu: { ...now, social: { ...now.social, [k]: v } } }; }, `menu.${k}`);
  const setLink = (i, patch) => change(() => { const now = site.header.menu; site.header = { ...site.header, menu: { ...now, links: now.links.map((l, n) => (n === i ? { ...l, ...patch } : l)) } }; }, `menu.link${i}`);
  const bad = (make, msg) => (v) => (v.trim() && !make(v) ? msg : '');
  const plain = { autocapitalize: 'none', spellcheck: false };
  const linkRow = (l, i) => {
    const name = `Link ${String.fromCharCode(65 + i)}`;
    const note = h('div', { className: 'note bad' });
    const input = (k, what, placeholder, more) => h('input', { type: 'text', value: l[k], placeholder, 'aria-label': `${name} ${what}`, autocomplete: 'off', oninput: (e) => setLink(i, { [k]: e.target.value }), ...more });
    return group(name, input('text', 'name', 'Name, like My shop'),
      input('url', 'address', 'Website address', { inputMode: 'url', ...plain, onblur: (e) => { note.textContent = linkCheck(e.target.value); } }), note);
  };
  const setLook = (k, p) => (v) => change(() => { const now = site.header.menu; site.header = { ...site.header, menu: { ...now, looks: { ...now.looks, [k]: { ...now.looks[k], [p]: v } } } }; }, `look.${k}.${p}`);
  const looks = () => {
    const m = site.header.menu;
    return [
      ...[['phone', 'Phone'], ['email', 'Email'], ['links', 'Links']].flatMap(([k, name]) => [
        section(name),
        !m.looks[k].on && h('div', { className: 'note' }, `Switched off. Turn it on in the ${name} tab.`),
        fillSwatches(`${name} background`, m.looks[k].bg, setLook(k, 'bg')),
        inkSwatches(`${name} icon color`, m.looks[k].color, setLook(k, 'color')),
        k === 'links' && iconPicker('Links icon', m.looks.links.icon, setLook('links', 'icon'), false, [...new Set([...MENU_ICONS, ...PICKABLE])])]),
      section('All three'),
      seg('Shape', [['theme', 'Match style'], ['circle', 'Round'], ['square', 'Square']], m.shape, set('shape'))];
  };
  const tabs = [
    ['phone', 'Phone', () => [
      toggle('Show the phone button', site.header.menu.looks.phone.on, setLook('phone', 'on')),
      field('Phone number', site.header.menu.phone, set('phone'), { type: 'text', inputMode: 'tel', placeholder: '555 123 4567', hint: 'Tapping the square starts a call. Left empty, visitors do not see it.', check: bad(phoneUrl, 'Use digits only, like 555 123 4567') })]],
    ['email', 'Email', () => [
      toggle('Show the email button', site.header.menu.looks.email.on, setLook('email', 'on')),
      field('Email address', site.header.menu.email, set('email'), { type: 'text', inputMode: 'email', placeholder: 'you@example.com', hint: 'Tapping the square starts an email. Left empty, visitors do not see it.', ...plain, check: bad(emailUrl, 'Use an address like you@example.com') })]],
    ['links', 'Links', () => {
      const m = site.header.menu;
      return [
        toggle('Show the links button', m.looks.links.on, setLook('links', 'on')),
        h('div', { className: 'note' }, 'These open from the wide button. All are optional, and always in this order.'),
        field('Location', m.place, set('place'), { type: 'text', placeholder: 'Address or map link' }),
        section('Social media'),
        ...SOCIALS.map(([k, name]) => field(name, m.social[k], setSocial(k), { type: 'text', placeholder: '@username or link', ...plain, check: bad((v) => socialUrl(k, v), 'Use a username or a full link') })),
        section('Links'),
        ...m.links.map(linkRow)];
    }],
    ['edit', 'Edit', looks]];
  const showMenu = () => { menuShown = contactTab === 'links'; draw(); };
  sheet({
    title: 'Links', tone: 'yellow', modal: false, onclose: () => { lastKey = null; menuShown = false; draw(); },
    body: tabbed('Links parts', tabs, contactTab, (k) => { contactTab = k; lastKey = null; showMenu(); }),
  });
  showMenu();
  scrollTo({ top: 0, behavior: 'smooth' });
}

function footerSheet(atText = false) {
  select(null);
  const f = site.footer, c = site.cta;
  const set = (part, k) => (v) => change(() => { site[part] = { ...site[part], [k]: v }; }, `${part}.${k}`);
  const words = section('Footer text');
  const parts = {};
  /** Both switches sit together at the top; whatever is off folds away below. */
  const onOff = (k, label) => toggle(label, site[k].on, (v) => { set(k, 'on')(v); parts[k].hidden = !v; });
  const part = (k, ...kids) => (parts[k] = h('div', { className: 'part', hidden: !site[k].on }, kids));
  sheet({
    title: 'Footer', tone: 'green', modal: false, onclose: () => { lastKey = null; }, body: h('div', { style: 'display:contents' },
      h('div', { className: 'grp', style: 'gap:14px' }, onOff('cta', 'Show the call to action'), onOff('footer', 'Show the footer text')),
      part('cta', section('Call to action'),
      field('Button text', c.text, set('cta', 'text'), { placeholder: CTA_TEXT }),
      linkField(c.url, set('cta', 'url')),
      h('div', { className: 'note' }, 'For Google reviews: in your Google Business Profile, choose to ask for reviews, copy the link it gives you, and paste it here. Any other link, email or phone number works too.'),
      fillSwatches('Button color', c.bg, set('cta', 'bg')),
      inkSwatches('Button text color', c.color, set('cta', 'color')),
      iconPicker('Button icon', c.icon, set('cta', 'icon'), true)),
      part('footer', words,
      field('Text', f.text, set('footer', 'text'), { area: true, placeholder: 'The end', hint: 'Words only. Left empty, it says The end.' }),
      seg('Align', [['left', 'Left', 'align-left'], ['center', 'Center', 'align-center'], ['right', 'Right', 'align-right']], f.align, set('footer', 'align')),
      toggle('Line above', f.line, set('footer', 'line')),
      fillSwatches('Footer background', f.bg, set('footer', 'bg')),
      inkSwatches('Footer text color', f.color, set('footer', 'color')))),
  });
  if (atText) { const box = words.closest('.sh-body'); box.scrollTop += words.getBoundingClientRect().top - box.getBoundingClientRect().top - 6; }
  requestAnimationFrame(() => scrollBy({ top: $('.endbar', page).getBoundingClientRect().top - innerHeight * 0.12, behavior: 'smooth' }));
}

/** Keep text and buttons visible when what's behind them changes from light to dark. */
function legible(t) {
  const back = backing(t), behind = !t.photo && t.bg2 ? [back, t.bg2] : [back];
  const worst = (c) => Math.min(...behind.map((k) => contrast(c, k)));
  const fg = worst(t.fg) >= 4.5 ? t.fg : [t.fg, '#ffffff', '#1f1f1e'].reduce((a, b) => (worst(b) > worst(a) ? b : a));
  return { ...t, fg, accent: contrast(t.accent, back) < 1.5 ? inkOn(back) : t.accent };
}

/** Pieces given their own black or white ink swap it when the page behind them would swallow it. */
function recolor(from, t) {
  const fix = (o) => {
    const back = o.bg === 'card' || o.look === 'soft' ? t.bg : backing(t);
    return (o.bg === '' || o.bg === 'card') && /^#(ffffff|1f1f1e|000000)$/.test(o.color) && contrast(o.color, back) < 1.6 ? { ...o, color: inkOn(back) === '#ffffff' ? '#ffffff' : '#1f1f1e' } : o;
  };
  const { menu } = from.header;
  return {
    blocks: from.blocks.map(fix), cta: fix(from.cta), footer: fix(from.footer),
    header: { ...from.header, menu: { ...menu, looks: Object.fromEntries(Object.entries(menu.looks).map(([k, l]) => [k, fix(l)])) } },
  };
}

let styleTab = 'looks';
function styleSheet() {
  select(null);
  const put = (patch, key) => change(() => { site.theme = { ...site.theme, ...patch }; }, key);
  /** Change what is behind everything, and keep the rest readable on it. */
  const back = (patch, key, from = site) => change(() => {
    let t = legible({ ...site.theme, fg: from.theme.fg, accent: from.theme.accent, ...patch });
    if ('bg' in patch && t.bg2 && contrast(t.fg, t.bg2) < 2.5) t = legible({ ...t, bg2: '' }); // a fade that no text could be read on
    Object.assign(site, recolor(from, t), { theme: t });
  }, key);
  const set = (k) => (v) => { put({ [k]: v }, `theme.${k}`); if (k === 'font') refit('theme.font'); };
  const photo = async () => {
    const [p] = await addPhotos(false);
    if (!p) return;
    const now = site.theme;
    back({ photo: p.k, ...(now.photo ? {} : { tint: now.tint || '#000000', dim: now.dim || 50 }) });
    styleSheet();
  };
  const looks = () => [
    h('div', { className: 'themes' }, THEMES.map((p) => h('button', {
      type: 'button', style: `background:${p.bg2 ? `linear-gradient(${p.bg},${p.bg2})` : p.bg};color:${p.fg};font-family:${FONTS[p.font][1].replace(/"/g, "'")}`,
      onclick: () => { const { photo: keep, tint, dim } = site.theme; back({ ...p, photo: keep, tint, dim }); refit(); },
    }, h('b', {}, 'Aa'), h('i', { style: `background:${p.accent}` }), p.name))),
    seg('Font', Object.entries(FONTS).map(([k, [n]]) => [k, n]), site.theme.font, set('font')),
    seg('Corners', [['square', 'Square'], ['soft', 'Soft'], ['round', 'Round']], site.theme.corners, set('corners')),
    seg('Space between squares', [['none', 'None'], ['small', 'Small'], ['medium', 'Medium']], site.theme.spacing, set('spacing'))];
  const backs = () => {
    // Colors are worked out from how things were on arrival, so sliding through shades loses nothing.
    const now = site.theme, was = { ...site }, has = !!now.photo;
    const over = h('div', { className: `grp${has ? '' : ' off'}`, inert: !has, style: 'gap:18px' },
      slider('Overlay transparency', 100 - now.dim, 0, 100, '%', (v) => put({ dim: 100 - v, tint: site.theme.tint || '#000000' }, 'theme.dim'), has ? 'Slide right to see more of the photo, left to make text easier to read.' : 'Choose a photo first, then fade a color over it here.'),
      swatches('Overlay color', [['#000000', 'Black', '#000000'], ['#ffffff', 'White', '#ffffff'], ['#0c2743', 'Navy', '#0c2743'], ['#4a1628', 'Wine', '#4a1628']], now.tint || '#000000', (v) => back({ tint: v }, 'theme.tint', was)));
    return [
      h('button', { type: 'button', className: has ? 'line' : 'big', onclick: photo }, ic('image'), has ? 'Replace photo' : 'Choose background photo'),
      over,
      has && h('button', { type: 'button', className: 'line', onclick: () => { back({ photo: '' }); styleSheet(); } }, 'Remove photo'),
      !has && swatches('Background color', [['#ffffff', 'White', '#ffffff'], ['#000000', 'Black', '#000000'], ...THEMES.slice(3).map((p) => [p.bg, p.name, p.bg])], now.bg, (v) => back({ bg: v }, 'theme.bg', was)),
      !has && h('div', { className: 'note' }, 'Text, icons and buttons switch between dark and light to stay readable.'),
      !has && swatches('Fade to', [['', 'No fade', '']], now.bg2, (v) => back({ bg2: v }, 'theme.bg2', was))];
  };
  const colors = () => [
    swatches('Text', [['#1f1f1e', 'Black', '#1f1f1e'], ['#ffffff', 'White', '#ffffff']], site.theme.fg, set('fg')),
    swatches('Accent', [['#1f1f1e', 'Black'], ['#285a86', 'Blue'], ['#2f6b52', 'Green'], ['#96472b', 'Clay'], ['#7d2f45', 'Wine'], ['#d6b678', 'Gold']].map(([c, name]) => [c, name, c]), site.theme.accent, set('accent')),
    h('div', { className: 'note' }, 'Accent is used for buttons and highlights. Each block can also have its own colors.')];
  sheet({
    title: 'Style', tone: 'red', modal: false, onclose: () => { lastKey = null; },
    body: tabbed('Style parts', [['looks', 'Looks', looks], ['back', 'Background', backs], ['colors', 'Colors', colors]], styleTab, (k) => { styleTab = k; lastKey = null; }),
  });
}

async function sitesSheet() {
  select(null);
  if (saveT) await flush();
  let list = [];
  const fallback = site.name; // a name can't be left empty
  try { list = (await store.all()).sort((a, b) => b.updated - a.updated); } catch { /* shown as empty */ }
  const lost = () => toast("That didn't work. Try again.");
  const row = (s) => h('div', { className: `item${s.id === site.id ? ' now' : ''}` },
    h('button', { type: 'button', onclick: () => { closeSheet(); if (s.id !== site.id) open(s).catch(() => toast("That page couldn't be opened.")); } }, ic('file-text'), h('span', { style: 'min-width:0' }, h('b', {}, s.name), h('small', {}, new Date(s.updated).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })))),
    iconBtn('copy', `Copy ${s.name}`, async () => {
      try { await store.put({ ...s, id: uid(), name: `${s.name} copy`, updated: Date.now() }); } catch { return lost(); }
      sitesSheet();
    }),
    iconBtn('trash-2', `Delete ${s.name}`, async () => {
      if (!confirm(`Delete “${s.name}” from this phone? This can't be undone.`)) return;
      if (s.id === site.id) { clearTimeout(saveT); saveT = null; } // or a waiting save would bring it back
      try { await store.del(s.id); } catch { return lost(); }
      if (s.id === site.id) { const [n] = list.filter((k) => k.id !== s.id); await open(n || newCard()); if (!n) save(); }
      sitesSheet();
    }));
  sheet({
    title: 'My pages', body: h('div', { style: 'display:contents' },
      field('Name of this page', site.name, (v) => {
        change(() => { site.name = v.trim() || fallback; }, 'name');
        const now = $('.item.now b'); if (now) now.textContent = site.name;
      }, { maxLength: 80 }),
      h('div', { className: 'items' }, list.map(row)),
      h('button', { type: 'button', className: 'big', onclick: async () => { closeSheet(); await open(newCard(nextName([site.name, ...list.map((s) => s.name)]))); save(); } }, ic('plus'), 'New page'),
      h('button', { type: 'button', className: 'line', onclick: openFile }, ic('upload'), 'Open a project'),
      h('div', { className: 'note' }, 'Pages are kept in this browser, on this device only. A browser can clear pages it hasn’t shown in a while, so keep a project file of anything important: Publish, then Save project file.', h('br'), `Version ${VERSION}`)),
  });
}
async function openFile() {
  const [f] = await pick(false, ''); // phones grey out file types they don't know, so allow any
  if (!f) return;
  try {
    const s = readFile(await f.text());
    if (!s) throw new Error('not ours');
    closeSheet();
    await open({ ...s, id: uid() });
    save();
  } catch { toast("That wasn't made with Page."); }
}
/* ---------- publish ---------- */
/** Things a visitor would notice are unfinished. */
function unfinished() {
  const m = site.header.menu, out = [];
  if (site.blocks.some((b) => b.type === 'text' && /^(Your name|Say what you do in a sentence)/.test(b.text))) out.push('Some sample text is still there.');
  const free = site.blocks.filter((b) => b.type === 'slot').length;
  if (free) out.push(`${free} empty ${free === 1 ? 'square' : 'squares'} won't show to visitors.`);
  if (site.blocks.some(needsVideo)) out.push("A video spot is empty, so it won't show.");
  if (site.blocks.some(needsPhotos)) out.push("A photo spot is empty, so it won't show.");
  for (const b of site.blocks) {
    if (b.type === 'calendar' && !eventsInOrder(b).length && !cleanUrl(b.url) && !googleUrl(b.gcal)) out.push("An events section has no events or calendar link, so it won't show.");
    if (b.type === 'calendar' && b.events.some((e) => !dateOf(e.date))) out.push("An event has no date, so it won't show.");
    if (b.type === 'chart' && !chartRows(b).length) out.push("A chart has no numbers, so it won't show.");
    if (b.type === 'chart' && JSON.stringify(b.items) === JSON.stringify(CHART_SAMPLE)) out.push('A chart still has its sample numbers.');
  }
  site.blocks.filter((b) => b.type === 'button' && !cleanUrl(b.url)).forEach((b) => out.push(`The button “${b.text || b.icon}” has no link.`));
  if (site.cta.on && !cleanUrl(site.cta.url)) out.push(`The “${site.cta.text.trim() || CTA_TEXT}” button has no link, so it won't show.`);
  for (const [k, make] of [['phone', phoneUrl], ['email', emailUrl]]) if (m.looks[k].on && !make(m[k])) out.push(`The ${k} button is empty, so it won't show.`);
  if (m.looks.links.on && !menuItems(m)) out.push("The links button is empty, so it won't show.");
  return out;
}
/** Hand a file to the phone's share sheet, or download it. */
async function deliver(make) {
  const slow = setTimeout(() => toast('Making your file…'), 300);
  let f;
  try { f = await make(); } catch { return toast("Couldn't make the file. Check your connection and try again."); } finally { clearTimeout(slow); }
  if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer: coarse)').matches) {
    // Closed by the person, or already open from an earlier tap: either way there is nothing more to do.
    try { return await navigator.share({ files: [f] }); } catch (e) { if (['AbortError', 'InvalidStateError'].includes(e.name)) return; }
  }
  const a = h('a', { href: URL.createObjectURL(f), download: f.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(`Saved ${f.name}`);
}

function publishSheet() {
  select(null);
  const todo = unfinished();
  // Made ahead of time: phones only open their share sheet right after a tap.
  const page = makeFile(site), pdf = makePdf(site).then((b) => new File([b], `${slug(site)}.pdf`, { type: 'application/pdf' }));
  page.catch(() => {}); pdf.catch(() => {});
  const button = (cls, i, label, make) => h('button', { type: 'button', className: cls, onclick: () => deliver(make) }, ic(i), label);
  sheet({
    title: 'Publish', tone: 'blue', body: h('div', { style: 'display:contents' },
      todo.length > 0 && h('div', { className: 'warn' }, 'Before you publish:', h('ul', {}, todo.map((t) => h('li', {}, t)))),
      group('Save as', h('div', { className: 'two' }, button('big', 'file-text', 'PDF', () => pdf), button('big', 'globe', 'HTML', () => page)),
        h('div', { className: 'note' }, 'Finished copies to text, AirDrop or email, with sharp photos and working links. HTML is the full page, with a links list and accordions that open. PDF shows everything already open.')),
      section('Keep it editable'),
      button('line', 'pencil', 'Save project file', () => makeProject(site)),
      h('div', { className: 'note' }, 'Your original, for changing later on any device. To open it again, tap your page’s name at the top left, then Open a project.')),
  });
}

/* ---------- preview, visiting, start ---------- */
function show(s) {
  $('#view').innerHTML = renderSite(s);
  document.dispatchEvent(new Event('page:shown'));
  $('#view').hidden = false;
  $('#editor').hidden = true;
  document.body.style.background = lastColor(s.theme);
}
let leave = null;
function preview() {
  const y = scrollY;
  select(null);
  show(site);
  scrollTo(0, 0);
  leave = () => {
    leave = null;
    closeSheet();
    $('#view').replaceChildren(); $('#view').hidden = true; $('#editor').hidden = false;
    document.body.style.background = '';
    document.dispatchEvent(new Event('page:shown'));
    scrollTo(0, y);
  };
  history.pushState(null, ''); // so the phone's Back button returns to editing instead of leaving Page
  $('#view').append(h('div', { className: 'pbar' }, h('button', { type: 'button', className: 'pill', onclick: () => history.back() }, ic('pencil'), 'Back to editing'),
    h('button', { type: 'button', className: 'pill go', onclick: publishSheet }, 'Publish')));
}
addEventListener('popstate', () => leave?.());

async function visit(code) {
  try {
    if (!window.DecompressionStream) throw new Error('old browser');
    const s = await unpack(code);
    document.title = s.name;
    document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.content = backing(s.theme); });
    show(s);
    $('#view .site').append(h('div', { className: 'made', style: `color:${inkOn(lastColor(s.theme))}` }, h('a', { href: location.pathname }, 'Made with Page')));
  } catch {
    $('#view').hidden = false;
    $('#view').append(h('div', { className: 'lost' }, h('h1', {}, "This link didn't open"), h('p', {}, window.DecompressionStream ? 'Part of it may have been cut off when it was sent. Ask for it again, or for the page as a file.' : 'This browser is too old to open it. Update it, or ask for the page as a file.'), h('a', { href: location.pathname }, 'Build your own with Page')));
  }
}

/** Pick up a new release when the app is opened or returned to, never mid-edit. */
async function refresh() {
  const v = await newer();
  const showing = !$('#view').hidden && !location.hash.startsWith('#s=');
  if (!v || sheetOpen() || g || showing) return;
  if (saveT) await flush();
  if (unsaved) return; // reloading would lose what this browser won't save
  update(v);
}

async function start() {
  refresh();
  document.addEventListener('visibilitychange', () => document.hidden || refresh());
  addEventListener('hashchange', () => location.reload());
  if (location.hash.startsWith('#s=')) return visit(location.hash.slice(3));
  $('#editor').hidden = false;
  history.scrollRestoration = 'manual';
  let mine;
  try {
    // Pages still wearing the old default name are numbered, oldest first.
    const all = (await store.all()).sort((a, b) => a.updated - b.updated), names = all.map((s) => s.name);
    for (const s of all) if (!(s.v >= 6) && s.name === 'My card') { const name = nextName(names); names.push(name); await store.put({ ...s, name }); }
    mine = await store.get(localStorage.getItem('fourby:last') || '') || (await store.all()).sort((a, b) => b.updated - a.updated)[0];
    navigator.storage?.persist?.().catch(() => {});
  } catch { /* storage blocked: still usable, save() warns */ }
  try { await open(mine || newCard()); } catch {
    await open(newCard());
    toast("Your last page couldn't be opened. It is still under My pages.");
  }
}
start();
