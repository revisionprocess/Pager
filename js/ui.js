// Small DOM helpers, the bottom sheet, and the form controls used inside it.
import { icon } from './icons.js?v=20261230-6aa2264';

export const $ = (s, r = document) => r.querySelector(s);

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list' && k !== 'style') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}
const ic = (n) => h('span', { className: 'i', html: icon(n) });
export const iconBtn = (name, label, onclick, cls = '') => h('button', { type: 'button', className: `ib ${cls}`, 'aria-label': label, title: label, onclick }, ic(name));

let toastT;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), 2600);
}

/* ---------- sheet ---------- */
let current = null;
export const sheetOpen = () => !!current;

/** While a sheet covers the page, keyboards and screen readers stay inside it. */
const behind = (off) => ['#editor', '#view'].forEach((s) => { $(s).inert = off; });

export function closeSheet() {
  if (!current) return;
  const { el, scrim, onclose, back } = current;
  current = null;
  document.documentElement.classList.remove('has-sheet');
  el.classList.remove('on');
  if (scrim) { scrim.remove(); behind(false); }
  el.inert = true;
  setTimeout(() => el.remove(), 260);
  onclose?.();
  if (back?.isConnected) back.focus({ preventScroll: true });
}

export function sheet({ title, tone, body, onclose, modal = true, done = 'Done' }) {
  const back = current ? current.back : document.activeElement;
  closeSheet();
  const scrim = modal && h('div', { className: 'scrim', onclick: closeSheet });
  const head = h('div', { className: 'sh-head' }, h('i', { className: 'grab' }), h('h2', { className: tone ? `t-${tone}` : '' }, title), h('button', { type: 'button', className: 'txt', onclick: closeSheet }, done));
  const el = h('div', { className: `sheet${modal ? '' : ' live'}`, role: 'dialog', 'aria-modal': modal ? 'true' : null, 'aria-label': title, tabIndex: -1 }, head, h('div', { className: 'sh-body' }, body));
  if (scrim) { document.body.append(scrim); behind(true); }
  document.body.append(el);
  let y0 = null;
  head.onpointerdown = (e) => { if (!e.target.closest('button')) { y0 = e.clientY; head.setPointerCapture(e.pointerId); el.style.transition = 'none'; } };
  head.onpointermove = (e) => { if (y0 != null) el.style.transform = `translate(-50%,${Math.max(0, e.clientY - y0)}px)`; };
  head.onpointerup = head.onpointercancel = (e) => {
    if (y0 == null) return;
    const d = e.clientY - y0;
    y0 = null; el.style.transition = ''; el.style.transform = '';
    if (d > 80) closeSheet();
  };
  current = { el, scrim, onclose, back };
  document.documentElement.classList.toggle('has-sheet', !modal);
  el.offsetHeight; // start the slide from off screen
  el.classList.add('on');
  el.focus({ preventScroll: true });
  return el;
}
addEventListener('keydown', (e) => e.key === 'Escape' && closeSheet());

// Keep sheets above the on-screen keyboard.
const vv = window.visualViewport;
const fit = () => {
  const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop);
  // Small differences are browser bars or rounding, not a keyboard.
  document.documentElement.style.setProperty('--kb', `${kb > 120 ? kb : 0}px`);
  document.documentElement.style.setProperty('--vh', `${vv.height}px`);
};
if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit(); }

/* ---------- controls ---------- */
export const group = (label, ...kids) => h('div', { className: 'grp' }, label && h('div', { className: 'lab' }, label), ...kids);

