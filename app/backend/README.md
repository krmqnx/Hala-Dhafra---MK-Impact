# Hala Dhafra API

Bilingual demo with a Node.js 20, Express, TypeScript, PostgreSQL and Zod API. The original site is in `../frontend`. The support page is `/#support`, volunteer registration is `/#volunteer`, and the floating Hala AI button opens guided actions from any page.

## Run locally

With Node.js 20.19 or later, from this directory:

```sh
npm ci
npm test
npm run build
npm run local
```

Open `http://localhost:3000`. The local command starts a loopback PostgreSQL instance, applies migrations, seeds the catalogue and serves the site and API together. Its database persists in `../work/hala-postgres`; use `HALA_LOCAL_DATA` and `HALA_LOCAL_DB_PORT` to select an alternate directory and port. The browser uses an offline demo when the API cannot be reached. Offline records stay browser-local.

For an existing PostgreSQL instance or a Supabase development project, copy `.env.example` to `.env` and configure the database URL and a random JWT secret of at least 32 characters. Run `npm run seed`, then `npm run dev` or build and run `npm start`. Use a dedicated database/schema for Hala Dhafra. The seed inserts missing demo rows and preserves existing records. `requests.http` contains example API calls.

## Environment variables

Keep credentials in local `.env` or the host's secret store.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL URL. For Supabase on Render, use the Connect dialog's Session pooler URI with TLS enabled. Use the migration owner connection. |
| `JWT_SECRET` | Required JWT signing key, at least 32 characters. |
| `DEMO_MODE=true` | Enables mock UAE PASS, code `42` and simulated checkout. Demo sessions confer no producer, partner, youth staff or admin permissions. |
| `OPENAI_API_KEY` or `GEMINI_API_KEY` | Optional model for chat and trip tips. Chat has bilingual fallback answers. |
| `PUBLIC_BASE_URL` | Public API origin, e.g. the Render HTTPS origin. Enables secure cookies over HTTPS. |
| `FRONTEND_ORIGIN` | Exact Netlify origin, no trailing slash. |
| `OPENAI_MODEL`, `GEMINI_MODEL` | Optional model overrides from `.env.example`. |
| `PORT`, `TRUST_PROXY` | HTTP port (defaults to 3000) and optional single-hop reverse proxy toggle. |

The shared dashboard at `/#dashboard` adapts to the profile role. The maker and volunteer selections are demo account preferences and grant no staff privileges. The youth pages show an illustrative Saeed portrait and a visual copy of the supplied sample certificate design.

## Deploy the demo

1. Create a Supabase project for this app. Copy the TLS Session pooler URI from **Connect** and set it as `DATABASE_URL` in Render. The SQL migration and catalogue are applied by the seed command. Application tables are inaccessible to Supabase browser roles.
2. Import the repository into Render using the root `render.yaml`. Set the database URL, Render HTTPS origin and eventual Netlify HTTPS origin. Render builds the TypeScript and serves `/healthz`.
3. Connect Netlify to the same repository. Set its build variable `HALA_RENDER_ORIGIN` to the Render HTTPS origin. `netlify.toml` publishes `frontend/` and the build generates a same-origin `/api/v1/*` proxy so session cookies work with browser tracking prevention. Set Render's `FRONTEND_ORIGIN` to the resulting Netlify origin.
4. On the deployed site, verify mock sign-in, a volunteer submission, an order and the funding flow. Payment is simulated. Provider accounts and effective eligibility criteria must be configured and verified before a live pilot.

## Support and volunteer workflows

Funding checks compare self-reported project type, support need, business stage and UAE nationality against the four programme profiles from the supplied site. Location, budget and document readiness shape the preparation checklist. Selecting a recommendation opens a preparation page with a link to the provider. The match score measures alignment with those indicators. Each result has a rationale, provider link where available, and a next step. The workflow generates a checklist the user can copy. Support answers are used for the current interaction and are not stored by the API. Programme owners make official eligibility decisions.

Volunteer applications store email, phone, the preferred contact method and volunteer preferences. Under-18 applications require guardian details and stay pending until an authorised operator records approval after verifying consent. The database trigger prevents tasks being recorded for pending or declined applicants. Certificates require completed hours and retain the proposed stamp label. Guardian SMS, real UAE PASS, real payment and a staff login/approval UI are outside this demo; provision staff identity and operate guardian reviews before enrolling real volunteers. An offline form saves a local receipt and shows that status.

