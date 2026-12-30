// Which release is running, and whether a newer one has been published.
export const VERSION = document.querySelector('meta[name=version]').content;
export const asset = (path) => (VERSION === 'dev' ? path : `${path}?v=${VERSION}`);

export async function newer() {
  if (VERSION === 'dev') return false;
  try {
    const r = await fetch(`version.txt?${Date.now()}`, { cache: 'no-store' });
    const v = r.ok ? (await r.text()).trim() : '';
    return /^[\w.-]+$/.test(v) && v !== VERSION && v;
  } catch { return false; } // offline
}

/** Reload into the new release, once per release so a slow cache can't loop us. */
export function update(v) {
  try {
    if (sessionStorage.getItem('fourby:tried') === v) return false;
    sessionStorage.setItem('fourby:tried', v);
  } catch { return false; }
  const u = new URL(location.href);
  u.searchParams.set('v', v); // a fresh address, so the page itself isn't cached either
  location.replace(u);
  return true;
}
