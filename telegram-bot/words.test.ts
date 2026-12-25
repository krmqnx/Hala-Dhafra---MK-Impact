// Run: node --experimental-strip-types words.test.ts   (or: deno run words.test.ts)
// Every phrase is written with the right outcome next to it. A phrase the bot once got wrong stays here for good.
import { isClearYes, isLatinArabic, readReply, readShortcut } from "./words.ts";

const replies: Record<string, string[]> = {
  yes: ["هيه", "هيييه", "إي", "إي والله", "اي نعم", "نعممم", "نعم", "موافق", "موافقة يا ولدي", "تمام", "تمام التمام", "زين", "أوكي", "اوكيه", "👍", "هيه انشره", "إيه انشره الحين",
    "توكل على الله", "يلا توكلنا على الله", "حطه في الموقع", "نزله على الموقع", "ماشي", "أكيد", "هيه نعم الله يحفظك", "زين مشكور", "ما شاء الله زين انشره", "عيل انشره", "صح", "yes", "Yes please", "ok publish it", "go ahead publish", "tamam", "na3am",
    "أيوة", "آه", "اه يا باشا", "ايوه انشره دلوقتي", "طبعا", "أجل", "نعم، انشره من فضلك", "حسناً", "أوافق", "بالتأكيد", "منيح", "واخا", "haan ji", "theek hai", "हाँ", "ठीक है", "ٹھیک ہے", "जी हाँ", "opo", "ശരി"],
  no: ["لا تنشره", "ما أباه", "ما ابا", "لا ما أبيه", "ما أبغي", "مابا", "مابي", "كنسل", "الغِ", "ألغيه", "هونت", "كنسله الله يحفظك", "مب أبيه", "no don't publish", "cancel", "cancel it", "لا لا تنشرها",
    "مش عايز", "مش عايزه", "لا أريد نشره", "ما بدي ياه", "مو عاوز", "nahi chahiye"],
  refuse: ["لا", "لااااا", "لا والله", "مب زين", "موب صح", "مهوب صح", "ماني موافقة", "ماني موافق", "هب تمام", "👎", "مب حلو", "no", "لا مشكور", "لأ", "مش كويس", "مو منيح", "لا أوافق", "नहीं", "nahi", "نہیں", "hindi po"],
  later: ["بعدين", "زين بعدين", "باجر", "إي باجر إن شاء الله", "بشوف", "بفكر", "اصبر شوي", "دقيقة", "مب الحين", "لا مب الحين", "لحظة", "عقب", "later", "wait", "موافق بعدين الله يحفظك", "استنى شوية", "بكرة إن شاء الله", "لاحقاً", "هفكر", "baad mein", "बाद में", "mamaya"],
  polite: ["شكراً", "مشكور", "ما شاء الله", "ما قصرت", "ما قصرتي", "ما يخالف", "لا هنت", "لا هنتي", "يعطيك العافية", "إن شاء الله", "خلاص", "السلام عليكم", "الله يحفظك", "thanks"],
  null: ["إي بس السعر أربعين", "هيه لكن غيّر الاسم", "إي إذا جوا باجر", "كيف البيع؟", "ليش؟", "لا تلغيه", "ما هونت", "خل السعر خمسين", "عندي عشرين علبة", "زين؟", "موافق لو السعر 40", "إي النص بس", "ايوه بس غير السعر", "اه لو هيوصل بكرة", "ماشي مزيان", "നല്ലത്", "haan lekin price kam karo"],
};
// What the AI may call a yes, and whether we believe it.
const clear: [string, boolean][] = [
  ["هيه يا ولدي انشره الناس تشوفه", true], ["إي والله زين نزله حق الناس", true], ["اي توكل على الله وانا امك", true], ["هيه نعم موافقة عليه وايد زين", true],
  ["إي بس بأربعين", false], ["هيه بس خله باجر", false], ["إي بـ 40", false], ["إي واحدة", false], ["إي النص", false], ["زين ليش السعر جي", false], ["ما يخالف", false], ["حلو", false], ["إي إذا الناس تباه", false], ["موب موافق", false],
  ["yes but change the price", false], ["yes if it is free", false], ["ايوه بس خليه بأربعين", false], ["آه تمام انشره على بركة الله", true], ["haan lekin 40", false],
];
const shortcuts: [string, string | null][] = [
  ["كيف البيع؟", "report"], ["شخبار البيع", "report"], ["جم بعت اليوم؟", "report 1"], ["كم بعت هالشهر", "report 30"], ["كيف البيع هالأسبوع؟", "report"], ["شحال البيع", "report"], ["شكثر بعت", "report"], ["هلا كيف البيع", "report"],
  ["شو عندي على الموقع؟", "products"], ["وش منتجاتي", "products"], ["منتجاتي", "products"], ["شو أجهز للقافلة؟", "prepare"], ["شو أزهب حق القافلة", "prepare"], ["شو لازم أجهز", "prepare"], ["كم طلب عندي", "prepare"],
  ["كيف أبيع؟", null], ["ليش بعت قليل", null], ["كيف البيع عند أم خالد", null], ["كم بعت عسل", null], ["شو عندي طلبات", null],
];
const latin: [string, boolean][] = [["shu akhbar elbee3", true], ["kam b3t elyoom", true], ["wain floosi", true], ["3ayez a3raf el bee3", true], ["ezay abee3", true], ["7 boxes of dates", false], ["3 pieces, 3rd order", false], ["how are my sales", false], ["Hala Dhafra commission?", false], ["I have 3 boxes, 7kg each", false], ["What is the 85% share", false]];

let bad = 0, total = 0;
const check = (what: string, got: unknown, want: unknown) => { total++; if (got !== want) { bad++; console.log(`WRONG ${what}: got ${got}, want ${want}`); } };
for (const [want, list] of Object.entries(replies)) for (const t of list) check(t, String(readReply(t)), want);
for (const [t, want] of clear) check(`clear? ${t}`, isClearYes(t), want);
for (const [t, want] of shortcuts) { const s = readShortcut(t); check(t, s && [s.what, s.days].filter(Boolean).join(" "), want); }
for (const [t, want] of latin) check(t, isLatinArabic(t), want);
console.log(`${total - bad} of ${total} right`);
if (bad) throw new Error("some phrases are read wrong");
