// Behaviour for a finished site: menu, slideshows, photo viewer, videos. It has no
// imports because exported files carry a copy of it inline.
(() => {
  if (window.__page) return;
  window.__page = true;
  const live = (el) => el && !el.closest('[data-editing]');
  // Menus open by themselves (<details>); this only closes them again.
  const closeMenus = (except) => document.querySelectorAll('details.drop[open]').forEach((d) => { if (d !== except) d.open = false; });

  const zoom = (btn) => {
    const imgs = [...btn.parentElement.querySelectorAll('img')];
    let i = imgs.indexOf(btn.querySelector('img'));
    const box = document.createElement('div');
    box.className = 'zoom';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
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

  // iPhones play a video held in memory far more reliably than one written out in the page.
  let held = [];
  const videos = () => {
    held = held.filter(([v, u]) => v.isConnected || URL.revokeObjectURL(u)); // let go of videos no longer on screen
    document.querySelectorAll('video[data-k][src^="data:"]').forEach((v) => {
      if (!live(v)) return;
      const cut = v.src.indexOf(','), type = v.src.slice(5, v.src.indexOf(';'));
      const s = atob(v.src.slice(cut + 1)), bytes = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
      v.src = URL.createObjectURL(new Blob([bytes], { type }));
      held.push([v, v.src]);
    });
  };
  document.addEventListener('page:shown', videos);
  videos();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', videos);

  document.addEventListener('click', (e) => {
    const film = e.target.closest?.('a[data-embed]');
    // Players refuse to run in a file opened straight from a phone, so there the link opens the video's own page.
    if (live(film) && /^http/.test(location.protocol)) {
      e.preventDefault();
      const f = document.createElement('iframe');
      f.className = 'vid'; f.title = film.getAttribute('aria-label'); f.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
      f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.src = film.dataset.embed;
      film.replaceWith(f);
    }
    closeMenus(e.target.closest?.('details.drop > summary')?.parentElement);
    const t = e.target.closest?.('[data-zoom]');
    if (live(t)) zoom(t);
  });
  addEventListener('keydown', (e) => e.key === 'Escape' && closeMenus());

  document.addEventListener('scroll', (e) => {
    const t = e.target;
    if (!t.classList?.contains('sl-t')) return;
    const n = Math.round(t.scrollLeft / t.clientWidth);
    t.parentElement.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i === n));
  }, true);
  const hold = (e) => { const s = e.target.closest?.('[data-slides]'); if (s) s.dataset.held = '1'; };
  document.addEventListener('touchstart', hold, { passive: true });
  document.addEventListener('mousedown', hold);
  document.addEventListener('focusin', hold);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setInterval(() => document.querySelectorAll('[data-auto]:not([data-held]) .sl-t').forEach((t) => {
      if (!live(t) || document.hidden) return;
      const last = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4;
      t.scrollTo({ left: last ? 0 : t.scrollLeft + t.clientWidth, behavior: 'smooth' });
    }), 4000);
  }
})();
