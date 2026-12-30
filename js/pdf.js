// Makes a one-page PDF of a site: drawn to a picture, with working links on top.
import { remove, setHeight } from './layout.js';
import { formTarget } from './model.js';
import { renderSite, backing, contactList } from './render.js';

const W = 390;

function box(ctx, r, radius) {
  const k = Math.min(radius, r.width / 2, r.height / 2);
  ctx.beginPath();
  ctx.moveTo(r.x + k, r.y);
  ctx.arcTo(r.x + r.width, r.y, r.x + r.width, r.y + r.height, k);
  ctx.arcTo(r.x + r.width, r.y + r.height, r.x, r.y + r.height, k);
  ctx.arcTo(r.x, r.y + r.height, r.x, r.y, k);
  ctx.arcTo(r.x, r.y, r.x + r.width, r.y, k);
  ctx.closePath();
}

function photo(ctx, im, r, fit, posX = 0.5) {
  const iw = im.naturalWidth, ih = im.naturalHeight;
  if (!iw || !ih) return;
  const k = Math[fit === 'contain' ? 'min' : 'max'](r.width / iw, r.height / ih);
  ctx.save();
  ctx.beginPath(); ctx.rect(r.x, r.y, r.width, r.height); ctx.clip();
  ctx.drawImage(im, r.x + (r.width - iw * k) * posX, r.y + (r.height - ih * k) / 2, iw * k, ih * k);
  ctx.restore();
}

const load = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

