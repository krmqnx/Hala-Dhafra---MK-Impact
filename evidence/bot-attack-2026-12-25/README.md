# We attacked our own bot, 25 December 2026

Real people do not speak like a script. We wrote 235 things a person might say to the seller bot, each with the right outcome written next to it, and sent the same list to the bot **before** and **after** our fixes.

| What was said | Cases | Right before | Right after |
|---|---|---|---|
| Typed reply to a listing that waits for approval | 53 | 38 | 52 |
| Spoken reply to a waiting listing | 20 | 16 | 19 |
| Typed request (sales, prices, sold out, money, delivery...) | 111 | 106 | 110 |
| Spoken request | 14 | 11 | 13 |
| Typed new product | 32 | 19 | 31 |
| Spoken new product | 5 | 0 | 5 |
| **All** | **235** | **190** | **230** |

**The number that matters most:** before the fixes the bot published a product **4 times without a clear yes** (for example after "yes, if it arrives tomorrow" and after a polite blessing). After the fixes: **0**.

**Languages:** Emirati first, then Egyptian, Levantine, Iraqi, Saudi, Moroccan and formal Arabic, Arabic in Latin letters, English, mixed Arabic and English, Hindi, Urdu, Malayalam, Bengali, Filipino and French.

## What we found and fixed

| Found | Now |
|---|---|
| A yes with a condition, "thank you" or "God bless you" could publish the product | What was heard is read again word by word, without AI. Any doubt means the bot asks |
| A second photo sent while the first product still waited for approval replaced the first product | Each photo is its own product |
| "I have twenty boxes": the number was lost (16 of the 45 misses before were only this) | Saved as stock in the store |
| "Two thousand dirhams a kilo": the bot changed the price to its own suggestion | The seller's price is kept; the bot may only say it is high |
| A listing could be edited into an insult or a zero price before publishing | Refused, or asked again |
| The bot once called the platform "official" and offered a photographer visit | It may only promise what is true today |
| A price change was confirmed by voice without saying the new price | The new and the old price are both spoken before the button |

## The five that still miss

None of them publishes anything. One spoken "lower the honey by twenty" was heard as "lower it **to** twenty"; the bot says the new price aloud and waits for the button. The others: an offer read as "my products", "call it rubbish" cancels the listing instead of only refusing the name, "you write it" without a photo, and a spoken "I don't agree" cancels instead of asking what to change.

## How it was done, and its limits

- The real AI model answered every case that needs AI, on a separate copy of the bot without Telegram or a database. The message flow around it was checked with a simulated Telegram and store.
- **We wrote the phrases ourselves**; they are not recordings of real sellers. The 39 spoken cases use a computer voice.
- After the first round we relaxed the expected outcome of five cases that were too strict. The same rules score both columns.
- "After" is the latest run of each case. After the last wording changes we ran only the affected cases again, not all 235. AI answers can differ from run to run.
- Nine photo checks were done separately, including a wrong photo and a logo instead of a product.
- A second, permanent test of 201 short phrases needs no AI: `node --experimental-strip-types telegram-bot/words.test.ts`.

Every phrase and outcome: [results.csv](results.csv)
