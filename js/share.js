// Files a site can be saved as, and reading them back in.
import { clean, usedAssets, isVideo, published } from './model.js?v=20261230-6aa2264';
import { renderSite, esc, backing, lastColor } from './render.js?v=20261230-6aa2264';
import { asset } from './version.js?v=20261230-6aa2264';

const pipe = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Links made by earlier releases carry the whole site; they still open. */
export async function unpack(code) {
  const out = await pipe(unb64(code), new DecompressionStream('deflate-raw'));
  return clean(JSON.parse(new TextDecoder().decode(out)));
}

const trimmed = (site) => {
  const use = usedAssets(site);
  const { updated, ...rest } = site;
  return { ...rest, assets: Object.fromEntries(Object.keys(use).filter((k) => site.assets[k]).map((k) => [k, site.assets[k]])) };
};

export const slug = (s) => s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page';

export async function makeFile(site) {
  const [css, js] = await Promise.all(['css/site.css', 'js/runtime.js'].map(async (p) => {
    const r = await fetch(asset(p));
    if (!r.ok) throw new Error(`could not load ${p}`);
    return r.text();
  }));
  const s = trimmed(published(site));
  // Videos are big, so the editable copy points at the one in the page instead of repeating it.
  const slim = { ...s, assets: Object.fromEntries(Object.entries(s.assets).map(([k, v]) => [k, isVideo(v) ? '@page' : v])) };
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(s.name)}</title><meta name="theme-color" content="${backing(s.theme)}">
<style>html,body{margin:0;height:100%;background:${lastColor(s.theme)}}
${css}</style></head><body>
${renderSite(s)}
<script type="application/json" id="page-data">${JSON.stringify(slim).replace(/</g, '\\u003c')}</script>
<script>${js}</script></body></html>`;
  return new File([html], `${slug(s)}.html`, { type: 'text/html' });
}

/** A project keeps everything editable, the way a design program's own files do. */
export function makeProject(site) {
  const body = JSON.stringify({ app: 'page', kind: 'project', site: trimmed(site) });
  return new File([body], `${slug(site)}.page`, { type: 'application/octet-stream' });
}

/** Read a project or a saved web page, including ones made when the app was called Fourby. Returns null for anything else. */
export function readFile(text) {
  if (/^\s*\{/.test(text)) {
    const p = JSON.parse(text);
    return ['page', 'fourby'].includes(p.app) && p.site ? clean(p.site) : null;
  }
  const m = text.match(/<script type="application\/json" id="(?:page|fourby)-data">([\s\S]*?)<\/script>/);
  if (!m) return null;
  const s = JSON.parse(m[1]);
  for (const k of Object.keys(s.assets || {})) if (s.assets[k] === '@page') {
    const mark = `data-k="${k}" src="`, i = text.indexOf(mark) + mark.length;
    s.assets[k] = i < mark.length ? '' : text.slice(i, text.indexOf('"', i));
  }
  return clean(s);
}
