// Hala Dhafra photo helper: cuts out the product and puts it on a ready-made backdrop, with Cloudflare Images
// (free plan: 5,000 transformations a month, about 4 per photo). The product's own pixels are only cut out and resized.
// It only reads our own files: a short-lived signed link from our storage, or a picture of our store. So nobody else can use it.
const SITE = 'https://hala-dhafra.pages.dev/assets/';
const ALLOWED = ['https://bafgfwqgxfzaqcvsrkze.supabase.co/storage/v1/object/sign/bot-photos/', SITE];
const BACKDROPS = ['dunes', 'wood', 'sand'];
const SIZE = 1200;

async function get(url) {
  const res = await fetch(url, { redirect: 'error' });
  if (!res.ok || !res.headers.get('Content-Type')?.startsWith('image/')) throw new Error('could not read ' + new URL(url).pathname.split('/').pop());
  return res.arrayBuffer();
}
const stream = (bytes) => new Response(bytes).body;

/** The box of the visible pixels, as fractions of the picture. Read from a tiny copy, so it costs almost no time. */
function productBox(rgba, w, h) {
  let left = w, top = h, right = -1, bottom = -1, count = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (rgba[(y * w + x) * 4 + 3] < 60) continue;
    count++;
    if (x < left) left = x; if (x > right) right = x;
    if (y < top) top = y; if (y > bottom) bottom = y;
  }
  const share = count / (w * h);
  if (share < 0.03 || share > 0.95) return null; // nothing was found, or nothing was removed
  return { left: left / w, top: top / h, right: (right + 1) / w, bottom: (bottom + 1) / h };
}

export default {
  async fetch(request, env) {
    const query = new URL(request.url).searchParams;
    const src = URL.parse(query.get('u') || '')?.href || '';
    if (request.method !== 'GET' || !ALLOWED.some((prefix) => src.startsWith(prefix))) return new Response('Not allowed', { status: 403 });
    const backdrop = BACKDROPS.includes(query.get('b')) ? query.get('b') : BACKDROPS[0];
    try {
      const [photo, scene, shadow] = await Promise.all([get(src), get(`${SITE}photo-bg/${backdrop}.jpg`), get(`${SITE}photo-bg/shadow.png`)]);
      const cut = await (await env.IMAGES.input(stream(photo))
        .transform({ width: SIZE, height: SIZE, fit: 'scale-down', segment: 'foreground' })
        .output({ format: 'image/png' })).response().arrayBuffer();
      const { width, height } = await env.IMAGES.info(stream(cut));

      const small = Math.min(1, 120 / Math.max(width, height));
      const w = Math.max(1, Math.round(width * small)), h = Math.max(1, Math.round(height * small));
      const tiny = new Uint8Array(await (await env.IMAGES.input(stream(cut))
        .transform({ width: w, height: h, fit: 'squeeze' }).output({ format: 'rgba' })).response().arrayBuffer());
      const box = tiny.length === w * h * 4 ? productBox(tiny, w, h) : null;
      if (!box) return new Response('No clear product in the photo', { status: 422 });

      const left = Math.floor(box.left * width), top = Math.floor(box.top * height);
      const bw = Math.min(width - left, Math.ceil((box.right - box.left) * width)), bh = Math.min(height - top, Math.ceil((box.bottom - box.top) * height));
      const scale = Math.min(SIZE * 0.74 / bw, SIZE * 0.7 / bh);
      const pw = Math.round(bw * scale), ph = Math.round(bh * scale);
      const x = Math.round((SIZE - pw) / 2), y = Math.round(SIZE * 0.88) - ph;
      const sw = Math.round(pw * 1.2), sh = Math.round(sw * 160 / 720);

      const result = await env.IMAGES.input(stream(scene))
        .draw(env.IMAGES.input(stream(shadow)).transform({ width: sw, height: sh, fit: 'squeeze' }), { left: Math.round((SIZE - sw) / 2), top: y + ph - Math.round(sh * 0.55) })
        .draw(env.IMAGES.input(stream(cut)).transform({ trim: { left, top, width: bw, height: bh } }).transform({ width: pw, height: ph, fit: 'squeeze' }), { left: x, top: y })
        .output({ format: 'image/jpeg', quality: 88 });
      return result.response();
    } catch (e) {
      return new Response('Photo service failed: ' + e.message, { status: 502 });
    }
  },
};
