// Behaviour for a finished site: menu, slideshows, photo viewer. It has no
// imports because exported files carry a copy of it inline.
(() => {
  if (window.__fourby) return;
  window.__fourby = true;
  document.documentElement.classList.add('js'); // shows the buttons that need scripts
  const live = (el) => el && !el.closest('[data-editing]');
  // Menus open by themselves (<details>); this only closes them again.
  const closeMenus = (except) => document.querySelectorAll('details.drop[open]').forEach((d) => { if (d !== except) d.open = false; });

  const zoom = (btn) => {
    const imgs = [...btn.parentElement.querySelectorAll('img')];
    let i = imgs.indexOf(btn.querySelector('img'));
    const box = document.createElement('div');
    box.className = 'zoom';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Photo');
    const track = document.createElement('div');
    imgs.forEach((im) => { const c = document.createElement('div'); c.append(im.cloneNode()); track.append(c); });
    const x = document.createElement('button');
    x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Close photo');
    box.append(track, x);
    const close = () => { box.remove(); removeEventListener('keydown', key); btn.focus({ preventScroll: true }); };
    const key = (e) => {
      if (e.key === 'Escape') close();
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) track.scrollBy({ left: d * track.clientWidth, behavior: 'smooth' });
    };
    box.onclick = (e) => { if (e.target.tagName !== 'IMG') close(); };
    addEventListener('keydown', key);
    document.body.append(box);
    track.scrollLeft = i * track.clientWidth;
    x.focus();
  };

  document.addEventListener('click', (e) => {
    closeMenus(e.target.closest?.('details.drop > summary')?.parentElement);
    const go = e.target.closest?.('[data-cal]');
    if (live(go)) { const track = go.closest('.cal-t'); track.scrollBy({ left: go.dataset.cal * track.clientWidth, behavior: 'smooth' }); }
    const t = e.target.closest?.('[data-zoom]');
    if (live(t)) zoom(t);
  });
  addEventListener('keydown', (e) => e.key === 'Escape' && closeMenus());

  // A saved calendar opens on this month, or the next one with something on.
  const now = new Date(), month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  document.querySelectorAll('.cal-t').forEach((t) => {
    const i = [...t.children].findIndex((m) => m.dataset.m >= month);
    if (i > 0) t.scrollLeft = i * t.clientWidth;
  });

  // Forms that go to an email address open the visitor's mail app with the answers filled in.
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (!f.dataset?.mail) return;
    e.preventDefault();
    if (!live(f)) return;
    const body = [...new FormData(f)].filter(([, v]) => v).map(([k, v]) => `${k.trim()}: ${v}`).join('\r\n\r\n');
    const a = document.createElement('a');
    a.href = `${f.dataset.mail}?subject=${encodeURIComponent(f.dataset.subject)}&body=${encodeURIComponent(body)}`;
    a.hidden = true;
    document.body.append(a); a.click(); a.remove();
    f.querySelector('.fm-s').textContent = 'Your email app should open with your answers. Press send there to finish.';
  });

  document.addEventListener('scroll', (e) => {
    const t = e.target;
    if (!t.classList?.contains('sl-t')) return;
    const n = Math.round(t.scrollLeft / t.clientWidth);
    t.parentElement.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i === n));
  }, true);
  const hold = (e) => { const s = e.target.closest?.('[data-slides]'); if (s) s.dataset.held = '1'; };
  document.addEventListener('touchstart', hold, { passive: true });
  document.addEventListener('mousedown', hold);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setInterval(() => document.querySelectorAll('[data-auto]:not([data-held]) .sl-t').forEach((t) => {
      if (!live(t) || document.hidden) return;
      const last = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4;
      t.scrollTo({ left: last ? 0 : t.scrollLeft + t.clientWidth, behavior: 'smooth' });
    }), 4000);
  }
})();
