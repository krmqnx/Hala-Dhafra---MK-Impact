// Hala Dhafra seller assistant (v2): Telegram webhook + outbox delivery + weekly reports.
// Works on the Hala Dhafra website database (producers, products, orders, telegram_*).
// Deploy with verify_jwt = false. Endpoints:
//   POST /telegram-bot                 Telegram webhook (header X-Telegram-Bot-Api-Secret-Token)
//   POST /telegram-bot?action=tick     every minute from pg_cron (header x-cron-key): weekly reports + outbox
//   POST /telegram-bot?action=resume   from pg_cron when a message still waits for its answer (header x-cron-key)
//   POST /telegram-bot?action=site     webhook from the store backend (header x-bot-key): order.created
import { createClient } from "npm:@supabase/supabase-js@2";
import { b64encode, BusyError, isArabic, Part, speak, timings, toEnglish } from "./gemini.ts";
import { classify, draftListing, interpretReply, READY_ANSWERS } from "./brain.ts";
import { isClearYes, isLatinArabic, readPeriod, readReply, readShortcut, type Shortcut } from "./words.ts";

const TG_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
const CRON_KEY = Deno.env.get("CRON_KEY") ?? "";
const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://hala-dhafra-store.netlify.app").replace(/\/$/, "");
// The store's Bot API (Render). Linking and new products go through it so the site stays the owner of its data.
const SITE_API = (Deno.env.get("SITE_API_URL") ?? "https://hala-dhafra-api.onrender.com/api/v1").replace(/\/$/, "");
const BOT_API_KEY = Deno.env.get("BOT_API_KEY") ?? "";
const BOT_WEBHOOK_KEY = Deno.env.get("BOT_WEBHOOK_KEY") ?? "";
const HELPERS = (Deno.env.get("HELPER_CHAT_IDS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
// Weekly report: day (0=Sun..5=Fri), hour in Dubai time, every N weeks.
const REPORT_DAY = Number(Deno.env.get("REPORT_DAY") ?? 5);
const REPORT_HOUR = Number(Deno.env.get("REPORT_HOUR") ?? 18);
const REPORT_EVERY_WEEKS = Number(Deno.env.get("REPORT_EVERY_WEEKS") ?? 1);
const SELLER_SHARE = 0.85;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

// ================================================================ Telegram helpers
/** One Telegram request. When Telegram says "too many requests", wait as long as it asks (up to 20 s) and send again. */
async function telegram(method: string, init: () => RequestInit): Promise<any> {
  for (let i = 0; ; i++) {
    const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/${method}`, { method: "POST", ...init() });
    const j = await r.json();
    const wait = Number(j?.parameters?.retry_after ?? 0);
    if (j.ok || !wait || wait > 20 || i === 2) return j;
    await new Promise((res) => setTimeout(res, wait * 1000 + 200));
  }
}
async function tg(method: string, body: Record<string, unknown>) {
  const j = await telegram(method, () => ({ headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  if (!j.ok) console.error(method, JSON.stringify(j).slice(0, 300));
  return j.result;
}
async function tgFile(fileId: string): Promise<Uint8Array> {
  const f = await tg("getFile", { file_id: fileId });
  const r = await fetch(`https://api.telegram.org/file/bot${TG_TOKEN}/${f.file_path}`);
  return new Uint8Array(await r.arrayBuffer());
}
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function log(chat: number, direction: string, kind: string, content: string, producer?: string) {
  await db.from("telegram_log").insert({ chat_id: chat, producer_id: producer ?? null, direction, kind, content: content.slice(0, 4000) });
}

/**
 * Every answer is ONE voice note (sellers may not read). The caption carries the same
 * information as text for whoever can read it (HTML allowed), buttons go under it.
 */
// Reply language per chat ("ar" default, "en" when the seller writes or speaks English). Kept in telegram_state.lang.
const chatLang = new Map<number, string>();
const BUTTONS_EN: Record<string, string> = {
  "✅ انشر": "✅ Publish", "✏️ عدّل": "✏️ Edit", "❌ الغِ": "❌ Cancel", "✅ تأكيد": "✅ Confirm", "❌ لا": "❌ No",
  "🔗 افتح موقع هلا ظفرة": "🔗 Open Hala Dhafra", "✅ جاهز · Ready": "✅ Ready", "🖼️ استخدم هالصورة": "🖼️ Use this photo", "📷 خل صورتي": "📷 Keep mine",
  "📊 كيف البيع؟": "📊 My sales", "🛍️ منتجاتي": "🛍️ My products", "🛒 طلب تجريبي": "🛒 Test order", "🇬🇧 English": "🇦🇪 عربي", "🧪 جرّب الحين": "🧪 Try it now",
};
function detectLang(text?: string): string | undefined {
  if (!text || text.startsWith("/")) return undefined;
  const ar = (text.match(/[\u0600-\u06FF]/g) ?? []).length, en = (text.match(/[A-Za-z]/g) ?? []).length;
  if (/[\u0900-\u0DFF]|[ٹڈںےہھ]/.test(text)) return "en"; // Hindi, Malayalam, Urdu...: simple English
  if (en >= 3 && en > ar) return isLatinArabic(text) ? "ar" : "en";
  if (ar >= 2) return "ar";
  return undefined;
}
async function setLang(chat: number, lang?: string) {
  if (!lang || chatLang.get(chat) === lang) return;
  chatLang.set(chat, lang);
  await setState(chat, { lang });
}
async function loadLang(chat: number) {
  if (!chatLang.has(chat)) chatLang.set(chat, (await getState(chat)).lang ?? "ar");
  return chatLang.get(chat)!;
}

const speaking = new Map<string, Promise<Uint8Array>>();
/** The same words going to several chats at once are recorded once: it saves the free voice quota. */
function speakOnce(text: string) {
  let audio = speaking.get(text);
  if (!audio) {
    audio = speak(text).finally(() => speaking.delete(text));
    speaking.set(text, audio);
  }
  return audio;
}

/** Small store for work that never needs doing twice: recorded voices (as Telegram file ids) and translations. */
async function cacheKey(kind: string, text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return `${kind}:${Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, "0")).join("")}`;
}
async function cached(key: string) {
  const { data } = await db.from("telegram_cache").select("value").eq("key", key).maybeSingle();
  return data?.value as any;
}
async function keep(key: string, value: unknown) {
  await db.from("telegram_cache").upsert({ key, value });
}

let voiceMs = 0; // how long the last recording took: when the voices are slow, the next person gets the text sooner
/** `english`: ready English for the fixed replies everyone hears first, so they need no AI. The others are translated when needed. */
async function say(chat: number, spoken: string, caption?: string, extra: Record<string, unknown> = {}, english?: { spoken: string; caption: string }) {
  await tg("sendChatAction", { chat_id: chat, action: "record_voice" });
  if ((await loadLang(chat)) === "en") {
    if (isArabic(spoken) || (caption && isArabic(caption))) {
      const key = await cacheKey("en", `${spoken}\n${caption ?? ""}`);
      let t = english ?? await cached(key);
      if (!t) {
        t = await toEnglish(spoken, caption);
        if (t && !isArabic(t.spoken + t.caption)) await keep(key, t);
      }
      if (t) { spoken = t.spoken; caption = caption ? t.caption : undefined; }
    }
    const rm = extra.reply_markup as any;
    if (rm?.inline_keyboard) {
      extra = { ...extra, reply_markup: { inline_keyboard: rm.inline_keyboard.map((row: any[]) => row.map((b) => ({ ...b, text: BUTTONS_EN[b.text] ?? b.text }))) } };
    }
  }
  await log(chat, "out", "voice", spoken);
  const text = (caption ?? esc(spoken)).slice(0, 1024);
  let textSent = false;
  try {
    // The same words were recorded before (welcome, help, reports): Telegram already has the voice, so it goes out at once and for free.
    const key = await cacheKey("voice", spoken);
    const known = await cached(key);
    if (known?.file_id && await tg("sendVoice", { chat_id: chat, voice: known.file_id, caption: text, parse_mode: "HTML", ...extra })) {
      timings.voice_cached = (timings.voice_cached ?? 0) + 1;
      return;
    }
    // In a crowd the voices wait in a line. Nobody waits for that: the written answer (with its buttons) goes out first, the voice follows.
    const asked = Date.now();
    const recording = speakOnce(spoken);
    const late = await Promise.race([recording.then(() => false), new Promise<boolean>((res) => setTimeout(() => res(true), voiceMs > 9_000 ? 2_500 : 9_000))]);
    if (late) {
      textSent = !!(await tg("sendMessage", { chat_id: chat, text, parse_mode: "HTML", ...extra }));
      answeredAt.set(chat, Date.now());
      timings.text_first = (timings.text_first ?? 0) + 1;
    }
    const mp3 = await recording;
    voiceMs = Date.now() - asked;
    const form = () => {
      const fd = new FormData();
      fd.append("chat_id", String(chat));
      fd.append("voice", new Blob([mp3 as BlobPart], { type: "audio/mpeg" }), "hala.mp3");
      if (textSent) return fd;
      fd.append("caption", text);
      fd.append("parse_mode", "HTML");
      for (const [k, v] of Object.entries(extra)) fd.append(k, typeof v === "string" ? v : JSON.stringify(v));
      return fd;
    };
    const tu = Date.now();
    const j = await telegram("sendVoice", () => ({ body: form() }));
    timings.tg_send_ms = (timings.tg_send_ms ?? 0) + Date.now() - tu;
    if (!j.ok) throw new Error(JSON.stringify(j));
    const fileId = (j.result?.voice ?? j.result?.audio)?.file_id;
    if (fileId) await keep(key, { file_id: fileId });
  } catch (e) {
    console.error("voice failed, sending text", e);
    if (textSent) return;
    timings.text_fallback = (timings.text_fallback ?? 0) + 1;
    await tg("sendMessage", { chat_id: chat, text, parse_mode: "HTML", ...extra });
  }
}

// ================================================================ site Bot API
async function siteApi(method: string, path: string, body?: unknown) {
  // Render's free plan sleeps; the first call can take ~50 s, so allow a long timeout.
  const res = await fetch(SITE_API + path, {
    method, headers: { authorization: `Bearer ${BOT_API_KEY}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(90_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`site ${method} ${path} ${res.status} ${JSON.stringify(data).slice(0, 200)}`);
  return data;
}

// ================================================================ data helpers
async function producerOf(chat: number) {
  const { data } = await db.from("producers").select("*").eq("telegram_chat_id", chat).maybeSingle();
  if (data) return data;
  // Demo chats: linked to the shared demo store (sandbox_user is null) or to a judge account's private sandbox.
  const { data: demo } = await db.from("telegram_demo_links").select("sandbox_user, presenter, producers(*)").eq("chat_id", String(chat)).maybeSingle();
  if (!demo?.producers) return null;
  return { ...(demo.producers as any), sandbox_user: demo.sandbox_user, presenter: demo.presenter, demo: true };
}
/** Public products, plus a demo account's own private products. */
function scoped(q: any, p: any) {
  return p?.sandbox_user ? q.or(`manager_user_id.is.null,manager_user_id.eq.${p.sandbox_user}`) : q.is("manager_user_id", null);
}
async function getState(chat: number) {
  const { data } = await db.from("telegram_state").select("*").eq("chat_id", chat).maybeSingle();
  return data ?? { chat_id: chat, pending_photos: [], pending_text: null, awaiting_draft_id: null, onboarding: null };
}
async function setState(chat: number, patch: Record<string, unknown>) {
  await db.from("telegram_state").upsert({ chat_id: chat, ...patch, updated_at: new Date().toISOString() });
}
async function photoParts(ids: string[]): Promise<Part[]> {
  const parts: Part[] = [];
  for (const id of ids.slice(0, 3)) parts.push({ inlineData: { mimeType: "image/jpeg", data: b64encode(await tgFile(id)) } });
  return parts;
}
async function voicePart(fileId: string): Promise<Part> {
  return { inlineData: { mimeType: "audio/ogg", data: b64encode(await tgFile(fileId)) } };
}
const code = (n = 10) => {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => a[x % a.length]).join("");
};
const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => x.toString(16).padStart(2, "0")).join("");
const dubaiNow = () => new Date(Date.now() + 4 * 3600_000); // UTC+4, read with getUTC*
function nextThursday() {
  const d = dubaiNow();
  d.setUTCDate(d.getUTCDate() + ((4 - d.getUTCDay() + 7) % 7 || 7));
  return d.toISOString().slice(0, 10);
}
const aed = (n: number) => `${Math.round(n * 100) / 100}`;
const count = (n: number, one: string, two: string, many: string) =>
  n === 1 ? one : n === 2 ? two : `${n} ${many}`;
const shortName = (s: string) => String(s ?? "").split("·")[0].trim();

const LISTING_FIELDS = [
  "name_ar", "name_en", "category", "description_ar", "description_en", "story_ar", "story_en",
  "unit_ar", "unit_en", "price_aed", "price_from_seller", "price_reason_ar", "seasonal", "chilled", "stock_units",
] as const;
/** How many the seller has, or 0 if they did not say. */
const units = (l: any) => Number.isInteger(l?.stock_units) && l.stock_units > 0 && l.stock_units <= 100_000 ? l.stock_units as number : 0;
const okPrice = (l: any) => Number(l?.price_aed) >= 1 && Number(l?.price_aed) <= 100_000;
const pick = (o: any) => Object.fromEntries(LISTING_FIELDS.map((k) => [k, o?.[k]]));

function draftCaption(l: any, status = "مسودة تنتظر موافقتك") {
  return [
    `🌴 <b>${esc(l.name_ar)}</b> · ${esc(l.unit_ar)}`,
    `💰 <b>${esc(l.price_aed)} درهم</b>${l.price_from_seller ? "" : " (سعر مقترح)"}`,
    units(l) ? `📦 الكمية المتوفرة: ${units(l)}` : "",
    "",
    esc(l.description_ar),
    l.story_ar ? `\n📖 ${esc(l.story_ar)}` : "",
    "",
    `<i>${status}</i>`,
  ].join("\n");
}
const APPROVE_KB = (id: string) => ({
  inline_keyboard: [[
    { text: "✅ انشر", callback_data: `publish:${id}` },
    { text: "✏️ عدّل", callback_data: `edit:${id}` },
    { text: "❌ الغِ", callback_data: `reject:${id}` },
  ]],
});

// ================================================================ account linking


/** The public code in the QR: everyone tries the bot as this shared demo store. Same rule as DEMO_STORE_CODE in the API. */
const DEMO_STORE = "umm-salem", DEMO_STORE_CODE = "552026";
const MENU_KB = { inline_keyboard: [
  [{ text: "📊 كيف البيع؟", callback_data: "ask:report" }, { text: "🛍️ منتجاتي", callback_data: "ask:products" }],
  [{ text: "🛒 طلب تجريبي", callback_data: "ask:order" }, { text: "🇬🇧 English", callback_data: "ask:lang" }],
] };

/** Joins the demo store in the database itself, so the QR works even while the store's server is asleep or down. */
async function linkDemoStore(chat: number) {
  const { error: e1 } = await db.from("producers").update({ telegram_chat_id: null }).eq("telegram_chat_id", chat);
  const { error: e2 } = await db.from("telegram_demo_links").upsert(
    { chat_id: String(chat), producer_id: DEMO_STORE, sandbox_user: null, linked_at: new Date().toISOString() }, { onConflict: "chat_id" });
  if (e1 || e2) throw e1 ?? e2;
  await setState(chat, { onboarding: null });
  const p = await producerOf(chat);
  await log(chat, "event", "linked", `demo store -> ${p?.id}`, p?.id);
  return welcomeLinked(chat, p);
}

async function linkFromSite(chat: number, msg: any, c: string) {
  if (c === DEMO_STORE_CODE) return linkDemoStore(chat);
  if (!/^\d{6}$/.test(c)) {
    return say(chat, "هالرابط قديم. افتح لوحة متجرك في موقع هلا ظفرة واضغط زر اربط حسابي على تيليجرام.");
  }
  await tg("sendChatAction", { chat_id: chat, action: "typing" });
  const r = await siteApi("POST", "/bot/link/code", {
    code: c, telegram_user_id: String(msg.from?.id ?? chat), chat_id: String(chat),
    telegram_name: ([msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") || "Telegram").slice(0, 80),
  });
  if (r.status !== "linked") {
    return say(chat, "هالرابط انتهى أو مستخدم من قبل. افتح لوحة متجرك في موقع هلا ظفرة واضغط زر اربط حسابي على تيليجرام مرة ثانية.");
  }
  await setState(chat, { onboarding: null });
  const p = await producerOf(chat);
  await log(chat, "event", "linked", `site code -> ${r.producer?.id}`, r.producer?.id);
  return welcomeLinked(chat, p ?? r.producer);
}

async function welcomeLinked(chat: number, p: any) {
  if (p?.demo) return say(chat,
    `هلا والله وحياك الله. هذي نسخة تجريبية من مساعد هلا ظفرة، وأنت الحين تبيع باسم ${p?.name_ar ?? ""}. ` +
      "جرّب تصوّر أي منتج وترسل الصورة وبعدها فويس عنه، أو اسألني كيف البيع، أو اضغط على الأمر تست أوردر عشان يجيك طلب تجريبي. وأي منتج تنشره هنا يطلع في متجر هلا ظفرة على طول.",
    `🧪 <b>وضع التجربة</b>\nالمتجر: ${esc(p?.name_ar)}\n\n📸 صورة + 🎙️ فويس = منتج جديد يظهر في المتجر\n🎙️ «كيف البيع؟» = تقرير\n/testorder = طلب تجريبي يوصلك`,
    { reply_markup: MENU_KB },
    { spoken: `Welcome! This is a trial of the Hala Dhafra assistant, and right now you are selling as ${p?.name_en ?? "our sample seller"}. ` +
        "Take a photo of any product, send it, then tell me about it by voice. Or ask me how sales are going, or press Test order to get a trial order. Anything you publish here appears in the Hala Dhafra store right away.",
      caption: `🧪 <b>Trial mode</b>\nStore: ${esc(p?.name_en)}\n\n📸 photo + 🎙️ voice = a new product in the store\n🎙️ “How are my sales?” = report\n/testorder = a trial order comes to you` });
  return say(chat,
    `هلا والله يا ${p?.name_ar ?? ""}. تم ربط حسابك في هلا ظفرة. الحين إذا تبى تبيع شي، صوّره وأرسل لي الصورة وبعدها فويس عنه. ` +
      "وأي طلب يجيك بقولك عنه، وكل أسبوع برسل لك تقرير بيعك.",
    `✅ <b>تم ربط حسابك</b>\nالمتجر: ${esc(p?.name_ar)}\n\n📸 صورة + 🎙️ فويس = منتج جديد\n🎙️ «كيف البيع؟» = تقرير`);
}

/** Unknown chat: the seller links from the website (one tap), or sends the 6-digit backup code here. */
async function onboard(chat: number, msg: any, _state: any, text?: string, _voiceId?: string) {
  const digits = text?.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\s/g, "");
  if (digits && /^\d{6}$/.test(digits)) return linkFromSite(chat, msg, digits);
  return say(chat,
    "هلا والله وحياك الله. أنا مساعدك في هلا ظفرة. عشان أعرفك، ادخل لوحة متجرك في موقع هلا ظفرة واضغط زر اربط حسابي على تيليجرام، وبيرجعك لي على طول. وإذا طلع لك رقم من ست خانات، أرسله لي هنا. وإذا تبى تجرب بس، اضغط جرّب الحين.",
    "👋 <b>هلا والله!</b>\nافتح لوحة متجرك في الموقع واضغط «اربط حسابي على تيليجرام».\nأو أرسل الرقم (6 خانات) هنا.\n\n🧪 تبى تجرب بس؟ اضغط «جرّب الحين».",
    { reply_markup: { inline_keyboard: [[{ text: "🧪 جرّب الحين", callback_data: "ask:demo" }], [{ text: "🔗 افتح موقع هلا ظفرة", url: `${SITE_URL}/#login` }]] } },
    { spoken: "Welcome! I am your assistant at Hala Dhafra. If you just want to try me, press Try it now. If you have a store, open your store dashboard on our website and press Link my Telegram.",
      caption: "👋 <b>Welcome!</b>\n🧪 Just want to try? Press “Try it now”.\n🔗 Have a store? Press “Link my Telegram” in your store dashboard, or send the 6-digit code here." });
}

// ================================================================ clean product photo
const PHOTO_BUCKET = "bot-photos";
const PHOTO_SERVICE = Deno.env.get("PHOTO_SERVICE_URL") ?? ""; // address of the hala-photo Worker; without it the photo step is skipped

/** The product on our Al Dhafra backdrop, or null if it could not be made. The photo service reads it through a private link that lives two minutes. */
async function cleanPhoto(draftId: string, fileId: string): Promise<Uint8Array | null> {
  const t0 = Date.now();
  const store = db.storage.from(PHOTO_BUCKET);
  const path = `${draftId}.jpg`;
  const image = await tgFile(fileId);
  const upload = () => store.upload(path, image, { contentType: "image/jpeg", upsert: true });
  let { error } = await upload();
  if (error) {
    await db.storage.createBucket(PHOTO_BUCKET, { public: false });
    ({ error } = await upload());
    if (error) throw error;
  }
  try {
    const { data, error: signError } = await store.createSignedUrl(path, 120);
    if (signError) throw signError;
    const r = await fetch(`${PHOTO_SERVICE}?u=${encodeURIComponent(data.signedUrl)}`, { signal: AbortSignal.timeout(25_000) });
    if (!r.ok) throw new Error(`photo service ${r.status} ${(await r.text()).slice(0, 200)}`);
    return new Uint8Array(await r.arrayBuffer());
  } finally {
    timings.photo_ms = Date.now() - t0;
    await store.remove([path]);
  }
}

/** Shows the clean photo next to the original. Nothing changes unless the seller picks it. */
async function offerCleanPhoto(chat: number, p: any, draftId: string, photo: Uint8Array) {
  const { data: draft } = await db.from("telegram_drafts").select("status").eq("id", draftId).maybeSingle();
  if (draft?.status !== "draft") return; // already published or cancelled
  const en = (await loadLang(chat)) === "en";
  const label = (text: string) => en ? BUTTONS_EN[text] : text;
  const fd = new FormData();
  fd.append("chat_id", String(chat));
  fd.append("photo", new Blob([photo as BlobPart], { type: "image/jpeg" }), "clean.jpg");
  fd.append("caption", en
    ? "Your product on an Al Dhafra background. The product itself is not changed. Check that nothing is missing, then choose. If you don't choose, we use your own photo."
    : "هذا منتجك بخلفية من الظفرة، والمنتج نفسه ما تغير. تأكد إن ما نقص منه شي، واختر. وإذا ما اخترت، بننشر صورتك الأصلية.");
  fd.append("reply_markup", JSON.stringify({ inline_keyboard: [[
    { text: label("🖼️ استخدم هالصورة"), callback_data: `photo:${draftId}` },
    { text: label("📷 خل صورتي"), callback_data: `keep:${draftId}` },
  ]] }));
  const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendPhoto`, { method: "POST", body: fd });
  if (!r.ok) throw new Error(`sendPhoto ${r.status} ${(await r.text()).slice(0, 200)}`);
  await log(chat, "event", "photo_offered", draftId, p.id);
}

/** One phone can't use up the free quota of the whole audience. The presenters' phones have no limit. */
const LIMIT_MINUTE = 8, LIMIT_DAY = 60;
async function overLimit(chat: number, p: any): Promise<boolean> {
  if (p.presenter) return false;
  const used = async (ms: number) => (await db.from("telegram_log").select("id", { count: "exact", head: true })
    .eq("chat_id", chat).eq("kind", "heard").gte("created_at", new Date(Date.now() - ms).toISOString())).count ?? 0;
  const [minute, day] = await Promise.all([used(60_000), used(864e5)]);
  if (minute < LIMIT_MINUTE && day < LIMIT_DAY) return false;
  await log(chat, "event", "limited", `${minute} a minute, ${day} a day`, p.id);
  await say(chat, day >= LIMIT_DAY
    ? "ما شاء الله عليك، جربت وايد اليوم. خلنا نكمل باجر، والأزرار تحت شغالة."
    : "شوي شوي الله يحفظك، عطني دقيقة وأرسل لي مرة ثانية.", undefined, { reply_markup: MENU_KB });
  return true;
}

// ================================================================ listing flow
/** The photo is here, but the words said nothing about the product. */
function askWhatIsIt(chat: number) {
  return say(chat, "صورتك عندي. متى ما تجهز، قول لي شو هالمنتج وكم سعره، وإذا ما تباه قول لي كنسل.", undefined, {},
    { spoken: "I still have your photo. When you are ready, tell me what it is and the price, or say cancel.",
      caption: "📸 I still have your photo. Tell me what it is and the price, or say “cancel”." });
}
async function makeDraft(chat: number, p: any, photos: string[], text?: string, voiceId?: string) {
  if (await overLimit(chat, p)) return;
  await tg("sendChatAction", { chat_id: chat, action: "typing" });
  const { data: similar } = await db.from("products").select("name_ar, price_aed").eq("archived", false).limit(40);
  const d = await draftListing({
    photos: await photoParts(photos),
    voice: voiceId ? await voicePart(voiceId) : undefined,
    text,
    sellerName: p.name_ar,
    similar: (similar ?? []).map((x: any) => ({ name_ar: x.name_ar, unit_ar: "", price_aed: Number(x.price_aed) })),
  });
  await log(chat, "in", "heard", d.heard_text, p.id);
  if (d.is_product && d.describes_product === false) return askWhatIsIt(chat); // "wait", a greeting...: the photo stays
  if (!d.is_product) {
    await setState(chat, { pending_photos: [], pending_text: null, awaiting_draft_id: null });
    return say(chat, d.spoken_ar);
  }
  const { data: draft, error } = await db.from("telegram_drafts").insert({
    producer_id: p.id, chat_id: chat, listing: pick(d), status: "draft", photo_file_ids: photos, source_text: d.heard_text,
  }).select().single();
  if (error) throw error;
  await setState(chat, { pending_photos: [], pending_text: null, awaiting_draft_id: draft.id });
  const mismatch = d.photo_matches === false;
  if (mismatch) await log(chat, "event", "photo_mismatch", `${d.name_ar} / photo: ${d.photo_shows_ar ?? ""}`, p.id);
  const warn = mismatch
    ? `\n\n⚠️ <b>الصورة لا تطابق الكلام</b>: تبدو ${esc(d.photo_shows_ar ?? "منتجًا آخر")}. أرسل الصورة الصحيحة، أو اضغط «انشر» إذا كانت صحيحة.`
    : "";
  const clean = mismatch || !PHOTO_SERVICE ? null : cleanPhoto(draft.id, photos[0]).catch((e) => { console.error("clean photo failed", e); return null; });
  // The photo and the voice reply are sent together, so the seller waits for one step instead of two.
  await Promise.all([
    tg("sendPhoto", { chat_id: chat, photo: photos[0], caption: draftCaption(d) + warn, parse_mode: "HTML" }),
    say(chat, d.spoken_ar, `🎙️ ${esc(d.spoken_ar)}`, { reply_markup: APPROVE_KB(draft.id) }),
  ]);
  const cleaned = await clean;
  if (cleaned) await offerCleanPhoto(chat, p, draft.id, cleaned).catch((e) => console.error("clean photo offer failed", e));
}

async function publish(chat: number, p: any, draftId: string, approvalText: string, voiceId?: string) {
  // Claim the draft atomically: only ONE update (double tap, Telegram retry, button + voice) can move it
  // from "draft" to "publishing". Everyone else gets null and stays silent, so the seller hears "published" once.
  const { data: draft } = await db.from("telegram_drafts").update({ status: "publishing" })
    .eq("id", draftId).eq("producer_id", p.id).eq("status", "draft").select("*").maybeSingle();
  if (!draft) return null;
  try { return await publishClaimed(chat, p, draftId, draft, approvalText, voiceId); }
  catch (e) {
    await db.from("telegram_drafts").update({ status: "draft" }).eq("id", draftId).eq("status", "publishing");
    throw e;
  }
}

async function publishClaimed(chat: number, p: any, draftId: string, draft: any, approvalText: string, voiceId?: string) {
  const l = draft.listing;
  const img = await tgFile(draft.photo_file_ids[0]);
  const unitAr = l.unit_ar ? ` · ${l.unit_ar}` : "";
  const unitEn = l.unit_en ? ` · ${l.unit_en}` : "";
  const created = await siteApi("POST", "/bot/products", {
    telegram_chat_id: String(chat),
    name_ar: `${l.name_ar}${unitAr}`.slice(0, 80), name_en: `${l.name_en}${unitEn}`.slice(0, 80),
    desc_ar: [l.description_ar, l.story_ar].filter(Boolean).join(" ").slice(0, 600) || l.name_ar,
    desc_en: [l.description_en, l.story_en].filter(Boolean).join(" ").slice(0, 600) || l.name_en,
    price_aed: Math.round(Number(l.price_aed) * 100) / 100,
    category: ["dates", "honey", "food", "crafts"].includes(l.category) ? l.category : "food",
    ...(units(l) ? { stock: units(l) } : {}),
    chilled: !!l.chilled, in_season: !!l.seasonal,
    image: `data:image/jpeg;base64,${b64encode(img)}`,
    approval: { text: approvalText.slice(0, 10000) || "approved", ...(voiceId ? { voice_file_id: voiceId } : {}), approved_at: new Date().toISOString() },
  });
  const productId: string = created.product_id;
  await db.from("telegram_drafts").update({
    status: "published", product_id: productId, approval_text: approvalText, approval_voice_file_id: voiceId ?? null,
    approved_at: new Date().toISOString(),
  }).eq("id", draftId);
  await setState(chat, { awaiting_draft_id: null });
  await log(chat, "event", "approved", `${draftId} -> ${productId}: ${approvalText}`, p.id);
  for (const h of HELPERS) {
    await tg("sendPhoto", {
      chat_id: Number(h), photo: draft.photo_file_ids[0], parse_mode: "HTML",
      caption: `📸 منتج جديد من <b>${esc(p.name_ar)}</b>: ${esc(l.name_ar)} (${esc(l.price_aed)} درهم).\nيحتاج صور حقيقية من شباب الظفرة.`,
    });
  }
  return { productId, name: l.name_ar };
}

/** The store did not take the product (its server is slow or down): the draft is kept and the publish button comes back. */
function publishFailed(chat: number, draftId: string, e: unknown) {
  console.error("publish failed", e);
  return log(chat, "event", "publish_failed", String(e)).then(() =>
    say(chat, "الموقع بطيء شوي الحين، بس منتجك محفوظ عندي. جرّب تضغط انشر بعد شوي.",
      "⏳ الموقع بطيء الحين، والمنتج محفوظ.\nاضغط «انشر» بعد شوي.", { reply_markup: APPROVE_KB(draftId) }));
}
/** The shop needs a real price. */
function askPrice(chat: number) {
  return say(chat, "قبل ما أنشره، كم تبى سعره؟ لازم يكون من درهم وفوق.", undefined, {},
    { spoken: "Before I publish it, what price do you want? It must be at least one dirham.", caption: "💰 What price do you want? At least 1 AED." });
}

/** Returns "ask" when the message is not about the waiting product: then it is answered like any other message. */
async function handleApprovalReply(chat: number, p: any, state: any, text?: string, voiceId?: string) {
  const { data: draft } = await db.from("telegram_drafts").select("*").eq("id", state.awaiting_draft_id).single();
  if (!draft) {
    await setState(chat, { awaiting_draft_id: null });
    return say(chat, "ما لقيت المسودة. أرسل صورة المنتج مرة ثانية الله يحفظك.");
  }
  const name = draft.listing.name_ar, nameEn = draft.listing.name_en || name;
  // A plain "yes", "no" or "later" needs no AI.
  let reply = text ? readReply(text) : null;
  let r: any = { decision: reply === "yes" ? "approve" : "unclear", heard_text: text ?? "", updated: null, spoken_ar: `تم، الله يبارك لك. ${name} صار الحين على موقع هلا ظفرة.` };
  if (!reply) {
    if (await overLimit(chat, p)) return;
    r = await interpretReply(draft.listing, voiceId ? await voicePart(voiceId) : undefined, text);
    if (r.decision === "question") return "ask";
    // The AI may be too quick to hear a yes. What was said is read again word by word, and a doubt means we ask.
    const again = readReply(r.heard_text || text || "");
    if (r.decision !== "edit" && again && again !== "yes") reply = again;
    else if (r.decision === "approve") {
      const was = pick(draft.listing), now = pick(r.updated ?? was);
      if (Number(now.price_aed) !== Number(was.price_aed) || units(now) !== units(was)) r.decision = "edit";
      else if (!isClearYes(r.heard_text || text || "")) reply = "polite";
    }
  }
  await log(chat, "in", "heard", `${reply && reply !== "yes" ? reply : r.decision}: ${r.heard_text}`, p.id);
  const buttons = { reply_markup: APPROVE_KB(draft.id) };
  if (reply === "polite") {
    return say(chat, `الله يسلمك. للحين ما نشرت ${name}. تباني أنشره؟`, `❓ <b>${esc(name)}</b> ما انتشر للحين. أنشره؟`, buttons,
      { spoken: `Just to be sure: ${nameEn} is not published yet. Shall I publish it?`, caption: `❓ <b>${esc(nameEn)}</b> is not published yet. Shall I publish it?` });
  }
  if (reply === "later") {
    return say(chat, `على راحتك. ${name} محفوظ عندي وما بنشره لين تقول لي.`, `💾 <b>${esc(name)}</b> محفوظ. متى ما تجهز اضغط «انشر».`, buttons,
      { spoken: `Take your time. ${nameEn} is saved, and I will not publish it until you tell me.`, caption: `💾 <b>${esc(nameEn)}</b> is saved. Press “Publish” when you are ready.` });
  }
  if (reply === "refuse") {
    return say(chat, "تمام، ما بنشره جي. شو تبى أغير: الاسم ولا السعر ولا الكمية؟ وإذا ما تباه بالمرة، اضغط الغِ.", "✏️ شو أغير؟ الاسم، السعر، الكمية أو الوصف\n❌ ما تباه؟ اضغط «الغِ»", buttons,
      { spoken: "Okay, I will not publish it like this. What should I change: the name, the price or the quantity? If you don't want it at all, press Cancel.", caption: "✏️ What should I change? The name, price, quantity or description\n❌ Don't want it? Press “Cancel”" });
  }
  if (reply === "no") {
    r.decision = "reject";
    r.spoken_ar = "تمام، ما بنشره. إذا تبى نسويه من جديد أرسل الصورة مرة ثانية.";
  }
  if (r.decision === "edit" && r.allowed === false) {
    return say(chat, "السموحة، هالكلام ما أقدر أكتبه في المتجر. خلنا نكتب شي زين عن منتجك.", undefined, buttons,
      { spoken: "Sorry, I can't write that in the store. Let us write something nice about your product.", caption: "🙏 I can't write that in the store. Let us write something nice about your product." });
  }
  if (r.decision === "approve") {
    if (!okPrice(draft.listing)) return askPrice(chat);
    let done;
    try { done = await publish(chat, p, draft.id, r.heard_text || text || "", voiceId); }
    catch (e) { return publishFailed(chat, draft.id, e); }
    if (!done) return; // already published by another update: don't announce twice
    return say(chat, r.spoken_ar, `✅ <b>${esc(done?.name ?? draft.listing.name_ar)}</b> صار على موقع هلا ظفرة\n${SITE_URL}/#shop`);
  }
  if (r.decision === "edit") {
    if (!okPrice(r.updated)) return askPrice(chat);
    await db.from("telegram_drafts").update({ listing: pick(r.updated) }).eq("id", draft.id).eq("status", "draft");
    await tg("sendPhoto", { chat_id: chat, photo: draft.photo_file_ids[0], caption: draftCaption(r.updated, "بعد التعديل، تنتظر موافقتك"), parse_mode: "HTML" });
    return say(chat, r.spoken_ar, `🎙️ ${esc(r.spoken_ar)}`, { reply_markup: APPROVE_KB(draft.id) });
  }
  if (r.decision === "reject") {
    await db.from("telegram_drafts").update({ status: "rejected" }).eq("id", draft.id);
    await setState(chat, { awaiting_draft_id: null });
  }
  return say(chat, r.spoken_ar, undefined, r.decision === "unclear" ? buttons : {});
}

// ================================================================ reports (numbers from the database, spoken by template)
type Line = { order_id: string; ref: string; product_id: string; quantity: number; unit_price: number; ready: boolean };
async function salesLines(producer: string, days: number): Promise<Line[]> {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const { data } = await db.rpc("telegram_producer_sales", { p_producer: producer, p_since: since });
  return (data ?? []) as Line[];
}
async function productNames(ids: string[]) {
  if (!ids.length) return {} as Record<string, string>;
  const { data } = await db.from("products").select("id, name_ar").in("id", ids);
  return Object.fromEntries((data ?? []).map((x: any) => [x.id, x.name_ar])) as Record<string, string>;
}

async function salesReport(chat: number, p: any, days = 7, weekly = false) {
  const lines = await salesLines(p.id, days);
  const orders = new Set(lines.map((l) => l.order_id)).size;
  const items = lines.reduce((a, l) => a + l.quantity, 0);
  const total = lines.reduce((a, l) => a + l.quantity * Number(l.unit_price), 0);
  const share = total * SELLER_SHARE;
  const byProduct: Record<string, number> = {};
  for (const l of lines) byProduct[l.product_id] = (byProduct[l.product_id] ?? 0) + l.quantity;
  const names = await productNames(Object.keys(byProduct));
  const top = Object.entries(byProduct).sort((a, b) => b[1] - a[1])[0];
  const waiting = new Set((await salesLines(p.id, 60)).filter((l) => !l.ready).map((l) => l.order_id)).size;
  const period = days === 1 ? "اليوم" : days <= 7 ? "هالأسبوع" : days <= 14 ? "هالأسبوعين" : days <= 31 ? "هالشهر" : "من البداية";

  let spoken = weekly ? "هلا والله، هذا تقريرك من هلا ظفرة. " : "";
  if (!orders) {
    spoken += `${period} ما جاك طلب للحين. لا تشيل هم، جرّب تضيف صورة أوضح لمنتجك أو تطلب من شباب الظفرة يساعدونك، والخير جاي إن شاء الله.`;
  } else {
    spoken += `${period} جاك ${count(orders, "طلب واحد", "طلبين", "طلبات")}، وبعت ${count(items, "قطعة وحدة", "قطعتين", "قطع")}. ` +
      `مجموع البيع ${aed(total)} درهم، ونصيبك منه ${aed(share)} درهم.` +
      (top ? ` وأكثر شي انطلب ${shortName(names[top[0]] ?? "منتجك")}.` : "");
  }
  if (waiting) spoken += ` وعندك ${count(waiting, "طلب واحد لازم تجهزه", "طلبين لازم تجهزهم", "طلبات لازم تجهزها")} لقافلة الخميس.`;

  const caption = [
    `📊 <b>${weekly ? "التقرير الدوري" : "تقرير البيع"}: ${period}</b>`,
    `الطلبات: ${orders} · القطع: ${items}`,
    `مجموع البيع: ${aed(total)} درهم`,
    `نصيبك (85%): <b>${aed(share)} درهم</b>`,
    top ? `الأكثر طلبًا: ${esc(names[top[0]] ?? top[0])} (${top[1]})` : "",
    waiting ? `🚚 طلبات تنتظر التجهيز: ${waiting}` : "",
  ].filter(Boolean).join("\n");
  return say(chat, spoken, caption);
}

async function prepareReport(chat: number, p: any) {
  const waiting = (await salesLines(p.id, 60)).filter((l) => !l.ready);
  const names = await productNames([...new Set(waiting.map((l) => l.product_id))]);
  const sum: Record<string, number> = {};
  for (const l of waiting) sum[l.product_id] = (sum[l.product_id] ?? 0) + l.quantity;
  const entries = Object.entries(sum);
  const spoken = entries.length
    ? `لقافلة الخميس الجاي جهّز: ${entries.map(([id, q]) => `${q} من ${shortName(names[id] ?? "منتجك")}`).join("، و")}. ولما تخلص اضغط جاهز تحت كل طلب.`
    : "ما عندك طلبات تنتظر التجهيز الحين. أول ما يجيك طلب بقولك.";
  return say(chat, spoken,
    `🚚 <b>قافلة الخميس ${nextThursday()}</b>\n${entries.map(([id, q]) => `• ${esc(names[id] ?? id)} × ${q}`).join("\n") || "ما في طلبات تنتظر التجهيز."}`);
}

async function productsReport(chat: number, p: any) {
  const { data } = await scoped(db.from("products").select("name_ar, price_aed").eq("producer_id", p.id).eq("archived", false), p);
  const list = data ?? [];
  const spoken = list.length
    ? `عندك ${count(list.length, "منتج واحد", "منتجين", "منتجات")} على الموقع: ${list.map((x: any) => `${shortName(x.name_ar)} بـ ${aed(Number(x.price_aed))} درهم`).join("، و")}.`
    : "ما عندك منتجات على الموقع للحين. صوّر منتجك وأرسل لي الصورة ونبدأ.";
  return say(chat, spoken,
    `🛍️ <b>منتجاتك على الموقع</b>\n${list.map((x: any) => `• ${esc(x.name_ar)}: ${aed(Number(x.price_aed))} درهم`).join("\n") || "لا يوجد بعد."}`);
}

// ================================================================ orders and outbox
async function notifyOrder(chat: number, p: any, orderId: string) {
  const { data: o } = await db.from("orders").select("id, ref, items").eq("id", orderId).single();
  if (!o) return;
  const mine = (o.items as any[]).filter((i) => i.producer_id === p.id);
  const names = await productNames(mine.map((i) => i.id));
  const total = mine.reduce((a, i) => a + i.quantity * Number(i.unit_price), 0);
  const what = mine.map((i) => `${i.quantity} من ${shortName(names[i.id] ?? "منتجك")}`).join("، و");
  await say(chat,
    `أبشرك، جاك طلب جديد: ${what}. المجموع ${aed(total)} درهم، ونصيبك ${aed(total * SELLER_SHARE)} درهم. جهّزه لقافلة الخميس، ولما يكون جاهز اضغط زر جاهز.`,
    [`🛒 <b>طلب جديد ${esc(o.ref)}</b>`, ...mine.map((i) => `• ${esc(names[i.id] ?? i.id)} × ${i.quantity}`),
      `المجموع: ${aed(total)} درهم · نصيبك: <b>${aed(total * SELLER_SHARE)} درهم</b>`, `🚚 قافلة الخميس ${nextThursday()}`].join("\n"),
    { reply_markup: { inline_keyboard: [[{ text: "✅ جاهز · Ready", callback_data: `ready:${o.id}` }]] } });
}

/** A demo order is announced to the presenters' phones, always, plus the few most recent demo chats. */
const DEMO_CHAT_LIMIT = 3;
/** An order placed on the website in a demo store: tell the presenters and the chats that used the bot as that seller in the last 24 hours. */
async function notifyDemoOrder(producerId: string, orderId: string) {
  const { data: recent, error } = await db.rpc("telegram_demo_alert_chats", { p_producer: producerId, n: DEMO_CHAT_LIMIT });
  if (error) throw error;
  const t0 = Date.now();
  await Promise.all((recent ?? []).map(async (row: { chat_id: string }) => {
    const chat = Number(row.chat_id);
    try {
      const p = await producerOf(chat);
      if (!p?.demo || p.id !== producerId) return; // the chat now belongs to a real store
      chatLang.delete(chat);
      await notifyOrder(chat, p, orderId);
      await log(chat, "event", "alert_timing", JSON.stringify({ total_ms: Date.now() - t0, ...timings }), p.id);
    } catch (e) { console.error("demo order notice failed", e); }
  }));
}

async function deliver(job: any) {
  const { data: p } = await db.from("producers").select("*").eq("id", job.producer_id).single();
  const chat = Number(p.telegram_chat_id);
  chatLang.delete(chat);
  if (job.kind === "order") await notifyOrder(chat, p, job.body.id);
  else if (job.kind === "weekly") await salesReport(chat, p, 7 * REPORT_EVERY_WEEKS, true);
  else if (job.kind === "linked") { await setState(chat, { onboarding: null }); await welcomeLinked(chat, p); }
  else if (job.kind === "notice") await say(chat, String(job.body.text ?? ""));
  await db.from("telegram_outbox").update({ sent_at: new Date().toISOString() }).eq("id", job.id);
}

async function queueWeekly() {
  const d = dubaiNow();
  if (d.getUTCDay() !== REPORT_DAY || d.getUTCHours() < REPORT_HOUR) return 0;
  const week = Math.floor((d.getTime() - Date.UTC(2026, 0, 2)) / (7 * 864e5));
  if (week % REPORT_EVERY_WEEKS !== 0) return 0;
  const ref = d.toISOString().slice(0, 10);
  const { data: ps } = await db.from("producers").select("id").not("telegram_chat_id", "is", null);
  if (!ps?.length) return 0;
  await db.from("telegram_outbox").upsert(ps.map((p: any) => ({ producer_id: p.id, kind: "weekly", ref, body: {} })),
    { onConflict: "producer_id,kind,ref", ignoreDuplicates: true });
  return ps.length;
}

async function tick() {
  const queued = await queueWeekly();
  const { data: jobs } = await db.rpc("telegram_claim_outbox", { n: 10 });
  let sent = 0;
  for (const job of jobs ?? []) {
    try { await deliver(job); sent++; } catch (e) { console.error("outbox job failed", job.id, e); }
  }
  return { queued, sent };
}

async function testOrder(chat: number, p: any) {
  const { data: ps } = await scoped(db.from("products").select("id, price_aed, chilled").eq("producer_id", p.id).eq("archived", false), p);
  if (!ps?.length) return say(chat, "ما عندك منتجات على الموقع للحين. أضف منتج أول وبعدين نجرب طلب.");
  let { data: buyer } = await db.from("users").select("id").eq("via", "demo").eq("name", "Telegram test buyer").maybeSingle();
  if (!buyer) {
    ({ data: buyer } = await db.from("users").insert({ name: "Telegram test buyer", via: "demo", role: "visitor", demo: true, lang: "ar" }).select("id").single());
  }
  const prod = ps[Math.floor(Math.random() * ps.length)];
  const qty = 1 + Math.floor(Math.random() * 3);
  const subtotal = qty * Number(prod.price_aed);
  const fee = subtotal >= 299 ? 0 : prod.chilled ? 18 : 12;
  const { data: order, error } = await db.from("orders").insert({
    ref: `Q-TG${hex(3).toUpperCase()}`, user_id: buyer!.id,
    items: [{ id: prod.id, quantity: qty, producer_id: p.id, unit_price: Number(prod.price_aed), ship: "qafila" }],
    subtotal, delivery_fee: fee, total: subtotal + fee, ship: "qafila", chilled: !!prod.chilled, pay_method: "cash",
    points_used: 0, points_earned: 0, eta: new Date(`${nextThursday()}T12:00:00+04:00`).toISOString(),
  }).select("id, ref").single();
  if (error) throw error;
  await db.from("order_events").insert({ order_id: order.id, stage: "placed" });
  // A demo chat is not the store's real chat: tell it directly instead of through the store's outbox.
  if (p.demo) return notifyOrder(chat, p, order.id);
  await db.from("telegram_outbox").insert({ producer_id: p.id, kind: "order", ref: order.ref, body: { id: order.id, ref: order.ref, test: true } });
  await tick();
}

// ================================================================ update router
const HELP_SPOKEN =
  "أنا مساعدك في هلا ظفرة. إذا تبى تبيع شي، صوّره وأرسل لي الصورة، وبعدها أرسل فويس قول فيه شو هو وكم تبى سعره. " +
  "وإذا تبى تعرف بيعك قول لي: كيف البيع هالأسبوع، أو شو أجهز للقافلة، أو شو عندي على الموقع.";
const HELP_CAPTION =
  "🌴 <b>هلا ظفرة</b>\n📸 صورة + 🎙️ فويس ← منتج جديد\n🎙️ «كيف البيع؟» ← تقرير\n🎙️ «شو أجهز للقافلة؟» ← طلبات الخميس\n🎙️ «شو عندي على الموقع؟» ← منتجاتك";

const HELP_EN = {
  spoken: "I am your assistant at Hala Dhafra. To sell something, take a photo and send it, then tell me by voice what it is and the price. You can also ask me about your sales, your products, or what to prepare for the Qafila.",
  caption: "🌴 <b>Hala Dhafra</b>\n📸 photo + 🎙️ voice → a new product\n🎙️ “How are my sales?” → report\n🎙️ “What should I prepare for the Qafila?” → Thursday's orders\n🎙️ “What do I have in the store?” → your products",
};

/** The seller's real data for free questions. */
async function sellerFacts(p: any) {
  const period = async (days: number) => {
    const lines = await salesLines(p.id, days);
    const total = lines.reduce((a, l) => a + l.quantity * Number(l.unit_price), 0);
    return {
      days, orders: new Set(lines.map((l) => l.order_id)).size, items_sold: lines.reduce((a, l) => a + l.quantity, 0),
      sales_total_aed: Math.round(total * 100) / 100, seller_share_85_aed: Math.round(total * SELLER_SHARE * 100) / 100,
      platform_share_15_aed: Math.round(total * (1 - SELLER_SHARE) * 100) / 100,
    };
  };
  const recent = await salesLines(p.id, 60);
  const names = await productNames([...new Set(recent.map((l) => l.product_id))]);
  let productsQuery = scoped(db.from("products").select("id, name_ar, price_aed, stock, archived").eq("producer_id", p.id), p);
  // Demo stores: removed products are gone for good, so talking about them again means adding a new product.
  if (p.demo) productsQuery = productsQuery.eq("archived", false).limit(40); // an audience adds many trial products
  const { data: products } = await productsQuery;
  return {
    seller: { name: p.name_ar, area: p.area }, next_qafila: nextThursday(),
    products: (products ?? []).map((x: any) => ({ id: x.id, name: x.name_ar, price_aed: Number(x.price_aed), stock: x.stock, on_sale: !x.archived })),
    sales: [await period(7), await period(30), await period(365)],
    recent_order_lines: recent.slice(0, 15).map((l) => ({
      ref: l.ref, product: names[l.product_id] ?? l.product_id, quantity: l.quantity, unit_price_aed: Number(l.unit_price),
      line_total_aed: l.quantity * Number(l.unit_price), seller_share_aed: Math.round(l.quantity * Number(l.unit_price) * SELLER_SHARE * 100) / 100,
      prepared: l.ready,
    })),
  };
}

async function chatHistory(chat: number) {
  const { data: logs } = await db.from("telegram_log").select("direction, kind, content").eq("chat_id", chat)
    .in("direction", ["in", "out"]).order("created_at", { ascending: false }).limit(12);
  return (logs ?? []).reverse().filter((l: any) => l.content && !(l.direction === "in" && ["voice", "photo"].includes(l.kind)))
    .map((l: any) => `${l.direction === "in" ? "Seller" : "Assistant"}: ${String(l.content).slice(0, 300)}`).join("\n");
}

/** What the menu buttons and the plain commands do. No AI is needed for any of them. */
async function runShortcut(chat: number, p: any, what: string, days = 7) {
  if (what === "report") return salesReport(chat, p, days);
  if (what === "prepare") return prepareReport(chat, p);
  if (what === "products") return productsReport(chat, p);
  if (what === "order") return testOrder(chat, p);
  if (what === "lang") {
    await setLang(chat, (await loadLang(chat)) === "en" ? "ar" : "en");
    return p.demo ? welcomeLinked(chat, p) : say(chat, HELP_SPOKEN, HELP_CAPTION, {}, HELP_EN);
  }
}
async function handleMessage(msg: any, retry = false) {
  if (msg.chat?.type !== "private") return;
  const chat = msg.chat.id;
  const text: string | undefined = (msg.text ?? msg.caption)?.slice(0, 1500);
  const voiceId: string | undefined = msg.voice?.file_id ?? msg.audio?.file_id;
  const p = await producerOf(chat);
  if (!retry) await log(chat, "in", msg.photo ? "photo" : voiceId ? "voice" : "text", text ?? voiceId ?? "", p?.id);

  // /start <code> from the website's "Connect Telegram" button
  const start = text?.match(/^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{6,64})$/);
  if (start) return linkFromSite(chat, msg, start[1]);

  const state = await getState(chat);
  chatLang.set(chat, state.lang ?? "ar");
  await setLang(chat, detectLang(msg.photo ? undefined : text));
  if (!p) return onboard(chat, msg, state, msg.photo ? undefined : text, voiceId);

  if (text?.startsWith("/")) {
    const cmd = text.split(/[\s@]/)[0].toLowerCase();
    if (cmd === "/start" || cmd === "/help") return p.demo ? welcomeLinked(chat, p) : say(chat, `هلا والله يا ${p.name_ar}. ${HELP_SPOKEN}`, HELP_CAPTION);
    if (cmd === "/report") return salesReport(chat, p, 7);
    if (cmd === "/products") return productsReport(chat, p);
    if (cmd === "/qafila") return prepareReport(chat, p);
    if (cmd === "/testorder") return testOrder(chat, p);
    if (cmd === "/english" || cmd === "/en") { await setLang(chat, "en"); return say(chat, "Okay, from now on I will answer you in English. To go back to Arabic, send /arabic or just talk to me in Arabic."); }
    if (cmd === "/arabic" || cmd === "/ar") { await setLang(chat, "ar"); return say(chat, "تمام، من الحين برد عليك بالعربي."); }
    if (cmd === "/cancel") {
      await setState(chat, { pending_photos: [], pending_text: null, awaiting_draft_id: null });
      return say(chat, "تمام، لغيت اللي كنا نسويه. أرسل صورة إذا تبى تضيف منتج جديد.");
    }
  }

  if (msg.photo) {
    const fileId = msg.photo[msg.photo.length - 1].file_id;
    if (!retry || !state.pending_photos?.includes(fileId)) {
      const { data } = await db.rpc("telegram_append_photo", { p_chat: chat, p_file: fileId, p_group: msg.media_group_id ?? null });
      if (!data?.[0]?.first_in_group) return; // rest of an album
    }
    if (msg.media_group_id) await new Promise((r) => setTimeout(r, 2500));
    const fresh = await getState(chat);
    // What was said before the photo counts for half an hour; after that it was about something else.
    const recent = Date.now() - new Date(state.updated_at ?? 0).getTime() < 30 * 60_000;
    const desc = text || (recent && state.pending_text) || undefined;
    if (desc) return makeDraft(chat, p, fresh.pending_photos, desc);
    // A new photo is a new product: the next words are about it, not about the one that still waits (that one keeps its buttons).
    if (state.awaiting_draft_id) await setState(chat, { awaiting_draft_id: null });
    return say(chat,
      "وصلتني الصورة، ما شاء الله. الحين أرسل لي فويس، قول فيه شو هذا المنتج وكم الكمية، والسعر إذا تعرفه، وإذا ما تعرفه أنا أقترح لك سعر زين.",
      "📸 وصلت الصورة.\n🎙️ الحين أرسل فويس: شو المنتج؟ كم الكمية؟ كم السعر (اختياري)؟", {},
      { spoken: "I got the photo, it looks lovely. Now send me a voice note: what is it, how much is in it, and the price if you know it. If you don't, I will suggest a fair one.",
        caption: "📸 Photo received.\n🎙️ Now send a voice note: what is it? How much is in it? The price (optional)?" });
  }

  if (!text && !voiceId) return say(chat, HELP_SPOKEN, HELP_CAPTION, {}, HELP_EN);
  if ((msg.voice?.duration ?? msg.audio?.duration ?? 0) > 180) {
    return say(chat, "الفويس طويل عليّ شوي. قول لي المهم في دقيقة الله يحفظك.", undefined, {},
      { spoken: "That voice note is a little long for me. Please tell me the main thing in one minute.", caption: "🎙️ That voice note is too long for me. Please keep it under a minute." });
  }
  const common: Shortcut | null = text ? readShortcut(text) : null;
  if (common) return runShortcut(chat, p, common.what, common.days);
  if (state.awaiting_draft_id && await handleApprovalReply(chat, p, state, text, voiceId) !== "ask") return;
  if (!state.awaiting_draft_id && state.pending_photos?.length) {
    const reply = text ? readReply(text) : null;
    if (reply === "no") {
      await setState(chat, { pending_photos: [], pending_text: null });
      return say(chat, "تمام، لغيت اللي كنا نسويه. أرسل صورة إذا تبى تضيف منتج جديد.");
    }
    return reply ? askWhatIsIt(chat) : makeDraft(chat, p, state.pending_photos, text, voiceId);
  }

  if (await overLimit(chat, p)) return;
  await tg("sendChatAction", { chat_id: chat, action: "typing" });
  const [facts, history] = await Promise.all([sellerFacts(p), chatHistory(chat)]);
  const ready = text ? READY_ANSWERS.find((a) => a.ask.test(text)) : undefined;
  let it;
  try { it = await classify(voiceId ? await voicePart(voiceId) : undefined, text, facts, history, ready ? 1 : undefined); }
  catch (e) {
    if (!ready || !(e instanceof BusyError)) throw e;
    await log(chat, "event", "ready_answer", text!, p.id);
    return say(chat, ready.spoken, ready.caption);
  }
  await log(chat, "in", "heard", `${it.intent}: ${it.heard_text}`, p.id);
  if (voiceId) await setLang(chat, it.lang === "en" ? "en" : "ar");
  if (it.intent === "sales_report") return salesReport(chat, p, readPeriod(it.heard_text ?? "") ?? (it.period_days || 7));
  if (it.intent === "my_products") return productsReport(chat, p);
  if (it.intent === "orders_to_prepare") return prepareReport(chat, p);
  if (it.intent === "change_product") return askProductChange(chat, p, it);
  if (it.intent === "new_product") await setState(chat, { pending_text: it.heard_text });
  if (it.intent === "help") return say(chat, HELP_SPOKEN, HELP_CAPTION, {}, HELP_EN);
  if (it.intent === "question" || it.intent === "other") {
    return say(chat, it.spoken_ar || HELP_SPOKEN, it.caption_ar ? `💬 ${esc(it.caption_ar)}` : undefined,
      state.awaiting_draft_id ? { reply_markup: APPROVE_KB(state.awaiting_draft_id) } : {}); // the waiting product keeps its buttons
  }
  return say(chat, it.spoken_ar || HELP_SPOKEN);
}

// ================================================================ change or remove a product (always confirmed by a button)
async function askProductChange(chat: number, p: any, it: any) {
  const action = it.change_action || "";
  const { data: found } = it.product_id
    ? await db.from("products").select("id, name_ar, price_aed, stock, archived, demo_added").eq("id", it.product_id).eq("producer_id", p.id).filter("manager_user_id", p.sandbox_user ? "eq" : "is", p.sandbox_user ?? null).maybeSingle()
    : { data: null };
  // The shared demo store keeps its original products read-only.
  const prod = p.demo && !p.sandbox_user && !found?.demo_added ? null : found;
  const value = Number(it.new_value);
  const needsValue = action === "price" || action === "stock";
  const okValue = !needsValue || (Number.isFinite(value) && (action === "price" ? value >= 1 && value <= 100000 : value >= 0 && value <= 100000 && Number.isInteger(value)));
  // "Lower the price of the maamoul" about one of the demo store's own products: say why not. "I have 20 boxes at 45" is an offer, see below.
  const offer = /عندي|عندنا|ابيع|أبيع|نبيع|have|sell/i.test(it.heard_text ?? "");
  if (!prod && p.demo && found && !p.sandbox_user && (action === "remove" || action === "restore" || value === 0 || !offer)) {
    const n = shortName(found.name_ar);
    return say(chat, `${n} من منتجات المتجر الأساسية، وفي التجربة ما نغيرها. ضيف منتج من عندك، وتقدر تغير سعره وتشيله على كيفك.`,
      `🔒 <b>${esc(n)}</b> ثابت في وضع التجربة\n📸 أضف منتجك وغيّر فيه مثل ما تبى`);
  }
  if (!prod && p.demo) {
    // Demo stores: the store's real products can't be touched, so "I have 20 boxes of X at 45" becomes a new trial product.
    await setState(chat, { pending_text: it.heard_text });
    return say(chat, "تمام، بنضيفه منتج جديد في متجر التجربة. الحين صوّر المنتج وأرسل لي الصورة، وأنا أكتب الوصف وأجهزه لك.",
      "🆕 منتج جديد (تجربة)\n📸 أرسل صورة المنتج الحين");
  }
  if (!prod || !["remove", "restore", "price", "stock"].includes(action) || !okValue) {
    return say(chat, it.spoken_ar || "أي منتج تقصد؟ قول لي اسمه وشو تبى أغير فيه.");
  }
  const name = shortName(prod.name_ar);
  const detail = action === "remove" ? `${name} يختفي من الموقع، وتقدر ترجّعه بعدين`
    : action === "restore" ? `${name} يرجع على الموقع`
    : action === "price" ? `سعر ${name} يصير ${aed(value)} درهم بدل ${aed(Number(prod.price_aed))}`
    : `الكمية المتوفرة من ${name} تصير ${value}`;
  const data = action === "remove" ? `rm:${prod.id}` : action === "restore" ? `rs:${prod.id}` : `${action === "price" ? "pr" : "st"}:${prod.id}:${value}`;
  await log(chat, "event", "change_proposed", data, p.id);
  // The change is said in full: a seller who can't read must hear the new price before pressing.
  return say(chat, `${detail}. أكيد؟ اضغط تأكيد تحت.`, `✏️ <b>تأكيد</b>: ${esc(detail)}`,
    { reply_markup: { inline_keyboard: [[{ text: "✅ تأكيد", callback_data: data }, { text: "❌ لا", callback_data: `no:${prod.id}` }]] } });
}
async function applyProductChange(chat: number, p: any, action: string, id: string, raw?: string) {
  if (action === "no") return say(chat, "تمام، ما غيرت شي.");
  const body: Record<string, unknown> = { telegram_chat_id: String(chat) };
  if (action === "rm") body.archived = true;
  if (action === "rs") body.archived = false;
  if (action === "pr") body.price_aed = Math.round(Number(raw) * 100) / 100;
  if (action === "st") body.stock = Number(raw);
  try {
    const out = await siteApi("PATCH", `/bot/products/${encodeURIComponent(id)}`, body);
    const name = shortName(out?.name_ar ?? "المنتج");
    const spoken = action === "rm" ? `تم، شلت ${name} من الموقع. إذا تبى ترجعه قول لي رجّعه.`
      : action === "rs" ? `تم، ${name} رجع على الموقع.`
      : action === "pr" ? `تم، سعر ${name} صار ${aed(Number(raw))} درهم.`
      : `تم، الكمية المتوفرة من ${name} صارت ${raw}.`;
    await log(chat, "event", "product_change", `${action} ${id} ${raw ?? ""}`, p.id);
    return say(chat, spoken, `✅ ${esc(spoken)}`);
  } catch (e) {
    console.error("product change failed", e);
    return say(chat, "ما قدرت أغير المنتج الحين، جرّب بعد شوي.");
  }
}

const pressed = new Set<string>();
const seenUpdates = new Set<number>();
async function handleCallback(cb: any) {
  const chat = cb.message?.chat?.id;
  if (!chat || cb.from?.id !== chat) return;
  const isPublish = String(cb.data).startsWith("publish:"), isMenu = String(cb.data).startsWith("ask:");
  await tg("answerCallbackQuery", { callback_query_id: cb.id, ...(isPublish ? { text: "⏳ جاري النشر..." } : {}) });
  // One press only: remove the buttons at once, so a double tap or a late second tap cannot run the action twice.
  if (cb.message?.message_id && !isMenu) { // the menu stays, it can be used again
    await tg("editMessageReplyMarkup", { chat_id: chat, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
  }
  const key = `${chat}:${cb.message?.message_id}:${cb.data}`;
  if (pressed.has(key)) return;
  pressed.add(key);
  if (isMenu) setTimeout(() => pressed.delete(key), 4_000);
  if (pressed.size > 500) pressed.clear();
  chatLang.delete(chat);
  const p = await producerOf(chat);
  if (!p && cb.data === "ask:demo") return linkDemoStore(chat); // someone who opened the bot without the QR
  if (!p) return;
  const [action, id, raw] = String(cb.data).split(":");
  await log(chat, "in", "button", cb.data, p.id);
  if (action === "ask") return runShortcut(chat, p, id);
  if (["rm", "rs", "pr", "st", "no"].includes(action)) return applyProductChange(chat, p, action, id, raw);
  if (action === "ready") {
    const ok = (await db.rpc("telegram_producer_ready", { p_order: id, p_producer: p.id })).data;
    return say(chat, ok ? "الله يعطيك العافية. سجلت إن طلبك جاهز، وشباب الظفرة بيستلمونه للقافلة." : "ما لقيت هالطلب.",
      ok ? "✅ <b>جاهز</b>: سجلناه للقافلة." : "⚠️ ما لقيت الطلب.");
  }
  const { data: draft } = await db.from("telegram_drafts").select("id, status, listing").eq("id", id).eq("producer_id", p.id).maybeSingle();
  if (draft?.status === "publishing") return; // a publish for this draft is already running
  if (!draft || draft.status === "published" || draft.status === "rejected") {
    return say(chat, "هالمنتج خلصنا منه. إذا تبى تضيف شي جديد أرسل صورته.");
  }
  if (action === "keep") return;
  if (action === "photo") {
    const fileId = cb.message?.photo?.at(-1)?.file_id;
    if (!fileId) return;
    const { data: current } = await db.from("telegram_drafts").select("photo_file_ids").eq("id", id).single();
    const { data: changed } = await db.from("telegram_drafts").update({ photo_file_ids: [fileId, ...(current?.photo_file_ids ?? [])] })
      .eq("id", id).eq("status", "draft").select("id").maybeSingle();
    if (!changed) return;
    return say(chat, "تم، بنستخدم الصورة اليديدة. إذا كل شي تمام اضغط انشر.", "🖼️ بنستخدم الصورة اليديدة. إذا كل شي تمام اضغط «انشر».",
      { reply_markup: APPROVE_KB(id) });
  }
  if (action === "publish") {
    if (!okPrice(draft.listing)) {
      await setState(chat, { awaiting_draft_id: id });
      return askPrice(chat);
    }
    let done;
    try { done = await publish(chat, p, id, "ضغط زر: انشر"); }
    catch (e) { return publishFailed(chat, id, e); }
    if (!done) return; // another tap already published it: announce once only
    return say(chat, `تم، الله يبارك لك. ${done?.name ?? "المنتج"} صار الحين على موقع هلا ظفرة.`,
      `✅ <b>${esc(done?.name ?? "")}</b> صار على الموقع\n${SITE_URL}/#shop`);
  }
  if (action === "edit") {
    await setState(chat, { awaiting_draft_id: id });
    return say(chat, "أبشر، قول لي شو تبى أغير: الاسم ولا السعر ولا الكمية ولا الوصف؟");
  }
  if (action === "reject") {
    await db.from("telegram_drafts").update({ status: "rejected" }).eq("id", id);
    await setState(chat, { awaiting_draft_id: null });
    return say(chat, "تمام، ما بنشره. إذا تبى نسويه من جديد أرسل الصورة مرة ثانية.");
  }
}

/** Every message is written down before we tell Telegram "received", and ticked off once answered. If the free AI is full or this
 *  worker is stopped half way, a database job (every 15 s) picks the message up again. Nobody is left without an answer. */
const MAX_ATTEMPTS = 4;
const working = new Set<number>();
const answeredAt = new Map<number, number>();
let heartbeat: ReturnType<typeof setInterval> | undefined;
async function finish(id: number, patch: Record<string, unknown>) {
  const { error } = await db.from("telegram_updates").update(patch).eq("update_id", id);
  if (error) console.error("update status not saved", error);
}
async function handleUpdate(u: any, attempt = 1) {
  const t0 = Date.now();
  for (const k of Object.keys(timings)) delete timings[k];
  const chat = u.message?.chat?.id ?? u.callback_query?.message?.chat?.id;
  // A long wait is explained once, so the person does not think the bot has stopped.
  const patience = chat && attempt === 1 ? setTimeout(() => {
    if ((answeredAt.get(chat) ?? 0) >= t0) return; // the written answer is already there
    tg("sendMessage", { chat_id: chat, text: chatLang.get(chat) === "en"
      ? "⏳ Many people are trying the bot right now. Your message is safe, the answer is coming."
      : "⏳ وايد ناس يجربون البوت الحين. رسالتك وصلت، والرد ياي." }).catch(() => {});
    log(chat, "event", "patience", String(u.update_id)).catch(() => {});
  }, 20_000) : undefined;
  // While we work, say so every 5 s, once for all messages of this worker. A message whose worker went silent is picked up by another one.
  working.add(u.update_id);
  heartbeat ??= setInterval(async () => {
    if (!working.size) return;
    const { error } = await db.from("telegram_updates").update({ started_at: new Date().toISOString() }).in("update_id", [...working]);
    if (error) console.error("heartbeat failed", error);
  }, 5_000);
  try {
    if (u.message) await handleMessage(u.message, attempt > 1);
    else if (u.callback_query) await handleCallback(u.callback_query);
    if (chat) await log(chat, "event", "timing", JSON.stringify({ total_ms: Date.now() - t0, ...((answeredAt.get(chat) ?? 0) >= t0 ? { text_ms: answeredAt.get(chat)! - t0 } : {}), ...(attempt > 1 ? { attempt } : {}), ...timings }));
    await finish(u.update_id, { status: "done", body: null });
  } catch (e) {
    console.error("update failed", e);
    if (chat) await log(chat, "event", "error", String(e));
    // Full quota: wait for the next minute's. Any other error (a dropped connection): one more try before we say sorry.
    if (attempt < (e instanceof BusyError ? MAX_ATTEMPTS : 2)) {
      return finish(u.update_id, { status: "waiting", run_after: new Date(Date.now() + (e instanceof BusyError ? 10_000 : 1_000)).toISOString() });
    }
    if (chat) {
      await say(chat, "صار خطأ بسيط عندي، جرّب مرة ثانية بعد شوي الله يحفظك.").catch(() => {});
    }
    await finish(u.update_id, { status: "failed", body: null });
  } finally { clearTimeout(patience); working.delete(u.update_id); }
}
/** Messages that are waiting for free quota, or whose worker was stopped before answering. */
async function resumeUpdates() {
  const { data, error } = await db.rpc("telegram_claim_updates", { n: 12 });
  if (error) { console.error("resume failed", error); return 0; }
  for (const row of data ?? []) {
    // @ts-ignore EdgeRuntime is provided by Supabase
    EdgeRuntime.waitUntil(handleUpdate(row.body, row.attempts));
  }
  return data?.length ?? 0;
}

// ================================================================ HTTP entry
Deno.serve(async (req) => {
  const action = new URL(req.url).searchParams.get("action");
  if (action === "tick") {
    if (!CRON_KEY || req.headers.get("x-cron-key") !== CRON_KEY) return new Response("forbidden", { status: 403 });
    return Response.json(await tick());
  }
  if (action === "resume") {
    if (!CRON_KEY || req.headers.get("x-cron-key") !== CRON_KEY) return new Response("forbidden", { status: 403 });
    return Response.json({ resumed: await resumeUpdates() });
  }
  if (action === "site") {
    if (!BOT_WEBHOOK_KEY || req.headers.get("x-bot-key") !== BOT_WEBHOOK_KEY) return new Response("forbidden", { status: 403 });
    const ev = await req.json().catch(() => null);
    if (ev?.event === "order.created" && ev.data?.demo && ev.data?.producer_id && ev.data?.order?.id) {
      // @ts-ignore EdgeRuntime is provided by Supabase
      EdgeRuntime.waitUntil(notifyDemoOrder(ev.data.producer_id, ev.data.order.id)
        .catch((e) => console.error("demo order notice failed", e)));
    } else if (ev?.event === "order.created" && ev.data?.producer_id && ev.data?.order?.id) {
      // The outbox de-duplicates retries (unique producer/kind/ref); tick sends the voice note.
      await db.from("telegram_outbox").upsert(
        { producer_id: ev.data.producer_id, kind: "order", ref: String(ev.data.order.id), body: { id: ev.data.order.id } },
        { onConflict: "producer_id,kind,ref", ignoreDuplicates: true });
      // @ts-ignore EdgeRuntime is provided by Supabase
      EdgeRuntime.waitUntil(tick().catch((e) => console.error("tick after order failed", e)));
    }
    return Response.json({ ok: true });
  }
  if (!WEBHOOK_SECRET || req.headers.get("x-telegram-bot-api-secret-token") !== WEBHOOK_SECRET) {
    return new Response("forbidden", { status: 403 });
  }
  const update = await req.json();
  if (typeof update?.update_id === "number") {
    if (seenUpdates.has(update.update_id)) return new Response("ok");
    seenUpdates.add(update.update_id);
    if (seenUpdates.size > 1000) seenUpdates.clear();
    const { error } = await db.from("telegram_updates").insert({ update_id: update.update_id, body: update });
    if (error?.code === "23505") return new Response("ok"); // another worker already has it
    if (error) console.error("update not written down, answering anyway", error);
  }
  // @ts-ignore EdgeRuntime is provided by Supabase
  EdgeRuntime.waitUntil(handleUpdate(update));
  return new Response("ok");
});
