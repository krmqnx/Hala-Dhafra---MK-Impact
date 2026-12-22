# Cloudflare Pages hosting

The live store runs at **https://hala-dhafra.pages.dev** (moved from Netlify on 19 Dec 2026 after Netlify's free credits ran out).

- `build.sh <app-dir> <out-dir>` copies `frontend/` and adds `_worker.js`.
- `_worker.js` serves the static site and forwards `/api/v1/*`, `/healthz` and `/assets/tg-*` to the Render backend, the same rules Netlify used (`backend/scripts/netlify-proxy.mjs`).
- Deploy: `npx wrangler pages deploy <out-dir> --project-name hala-dhafra --branch main` with a Cloudflare API token that has "Cloudflare Pages: Edit".

## Product photo helper (`photo-worker/`)

A separate free Worker, `hala-photo`, with one Images binding named `IMAGES`. The Telegram bot calls it when a seller sends a product photo.
It cuts out the product and puts it on an Al Dhafra backdrop (`app/frontend/assets/photo-bg/`). The seller sees both pictures and chooses.
It was deployed from the Cloudflare dashboard code editor, with the same code in minified form.
The bot reads its address from the Supabase secret `PHOTO_SERVICE_URL` (with the final `/`). Without it, the bot works as before and skips this step.
