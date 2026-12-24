// Hala Dhafra on Cloudflare Pages.
// _routes.json sends only /api/v1/*, /healthz and /assets/tg-* here (the free plan counts these calls, plain files are not counted).
// They go to the backend on Render. The product list and the trips are also kept here for a moment, because every open shop page
// asks for them again and again, and are shown from here if the backend is busy or restarting.
const API = 'https://hala-dhafra-api.onrender.com';
const PROXY = [/^\/api\/v1(\/|$)/, /^\/healthz$/, /^\/assets\/tg-/];
const FRESH = { '/api/v1/products': 3000, '/api/v1/experiences': 60000 };
const STALE = 12 * 3600 * 1000;
const kept = new Map(); // path -> {at, body, owners}
const reading = new Map(); // path -> the read that is running now

/** The account id inside the visitor's own token. Not verified here: it only decides who must be sent to the backend. */
function visitorId(request) {
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    ?? request.headers.get('Cookie')?.match(/(?:^|;\s*)hala_session=([^;]+)/)?.[1];
  if (!token) return null;
  try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub ?? 'unknown'; } catch { return 'unknown'; }
}
const json = (body, how) => new Response(body, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Hala-Cache': how } });

async function read(path) {
  // Without a visitor's token the backend answers with the public list only.
  const res = await fetch(API + path, { signal: AbortSignal.timeout(9000) });
  if (!res.ok || !res.headers.get('Content-Type')?.includes('application/json')) throw new Error('backend ' + res.status);
  const entry = { at: Date.now(), body: await res.text(), owners: (res.headers.get('X-Hala-Owners') ?? '').split(',').filter(Boolean) };
  JSON.parse(entry.body);
  kept.set(path, entry);
  // A second copy for the other Cloudflare machines, used only when the backend does not answer.
  await caches.default.put(new Request('https://hala-dhafra.pages.dev/__kept' + path), new Response(entry.body, { headers: { 'Cache-Control': 'public, max-age=43200' } })).catch(() => {});
  return entry;
}
function readOnce(path) {
  let run = reading.get(path);
  if (!run) { run = read(path).finally(() => reading.delete(path)); reading.set(path, run); }
  return run;
}
/** The public list, or null when this visitor has private products and must ask the backend. */
async function shared(request, path) {
  let entry = kept.get(path);
  if (!entry || Date.now() - entry.at > FRESH[path]) {
    try { entry = await readOnce(path); } catch {
      if (!entry || Date.now() - entry.at > STALE) {
        const copy = await caches.default.match(new Request('https://hala-dhafra.pages.dev/__kept' + path)).catch(() => null);
        if (!copy) return null;
        return json(await copy.text(), 'copy');
      }
      return json(entry.body, 'stale');
    }
  }
  const id = visitorId(request);
  if (id && (id === 'unknown' || entry.owners.includes(id))) return null;
  return json(entry.body, 'fresh');
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!PROXY.some((re) => re.test(url.pathname))) return env.ASSETS.fetch(request);
    if (request.method === 'GET' && !url.search && FRESH[url.pathname]) {
      const ready = await shared(request, url.pathname);
      if (ready) return ready;
    }

    const target = new URL(url.pathname + url.search, API);
    const headers = new Headers(request.headers);
    // The backend only accepts writes from its own origin or the store origin.
    if (headers.has('Origin')) headers.set('Origin', API);
    headers.delete('Host');
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip) headers.set('X-Forwarded-For', ip);
    const init = { method: request.method, headers, redirect: 'manual' };
    const reads = ['GET', 'HEAD'].includes(request.method);
    if (!reads) init.body = request.body;
    // Pictures of products keep the same address for good, so Cloudflare may keep them for a few minutes.
    if (reads && url.pathname.startsWith('/assets/')) init.cf = { cacheEverything: true, cacheTtlByStatus: { '200-299': 300, '400-599': 0 } };
    let res = await fetch(target, init);
    // The free server answers 502 for a moment when it is very busy. A read can be asked again safely.
    for (const pause of [400, 1200]) {
      if (!reads || res.status !== 502) break;
      await wait(pause);
      res = await fetch(target, init);
    }
    if (!reads && url.pathname.startsWith('/api/v1/seller/')) kept.delete('/api/v1/products');
    const out = new Headers(res.headers);
    const loc = out.get('Location');
    if (loc && loc.startsWith(API)) out.set('Location', loc.slice(API.length) || '/');
    out.delete('X-Hala-Owners');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
  },
};
