// What a site is made of, and the gatekeeper for data that arrives from outside
// (links and files): clean() keeps only known fields with safe values.
import { place, remove, rows, COLS } from './layout.js?v=20261230-6aa2264';
import { hasIcon } from './icons.js?v=20261230-6aa2264';

export const uid = () => Math.random().toString(36).slice(2, 9);

export const FONTS = {
  sans: ['Clean', 'ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif'],
  serif: ['Serif', 'ui-serif,"New York",Georgia,"Noto Serif","Times New Roman",serif'],
  round: ['Rounded', 'ui-rounded,"SF Pro Rounded","Hiragino Maru Gothic ProN",Nunito,Quicksand,system-ui,sans-serif'],
  mono: ['Mono', 'ui-monospace,"SF Mono",Menlo,"Roboto Mono","Droid Sans Mono",monospace'],
};
export const CORNERS = { square: 0, soft: 12, round: 24 };
export const SPACING = { none: 0, small: 8, medium: 16 };

const T = (name, bg, bg2, fg, accent, font = 'sans', corners = 'soft', spacing = 'small') =>
  ({ name, bg, bg2, fg, accent, font, corners, spacing });
export const THEMES = [
  T('Classic', '#ffffff', '', '#1f1f1e', '#1f1f1e'),
  T('Editorial', '#ffffff', '', '#1c1c1c', '#1d3f66', 'serif', 'square', 'medium'),
  T('Onyx', '#000000', '', '#ffffff', '#ffffff'),
  T('Graphite', '#1e1f22', '', '#f2f2f3', '#d6b678', 'serif'),
  T('Harbor', '#14304d', '', '#f4f8fc', '#f2f6fa'),
  T('Evergreen', '#1c3a2f', '', '#f3f1e7', '#e3d6b4', 'serif'),
  T('Clay', '#f1e6dc', '', '#3a261c', '#96472b', 'serif'),
  T('Mist', '#dfe8f0', '', '#152a3c', '#285a86'),
];

// Block types: label, icon, default size, smallest width, starting content.
/** What the drop-down button can show, besides everything in PICKABLE. */
export const MENU_ICONS = ['menu', 'plus', 'ellipsis', 'chevron-down', 'layout-grid', 'list', 'smile', 'link', 'image'];

// Social networks, in the order they appear: key, name, icon, address before the username.
export const SOCIALS = [
  ['instagram', 'Instagram', 'instagram', 'https://instagram.com/'],
  ['facebook', 'Facebook', 'facebook', 'https://facebook.com/'],
  ['tiktok', 'TikTok', 'music', 'https://tiktok.com/@'],
  ['youtube', 'YouTube', 'youtube', 'https://youtube.com/@'],
  ['x', 'X (Twitter)', 'twitter', 'https://x.com/'],
  ['linkedin', 'LinkedIn', 'linkedin', 'https://linkedin.com/in/'],
];

export const CHART_SAMPLE = [{ label: 'First', value: '40' }, { label: 'Second', value: '65' }, { label: 'Third', value: '25' }];