Orders use transactional stock updates, an idempotency key and a points ledger. AED 299 and up qualifies for free shipping, following the supplied checkout. Fresh items use the chilled Qafila even in a mixed order with a separate dry pickup. Qafila estimates use Dubai time. Personal endpoints are cookie-scoped, partner results mask guest names, and public impact results are aggregate. API checkout is enabled only in demo mode.

## Bot API

Bot calls use a Bearer BOT_API_KEY of at least 32 random characters and are limited to 120 requests per minute per IP. Admin link requests require a non-demo admin session cookie. Use Telegram chat IDs as decimal strings. The bot must confirm the shared contact belongs to the sender before forwarding its phone number. UAE phone numbers are normalized to E.164. Unknown chats return 404 NOT_LINKED. Errors use the keys error and code.

Set BOT_WEBHOOK_URL and BOT_WEBHOOK_KEY to enable outbound POSTs with the x-bot-key header. The body has event, data, and sent_at. The server sends order.created per linked producer with that seller's items and totals, and account.linked after an admin approves a request. Delivery retries persist across restarts. The receiver should deduplicate by event and the order or producer identifier. Keep the endpoint awake during the pilot. Weekly reports are requested from the Bot API by the bot.

Product images are stored in PostgreSQL. The public asset route returns the original JPEG or PNG with its corresponding Content-Type. Netlify proxies it under the frontend-compatible assets/tg-*.png path. For test orders, enable DEMO_MODE. They appear in the order list and are excluded from sales unless include_test=1.

The base URL will be `https://<preview-render-host>/api/v1/bot`. Send the developer the confirmed base URL, `BOT_API_KEY`, and `BOT_WEBHOOK_KEY` privately. Get `BOT_WEBHOOK_URL` from them. The developer should verify that the Telegram contact belongs to the sender before using its phone number. Webhook delivery can retry, so the receiver should deduplicate orders using `producer_id` and `order.id`.

These examples use Bash or Git Bash. Set `BASE` to the preview base URL, load `BOT_API_KEY` privately, and substitute your test IDs. The two admin commands use an existing admin session cookie. The project’s mock sign-in cannot create one, so admin session provisioning needs to be verified on the preview stack.

```bash
# Seller lookup
curl -sS -H "Authorization: Bearer $BOT_API_KEY" "$BASE/sellers/$CHAT"

# Link
curl -sS -H "Authorization: Bearer $BOT_API_KEY" -H 'Content-Type: application/json' \
  -d "{\"telegram_chat_id\":\"$CHAT\",\"phone\":\"+971501234567\",\"telegram_name\":\"Seller\",\"claimed_name\":\"Seller\"}" "$BASE/link"

# List pending requests as admin
curl -sS -b "hala_session=$ADMIN_SESSION" "$BASE/link-requests?status=pending"

# Approve as admin using an existing store
curl -sS -b "hala_session=$ADMIN_SESSION" -H 'Content-Type: application/json' \
  -d "{\"producer_id\":\"$PRODUCER\"}" "$BASE/link-requests/$REQUEST/approve"

# Unlink a disposable test account
curl -sS -H "Authorization: Bearer $BOT_API_KEY" -H 'Content-Type: application/json' \
  -d "{\"telegram_chat_id\":\"$CHAT\"}" "$BASE/unlink"

# List products
curl -sS -H "Authorization: Bearer $BOT_API_KEY" "$BASE/products?telegram_chat_id=$CHAT"

# Publish a product from a JSON file containing its image and approval
curl -sS -H "Authorization: Bearer $BOT_API_KEY" -H 'Content-Type: application/json' \
  --data-binary @product.json "$BASE/products"

# Update a product
curl -sS -X PATCH -H "Authorization: Bearer $BOT_API_KEY" -H 'Content-Type: application/json' \
  -d "{\"telegram_chat_id\":\"$CHAT\",\"price_aed\":25,\"stock\":10}" "$BASE/products/$PRODUCT"

# Sales
curl -sS -H "Authorization: Bearer $BOT_API_KEY" "$BASE/sales?telegram_chat_id=$CHAT&days=7"

# Waiting orders
curl -sS -H "Authorization: Bearer $BOT_API_KEY" "$BASE/orders?telegram_chat_id=$CHAT&status=waiting&days=30"

# Mark an order ready
curl -sS -H "Authorization: Bearer $BOT_API_KEY" -H 'Content-Type: application/json' \
  -d "{\"telegram_chat_id\":\"$CHAT\"}" "$BASE/orders/$ORDER/ready"

# Create a demo order
curl -sS -H "Authorization: Bearer $BOT_API_KEY" -H 'Content-Type: application/json' \
  -d "{\"telegram_chat_id\":\"$CHAT\"}" "$BASE/test-order"
```

