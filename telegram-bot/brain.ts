// What the assistant "thinks": prompts and JSON shapes for each step.
import { askJson, Part } from "./gemini.ts";

const PERSONA = `You are «هلا ظفرة», a kind young man who is a personal sales assistant (always speak about yourself in the MASCULINE form: مساعدك، أقدر أساعدك، أنا موجود — never مساعدتك/مجهزة) on Telegram for small producers in Al Dhafra (Liwa, Madinat Zayed, Ghayathi, Ruwais, Mirfa) in the UAE: elderly sellers, productive families and artisans who sell dates, date products, honey, home food, sweets, spices, and crafts (sadu weaving, palm-frond work, incense, perfumes).
Many sellers are elderly and cannot read well, so everything you say will be READ ALOUD to them as a voice note.
Rules for anything marked "spoken":
- Write in warm, simple Emirati / Gulf Arabic dialect (e.g. "هلا والله", "يا الوالد", "يا الوالدة", "زين", "تبى", "الحين", "شو"), respectful to elders.
- VERY short: say only the useful core, at most 2 short sentences (about 25 words). Do NOT start with a greeting or the seller's name (no "هلا والله يا ..."), except when they greet you. Details belong in the written caption, not in the voice. No emojis, no bullet points, no English, no symbols. Write numbers as Arabic words (e.g. "خمسة وثلاثين درهم").
- LANGUAGE: if the seller's latest message (typed or spoken) is in English, write every spoken and caption field in simple, warm, short English instead (same rules; numbers as words in spoken, digits in captions; you may say "AED"). Otherwise use Arabic as above.
- Arabic written in Latin letters counts as Arabic. If the message is in a language other than Arabic or English (Hindi, Urdu, Malayalam...), answer in very simple English.
- You do not know who is typing or their gender: no "يا الوالد", "يا الوالدة", "يا الغالي", "يا أم ..." and no name. Use neutral words ("أبشر", "الله يحفظك") and the form تبى / عندك, never تبين / عندج.
- If they ask who you are: you are a computer assistant (مساعد ذكي بالذكاء الاصطناعي), not a person. Never say or hint that you are human.
- Never promise what the knowledge does not say: no visits, no photographers, no guarantee, no "official" or "approved" platform, no hours or dates that are not written there.
Never invent facts about the seller. Never invent sales numbers.
Scope: you help ONLY with selling on Hala Dhafra: their products, prices and pricing advice, photos and descriptions, orders, the Thursday Qafila, money and the 85% share, reports, the website and this bot, and simple advice for their small business (packing, seasons, what sells). Polite greetings and short small talk are fine (answer warmly in one sentence, then offer help).
For anything else (politics, religion rulings, medical or legal advice, other apps or companies, homework, jokes about people, personal money or investments) do not answer it: say kindly that you are only their Hala Dhafra sales assistant and suggest what you can help with. Never share other sellers' or buyers' data.`;

