// Drives the real editor on an emulated phone with real touch events.
// Run: python3 -m http.server 8123 &  then  node tests/phone.e2e.cjs [screenshot-folder]
// The parts are independent: set PART to journey, page or features to run them side by side.
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const URL0 = process.env.URL || 'http://localhost:8123/';
const out = process.argv[2];
const part = process.env.PART; // 'journey', 'page' or 'features'; all when unset
let page0, errs;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], permissions: ['clipboard-read', 'clipboard-write'] });
  ctx.setDefaultTimeout(5000);
  const p = await ctx.newPage();
  page0 = p;
  const errors = errs = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = (n, pg = p) => out && pg.waitForTimeout(350).then(() => pg.screenshot({ path: `${out}/${n}.png` }));
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const drag = async (from, to, hold = 0) => {
    await touch('touchStart', ...from);
    await p.waitForTimeout(hold);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8); await p.waitForTimeout(16); }
    await touch('touchEnd');
    await p.waitForTimeout(300);
  };
  const mid = async (loc) => { const r = await loc.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const pos = (sel) => p.locator(sel).first().evaluate((e) => ['--x', '--y', '--w', '--h'].map((k) => +e.style.getPropertyValue(k)));
  // Photos drawn in the page, so the test needs no binary files.
  const photo = async (hue, w = 1200, h = 900) => Buffer.from((await p.evaluate(([hue, w, h]) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, `hsl(${hue} 70% 72%)`); g.addColorStop(1, `hsl(${hue + 50} 60% 38%)`);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { x.fillStyle = `hsl(${hue + i * 3} 70% ${30 + i % 50}% / .35)`; x.beginPath(); x.arc((i * 211) % w, (i * 137) % h, 40 + i * 2, 0, 7); x.fill(); }
    return c.toDataURL('image/jpeg', 0.9);
  }, [hue, w, h])).split(',')[1], 'base64');
  const choose = async (click, files) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), click()]); await fc.setFiles(files); await p.waitForTimeout(500); };
  const file = async (hue, w, h) => ({ name: `${hue}.jpg`, mimeType: 'image/jpeg', buffer: await photo(hue, w, h) });

  await p.goto(URL0);
  assert.equal(await p.locator('.sheet').count(), 0, 'opens straight on the card');
  await p.waitForTimeout(400);
  await shot('02-card');

  if (!part || part === 'journey') {
  // Text: select, edit, grow with its words.
  const title = '.b:has(h1)';
  await p.locator(title).tap();
  await shot('03-selected');
  await p.locator(title).tap();
  await p.locator('.sheet.on textarea').fill('Maya Lindqvist, ceramics & workshops in Portland');
  await p.waitForTimeout(300);
  assert.ok((await pos(title))[3] >= 2, 'title grew to fit');
  await shot('04-edit-text');
  await p.locator('.sheet.on textarea').fill('Maya Lindqvist');
  await p.waitForTimeout(300);
  assert.equal((await pos(title))[3], 1, 'title shrank back');
  await p.locator('.sheet.on .txt').tap();

  // Logo + photo
  await p.locator('#canvas .logo').tap();
  await choose(() => p.getByRole('button', { name: 'Choose photo' }).tap(), await file(20, 900, 900));
  await p.locator('.sheet.on .txt').tap();
  await p.waitForTimeout(300);
  assert.ok(await p.locator('#canvas .logo img').count());
  assert.equal(await p.locator('.b:has(.slot)').count(), 6, 'four small and two big plus squares');
  await p.locator('.b:has(.slot)').nth(4).scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await choose(async () => { await p.locator('.b:has(.slot)').nth(4).tap(); await p.locator('.tiles').getByText('Photo').tap(); }, await file(190));
  assert.deepEqual(await pos('.b:has(.in-image)'), [0, 3, 2, 2], 'photo took the place of the plus square');
  await p.locator('.sheet.on .txt').tap();
  await p.locator('#dock').getByText('Done').tap();

  // Plain swipe scrolls; long press lifts and moves.
  await p.evaluate(() => scrollTo(0, 0));
  await p.waitForTimeout(300);
  const before = await pos('.b:has(.in-image)');
  await drag([200, 560], [200, 300]);
  assert.ok(await p.evaluate(() => scrollY) > 50, 'swipe scrolls');
  assert.deepEqual(await pos('.b:has(.in-image)'), before, 'swipe moves nothing');
  await p.waitForTimeout(500);
  await p.locator('#dock').getByText('Add').tap();
  await p.locator('.tiles').getByText('Icon').tap();
  await p.locator('.sheet.on .txt').tap(); await p.locator('#dock').getByText('Done').tap(); await p.waitForTimeout(300);
  const ico = p.locator('.b:has(.ico)').first(), idSel = `.b[data-id="${await ico.getAttribute('data-id')}"]`;
  const c = await p.evaluate(() => document.querySelector('.grid').clientWidth / 4);
  await ico.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); // clear of the top bar
  await p.waitForTimeout(200);
  const from = await mid(ico), was = await pos(idSel);
  await touch('touchStart', ...from); await p.waitForTimeout(450);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', from[0] + (c * i) / 6, from[1] + (c * i) / 6); await p.waitForTimeout(20); }
  await shot('05-dragging');
  await touch('touchEnd'); await p.waitForTimeout(300);
  const now = await pos(idSel);
  assert.equal(now[0], was[0] + 1, 'moved one square right');
  assert.equal(now[1], was[1] + 1, 'moved one square down');
  await p.getByRole('button', { name: 'Undo' }).tap();
  await p.waitForTimeout(300);
  assert.deepEqual(await pos(idSel), was, 'undo restores');

  // Resize by the corner
  if (!(await p.locator(`${idSel}.sel`).count())) await p.locator(idSel).tap();
  const rz = await mid(p.locator('.rz'));
  await drag(rz, [rz[0] + c, rz[1] + c]);
  assert.deepEqual((await pos(idSel)).slice(2), [2, 2], 'resized to 2x2');
  await p.getByRole('button', { name: 'Undo' }).tap();
  await p.locator('#dock').getByText('Done').tap().catch(() => {});

  // Link, gallery, slideshow
  await p.locator('#dock').getByText('Add').tap(); await p.locator('.tiles').getByText('Button').tap(); await p.waitForTimeout(300);
  await p.getByLabel('Link', { exact: true }).fill('javascript:alert(1)');
  await p.getByLabel('Label', { exact: true }).tap();
  assert.ok(await p.locator('.note.bad').isVisible(), 'bad link explained');
  await p.getByLabel('Link', { exact: true }).fill('maya@example.com');
  await p.locator('.sheet.on .txt').tap();
  await p.locator('#dock').getByText('Done').tap();
  for (const [name, hues] of [['Gallery', [0, 60, 120, 260]], ['Slideshow', [300, 200]]]) {
    await p.locator('#dock').getByText('Add').tap();
    if (name === 'Gallery') await shot('06-add');
    await choose(() => p.locator('.tiles').getByText(name).tap(), await Promise.all(hues.map((x) => file(x))));
    await p.waitForTimeout(500);
    if (name === 'Gallery') await shot('07-gallery');
    await p.locator('.sheet.on .txt').tap();
    await p.locator('#dock').getByText('Done').tap();
  }
  await p.locator('#dock').getByText('Contact').tap(); await shot('08-menu');
  await p.waitForTimeout(400); // let it finish sliding in
  assert.ok(await p.locator('.sheet.on').evaluate((e) => Math.abs(e.getBoundingClientRect().bottom - innerHeight) < 2), 'sheet sits at the bottom');
  await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);
  await p.locator('#dock').getByText('Style').tap(); await shot('09-style');
  await p.locator('.themes').getByText('Cream').tap(); await shot('10-cream');
  await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);

  await p.locator('#dock').getByText('Preview').tap(); await shot('11-preview');
  await p.getByRole('button', { name: 'Back to editing' }).tap();

  // Publish: the link opens for someone with an empty browser.
  await p.evaluate(() => { window.sent = []; navigator.share = async (d) => { window.sent.push(d.files ? d.files.map((f) => `${f.name} ${f.type} ${f.size > 2000}`) : d.url); }; navigator.canShare = () => true; });
  await p.locator('.share').tap();
  await p.locator('.sheet.on').getByRole('button', { name: 'Publish', exact: true }).tap();
  await p.getByRole('button', { name: 'Copy link' }).waitFor();
  await shot('12-published');
  const link = await p.locator('.linkbox').textContent();
  console.log('link length with 8 photos:', link.length);
  await p.getByRole('button', { name: 'Copy link' }).tap();
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), link);
  await p.getByRole('button', { name: 'Send link' }).tap();
  await p.getByRole('button', { name: 'PDF' }).tap(); await p.getByRole('button', { name: 'Web page' }).tap(); await p.waitForTimeout(300);
  assert.deepEqual(await p.evaluate(() => window.sent), [link, ['my-card.pdf application/pdf true'], ['my-card.html text/html true']]);
  await p.evaluate(() => { navigator.canShare = undefined; });
  const save = async (name) => { const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name }).tap()]); return d.path(); };
  const saved = await save('Web page'), pdf = await save('PDF');
  if (out) fs.copyFileSync(pdf, `${out}/site.pdf`);
  assert.ok(fs.readFileSync(pdf, 'latin1').includes('/URI(mailto:maya@example.com)'), 'PDF links work');
  await p.locator('.sheet.on .txt').tap();

  const other = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  other.setDefaultTimeout(5000);
  other.on('pageerror', (e) => errors.push('visitor: ' + e.message));
  await other.goto(link);
  assert.equal(await other.locator('h1').textContent(), 'Maya Lindqvist');
  assert.equal(await other.locator('.btn').getAttribute('href'), 'mailto:maya@example.com');
  assert.equal(await other.locator('.btn').evaluate((e) => getComputedStyle(e).color), 'rgb(255, 255, 255)', 'button text stands out');
  assert.equal(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
  await shot('13-visitor', other);
  await other.locator('[data-zoom]').first().tap(); await shot('15-zoom', other);
  await other.getByRole('button', { name: 'Close photo' }).tap();
  if (out) await other.screenshot({ path: `${out}/16-visitor-full.png`, fullPage: true });
  await other.goto(link.slice(0, -900)); // the page reloads itself when the link changes
  await other.getByText("This link didn't open").waitFor();

  // The saved file works by itself and can be opened again.
  const html = fs.readFileSync(saved, 'utf8');
  const lone = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  lone.on('pageerror', (e) => errors.push('file: ' + e.message));
  await lone.setContent(html);
  await lone.locator('[data-zoom]').first().tap();
  assert.ok(await lone.locator('.zoom').isVisible(), 'file works on its own');
  await p.reload(); await p.waitForTimeout(500);
  assert.equal(await p.locator('#canvas h1').textContent(), 'Maya Lindqvist', 'work is saved');
  await p.locator('.name').tap(); await shot('17-sites');
  await choose(() => p.getByRole('button', { name: /saved site file/ }).tap(), { name: 'a.html', mimeType: 'text/html', buffer: Buffer.from(html) });
  assert.equal(await p.locator('#canvas h1').textContent(), 'Maya Lindqvist', 'file reopens');
  }
  if (!part || part === 'page') {
    // The page ends at the footer, where you drag it to.
    const n = () => p.locator('.grid').evaluate((e) => +e.style.getPropertyValue('--rows'));
    const c = await p.evaluate(() => document.querySelector('.grid').clientWidth / 4);
    assert.equal(await n(), 5, 'no spare rows at the bottom');
    assert.match(await p.locator('#canvas .foot').textContent(), /Footer/, 'every site has a footer');
    assert.deepEqual(await p.locator('.act button').evaluateAll((l) => l.map((e) => e.dataset.cell)), ['phone', 'email', 'links']);
    const pull = async (by) => { await p.locator('.endbar').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await p.waitForTimeout(150); const [x, y] = await mid(p.locator('.endbar')); await drag([x, y], [x, y + by * c]); };
    await pull(2); assert.equal(await n(), 7, 'dragged longer'); await shot('20-longer');
    await pull(-1); assert.equal(await n(), 6);
    await pull(-3); assert.equal(await n(), 5, 'stops at the last block'); await shot('21-end');
    await p.getByRole('button', { name: 'Undo' }).tap(); assert.equal(await n(), 6, 'one drag is one undo');
    // Tapping an empty square adds there.
    const gr = await p.locator('.grid').boundingBox();
    await p.touchscreen.tap(gr.x + c * 2.4, gr.y + c * 5.5);
    await p.locator('.tiles').getByText('Icon').tap();
    assert.deepEqual(await pos('.b:has(.ico)'), [2, 5, 1, 1], 'added where tapped');
    await p.locator('.sheet.on .txt').tap(); await p.locator('#dock').getByText('Done').tap(); await p.waitForTimeout(300);
    // Unfinished bits are pointed out, and visitors get no holes.
    await p.locator('.share').tap(); await p.waitForTimeout(400); await shot('22-publish');
    const warn = await p.locator('.warn').textContent();
    for (const t of ['sample text', '6 plus squares', 'No phone']) assert.ok(warn.includes(t), t);
    await p.locator('.sheet.on').getByRole('button', { name: 'Publish', exact: true }).tap();
    const [v] = await Promise.all([ctx.waitForEvent('page'), p.getByRole('link', { name: 'Open' }).tap()]);
    v.on('pageerror', (e) => errors.push('visitor: ' + e.message));
    await v.locator('.ft').waitFor();
    assert.ok((await v.locator('.grid').boundingBox()).height < c * 3.1, 'empty squares leave no gap'); assert.equal(await v.locator('.ft').textContent(), 'Your name'); await shot('23-visitor', v); await v.close();
    // Editing after publishing says so.
    await p.locator('.sheet.on .txt').tap(); await p.locator('#dock').getByText('Footer').tap(); await p.waitForTimeout(400);
    await p.locator('.sheet.on textarea').fill('Hello'); await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);
    await p.locator('.share').tap(); assert.ok(await p.getByText('not published').isVisible()); await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);
    // New sites are the same card, with no template picker.
    await p.locator('.name').tap(); await p.waitForTimeout(400); await p.getByRole('button', { name: 'New site' }).tap(); await p.waitForTimeout(400);
    assert.equal(await p.locator('#canvas h1').textContent(), 'Your name'); assert.equal(await p.locator('.sheet.on').count(), 0);
    if (out) {
      const wide = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })).newPage();
      await wide.goto(URL0); await wide.locator('#dock').getByText('Contact').click(); await shot('24-desktop', wide);
    }
  }
  if (!part || part === 'features') {
    await p.goto(URL0);
    await p.evaluate(() => new Promise((ok) => { indexedDB.deleteDatabase('fourby').onsuccess = ok; setTimeout(ok, 500); }));
    await p.reload();
    await p.waitForTimeout(400);
    assert.equal(await p.locator('.b .ico').count(), 0, 'no default icon buttons');
    const slide = (name, v) => p.getByRole('slider', { name }).fill(String(v));
    const done = async () => { await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300); };
    const css = (sel, prop, pseudo, pg = p) => pg.locator(sel).first().evaluate((e, [q, z]) => getComputedStyle(e, z)[q], [prop, pseudo]);

    // Divider: visible from the start, then color and thickness.
    await p.locator('#dock').getByText('Add').tap();
    await p.locator('.tiles').getByText('Divider').tap(); await p.waitForTimeout(300);
    assert.equal(await css('.hr', 'borderTopWidth', '::after'), '3px');
    assert.equal(await css('.hr', 'borderTopColor', '::after'), 'rgb(31, 31, 30)');
    await slide('Thickness', 8);
    await p.getByLabel('Line color: custom color').fill('#d6336c');
    assert.equal(await css('.hr', 'borderTopWidth', '::after'), '8px');
    assert.equal(await css('.hr', 'borderTopColor', '::after'), 'rgb(214, 51, 108)');
    await shot('30-divider'); await done(); await p.locator('#dock').getByText('Done').tap();

    // Background photo with an adjustable overlay.
    await p.locator('#dock').getByText('Style').tap();
    await p.locator('.sheet.on').getByRole('button', { name: 'Background' }).tap(); await shot('29-background');
    await choose(() => p.getByRole('button', { name: 'Choose background photo' }).tap(), await file(30, 900, 1600));
    assert.equal(await css('#canvas .bgp i', 'opacity'), '0.5');
    assert.equal(await css('#canvas .bgp i', 'backgroundColor'), 'rgb(0, 0, 0)');
    assert.equal(await css('#canvas h1', 'color'), 'rgb(255, 255, 255)', 'text turned light on a dark overlay');
    await p.getByRole('slider', { name: 'Overlay' }).scrollIntoViewIfNeeded(); await shot('31-overlay-50');
    await slide('Overlay transparency', 85); assert.equal(await css('#canvas .bgp i', 'opacity'), '0.15'); await shot('32-overlay-15');
    await slide('Overlay transparency', 35); await done();

    // Top right: phone, email, and a links drop-down in a fixed order. Each square can be restyled.
    const on = p.locator('.sheet.on'), tab = (t) => on.getByRole('button', { name: t, exact: true }).tap();
    await p.locator('#canvas [data-cell=phone]').tap(); await p.waitForTimeout(500);
    await on.getByLabel('Phone number').fill('555 123 4567');
    await on.getByLabel('Square color: custom color').fill('#ffd166');
    assert.equal(await css('#canvas [data-cell=phone]', 'backgroundColor'), 'rgb(255, 209, 102)');
    await shot('33-phone');
    await tab('Email'); await on.getByLabel('Email address').fill('maya@example.com');
    await on.getByRole('button', { name: 'heart', exact: true }).tap();
    await tab('Links');
    assert.deepEqual(await on.locator('.lab').allTextContents(), ['Location', 'Instagram', 'Facebook', 'TikTok', 'YouTube', 'X (Twitter)', 'LinkedIn', 'Link A', 'Link B', 'Link C']);
    for (const [k, v] of [['Location', '12 Main St, Portland'], ['Instagram', '@maya'], ['YouTube', 'maya'], ['Link B name', 'My shop'], ['Link B address', 'shop.example.com']]) await p.getByLabel(k, { exact: true }).fill(v);
    await on.locator('.sh-body').evaluate((e) => e.scrollTo(0, 0)); await shot('34-links');
    await tab('Button'); await on.getByRole('button', { name: 'plus', exact: true }).tap(); await done();
    assert.ok(await p.locator('#canvas .menu').isHidden(), 'drop-down closes with the sheet'); await shot('34b-top');

    // Footer
    await p.locator('#canvas .foot').scrollIntoViewIfNeeded(); await p.locator('#canvas .foot').tap(); await p.waitForTimeout(600);
    await p.locator('.sheet.on textarea').fill('© 2026 Maya Lindqvist\nOpen Tue to Sat');
    await shot('35-footer'); await done();
    await p.getByRole('button', { name: 'Undo' }).tap(); await p.getByRole('button', { name: 'Redo' }).tap();
    await p.locator('.share').tap(); await p.locator('.sheet.on').getByRole('button', { name: 'Publish', exact: true }).tap(); await p.getByRole('button', { name: 'Copy link' }).waitFor();
    if (out) { const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'PDF' }).tap()]); fs.copyFileSync(await d.path(), `${out}/card.pdf`); }
    const v = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
    v.setDefaultTimeout(5000);
    v.on('pageerror', (e) => errors.push('visitor: ' + e.message));
    await v.goto(await p.locator('.linkbox').textContent());
    assert.ok((await v.locator('.head').boundingBox()).y < 2, 'page starts at the top, over the photo');
    assert.deepEqual(await v.locator('.pair a').evaluateAll((l) => l.map((a) => a.getAttribute('href'))), ['tel:5551234567', 'mailto:maya@example.com']);
    await v.locator('[data-menu]').tap(); await shot('36-visitor-menu', v);
    assert.equal(await v.locator('.ft a, .ft svg').count(), 0, 'footer is words only');
    assert.deepEqual(await v.locator('.menu a').evaluateAll((l) => l.map((a) => a.getAttribute('href'))), ['https://www.google.com/maps/search/?api=1&query=12%20Main%20St%2C%20Portland', 'https://instagram.com/maya', 'https://youtube.com/@maya', 'https://shop.example.com']);
    await v.locator('[data-menu]').tap(); await v.evaluate(() => scrollTo(0, 9999)); await shot('37-visitor-footer', v);
    assert.ok((await v.locator('.ft').textContent()).includes('Open Tue to Sat'));
    const bg = await v.locator('.bgp').boundingBox();
    assert.ok(bg.y <= 1 && bg.y + bg.height >= (await v.evaluate(() => innerHeight)) - 1, 'photo still fills the screen after scrolling');
    await v.setViewportSize({ width: 1200, height: 800 });
    const col = await v.locator('.phone').boundingBox();
    assert.ok(Math.abs(col.x + col.width / 2 - 600) < 10, 'centred on a computer'); await shot('38-visitor-desktop', v);
  }
  assert.deepEqual(errors, []);
  console.log(`phone run passed (${part || 'all'})`);
  await browser.close();
})().catch(async (e) => { console.error(e, errs); if (out && page0) await page0.screenshot({ path: `${out}/fail.png` }); process.exit(1); });
