# Hala Dhafra API

Express 5, TypeScript, and PostgreSQL on Node.js 20.20.2. The archive includes the Netlify frontend, the Render Blueprint, and `requests.http` for trying the API. UAE PASS, OTP and checkout are demo flows. They create records and points ledger entries when connected.

## Run locally

1. Create a PostgreSQL database or a Supabase project. Use an isolated demo database. For Supabase, copy its direct connection string or the Session pooler connection string from **Connect**, and use TLS. The database connection stays on the server.
2. Run these commands from `backend/`.

   ```sh
   cp .env.example .env
   openssl rand -hex 32
   npm ci
   npm test
   ```

3. Set `DATABASE_URL` and paste the generated value into `JWT_SECRET` in `.env`. Then run:

   ```sh
   npm run migrate
   npm run seed
   npm run dev
   ```

4. Open `http://localhost:3000`. Set `window.HALA_API = '/api/v1';` in `frontend/api-config.js` to connect the demo. With that line commented out, the bundled frontend and its local storage work on their own. An unreachable API falls back to local storage. A validation or access error leaves the write unconfirmed. Offline records remain local and have no automatic replay. For local calls and browser cookies, use the same hostname in the browser and `PUBLIC_BASE_URL`.

Migrations run in order under a transaction. The seed is safe to rerun and preserves changed stock and seller details. It imports the seven products, four experiences, five producers, two partners, and four funding programmes from the supplied demo. `node scripts/extract-demo.cjs` refreshes the checked-in seed data from the bundled frontend when the source catalog changes. For an offline visit after the site has loaded successfully, its service worker serves previously cached pages and assets. API data is excluded from that cache.

## Environment variables

| Key | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. Use the Supabase connection user that owns the migrated tables. RLS blocks default Supabase client access to these tables. |
| `JWT_SECRET` | Random session secret, at least 32 characters. |
| `DEMO_MODE` | Set to `true` to enable mock UAE PASS and OTP code `1234`. |
| `OPENAI_API_KEY` or `GEMINI_API_KEY` | Optional AI replies, planner tips and listing drafts. Telegram voice transcription requires the OpenAI key for Whisper. |
| `FISH_AUDIO_API_KEY` | Optional Fish Audio key for Telegram voice replies. |
| `FISH_VOICE_ID` | Fish Audio reference voice ID for the bot. |
| `TELEGRAM_BOT_TOKEN` | Telegram BotFather token. |
| `PUBLIC_BASE_URL` | Public API origin, such as `https://hala-dhafra-api.onrender.com`. HTTPS enables secure cookies. |
| `TELEGRAM_WEBHOOK_SECRET` | Independent random token of 16 to 256 letters, digits, underscores or hyphens. Required for Telegram. |
| `FRONTEND_ORIGIN` | Exact Netlify frontend origin, including `https://`. |
| `PORT` | API port. Defaults to `3000`. Render supplies this variable. |

## Deploy on Render and Netlify

1. Push the archive contents to a private repository and create a Render Blueprint from `render.yaml`. Supply the Supabase database connection string, both public origins, and the optional integration keys. In a manual Render setup, choose the free Node Web Service, root directory `backend`, build command `npm ci && npm run build && npm run migrate && npm run seed`, and start command `npm start`. Confirm `GET /health` returns `{"ok":true}`.
2. Import the same repository into Netlify. The included `netlify.toml` publishes `frontend/`. Add this rewrite to the Netlify config, substituting the API host assigned by Render.

   ```toml
   [[redirects]]
     from = "/api/*"
     to = "https://YOUR-RENDER-SERVICE.onrender.com/api/:splat"
     status = 200
     force = true
   ```

3. Enable `window.HALA_API = '/api/v1';` in `frontend/api-config.js` and redeploy Netlify. The proxy keeps the browser session first-party. The frontend can also use the full Render API URL, but browsers that block cross-site cookies may reject login in that configuration.
4. Try checkout and `GET /api/v1/orders/mine` using demo data. The Render free tier can sleep between requests. A cold start longer than the browser timeout switches that operation to the demo's local flow.

## Seller bot and operations

- In BotFather, set the bot display name to **الظفرة**. After the public HTTPS API is available, run `npm run webhook` once with the deployment's Telegram environment values. This calls Telegram's `setWebhook` and configures the matching secret header.
- Assign each participating producer's private Telegram chat ID to its `producers.telegram_chat_id`. The webhook accepts only linked private chats. A seller can send a description by text or voice. **Edit** closes the draft and invites a revised message. **Publish** inserts the reviewed draft with 10 demo units. New orders and experience bookings enqueue messages for linked producers. Each seller confirms their own items, and an order becomes ready after every seller confirms.
- The forecast uses sales from the past 28 days and bookings for the current week, plus the supplied four-week plan. It queues one forecast per seller each Monday after 09:00 Dubai time while the API is awake. Run `npm run weekly` from an external scheduler with the same environment to cover sleeping Render instances. The outbox deduplicates jobs at enqueue and retries failed sends. Telegram can repeat delivery if it accepts a message immediately before the acknowledgement is lost.
- Set staff roles and the corresponding producer or partner ID in `users.role` and `users.org` via a trusted database operator. The frontend role selector controls the demo view. Privileged API access is assigned separately. Standard bookings attribute the linked apiary and desert experiences to their partners.
- Each shipped order links to a run for its ETA and cold chain. Assign a youth application's ID to `qafila_runs.youth_lead_id` after linking the application to its verified user. Collection requires a ready order and the assigned eligible youth or an administrator. Later delivery events can be recorded by operations.
- For an under-18 applicant, record verified guardian consent through the trusted operations database before assigning a run or adding tasks. The database rejects both writes while consent is pending. Guardian outreach and verification are manual in this version. Talent profiles and certificates are restricted to their owner or an administrator.
- Use a demo-only database and synthetic contact details. Demo OTP validates code flow without retaining the submitted email or phone or claiming a verified identity. Youth applications retain the contact and, where necessary, guardian contact supplied with consent. Real identity verification, payment processing, outbound guardian messages and WhatsApp coordination require separate integrations.

## Order rules

The server locks stock rows, prices the cart from PostgreSQL, and writes stock, orders, points and notification jobs together. Cold items go through the chilled Qafila. A mixed pickup cart creates two linked checkout results. Delivery is free from AED 299, matching the demo calculation. The points multiplier uses the last confirmed, elapsed booking in Dubai time. An `Idempotency-Key` UUID lets a client repeat a matching mutation without creating duplicate orders or debits. The API returns the event log and the expected schedule separately. The ETA cutoff is Wednesday at 20:00 in Dubai.

## Checks

`npm test` builds TypeScript and runs pricing, return points, Qafila cutoff, youth consent and planner tests. The included HTTP requests use the editor's cookie jar. Start with mock authentication, then send the authenticated requests. Replace the example dates and IDs with values from your demo where indicated.