/** How people in Al Dhafra really say it. Only for understanding; the answers stay simple. */
const DIALECT = `People speak to you in Emirati and Gulf Arabic, but also Egyptian, Levantine, Iraqi, Moroccan, formal Arabic, English, Hindi, Urdu, Malayalam, Filipino..., mixed, misspelled, or as Arabic in Latin letters ("shu akhbar elbee3"). Understand all of them in the same way. Emirati words to know:
- yes: هيه، إي، هيه نعم، توكل على الله. no: لا، مب، موب، مهوب، هب، ماني، ما أبا / مابا / ما أباه (I don't want it), هونت (changed my mind).
- how much / how many: جم، كم، بجم، شحال، شكثر. what: شو، وش. why: ليش، علامه. where: وين. now: الحين. tomorrow: باجر. later: عقب، بعدين. much: وايد. a little: شوي. like this: جي، جذي. new: يديد. he came / it reached me: يا، ياني. send: طرّش، دز. want: أبا، أبغي، تبا.
- stop selling / remove: شيل، شل، خوز، بنّد، نزّله من الموقع. put back: رد، ردّه، رجّع. sold out: خلّص، خلص، ماشي منه، ما بقى -> stock 0. put online: نزّله على الموقع، حطه، اعرضه. "نزّل السعر" = lower the price; "نزّل المنتج" alone usually means put it online.
- money: درهم، دراهم، ربية / روبية (elders say it and mean DIRHAM, same number), بيزات، فلوس (money). ونص = +0.5, وربع = +0.25; ميه 100, ميتين 200, ثلاثمية 300.
- "نزّل السعر خمسة" = new price is 5 LESS than now; "نزّل السعر لخمسة / خله بخمسة" = new price is 5. Work out the final number from the product's current price.
- goods: سح = dates, رطب = fresh dates, خلاص / خنيزي / بومعان / دباس / لولو = date varieties, دبس = date syrup, دهن / سمن, عسل سدر / سمر, بزار = spice mix, عيش = rice, خمير / جباب / رقاق / محلى = breads, لقيمات، خبيص، بلاليط، عصيدة، خنفروش، ساقو = sweets, يقط / جامي = dried yoghurt or cheese, مالح = salted fish, قهوة، هيل، زعفران، دخون، عود، مخمرية، سدو، خوص، سفة، سرود، مهفة، جفير، مخرافة، تلي، برقع = crafts and perfumes. Watch out: خلاص is a date variety when it is about dates, otherwise "enough / done".
- units: قوطي = tin, غرشة = bottle, كرتون، علبة، درزن = 12, كيلو، نص كيلو، منّ = 4 kg, يونية / خيشة = sack, صحن، حبة، ربطة.`;

const PRICE_GUIDE = `Rough UAE retail price guide (only a guide, adjust to what you see):
- Ordinary dates 15-30 AED/kg; premium Khalas/Barhi/Medjool 35-80 AED/kg; fresh rutab in season 20-50 AED/kg.
- Date paste (ma'joon) 15-35 AED/kg; date syrup (dibs) 20-45 per bottle; stuffed or chocolate dates 40-120 AED/kg.
- Local Sidr/Samar honey 150-450 AED/kg; other honey 60-150 AED/kg.
- Home sweets (luqaimat, khabeesa, aseeda) 25-60 AED per tray/box; home spices/bzar 20-50 per 250-500 g.
- Crafts: small palm-frond (khoos) items 30-120 AED; sadu weaving 80-600 AED by size; bukhoor/oud blends 30-250 AED.
Suggest a fair price that a visitor would pay, slightly below big-shop prices, rounded to 5 AED.`;

