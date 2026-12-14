import { cp, mkdir, writeFile } from 'node:fs/promises';
const target = process.env.HALA_RENDER_ORIGIN;
let redirects = '';
if (target) {
  const url = new URL(target);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('HALA_RENDER_ORIGIN must be an HTTPS origin');
  }
  redirects = `/api/v1/* ${url.origin}/api/v1/:splat 200
/healthz ${url.origin}/healthz 200
/assets/tg-* ${url.origin}/assets/tg-:splat 200
`;
}
const publish = new URL('../../netlify-publish/',import.meta.url);
await mkdir(publish,{recursive:true});
await cp(new URL('../../frontend/',import.meta.url),publish,{recursive:true});
await writeFile(new URL('_redirects',publish),redirects);

