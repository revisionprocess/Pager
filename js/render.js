// Site data in, HTML string out. The editor, the public view and the exported
// file all use this, so what you build is exactly what people see.
import { icon } from './icons.js?v=20261230-6aa2264';
import { videoLink, CTA_TEXT, eventsInOrder, googleUrl, dateOf, chartRows, FONTS, CORNERS, SPACING, cleanUrl, direct, places, socials, finished, pageRows } from './model.js?v=20261230-6aa2264';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const lum = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const inkOn = (h) => (lum(h) > 0.36 ? '#17171a' : '#ffffff');
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** The plain color that text sits on: the overlay when there is a background photo. */
export const backing = (t) => (t.photo && t.tint) || t.bg;
export const lastColor = (t) => (t.photo && t.tint) || t.bg2 || t.bg;

/** Text on a card. Cards are solid and keep the look's own color, whatever photo and overlay lie behind them. */
const onCard = (t) => (contrast(t.fg, t.bg) >= 4.5 ? t.fg : inkOn(t.bg));

/** Background and text color for a block, the menu button or the footer. */
function paint(bg, color, t) {
  const fill = bg === 'card' ? 'var(--card)' : bg === 'accent' ? t.accent : bg;
  const ink = color === 'accent' ? (bg === 'card' && contrast(t.accent, t.bg) < 1.5 ? inkOn(t.bg) : t.accent) : color || (bg === 'card' ? onCard(t) : '') || (bg === 'accent' ? inkOn(t.accent) : bg.startsWith('#') ? inkOn(bg) : '');
  return { fill, css: `${fill ? `background:${fill};` : ''}${ink ? `color:${ink};--fg:${ink};--own:${ink};` : ''}` };
}

const linkAttrs = (url) => {
  const u = cleanUrl(url);
  return u ? ` href="${esc(u)}"${/^http/i.test(u) ? ' target="_blank" rel="noopener noreferrer"' : ''}` : '';
};
/** An <a> when there is somewhere to go, otherwise a plain element. */
const link = (url, cls, inner, extra = '') => {
  const a = linkAttrs(url);
  return a ? `<a class="${cls}"${a}${extra}>${inner}</a>` : `<div class="${cls}"${extra && ` role="img"${extra}`}>${inner}</div>`;
};

const img = (site, k, alt = '', cls = '') => `<img${cls ? ` class="${cls}"` : ''} src="${esc(site.assets[k])}" alt="${esc(alt)}" draggable="false">`;
const empty = (ic, label, edit) => (edit ? `<div class="ph">${icon(ic)}<span>${label}</span></div>` : '');

/** Text split into paragraphs wherever a line was left empty. */
const paras = (text) => text.split(/\n[^\S\n]*\n\s*/).filter((p) => p.trim()).map((p) => `<p>${esc(p)}</p>`).join('');

