# Cloudflare Pages hosting

The live store runs at **https://hala-dhafra.pages.dev** (moved from Netlify on 19 Dec 2026 after Netlify's free credits ran out).

- `build.sh <app-dir> <out-dir>` copies `frontend/` and adds `_worker.js`.
- `_worker.js` serves the static site and forwards `/api/v1/*`, `/healthz` and `/assets/tg-*` to the Render backend, the same rules Netlify used (`backend/scripts/netlify-proxy.mjs`).
- Deploy: `npx wrangler pages deploy <out-dir> --project-name hala-dhafra --branch main` with a Cloudflare API token that has "Cloudflare Pages: Edit".