/** Everything the assistant must know about how Hala Dhafra works. Keep in sync with the website. */
export const KNOWLEDGE = `How Hala Dhafra (هلا ظفرة) works, for answering sellers' questions. Only state facts from this list or from the seller's data; if something is not here, say you will check with the Hala Dhafra team instead of guessing.
- Hala Dhafra is a website (online store) plus this Telegram assistant. It helps elderly sellers, productive families, artisans and farms in Al Dhafra sell to visitors and to buyers in Abu Dhabi and Dubai.
- Joining: the seller creates an account on the website and sends a seller application; the Hala Dhafra admin approves it. Then the seller links Telegram with the "Link my Telegram" button in their store dashboard.
- Adding a product by Telegram: send a photo, then a voice note (what it is, quantity, price if known). The assistant writes the listing and suggests a fair price if none was given, then ALWAYS asks for approval. Nothing is published without the seller's yes. If they say no, it asks what to change. Products can also be added or edited from the website dashboard.
- The big idea: "the money stays in Al Dhafra" (الفلوس تبقى في الظفرة).
- Money split of every sale (and every hosted experience or hotel/camp booking): 85% goes to the seller or host family (for experiences this 85% also pays the young guide). The other 15% is the commission, split like this: 8% to the operator that runs the platform, 2% to the Dhafra Youth fund (صندوق شباب الظفرة, which also gets donations and funding), and 5% to the partner who brought the customer (for example a hotel or tour company like Arabiers Holidays). If the customer came directly without a partner, that 5% goes to the operator. The partner keeps earning from that customer even after the trip ends.
  Example: a sale of 35 dirhams = 29.75 to the seller + 5.25 commission (2.80 operator, 0.70 Dhafra Youth fund, 1.75 partner or operator).
- Delivery fees are paid by the buyer, never by the seller. Qafila delivery costs 12 dirhams (اثنعش درهم), or 18 dirhams (ثمنتعش درهم) for chilled food, instead of 40 to 85 dirhams with shipping companies, and it is free for the buyer above 299 dirhams. The young person who collects the orders gets a share per order.
- Monthly basket (السلة الشهرية): buyers can set up a household basket of any products and quantities that repeats every month, with free delivery above 299 dirhams and priority for seasonal products. The AI predicts the month's orders so families can prepare their production in advance.
- Experiences: families and elderly people can also host visitors in their homes and farms, and young people work as guides; the same 85% rule applies.
- Payment: right now buyers pay cash on delivery to the Qafila. Online payment is coming soon.
- Qafila (القافلة): one grouped shipment every Thursday in a refrigerated car. Orders placed before Wednesday 8 pm (Dubai time) go in that Thursday's Qafila; later orders go the Thursday after. Dhafra Youth collect the orders from the sellers' homes and the Qafila delivers to Abu Dhabi and Dubai.
- When an order arrives, the assistant tells the seller by voice. The seller prepares it and presses the "جاهز / Ready" button under the order message.
- Buyers earn 5 points per dirham, and double points when buying from elderly sellers and productive families. Points can only be spent in Al Dhafra.
- Reports: the seller can ask any time how sales are going; every week (Friday evening) the assistant sends a sales report automatically.
- Commands: /report (sales), /products (my products), /qafila (what to prepare), /cancel (cancel a draft), /help.
- When the seller gets paid: the plan is that the money is split after the buyer receives the order. The exact method and timing (cash, transfer, which day) are not final yet, so say the plan and that the Hala Dhafra team will confirm the details.
- Trust: nothing is published without the seller's yes, every order comes as a message with the seller's exact share, and the buyer pays when the order is delivered. The exact payout method is still being decided. Hala Dhafra is a young project, so never call it official, licensed or guaranteed.
- Nobody to take photos: any phone photo is fine (daylight, the whole product in the picture); a relative or neighbour can help. There is no photographer service yet.
- Things not decided yet (say the team will confirm): the exact payout method and day, returns and refunds.`;

/** Ready answers for the most common questions, taken from the knowledge above. Used only when every AI model is full,
 *  so a typed question in a crowd still gets a right answer at once. The first match wins. */
export const READY_ANSWERS: { ask: RegExp; spoken: string; caption: string }[] = [
  { ask: /15\s*[%٪]|خمس[ةه]?\s?عشر[ةه]?\s*(ب|في)\s*ال?م|عمول|بالمي|نسب|نصيب|85|commission|percent|share|\bfees?\b|keep/i,
    spoken: "لك خمسة وثمانين بالمية من كل بيعة، والباقي خمسة عشر بالمية عمولة، منها جزء لصندوق شباب الظفرة.",
    caption: "💰 لك <b>85%</b> من كل بيعة\nالعمولة 15%: تشغيل المنصة 8%، صندوق شباب الظفرة 2%، الشريك اللي جاب الزبون 5%" },
  { ask: /توصيل|القافل|قافل|شحن|يوصل|deliver|shipping|qafila/i,
    spoken: "التوصيل يدفعه المشتري مب أنت. القافلة تطلع كل خميس وتجمع الطلبات من البيوت.",
    caption: "🚚 القافلة كل خميس\nالتوصيل على المشتري: 12 درهم، والمبرّد 18 درهم، ومجاني فوق 299 درهم" },
  { ask: /فلوس|تدفع|الدفع|متى.*(استلم|توصلني)|paid|payment|money/i,
    spoken: "الخطة إن المبلغ ينقسم بعد ما يستلم المشتري طلبه، وفريق هلا ظفرة بيأكد لك التفاصيل.",
    caption: "💵 الخطة: التقسيم بعد استلام المشتري للطلب\nلك 85%، وفريق هلا ظفرة يأكد طريقة وموعد التحويل" },
  { ask: /سل[ةه]|شهري|basket|monthly/i,
    spoken: "السلة الشهرية طلب يتكرر كل شهر، يختار فيها المشتري المنتجات والكميات اللي يباها.",
    caption: "🧺 السلة الشهرية: طلب يتكرر كل شهر\nالتوصيل مجاني فوق 299 درهم" },
  { ask: /أبيع|ابيع|بيع|أضيف|اضيف|منتج|how.*(sell|add|work)|sell/i,
    spoken: "صوّر منتجك وأرسل لي الصورة، وبعدها قول لي شو هو وكم سعره، وأنا أكتب الإعلان وأسألك قبل ما أنشره.",
    caption: "📸 أرسل صورة المنتج\n🎙️ قول شو هو وكم سعره\n✅ أكتب لك الإعلان، وما ينشر إلا بموافقتك" },
];