/** Color for marks and buttons inside a block: the accent, unless it would vanish on the block's background. */
function markColor(b, t) {
  const under = b.bg === 'accent' ? t.accent : b.bg.startsWith('#') ? b.bg : b.bg === 'card' ? t.bg : backing(t);
  const c = contrast(t.accent, under) < 1.5 ? inkOn(under) : t.accent;
  return { c, under, css: `--c:${c};--on-c:${inkOn(c)}` };
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Events, earliest first: tap one to read about it. Without details there is nothing to open. */
function eventsInner(b, site, edit) {
  const list = eventsInOrder(b).map((e) => {
    const d = dateOf(e.date), more = linkAttrs(e.url);
    const when = `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}${e.time.trim() ? ` · ${esc(e.time.trim())}` : ''}`;
    const top = `<span>${esc(e.title.trim() || 'Event')}<small>${when}</small></span>`;
    return e.text.trim() || more ? `<details class="ac"><summary>${top}${icon('chevron-down')}</summary>${paras(e.text)}${more ? `<p><a class="ev-a"${more}>More info</a></p>` : ''}</details>` : `<div class="ac ev">${top}</div>`;
  }).join('');
  const go = (url, text) => { const a = linkAttrs(url); return a ? `<a class="go-b"${a}>${esc(text)}</a>` : ''; };
  const links = go(b.url, b.book.trim() || 'Book a time') + go(googleUrl(b.gcal), b.gbook.trim() || 'View Google Calendar');
  if (!list && !links) return empty('calendar', 'Add events', edit);
  return `<div class="t al-left va-top"><div class="fitme acc evs" style="${markColor(b, site.theme).css}">${list}${links}</div></div>`;
}

// Slice colors, in fixed order; checked for color-blind readers on light and dark pages.
const SLICES = { light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'], dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'] };
function chartInner(b, site, edit) {
  const rows = chartRows(b), { c, under, css } = markColor(b, site.theme), f = (v) => +v.toFixed(2);
  if (!rows.length) return empty('chart', 'Add numbers', edit);
  const lo = Math.min(0, ...rows.map((r) => r.n)), hi = Math.max(0, ...rows.map((r) => r.n)), span = hi - lo || 1;
  const from = (v) => f(((Math.min(v, 0) - lo) / span) * 100), size = (v) => f((Math.abs(v) / span) * 100);
  const n = rows.length, peak = rows.findIndex((r) => r.n === hi);
  const says = (i) => n <= 6 || i === peak || i === n - 1, step = Math.ceil(n / 6); // with many points, label only the telling ones
  const names = () => `<div class="ch-x">${rows.map((r, i) => `<span>${i % step ? '' : esc(r.label)}</span>`).join('')}</div>`;
  let body;
  if (b.look === 'bars') {
    body = rows.map((r) => `<div class="ch-r"><div class="ch-l"><span>${esc(r.label)}</span><strong>${esc(r.value)}</strong></div><div class="ch-b"><i style="margin-left:${from(r.n)}%;width:${size(r.n)}%"></i></div></div>`).join('');
  } else if (b.look === 'columns') {
    body = `<div class="ch-c">${rows.map((r, i) => `<div title="${esc(`${r.label}: ${r.value}`)}">${says(i) ? `<strong style="bottom:${f(from(r.n) + size(r.n))}%">${esc(r.value)}</strong>` : ''}<i style="bottom:${from(r.n)}%;height:${size(r.n)}%"></i></div>`).join('')}</div>${names()}`;
  } else if (b.look === 'line') {
    const pts = rows.map((r, i) => [f(((i + 0.5) / n) * 340), f(130 - ((r.n - lo) / span) * 120)]);
    const zero = f(130 - ((0 - lo) / span) * 120);
    body = `<div class="ch-n"><svg viewBox="0 0 340 140" fill="none"><path d="M0 ${zero}H340" stroke="currentColor" stroke-opacity=".25"/><path d="M${pts.map((q) => q.join(' ')).join('L')}" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${pts.map(([x, y], i) => (says(i) ? `<circle cx="${x}" cy="${y}" r="5" fill="${c}" stroke="${under}" stroke-width="2"/>` : '')).join('')}</svg>${pts.map(([x, y], i) => (says(i) ? `<strong style="left:${f(x / 3.4)}%;top:${f(y / 1.4)}%">${esc(rows[i].value)}</strong>` : '')).join('')}</div>${names()}`;
  } else {
    const parts = rows.filter((r) => r.n > 0), total = parts.reduce((s, r) => s + r.n, 0), hues = SLICES[inkOn(under) === '#ffffff' ? 'dark' : 'light'];
    const keep = parts.length > hues.length ? hues.length - 1 : parts.length, rest = parts.slice(keep);
    const show = parts.slice(0, keep).map((r, i) => ({ ...r, hue: hues[i] }));
    if (rest.length) { const sum = rest.reduce((s, r) => s + r.n, 0); show.push({ label: 'Other', value: `${Math.round((sum / total) * 100)}%`, n: sum, hue: '#8a8a8a' }); }
    const round = 2 * Math.PI * 40, gap = show.length > 1 ? 1.6 : 0;
    let at = 0;
    const arcs = show.map((r) => { const len = (r.n / total) * round, s = `<circle cx="50" cy="50" r="40" stroke="${r.hue}" stroke-width="17" stroke-dasharray="${f(Math.max(0.6, len - gap))} ${f(round)}" stroke-dashoffset="${f(-at)}" transform="rotate(-90 50 50)"/>`; at += len; return s; }).join('');
    body = `<div class="ch-d"><svg viewBox="0 0 100 100" fill="none">${arcs}</svg><div>${show.map((r) => `<div class="ch-k"><i style="background:${r.hue}"></i><span>${esc(r.label)}</span><strong>${esc(r.value)}</strong></div>`).join('')}</div></div>`;
  }
  const words = rows.map((r) => `${r.label}: ${r.value}`).join(', ');
  return `<div class="t al-left va-top"><div class="fitme ch" style="${css}">${b.title.trim() ? `<h3>${esc(b.title)}</h3>` : ''}<div role="img" aria-label="${esc(words)}">${body}</div></div></div>`;
}

