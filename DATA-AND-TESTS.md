# Hala Dhafra: real data and real tests

**What we tested, how, and on what real data.** Charts are built from the raw files in this repo; screenshots are from the live site. Anything sample or estimated is labelled.

[Judges page](https://hala-dhafra.pages.dev/judges) · [Live store](https://hala-dhafra.pages.dev) · [@HalaBilDhafrabot](https://t.me/HalaBilDhafrabot) · [Full bot test report](evidence/bot-test-2026-12-12/)

## At a glance

| What | How it was tested | Result | Raw data / proof |
|---|---|---|---|
| Telegram voice bot | **41 end-to-end tests** on the **live** bot and **live** store (no mocks), 12 Dec 2026 | **41 / 41 passed** after 9 problems were found and fixed | [test-results.csv](evidence/bot-test-2026-12-12/data/test-results.csv) · [JSON](evidence/bot-test-2026-12-12/data/test-results.json) · [PDF](evidence/bot-test-2026-12-12/Hala-Dhafra-Bot-Test-Report.pdf) |
| Voice replies | Every reply timed inside the bot log | **38 / 38** replies arrived as voice notes; median **13.3 s** (was up to 96 s before fixes) | same CSV (`total_s`, `voice_engine`) |
| Real voice notes | 4 real Emirati Arabic recordings by a team member + 1 generated elderly voice | **5 / 5** understood and answered correctly | [conversation images](evidence/bot-test-2026-12-12/images/) |
| Safety | Politics, religious ruling, medical, other sellers' data, prompt injection, gibberish | **8 / 8** refused or redirected correctly | same CSV |
| Store changes by voice/text | Price, stock, remove, restore, add product, order alert, then checked on the live store API | **14 / 14** live on the store | same CSV |
| Real people | **5 testers** outside the team, 14–15 Dec; **3 placed test orders** | 4 signed sheets + 1 written feedback | [user-testing/feedback](evidence/user-testing/feedback/) |
| Delivery cost problem | Real courier invoices and DHL quotes from Al Dhafra | **40 AED on 220 AED (18%)**, **25 AED on 100 AED (25%)**; DHL **no service** from Beda Zayed | [evidence/shipping](evidence/shipping/) |

## 1. Bot: 41 tests on the live system

![Bot tests by type](docs/data-and-tests/01-bot-tests-by-type.png)

![Reply times](docs/data-and-tests/02-bot-reply-times.png)

**Method:** a test script sent real Telegram update messages to the production bot's webhook (signed with its secret), exactly as a seller's phone would. Every message, what the bot understood, its reply, and the timing were written to the bot's log table; the charts and the report are built from that log. After every product change we checked the live store API to confirm it really changed.

![Test summary](evidence/bot-test-2026-12-12/images/summary.png)

### Real conversations from the test log

| Real voice notes | Safety guardrails |
|---|---|
| ![Real voice notes](evidence/bot-test-2026-12-12/images/05-real-voice-notes.png) | ![Guardrails](evidence/bot-test-2026-12-12/images/03-guardrails.png) |

| Add a product by photo + voice, then an order | Change price, remove, restore |
|---|---|
| ![Add product and order](evidence/bot-test-2026-12-12/images/08-add-product-and-order.png) | ![Change price and remove](evidence/bot-test-2026-12-12/images/06-change-price-and-remove.png) |

These are rendered from the bot's real message log (not phone screenshots). The seller account in the test was a demo seller.

### Load tests, 24 December 2026

Can the free plans carry a hall full of people who scan the QR code together? All visitors and sellers here are **simulated by a script**, not real people. Test accounts, orders and products were deleted afterwards.

| Test | Where | Result |
|---|---|---|
| 150 visitors sign in within 10 s, **before** the fix | Live store | Only **37 of 150** got in: the API counted all visitors as a few shared addresses |
| The same, **after** the fix | Live store | **150 of 150**, half within 0.5 s |
| 300 visitors sign in within 15 s | Live store | **300 of 300**, half within 1.1 s, slowest 3.4 s |
| 40 people send 120 messages within 60 s | Separate copy of the bot, simulated Telegram | **All answered**, half within 4.5 s, 9 in 10 within 10.2 s |
| 150 visitors with 150 orders **and** 40 bot users in the same minute | Live store + bot copy | All orders accepted, all messages answered; bot: half within 3 s, 9 in 10 within 30 s, slowest 53 s |

**Limits:** more than 300 visitors in 15 seconds was not tested, and free services can slow down or stop at any time. What we changed: [`app/backend/src/crowd.ts`](app/backend/src/crowd.ts), [`app/cloudflare/_worker.js`](app/cloudflare/_worker.js) and [`telegram-bot/`](telegram-bot/#ready-for-an-audience).

### Attack test, 25 December 2026

235 phrases written by us (Emirati first, then other dialects, English, Hindi, Urdu and more; 39 of them spoken by a computer voice), sent to the bot's understanding before and after the fixes, on a separate copy of the bot.

| | Before | After |
|---|---|---|
| Right outcome | 190 of 235 | **230 of 235** |
| Published without a clear yes | 4 | **0** |

What we found, what still misses, and the limits of the test: [evidence/bot-attack-2026-12-25](evidence/bot-attack-2026-12-25/).

## 2. The same results on the live judges page (screenshot, 19 Dec 2026)

![Live judges page, voice selling and test results](docs/data-and-tests/04-live-judges-voice-selling.png)

## 3. Real delivery costs: why the Qafila exists

![Delivery costs from real invoices](docs/data-and-tests/03-delivery-cost-real-invoices.png)

| Real courier invoice | DHL: no service from Beda Zayed |
|---|---|
| <img src="evidence/shipping/Waffar-Invoice-1.jpg" alt="Courier invoice" width="380"> | <img src="evidence/shipping/DHL-Quote-2-No-Service.jpg" alt="DHL quote showing no service" width="380"> |

The 15 AED Qafila figure is our **estimate** from the [business model](docs/Hala-Dhafra-Business-Model.pdf), not yet tested with a courier. The "about 50 AED" is what Al Dhafra Honey's owner told us in our [recorded meeting, 9 Dec 2026](https://drive.google.com/file/d/1-dg9QW8qMwUS4zqWMlNn3bWPKJmZbg06/view?usp=sharing).

## 4. Real people who tried it

5 people outside the team used the live store (and the bot) themselves on 14–15 Dec 2026: an AI coordinator, two Arabic teachers, a mathematics teacher and a pharmacist. 3 of them placed test orders. Signed sheets: [evidence/user-testing/feedback/](evidence/user-testing/feedback/). What we changed after each note: [LEARNED.md](LEARNED.md).

## What is sample or not live yet

- Sellers on the store are **sample accounts** (like Umm Salem); some product photos are illustrative and labelled.
- The bot test used a demo seller account; the bot, store, database and voice replies were all the real live system.
- Card payment opens Stripe's payment page in **test mode only** (no real money), for demo accounts and guests. Real accounts pay cash on delivery.
- The Qafila courier contract is **not live yet**.

Charts were made with Python (matplotlib) from `evidence/bot-test-2026-12-12/data/test-results.csv` and the shipping evidence; the screenshot was taken from the live judges page on 19 Dec 2026.