async function icons(host) {
  const map = new Map();
  await Promise.all([...host.querySelectorAll('svg')].map(async (svg) => {
    const c = svg.cloneNode(true), { width, height } = svg.getBoundingClientRect();
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    c.setAttribute('color', getComputedStyle(svg).color);
    if (svg.matches('.ic')) c.setAttribute('stroke', getComputedStyle(svg).color);
    c.setAttribute('width', width * 3); c.setAttribute('height', height * 3);
    map.set(svg, await load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(c))}`));
  }));
  return map;
}

function words(ctx, node, cs, at) {
  const range = document.createRange();
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  ctx.fillStyle = cs.color;
  if ('letterSpacing' in ctx) ctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
  const m = ctx.measureText('Hg');
  for (const w of node.data.matchAll(/\S+/g)) {
    // A long word can wrap, so split it wherever the line changes.
    let from = w.index;
    const end = w.index + w[0].length, top = (i) => { range.setStart(node, i); range.setEnd(node, i + 1); return range.getClientRects()[0]?.top ?? 0; };
    while (from < end) {
      let to = from + 1;
      const y = top(from);
      while (to < end && Math.abs(top(to) - y) < 2) to++;
      range.setStart(node, from); range.setEnd(node, to);
      const r = at(range.getClientRects()[0] || range.getBoundingClientRect());
      const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent;
      ctx.fillText(node.data.slice(from, to), r.x, r.y + (r.height - asc - desc) / 2 + asc);
      from = to;
    }
  }
}

function paint(ctx, el, at, svgs) {
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return;
  const r = at(el.getBoundingClientRect());
  ctx.save();
  ctx.globalAlpha *= Number(cs.opacity);
  const radius = cs.borderTopLeftRadius.endsWith('%') ? Infinity : parseFloat(cs.borderTopLeftRadius) || 0;
  const cls = el.classList;
  if (el.closest('.ch') && new Set([cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomLeftRadius]).size > 1) { // bars are rounded at one end only
    if (!/^(transparent|rgba\(.*, 0\))$/.test(cs.backgroundColor)) {
      ctx.beginPath(); ctx.fillStyle = cs.backgroundColor;
      const k = Math.min(r.width, r.height), c = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((q) => Math.min(k, parseFloat(cs[`border${q}Radius`])));
      if (ctx.roundRect) ctx.roundRect(r.x, r.y, r.width, r.height, c); else ctx.rect(r.x, r.y, r.width, r.height);
      ctx.fill();
    }
    for (const n of el.children) paint(ctx, n, at, svgs);
    return ctx.restore();
  }
  if (el.tagName === 'svg') {
    if (svgs.get(el)) ctx.drawImage(svgs.get(el), r.x, r.y, r.width, r.height);
    return ctx.restore();
  }
  if (el.tagName === 'IMG') {
    photo(ctx, el, r, cs.objectFit, cs.objectPosition.startsWith('0') ? 0 : 0.5);
    return ctx.restore();
  }
  if (!/^(transparent|rgba\(.*, 0\))$/.test(cs.backgroundColor)) { box(ctx, r, radius); ctx.fillStyle = cs.backgroundColor; ctx.fill(); }
  const line = (y, width, color, dash) => {
    ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash ? [width * 3, width * 3] : []);
    ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.width, y); ctx.stroke();
  };
  if (cls.contains('hr-line') || cls.contains('hr-dashed')) {
    const a = getComputedStyle(el, '::after');
    line(r.y + r.height / 2, parseFloat(a.borderTopWidth), a.borderTopColor, cls.contains('hr-dashed'));
  }
  if (cls.contains('ft-line')) {
    const a = getComputedStyle(el, '::before'), pad = parseFloat(a.left);
    ctx.save(); ctx.globalAlpha *= 0.3; ctx.fillStyle = cs.color; ctx.fillRect(r.x + pad, r.y, r.width - pad * 2, 1); ctx.restore();
  }
  if (cls.contains('lk-outline')) { box(ctx, { x: r.x + 1, y: r.y + 1, width: r.width - 2, height: r.height - 2 }, radius); ctx.lineWidth = 1.5; ctx.strokeStyle = cs.color; ctx.stroke(); }
  if (cls.contains('ev')) line(r.y, 1, cs.borderTopColor);
  if (cls.contains('ch-c')) line(r.y + r.height, 1, cs.borderBottomColor);
  if (el.matches('li,.ac') && parseFloat(cs.borderBottomWidth)) line(r.y + r.height, 1, cs.borderBottomColor);
  if (cs.overflowX !== 'visible') { box(ctx, r, radius); ctx.clip(); }
  for (const n of el.childNodes) {
    if (n.nodeType === 3 && n.data.trim()) words(ctx, n, cs, at);
    else if (n.nodeType === 1) paint(ctx, n, at, svgs);
  }
  ctx.restore();
}

function assemble(jpeg, pw, ph, w, h, links) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let size = 0;
  const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; };
  const obj = (body, stream) => { offs.push(size); put(`${offs.length} 0 obj\n${body}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
  const n = (v) => v.toFixed(2);
  put('%PDF-1.4\n');
  obj('<</Type/Catalog/Pages 2 0 R>>');
  obj('<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n(w)} ${n(h)}]/Resources<</XObject<</P 4 0 R>>>>/Contents 5 0 R/Annots[${links.map((_, i) => `${i + 6} 0 R`).join(' ')}]>>`);
  obj(`<</Type/XObject/Subtype/Image/Width ${pw}/Height ${ph}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>`, jpeg);
  const draw = `q ${n(w)} 0 0 ${n(h)} 0 0 cm /P Do Q`;
  obj(`<</Length ${draw.length}>>`, draw);
  for (const { r, url } of links) {
    obj(`<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${n(r.x)} ${n(h - r.y - r.height)} ${n(r.x + r.width)} ${n(h - r.y)}]/A<</S/URI/URI(${url.replace(/[\\()]/g, '\\$&')})>>>>`);
  }
  const start = size;
  put(`xref\n0 ${offs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${offs.length + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function makePdf(site) {
  const host = document.createElement('div');
  host.className = 'paper';
  let { blocks } = site;
  for (const b of blocks) if (b.type === 'form') blocks = formTarget(b, site)?.mail ? setHeight(blocks, b.id, 1) : remove(blocks, b.id);
  host.innerHTML = renderSite({ ...site, blocks });
  document.body.append(host);
  try {
    // Nothing opens in a PDF, so contact details are written out in full above the footer.
    host.querySelector('.drop')?.remove();
    host.querySelectorAll('details').forEach((d) => { d.open = true; });
    // Nobody can type into the picture either: a form becomes one button that starts the email, questions included.
    host.querySelectorAll('form').forEach((f) => {
      const a = document.createElement('a'), wrap = document.createElement('div');
      const asks = [...f.elements].filter((i) => i.name).map((i) => `${i.name.trim()}: `).join('\r\n\r\n');
      a.className = 'fm-b';
      a.href = `${f.dataset.mail}?subject=${encodeURIComponent(f.dataset.subject)}&body=${encodeURIComponent(asks)}`;
      a.textContent = f.querySelector('.fm-b').textContent;
      wrap.style.cssText = f.style.cssText;
      wrap.append(a);
      f.replaceWith(wrap);
    });
    const list = contactList(site.header.menu);
    if (list) {
      const nav = document.createElement('nav');
      nav.className = 'menu';
      nav.innerHTML = list;
      host.querySelector('.foot').before(nav);
    }
    await Promise.all([...host.querySelectorAll('img')].map((im) => im.decode().catch(() => {})));
    const svgs = await icons(host);
    const root = host.querySelector('.page').getBoundingClientRect(), H = Math.ceil(root.height);
    const at = (r) => ({ x: r.x - root.x, y: r.y - root.y, width: r.width, height: r.height });
    const k = Math.min(3, Math.sqrt(16e6 / (W * H))); // phones cap how big a picture can be
    const c = document.createElement('canvas');
    c.width = Math.floor(W * k); c.height = Math.floor(H * k);
    const ctx = c.getContext('2d'), t = site.theme;
    ctx.scale(k, k);
    ctx.imageSmoothingQuality = 'high';
    const back = ctx.createLinearGradient(0, 0, 0, H);
    back.addColorStop(0, backing(t)); back.addColorStop(1, (!t.photo && t.bg2) || backing(t));
    ctx.fillStyle = back; ctx.fillRect(0, 0, W, H);
    const bg = t.photo && await load(site.assets[t.photo]);
    if (bg) {
      photo(ctx, bg, { x: 0, y: 0, width: W, height: H }, 'cover');
      if (t.tint) { ctx.globalAlpha = t.dim / 100; ctx.fillStyle = t.tint; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    }
    paint(ctx, host.querySelector('.page'), at, svgs);
    const jpeg = Uint8Array.from(atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]), (x) => x.charCodeAt(0));
    const links = [...host.querySelectorAll('a[href]')].map((a) => ({ r: at(a.getBoundingClientRect()), url: a.href })).filter((l) => l.r.width && !l.url.includes('#b-'));
    const fit = Math.min(1, 14000 / H); // tallest page the format allows
    links.forEach(({ r }) => { for (const p of Object.keys(r)) r[p] *= fit; });
    return assemble(jpeg, c.width, c.height, W * fit, H * fit, links);
  } finally { host.remove(); }
}