const TAG = { h1: 'h1', h2: 'h2', h3: 'h3', body: 'p', small: 'p' };

const inner = {
  slot: (b, s, edit) => (!edit ? '' : b.hint ? `<div class="ph slot gh gh-${b.hint}">${b.hint === 'title' ? '<span>Title</span>' : icon('star')}</div>` : `<div class="ph slot">${icon('plus')}${b.w > 1 ? '<span>Add</span>' : ''}</div>`),
  text: (b, s, edit) => `<div class="t t-${b.style} al-${b.align} va-${b.valign}"><${TAG[b.style]} class="fitme">${esc(b.text) || (edit ? '<span class="hint">Write something</span>' : '')}</${TAG[b.style]}></div>`,
  image: (b, s, edit) => (b.src
    ? link(b.url, `pic fit-${b.fit} sh-${b.shape}`, img(s, b.src, b.alt), b.url && !b.alt ? ' aria-label="Photo link"' : '')
    : empty('image', b.w > 1 ? 'Add photo' : '', edit)),
  /** Uploaded videos play in place. Links show a picture with a play sign; js/runtime.js plays them in place when it can. */
  video: (b, s, edit) => {
    const v = !b.src && videoLink(b.link), name = esc(b.title.trim() || 'Video');
    if (!b.src && !v) return empty('video', b.w > 1 ? 'Add video' : '', edit);
    const still = b.poster ? img(s, b.poster) : '', play = `<i class="pl">${icon('play')}</i>`;
    if (b.src && !edit) return `<video class="vid fit-${b.fit}" controls playsinline preload="metadata" aria-label="${name}"${b.poster ? ` poster="${esc(s.assets[b.poster])}"` : ''} data-k="${esc(b.src)}" src="${esc(s.assets[b.src])}"></video>`;
    const thumb = !b.poster && v && v.thumb ? ` style="background-image:url(${v.thumb})"` : '';
    if (edit) return `<div class="vid fit-${b.fit}"${thumb}>${still}${play}</div>`;
    return `<a class="vid fit-${b.fit}"${linkAttrs(v.url)}${thumb}${v.embed ? ` data-embed="${esc(v.embed)}"` : ''} aria-label="Play: ${name}">${still}${play}</a>`;
  },
  button: (b) => `<div class="btnw sz-${b.size}">${link(b.url, `btn lk-${b.look}`, `${b.icon ? icon(b.icon) : ''}${b.text ? `<span>${esc(b.text)}</span>` : ''}`, b.text ? '' : ` aria-label="${esc(b.icon)}"`)}</div>`,
  gallery: (b, s, edit) => (b.images.length
    ? `<div class="gal" style="grid-template-columns:repeat(${b.cols},1fr)">${b.images.map((k, i) => `<button type="button" data-zoom aria-label="Open photo ${i + 1}">${img(s, k)}</button>`).join('')}</div>`
    : empty('layout-grid', 'Add photos', edit)),
  slides: (b, s, edit) => (b.images.length
    ? `<div class="sl" data-slides${b.autoplay ? ' data-auto' : ''}><div class="sl-t">${b.images.map((k, i) => img(s, k, `Slide ${i + 1}`)).join('')}</div>${b.images.length > 1 ? `<div class="dots">${b.images.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}</div>`
    : empty('gallery-horizontal', 'Add slides', edit)),
  list: (b) => {
    const tag = b.marker === 'number' ? 'ol' : 'ul';
    const mark = { check: icon('check'), bullet: '<b class="dot"></b>' };
    return `<div class="t al-left va-top"><${tag} class="li li-${b.marker} fitme">${b.items.map((it, i) => {
      const a = linkAttrs(it.url);
      const m = b.marker === 'number' ? `${i + 1}.` : mark[b.marker] || '';
      return `<li>${m ? `<span class="mk">${m}</span>` : ''}${a ? `<a${a}>${esc(it.text)}</a>` : `<span>${esc(it.text)}</span>`}${a && b.marker === 'rows' ? icon('chevron-right') : ''}</li>`;
    }).join('')}</${tag}></div>`;
  },
  // <details> opens by itself, so these work even where scripts are switched off.
  accordion: (b) => `<div class="t al-left va-top"><div class="fitme acc">${b.items.filter((i) => i.title || i.text).map((i) => `<details class="ac"><summary><span>${esc(i.title)}</span>${icon('chevron-down')}</summary>${paras(i.text)}</details>`).join('')}</div></div>`,
  prices: (b) => `<div class="t al-left va-top"><div class="fitme pl">${b.items.map((i) => {
    if (i.head) return i.name ? `<h3>${esc(i.name)}</h3>` : '';
    if (!i.name && !i.price && !i.text) return '';
    const top = `<b>${esc(i.name)}</b>${i.price ? `<span>${esc(i.price)}</span>` : ''}`;
    return b.fold && i.text ? `<details class="ac pm"><summary>${top}${icon('chevron-down')}</summary><p>${esc(i.text)}</p></details>`
      : `<div class="pm"><div class="pr">${top}</div>${i.text ? `<p>${esc(i.text)}</p>` : ''}</div>`;
  }).join('')}</div></div>`,
  calendar: eventsInner,
  chart: chartInner,
  icon: (b) => link(b.url, `ico lk-${b.look}`, icon(b.icon), ` aria-label="${esc(b.icon.replace(/-/g, ' '))}"`),
  divider: (b) => (b.look === 'space' ? '' : `<div class="hr hr-${b.look}" style="--k:${b.thick}">${b.look === 'dots' ? '<i></i><i></i><i></i>' : ''}</div>`),
};

export const blockStyle = (b) => `--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h}`;

export function blockInner(b, site, edit) {
  const t = site.theme;
  const { fill, css } = paint(b.bg, b.color, t);
  const cls = `in in-${b.type}${fill ? ' filled' : ''}${b.bleed ? ` bleed${b.x === 0 ? ' bl' : ''}${b.x + b.w === 4 ? ' br' : ''}` : ''}`;
  return `<div class="${cls}"${css ? ` style="${css}"` : ''}>${inner[b.type](b, site, edit)}</div>`;
}

const socialRow = (list, cls) => (list.length
  ? `<div class="${cls}">${list.map(([ic, name, u]) => `<a${linkAttrs(u)} aria-label="${name}">${icon(ic)}</a>`).join('')}</div>` : '');

const row = ([ic, name, value, u]) => `<a class="mi"${linkAttrs(u)}>${icon(ic)}<span>${name}<small>${/^https?:/i.test(value) ? 'Open map' : esc(value.replace(/^(mailto|tel):/i, ''))}</small></span></a>`;
/** The drop-down, always in this order: location, social media, then links. Empty ones are left out. */
export function menuItems(m) {
  return places(m).map(row).join('') + socialRow(socials(m), 'soc')
    + m.links.filter((l) => cleanUrl(l.url)).map((l) => `<a class="mi"${linkAttrs(l.url)}><span>${esc(l.text.trim() || cleanUrl(l.url).replace(/^(https?:\/\/(www\.)?|mailto:|tel:|sms:)|\/$/g, ''))}</span></a>`).join('');
}
/** Every way to get in touch as one list, for paper. */
export const contactList = (m) => direct(m).map(row).join('') + (m.looks.links.on ? menuItems(m) : '');

export function headerInner(site, edit, open) {
  const h = site.header, m = h.menu;
  let logo = '';
  if (h.mode === 'text') logo = `<div class="logo word"><strong>${esc(h.title || site.name)}</strong></div>`;
  else if (h.mode === 'image') {
    const body = h.src ? img(site, h.src, site.name) : empty('camera', 'Logo or photo', edit);
    if (body) logo = `<div class="logo sh-${h.shape}">${body}</div>`;
  }
  const attrs = (k) => { const l = m.looks[k]; return `class="cellb mb-${m.shape}" style="${paint(l.bg, l.color, site.theme).css}"`; };
  const filled = Object.fromEntries(direct(m).map(([, name, , u]) => [name === 'Call' ? 'phone' : 'email', [name, u]]));
  const cells = ['phone', 'email'].filter((k) => m.looks[k].on).map((k) => {
    const pic = icon(k === 'phone' ? 'phone' : 'mail');
    // In the editor these open their settings instead of calling, and look faint until filled in.
    if (edit) return `<button type="button" ${attrs(k)} data-cell="${k}"${filled[k] ? '' : ' data-blank'} aria-label="${k === 'phone' ? 'Phone' : 'Email'}">${pic}</button>`;
    return filled[k] ? `<a ${attrs(k)}${linkAttrs(filled[k][1])} aria-label="${filled[k][0]}">${pic}</a>` : '';
  }).join('');
  const items = menuItems(m), face = icon(m.looks.links.icon), nav = `<nav class="menu">${items}</nav>`;
  const drop = !m.looks.links.on ? '' : edit ? `<div class="drop"><button type="button" ${attrs('links')} data-cell="links"${items ? '' : ' data-blank'} aria-label="Links">${face}</button>${open && items ? nav : ''}</div>`
    : items ? `<details class="drop"><summary ${attrs('links')} aria-label="Links">${face}</summary>${nav}</details>` : '';
  const act = cells || drop ? `<div class="act">${cells ? `<div class="pair">${cells}</div>` : ''}${drop}</div>` : '';
  const wide = logo && h.mode === 'image' && h.shape === 'wide';
  return logo || act ? `<div class="hd hd-${logo ? h.mode : 'none'}${wide ? ' hd-wide' : ''}">${logo}${act}</div>` : '';
}

/** The call to action: one full-width button on every site, such as "review us on Google". */
export function ctaInner(site, edit) {
  const c = site.cta, a = linkAttrs(c.url);
  if (!c.on) return '';
  if (!a && !edit) return '';
  const inside = `${c.icon ? icon(c.icon) : ''}<span>${esc(c.text.trim() || CTA_TEXT)}</span>`;
  const style = ` style="${paint(c.bg, c.color, site.theme).css}"`;
  return edit ? `<div class="cta"${style}>${inside}</div>` : `<a class="cta"${style}${a}>${inside}</a>`;
}

/** Every page ends with this: words only. */
export function footerInner(site) {
  const f = site.footer, { css } = paint(f.bg, f.color, site.theme);
  if (!f.on) return '';
  return `<div class="ft al-${f.align}${f.line ? ' ft-line' : ''}" style="${css}"><p>${esc(f.text.trim() ? f.text : 'The end')}</p></div>`;
}

/** The background photo with its color overlay. It stays put while the page scrolls. */
export function backdrop(site) {
  const t = site.theme, src = t.photo && site.assets[t.photo];
  if (!src) return '';
  return `<div class="bgp" style="background-image:url(${src})">${t.tint && t.dim ? `<i style="background:${t.tint};opacity:${t.dim / 100}"></i>` : ''}</div>`;
}

export function siteStyle(site) {
  const t = site.theme;
  const back = `background:${t.bg2 && !t.photo ? `linear-gradient(${t.bg},${t.bg2})` : backing(t)}`;
  const ink = onCard(t), card = `color-mix(in srgb,${ink} 8%,${t.bg})`;
  return `--card:${card};--on-card:${ink};${t.photo ? `--ph:${card};--on-ph:${ink};` : ''}--bg:${backing(t)};--fg:${t.fg};--accent:${t.accent};--on-accent:${inkOn(t.accent)};--r:${CORNERS[t.corners]};--g:${SPACING[t.spacing]};font-family:${FONTS[t.font][1].replace(/"/g, "'")};${back}`;
}

// Blocks whose words can need more room than planned; the rows around them stretch to fit.
const GROWS = ['text', 'list', 'accordion', 'prices', 'form', 'calendar', 'chart'];

/** The finished page, as visitors see it. */
export function renderSite(draft) {
  const site = finished(draft);
  return `<div class="site" style="${siteStyle(site)}">${backdrop(site)}<div class="phone"><main class="page"><header class="head">${headerInner(site, false)}</header>
<div class="grid flow" style="--rows:${pageRows(site)}">${site.blocks.slice().sort((a, b) => a.y - b.y || a.x - b.x).map((b) => `<section class="b${GROWS.includes(b.type) ? ' grow' : ''}" id="b-${b.id}" style="${blockStyle(b)}">${blockInner(b, site, false)}</section>`).join('')}</div><div class="ctaw">${ctaInner(site)}</div><footer class="foot">${footerInner(site)}</footer></main></div></div>`;
}