export function seg(label, options, value, on) {
  const row = h('div', { className: 'seg', role: 'group', 'aria-label': label });
  for (const [v, text, extra] of options) {
    const ico = typeof extra === 'string' && extra;
    row.append(h('button', {
      type: 'button', 'aria-pressed': String(v === value), 'aria-label': ico ? text : null, title: ico ? text : null,
      onclick: (e) => {
        [...row.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
        on(v);
      },
    }, ico ? ic(ico) : text));
  }
  return group(label, row);
}

export function toggle(label, value, on) {
  return h('label', { className: 'tog' }, h('span', {}, label), h('input', { type: 'checkbox', role: 'switch', checked: value, onchange: (e) => on(e.target.checked) }));
}

let notes = 0;
export function field(label, value, on, props = {}) {
  const { area, hint, check, ...rest } = props;
  const note = h('div', { className: 'note', id: `note-${++notes}`, 'aria-live': check ? 'polite' : null }, hint || '');
  const verify = (v) => { if (check) { const bad = check(v); note.textContent = bad || hint || ''; note.classList.toggle('bad', !!bad); input.setAttribute('aria-invalid', String(!!bad)); } };
  const input = h(area ? 'textarea' : 'input', { value, 'aria-label': label, 'aria-describedby': hint || check ? note.id : null, rows: area ? 3 : null, autocomplete: 'off', ...rest, oninput: (e) => { on(e.target.value); note.classList.remove('bad'); }, onblur: (e) => verify(e.target.value) });
  return group(label, input, (hint || check) && note);
}

export function stepper(label, value, lo, hi, on) {
  const out = h('output', {}, String(value));
  const step = (d) => () => { const v = on(Math.min(hi, Math.max(lo, Number(out.textContent) + d))); out.textContent = String(v); };
  return h('div', { className: 'step' }, h('span', {}, label), h('div', {}, iconBtn('minus', `${label}: less`, step(-1)), out, iconBtn('plus', `${label}: more`, step(1))));
}

export function slider(label, value, lo, hi, unit, on, hint) {
  const out = h('output', {}, `${value}${unit}`);
  const input = h('input', { type: 'range', 'aria-label': label, min: lo, max: hi, oninput: (e) => { out.textContent = `${e.target.value}${unit}`; on(Number(e.target.value)); } });
  input.value = value; // after min and max, which would otherwise clamp it
  return group(label, h('div', { className: 'rng' }, input, out), hint && h('div', { className: 'note' }, hint));
}
/** Switchable parts of a sheet. tabs: [key, name, () => [controls]]. */
export function tabbed(label, tabs, value, on) {
  const box = h('div', { style: 'display:contents' });
  const show = (k) => box.replaceChildren(...tabs.find((t) => t[0] === k)[2]().filter(Boolean));
  const bar = seg('', tabs, value, (k) => { on(k); show(k); box.closest('.sh-body').scrollTop = 0; });
  $('.seg', bar).setAttribute('aria-label', label);
  show(value);
  return h('div', { style: 'display:contents' }, bar, box);
}
export const section = (title) => h('div', { className: 'sect' }, title);

/** options: [value, name, css color]. A custom color is always offered last. */
export function swatches(label, options, value, on) {
  const row = h('div', { className: 'sw', role: 'group', 'aria-label': label });
  const custom = h('input', { type: 'color', value: /^#/.test(value) ? value : '#4f7cff', 'aria-label': `${label}: custom color` });
  const well = h('label', { className: 'well', title: 'Custom' }, custom);
  const mark = (v) => {
    [...row.querySelectorAll('button')].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    const own = !options.some((o) => o[0] === v);
    well.classList.toggle('on', own);
    well.style.background = own ? v : '';
  };
  for (const [v, name, css] of options) {
    const b = h('button', { type: 'button', 'aria-label': name, title: name, onclick: () => { mark(v); on(v); }, className: css ? '' : 'none' });
    b.dataset.v = v;
    if (css) b.style.background = css;
    row.append(b);
  }
  custom.oninput = () => { mark(custom.value); on(custom.value); };
  row.append(well);
  mark(value);
  return group(label, row);
}

/** Editable, reorderable rows. draw(item, changed) returns the fields for one row. */
export function rowsEditor(label, items, { draw, make, add, also, on, fixed }) {
  const box = h('div', { className: 'rows' });
  const paint = () => {
    box.replaceChildren(...items.map((it, i) => h('div', { className: 'row' },
      h('div', { className: 'row-f' }, draw(it, () => on(items))),
      h('div', { className: 'row-b' },
        i > 0 && !fixed && iconBtn('chevron-up', 'Move up', () => { items.splice(i - 1, 0, items.splice(i, 1)[0]); on(items); paint(); }),
        iconBtn('x', 'Remove', () => { items.splice(i, 1); on(items); paint(); })))),
    ...[[add, make], also].filter(Boolean).map(([name, fresh]) => h('button', { type: 'button', className: 'line', onclick: () => {
      items.push(fresh()); on(items); paint();
      [...box.querySelectorAll('.row')].pop().querySelector('input')?.focus();
    } }, ic('plus'), name)));
  };
  paint();
  return group(label, box);
}