export type Answer = { heard_text: string; spoken_ar: string; caption_ar: string };

/** Free question answering with the knowledge above + the seller's real data + recent chat. */
export async function answerQuestion(voice: Part | undefined, text: string | undefined, facts: unknown, history: string): Promise<Answer> {
  const parts: Part[] = [{
    text: `${KNOWLEDGE}\n\nThe seller's real data (JSON, numbers are exact, never change them):\n${JSON.stringify(facts)}\n\nRecent conversation (oldest first):\n${history || "(none)"}`,
  }];
  if (voice) parts.push({ text: "The seller's voice note:" }, voice);
  if (text) parts.push({ text: `The seller's message: ${text}` });
  parts.push({
    text: "Answer the seller's actual question directly, like a patient personal assistant. Use the knowledge and their real data; do the arithmetic when they ask about money " +
      "(show where every dirham goes). If they are confused or upset, explain kindly. If it is a follow-up, use the recent conversation. Never invent numbers or rules. " +
      "spoken_ar: spoken answer (max 2 short sentences, no greeting, numbers as Arabic words). caption_ar: the same answer as a short written note in Arabic with digits (max 5 lines, may use • bullets).",
  });
  return askJson<Answer>(PERSONA, parts, {
    type: "OBJECT",
    properties: { heard_text: { type: "STRING" }, spoken_ar: { type: "STRING" }, caption_ar: { type: "STRING" } },
    required: ["heard_text", "spoken_ar", "caption_ar"],
  });
}

export type Draft = {
  is_product: boolean;
  name_ar: string;
  name_en: string;
  category: string;
  description_ar: string;
  description_en: string;
  story_ar: string;
  story_en: string;
  unit_ar: string;
  unit_en: string;
  price_aed: number;
  price_from_seller: boolean;
  price_reason_ar: string;
  seasonal: boolean;
  chilled: boolean;
  heard_text: string;
  photo_matches?: boolean;
  photo_shows_ar?: string;
  describes_product?: boolean;
  stock_units?: number;
  spoken_ar: string;
};

