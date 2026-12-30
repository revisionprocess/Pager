// Photos are shrunk on the phone as they come in, and again to fit in a link.
const load = (src) => new Promise((ok, no) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => no(new Error('unreadable image'));
  im.src = src;
});

const seeThrough = (ctx, w, h) => {
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
};

/** Redraw so the longest side is at most `max` pixels. Returns a data URL. */
export async function shrink(src, max, quality) {
  const im = await load(src);
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * k));
  c.height = Math.max(1, Math.round(im.naturalHeight * k));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, 0, 0, c.width, c.height);
  const webp = c.toDataURL('image/webp', quality); // Safari answers with a PNG instead
  if (webp.startsWith('data:image/webp')) return { url: webp, ratio: c.height / c.width };
  const url = seeThrough(ctx, c.width, c.height) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', quality);
  return { url, ratio: c.height / c.width };
}

export function pick(multiple = false, accept = 'image/*') {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = multiple; i.hidden = true;
    i.onchange = () => { ok([...i.files]); i.remove(); };
    i.oncancel = () => { ok([]); i.remove(); };
    document.body.append(i);
    i.click();
  });
}

export async function importFile(file) {
  const u = URL.createObjectURL(file);
  try { return await shrink(u, 1400, 0.82); } finally { URL.revokeObjectURL(u); }
}

export const MAX_VIDEO = 25; // MB: the whole page, video included, has to fit in one file
/** Read a video, with a still from its start to show before it plays. */
export async function importVideo(file) {
  if (file.size > MAX_VIDEO * 1e6) throw new Error('too big');
  const u = URL.createObjectURL(file), v = document.createElement('video');
  const until = (ev, ms) => new Promise((ok, no) => { v.addEventListener(ev, ok, { once: true }); v.addEventListener('error', () => no(new Error('unreadable video')), { once: true }); setTimeout(() => no(new Error('slow')), ms); });
  try {
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    const ready = until('loadedmetadata', 10000);
    v.src = u; v.load();
    await ready;
    if (!v.videoWidth) throw new Error('no picture');
    const ratio = v.videoHeight / v.videoWidth;
    let poster = '';
    try {
      const there = until('seeked', 4000);
      v.currentTime = 0.1;
      await there;
      const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      poster = c.toDataURL('image/jpeg', 0.8);
    } catch { /* it plays, it just has no still */ }
    const data = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => no(f.error); f.readAsDataURL(file); });
    // iPhone .mov files are MP4 inside, and more browsers play them under that name.
    const type = /webm/i.test(file.type) ? 'webm' : 'mp4';
    return { url: `data:video/${type};base64,${data.slice(data.indexOf(',') + 1)}`, poster, ratio };
  } finally { v.removeAttribute('src'); URL.revokeObjectURL(u); }
}
