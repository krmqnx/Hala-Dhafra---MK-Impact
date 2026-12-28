<div align="center">

<img src="assets/hala-dhafra-logo.png" alt="Hala Dhafra logo" width="420">

# Hala Dhafra · هلا ظفرة

### Turning seasonal sales into year-round income for Al Dhafra's small producers

Elderly sellers and home producers list products **by sending a voice note on Telegram**. Young people from Al Dhafra help them, and a weekly **Qafila** makes delivery from the region affordable.

Team **MK Impact** · Moaz Ibrahim & Kareem Bahgat · Al Falah Academy<br>
Tatweer Hackathon Edition 2 (2026) · **Track 2: Community**

[![Presentation](https://img.shields.io/badge/🎞️_Presentation-8_slides-d9932b)](https://hala-dhafra.pages.dev/deck)
[![Judges page](https://img.shields.io/badge/▶_Judges_page-3_minutes-0b6e8a)](https://hala-dhafra.pages.dev/judges)
[![Live store](https://img.shields.io/badge/Live_store-open-2fb39b)](https://hala-dhafra.pages.dev)
[![Final video](https://img.shields.io/badge/🎬_Final_video-watch-c4302b)](https://youtu.be/5WeMwZQI-U8)
[![Demo video](https://img.shields.io/badge/▶_Demo_video-1:51-c4302b)](https://youtu.be/TpJrsq1IEYg)
[![Telegram bot](https://img.shields.io/badge/Telegram_bot-@HalaBilDhafrabot-26A5E4)](https://t.me/HalaBilDhafrabot)
[![Bot tests](https://img.shields.io/badge/Bot_tests-41%2F41_passing-16825d)](evidence/bot-test-2026-12-12/)
[![Data and tests](https://img.shields.io/badge/📊_Real_data_%26_tests-live_bot_·_real_invoices-0f3d5c)](DATA-AND-TESTS.md)
[![Testers](https://img.shields.io/badge/Real_testers-5-E9A23B)](#-real-people-who-tested-it)

> **Note (19 Dec 2026):** the live store moved from `hala-dhafra-store.netlify.app` to **https://hala-dhafra.pages.dev** after our free Netlify credits ran out. Same code, same backend and data. Signed tester sheets and earlier PDFs show the old address because that is where testers tried it at the time.

</div>

> ## 🏁 Final result (26 December 2026) — project closed
> - **Top 10 finalist** in Track 2: Community, out of around 1,000 participants. We pitched live in Mezaira'a, Liwa on 26 December 2026.
> - The organisers told us Hala Dhafra had the **highest score in the judging round after the 19 December submission**. In the live final we did not place in the top 3 (1st Silah, 2nd Dhafra 365, 3rd Moreeb Shots). We received a **1,000 AED** award.
> - **Judges' feedback** (Abu Dhabi University): the pitch and product were strong; what was missing was a clearer picture of **impact, business model and sustainability**, and our features for **People of Determination** were left out of the pitch.
> - **In the media:** Abu Dhabi TV filmed the final, and our pitch (in Arabic, the Umm Salem voice-note moment) is in their report: [watch on TikTok @abudhabitv](https://vt.tiktok.com/ZStjPE3Wq/).
>
>   ![Hala Dhafra pitch in Abu Dhabi TV's report](docs/media/abu-dhabi-tv-pitch.jpg)
>
> - **Status:** the hackathon is over and this project is **closed**. The repository stays public as a record of what we built. The live store, bot and backend may be switched off at any time.
>
> Thank you to the Ruler's Representative Court – Al Dhafra Region, the Tatweer Hackathon team, the judges, our partner Arabiers Holidays, Fatima Al Mansouri (Al Dhafra Youth Council), and everyone who tested Hala Dhafra.

> **Honest status:** a student hackathon project. The store, the seller accounts, orders and the Telegram voice bot **really work**; the sellers you see are **sample accounts** (like Umm Salem). Card payment opens Stripe's payment page in **test mode only** (no real money) for demo accounts and guests; real accounts pay cash on delivery. The Qafila courier contract is not live yet.

### The problem

**When the visitor leaves Al Dhafra, the sale ends.** Elderly sellers and home producers sell well for a few days at the festival booth, then have no easy way to keep selling.

- **No way to keep selling:** no online store, and apps or social media are too hard for an elderly seller.
- **Delivery from the region is costly or missing:** a courier charged **40 AED on a 220 AED order (18%)**; DHL offered **no service** from Beda Zayed ([evidence](evidence/shipping/)).
- **The visitors are there:** hundreds of thousands visit Al Dhafra every year, and tour groups come every week from September to April.

## 🎯 Judges: start here (3 minutes)

| | |
|---|---|
| 🎞️ **Presentation (8 slides)** | [Interactive deck](https://hala-dhafra.pages.dev/deck) (use → keys, click the cards; العربية button inside) · [PDF](deck/Hala-Dhafra-Presentation.pdf) · [Arabic PDF](deck/Hala-Dhafra-Presentation-AR.pdf) · [HTML source](deck/index.html) |
| 🎬 **Final video** | [Hala Dhafra final video, 2:49](https://youtu.be/5WeMwZQI-U8) |
| ▶ **Watch it working** | [Demo video, 1:51](https://youtu.be/TpJrsq1IEYg): Umm Salem sends one voice note and her listing goes live |
| 🧭 **Guided demo page** | [hala-dhafra.pages.dev/judges](https://hala-dhafra.pages.dev/judges): one-click accounts, tour, bot, test results |
| 🤖 **Try selling by voice** | [@HalaBilDhafrabot](https://t.me/HalaBilDhafrabot): send a product photo and a voice note |
| 🛒 **Live store** | [hala-dhafra.pages.dev](https://hala-dhafra.pages.dev) · one click as [seller](https://hala-dhafra.pages.dev/?demo=family) or [visitor](https://hala-dhafra.pages.dev/?demo=visitor) |
| 🤝 **Partnership proof** | [partnership-proof/](partnership-proof/): signed letter from **Arabiers Holidays**, a tour operator running trips to Liwa and Al Dhafra, and the 🎥 [recording of the meeting](https://drive.google.com/file/d/1-dg9QW8qMwUS4zqWMlNn3bWPKJmZbg06/view?usp=sharing) where **Al Dhafra Honey**, a producer in Al Dhafra, agreed to partner with us |
| 🔍 **What already exists** | [4 existing solutions and what is new in Hala Dhafra](#-existing-solutions-and-what-is-new) |
| 📄 **All evidence in one PDF** | [Hala-Dhafra-Evidence-Pack.pdf](evidence/Hala-Dhafra-Evidence-Pack.pdf) (19 pages) |
| 🧑‍⚖️ **Judges guide** | [JUDGES.md](JUDGES.md): what to check, what is real, what is sample |
| 📊 **Real data & tests (with charts)** | [DATA-AND-TESTS.md](DATA-AND-TESTS.md): every test on the live system, real delivery invoices, real conversations, and what is sample |
| 🧪 **Bot test report** | [41 of 41 tests passing, median reply 13.3 s](evidence/bot-test-2026-12-12/) |
| 🧠 **What we learned** | [LEARNED.md](LEARNED.md): every tester's and partner's note, and what we changed |
| 🤖 **AI tools we used** | [docs/AI-TOOLS.md](docs/AI-TOOLS.md) |

[![Watch the demo on YouTube](docs/media/video-thumbnail.jpg)](https://youtu.be/TpJrsq1IEYg)

### 📊 Tested on the live system, with real data

![41 bot tests on the live bot and store](docs/data-and-tests/01-bot-tests-by-type.png)

![Delivery costs from real invoices](docs/data-and-tests/03-delivery-cost-real-invoices.png)

More charts, real conversations and screenshots: **[DATA-AND-TESTS.md](DATA-AND-TESTS.md)**.

| Home | Shop: QR story store |
|---|---|
| ![Home page](docs/screenshots/01-home.png) | ![Shop](docs/screenshots/02-shop.png) |

## 🆕 What improved since 19 December

Everything below is live on [hala-dhafra.pages.dev](https://hala-dhafra.pages.dev) and was checked on the live system on 22–24 December 2026, except the bot attack test of 25 December, which ran on a separate copy of the bot.

| What | Why it matters | How to see it |
|---|---|---|
| **Card payment with Stripe** (test mode, no real money) | A visitor can pay by card on Stripe's own payment page. Our server asks Stripe before it marks an order paid, and we never see card numbers. A full test payment came back as paid. | [Store as visitor](https://hala-dhafra.pages.dev/?demo=visitor) → add a product → card → Stripe test card `4242 4242 4242 4242` |
| **"Payment received" screen** | After Stripe confirms, a Qafila van drives in and shows the order number, so the buyer knows the payment went through. | Same test as above |
| **Ask Hala answers the whole question** | A question like "Do you have honey, and how does delivery work?" now gets the matching products with prices *and* the delivery answer. If the AI service is down, it still answers from the store's own data. | Ask Hala button on any page |
| **Faster first reply** | The free API server used to sleep, so the first answer took about a minute. A job in our database now visits it every 5 minutes to keep it awake; a GitHub workflow is the backup. | [scheduled jobs](telegram-bot/migrations/015_scheduled_jobs.sql) · [keep-warm workflow](.github/workflows/keep-warm.yml) |
| **Ready for a crowd** | Many people can scan the QR code at the same moment, on free plans. Load tests on 24 December with **simulated** visitors: 300 of 300 signed in to the live store within a 15-second rush (slowest 3.4 s), and 40 simulated people sent 120 messages to a separate copy of the bot in one minute, all answered (9 in 10 within 10.2 s). | [Load tests](DATA-AND-TESTS.md#load-tests-24-december-2026) |
| **We attacked our own bot** | People do not speak like a script. We sent 235 phrases we wrote ourselves, Emirati first, then other dialects, English, Hindi, Urdu and more, before and after our fixes: **190 → 230 right**, and products published without a clear yes went from **4 to 0**. | [Attack test](evidence/bot-attack-2026-12-25/) |
| **"Order again"** | A visitor can repeat a past order in one tap; products no longer sold are skipped. | My orders |
| **A real QR code for every seller** | Every seller, sample or real, gets their own QR code automatically, as soon as they have a product in the store. It is shown on their store page and in their dashboard, with a label to print and stick on a jar, a box or the stall. Scanning it opens that seller's store, so a visitor can order again from home. | Any store page (`#producer-…`), or the seller dashboard |
| **Better product photos, still real** | When a seller sends a product photo, the bot also offers the same product cut out and placed on an Al Dhafra dunes backdrop. The seller picks that one or keeps their own; the product itself is never redrawn. Tested in Telegram from draft to store. | [@HalaBilDhafrabot](https://t.me/HalaBilDhafrabot): send a product photo |
| **Clearer numbers** | The Qafila price is stated the same way everywhere: 12 AED for dry goods, 18 AED for chilled food (about 15 AED on average), free above 299 AED. The operator's 8% is its share of the 15% commission. | [Business model](#-business-model) |
| **Order alerts spoken to the seller** | When a visitor orders on the website, the seller hears it as a voice message in Telegram, so a seller who does not read much still knows at once. | Order as a visitor, with the demo seller open in Telegram |
| **Faster, steadier bot** | A fast model answers first and a bigger one joins only if needed; a stuck AI request no longer blocks the reply, and the backup voice starts about 3 seconds sooner. | [@HalaBilDhafrabot](https://t.me/HalaBilDhafrabot) |
| **Hotel pick-up with a map** | A visitor staying in a hotel can choose it and see the pick-up place on a map; chilled-only carts skip this step. | Checkout in the [store](https://hala-dhafra.pages.dev/?demo=visitor) |
| **One QR code for everything** | A single page behind the booth QR code opens the bot, the store, the video and the judges' guide, in English and Arabic. | [hala-dhafra.pages.dev/try](https://hala-dhafra.pages.dev/try) |
| **Written feedback from Al Dhafra** | Fatima Al Mansouri sent written feedback on 23 December and agreed that we publish it: *"A positive and innovative idea with important social and economic value… One of its strongest points is involving Al Dhafra's youth as an active link… Using voice messages reflects a real understanding of the target groups' needs."* | [Full text in Arabic](partnership-proof/fatima-al-mansouri-feedback.md) |
| **Livelier booth page** | The /try page now has light motion: the Qafila drives in, a typed line, a voice wave on the seller card, numbers that count up (85% to the family, 41/41 bot tests), and on phones a "Try selling by voice" button that stays at the bottom. Anyone who turns motion off on their phone sees it still. | [hala-dhafra.pages.dev/try](https://hala-dhafra.pages.dev/try) |
| **Ready for Al Dhafra families at the final** | A roll-up banner (85×205 cm) with the same QR code, and a one-page consent form so families who try the platform at the final can agree to photos, video and use of their feedback before we record anything. | At the final |
| **Evidence Pack updated** | Sections 1–8 are as submitted on 19 December; the new section 9, "What changed after 19 December", lists every change in English and Arabic, with screenshots, the /try page, Fatima Al Mansouri's feedback, and QR codes for the meeting recordings and demo video. Al Dhafra Honey is shown as "agreed, not signed yet". | [Hala-Dhafra-Evidence-Pack.pdf](evidence/Hala-Dhafra-Evidence-Pack.pdf) |

## 🏅 Where to find each scoring criterion

Final round, Saturday 26 December 2026 (out of 100).

| Criterion | Where to look |
|---|---|
| **Working product shown** (25) | [Judges page](https://hala-dhafra.pages.dev/judges) · [live store](https://hala-dhafra.pages.dev) · [@HalaBilDhafrabot](https://t.me/HalaBilDhafrabot) · [demo video](https://youtu.be/TpJrsq1IEYg) · [bot test: 41/41](evidence/bot-test-2026-12-12/) · [real data and tests, with charts](DATA-AND-TESTS.md) |
| **Evidence and progress**, including what improved since 19 December (20) | [What improved since 19 December](#-what-improved-since-19-december) · [testers and signed sheets](#-real-people-who-tested-it) · [LEARNED.md](LEARNED.md): every note and what we did · [partnership-proof/](partnership-proof/): signed letter from Arabiers Holidays, the recorded meeting where Al Dhafra Honey agreed to partner (the Youth Council emails are outreach only, not a partnership) |
| **Problem and fit** (15) | [The problem, with numbers](#-the-problem) · [shipping invoices and quotes](evidence/shipping/) · [existing solutions and what is new](#-existing-solutions-and-what-is-new) |
| **The pitch** (15) | [Presentation](https://hala-dhafra.pages.dev/deck) · [final video, 2:49](https://youtu.be/5WeMwZQI-U8) |
| **Feasibility and impact** (15) | [Feasibility and deployment](#%EF%B8%8F-feasibility-and-deployment) · [business model](#-business-model) · [testable claims](#-impact-and-testable-claims) |
| **Questions and answers** (10) | [JUDGES.md](JUDGES.md): what works, what is a sample, and what is not built yet |

## 🆕 Changes since Milestone 3

What we changed after the Milestone 3 check-in (15 December 2026):

- **Partners:** Al Dhafra Honey, a local Al Dhafra producer, added as a partner, with the recording of the 9 Dec meeting where the owner agreed. Al Dhafra Youth Council status corrected to "interested, no formal agreement", with the email correspondence in [partnership-proof/](partnership-proof/). Evidence Pack PDF updated.
- **What we learned:** new [LEARNED.md](LEARNED.md): every tester's and partner's note next to what we did, including what is still open.
- **Business model:** written answer to a tester's question: the platform pays for visitor points from its 15% commission; the seller keeps the full 85%.
- **Bot:** fixed the "published" message sometimes being sent twice.
- **For judges:** [JUDGES.md](JUDGES.md), and a README rewritten around the main problem with numbers, the real existing solutions, testable claims, feasibility and scalability. The judges page now shows Al Dhafra Honey as a local producer partner.
- **Final material:** an 8-slide presentation in English and Arabic ([interactive](https://hala-dhafra.pages.dev/deck) · [PDF](deck/Hala-Dhafra-Presentation.pdf)) and the [final video](https://youtu.be/5WeMwZQI-U8).

## Contents

[What improved since 19 December](#-what-improved-since-19-december) · [Changes since Milestone 3](#-changes-since-milestone-3) · [Scoring guide](#-where-to-find-each-scoring-criterion) · [Problem](#-the-problem) · [What already exists](#-existing-solutions-and-what-is-new) · [What we learned](#-what-we-learned) · [Solution](#-the-solution) · [Features](#-features) · [Testable claims](#-impact-and-testable-claims) · [Testers](#-real-people-who-tested-it) · [Feasibility](#%EF%B8%8F-feasibility-and-deployment) · [Scalability](#-scalability) · [How to verify](#%EF%B8%8F-how-to-run-or-verify-it) · [More ideas](#-more-ideas-planned-not-built-yet) · [Business model](#-business-model) · [Partners](#-partners--outreach) · [Evidence](#-evidence) · [Roadmap](#%EF%B8%8F-roadmap) · [Repository](#-repository-structure)

---

## 📍 The Problem

**Main problem:** Al Dhafra's elderly sellers, productive families and artisans can only sell while the visitor is standing in front of them. When the visitor goes home, the sale and the connection end, so their income lasts a few days a year.

**Why it happens:**

| | What we found | Source |
|---|---|---|
| 1. **No way to keep selling** | Most of these producers have no online store, and running an app or social media is too hard, especially for elderly sellers | Our own observation, still to be confirmed with more producers |
| 2. **Delivery from the region is costly or missing** | A courier charged **40 AED delivery on 220 AED of goods (18%)** and **25 AED on 100 AED (25%)**; DHL showed **no service** from Beda Zayed; Al Dhafra Honey's owner said delivery can cost him **about 50 AED**, more for chilled food | [Invoices and quotes](evidence/shipping/), [video meeting 9 Dec 2026](https://drive.google.com/file/d/1-dg9QW8qMwUS4zqWMlNn3bWPKJmZbg06/view?usp=sharing) |
| 3. **The visitors are already there** | **Hundreds of thousands** of people visit Al Dhafra every year, and tour groups arrive **every week from September to April**, not only at festivals | Tatweer challenge brief; Arabiers Holidays |

**Who and where:** elderly sellers, productive families and artisans who sell dates, food and crafts in Liwa, Madinat Zayed, Ghayathi, Ruwais and Mirfa.

> **Our idea in one line:** a seller sends **one voice note** and the product is online, so the visitor can keep buying all year, and the weekly **Qafila** makes delivery from Al Dhafra affordable.

---

## 💡 The Solution

**Hala Dhafra** is an AI-powered platform that keeps visitors connected to Al Dhafra's producers all year long, **without the producer needing to learn any new technology**. Sellers work through a Telegram bot by voice note, young people from Al Dhafra act as the link, and a weekly consolidated delivery ("Qafila") makes small orders affordable.

```mermaid
flowchart LR
    S[🌴 Producer sends photo + voice note<br/>on Telegram] --> A[🤖 AI agent drafts listing<br/>and reads it back by voice]
    A --> P[✅ Producer approves by voice]
    P --> M[🛒 Product live on Hala Dhafra]
    M --> V[👤 Visitor buys, earns points]
    V --> Q[🚚 Qafila ships every Thursday]
    V -.->|Reorders all year| M
```

---

## 🧩 Features

### 1. Shop + QR Story Store
- Every producer has a store page with their story and a **welcome in their own voice and dialect**.
- Each booth, farm or product label has a QR code that opens the store, so visitors can reorder after the festival.
- Seasonal and chilled products are clearly tagged.
- **Next:** a short video of each seller telling their story, plus photos of them at work.

### 2. Sell on Telegram (AI seller agent)
- The producer sends a **photo and a voice note** to our Telegram bot [@HalaBilDhafrabot](https://t.me/HalaBilDhafrabot).
- The agent reads the photo, transcribes the Emirati-dialect voice note, drafts the listing (title, description, story, price check against similar products) in Arabic and English, then **reads a summary back by voice**.
- Nothing is published without the seller's approval ("إيه، انشره" is understood as yes, and the approval is logged).
- Every store has its own QR code, on its page and in the seller's dashboard, with a label ready to print.

### 3. Forsatak (فرصتك) – funding guide
- The assistant matches each seller's profile to real government support programmes and offers a youth helper to apply.

### 4. My Card – Dhafra membership card
- A digital membership card (Apple Wallet style) with name, tier and points.
- **5 points per AED** spent with participating producers, shops and hotels in Al Dhafra.
- **Return Ticket:** points ×3 if the visitor comes back within 90 days.
- Visitors can **donate points** to the Al Dhafra Youth Fund.
- **«وحشتنا» (We miss you) box:** a re-engagement offer for visitors who have not ordered for a while.
- Points are spent **only inside Al Dhafra**, so visitor spending stays in the region.
- A special card edition for Tal Moreeb (Liwa) visitors.

### 5. Qafila (القافلة) – consolidated delivery
- Orders from many homes are collected at one point in Al Dhafra and shipped together **every Thursday** to Abu Dhabi and Dubai.
- Average delivery cost for the buyer: **about 15 AED** per order (12 AED dry, 18 AED chilled; our estimate), much lower than single-parcel courier prices from the region.
- A countdown shows the next Qafila. Planned: a chilled vehicle for food (not running yet).
- Delivery itself will be done by a licensed courier partner (not signed yet; a letter-of-interest form is ready).

### 6. Monthly Household Basket
- A recurring basket: the customer picks **any products and quantities** from Al Dhafra producers.
- **Free delivery above 299 AED**, priority on seasonal products.
- **AI forecasts next month's orders**, so families know how much to prepare.

### 7. Experiences & Stays
- Visits to farms, family kitchens and artisan studios (for example home lunches, farm visits and Sadu weaving sessions), hosted by local families and guided by Dhafra youth.
- Hotels and resorts in Al Dhafra are listed so they receive bookings, and partner companies earn a share of the sales they bring.

### 8. Dhafra Youth (شباب الظفرة)
- Young people from Al Dhafra are the **link** between producers, visitors, hotels and companies: they collect orders for Qafila, help elderly sellers with photos and listings, and organise visits.
- They earn a share of sales and are supported by the Youth Fund.
- Youth aged 18+ earn per order and per experience; under-18s (with guardian consent) earn volunteer hours and a certificate instead.

### 9. Impact dashboard
- Anonymised numbers: income generated, off-season orders, reorders and shipping savings.

### 10. Ask Hala AI (AI agent for the whole site)
- An agentic AI assistant ("Ask Hala AI" button) on every page of the store: it knows which page you are on and can open the right page, the visit planner or the funding guide for you; it answers buyers' questions, plans an Al Dhafra visit around the hosts' hours and the visitor's budget, suggests products and experiences, and guides sellers to the right support programmes.

## ✅ Impact and testable claims

Each claim can be checked with the link next to it.

| Claim | How to check it |
|---|---|
| A seller can list a product with **one voice note and a photo**, no typing, and it goes live on the store after they approve | [Demo video](https://youtu.be/TpJrsq1IEYg) · try [@HalaBilDhafrabot](https://t.me/HalaBilDhafrabot) |
| The Telegram bot passed **41 of 41** end-to-end tests on the live bot and store; median reply **13.3 s**, 90% under 18.4 s, every reply as a voice note | [Bot test report](evidence/bot-test-2026-12-12/) |
| Single-parcel delivery from Al Dhafra is expensive or not offered: a real courier invoice charged **40 AED delivery on 220 AED of goods** (and 25 AED on 100 AED); DHL showed **no service** from Beda Zayed | [Shipping evidence](evidence/shipping/) |
| The Qafila brings delivery to **about 15 AED per order** by collecting orders weekly | Business model in [docs/Hala-Dhafra-Business-Model.pdf](docs/Hala-Dhafra-Business-Model.pdf) (estimate, not yet tested with a courier) |
| **85%** of every sale goes to the Al Dhafra producer or host family | [Business model](#-business-model); the bot's `/report` shows the seller's 85% share |
| Real people could use it: **5 testers**, 3 placed test orders | [Testers](#-real-people-who-tested-it) |

## 🧪 Real people who tested it

Milestone 3, 14–15 December 2026. Every tester agreed to their name and signed sheet being published. Files: [evidence/user-testing/feedback/](evidence/user-testing/feedback/).

| Tester | How | What they tried | What they said | Signed sheet |
|---|---|---|---|---|
| AI Coordinator, Al Falah Academy | Live link on her phone | Website + voice selling | "Selling by voice through Telegram is what I liked most." | [Written feedback (PDF)](evidence/user-testing/feedback/Feedback-AI-Coordinator.pdf) |
| Khaled Mostafa, Arabic teacher | Live link | Browsed products, placed a test order | "Ease of the website." | [PDF](evidence/user-testing/feedback/Tester-Arabic-Teacher-1-signed.pdf) |
| Maha Fathy, Arabic teacher | Live link | Browsed the website and products | — | [PDF](evidence/user-testing/feedback/Tester-Arabic-Teacher-2-signed.pdf) |
| Aya, Mathematics teacher | Video call | Browsed products, placed a test order | "User-friendly interface, well-organized layout, and innovative use of technology." | [PDF](evidence/user-testing/feedback/Tester-Mathematics-Teacher-signed.pdf) |
| Neama Atta, Pharmacist | Video call (Google Meet) | Browsed products, placed a test order | Suggestions on the sheet | [PDF](evidence/user-testing/feedback/Tester-Pharmacist-signed.pdf) |

## 📚 What we learned

The full list, with what we changed for each lesson: **[LEARNED.md](LEARNED.md)**.

- **Our AI coordinator:** voice selling is the strongest part, so it now leads; get real families to try it; label illustrative photos; explain who pays for points and who runs the platform.
- **Testers:** buyers find the store easy; the seller side is what we must prove with real producers.
- **Arabiers Holidays:** visitors come every week for eight months, not only at festivals.
- **Al Dhafra Honey:** delivery can cost him about 50 AED; he called the Qafila idea very good.
- **Our bot tests:** replies went from up to 96 s to a median of 13.3 s.

## 🛠️ Feasibility and deployment

- **Already running:** store on Cloudflare Pages, backend on Render with a PostgreSQL database, Telegram bot on Supabase Edge Functions with Google Gemini, all on free or low-cost tiers.
- **What sellers need:** only Telegram on their phone, and a voice note in their own dialect. No forms, no typing, no app to learn.
- **Who runs it:** an operator (a local government entity or social enterprise) keeps 8% of each sale (its share of the 15% platform commission) to cover hosting, payments and support; Dhafra youth help sellers with photos and Qafila collection.
- **Known limits:** sellers in the demo are sample accounts; card payment is in Stripe test mode for demo accounts and guests only (no real money), and real accounts pay cash on delivery; the Qafila courier contract is not live yet.

## 📈 Scalability

- New sellers join through the same bot, with no setup cost per seller.
- The model (voice listing + youth helpers + weekly consolidated delivery) can be copied to other remote areas with seasonal visitors, for example Hatta, the East Coast or Al Ain's oases.
- The store and bot already work in Arabic and English, so the same platform can serve visitors from abroad.

## ▶️ How to run or verify it

1. Open the **judges page**: https://hala-dhafra.pages.dev/judges (no password).
2. Enter as a seller or a buyer with one click: [seller](https://hala-dhafra.pages.dev/?demo=family) · [visitor](https://hala-dhafra.pages.dev/?demo=visitor).
3. Open [@HalaBilDhafrabot](https://t.me/HalaBilDhafrabot) on Telegram, send a product photo and a voice note, and approve the draft.
4. Run the store locally: see [`app/README.md`](app/README.md) (`cd app/backend && npm ci --include=dev && npm run local`, then open http://localhost:3000/#login).

---

## 💭 More ideas (planned, not built yet)

Ideas from our research and our talks with partners that are not in the store yet:

- **Family dashboard** for producers to track their own orders, and a **partner dashboard** for hotels and tour operators to see the bookings and sales they bring.
- **"Pick up during my visit":** buyers choose the date they will visit Al Dhafra and collect their order then.
- **Order tracking** that shows the time of every step, from the family's home to the Qafila and the buyer.
- **Harvest calendar:** buyers see what is in season and can pre-order (dates, honey, vegetables).
- **Youth photographers:** when a product is published, a youth helper is notified to take real photos, and sellers can ask for a photographer through the bot.
- **Fixed Qafila pickup points**, so wrong addresses (a main cause of returns in remote areas) do not stop a delivery.
- **More languages** (Urdu, Bengali) for the many workers living in Al Dhafra, and **voice-first, low-data pages** for weak internet.
- **UAE PASS sign-in** and **shared storage points** for producers (future).

---

## 💰 Business Model

| Where each 100 AED goes | Share |
|---|---|
| **Al Dhafra people** (producer / host family) | **85%** |
| Platform commission | **15%** |
| ↳ Operator (runs the platform, payments, support) | 8% |
| ↳ Partner company that brought the sale | 5% *(goes to the operator if there is no partner)* |
| ↳ Al Dhafra Youth Fund | 2% *(+ donations, donated points and funding)* |

- **Who pays for the points:** the platform, from its 15% commission. The seller still gets the full 85%, and the hotel or shop pays nothing. What they gain: visitors come back (points ×3 on a return within 90 days), and points can only be spent inside Al Dhafra.
- **Qafila:** 12 AED for dry goods and 18 AED for chilled food (about 15 AED per order on average), paid by the buyer, never by the producer. Free above 299 AED.
- **Monthly basket:** free delivery above 299 AED.
- Long-term: adoption by a local government entity or social enterprise as the operator.

---

## 🤝 Partners & Outreach

| Partner | Status |
|---|---|
| **Arabiers Holidays** (tour and booking operator running trips to Al Dhafra) | ✅ Signed partnership letter; approved use of their name, logo and the recorded meeting |
| **Al Dhafra Honey** (عسل الظفرة) | ✅ Partner. Local Al Dhafra producer. In our recorded video meeting on 9 Dec 2026 the owner agreed to partner with us and to the use of their name and logo; he said delivery can cost him about 50 AED and called the Qafila idea very good. 🎥 [recording of the meeting](https://drive.google.com/file/d/1-dg9QW8qMwUS4zqWMlNn3bWPKJmZbg06/view?usp=sharing). No signed letter yet |
| **Al Dhafra Youth Council** (مجلس شباب الظفرة) | [Replied to our email](partnership-proof/Al-Dhafra-Youth-Council-Emails.pdf) on 9 Dec 2026; the council chair then called us and said the council is interested. No formal agreement yet, so it is not listed as a partner |
| Courier companies | Quotes and invoices collected (see Evidence); a one-page Qafila letter-of-interest form is ready for couriers to fill in |
| Al Dhafra entities (Khalifa Fund, 6 hotels and resorts, Abu Dhabi Chamber, local date stores) | Contacted by email, phone and WhatsApp; follow-ups sent on 8 Dec. Full log with results in the [Evidence Pack](evidence/Hala-Dhafra-Evidence-Pack.pdf) |

---

## 📊 Evidence

All evidence is in [`/evidence`](evidence). Testers' names are shown with their consent; other personal names and phone numbers are removed. **Everything in one PDF:** [Hala-Dhafra-Evidence-Pack.pdf](evidence/Hala-Dhafra-Evidence-Pack.pdf) (updated 24 Dec 2026).

- **Partners:** [signed partnership letter with Arabiers Holidays](evidence/partner/Signed-Partnership-Letter-Arabiers-Holidays.pdf) and WhatsApp messages · 🎥 [recording of our first meeting with Arabiers Holidays](https://drive.google.com/file/d/1UleyGW_svyzZyS76DV1ALf7GV9_-PFni/view?usp=sharing) · 🎥 [recording of our 9 Dec meeting where Al Dhafra Honey agreed to partner](https://drive.google.com/file/d/1-dg9QW8qMwUS4zqWMlNn3bWPKJmZbg06/view?usp=sharing)
- **Shipping:** [courier quotes and invoices](evidence/shipping) showing delivery from Al Dhafra is costly or not offered
- **Outreach:** [messages to Al Dhafra stores](evidence/outreach)
- **Team meetings:** [screenshots of demo walkthroughs](evidence/meetings)
- **Telegram bot testing:** [41 end-to-end tests on the live bot and store, all passing](evidence/bot-test-2026-12-12/) (median reply 13.3 s, every reply delivered as a voice note), with conversation images, charts, raw data and a [PDF report](evidence/bot-test-2026-12-12/Hala-Dhafra-Bot-Test-Report.pdf)
- **User testing (Milestone 3):** 5 real testers (an AI coordinator, two Arabic teachers, a mathematics teacher and a pharmacist), with [signed sheets and written feedback](evidence/user-testing/feedback/) · ▶ [demo video](https://youtu.be/TpJrsq1IEYg)
- **Outreach log:** everyone we contacted and the result, in the [Evidence Pack](evidence/Hala-Dhafra-Evidence-Pack.pdf) (section 5)
- User survey covering all Al Dhafra groups ([Google Form](https://forms.gle/esgNNEAt287JeagU8))

---

## 🗺️ Roadmap

| Checkpoint | Date | Status |
|---|---|---|
| Check-in 1: team, track and problem | 5 Dec 2026 | ✅ Submitted |
| Check-in 2: plan and first piece of work | 10 Dec 2026 | ✅ Submitted |
| Milestone 3: working core, 2+ real testers | 15 Dec 2026 | ✅ Submitted (5 testers, demo video) |
| **Final submission** | **19 Dec 2026** | ✅ This version |

<details>
<summary>Everything done so far</summary>

- [x] Problem and target groups defined
- [x] Check-in 1 submitted
- [x] Partner signed (Arabiers Holidays)
- [x] Al Dhafra Honey agreed to partner (recorded meeting, 9 Dec)
- [x] Business model finalised (85 / 15)
- [x] First web version live on Netlify
- [x] Real store live: accounts, seller approval, products, orders
- [x] Telegram voice bot connected to the live store and tested (41 tests)
- [x] Bot answers in Arabic or English, following the seller's language
- [x] Demo page for judges
- [x] Tested by 5 real people (Milestone 3, 14–15 Dec)
- [x] Fixed the bot sending the "published" message twice
- [ ] Al Dhafra Honey lists real products by voice
- [x] Written answer: who pays for the points (the platform, from its commission)
- [ ] Testing with real producers from the target groups
- [ ] Survey to 15–20 responses
- [x] A partner based inside Al Dhafra (Al Dhafra Honey)
- [ ] Future: UAE PASS sign-in, shared storage points for producers

</details>

---

## 🔍 Existing solutions and what is new

| Existing solution | What it does | What it leaves open for Al Dhafra's small producers |
|---|---|---|
| **Sougha** (Khalifa Fund) | Trains Emirati artisans and sells heritage crafts at kiosks, festivals and online | Crafts only, chosen by Sougha; no food or dates, no store per producer, no delivery from Al Dhafra homes |
| **eZad** (ADAFSA with Al Foah / Agthia) | Online platform for trading dates in bulk | Built for wholesale, not for a visitor who wants 1 kg from one farm |
| **Home-kitchen apps** (e.g. EMAR EAT; talabat for licensed home projects) | Licensed home cooks sell meals and sweets through an app | City-based delivery; the seller must run the app; not built for selling to a visitor after a trip to Al Dhafra |
| **Festival markets** (Liwa Date Festival, Liwa International Festival) | Families sell directly to visitors | Sales stop when the festival ends, which is the exact gap we target |

**What is new in Hala Dhafra:** selling by **one voice note on Telegram** (nothing is published until the seller approves by voice), the producer's own story on the store page, a weekly **Qafila** that brings delivery to about 15 AED per order (estimate), and **Dhafra Youth** who help sellers and earn a share. **85%** of every sale stays with the Al Dhafra family.


---

## 📁 Repository structure

```
DATA-AND-TESTS.md  every test and the real data behind it, with charts
JUDGES.md      one-page guide for judges: what is real, what is sample, where each claim is proven
LEARNED.md     every tester's and partner's note, and what we changed
deck/          8-slide presentation: interactive HTML (English, Arabic) and PDFs
partnership-proof/  signed partnership letter and evidence pack (link for judges)
app/           source code of the live store (frontend + backend + database migrations)
telegram-bot/  source code of the Telegram seller bot
assets/        logos
docs/          business model, existing solutions, Qafila letter of interest, partnership letter template, AI tools, screenshots
evidence/      partners, bot testing, user testing, shipping, outreach, meetings (names removed)
```

---

<div align="center">

<img src="assets/mk-impact-logo.png" alt="MK Impact logo" width="120"><br>

**Team MK Impact** · Moaz Ibrahim & Kareem Bahgat<br>
Al Falah Academy – Mohamed Bin Zayed City, Abu Dhabi

</div>