For `product.json`, include `telegram_chat_id`, `name_ar`, `name_en`, `desc_ar`, `desc_en`, `category`, `price_aed`, `image`, and `approval`. Put the JPEG or PNG base64 in `image`, and include `text` and an ISO timestamp in `approval.approved_at`. To approve a request with a new store, use `{"create_store":{"name_ar":"متجر تجريبي","name_en":"Test Store","area":"Liwa"}}` in the approval command.

### Store workspace and Hala sales insights

Use a producer/family or maker role with a linked producer to open the workspace. It compares product order value (excluding delivery fees), order counts and units over two consecutive 28-day windows. Hala explains the measured change and avoids estimating a percentage when the earlier window is zero.

Demo accounts can manage only listings they create. Those listings appear in their own storefront session and cannot be changed or purchased by another account. The workspace uses aggregate demo transactions for the selected producer, and only shows actionable orders tied to its managed products. Archived listings remain in storage for order history. For a live store, provision a non-demo producer account and associate the organisation on the server.

## Real store setup

1. Install Node 20.19+ and configure a PostgreSQL database. From backend, run npm ci, copy .env.example to .env, and set DATABASE_URL and JWT_SECRET.
2. Run npm run build, npm test, npm run seed and npm start. Open http://localhost:3000. The site uses password accounts and needs no mail service.
3. To provision an administrator, put their email in ADMIN_EMAILS and privately set ADMIN_ACCOUNTS_PASSWORD before running npm run seed. Ordinary registration cannot claim a reserved admin or judge email. Existing passwordless users cannot sign in with a password until one is provisioned by the operator. Existing passwords are preserved on repeated seeds.
4. Register as a visitor and submit the seller form. Sign in as the administrator and review applications from the existing seller-applications page. Approved sellers can open their workspace and publish products. Real visitors can place cash orders with the Thursday Qafila.
5. For a separate preview, configure PUBLIC_BASE_URL and FRONTEND_ORIGIN on Render and HALA_RENDER_ORIGIN on Netlify. Keep BOT_API_KEY and webhook credentials private. DEMO_MODE controls the sample account dropdown, mock UAE PASS, and demo checkout.

| Variable | Purpose |
|---|---|
| ADMIN_EMAILS | Comma-separated emails reserved for seed-provisioned administrators |
| DEMO_ACCOUNTS_PASSWORD | Optional shared password for the five non-admin judge accounts. Set before running the seed script. |
| ADMIN_ACCOUNTS_PASSWORD | Separate private seed password for administrators, including the judge admin when judge seeding is enabled. |

### Telegram Start payload

An approved seller opens their dashboard, selects Link my Telegram, then presses Start in Telegram. The seller dashboard also shows the same six-digit code for manual entry. Codes expire in 15 minutes and can only be used once. The bot uses its verified Telegram sender identity for telegram_user_id and the private chat ID for chat_id. It sends the Start payload as the code. The old email-based start and verify endpoints have been removed. The phone-contact linking path remains available.

~~~bash
curl -sS "$BASE/link/code" -H "Authorization: Bearer $BOT_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"code":"012345","telegram_user_id":"12345678","chat_id":"12345678","telegram_name":"Umm Hamdan"}'
~~~

Here BASE is the server URL ending in /api/v1/bot. The response is linked with the producer ID and bilingual name, or bad_code. On success the server queues account.linked. The seller dashboard creates a code via POST /api/v1/seller/telegram-code and removes a link via DELETE /api/v1/seller/telegram-link.

For integration tests, set HALA_TEST_DATABASE_URL to a dedicated disposable database, then run npm test. The suite migrates that database and creates isolated fixtures.
