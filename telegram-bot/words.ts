// What a seller's short reply means, read word by word without AI. A product is published only on a clear yes:
// anything with a doubt in it (a condition, "later", "not", another price, a thank-you) gets a question back.

/** One spelling for every way of writing a word: no diacritics, one alef, no stretched letters ("نعممم"), no punctuation. */
export function plain(text: string): string {
  return text.toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[أإآٱ]/g, "ا").replace(/[ىئ]/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ء/g, "")
    .replace(/👍|👌|✅|💯/gu, " نعم ").replace(/👎|❌/gu, " لا ")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}؟?]+/gu, " ").replace(/[؟?]+/g, " ؟ ")
    .replace(/(\p{L})\1+/gu, "$1")
    .replace(/\s+/g, " ").trim();
}
const words = (list: string) => new Set(plain(list).split(" "));

const YES = words(`نعم اي ايه ايوه ايوا هيه هييه موافق موافقه موافقين تمام زين اوكي اوكيه اوك اكيد ماشي صح صحيح يلا طيب توكل
  انشر انشره انشرها انشروه انشريه نزله نزلها حطه حطها اعتمد اعتمده ابشر
  yes yep yeah yup ok okay sure publish confirm agreed agree correct perfect na3am naam tamam zain zein aywa eeh
  اه اها ايوي ايوا اجل بلي حسنا بالتاكيد بالتاكيد طبعا اوافق موافقون منيح مليح كويس كويسه واخا واه مزبوط مظبوط تمم انشروها ارفعه
  haan han ji theek thik sahi acha sige opo oo हाँ हां जी ठीक सही ہاں جی ٹھیک بالکل അതെ ശരി`);
const FILLER = words(`والله الله يا ولدي وليدي بوي بويه الغالي الغاليه حبيبي اخوي على في عالموقع الموقع بالموقع المتجر بالمتجر الحين الان
  كل شي كلشي التمام عليه به هو هي انا السعر سعره الوصف الاسم حلو حلوه جميل ممتاز وايد جي جيه جذي كذا كذي بسم خير بركه بركات وعلى عيل توكلنا متوكل من فضلك
  it now please the go ahead to on in store website is good great looks all that this thanks thank you i im its fine wallah
  يا باشا يابني يبني ابني حضرتك عم خيي خوي كتير اوي قوي جدا كتر خيرك لو سمحت من بالموقع هلق هلا هسه دلوقتي ده دي هاد هذا هذه هاي المنتج الاعلان
  hai h po ji है हैं ہے ہیں`);
const NEGATIVE = words(`لا لاء كلا ما مب موب مهب مهوب هب مش مو محب ماني مابا مابي مابغي مابغا مابيه ماباه no not dont nope never la mab mob
  مهو ماهو مهوش منيش مانيش مش لن لست ليس nahi nahin mat hindi huwag नहीं मत نہیں مت വേണ്ട ഇല്ല`);
const CANCEL = words(`كنسل كنسله كنسلها الغ الغي الغه الغيه الغها الغو هونت بطلت cancel stop delete`);
/** "ما أبا / لا تنشره": the verb that turns a no into "do not publish at all". */
const REFUSED = words(`ابا ابي ابغي ابغا اباه ابيه ابغاه اباها ابيها ابغاها اريد اريده اريدها تنشر تنشره تنشرها تنزله تنزلها تحطه تحطها
  مابا مابي مابغي مابغا مابيه ماباه want publish it that this
  عايز عايزه عاوز عاوزه عايزاه عايزها بدي بديش ياه ياها ودي ودنا اريدو تنشرو تنشروه تنشريه ان نشره نشرها النشر عايزينه chahiye चाहिए چاہیے
  मت करो karo करो کرو`);
const LATER = words(`بعدين باجر باكر بكره بشوف بفكر افكر عقب دقيقه لحظه لحظات اصبر صبر اصبري اشاور بشاور شوي شوية تالي الليله العصر الصبح مبعد
  برد بخبرك عليك لك خلني خليني later tomorrow wait moment minute think let me maybe
  استني استنا استنو شويه ثواني ثانيه بعدها لاحقا غدا بكرا بكره هفكر حفكر هشوف رح دقايق انتظر مهلا baad mein kal ruko mamaya बाद में रुको بعد میں رکو کل`);
/** Polite words that are not an answer. */
const POLITE = words(`شكرا مشكور مشكوره تسلم تسلمين تسلمون يسلمو يعطيك العافيه عافاك هلا مرحبا السلام عليكم وعليكم ورحمه وبركاته يخالف خلاص ان شا انشالله شالله
  الحمد لله يحفظك يبارك فيك يزاك يزاج جزاك خيرا رحم والديك هنت هنتي ها امين حياك thanks thank you hello hi salam
  متشكر متشكره شكرن ميرسي العفو عفوا تشكر سلامات صباح مساء الخير النور shukriya dhanyavad salamat namaste शुक्रिया धन्यवाद شکریہ`);
const DOUBT = words(`لكن بس لو اذا الا غير غيره غيرها غيري بدل بدال عدل عدله عدلي خل خله خلها سو سوه سوي زيد نقص رخص اول قبل نص النص نصهم ليش كيف شو وش جم كم متي وين منو شحال
  واحد واحده وحده ثنتين اثنين ثلاثه اربعه خمسه عشره عشرين ثلاثين اربعين خمسين ستين سبعين ثمانين تسعين ميه ميتين
  but if unless except change instead only first how what when why price
  عشان علشان اذا كان لما كام ليه ازاي فين امتي قديش اديش شلون شنو بشرط lekin agar magar लेकिन अगर لیکن اگر pero kung`);

