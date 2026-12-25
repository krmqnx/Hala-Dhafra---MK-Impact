# Hala Dhafra seller bot (Telegram)

Bot: **@HalaBilDhafrabot**. A voice-first assistant for Al Dhafra sellers: elderly sellers, productive families and artisans. The seller talks to it in their own dialect; **every reply comes back as a voice note** with a text caption.

## What it does

- **Who are you?** First it asks who the seller is and links the Telegram chat to their seller account on the store (privacy check through the website).
- **Add a product:** the seller sends a photo and a voice note. The AI drafts the listing and reads it back; nothing is published until the seller presses **Publish**.
- **Change a product:** remove, restore, change price or stock by voice or text, always confirmed with a button.
- **Sales and orders:** new orders arrive as voice notes; `/report` gives the weekly sales and the seller's 85% share; `/qafila` lists what to prepare for Thursday's Qafila.
- **Weekly report** sent automatically to every linked seller (Friday 18:00 UAE).
- **Arabic and English:** if the seller writes or speaks English, the bot answers in English (voice, caption and buttons) and switches back to Arabic when they do. `/english` and `/arabic` set it by hand.
- **Guardrails:** refuses politics, religious rulings, medical advice, other sellers' data and prompt-injection attempts.

## How it is built

| Part | Technology |
|---|---|
| Runtime | Supabase Edge Function (Deno), webhook from Telegram |
| Brain | Google Gemini (main model + faster backup model) |
| Voice | Gemini text-to-speech, with Fish Audio as an automatic backup |
| Store connection | The store's Bot API (`app/backend/src/bot-api.ts`), so the store stays the owner of its data |
| Scheduled jobs | `pg_cron` every minute: order notifications (outbox) and weekly reports; every 15 s: messages still waiting for an answer |

Files: `index.ts` (Telegram webhook, flows), `brain.ts` (understanding messages, drafting listings), `words.ts` (reads a yes, a no or a "later" word by word, without AI; tests in `words.test.ts`), `gemini.ts` (AI calls, voice, fallbacks), `migrations/` (bot tables and functions).

All keys and tokens are read from environment variables (`TELEGRAM_BOT_TOKEN`, `GEMINI_API_KEY`, `BOT_API_KEY`, ...). **No secrets are stored in this repository.**

## Ready for an audience

The bot runs on free plans, so it is built for many phones at the same moment:

- **No message is lost.** Every message is written down first (`telegram_updates`). If the AI is full or a server worker stops half way, another worker answers it.
- **Free limits are shared out.** Two lite AI models take turns, larger models and Gemma help when they are full, and a model that reached its limit is skipped until it opens again. If all are full, common typed questions get a ready answer from the same knowledge.
- **Voices are reused.** The same words are recorded once, then Telegram sends the saved recording. If a voice is late, the written answer goes out first and the voice follows.
- **One phone can't use up everyone's quota** (8 AI messages a minute, 60 a day; the presenters' phones have no limit).
- **The QR works without the store's server**, and a product that could not be published is kept with its Publish button.

Load test, 24 December 2026, on a separate copy of the bot with a simulated Telegram: 40 simulated people sent 120 messages in 60 seconds. All of them were received and none was lost; half were answered within 4.5 s and 9 in 10 within 10.2 s. The slowest waited about a minute for free AI quota.

## Only a clear yes publishes

The AI may be too quick to hear a yes. So the seller's words are read again by plain code: a condition, "later", another price or a polite thank-you never publishes; the bot asks instead. We attacked this with 235 phrases in many dialects and languages: [`../evidence/bot-attack-2026-12-25/`](../evidence/bot-attack-2026-12-25/).

## Test results

41 end-to-end tests on the live bot and live store, all passing, median reply 13.3 s, 38 of 38 replies delivered as voice. Full report with conversation images, charts, raw data and a PDF: [`../evidence/bot-test-2026-12-12/`](../evidence/bot-test-2026-12-12/).
