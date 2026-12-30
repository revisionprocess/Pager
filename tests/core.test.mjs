import test from 'node:test';
import assert from 'node:assert/strict';
import { addRowBelow, place, insert, remove, setHeight, hit, COLS } from '../js/layout.js';
import { clean, cleanUrl, newCard, finished, pageRows, phoneUrl, emailUrl, placeUrl, socialUrl } from '../js/model.js';
import { videoLink, isVideo, nextName, endAt, eventsInOrder, googleUrl, chartRows } from '../js/model.js';
import { published } from '../js/model.js';
import { contactList, menuItems, renderSite } from '../js/render.js';
import { forget } from '../js/images.js';

const B = (id, x, y, w, h) => ({ id, x, y, w, h });
const at = (bs, id) => { const b = bs.find((k) => k.id === id); return [b.x, b.y, b.w, b.h]; };
const valid = (bs) => {
  for (const a of bs) { assert.ok(a.x >= 0 && a.x + a.w <= COLS && a.y >= 0); for (const b of bs) assert.ok(!hit(a, b), `${a.id} overlaps ${b.id}`); }
};
const stack = [B('a', 0, 0, 4, 2), B('b', 0, 2, 4, 1), B('c', 0, 3, 4, 1)];

test('dragging down swaps with the block below', () => {
  const r = place(stack, 'a', { y: 1 });
  assert.deepEqual([at(r, 'b')[1], at(r, 'a')[1], at(r, 'c')[1]], [0, 1, 3]);
});
test('dragging up pushes the rest down and leaves no gap', () => {
  const r = place(stack, 'c', { y: 0 });
  assert.deepEqual([at(r, 'c')[1], at(r, 'a')[1], at(r, 'b')[1]], [0, 1, 3]);
});
test('a deliberate gap is kept', () => assert.equal(at(place([B('a', 0, 0, 4, 1)], 'a', { y: 3 }), 'a')[1], 3));
test('blocks beside each other are left alone', () => {
  const r = place([B('a', 0, 0, 2, 1), B('b', 2, 0, 2, 1)], 'a', { h: 3 });
  assert.deepEqual(at(r, 'b'), [2, 0, 2, 1]);
});
test('insert narrows to fit, remove closes the row, height shrinks back', () => {
  const r = insert([B('a', 2, 0, 2, 1)], B('n', 0, 0, 4, 1));
  assert.deepEqual(at(r, 'n'), [0, 0, 2, 1]);
  assert.equal(at(remove(stack, 'a'), 'b')[1], 0);
  assert.equal(at(setHeight(stack, 'a', 1), 'b')[1], 1);
});
test('random edits never overlap or leave the grid', () => {
  let s = 7; const rnd = (n) => (s = (s * 48271) % 2147483647) % n;
  let bs = [];
  for (let i = 0; i < 3000; i++) {
    const k = bs.length && bs[rnd(bs.length)].id;
    const op = rnd(5);
    if (op === 0 && bs.length < 25) bs = insert(bs, B('n' + i, rnd(4), rnd(12), 1 + rnd(4), 1 + rnd(3)));
    else if (op === 1 && bs.length > 5) bs = remove(bs, k);
    else if (op === 2 && k) bs = setHeight(bs, k, 1 + rnd(4));
    else if (k) bs = place(bs, k, { x: rnd(5) - 1, y: rnd(14), w: 1 + rnd(4) });
    valid(bs);
  }
});
test('links: friendly input works, scripts do not', () => {
  assert.equal(cleanUrl('jo@x.com'), 'mailto:jo@x.com');
  assert.equal(cleanUrl('(555) 123-4567'), 'tel:5551234567');
  assert.equal(cleanUrl('x.com/a'), 'https://x.com/a');
  assert.equal(cleanUrl('localhost.test:8080/a'), 'https://localhost.test:8080/a');
  for (const u of ['javascript:alert(1)', ' JaVa\nscript:alert(1).x', 'data:text/html,<b>.x', 'vbscript:a.b']) assert.equal(cleanUrl(u), '', u);
});
test('hostile site data comes out harmless', () => {
  const s = clean({ name: '"><script>x', theme: { bg: 'red;}body{' }, assets: { a: 'data:image/svg+xml;base64,AAAA', b: '"onerror=1' },
    header: { mode: 'text', title: '<img onerror=x>', menu: [{ text: '<b>', url: 'javascript:x' }] },
    blocks: [{ type: 'image', src: 'a' }, { type: 'constructor' }, { type: 'text', id: '"><script>', text: '<script>x</script>', bg: 'url(x)' }, { type: 'icon', icon: 'toString' }] });
  const html = renderSite(s);
  assert.ok(!/<script|javascript:|<img|onerror=1|url\(x|red;/.test(html), html);
  valid(s.blocks);
  clean(null); clean({ blocks: 'x', header: 3 });
});
test('the starting card is valid and survives a round trip', () => {
  const s = newCard(); valid(s.blocks); assert.deepEqual(clean(JSON.parse(JSON.stringify(s))), s);
  assert.ok(!/About|Contact/.test(JSON.stringify(s)));
});
test('visitors never see holes from empty photo spots, and chosen page length is kept', () => {
  const s = newCard();
  assert.deepEqual([pageRows(s), pageRows(finished(s))], [6, 2]);
  s.end = 8;
  assert.equal(pageRows(finished(s)), 4);
  assert.ok(!renderSite(s).includes('slot'));
});
test('every site has a text-only footer, starting as The end', () => {
  assert.match(renderSite(clean({ name: 'Maya' })), /<footer class="foot"><div class="ft[^>]*><p>The end<\/p>/);
});
test('sites from earlier releases drop the sample icons and page jumps, and keep real content', () => {
  const ic = (icon, x, url = '') => ({ id: icon, type: 'icon', icon, x, y: 1, w: 1, h: 1, url });
  const old = (url) => ({ v: 1, header: { menu: { icon: 'menu', size: 'small', shape: 'circle', links: [{ text: 'About', to: 'about' }, { text: 'Shop', url: 'a.com' }] } },
    blocks: [{ id: 'a', type: 'text', y: 0, w: 4, h: 1 }, ic('phone', 0, url), ic('mail', 1), ic('instagram', 2), ic('map-pin', 3), { id: 'z', type: 'text', y: 2, w: 4, h: 1 }] });
  const s = clean(old());
  assert.deepEqual(s.blocks.map((b) => [b.id, b.y]), [['a', 0], ['z', 1]]);
  assert.deepEqual(s.header.menu.links.map((l) => l.text), ['Shop', '', '']);
  assert.equal(clean(old('tel:5551234')).blocks.length, 6, 'icons someone linked stay');
});
test('menu fields turn into the right links', () => {
  assert.equal(phoneUrl('(555) 123-4567'), 'tel:5551234567'); assert.equal(phoneUrl('call me'), '');
  assert.equal(emailUrl('a@b.co'), 'mailto:a@b.co'); assert.equal(emailUrl('b.co'), '');
  assert.match(placeUrl('12 Main St, Portland'), /^https:\/\/www\.google\.com\/maps.*12%20Main/);
  assert.equal(socialUrl('instagram', '@maya.l'), 'https://instagram.com/maya.l');
  assert.equal(socialUrl('tiktok', 'https://tiktok.com/@m'), 'https://tiktok.com/@m');
  assert.equal(socialUrl('facebook', 'facebook.com/maya'), 'https://facebook.com/maya');
  assert.equal(socialUrl('x', 'javascript:alert(1)'), '');
});
test('the menu always comes out in the same order, without empty items', () => {
  const html = renderSite(clean({ header: { menu: { links: [{ text: 'LinkA', url: 'a.com' }, {}, { text: 'LinkC', url: 'c.com' }], social: { instagram: 'me' }, place: 'Oslo', email: 'a@b.co', phone: '555 1234' } } }));
  const nav = html.match(/<div class="act"[\s\S]*?<\/nav>/)[0], at = ['aria-label="Call"', 'aria-label="Email"', '>Location', 'aria-label="Instagram"', 'LinkA', 'LinkC'].map((t) => nav.indexOf(t));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? 0)), String(at));
  assert.equal(nav.match(/<a /g).length, 6);
  assert.ok(!renderSite(clean({})).includes('<nav'), 'an empty menu is hidden');
});
test('menus from the first version keep their links and contacts', () => {
  const m = clean({ header: { menu: [{ text: 'Work', to: 'work' }, { text: 'Mail', url: 'a@b.co' }, { text: 'Ring', url: 'tel:5551234' }, { text: '1', url: 'a.com' }, { text: '2', url: 'b.com' }, { text: '3', url: 'c.com' }] } }).header.menu;
  assert.deepEqual([m.phone, m.email, m.links.map((l) => l.text)], ['5551234', 'a@b.co', ['1', '2', '3']]);
});
test('an untouched card from release 2 becomes the new one, and a filled one is left alone', () => {
  const old = (src) => ({ v: 2, assets: { p: 'data:image/png;base64,AAAA' }, footer: { contacts: true, line: true, bg: '' }, header: { menu: { icon: 'plus', bg: '#ffd166', phone: '555 1234' } }, blocks: [
    { id: 'n', type: 'text', y: 0, w: 4, h: 1 }, { id: 'p', type: 'image', y: 1, w: 4, h: 3, src }, { id: 'b', type: 'button', y: 4, w: 4, h: 1, text: 'Visit my website', url: '' }] });
  const s = clean(old(''));
  valid(s.blocks);
  assert.deepEqual(s.blocks.map((b) => [b.type, b.x, b.y, b.w]).slice(1), [0, 1, 2, 3].map((x) => ['slot', x, 1, 1]).concat([['slot', 0, 2, 2], ['slot', 2, 2, 2]]));
  assert.deepEqual([s.header.menu.looks.links.icon, s.header.menu.looks.links.bg, s.header.menu.phone, s.footer.bg], ['link', '#ffd166', '555 1234', 'card']);
  assert.equal(clean(old('p')).blocks.length, 3);
});
test('the call to action is on every site, and shows once it has a safe link', () => {
  const s = newCard();
  assert.equal(s.cta.text, 'Call to Action');
  const old = (url) => clean({ v: 4, cta: { text: 'Leave us a Google review', url } }).cta.text;
  assert.deepEqual([old(''), old('https://g.page/r/x')], ['Call to Action', 'Leave us a Google review'], 'a button already in use keeps its words');
  const star = (c, v = 5) => clean({ v, cta: { text: 'Hi', icon: 'star', ...c } }).cta.icon;
  assert.deepEqual([s.cta.icon, star({}), star({ url: 'a.com' }), star({}, 6)], ['', '', 'star', 'star'], 'no star to begin with; chosen ones stay');
  assert.ok(!renderSite(s).includes('class="cta"'));
  s.cta.url = 'g.page/r/abc/review';
  assert.match(renderSite(s), /<a class="cta"[^>]*href="https:\/\/g\.page\/r\/abc\/review"/);
  s.cta.url = 'javascript:alert(1)';
  assert.ok(!renderSite(s).includes('class="cta"'));
});
test('accordions and menus are escaped, and leave out empty rows', () => {
  const s = clean({ blocks: [{ type: 'accordion', w: 4, items: [{ title: '<b>Q', text: '<i>A' }, {}, null] }, { type: 'prices', y: 2, w: 4, fold: true, items: [{ head: true, name: 'Mains' }, { name: 'Soup', price: '$9', text: 'Hot' }, { name: 'Bread', price: '$3' }, {}] }] });
  const html = renderSite(s);
  assert.equal(html.match(/<details/g).length, 2); assert.ok(!/<b>Q|<i>A/.test(html));
  assert.equal(html.match(/class="pm"/g).length, 1); valid(s.blocks);
});
test('the links button can be switched off, and a wide logo takes the space', () => {
  const off = { on: false }, make = (looks) => clean({ assets: { a: 'data:image/png;base64,AAAA' }, header: { mode: 'image', src: 'a', shape: 'wide', menu: { place: '12 Main St', phone: '5551234', looks } } });
  const one = make({ links: off }), none = make({ links: off, phone: off, email: off });
  assert.ok(!renderSite(one).includes('class="drop"') && renderSite(one).includes('tel:') && renderSite(one).includes('hd-wide'));
  assert.equal(contactList(one.header.menu).includes('Main St'), false);
  assert.ok(renderSite(none).includes('hd-wide') && !renderSite(none).includes('class="act"'));
  assert.equal(clean(none).header.menu.looks.links.on, false, 'stays off after saving');
  assert.equal(clean({}).header.menu.looks.links.on, true);
});
test('accordion text keeps its paragraphs', () => {
  const html = renderSite(clean({ blocks: [{ type: 'accordion', w: 4, items: [{ title: 'Q', text: 'One\nstill one\n\nTwo\n \n\nThree' }] }] }));
  assert.equal(html.match(/<p>/g).length - 1, 3); // the footer has one too
  assert.ok(html.includes('<p>One\nstill one</p><p>Two</p><p>Three</p>'));
});
test('forms from the release that had them are taken out, closing the space', () => {
  const s = clean({ blocks: [{ type: 'text', text: 'A', w: 4, h: 1, y: 0 }, { type: 'form', w: 4, h: 5, y: 1, to: 'https://x.com' }, { type: 'text', text: 'B', w: 4, h: 1, y: 6 }] });
  assert.deepEqual(s.blocks.map((b) => [b.type, b.text, b.y]), [['text', 'A', 0], ['text', 'B', 1]]);
});
test('events run in date and time order, as a list with no month view', () => {
  const s = clean({ blocks: [{ type: 'calendar', w: 4, events: [
    { date: '2027-03-09', title: 'C', text: 'One\n\nTwo <b>' }, { date: '2027-02-30', title: 'No such day' }, { date: '2027-01-15', time: '6:30 PM', title: 'B' }, { date: '2027-01-15', time: '9 AM', title: 'A' }] }] });
  assert.deepEqual(eventsInOrder(s.blocks[0]).map((e) => e.title), ['A', 'B', 'C']);
  const html = renderSite(s);
  assert.match(html, /<details class="ac"><summary><span>C<small>Tuesday, March 9, 2027<\/small>.*<p>One<\/p><p>Two &#60;b&#62;<\/p><\/details>/);
  assert.ok(html.includes('Friday, January 15, 2027 · 9 AM') && !html.includes('cal-') && !html.includes('No such day'));
  assert.equal(html.match(/<details/g).length, 1, 'nothing to open without a description');
  assert.ok(!renderSite(clean({ blocks: [{ type: 'calendar', w: 4 }] })).includes('evs'), 'an empty one is hidden');
});
test('Google Calendar links in every form people copy them, but never the secret one', () => {
  const id = 'abc@group.calendar.google.com', embed = 'https://calendar.google.com/calendar/embed?src=abc%40group.calendar.google.com';
  assert.equal(googleUrl(id), embed);
  assert.equal(googleUrl(`<iframe style="border:0" src="${embed}&amp;ctz=UTC" width="800"></iframe>`), `${embed}&ctz=UTC`);
  for (const ok of ['https://calendar.app.google/AbC123', 'https://calendar.google.com/calendar/u/0?cid=abc']) assert.equal(googleUrl(ok), ok);
  for (const bad of ['', 'https://evil.example/calendar.google.com/', 'javascript:alert(1)', 'https://calendar.google.com/calendar/ical/me/private-123/basic.ics']) assert.equal(googleUrl(bad), '', bad);
});
test('charts read typed numbers, and draw every style', () => {
  const items = ['$1,200', '45%', '-3', '(5)', 'none', '.5'].map((value) => ({ label: '<b>x', value }));
  for (const look of ['bars', 'columns', 'line', 'donut']) {
    const s = clean({ blocks: [{ type: 'chart', w: 4, look, items }] }), html = renderSite(s);
    assert.deepEqual(chartRows(s.blocks[0]).map((r) => r.n), [1200, 45, -3, -5, 0.5]);
    assert.ok(html.includes('$1,200') && !/NaN|Infinity|<b>x/.test(html), look);
  }
  const many = clean({ blocks: [{ type: 'chart', w: 4, look: 'donut', items: Array.from({ length: 12 }, (_, i) => ({ label: `L${i}`, value: '1' })) }] });
  assert.equal(renderSite(many).match(/class="ch-k"/g).length, 8, 'the rest fold into Other');
});
test('phone and email can be switched off', () => {
  const s = clean({ header: { menu: { phone: '5551234', email: 'a@b.co', looks: { phone: { on: false } } } } });
  const html = renderSite(s);
  assert.ok(!html.includes('tel:') && html.includes('mailto:a@b.co'));
});
test('the page can end right under its last content, clearing plus signs below', () => {
  const { blocks } = newCard(), text = blocks.filter((b) => b.type === 'text'), last = Math.max(...text.map((b) => b.y + b.h));
  assert.deepEqual([endAt(blocks, 0).end, endAt(blocks, 0).blocks.length], [last, text.length]);
  assert.equal(endAt(blocks, last + 1).blocks.length, text.length + 4, 'the small plus signs still fit');
  assert.equal(endAt(blocks, 9).blocks.length, blocks.length);
  assert.equal(endAt(blocks.filter((b) => b.type === 'slot'), 0).end, 0);
});
test('files from when the app was called Fourby still open', async () => {
  globalThis.document ??= { querySelector: () => ({ content: 'dev' }) }; // js/version.js looks at the page as it loads
  globalThis.location ??= { origin: '', pathname: '' };
  const { readFile } = await import('../js/share.js'), site = JSON.stringify({ v: 5, name: 'Mine' });
  for (const app of ['page', 'fourby']) {
    assert.equal(readFile(`{"app":"${app}","kind":"project","site":${site}}`).name, 'Mine');
    assert.equal(readFile(`<p></p><script type="application/json" id="${app}-data">${site}</script>`).name, 'Mine');
  }
  assert.equal(readFile('{"app":"other","site":{}}'), null);
});
test('pages are numbered, and space opens under a block', () => {
  assert.deepEqual([nextName([]), nextName(['Page 01', 'Mine', 'Page 9']), nextName(['Page 01 copy']), newCard().name], ['Page 01', 'Page 10', 'Page 01', 'Page 01']);
  assert.deepEqual(addRowBelow([{ id: 'a', y: 0, h: 2 }, { id: 'b', y: 0, h: 1 }, { id: 'c', y: 2, h: 1 }], 'a').map((b) => b.y), [0, 0, 3]);
});
test('a new page ends with a faint title and icon that visitors never see', () => {
  const s = newCard();
  assert.deepEqual(s.blocks.slice(-2).map((b) => [b.type, b.hint, b.x, b.y, b.w, b.h]), [['slot', 'title', 0, 5, 3, 1], ['slot', 'icon', 3, 5, 1, 1]]);
  assert.ok(!/gh-|Title/.test(renderSite(s)));
});
test('video links are recognized, and only real videos are kept', () => {
  const id = 'dQw4w9WgXcQ';
  for (const u of [`https://www.youtube.com/watch?v=${id}`, `youtu.be/${id}?si=x`, `https://m.youtube.com/watch?app=x&v=${id}&t=3`, `https://youtube.com/shorts/${id}`]) assert.ok(videoLink(u).embed.includes(`/embed/${id}?`), u);
  assert.match(videoLink('https://vimeo.com/123456789/abcdef1234').embed, /video\/123456789\?autoplay=1&h=abcdef1234$/);
  assert.equal(videoLink('https://example.com/a.mp4').embed, ''); assert.equal(videoLink('javascript:alert(1)'), null); assert.equal(videoLink('me@x.com'), null);
  const big = `data:video/mp4;base64,${'AAAA'.repeat(3e6)}`;
  assert.deepEqual([isVideo(big), isVideo(`${big}"x`), isVideo('data:video/mp4;base64,A"onerror='), isVideo('data:text/html;base64,AAAA')], [true, false, false, false]);
  const s = clean({ assets: { v: big, bad: 'data:video/mp4;base64,"x' }, blocks: [{ type: 'video', w: 4, h: 2, src: 'v' }, { type: 'video', y: 2, w: 4, src: 'bad' }, { type: 'video', y: 3, w: 4, link: `https://youtu.be/${id}`, title: '"><b>' }] });
  assert.deepEqual(Object.keys(s.assets), ['v']);
  const html = renderSite(s); assert.equal(html.match(/<video/g).length, 1); assert.equal(html.match(/data-embed/g).length, 1); assert.ok(!html.includes('"><b>'));
});

test('damaged saves always open, and never as working markup', () => {
  let seed = 11;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const junk = [null, undefined, 0, -1, 1e9, NaN, '', '"><img src=x onerror=1>', [], {}, [null], true];
  const spoil = (o) => { if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (!rnd(12)) o[k] = junk[rnd(junk.length)]; else spoil(o[k]); } return o; };
  const base = newCard();
  base.blocks = ['text', 'image', 'video', 'button', 'gallery', 'slides', 'list', 'accordion', 'prices', 'calendar', 'chart', 'icon', 'divider'].map((type, y) => ({ id: `b${y}`, type, x: 0, y, w: 4, h: 1 }));
  for (let i = 0; i < 1500; i++) assert.doesNotMatch(renderSite(clean({ ...spoil(structuredClone(base)), v: rnd(8) })), /<img src=x/);
  for (const bad of [null, 5, 'x', [], { blocks: 5 }, { theme: null }, { header: 'x' }]) assert.ok(clean(bad).id);
});
test('saved pages leave out what is switched off or unfinished', () => {
  const s = newCard();
  Object.assign(s.header.menu, { phone: '555 867 5309', email: 'me@example.com', place: '12 Hidden St' });
  s.header.menu.looks.phone.on = false; s.header.menu.looks.links.on = false;
  s.footer = { ...s.footer, on: false, text: 'Secret footer' };
  s.cta = { ...s.cta, text: 'Draft words', url: '' };
  const out = JSON.stringify(published(s));
  for (const gone of ['867', 'Hidden', 'Secret', 'Draft']) assert.ok(!out.includes(gone), gone);
  assert.ok(out.includes('me@example.com'));
  assert.equal(s.header.menu.phone, '555 867 5309', 'the original is untouched');
});
test('a link without a name shows its address', () => {
  const m = newCard().header.menu;
  m.links[0] = { text: '', url: 'https://www.myshop.com/' };
  assert.match(menuItems(m), /<span>myshop\.com<\/span>/);
});
test('videos lose the place they were filmed, and nothing moves', () => {
  const box = (kind, ...inside) => { const b = Buffer.concat(inside), h = Buffer.alloc(8); h.writeUInt32BE(b.length + 8); h.write(kind, 4); return Buffer.concat([h, b]); };
  const film = box('moov', box('mvhd', Buffer.from('keep')), box('udta', Buffer.from('+45.5-122.6')), box('trak', box('meta', Buffer.from('+45.5')), box('mdia', Buffer.from('meta'))));
  const out = Buffer.from(forget(new Uint8Array(film)));
  assert.equal(out.length, film.length);
  assert.ok(!out.includes('+45.5') && out.includes('keep') && out.includes('mdiameta'));
  assert.equal(forget(new Uint8Array([0, 0, 0, 0, 1, 2, 3, 4, 5])).length, 9, 'odd files are left alone');
});