/** Phrases that hold a "ما" or a "لا" and are no refusal. */
const HARMLESS = ["ما شا الله", "ماشا الله", "ماشالله", "ما عليه", "ما قصرت", "ما قصرتي", "ما قصرتو", "ما يخالف", "ما في مشكله", "لا هنت", "لا هنتي", "لا باس", "ما عليك امر", "no problem"].map(plain);

export type Reply = "yes" | "no" | "refuse" | "later" | "polite" | null;
function read(text: string) {
  let t = ` ${plain(text)} `;
  let polite = false;
  for (const h of HARMLESS) if (t.includes(` ${h} `)) { t = t.replaceAll(` ${h} `, " "); polite = true; }
  return { list: t.split(" ").filter(Boolean), polite };
}
/**
 * yes = clear consent; no = do not publish; refuse = "no" without saying what is wrong; later = wait; polite = thanks, no answer.
 * null = it says something more, so the AI has to understand it.
 */
export function readReply(text: string): Reply {
  const { list, polite } = read(text);
  if (!list.length) return polite ? "polite" : null;
  const has = (s: Set<string>) => list.some((w) => s.has(w));
  const only = (...sets: Set<string>[]) => list.every((w) => sets.some((s) => s.has(w)));
  if (list.includes("؟")) return null;
  if (has(NEGATIVE)) {
    if (has(CANCEL)) return null; // "don't cancel"
    if (has(REFUSED) && only(NEGATIVE, REFUSED, FILLER, POLITE)) return "no";
    if ((has(LATER) || list.includes("الحين")) && only(NEGATIVE, LATER, FILLER, POLITE, YES)) return "later"; // "not now"
    return only(NEGATIVE, YES, FILLER, POLITE) ? "refuse" : null;
  }
  if (has(CANCEL)) return only(CANCEL, FILLER, POLITE) || only(CANCEL, FILLER, POLITE, words("it him النشر المنتج الاعلان المسوده")) ? "no" : null;
  if (has(LATER)) return only(LATER, YES, FILLER, POLITE) ? "later" : null;
  if (has(YES)) return only(YES, FILLER, POLITE) ? "yes" : null;
  return only(POLITE, FILLER) ? "polite" : null;
}
/** The AI heard a yes. Is it one? True only with a yes word and no word of doubt, so "إي بس بأربعين" is asked again. */
export function isClearYes(text: string): boolean {
  const reply = readReply(text);
  if (reply) return reply === "yes";
  const { list } = read(text);
  return list.some((w) => YES.has(w)) &&
    !list.some((w) => w === "؟" || /\d/.test(w) || [NEGATIVE, CANCEL, LATER, DOUBT].some((s) => s.has(w)));
}

export type Shortcut = { what: "report" | "products" | "prepare"; days?: number };
const PERIODS: [RegExp, number][] = [[/اليوم|النهارده|هاليوم|\btoday\b/, 1], [/شهر|\bmonth\b/, 30], [/سنه|\byear\b/, 365]];
const SHORTCUTS: [RegExp, Shortcut["what"]][] = [
  [/^((كيف|شو|وش|شخبار|شخبارك|شحال|اخبار|شو اخبار|علوم|شو علوم) (ال)?(بيع|مبيعات|مبيعاتي|بيعي|مبيعي)|(كم|جم|شكثر|شقد|بجم|بكم) (بعت|بعنا|بايع|انباع|بعت لي)|تقرير البيع|تقرير المبيعات|التقرير)( لين الحين| لحد الحين)?( (هال|ها ال|ال)?(يوم|اليوم|اسبوع|شهر|سنه))?( ؟)?$/, "report"],
  [/^((شو|وش|ايش|شو هي) (عندي|منتجاتي)|منتجاتي|راوني منتجاتي|ورني منتجاتي|عرض منتجاتي)( (علي|في|ع) الموقع| بالموقع| عالموقع| في المتجر)?( ؟)?$/, "products"],
  [/^((شو|وش|ايش) (لازم )?(اجهز|ازهب|اجهزه|ازهبه)|(جم|كم) طلب (عندي|علي)|طلباتي)( الحين)?( (حق|لل|ل|لقافله|للقافله|حق القافله|القافله|الخميس|حق الخميس))*( ؟)?$/, "prepare"],
];
/** The period they named, if any: 1, 30 or 365 days. */
export const readPeriod = (text: string) => PERIODS.find(([p]) => p.test(plain(text)))?.[1];
/** The questions people ask most. No AI is needed for them. */
export function readShortcut(text: string): Shortcut | null {
  const t = plain(text).replace(/^(هلا|مرحبا|السلام عليكم|لو سمحت|يا ولدي) /, "");
  for (const [ask, what] of SHORTCUTS) {
    if (ask.test(t)) return { what, days: PERIODS.find(([p]) => p.test(t.replace(/^\S+/, "")))?.[1] };
  }
  return null;
}

/** Arabic written in Latin letters ("shu akhbar elbee3"): the answer must stay Arabic. */
const LATIN_ARABIC = /\b(shlon\w*|shu|shoo|shno|chem|cham|kam|keef|kaif|wain|wayn|abi|aba|abgha|mab|zain|tamam|el7een|al7een|aywa|na3am|mashkoor|bkam|bcham|baa?jer|akhbar|3asal|tamr|6alab|ezay|ezzay|feen|3ayez|3ayz|3ayza|keda|delwa2ty|bokra|shou|shlonkom|hassa)\b|[a-z]+[37][a-z]+|\b[37](?!kg|pcs|rd|th|box|day|week|month|dirham|aed|piece)[a-z]{3,}/i;
export const isLatinArabic = (text: string) => LATIN_ARABIC.test(text);