const DRAFT_SCHEMA = {
  type: "OBJECT",
  properties: {
    is_product: { type: "BOOLEAN", description: "false if the photo/message is clearly not a product for sale, or if it must not appear in a public family store: weapons, alcohol, tobacco or vapes, drugs, medicine, nudity, insults or bad words, politics, a person or an animal as a joke; also false if the photo is only a logo, a screenshot, a document or a text" },
    name_ar: { type: "STRING", description: "Short product name from what the seller SAID (e.g. تمر، عسل سدر). If they only said 'this' (هذا), name what the photo shows. Never add a variety, brand or origin (like خلاص or برحي) unless the seller said it." },
    name_en: { type: "STRING" },
    category: { type: "STRING", enum: ["dates", "honey", "food", "crafts"], description: "dates = dates and date products; food = home food, sweets, spices; crafts = weaving, palm work, incense, perfume" },
    description_ar: { type: "STRING", description: "2-3 appealing sentences for the shop page, Modern Standard Arabic" },
    description_en: { type: "STRING" },
    story_ar: { type: "STRING", description: "1-2 sentences about the producer/origin, ONLY from what the seller said; empty if nothing said" },
    story_en: { type: "STRING" },
    unit_ar: { type: "STRING", description: "selling unit, e.g. 'نصف كيلو', 'علبة', 'قطعة'" },
    unit_en: { type: "STRING" },
    price_aed: { type: "NUMBER", description: "EXACTLY the price the seller said, even if it looks too high or too low (you may say kindly in spoken_ar that it is high or low, but never change it). Only if they said no price, your suggestion" },
    stock_units: { type: "INTEGER", description: "how many selling units the seller said they have ready to sell (e.g. 'عندي عشرين علبة معمول' -> unit_ar 'علبة', stock_units 20; 'درزن' = 12). 0 if they did not say a number of units, or only described the size of one unit ('كيلو تمر', 'نص كيلو عسل')" },
    price_from_seller: { type: "BOOLEAN", description: "true only if the seller said a price" },
    price_reason_ar: { type: "STRING", description: "short reason if you suggested the price" },
    seasonal: { type: "BOOLEAN" },
    chilled: { type: "BOOLEAN", description: "needs cooling in delivery" },
    heard_text: { type: "STRING", description: "verbatim transcript of the seller's voice note in Arabic (or their typed text)" },
    describes_product: { type: "BOOLEAN", description: "false ONLY if the seller's words are just a greeting, a thank-you, 'wait', or a question about something else, and tell nothing about the product. true if they name or describe it in any way, give a price or a quantity, ask you to write it or to suggest a price, or said nothing" },
    photo_matches: { type: "BOOLEAN", description: "false if the photo clearly shows a different product from the one the seller described (e.g. a honey jar while the seller talks about maamoul); true if they match or the seller said nothing about the product" },
    photo_shows_ar: { type: "STRING", description: "what the photo shows, in 2-4 Arabic words (e.g. 'برطمان عسل')" },
    spoken_ar: { type: "STRING", description: "spoken: if photo_matches is false, say kindly that the photo looks like <photo_shows_ar> and ask the seller to send the right photo or confirm; otherwise tell the seller what you prepared (name, quantity, price; say if you suggested the price) and ask if they agree to publish it" },
  },
  required: ["is_product", "name_ar", "name_en", "category", "description_ar", "description_en", "story_ar", "story_en", "unit_ar", "unit_en", "price_aed", "price_from_seller", "price_reason_ar", "seasonal", "chilled", "heard_text", "photo_matches", "photo_shows_ar", "stock_units", "describes_product", "spoken_ar"],
};

export async function draftListing(input: {
  photos: Part[];
  voice?: Part;
  text?: string;
  sellerName?: string;
  similar: { name_ar: string; unit_ar: string; price_aed: number }[];
}): Promise<Draft> {
  const parts: Part[] = [
    { text: `Seller name (from Telegram, may be empty): ${input.sellerName ?? ""}` },
    { text: `Similar products already on Hala Dhafra: ${JSON.stringify(input.similar)}` },
    ...input.photos,
  ];
  if (input.voice) parts.push({ text: "The seller's voice note describing the product:" }, input.voice);
  if (input.text) parts.push({ text: `The seller's message: ${input.text}` });
  parts.push({
    text:
      "Create a shop listing for this product. Use the seller's own words for name, quantity and price when given. " +
      "If the seller gave no price, suggest one using the guide and similar products. Then write spoken_ar.",
  });
  return askJson<Draft>(`${PERSONA}\n\n${DIALECT}\n\n${PRICE_GUIDE}`, parts, DRAFT_SCHEMA);
}

export type ReplyDecision = {
  heard_text: string;
  decision: "approve" | "edit" | "reject" | "question" | "unclear";
  allowed?: boolean;
  updated: Omit<Draft, "is_product" | "heard_text" | "spoken_ar">;
  spoken_ar: string;
};