export const TYPES = {
  slot: { label: 'Empty square', icon: 'plus', w: 1, h: 1, min: 1, make: () => ({ hint: '' }) }, // a plus sign to tap, or a faint title or icon; visitors never see it
  text: { label: 'Text', icon: 'type', w: 4, h: 1, min: 1, make: () => ({ text: '', style: 'body', align: 'left', valign: 'middle', auto: true }) },
  image: { label: 'Photo', icon: 'image', w: 4, h: 3, min: 1, make: () => ({ src: '', alt: '', fit: 'cover', shape: 'theme', bleed: false, url: '' }) },
  video: { label: 'Video', icon: 'video', w: 4, h: 2, min: 1, make: () => ({ src: '', poster: '', link: '', fit: 'cover', bleed: false, title: '' }) },
  button: { label: 'Button', icon: 'mouse-pointer-click', w: 4, h: 1, min: 1, make: () => ({ text: 'Button', url: '', look: 'solid', size: 'slim', icon: '' }) },
  gallery: { label: 'Gallery', icon: 'layout-grid', w: 4, h: 4, min: 1, make: () => ({ images: [], cols: 2 }) },
  slides: { label: 'Slideshow', icon: 'gallery-horizontal', w: 4, h: 3, min: 2, make: () => ({ images: [], autoplay: true, bleed: false }) },
  list: { label: 'List', icon: 'list', w: 4, h: 2, min: 2, make: () => ({ items: [{ text: 'First item', url: '' }, { text: 'Second item', url: '' }], marker: 'bullet', auto: true }) },
  accordion: { label: 'Accordion', icon: 'chevron-down', w: 4, h: 2, min: 2, make: () => ({ items: [{ title: 'First question', text: 'Write as much as you like here.\n\nLeave an empty line to start a new paragraph.' }, { title: 'Second question', text: 'Write the answer here.' }], auto: true }) },
  prices: { label: 'Menu', icon: 'utensils', w: 4, h: 3, min: 2, make: () => ({ items: [{ head: true, name: 'Section name' }, { name: 'First item', price: '$10', text: 'Describe it here.' }, { name: 'Second item', price: '$12', text: 'Describe it here.' }], fold: false, auto: true }) },
  calendar: { label: 'Events', icon: 'calendar', w: 4, h: 2, min: 2, make: () => ({ events: [], url: '', book: 'Book a time', gcal: '', gbook: 'View Google Calendar', auto: true }) },
  chart: { label: 'Chart', icon: 'chart', w: 4, h: 2, min: 2, make: () => ({ look: 'bars', title: '', items: structuredClone(CHART_SAMPLE), auto: true }) },
  icon: { label: 'Icon', icon: 'smile', w: 1, h: 1, min: 1, make: () => ({ icon: 'instagram', url: '', look: 'soft' }) },
  divider: { label: 'Divider', icon: 'minus', w: 4, h: 1, min: 1, make: () => ({ look: 'line', thick: 3 }) },
};

export const newBlock = (type, at = {}) => {
  const t = TYPES[type];
  return { id: uid(), type, x: 0, y: 0, w: t.w, h: t.h, bg: '', color: '', ...t.make(), ...at };
};

/** Turn what people type ("jo@x.com", "555 123 4567", "x.com") into a safe link. */
export function cleanUrl(v) {
  const s = String(v ?? '').trim().replace(/[\u0000-\u001f]/g, '');
  if (!s) return '';
  if (/^(https?:\/\/|mailto:|tel:|sms:)/i.test(s)) return s;
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(s)) return 'mailto:' + s;
  if (/^\+?[\d\s().-]{7,}$/.test(s)) return 'tel:' + s.replace(/[^\d+]/g, '');
  if (/^[a-z][a-z\d+.-]*:(?!\d)/i.test(s)) return ''; // javascript:, data: and friends
  return /^[^\s/]+\.[^\s]+$/.test(s) ? 'https://' + s : '';
}

