# Judges guide · Hala Dhafra

**Team MK Impact** (Moaz Ibrahim & Kareem Bahgat, Al Falah Academy) · Tatweer Hackathon Edition 2 · Track 2: Community

A one-page guide to checking our work in a few minutes. Web version with one-click accounts: **https://hala-dhafra.pages.dev/judges**

**Presentation (8 slides):** [web](https://hala-dhafra.pages.dev/deck) · [PDF](deck/Hala-Dhafra-Presentation.pdf) · [Arabic](https://hala-dhafra.pages.dev/deck-ar) · [Arabic PDF](deck/Hala-Dhafra-Presentation-AR.pdf)

## The honest status

| ✅ Real and working | 🟡 Sample or simulated | ❌ Not live yet |
|---|---|---|
| Live store: accounts, seller approval, products, orders, Arabic and English | Sellers are sample accounts (e.g. Umm Salem) | Real-money card payment (real accounts pay cash on delivery) |
| Telegram voice bot: photo + voice note → listing in Arabic and English → seller approves → live on the store | Some product photos are illustrative and labelled | Qafila courier contract |
| Bot replies by voice; 41 of 41 end-to-end tests passing | Points and the membership card are a demo; card payment opens Stripe's page in test mode, for demo accounts and guests | Real producers selling (next step) |
| 5 real testers (4 signed sheets, 1 written feedback); signed partner (Arabiers Holidays); Al Dhafra Honey agreed to partner in a recorded meeting | | |

## What improved since 19 December

Live and checked on 22–24 December 2026: **card payment with Stripe** in test mode (the server confirms with Stripe before an order is paid; a full test payment came back as paid), a **"Payment received" screen**, **Ask Hala** answering every part of a question with real products and prices, a **faster first reply** (the API is kept awake), an **"Order again"** button, a **real printable QR code for every store**, and **better product photos** (the bot offers the product on an Al Dhafra backdrop; the seller chooses, and the product is never redrawn), and **ready for a crowd** ([load tests](DATA-AND-TESTS.md#load-tests-24-december-2026) with simulated visitors). On 25 December we **attacked our own bot** with 235 phrases in many dialects and languages: [190 right before the fixes, 230 after](evidence/bot-attack-2026-12-25/). Details in the [README](README.md#-what-improved-since-19-december).

## Check it in 3 minutes

| Minute | Do this | You should see |
|---|---|---|
| 0 | Watch the [final video (2:49)](https://youtu.be/5WeMwZQI-U8) | The full story of Hala Dhafra |
| 1 | Watch the [demo video (1:51)](https://youtu.be/TpJrsq1IEYg) | Umm Salem sends one voice note and her listing goes live |
| 2 | Open the [judges page](https://hala-dhafra.pages.dev/judges) and enter as a [seller](https://hala-dhafra.pages.dev/?demo=family) or [visitor](https://hala-dhafra.pages.dev/?demo=visitor) | The real store; no password needed |
| 3 | Open [@HalaBilDhafrabot](https://t.me/HalaBilDhafrabot) on Telegram and send a product photo and a voice note | A draft listing read back to you by voice; it goes live only when you approve |

## Where each claim is proven

All tests and real data with charts: **[DATA-AND-TESTS.md](DATA-AND-TESTS.md)**.

| Claim | Proof |
|---|---|
| Signed partner: Arabiers Holidays | [partnership-proof/](partnership-proof/) |
| Partner in Al Dhafra: Al Dhafra Honey (agreed in a recorded meeting, 9 Dec 2026) | 🎥 [recording of the meeting](https://drive.google.com/file/d/1-dg9QW8qMwUS4zqWMlNn3bWPKJmZbg06/view?usp=sharing) |
| The bot works end to end (41/41, median reply 13.3 s) | [Bot test report](evidence/bot-test-2026-12-12/) |
| 5 real people tried it | [Signed sheets and feedback](evidence/user-testing/feedback/) |
| Delivery from Al Dhafra is costly or not offered | [Courier invoices and DHL quote](evidence/shipping/) |
| We changed things after feedback | [LEARNED.md](LEARNED.md) |
| We contacted 12 Al Dhafra organisations | [Evidence Pack, section 5](evidence/Hala-Dhafra-Evidence-Pack.pdf) |

## How it works: data flow

```mermaid
flowchart LR
    S[👵 Seller on Telegram<br/>photo + voice note] -->|webhook| B[🤖 Bot<br/>telegram-bot/index.ts<br/>Supabase Edge Function]
    B -->|voice + photo| G[🧠 Google Gemini<br/>brain.ts: understand, draft listing,<br/>read the seller's yes/no]
    G -->|draft| B
    B -->|voice note reply<br/>gemini.ts: text-to-speech| S
    B -->|approved listing<br/>Bot API with key| API[🛒 Store backend<br/>app/backend/src/bot-api.ts<br/>Express + TypeScript on Render]
    API --> DB[(PostgreSQL)]
    V[👤 Visitor on the website<br/>app/frontend] -->|browse, order| API
    API -->|order.created<br/>bot-outbox.ts| B
    B -->|"New order" as a voice note| S
```

**How the data is structured** (main tables, `app/backend/db/migrations/` and `telegram-bot/migrations/`):

| Area | Tables | What they hold |
|---|---|---|
| Sellers and products | `producers`, `products`, `product_approvals` | each family's store page and story; products in Arabic and English; who approved each product and when |
| Orders and delivery | `orders`, `order_events`, `qafila_runs`, `qafila_run_orders` | orders and their status; which Thursday Qafila carries them |
| Visitors | `users`, `profiles`, `points_ledger`, `bookings` | accounts, points earned and spent, visit bookings |
| Youth and partners | `youth_applications`, `youth_tasks`, `partners` | youth helpers and their tasks; partner companies and their share |
| Telegram bot | `telegram_links`, `telegram_drafts`, `telegram_outbox`, `telegram_log` | which chat is which seller; each draft listing with the seller's **spoken approval** (text + voice file id + time); every bot message, for the test report |
| Tester feedback | `tester_feedback` | feedback left on the judges page |

## Technical notes: how the code works and how to run it

- **Store** (`app/`): a plain HTML/CSS/JavaScript frontend (`app/frontend/`) talks to an Express + TypeScript API (`app/backend/src/`). `commerce.ts` handles cart, orders and the Qafila; `seller.ts` the seller dashboard; `bot-api.ts` the API the Telegram bot uses (key-protected; the store stays the owner of the data); `bot-outbox.ts` sends new orders to the bot.
- **Telegram bot** (`telegram-bot/`): `index.ts` receives Telegram messages and runs the flows (link account, add product, change product, orders, reports); `brain.ts` asks Gemini to understand the seller and draft the listing as JSON; `gemini.ts` calls the models and turns every reply into a voice note, falling back to the next voice engine if one fails.
- **Run the tests** (Node 20+): `cd app/backend && npm ci --include=dev && npm test` → 11 tests pass, 1 is skipped (it needs a live database).
- **Run the whole store on your computer**: `cd app/backend && npm run local`, then open http://localhost:3000. It starts its own PostgreSQL database, fills it with the demo sellers and products, and needs no keys.
- **The bot** runs only on our server (it needs a Telegram token and a Gemini key, which are not in the repository). Try it live: [@HalaBilDhafrabot](https://t.me/HalaBilDhafrabot), or read the [41-test report](evidence/bot-test-2026-12-12/).

## What is new in the code, and where to see it

| What is new | Where |
|---|---|
| A product goes live only after the seller **says yes by voice**; the words heard, the voice file and the time are stored with the product | `telegram-bot/index.ts` (`publish`, around line 262) and `interpretReply` in `telegram-bot/brain.ts` |
| Every bot answer is a **voice note** in a warm Emirati voice, with automatic fallback to another voice engine | `speak` in `telegram-bot/gemini.ts` (around line 170) |
| The bot **follows the seller's language** (Arabic or English) for voice, caption and buttons | `detectLang` and `setLang` in `telegram-bot/index.ts` (around line 56), migration `telegram-bot/migrations/013_reply_language.sql` |
| New orders reach the seller as a **voice note**, not a dashboard they must check | `app/backend/src/bot-outbox.ts` |
| Weekly **Qafila** grouping of orders from many homes | `qafila_runs` tables and `app/backend/src/commerce.ts` |

## Hardware

Hala Dhafra is software only: there is no device. The working proof is the live store, the live bot and the [demo video](https://youtu.be/TpJrsq1IEYg).

## Known limits (we would rather you hear them from us)

- No real producer has listed products yet; Al Dhafra Honey is the next step.
- The Qafila price in the store (12 AED dry, 18 AED chilled, about 15 AED on average) is an estimate; no courier has signed.
- The Al Dhafra Youth Council is interested but has not signed anything.