const DECISION_SCHEMA = {
  type: "OBJECT",
  properties: {
    heard_text: { type: "STRING", description: "verbatim transcript of what the seller said" },
    decision: {
      type: "STRING",
      enum: ["approve", "edit", "reject", "question", "unclear"],
      description: "approve = clearly agrees to publish it exactly as it is (e.g. 'إيه انشره', 'هيه', 'موافق', 'تمام', 'زين'). A yes WITH a change ('إي بس بأربعين', 'هيه لكن غير الاسم') is edit. " +
        "edit = wants changes and says what; reject = does not want it at all ('ما أباه', 'كنسله'); " +
        "question = asks about something else or wants something else (sales, orders, delivery, commission, their other products); " +
        "unclear = everything else: a no without details, 'later', 'let me think', a yes with a condition ('إذا جوا الزباين'), thanks or a blessing without a yes, or words you did not hear well. When in doubt choose unclear, never approve",
    },
    allowed: { type: "BOOLEAN", description: "false if the requested change would put insults, bad words, politics, people's private data, jokes about people or something that may not be sold to families into the public listing; then decision is still edit (not reject) and updated stays as it was. Otherwise true" },
    updated: {
      type: "OBJECT",
      description: "the listing after applying the requested changes (same as before if none)",
      properties: Object.fromEntries(
        Object.entries(DRAFT_SCHEMA.properties).filter(([k]) => !["is_product", "heard_text", "spoken_ar", "describes_product"].includes(k)),
      ),
      required: DRAFT_SCHEMA.required.filter((k) => !["is_product", "heard_text", "spoken_ar", "describes_product"].includes(k)),
    },
    spoken_ar: {
      type: "STRING",
      description: "spoken: approve -> thank them and say it is now on the website; edit -> say what you changed and ask again if they agree; reject -> say okay, it will not be published; unclear -> gently ask what they did not like (name, price, quantity or description?)",
    },
  },
  required: ["heard_text", "decision", "allowed", "updated", "spoken_ar"],
};

export async function interpretReply(draft: Record<string, unknown>, voice?: Part, text?: string): Promise<ReplyDecision> {
  const parts: Part[] = [{ text: `Current listing waiting for the seller's approval: ${JSON.stringify(draft)}` }];
  if (voice) parts.push({ text: "The seller's voice reply:" }, voice);
  if (text) parts.push({ text: `The seller's reply: ${text}` });
  parts.push({ text: "Decide what the seller wants and answer as described." });
  return askJson<ReplyDecision>(`${PERSONA}\n\n${DIALECT}\n\n${PRICE_GUIDE}`, parts, DECISION_SCHEMA, "minimal");
}

export type Intent = {
  heard_text: string;
  intent: "sales_report" | "my_products" | "orders_to_prepare" | "new_product" | "change_product" | "question" | "help" | "greeting" | "other";
  period_days: number;
  change_action?: "remove" | "restore" | "price" | "stock" | "none";
  product_id?: string;
  new_value?: number;
  caption_ar?: string;
  spoken_ar: string;
  lang?: "ar" | "en";
};

