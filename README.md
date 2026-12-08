<div align="center">

<img src="assets/hala-dhafra-logo.png" alt="Hala Dhafra logo" width="420">

# Hala Dhafra · هلا ظفرة

### Turning seasonal sales into year-round income for Al Dhafra's small producers

**Team MK Impact** · Moaz Ibrahim & Kareem Bahgat<br>
Tatweer Hackathon – Edition 2 · Community Track

🌐 **Live demo (first version):** [hala-dhafra.netlify.app](https://hala-dhafra.netlify.app)<br>
<sub>The demo is being updated. Some features below (Telegram voice bot, 85/15 model, Thursday Qafila, monthly basket, experiences) are still being added to it.</sub>

</div>

---

## 📍 The Problem

| | |
|---|---|
| **Place** | Liwa and the wider Al Dhafra Region (Madinat Zayed, Ruwais, Ghayathi, Mirfa), around seasonal events such as the Liwa Date Festival and the Liwa International Festival. |
| **People** | **Elderly sellers, productive families (home-based producers) and handmade artisans** who sell dates, food and crafts from festival booths, farms, homes and small studios. |
| **Pain** | Income is **seasonal and fragile**. Tourist trips to the region run mostly from September to April, a visitor buys once and the connection is lost. Most producers have no online store and no time or skills for social media, and couriers either charge a lot for single parcels from Al Dhafra or do not cover it at all. |

> A producer with a great product and a real story earns well for a few days a year, and very little for the rest of it.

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

### 2. Sell on Telegram (AI seller agent)
- The producer sends a **photo and a voice note** to the «الظفرة» Telegram bot.
- The agent reads the photo, transcribes the Emirati-dialect voice note, drafts the listing (title, description, story, price check against similar products) in Arabic and English, then **reads a summary back by voice**.
- Nothing is published without the seller's approval ("إيه، انشره" is understood as yes, and the approval is logged).
- Published products get a QR, and a youth helper is notified to take real photos.

### 3. Forsatak (فرصتك) – funding guide
- The assistant matches each seller's profile to real government support programmes and offers a youth helper to apply.

### 4. My Card – Dhafra membership card
- A digital membership card (Apple Wallet style) with name, tier and points.
- **5 points per AED** spent with participating producers, shops and hotels in Al Dhafra.
- **Return Ticket:** points ×3 if the visitor comes back within 90 days.
- Visitors can **donate points** to the Al Dhafra Youth Fund.
- **«وحشتنا» (We miss you) box:** a re-engagement offer for visitors who have not ordered for a while.
- Points are spent **only inside Al Dhafra**, so visitor spending stays in the region.

### 5. Qafila (القافلة) – consolidated delivery
- Orders from many homes are collected at one point in Al Dhafra and shipped together **every Thursday** to Abu Dhabi and Dubai.
- Average delivery cost for the buyer: **about 15 AED** per order, much lower than single-parcel courier prices from the region.
- Chilled vehicle for food; a countdown shows the next Qafila.
- Delivery itself is done by a licensed courier partner.

### 6. Monthly Household Basket
- A recurring basket: the customer picks **any products and quantities** from Al Dhafra producers.
- **Free delivery above 299 AED**, priority on seasonal products.
- **AI forecasts next month's orders**, so families know how much to prepare.

### 7. Experiences & Stays
- Visits to farms, family kitchens and artisan studios, hosted by local families and youth.
- Hotels and resorts in Al Dhafra are listed so they receive bookings, and partner companies earn a share of the sales they bring.

### 8. Dhafra Youth (شباب الظفرة)
- Young people from Al Dhafra are the **link** between producers, visitors, hotels and companies: they collect orders for Qafila, help elderly sellers with photos and listings, and organise visits.
- They earn a share of sales and are supported by the Youth Fund.

### 9. Impact dashboard
- Anonymised numbers: income generated, off-season orders, reorders and shipping savings.

---

## 💰 Business Model

| Where each 100 AED goes | Share |
|---|---|
| **Al Dhafra people** (producer / host family) | **85%** |
| Platform commission | **15%** |
| ↳ Operator (runs the platform, payments, support) | 8% |
| ↳ Partner company that brought the sale | 5% *(goes to the operator if there is no partner)* |
| ↳ Al Dhafra Youth Fund | 2% *(+ donations, donated points and funding)* |

- **Qafila:** about 15 AED per order on average, paid by the buyer, never by the producer.
- **Monthly basket:** free delivery above 299 AED.
- Long-term: adoption by a local government entity or social enterprise as the operator.

---

## 🤝 Partners & Outreach

| Partner | Status |
|---|---|
| **Arabiers Holidays** (tour and booking operator running trips to Al Dhafra) | ✅ Signed partnership letter; approved use of their name, logo and the recorded meeting |
| Courier companies | Quotes collected; letter of interest for Qafila shared with a courier partner |
| Al Dhafra entities (youth council, Khalifa Fund, hotels and resorts, local date stores) | Contacted; follow-ups sent |

---

## 📊 Evidence

All evidence is in [`/evidence`](evidence) (personal names and phone numbers removed):

- **Partner:** [signed partnership letter with Arabiers Holidays](evidence/partner/Signed-Partnership-Letter-Arabiers-Holidays.pdf) and WhatsApp messages · 🎥 [recording of our first meeting with Arabiers Holidays](https://drive.google.com/file/d/1UleyGW_svyzZyS76DV1ALf7GV9_-PFni/view?usp=sharing)
- **Shipping:** [courier quotes and invoices](evidence/shipping) showing delivery from Al Dhafra is costly or not offered
- **Outreach:** [messages to Al Dhafra stores](evidence/outreach)
- **Team meetings:** [screenshots of demo walkthroughs](evidence/meetings)
- User survey covering all Al Dhafra groups ([Google Form](https://forms.gle/esgNNEAt287JeagU8))

---

## 🗺️ Roadmap

- [x] Problem and target groups defined
- [x] Check-in 1 submitted
- [x] Partner signed (Arabiers Holidays)
- [x] Business model finalised (85 / 15)
- [x] First web version live on Netlify
- [ ] Telegram voice bot connected to the live site
- [ ] Testing with 2+ real users from the target groups
- [ ] Survey to 15–20 responses
- [ ] A partner based inside Al Dhafra
- [ ] Future: UAE PASS sign-in, shared storage points for producers

---

## 🔍 Existing Solutions

See [`docs/EXISTING-SOLUTIONS.md`](docs/EXISTING-SOLUTIONS.md) for the solutions that already exist (Sougha, eZad, home-food apps and festival markets) and what makes Hala Dhafra different.

---

## 📁 Repository structure

```
assets/      logos and audio used in the demo
docs/        business model, existing solutions, Qafila letter of interest, partnership letter
evidence/    partner, shipping, outreach, meetings, survey (names removed)
```

---

<div align="center">

<img src="assets/mk-impact-logo.png" alt="MK Impact logo" width="120"><br>

**Team MK Impact** · Moaz Ibrahim & Kareem Bahgat<br>
Al Falah Academy – Mohamed Bin Zayed City, Abu Dhabi<br>
📞 +971 50 780 3543 · ✉️ xxmoazxx2011@gmail.com

</div>
