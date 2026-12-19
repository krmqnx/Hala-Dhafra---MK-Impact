// Backup host for Hala Dhafra on Cloudflare Pages.
// Same rules as the Netlify _redirects: /api/v1/*, /healthz and /assets/tg-* go to the Render backend.
const API = 'https://hala-dhafra-api.onrender.com';
const PROXY = [/^\/api\/v1(\/|$)/, /^\/healthz$/, /^\/assets\/tg-/];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!PROXY.some((re) => re.test(url.pathname))) return env.ASSETS.fetch(request);

    const target = new URL(url.pathname + url.search, API);
    const headers = new Headers(request.headers);
    // The backend only accepts writes from its own origin or the store origin.
    if (headers.has('Origin')) headers.set('Origin', API);
    headers.delete('Host');
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip) headers.set('X-Forwarded-For', ip);
    const init = { method: request.method, headers, redirect: 'manual' };
    if (!['GET', 'HEAD'].includes(request.method)) init.body = request.body;
    const res = await fetch(target, init);
    const out = new Headers(res.headers);
    const loc = out.get('Location');
    if (loc && loc.startsWith(API)) out.set('Location', loc.slice(API.length) || '/');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
  },
};