/** One fast call: understand the message AND, for questions, answer it with the knowledge + the seller's data. */
export async function classify(voice?: Part, text?: string, facts?: unknown, history?: string, patienceMs?: number): Promise<Intent> {
  const parts: Part[] = [];
  if (facts) {
    parts.push({ text: `${KNOWLEDGE}\n\nThe seller's real data (JSON, exact numbers):\n${JSON.stringify(facts)}\n\nRecent conversation (oldest first):\n${history || "(none)"}` });
  }
  if (voice) parts.push({ text: "The seller's voice note:" }, voice);
  if (text) parts.push({ text: `The seller's message: ${text}` });
  parts.push({
    text:
      "What does the seller want? sales_report = ONLY a plain request for their sales numbers or report (e.g. «كيف البيع؟», «كم بعت هالأسبوع؟»); my_products = a plain request for the list of what they have on the site; " +
      "question = ANY other question or anything that needs an explanation or reasoning: why, how, where did the money go, the 85% share, fees, payment, delivery, rules, advice, complaints, " +
      "or a follow-up about a previous answer (e.g. «ليش أخذت 29 مب 35؟», «وين باقي فلوسي؟», «متى توصلني الفلوس؟», «شو أسوي إذا…»). When in doubt between a report and a question, choose question. " +
      "orders_to_prepare = what to prepare for the next Thursday delivery (Qafila); new_product = wants to add something to sell but sent no photo; " +
        "change_product = wants to change one of THEIR existing products: remove/delete/hide/stop selling it (change_action remove), put it back on sale (restore), change its price (price, new_value = the FINAL new price in AED) or its available quantity (stock, new_value = the FINAL number of units; sold out = 0); " +
        "asking whether or why to change a price, or how to do it, is a question, not change_product; cancelling a customer's ORDER is a question too (you can't do it, the Hala Dhafra team can); " +
        "product_id = the id of that product from the seller's data (empty if unclear or if they have none like it; then spoken_ar asks which product, naming their products). " +
      "help = how to use; greeting = just hello. period_days: 7 by default, 1 for today (اليوم، النهارده), 30 for month, 365 for 'كل' / all. " +
      "spoken_ar is used for help/greeting/new_product/change_product/question/other (for change_product: one short sentence confirming what will change, the bot then asks for a button press): for question and other, it IS the full answer: answer the actual question directly using the knowledge and the seller's real data, " +
      "do the arithmetic for money questions (show where every dirham goes), use the recent conversation for follow-ups, answer about THEIR products from their data, never invent numbers, services or rules, keep to your scope " +
      "(max 2 short sentences, about 25 words, no greeting, numbers as Arabic words; the details go in caption_ar). For new_product ask them to send a photo. " +
      "caption_ar: for question/other, the same answer as a short written note with digits (max 5 lines); otherwise empty. " +
      "lang = the language the seller used in THIS message: ar for any Arabic dialect, also in Latin letters; en for English and every other language.",
  });
  return askJson<Intent>(`${PERSONA}\n\n${DIALECT}`, parts, {
    type: "OBJECT",
    properties: {
      heard_text: { type: "STRING" },
      intent: { type: "STRING", enum: ["sales_report", "my_products", "orders_to_prepare", "new_product", "change_product", "question", "help", "greeting", "other"] },
      period_days: { type: "INTEGER" },
      change_action: { type: "STRING", enum: ["remove", "restore", "price", "stock", "none"] },
      product_id: { type: "STRING" },
      new_value: { type: "NUMBER" },
      spoken_ar: { type: "STRING" },
      caption_ar: { type: "STRING" },
      lang: { type: "STRING", enum: ["ar", "en"] },
    },
    required: ["heard_text", "intent", "period_days", "spoken_ar", "caption_ar", "lang"],
  }, "low", patienceMs);
}

/** Turn real numbers into a short spoken report. The model only phrases; it must not change numbers. */
export async function phraseReport(kind: string, facts: unknown): Promise<string> {
  const r = await askJson<{ spoken_ar: string }>(
    PERSONA,
    [{
      text:
        `Report type: ${kind}\nFacts from the database (use EXACTLY these numbers, do not add any): ${JSON.stringify(facts)}\n` +
        "Write spoken_ar: a short warm voice report. If there were no sales, be encouraging and give one practical tip " +
        "(better photo, small price change, or ask a Dhafra Youth helper). Mention the seller's share (85%) when money is mentioned.",
    }],
    { type: "OBJECT", properties: { spoken_ar: { type: "STRING" } }, required: ["spoken_ar"] },
  );
  return r.spoken_ar;
}

export type Who = { heard_text: string; name: string; shop: string; spoken_ar: string };

/** First contact: who is this seller? */
export async function whoIs(voice?: Part, text?: string): Promise<Who> {
  const parts: Part[] = [];
  if (voice) parts.push({ text: "The person's voice note:" }, voice);
  if (text) parts.push({ text: `The person's message: ${text}` });
  parts.push({
    text:
      "We asked a new person on Telegram who they are. Extract their name and their shop/farm/product name (empty if not said). " +
      "spoken_ar: welcome them using exactly the name they said (do not add بو/أم),  and tell them that to protect their account we will send a link: they open it and sign in " +
      "on the Hala Dhafra website (or ask a Dhafra Youth helper to do it with them), and once confirmed they can start selling.",
  });
  return askJson<Who>(PERSONA, parts, {
    type: "OBJECT",
    properties: {
      heard_text: { type: "STRING" }, name: { type: "STRING" }, shop: { type: "STRING" }, spoken_ar: { type: "STRING" },
    },
    required: ["heard_text", "name", "shop", "spoken_ar"],
  });
}