/** The menu's own fields: people type a number, an address or a username. */
export const phoneUrl = (v) => {
  const s = String(v ?? '').replace(/^tel:/i, '');
  const n = s.replace(/[^\d+]/g, '');
  return /^[\d\s().+-]+$/.test(s) && n.length > 2 ? `tel:${n}` : '';
};
export const emailUrl = (v) => { const u = cleanUrl(v); return /^mailto:/i.test(u) ? u : ''; };
export const placeUrl = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? cleanUrl(s) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s)}`;
};
export const socialUrl = (key, v) => {
  const s = String(v ?? '').trim(), net = SOCIALS.find((n) => n[0] === key);
  if (!s || !net) return '';
  const name = s.replace(/^@/, '');
  if (/^[\w.-]+$/.test(name) && !/\.(com|net|org|be|me)$/i.test(name)) return net[3] + name;
  const u = cleanUrl(s);
  return /^https?:/i.test(u) ? u : '';
};
/** Phone and email, which have their own squares at the top of the page. */
export const direct = (menu) => [
  ['phone', 'Call', menu.phone, menu.looks.phone.on && phoneUrl(menu.phone)],
  ['mail', 'Email', menu.email, menu.looks.email.on && emailUrl(menu.email)],
].filter((c) => c[3]);
export function places(menu) {
  return [
    ['map-pin', 'Location', menu.place, placeUrl(menu.place)],
  ].filter((c) => c[3]);
}
export const socials = (menu) => SOCIALS.map(([k, name, ic]) => [ic, name, socialUrl(k, menu.social[k])]).filter((c) => c[2]);

/** "2027-01-15" as a day, or null when there is no such day. */
export function dateOf(v) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v);
  if (!m) return null;
  const d = new Date(+m[1], m[2] - 1, +m[3]);
  return d.getMonth() === m[2] - 1 && d.getDate() === +m[3] ? d : null;
}

/** A Google Calendar address: a shared link, a booking page, embed code, or the calendar's ID. */
export function googleUrl(v) {
  const s = String(v ?? '').trim(), code = /<iframe[^>]*\ssrc="([^"]+)"/i.exec(s);
  const u = code ? code[1].replace(/&amp;/g, '&') : s;
  if (/^[^\s@/:<>"]+@[^\s@/:<>"]+\.[^\s@/:<>"]+$/.test(u)) return `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(u)}`;
  const link = cleanUrl(u);
  if (/\/private-/i.test(link)) return ''; // the "secret address" opens a whole private calendar
  return /^https:\/\/(calendar\.google\.com|calendar\.app\.google|www\.google\.com\/calendar)\//i.test(link) ? link : '';
}

/** A link to a video. YouTube and Vimeo ones also get an address that plays inside the page. */
export function videoLink(v) {
  const url = cleanUrl(v);
  if (!/^https?:/i.test(url)) return null;
  const y = /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/i.exec(url);
  if (y) return { url, embed: `https://www.youtube-nocookie.com/embed/${y[1]}?autoplay=1&playsinline=1&rel=0`, thumb: `https://i.ytimg.com/vi/${y[1]}/hqdefault.jpg` };
  const m = /^https?:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d{5,12})(?:\/([\da-f]{6,20})|\?(?:[^#]*&)?h=([\da-f]{6,20}))?/i.exec(url), key = m && (m[2] || m[3]);
  return { url, embed: m ? `https://player.vimeo.com/video/${m[1]}?autoplay=1${key ? `&h=${key}` : ''}` : '', thumb: '' };
}

/** "6:30 PM" in minutes, so events on one day line up. No readable time comes first. */
const minutes = (s) => {
  const m = /(\d{1,2})(?::(\d\d))?\s*([ap])?/i.exec(s);
  return m ? (m[3] ? (m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0) : Number(m[1])) * 60 + Number(m[2] || 0) : -1;
};
/** Events that have a real date, earliest first. */
export const eventsInOrder = (b) => b.events.filter((e) => dateOf(e.date))
  .sort((x, y) => (x.date === y.date ? minutes(x.time) - minutes(y.time) : x.date < y.date ? -1 : 1));

/** The number in what was typed: "$1,200" is 1200. Rows without one are left out. */
export const chartRows = (b) => b.items.map((i) => {
  const s = i.value.replace(/[,\s]/g, ''), m = /\d*\.?\d+/.exec(s);
  return m && { label: i.label, value: i.value.trim(), n: /^[^\d]*[-\u2212(]/.test(s) ? -Number(m[0]) : Number(m[0]) };
}).filter(Boolean);

const blank = (b) => b.type === 'slot' || (b.type === 'image' && !b.src) || (b.type === 'video' && !b.src && !videoLink(b.link)) || (b.images && !b.images.length)
  || (b.type === 'calendar' && !eventsInOrder(b).length && !cleanUrl(b.url) && !googleUrl(b.gcal))
  || (b.type === 'chart' && !chartRows(b).length);

export const CTA_TEXT = 'Call to Action';

const HEX = /^#[0-9a-f]{6}$/i;
const DATA = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
const isMedia = (v) => isVideo(v) || (!(typeof v === 'string' && v.startsWith('data:video')) && DATA.test(v));
/** Videos are far too long for one pattern, so they are checked a piece at a time. */
export function isVideo(v) {
  const m = typeof v === 'string' && /^data:video\/(mp4|webm);base64,/.exec(v.slice(0, 40));
  if (!m) return false;
  for (let i = m[0].length; i < v.length; i += 1e5) if (!(i + 1e5 < v.length ? /^[A-Za-z0-9+/]+$/ : /^[A-Za-z0-9+/]*=*$/).test(v.slice(i, i + 1e5))) return false;
  return v.length > m[0].length;
}
const str = (v, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '');
const one = (v, options, d) => (options.includes(v) ? v : d);
const hex = (v, d = '') => (HEX.test(v) ? v : d);
const int = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const id = (v) => (typeof v === 'string' && /^[\w-]{1,24}$/.test(v) ? v : uid());

function cleanBlock(b, hasAsset) {
  if (!b || !Object.hasOwn(TYPES, b.type)) return null;
  const w = int(b.w, 1, COLS, 4);
  const o = {
    id: id(b.id), type: b.type, w, h: int(b.h, 1, 60, 1), x: int(b.x, 0, COLS - w, 0), y: int(b.y, 0, 2000, 0),
    bg: HEX.test(b.bg) ? b.bg : one(b.bg, ['card', 'accent'], ''),
    color: HEX.test(b.color) ? b.color : one(b.color, ['accent'], ''),
  };
  const url = () => str(b.url, 2000);
  const src = (v) => (hasAsset(v) ? v : '');
  const images = () => arr(b.images, 40).filter(hasAsset);
  switch (b.type) {
    case 'slot': return { ...o, hint: one(b.hint, ['title', 'icon'], '') };
    case 'video': return { ...o, src: src(b.src), poster: src(b.poster), link: str(b.link, 2000), fit: one(b.fit, ['cover', 'contain'], 'cover'), bleed: !!b.bleed, title: str(b.title, 300) };
    case 'text': return { ...o, text: str(b.text), style: one(b.style, ['h1', 'h2', 'h3', 'body', 'small'], 'body'), align: one(b.align, ['left', 'center', 'right'], 'left'), valign: one(b.valign, ['top', 'middle', 'bottom'], 'middle'), auto: b.auto !== false };
    case 'image': return { ...o, src: src(b.src), alt: str(b.alt, 300), fit: one(b.fit, ['cover', 'contain'], 'cover'), shape: one(b.shape, ['theme', 'square', 'circle'], 'theme'), bleed: !!b.bleed, url: url() };
    case 'button': return { ...o, text: str(b.text, 200), url: url(), look: one(b.look, ['solid', 'soft', 'outline'], 'solid'), size: one(b.size, ['slim', 'fill'], 'slim'), icon: hasIcon(b.icon) ? b.icon : '' };
    case 'gallery': return { ...o, images: images(), cols: int(b.cols, 1, 4, 2) };
    case 'slides': return { ...o, images: images(), autoplay: !!b.autoplay, bleed: !!b.bleed };
    case 'list': return { ...o, items: arr(b.items, 60).map((i) => ({ text: str(i?.text, 500), url: str(i?.url, 2000) })), marker: one(b.marker, ['bullet', 'number', 'check', 'rows'], 'bullet'), auto: b.auto !== false };
    case 'accordion': return { ...o, items: arr(b.items, 60).map((i) => ({ title: str(i?.title, 300), text: str(i?.text, 20000) })), auto: b.auto !== false };
    case 'prices': return { ...o, items: arr(b.items, 200).map((i) => (i?.head ? { head: true, name: str(i.name, 200) } : { name: str(i?.name, 200), price: str(i?.price, 40), text: str(i?.text, 1500) })), fold: !!b.fold, auto: b.auto !== false };
    case 'calendar': return { ...o, events: arr(b.events, 200).map((i) => ({ date: dateOf(i?.date) ? i.date : '', time: str(i?.time, 60), title: str(i?.title, 200), text: str(i?.text, 20000), url: str(i?.url, 2000) })), url: url(), book: str(b.book, 80), gcal: str(b.gcal, 2000), gbook: str(b.gbook ?? 'View Google Calendar', 80), auto: b.auto !== false };
    case 'chart': return { ...o, look: one(b.look, ['bars', 'columns', 'line', 'donut'], 'bars'), title: str(b.title, 200), items: arr(b.items, 24).map((i) => ({ label: str(i?.label, 80), value: str(i?.value, 40) })), auto: b.auto !== false };
    case 'icon': return { ...o, icon: hasIcon(b.icon) ? b.icon : 'star', url: url(), look: one(b.look, ['plain', 'soft', 'solid'], 'soft') };
    default: return { ...o, look: one(b.look, ['line', 'dashed', 'dots', 'space'], 'line'), thick: int(b.thick, 1, 40, 2) };
  }
}

const paint = (v, named) => (HEX.test(v) ? v : one(v, named, named[0]));

function cleanMenu(raw) {
  let m = raw && typeof raw === 'object' ? raw : {};
  if (Array.isArray(m)) { // sites made before the menu had a fixed order
    const old = m, take = (re) => { const i = old.findIndex((k) => re.test(cleanUrl(k?.url)) && !k.to); return i < 0 ? '' : cleanUrl(old.splice(i, 1)[0].url).replace(re, ''); };
    m = { phone: take(/^tel:/i), email: take(/^mailto:/i), links: old };
  }
  // Links go to other sites only; items that jumped around the page are dropped.
  const links = arr(m.links, 20).filter((l) => l && !l.to).map((l) => ({ text: str(l.text, 80), url: str(l.url, 2000) }));
  while (links.length < 3) links.push({ text: '', url: '' });
  return {
    shape: one(m.shape, ['theme', 'circle', 'square'], 'theme'),
    looks: Object.fromEntries(Object.entries({ phone: 'phone', email: 'mail', links: 'link' }).map(([k, ic]) => {
      const l = m.looks?.[k] || {};
      // All three can be switched off. Only the links button can change its icon.
      return [k, { on: l.on !== false, ...(k === 'links' && { icon: hasIcon(l.icon) ? l.icon : ic }), bg: paint(l.bg, ['card', '', 'accent']), color: paint(l.color, ['', 'accent']) }];
    })),
    phone: str(m.phone, 60), email: str(m.email, 200), place: str(m.place, 300),
    social: Object.fromEntries(SOCIALS.map(([k]) => [k, str(m.social?.[k], 500)])), links,
  };
}

/** Bring a site from an earlier release up to date with how sites start now. */
function upgrade(s) {
  const out = { ...s, header: { ...s.header }, footer: { ...s.footer } };
  // The four sample icons that never got a link: their job moved to the menu.
  let blocks = arr(s.blocks, 400).filter((b) => b && typeof b === 'object');
  const sample = ['phone', 'mail', 'instagram', 'map-pin'].map((n) => blocks.find((b) => b.type === 'icon' && b.icon === n && !b.url && b.w === 1 && b.h === 1));
  if (sample.every((b) => b && b.y === sample[0].y)) for (const { id: k } of sample) blocks = remove(blocks, k);
  out.blocks = blocks;
  return out;
}

/** Release 3: phone and email got their own squares, and the starting card got plus signs. */
function upgrade3(s) {
  const out = { ...s, header: { ...s.header }, footer: { ...s.footer } };
  const m = out.header.menu;
  if (m && !Array.isArray(m) && !m.looks) {
    const own = m.icon && m.icon !== 'menu' ? m.icon : 'chevron-down';
    out.header.menu = { ...m, shape: m.size === 'small' ? 'theme' : m.shape, looks: { links: { icon: own, bg: m.bg, color: m.color } } };
  }
  if (!out.footer.bg) Object.assign(out.footer, { bg: 'card', line: false });
  // The old sample photo spot, if never filled, becomes the new plus signs (same space).
  let blocks = arr(s.blocks, 400).filter((b) => b && typeof b === 'object');
  const spot = blocks.find((b) => b.type === 'image' && !b.src && b.w === 4 && b.h === 3);
  if (spot) {
    blocks = blocks.filter((b) => b !== spot).concat(plusSigns(spot.y));
    const sample = blocks.find((b) => b.type === 'button' && !b.url && ['Get in touch', 'Visit my website'].includes(b.text) && b.h === 1);
    if (sample?.id) blocks = remove(blocks, sample.id);
  }
  out.blocks = blocks;
  return out;
}

/** Release 4: the links button wears a link icon unless another was picked on purpose. */
function upgrade4(s) {
  const m = s.header?.menu, l = m?.looks?.links;
  if (!l || !['chevron-down', 'plus', 'menu'].includes(l.icon)) return s;
  return { ...s, header: { ...s.header, menu: { ...m, looks: { ...m.looks, links: { ...l, icon: 'link' } } } } };
}

/** Four small squares, then two big ones: three rows of places to add things. */
const plusSigns = (y) => [
  ...[0, 1, 2, 3].map((x) => newBlock('slot', { x, y })),
  ...[0, 2].map((x) => newBlock('slot', { x, y: y + 1, w: 2, h: 2 })),
];

/** Set where the page ends: as high as the last thing on it. Plus signs left below are cleared away. */
export function endAt(blocks, n) {
  const kept = blocks.filter((b) => b.type !== 'slot' || b.y + b.h <= n);
  return { blocks: kept, end: Math.max(rows(kept), 0, n) };
}

/** Rows on the page: at least enough for the content, more if it was dragged longer. */
export const pageRows = (site) => Math.max(rows(site.blocks), site.end);

/** The page as it is given out: anything typed but switched off or not working stays with its owner. */
export function published(site) {
  const { header: hd, cta, footer } = site, m = hd.menu, on = (k) => m.looks[k].on, none = { text: '', url: '' };
  const menu = {
    ...m, phone: on('phone') && phoneUrl(m.phone) ? m.phone : '', email: on('email') && emailUrl(m.email) ? m.email : '',
    place: on('links') ? m.place : '', social: Object.fromEntries(Object.entries(m.social).map(([k, v]) => [k, on('links') && socialUrl(k, v) ? v : ''])),
    links: m.links.map((l) => (on('links') && cleanUrl(l.url) ? l : none)),
  };
  const tidy = (b) => {
    if (b.type === 'video') return b.src || !videoLink(b.link) ? { ...b, link: '' } : b;
    if (b.type === 'calendar') return { ...b, events: eventsInOrder(b), url: cleanUrl(b.url) && b.url, gcal: googleUrl(b.gcal) && b.gcal };
    if (b.type === 'chart') return { ...b, items: b.items.filter((i) => chartRows({ items: [i] }).length) };
    return b;
  };
  return {
    ...site, header: { ...hd, title: hd.mode === 'text' ? hd.title : '', menu }, blocks: site.blocks.map(tidy),
    cta: cta.on && cleanUrl(cta.url) ? cta : { ...cta, ...none }, footer: footer.on ? footer : { ...footer, text: '' },
  };
}

/** What visitors get: squares that were never filled leave no hole behind. */
export function finished(site) {
  const spare = pageRows(site) - rows(site.blocks);
  let { blocks } = site;
  for (const b of blocks) if (blank(b)) blocks = remove(blocks, b.id);
  return { ...site, blocks, end: rows(blocks) + spare };
}

export function clean(raw) {
  let s = raw && typeof raw === 'object' ? raw : {};
  if (!(s.v >= 2)) s = upgrade(s);
  if (!(s.v >= 3)) s = upgrade3(s);
  if (!(s.v >= 4)) s = upgrade4(s);
  // Release 5 changed the button's starting words; one nobody had set up yet follows along.
  // Release 6 dropped the button's starting star; one with no link yet follows along.
  if (!(s.v >= 6) && s.cta?.icon === 'star' && !s.cta.url) s = { ...s, cta: { ...s.cta, icon: '' } };
  if (!(s.v >= 5) && s.cta?.text === 'Leave us a Google review' && !s.cta.url) s = { ...s, cta: { ...s.cta, text: CTA_TEXT } };
  const assets = {};
  for (const [k, v] of Object.entries(s.assets || {})) {
    if (/^[\w-]{1,24}$/.test(k) && k !== '__proto__' && typeof v === 'string' && isMedia(v)) assets[k] = v;
  }
  const hasAsset = (k) => typeof k === 'string' && Object.hasOwn(assets, k);
  const t = s.theme || {}, h = s.header || {}, f = s.footer || {}, c = s.cta || {}, p = THEMES[0];
  const seen = new Set();
  // Forms were only offered briefly. Take them out and close the space they leave.
  const gone = new Set();
  const known = arr(s.blocks, 400).map((b) => { if (b?.type !== 'form') return b; const k = uid(); gone.add(k); return { ...b, id: k, type: 'slot' }; });
  let blocks = known.map((b) => cleanBlock(b, hasAsset)).filter(Boolean);
  for (const b of blocks) { if (seen.has(b.id)) b.id = uid(); seen.add(b.id); }
  for (const { id: k } of [...blocks]) blocks = place(blocks, k, {}, { tidy: false }); // no overlaps
  for (const k of gone) if (blocks.some((b) => b.id === k)) blocks = remove(blocks, k);
  return {
    v: 6, id: id(s.id), name: str(s.name, 80) || 'Page 01', updated: int(s.updated, 0, 1e15, 0),
    theme: {
      name: str(t.name, 20), bg: hex(t.bg, p.bg), bg2: hex(t.bg2), fg: hex(t.fg, p.fg), accent: hex(t.accent, p.accent),
      font: one(t.font, Object.keys(FONTS), 'sans'), corners: one(t.corners, Object.keys(CORNERS), 'soft'),
      spacing: one(t.spacing, Object.keys(SPACING), 'small'), photo: hasAsset(t.photo) ? t.photo : '',
      tint: hex(t.tint), dim: int(t.dim, 0, 100, 0),
    },
    header: {
      mode: one(h.mode, ['image', 'text', 'none'], 'image'), src: hasAsset(h.src) ? h.src : '', title: str(h.title, 60),
      shape: one(h.shape, ['circle', 'rounded', 'wide'], 'circle'),
      menu: cleanMenu(Array.isArray(h.menu) ? h.menu.slice(0, 20) : h.menu),
    },
    cta: {
      on: c.on !== false,
      text: str(c.text ?? CTA_TEXT, 120), url: str(c.url, 2000), icon: c.icon === '' ? '' : hasIcon(c.icon) ? c.icon : '',
      bg: paint(c.bg, ['accent', 'card', '']), color: paint(c.color, ['', 'accent']),
    },
    footer: {
      on: f.on !== false,
      text: str(f.text, 1000), align: one(f.align, ['left', 'center', 'right'], 'center'), line: !!f.line,
      bg: paint(f.bg, ['card', '', 'accent']), color: paint(f.color, ['', 'accent']),
    },
    end: int(s.end, 0, 2000, 0), blocks, assets,
  };
}

/** Photos a site actually uses, with the widest size (in squares) each is shown at. */
export function usedAssets(site) {
  const use = {};
  const add = (k, w) => { if (k) use[k] = Math.max(use[k] || 0, w); };
  add(site.theme.photo, 4);
  if (site.header.mode === 'image') add(site.header.src, site.header.shape === 'wide' ? 4 : 2);
  for (const b of site.blocks) {
    if (b.type === 'image') add(b.src, b.w);
    if (b.type === 'video') { add(b.src, b.w); add(b.poster, b.w); }
    if (b.type === 'slides') b.images.forEach((k) => add(k, b.w));
    if (b.type === 'gallery') b.images.forEach((k) => add(k, Math.max(1.5, b.w / b.cols)));
  }
  return use;
}

/** The next free default name: Page 01, Page 02 and so on. */
export const nextName = (names) => `Page ${String(Math.max(0, ...names.map((n) => +(/^Page (\d{1,6})$/.exec(n)?.[1] ?? 0))) + 1).padStart(2, '0')}`;

/** Every page starts from this card. */
export const newCard = (name = 'Page 01') => clean({
  v: 6, id: uid(), name, theme: THEMES[0], header: { mode: 'image', shape: 'circle' }, footer: { text: 'The end' },
  blocks: [
    { type: 'text', y: 0, w: 4, h: 1, style: 'h1', text: 'Your name', valign: 'bottom' },
    { type: 'text', y: 1, w: 4, h: 1, text: 'Say what you do in a sentence or two. Tap this to change it.', valign: 'top' },
    ...plusSigns(2),
    { type: 'slot', y: 5, w: 3, h: 1, hint: 'title' }, { type: 'slot', x: 3, y: 5, w: 1, h: 1, hint: 'icon' },
  ].map((b) => ({ ...newBlock(b.type), ...b })),
});
