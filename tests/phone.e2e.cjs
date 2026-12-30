// Drives the real editor on an emulated phone with real touch events.
// Run: python3 -m http.server 8123 &  then  node tests/phone.e2e.cjs [screenshot-folder]
// The parts are independent: set PART to journey, page, features, blocks or safety to run them side by side.
const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const URL0 = process.env.URL || 'http://localhost:8123/';
const out = process.argv[2];
const part = process.env.PART; // 'journey', 'page', 'features', 'blocks' or 'safety'; all when unset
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
  const publish = async () => { await p.locator('.share').tap(); await p.locator('.sheet.on').getByRole('button', { name: 'HTML' }).waitFor(); await p.waitForTimeout(350); };
  // Save as a file and return where it landed, named like the real thing.
  const save = async (name) => {
    const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.sheet.on').getByRole('button', { name }).tap()]);
    const to = `${await d.path()}-${d.suggestedFilename()}`;
    await d.saveAs(to);
    return to;
  };
  const visitor = async (path, opts) => {
    const v = await (await browser.newContext({ ...devices['Pixel 7'], ...opts })).newPage();
    v.setDefaultTimeout(5000);
    v.on('pageerror', (e) => errors.push('visitor: ' + e.message));
    await v.goto(`file://${path}`);
    return v;
  };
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
  assert.equal(await p.locator('.b:has(.slot)').count(), 8, 'four small and two big plus squares, a title and an icon');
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
  // A block only lifts after three quarters of a second, whether or not it was already selected.
  for (const picked of [false, true]) {
    if (picked) await p.locator(idSel).tap();
    await drag(from, [from[0] + c, from[1]], 450); await p.waitForTimeout(300);
    assert.deepEqual(await pos(idSel), was, 'a shorter hold moves nothing');
  }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200);
  { const at = await mid(p.locator(idSel)); if (at[1] < 560) { await drag(at, [at[0], at[1] - 200]); await p.waitForTimeout(300); assert.ok(await p.evaluate(() => scrollY) > 50, 'swiping a selected block scrolls'); } }
  await p.locator('#dock').getByText('Done').tap(); await ico.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await p.waitForTimeout(600);
  from.splice(0, 2, ...await mid(p.locator(idSel)));
  await touch('touchStart', ...from); await p.waitForTimeout(850);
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
  await p.locator('#dock').getByText('Links').tap(); await shot('08-menu');
  await p.waitForTimeout(400); // let it finish sliding in
  assert.ok(await p.locator('.sheet.on').evaluate((e) => Math.abs(e.getBoundingClientRect().bottom - innerHeight) < 2), 'sheet sits at the bottom');
  await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);
  await p.locator('#dock').getByText('Style').tap(); await shot('09-style');
  await p.locator('.themes').getByText('Clay').tap(); await shot('10-clay');
  await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);

  await p.locator('#dock').getByText('Preview').tap(); await shot('11-preview');
  await p.locator('.pbar').getByRole('button', { name: 'Publish' }).tap(); await p.locator('.sheet.on').getByRole('button', { name: 'HTML' }).waitFor(); await p.waitForTimeout(350); await shot('11b-preview-publish');
  await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);
  assert.ok(await p.locator('#view h1').isVisible(), 'still in Preview');
  await p.getByRole('button', { name: 'Back to editing' }).tap();

  // Save as PDF, HTML and an editable project, through the phone's share sheet and as downloads.
  await p.evaluate(() => { window.sent = []; navigator.share = async (d) => { window.sent.push(d.files.map((f) => `${f.name} ${f.type} ${f.size > 2000}`)[0]); }; navigator.canShare = () => true; });
  await publish(); await shot('12-publish');
  const on = p.locator('.sheet.on');
  assert.equal(await on.getByText(/link/i).filter({ hasText: 'Copy' }).count(), 0, 'no link export');
  for (const n of ['PDF', 'HTML', 'Save project file']) await on.getByRole('button', { name: n }).tap();
  await p.waitForTimeout(500);
  assert.deepEqual((await p.evaluate(() => window.sent)).sort(), ['page-01.html text/html true', 'page-01.page application/octet-stream true', 'page-01.pdf application/pdf true']);
  await p.evaluate(() => { navigator.canShare = undefined; });
  const saved = await save('HTML'), pdf = await save('PDF'), project = await save('Save project file');
  if (out) fs.copyFileSync(pdf, `${out}/site.pdf`);
  assert.ok(fs.readFileSync(pdf, 'latin1').includes('/URI(mailto:maya@example.com)'), 'PDF links work');
  await p.locator('.sheet.on .txt').tap();

  const other = await visitor(saved);
  assert.equal(await other.locator('h1').textContent(), 'Maya Lindqvist');
  assert.equal(await other.locator('.btn').getAttribute('href'), 'mailto:maya@example.com');
  assert.equal(await other.locator('.btn').evaluate((e) => getComputedStyle(e).color), 'rgb(255, 255, 255)', 'button text stands out');
  assert.equal(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
  await shot('13-visitor', other);
  await other.locator('[data-zoom]').first().tap(); await shot('15-zoom', other);
  await other.getByRole('button', { name: 'Close photo' }).tap();
  if (out) await other.screenshot({ path: `${out}/16-visitor-full.png`, fullPage: true });

  // Links sent from earlier releases still open; cut-off ones say so.
  const link = await p.evaluate(async () => {
    const s = JSON.stringify({ v: 2, name: 'Old', blocks: [{ type: 'text', style: 'h1', text: 'Old link', w: 4, h: 1 }] });
    const z = new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    return `${location.origin}${location.pathname}#s=${btoa(String.fromCharCode(...z)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  });
  await other.goto(link); await other.getByText('Old link').waitFor();
  await other.goto(link.slice(0, -40)); await other.getByText("This link didn't open").waitFor();

  await p.reload(); await p.waitForTimeout(500);
  assert.equal(await p.locator('#canvas h1').textContent(), 'Maya Lindqvist', 'work is saved');
  await p.locator('.name').tap(); await shot('17-sites');
  await choose(() => p.getByRole('button', { name: 'Open a project' }).tap(), project);
  assert.equal(await p.locator('#canvas h1').textContent(), 'Maya Lindqvist', 'project reopens');
  assert.equal(await p.locator('#canvas img').count(), 8, 'with its photos'); await p.waitForTimeout(300);
  await p.locator('.name').tap(); await p.waitForTimeout(400);
  await choose(() => p.getByRole('button', { name: 'Open a project' }).tap(), saved);
  assert.equal(await p.locator('#canvas .btn').count(), 1, 'a saved web page reopens too');
  }
  if (!part || part === 'page') {
    // The page ends at the footer, where you drag it to.
    const n = () => p.locator('.grid').evaluate((e) => +e.style.getPropertyValue('--rows'));
    const c = await p.evaluate(() => document.querySelector('.grid').clientWidth / 4);
    assert.equal(await n(), 6, 'no spare rows at the bottom'); assert.equal(await p.locator('.more').count(), 0);
    await p.locator('.gh-title').scrollIntoViewIfNeeded(); await shot('19-ghosts');
    assert.match(await p.locator('#canvas .foot').textContent(), /The end/, 'every site has a footer');
    assert.match(await p.locator('#canvas .ctaw').textContent(), /Call to Action/, 'and a call to action');
    assert.deepEqual(await p.locator('.act button').evaluateAll((l) => l.map((e) => e.dataset.cell)), ['phone', 'email', 'links']);
    const pull = async (by) => { await p.locator('.endbar').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await p.waitForTimeout(150); const [x, y] = await mid(p.locator('.endbar')); await drag([x, y], [x, y + by * c]); };
    await pull(2); assert.equal(await n(), 8, 'dragged longer'); assert.equal(await p.locator('.more').textContent(), 'Tap here to add content'); await shot('20-longer');
    await pull(-1); assert.equal(await n(), 7);
    await pull(-6); assert.equal(await n(), 2, 'goes up to the last thing on the page'); await shot('21-end'); assert.equal(await p.locator('.b:has(.slot)').count(), 0);
    await p.waitForTimeout(1000); // after a flick this fast, the browser ignores the next tap for a moment
    await publish(); { const v = await visitor(await save('HTML')); const [g, f] = [await v.locator('.grid').boundingBox(), await v.locator('.ft').boundingBox()]; assert.ok(f.y - g.y - g.height < 12, 'footer follows the content'); await shot('21b-short', v); }
    await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'Undo' }).tap(); await p.waitForTimeout(300); assert.equal(await n(), 7); assert.equal(await p.locator('.b:has(.slot)').count(), 8, 'undo brings the plus signs back');
    await pull(-1); assert.equal(await n(), 6);
    await p.getByRole('button', { name: 'Undo' }).tap(); assert.equal(await n(), 7, 'one drag is one undo');
    // The open space offers to be filled, full width, and the faint title and icon can be filled or deleted.
    await p.waitForTimeout(1000); await p.locator('.more').tap(); await p.waitForTimeout(400); await p.locator('.tiles').getByText('Button').tap(); await p.waitForTimeout(400);
    assert.deepEqual(await pos('.b:has(.btnw)'), [0, 6, 4, 1]); assert.equal(await p.locator('.more').count(), 0); await p.locator('.sheet.on .txt').tap();
    await p.getByRole('button', { name: 'Undo' }).tap(); await p.waitForTimeout(300); assert.equal(await p.locator('.more').count(), 1);
    await p.locator('.gh-title').tap(); await p.waitForTimeout(400); await shot('21c-ghost'); await p.getByRole('button', { name: 'Add a title' }).tap(); await p.waitForTimeout(400);
    assert.deepEqual(await pos('.b:has(h2)'), [0, 5, 3, 1]); await p.locator('.sheet.on .txt').tap(); await p.getByRole('button', { name: 'Undo' }).tap(); await p.waitForTimeout(300);
    await p.locator('.gh-icon').tap(); await p.waitForTimeout(400); await p.getByRole('button', { name: 'Delete this square' }).tap(); await p.waitForTimeout(300); assert.equal(await p.locator('.gh').count(), 1);
    await p.getByRole('button', { name: 'Undo' }).tap(); await p.waitForTimeout(300); assert.equal(await p.locator('.gh').count(), 2);
    // Tapping an empty square adds there.
    const gr = await p.locator('.grid').boundingBox();
    await p.touchscreen.tap(gr.x + c * 2.4, gr.y + c * 6.5);
    await p.locator('.tiles').getByText('Icon').tap();
    assert.deepEqual(await pos('.b:has(.ico)'), [2, 6, 1, 1], 'added where tapped');
    await p.locator('.sheet.on .txt').tap(); await p.locator('#dock').getByText('Done').tap(); await p.waitForTimeout(300);
    // Unfinished bits are pointed out, and visitors get no holes.
    await publish(); await shot('22-publish');
    const warn = await p.locator('.warn').textContent();
    for (const t of ['sample text', 'empty squares', 'phone button', 'email button', 'links button', 'Call to Action']) assert.ok(warn.includes(t), t);
    const v = await visitor(await save('HTML'));
    assert.ok((await v.locator('.grid').boundingBox()).height < c * 3.4, 'empty squares leave no gap');
    assert.equal(await v.locator('.ft').textContent(), 'The end'); assert.equal(await v.locator('.act, .cta').count(), 0); await shot('23-visitor', v);
    await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);

    // Accordion and price menu, from the two rows of plus signs.
    await p.locator('.b:has(.slot)').first().tap(); await p.locator('.tiles').getByText('Accordion').tap(); await p.waitForTimeout(400);
    const on = p.locator('.sheet.on');
    assert.deepEqual((await pos('.b:has(.acc)')).filter((_, i) => i !== 3), [0, 2, 4], 'takes the whole row of empty squares');
    assert.equal(await p.locator('.b:has(.slot)').count(), 4);
    await on.getByLabel('Title', { exact: true }).first().fill('Do you deliver?');
    await on.getByLabel('Text shown when opened').first().fill('Yes, anywhere in the city. '.repeat(12));
    await shot('25-accordion'); await on.locator('.txt').tap(); await p.locator('#dock').getByText('Done').tap(); await p.waitForTimeout(300);
    await p.locator('.b:has(.slot)').first().tap(); await p.locator('.tiles').getByText('Menu').tap(); await p.waitForTimeout(400);
    await on.getByLabel(/^Section/).first().fill('Starters');
    await on.getByLabel('Item', { exact: true }).first().fill('Tomato soup'); await on.getByLabel('Price', { exact: true }).first().fill('$9.50');
    await on.getByLabel('Description', { exact: true }).first().fill('Roasted tomatoes, basil and grilled bread.');
    await on.getByRole('button', { name: 'Add item' }).tap(); await on.getByLabel('Item', { exact: true }).last().fill('Garlic bread'); await on.getByLabel('Price', { exact: true }).last().fill('$5');
    await shot('26-prices'); await on.locator('.txt').tap(); await p.locator('#dock').getByText('Done').tap(); await p.waitForTimeout(300);
    // In the editor a tap selects an accordion; in Preview it opens.
    await p.locator('#canvas .b:has(.acc)').scrollIntoViewIfNeeded(); await p.locator('#canvas .b:has(.acc)').tap({ position: { x: 60, y: 28 } }); await p.waitForTimeout(300);
    assert.equal(await p.locator('#canvas details[open]').count(), 0); await p.locator('#dock').getByText('Done').tap(); await p.waitForTimeout(300);
    await p.locator('#dock').getByText('Preview').tap(); await p.waitForTimeout(500);
    await p.locator('details.ac:visible summary').last().tap(); await p.waitForTimeout(300);
    assert.equal(await p.locator('details.ac[open]').count(), 1, 'opens in Preview'); await shot('29b-preview');
    await p.getByText('Back to editing').tap(); await p.waitForTimeout(400);
    // Call to action
    await p.locator('#canvas .ctaw').scrollIntoViewIfNeeded(); await p.locator('#canvas .ctaw').tap(); await p.waitForTimeout(500);
    await on.getByLabel('Link', { exact: true }).fill('https://g.page/r/example/review'); await shot('27-cta');
    await on.locator('.txt').tap(); await p.waitForTimeout(300);
    await publish(); const page2 = await save('HTML'); const pdf = await save('PDF'); if (out) fs.copyFileSync(pdf, `${out}/menu.pdf`);
    for (const javaScriptEnabled of [true, false]) { // some phone previews switch scripts off
      const w = await visitor(page2, { javaScriptEnabled });
      const cta = await w.locator('.cta').boundingBox(), top = async () => (await w.locator('.b:has(.pl)').boundingBox()).y;
      assert.ok(cta.width > c * 3.8, 'spans all four squares');
      assert.equal(await w.locator('.cta').getAttribute('href'), 'https://g.page/r/example/review');
      assert.match(await w.locator('.cta').evaluate((e) => getComputedStyle(e).textDecorationLine + getComputedStyle(e).color), /^nonergb\(255, 255, 255\)$/);
      const before = await top();
      await w.getByText('Do you deliver?').tap(); await w.waitForTimeout(200);
      const acc = await w.locator('.b:has(.acc)').boundingBox();
      assert.ok(await top() > before + 40, 'opening pushes the rest down'); assert.ok(await top() >= acc.y + acc.height - 1, 'nothing overlaps');
      if (out && !javaScriptEnabled) await w.screenshot({ path: `${out}/28-open.png`, fullPage: true });
      await w.getByText('Do you deliver?').tap(); await w.waitForTimeout(200);
      assert.ok(Math.abs(await top() - before) < 1, 'and closes again');
    }
    await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);
    // New sites are the same card, with no template picker.
    await p.locator('.name').tap(); await p.waitForTimeout(400); await p.getByRole('button', { name: 'New page' }).tap(); await p.waitForTimeout(400);
    assert.equal(await p.locator('#canvas h1').textContent(), 'Your name'); assert.equal(await p.locator('.sheet.on').count(), 0); assert.equal(await p.locator('.name').textContent(), 'Page 02');
    if (out) {
      const wide = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })).newPage();
      await wide.goto(URL0); await wide.locator('#dock').getByText('Links').click(); await shot('24-desktop', wide);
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
    const on = p.locator('.sheet.on');
    await p.locator('#dock').getByText('Style').tap();
    await p.locator('.sheet.on').getByRole('button', { name: 'Background' }).tap(); await shot('29-background');
    await choose(() => p.getByRole('button', { name: 'Choose background photo' }).tap(), await file(30, 900, 1600));
    assert.equal(await css('#canvas .bgp i', 'opacity'), '0.5');
    assert.equal(await css('#canvas .bgp i', 'backgroundColor'), 'rgb(0, 0, 0)');
    assert.equal(await css('#canvas h1', 'color'), 'rgb(255, 255, 255)', 'text turned light on a dark overlay');
    await p.getByRole('slider', { name: 'Overlay' }).scrollIntoViewIfNeeded(); await shot('31-overlay-50');
    await slide('Overlay transparency', 85); assert.equal(await css('#canvas .bgp i', 'opacity'), '0.15'); await shot('32-overlay-15');
    // Layers: photo, then overlay, then every element, which the overlay's color and strength leave alone.
    const layers = () => p.evaluate(() => {
      const z = (q) => +getComputedStyle(document.querySelector(q)).zIndex, get = (q, k) => getComputedStyle(document.querySelector(q))[k];
      return { up: z('#canvas .phone') > z('#canvas .bgp'), cell: get('#canvas .cellb', 'backgroundColor'), slot: get('#canvas .slot', 'backgroundColor'), foot: get('#canvas .ft', 'backgroundColor'), ink: get('#canvas .ft', 'color') };
    });
    const first = await layers(); assert.ok(first.up); assert.ok(!/\/|rgba/.test(first.cell + first.slot + first.foot), 'elements are solid');
    await slide('Overlay transparency', 0); await on.getByRole('button', { name: 'Wine', exact: true }).tap(); await p.waitForTimeout(200);
    assert.deepEqual(await layers(), first, 'a full overlay leaves elements as they were');
    await on.getByRole('button', { name: 'Black', exact: true }).tap();
    await slide('Overlay transparency', 35); await done(); await p.evaluate(() => scrollTo(0, 0)); await shot('32b-layers');

    // Top right: phone, email, and a links drop-down in a fixed order. Each square can be restyled.
    const tab = (t) => on.getByRole('button', { name: t, exact: true }).tap();
    await p.locator('#canvas [data-cell=phone]').tap(); await p.waitForTimeout(500);
    await on.getByLabel('Phone number').fill('555 123 4567');
    await tab('Edit'); assert.deepEqual(await on.locator('.sect').allTextContents(), ['Phone', 'Email', 'Links', 'All three']);
    await on.getByLabel('Phone background: custom color').fill('#ffd166');
    assert.equal(await css('#canvas [data-cell=phone]', 'backgroundColor'), 'rgb(255, 209, 102)');
    await shot('33-phone');
    await tab('Email'); await on.getByLabel('Email address').fill('maya@example.com');
    assert.equal(await on.locator('.sw, .icons').count(), 0, 'colors and icons live under Edit');
    await tab('Links');
    assert.deepEqual(await on.locator('.lab').allTextContents(), ['Location', 'Instagram', 'Facebook', 'TikTok', 'YouTube', 'X (Twitter)', 'LinkedIn', 'Link A', 'Link B', 'Link C']);
    for (const [k, v] of [['Location', '12 Main St, Portland'], ['Instagram', '@maya'], ['YouTube', 'maya'], ['Link B name', 'My shop'], ['Link B address', 'shop.example.com']]) await p.getByLabel(k, { exact: true }).fill(v);
    await on.locator('.sh-body').evaluate((e) => e.scrollTo(0, 0)); await shot('34-links');
    await tab('Edit'); await on.getByRole('button', { name: 'globe', exact: true }).tap(); await done();
    assert.ok(await p.locator('#canvas .menu').isHidden(), 'drop-down closes with the sheet'); await shot('34b-top');

    // Footer
    await p.locator('#canvas .foot').scrollIntoViewIfNeeded(); await p.locator('#canvas .foot').tap(); await p.waitForTimeout(600);
    await p.locator('.sheet.on textarea').fill('© 2026 Maya Lindqvist\nOpen Tue to Sat');
    await shot('35-footer'); await done();
    await p.getByRole('button', { name: 'Undo' }).tap(); await p.getByRole('button', { name: 'Redo' }).tap();
    // A wide logo is four squares by two, cropped, with the buttons below it in one row.
    const flip = async (k) => { await p.locator('#dock').getByText('Links').tap(); await p.waitForTimeout(400); await p.locator('.sheet.on .seg').getByText(k, { exact: true }).first().tap(); await p.waitForTimeout(200);
      await p.locator('.sheet.on').getByText(`Show the ${k.toLowerCase()} button`).tap(); await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(400); };
    const c = await p.locator('#canvas .grid').evaluate((e) => e.offsetWidth / 4);
    const wide = async () => (await p.locator('#canvas .logo').boundingBox()).width;
    await p.locator('#canvas .logo').tap(); await choose(() => p.getByRole('button', { name: 'Choose photo' }).tap(), await file(60, 1200, 400)); await p.waitForTimeout(400);
    await p.locator('.sheet.on').getByText('Wide logo', { exact: true }).tap(); await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(400);
    await p.evaluate(() => scrollTo(0, 0)); await shot('38b-widerow');
    { const near = (a, b) => Math.abs(a - b) < c * 0.06, at = (q) => p.locator(q).boundingBox(), l = await at('#canvas .logo');
      assert.ok(near(l.width, c * 4 - 8) && near(l.height, c * 2 - 8), 'four by two'); assert.equal(await css('#canvas .logo img', 'objectFit'), 'cover');
      const row = await Promise.all(['phone', 'email', 'links'].map((k) => at(`#canvas [data-cell=${k}]`)));
      assert.ok(row.every((r, i) => near(r.x, l.x + i * c) && near(r.width, c * (i < 2 ? 1 : 2) - 8) && near(r.height, c - 8) && near(r.y, l.y + l.height + 8)), JSON.stringify([c, l, row])); }
    await flip('Links'); assert.equal(await p.locator('#canvas .drop').count(), 0, 'links button removed'); await shot('39-nolinks');
    await flip('Phone'); await flip('Email'); assert.ok(await wide() > c * 3.8, 'all four squares'); await shot('40-widelogo');
    await publish(); { const w = await visitor(await save('HTML')); assert.ok((await w.locator('.logo').boundingBox()).width > c * 3.8); await shot('41-visitor-wide', w); if (out) fs.copyFileSync(await save('PDF'), `${out}/wide.pdf`); }
    await p.locator('.sheet.on .txt').tap(); await p.waitForTimeout(300);
    await flip('Links'); await flip('Phone'); await flip('Email'); assert.equal(await p.locator('#canvas .cellb').count(), 3, 'and back again');
    await publish();
    if (out) fs.copyFileSync(await save('PDF'), `${out}/card.pdf`);
    const v = await visitor(await save('HTML'));
    assert.ok((await v.locator('.head').boundingBox()).y < 2, 'page starts at the top, over the photo');
    assert.deepEqual(await v.locator('.pair a').evaluateAll((l) => l.map((a) => a.getAttribute('href'))), ['tel:5551234567', 'mailto:maya@example.com']);
    assert.equal(await v.locator('.pair a').last().evaluate((e) => getComputedStyle(e).color), await v.locator('.drop summary').evaluate((e) => getComputedStyle(e).color), 'icons match');
    await v.locator('.drop summary').tap(); await shot('36-visitor-menu', v);
    assert.equal(await v.locator('.ft a, .ft svg').count(), 0, 'footer is words only');
    assert.deepEqual(await v.locator('.menu a').evaluateAll((l) => l.map((a) => a.getAttribute('href'))), ['https://www.google.com/maps/search/?api=1&query=12%20Main%20St%2C%20Portland', 'https://instagram.com/maya', 'https://youtube.com/@maya', 'https://shop.example.com']);
    await v.locator('.ft').tap(); assert.ok(await v.locator('.menu').isHidden(), 'tapping away closes the list'); await v.evaluate(() => scrollTo(0, 9999)); await shot('37-visitor-footer', v);
    assert.ok((await v.locator('.ft').textContent()).includes('Open Tue to Sat'));
    const bg = await v.locator('.bgp').boundingBox();
    assert.ok(bg.y <= 1 && bg.y + bg.height >= (await v.evaluate(() => innerHeight)) - 1, 'photo still fills the screen after scrolling');
    await v.setViewportSize({ width: 1200, height: 800 });
    const col = await v.locator('.phone').boundingBox();
    assert.ok(Math.abs(col.x + col.width / 2 - 600) < 10, 'centred on a computer'); await shot('38-visitor-desktop', v);
  }
  if (!part || part === 'blocks') {
    await p.goto(URL0);
    await p.evaluate(() => new Promise((ok) => { indexedDB.deleteDatabase('fourby').onsuccess = ok; setTimeout(ok, 500); }));
    await p.reload(); await p.waitForTimeout(400);
    const on = p.locator('.sheet.on'), done = async () => { await on.locator('.txt').tap(); await p.waitForTimeout(300); };
    const finish = async () => { await done(); await p.locator('#dock').getByText('Done').tap(); await p.waitForTimeout(250); };
    const add = async (name) => { await p.locator('#dock').getByText('Add').tap(); await on.locator('.tiles').getByText(name, { exact: true }).tap(); await p.waitForTimeout(400); };
    assert.deepEqual(await p.locator('#dock button').allTextContents(), ['Add', 'Style', 'Links', 'Footer', 'Preview']);

    // Footer: one sheet for the button and the words.
    await p.locator('#dock').getByText('Footer').tap(); await p.waitForTimeout(400); await shot('60-footer');
    assert.equal(await p.locator('#canvas .cta svg').count(), 0, 'words only to begin with');
    await on.getByRole('button', { name: 'heart', exact: true }).tap(); assert.equal(await p.locator('#canvas .cta svg').count(), 1);
    await on.getByRole('button', { name: 'No icon', exact: true }).tap(); assert.equal(await p.locator('#canvas .cta svg').count(), 0);
    await on.getByLabel('Link', { exact: true }).fill('https://g.page/r/example/review'); await on.getByLabel('Button text', { exact: true }).fill('Review us');
    await on.getByLabel('Text', { exact: true }).fill('See you soon'); await done();
    assert.equal(await p.locator('#canvas .cta').textContent(), 'Review us'); assert.equal(await p.locator('#canvas .ft').textContent(), 'See you soon');
    await p.locator('#canvas .foot').tap(); await p.waitForTimeout(500); await shot('61-footer-text');
    // Either part can be switched off, and comes back as it was.
    const sw = (n) => on.getByRole('switch', { name: n }).tap();
    await sw('Show the footer text'); await sw('Show the call to action'); await p.waitForTimeout(200); await shot('61b-off');
    assert.equal(await p.locator('#canvas .ft, #canvas .cta').count(), 0); assert.equal(await on.getByLabel('Button text', { exact: true }).isVisible(), false); await done();
    await p.locator('.share').tap(); await p.waitForTimeout(400); { const v = await visitor(await save('HTML')); assert.equal(await v.locator('.ft, .cta').count(), 0); await save('PDF'); } await done();
    await p.locator('#dock').getByText('Footer').tap(); await p.waitForTimeout(400); await sw('Show the footer text'); await sw('Show the call to action'); await done();
    assert.equal(await p.locator('#canvas .cta').textContent(), 'Review us'); assert.equal(await p.locator('#canvas .ft').textContent(), 'See you soon');

    // Video: from the phone, then as a link.
    const clip = Buffer.from(await p.evaluate(async () => {
      const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }), x = c.getContext('2d'), rec = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), got = [];
      rec.ondataavailable = (e) => got.push(e.data); rec.start();
      for (let i = 0; i < 14; i++) { x.fillStyle = `hsl(${i * 20} 70% 50%)`; x.fillRect(0, 0, 320, 180); await new Promise((r) => setTimeout(r, 50)); }
      await new Promise((r) => { rec.onstop = r; rec.stop(); });
      let s = ''; for (const b of new Uint8Array(await new Blob(got).arrayBuffer())) s += String.fromCharCode(b); return btoa(s);
    }), 'base64');
    await add('Video'); await shot('61d-video');
    await choose(() => on.getByRole('button', { name: 'Choose video' }).tap(), { name: 'big.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(26e6) });
    assert.match(await p.locator('#toast').textContent(), /over 25 MB/);
    await choose(() => on.getByRole('button', { name: 'Choose video' }).tap(), { name: 'clip.webm', mimeType: 'video/webm', buffer: clip });
    await on.getByRole('button', { name: 'Remove video' }).waitFor(); assert.equal(await p.locator('#canvas .vid img').count(), 1, 'shows a still'); await finish();
    await p.locator('.share').tap(); await p.waitForTimeout(400);
    { const path = await save('HTML'), v = await visitor(path), film = v.locator('video');
      await film.evaluate((e) => new Promise((ok, no) => { if (e.readyState > 1) ok(); e.oncanplay = ok; e.onerror = () => no(new Error('video')); setTimeout(() => no(new Error('slow video')), 4000); }));
      assert.match(await film.getAttribute('src'), /^blob:/); await film.scrollIntoViewIfNeeded(); await shot('61e-visitor-video', v);
      const text = fs.readFileSync(path, 'utf8'); assert.equal(text.split('data:video/').length, 2, 'the video is in the file once');
      assert.ok(await p.evaluate(async (t) => { const { readFile } = await import('./js/share.js'); const s = readFile(t); return s.assets[s.blocks.find((b) => b.type === 'video').src].startsWith('data:video/webm'); }, text), 'and comes back when the page is opened again');
      const pdf = await save('PDF'); if (out) fs.copyFileSync(pdf, `${out}/video.pdf`); }
    await done(); await p.locator('.b:has(.in-video)').tap(); await p.waitForTimeout(200); await p.locator('.b:has(.in-video)').tap(); await p.waitForTimeout(400);
    await on.getByRole('button', { name: 'Remove video' }).tap(); await p.waitForTimeout(300); await on.getByLabel('Or paste a link').fill('https://vimeo.com/123456789'); await finish();
    await p.locator('#dock').getByText('Preview').tap(); await p.locator('#view .vid').tap();
    assert.match(await p.locator('#view iframe').getAttribute('src'), /^https:\/\/player\.vimeo\.com\/video\/123456789/); await p.getByText('Back to editing').tap();
    await p.locator('.b:has(.in-video)').tap(); await p.locator('#dock').getByText('Delete').tap(); await p.waitForTimeout(300);

    // Space opens under the picked block, even the last one on the page.
    const top = (q) => p.locator(q).first().evaluate((e) => Math.round(+getComputedStyle(e.closest('.b')).getPropertyValue('--y'))), rowsNow = () => p.locator('#canvas .grid').evaluate((e) => +e.style.getPropertyValue('--rows'));
    const [y1, y2, r1] = [await top('#canvas h1'), await top('#canvas .slot'), await rowsNow()];
    await p.locator('#canvas h1').tap(); await p.waitForTimeout(300); await shot('61c-space'); await p.locator('#dock').getByText('Space below').tap(); await p.waitForTimeout(300);
    assert.deepEqual([await top('#canvas h1'), await top('#canvas .slot'), await rowsNow()], [y1, y2 + 1, r1 + 1]);
    await p.getByRole('button', { name: 'Undo' }).tap(); await p.locator('#dock').getByText('Done').tap().catch(() => {}); await p.waitForTimeout(200); assert.equal(await rowsNow(), r1);

    // Events: tap days on the month view, which only the editor has.
    await p.locator('#dock').getByText('Add').tap(); await p.waitForTimeout(300); await shot('62-add');
    assert.deepEqual(await on.locator('.tiles button').allTextContents(), ['H1 title', 'H2 title', 'Text', 'List', 'Photo', 'Video', 'Gallery', 'Slideshow', 'Button', 'Accordion', 'Events', 'Menu', 'Divider', 'Icon', 'Chart']);
    assert.equal(await on.locator('.tiles').getByText(/^(Form|Calendar)$/).count(), 0); await on.locator('.txt').tap(); await p.waitForTimeout(300);
    await add('Events');
    await on.getByRole('button', { name: 'Later month' }).tap(); await on.locator('.cal-g').getByText('15', { exact: true }).tap(); await on.getByLabel('Event title').last().fill('Next one');
    await on.getByRole('button', { name: 'Earlier month' }).tap(); await on.locator('.cal-g').getByText('20', { exact: true }).tap();
    assert.deepEqual(await on.getByLabel('Event title').evaluateAll((l) => l.map((e) => e.value)), ['', 'Next one'], 'kept in date order');
    await on.getByLabel('Event title').first().fill('Open house'); await on.getByLabel(/^Time/).first().fill('6:30 PM');
    await on.getByLabel(/^Description/).first().fill('Come see the new space.\n\nSnacks and drinks for everyone.');
    assert.equal(await on.locator('.cal-g .on').count(), 1); await on.locator('.sh-body').evaluate((e) => { e.scrollTop = 0; }); await shot('63-events');
    await on.getByLabel('Google Calendar link').fill('https://calendar.google.com/calendar/ical/x/private-1/basic.ics'); await on.getByLabel('Google button text').tap(); assert.ok(await on.getByText('secret address').isVisible());
    await on.getByLabel('Google Calendar link').fill('https://calendar.app.google/AbC123'); await on.getByLabel(/^Calendly/).fill('calendly.com/maya'); await finish();
    assert.equal(await p.locator('#canvas .cal-g').count(), 0, 'the page shows the list');
    // One chart of each style
    for (const look of ['Bars', 'Columns', 'Line', 'Donut']) {
      await add('Chart'); await on.locator('.seg').getByText(look, { exact: true }).tap(); await on.getByLabel('Title', { exact: true }).fill(`${look} by season`);
      for (const [i, v] of ['$1,200', '$2,400', '$800'].entries()) { await on.getByLabel('Name', { exact: true }).nth(i).fill(['Spring', 'Summer', 'Fall'][i]); await on.getByLabel('Number', { exact: true }).nth(i).fill(v); }
      if (look === 'Bars') await shot('64-chart');
      await finish();
    }
    // Nothing on the page overlaps or spills out of its squares.
    assert.deepEqual(await p.locator('#canvas .b:has(.fitme)').evaluateAll((l) => l.filter((e) => e.querySelector('.fitme').offsetHeight > e.offsetHeight + 2).length), 0);
    assert.deepEqual(await p.locator('#canvas .b:has(.fitme)').evaluateAll((l) => l.filter((e) => e.offsetHeight - e.querySelector('.fitme').offsetHeight > e.offsetWidth / 4 + 14).map((e) => e.className + e.style.cssText + e.querySelector('.fitme').offsetHeight)), [], 'and none is taller than it needs to be');
    if (out) await p.screenshot({ path: `${out}/65-editor.png`, fullPage: true });

    await publish(); const file1 = await save('HTML'), pdf = await save('PDF'); if (out) fs.copyFileSync(pdf, `${out}/blocks.pdf`);
    const raw = fs.readFileSync(pdf, 'latin1'); assert.ok(raw.includes('/URI(https://calendly.com/maya') && raw.includes('/URI(https://calendar.app.google/AbC123'), 'calendar buttons work in the PDF');
    for (const javaScriptEnabled of [true, false]) {
      const v = await visitor(file1, { javaScriptEnabled });
      assert.equal(await v.locator('.ch').count(), 4); assert.equal(await v.locator('[class*=cal-], form').count(), 0);
      assert.deepEqual(await v.locator('.go-b').evaluateAll((l) => l.map((a) => a.getAttribute('href'))), ['https://calendly.com/maya', 'https://calendar.app.google/AbC123']);
      assert.ok(await v.getByText('Snacks and drinks').isHidden()); await v.getByText('Open house').tap(); assert.ok(await v.getByText('Snacks and drinks').isVisible(), 'opens to its description');
      assert.equal(await v.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
      if (out) await v.screenshot({ path: `${out}/66-visitor-blocks.png`, fullPage: true });
    }
    await done();
    // A black background turns text and elements light, and white brings them back.
    const ink = () => p.evaluate(() => ['#canvas h1', '#canvas .cta', '#canvas .ch strong', '#canvas .cellb', '#canvas .ico'].map((q) => getComputedStyle(document.querySelector(q)).color));
    await add('Icon'); await on.getByRole('button', { name: 'Black', exact: true }).tap(); await finish();
    await p.locator('#dock').getByText('Style').tap(); await p.waitForTimeout(300); await on.locator('.seg').first().getByText('Background').tap();
    const start = await ink(), bg = (n) => on.getByRole('group', { name: 'Background color' }).getByRole('button', { name: n, exact: true }).tap();
    await bg('Black'); await p.waitForTimeout(200);
    const [h1, cta, ...rest] = await ink(); assert.deepEqual([h1, ...rest], Array(4).fill('rgb(255, 255, 255)')); assert.notEqual(cta, 'rgb(255, 255, 255)', 'the button is white now, so its words are dark');
    await done(); await p.evaluate(() => scrollTo(0, 0)); await shot('68-black');
    await p.locator('#dock').getByText('Style').tap(); await p.waitForTimeout(300); await bg('White'); await p.waitForTimeout(200);
    assert.ok((await ink()).filter((k) => k === 'rgb(255, 255, 255)').length === 1 && start.length === 5, 'and back to dark'); await bg('Black'); await on.locator('.seg').first().getByText('Looks').tap(); await done();
    // Dark look, then Preview.
    await p.locator('#dock').getByText('Style').tap(); await p.waitForTimeout(300); await on.locator('.themes button').nth(1).tap(); await done();
    await p.locator('#dock').getByText('Preview').tap(); await p.waitForTimeout(400); await p.locator('#view').getByText('Open house').tap(); if (out) await p.screenshot({ path: `${out}/67-preview.png`, fullPage: true });
  }
  if (!part || part === 'safety') {
    // Nobody loses work: each of these once did, or could have.
    await p.goto(URL0); await p.waitForTimeout(400);
    const on = p.locator('.sheet.on'), h1 = p.locator('#canvas h1'), done = async () => { await on.locator('.txt').tap(); await p.waitForTimeout(330); };
    const title = async (pg, words) => {
      await pg.locator('#canvas h1').tap(); await pg.waitForTimeout(200); await pg.locator('#canvas h1').tap(); await pg.waitForTimeout(350);
      await pg.locator('.sheet.on textarea').fill(words); await pg.locator('.sheet.on .txt').tap(); await pg.waitForTimeout(330);
      await pg.locator('#dock').getByText('Done', { exact: true }).tap(); await pg.waitForTimeout(700);
    };
    await title(p, 'One');
    // The same page open in two tabs: the first picks up what the second saved.
    const q = await ctx.newPage(); await q.goto(URL0); await q.waitForTimeout(400); await title(q, 'Two'); await q.close();
    await p.bringToFront(); await p.waitForTimeout(400); assert.equal(await h1.textContent(), 'Two');
    // The phone's Back button leaves Preview, not the app.
    await p.locator('#dock').getByText('Preview').tap(); await p.waitForTimeout(400); await p.goBack(); await p.waitForTimeout(300);
    assert.ok(await p.locator('#editor').isVisible() && !(await p.locator('#view').isVisible())); assert.equal(await h1.textContent(), 'Two');
    // An event whose date was cleared is still there to finish.
    await p.locator('#dock').getByText('Add').tap(); await p.waitForTimeout(350); await p.locator('.tiles').getByText('Events').tap(); await p.waitForTimeout(400);
    await on.getByRole('button', { name: 'Add event' }).tap(); await on.getByLabel('Event title').fill('Party'); await on.getByLabel('Date', { exact: true }).fill(''); await done();
    await p.locator('#dock').getByText('Edit').tap(); await p.waitForTimeout(350); assert.equal(await on.getByLabel('Event title').inputValue(), 'Party'); await done();
    // A sheet over the page keeps the keyboard inside it.
    await p.locator('.name').tap(); await p.waitForTimeout(400);
    assert.equal(await p.evaluate(() => document.querySelector('#editor').inert), true);
    // Deleting straight after renaming doesn't bring the page back.
    p.once('dialog', (d) => d.accept()); await on.getByLabel('Name of this page').fill('Zed');
    await p.evaluate(() => [...document.querySelectorAll('.sheet.on .item button')].find((b) => /^Delete/.test(b.getAttribute('aria-label'))).click());
    await p.waitForTimeout(900); assert.ok(!(await on.locator('.item b').allTextContents()).includes('Zed')); await done();
    assert.equal(await p.evaluate(() => document.querySelector('#editor').inert), false);
    // A damaged page still opens to something usable.
    await p.evaluate(async () => { const s = await import('./js/store.js'); await s.put({ id: 'bad', v: 6, name: {}, updated: 9e15, theme: 5, header: { menu: 7 }, blocks: [null, 5, { type: 'text', text: {} }], assets: 'x' }); localStorage.setItem('fourby:last', 'bad'); });
    await p.reload(); await p.waitForTimeout(500); assert.ok(await p.locator('#dock button').count() > 3);
  }
  assert.deepEqual(errors, []);
  console.log(`phone run passed (${part || 'all'})`);
  await browser.close();
})().catch(async (e) => { console.error(e, errs); if (out && page0) await page0.screenshot({ path: `${out}/fail.png` }); process.exit(1); });
