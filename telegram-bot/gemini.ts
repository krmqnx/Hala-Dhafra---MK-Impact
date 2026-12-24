// Gemini helpers: understanding (image + voice + text -> JSON) and voice replies (TTS -> MP3).
import { createMp3Encoder } from "npm:wasm-media-encoders@0.7.0";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const KEY = () => Deno.env.get("GEMINI_API_KEY") ?? "";
export const BRAIN_MODEL = () => Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash";
const BRAIN_BACKUP = () => Deno.env.get("GEMINI_BACKUP_MODEL") ?? "gemini-3.1-flash-lite";
// Free limits are counted per model (AI Studio, 24 Dec 2026): each lite model 15 requests a minute and 500 a day, the bigger
// ones 5 and 20, Gemma 30 and 14,400 (it can't hear voice notes). Spreading the work over them is what keeps a crowd served.
const list = (name: string, models: string) => (Deno.env.get(name) ?? models).split(",").map((m) => m.trim()).filter(Boolean);
const LITE_MODELS = () => [...new Set([BRAIN_BACKUP(), ...list("GEMINI_LITE_MODELS", "gemini-3.5-flash-lite")])];
const BIG_MODELS = () => [...new Set([BRAIN_MODEL(), ...list("GEMINI_BIG_MODELS", "gemini-3.6-flash")])];
const TEXT_MODELS = () => list("GEMINI_TEXT_MODELS", "gemma-4-31b-it,gemma-4-26b-a4b-it");
// 3.8 flash TTS answers in ~4 s (the 2.5 preview took 15-90 s). On the free tier each TTS model allows only
// 10 voices a day, so we walk through the models (a 429 comes back in 0.2 s) before falling back to Fish.
const TTS_MODELS = () => (Deno.env.get("GEMINI_TTS_MODEL") ?? "gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts,gemini-3.1-flash-tts-preview").split(",").map((m) => m.trim()).filter(Boolean);
const TTS_VOICE = () => Deno.env.get("GEMINI_TTS_VOICE") ?? "Charon";

export type Part =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

export const timings: Record<string, number> = {};
const noThinking = new Set<string>(); // models that reject thinkingConfig
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Every free model is used up or overloaded right now. The message is kept and answered later. */
export class BusyError extends Error {}
/** A model that said "quota reached" is left alone until its limit opens again, instead of being asked in vain. */
const restUntil = new Map<string, number>();
const resting = (model: string) => (restUntil.get(model) ?? 0) > Date.now();
function rest(model: string, answer: unknown) {
  const text = JSON.stringify(answer);
  const seconds = /PerDay/i.test(text) ? 600 : Math.min(60, Number(/"retryDelay":"(\d+)/.exec(text)?.[1] ?? 15) + 1);
  restUntil.set(model, Date.now() + seconds * 1000);
}

async function call(model: string, body: any, tries = (Deno.env.get("GROQ_API_KEY") || Deno.env.get("AZURE_SPEECH_KEY")) ? 2 : 3, timeoutMs = 30_000): Promise<any> {
  let last = "";
  for (let i = 0; i < tries; i++) {
    const r = await fetch(`${BASE}/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": KEY() },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    }).catch((e) => ({ ok: false, status: 599, json: async () => ({ error: String(e) }) }) as unknown as Response);
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j;
    // Older models reject thinkingConfig: drop it once and remember.
    if (r.status === 400 && body?.generationConfig?.thinkingConfig && /thinking/i.test(JSON.stringify(j))) {
      noThinking.add(model);
      delete body.generationConfig.thinkingConfig;
      i--; continue;
    }
    last = `${r.status} ${JSON.stringify(j).slice(0, 300)}`;
    if (r.status === 429) { rest(model, j); break; }
    if (r.status < 500) break;
    if (i < tries - 1) await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
  }
  throw new Error(`Gemini ${model} failed: ${last}`);
}

/** Ask the brain model for JSON matching `schema`. */
// ---------------------------------------------------------------- fallback layer (used only when its keys are set)
// Brain: Groq (Whisper for voice notes + an open model for JSON). Voice: Azure Speech with a real Emirati voice.
const GROQ_KEY = () => Deno.env.get("GROQ_API_KEY") ?? "";
const GROQ_MODEL = () => Deno.env.get("GROQ_MODEL") ?? "llama-3.3-70b-versatile";
const GROQ_VISION_MODEL = () => Deno.env.get("GROQ_VISION_MODEL") ?? "meta-llama/llama-4-scout-17b-16e-instruct";
const AZURE_KEY = () => Deno.env.get("AZURE_SPEECH_KEY") ?? "";
const AZURE_REGION = () => Deno.env.get("AZURE_SPEECH_REGION") ?? "uaenorth";
const AZURE_VOICE = () => Deno.env.get("AZURE_SPEECH_VOICE") ?? "ar-AE-HamdanNeural";
// TTS_PRIMARY picks the first voice engine (gemini by default).
const TTS_PRIMARY = () => Deno.env.get("TTS_PRIMARY") ?? "gemini";

async function groqTranscribe(p: { mimeType: string; data: string }): Promise<string> {
  const fd = new FormData();
  fd.append("file", new Blob([b64decode(p.data) as BlobPart], { type: p.mimeType }), "voice.ogg");
  fd.append("model", "whisper-large-v3");
  fd.append("language", "ar");
  const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST", headers: { authorization: `Bearer ${GROQ_KEY()}` }, body: fd, signal: AbortSignal.timeout(30_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Groq whisper ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  return String(j.text ?? "");
}

async function groqJson<T>(system: string, parts: Part[], schema: unknown): Promise<T> {
  const content: any[] = [];
  let images = 0;
  for (const p of parts) {
    if ("text" in p) content.push({ type: "text", text: p.text });
    else if (p.inlineData.mimeType.startsWith("audio/")) {
      content.push({ type: "text", text: `[Transcript of the seller's voice note]: ${await groqTranscribe(p.inlineData)}` });
    } else if (p.inlineData.mimeType.startsWith("image/") && images < 3) {
      images++;
      content.push({ type: "image_url", image_url: { url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}` } });
    }
  }
  content.push({ type: "text", text: `Reply with ONE JSON object only, matching this schema (all required fields): ${JSON.stringify(schema)}` });
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${GROQ_KEY()}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: images ? GROQ_VISION_MODEL() : GROQ_MODEL(), temperature: 0.4, response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content }],
    }),
    signal: AbortSignal.timeout(40_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Groq ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  timings.fallback = 1;
  return JSON.parse(j.choices?.[0]?.message?.content ?? "{}") as T;
}

const FISH_KEY = () => Deno.env.get("FISH_API_KEY") ?? "";
const FISH_VOICE = () => Deno.env.get("FISH_VOICE_ID") ?? "";
// Measured 24 Dec 2026, same voice and text: s2.1 1.3-2.5 s, also five at once; s3 about 16 s.
const FISH_MODELS = () => (Deno.env.get("FISH_MODEL") ?? "s2.1-pro-free,s3-pro-free").split(",").map((m) => m.trim()).filter(Boolean);

// Fish allows 5 recordings at the same moment for the whole account. The rest wait for their turn.
const FISH_AT_ONCE = 5;
let fishBusy = 0;
async function fishSpeak(text: string): Promise<Uint8Array> {
  const t0 = Date.now();
  while (fishBusy >= FISH_AT_ONCE && Date.now() - t0 < 45_000) await pause(200);
  fishBusy++;
  try {
    for (let i = 0; ; i++) {
      try { return await fishRecord(text); }
      catch (e) {
        if (i === 3 || !/ 429 /.test(String(e))) throw e;
        await pause(1_000 * (i + 1) + Math.random() * 1_000);
      }
    }
  } finally { fishBusy--; }
}
async function fishRecord(text: string): Promise<Uint8Array> {
  let last = "";
  for (const model of FISH_MODELS()) {
    const r = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: { authorization: `Bearer ${FISH_KEY()}`, "content-type": "application/json", model },
      body: JSON.stringify({ text, ...(FISH_VOICE() ? { reference_id: FISH_VOICE() } : {}), format: "mp3", mp3_bitrate: 64, normalize: true, language: isArabic(text) ? "ar" : "en" }),
      signal: AbortSignal.timeout(25_000),
    });
    if (r.ok) return new Uint8Array(await r.arrayBuffer());
    last = `${model} ${r.status} ${(await r.text()).slice(0, 200)}`;
    if (r.status === 401 || r.status === 402) break;
  }
  throw new Error(`Fish TTS failed: ${last}`);
}

async function azureSpeak(text: string): Promise<Uint8Array> {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const ssml = `<speak version="1.0" xml:lang="ar-AE"><voice name="${AZURE_VOICE()}"><prosody rate="-8%">${esc}</prosody></voice></speak>`;
  const r = await fetch(`https://${AZURE_REGION()}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": AZURE_KEY(), "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "hala-dhafra-bot",
    },
    body: ssml, signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error(`Azure TTS ${r.status} ${(await r.text()).slice(0, 200)}`);
  return new Uint8Array(await r.arrayBuffer());
}

/** thinking: "minimal" for quick routing, "low" for drafts and answers (much faster than the default). */
export async function askJson<T>(system: string, parts: Part[], schema: unknown, thinking = "low", patienceMs?: number): Promise<T> {
  const t0 = Date.now();
  try {
    return await geminiJson<T>(system, parts, schema, thinking, patienceMs);
  } catch (e) {
    if (!GROQ_KEY()) throw e;
    console.error("Gemini brain failed, using Groq", e);
    try { return await groqJson<T>(system, parts, schema); }
    finally { timings.brain_ms = (timings.brain_ms ?? 0) + Date.now() - t0; }
  }
}
/** Starts each request at its time, or as soon as every earlier one has failed. The first good answer wins. */
function firstAnswer<T>(requests: { at: number; ask: () => Promise<T> }[]): Promise<T> {
  return new Promise((resolve, reject) => {
    const errors: unknown[] = [];
    let started = 0, done = false, timer: ReturnType<typeof setTimeout> | undefined;
    const t0 = Date.now();
    const next = () => {
      clearTimeout(timer);
      if (done || started === requests.length) return;
      requests[started++].ask().then(
        (answer) => { if (!done) { done = true; clearTimeout(timer); if (started > 1) timings.brain_requests = started; resolve(answer); } },
        (e) => {
          errors.push(e);
          console.error("brain request failed", e);
          if (errors.length === requests.length) reject(new AggregateError(errors));
          else if (errors.length === started) next();
        },
      );
      if (started < requests.length) timer = setTimeout(next, Math.max(0, requests[started].at - (Date.now() - t0)));
    };
    next();
  });
}
async function geminiJson<T>(system: string, parts: Part[], schema: unknown, thinking: string, patienceMs = 75_000): Promise<T> {
  const t0 = Date.now();
  const voice = parts.some((p) => "inlineData" in p && p.inlineData.mimeType.startsWith("audio/"));
  const ask = async (model: string): Promise<T> => {
    if (resting(model)) throw new Error(`Gemini ${model} is resting`);
    const j = await call(model, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.4,
        ...(noThinking.has(model) || model.startsWith("gemma") ? {} : { thinkingConfig: { thinkingLevel: thinking } }),
      },
    }, 1, 18_000);
    const txt = (j?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join("");
    return JSON.parse(txt) as T;
  };
  // A lite model answers first (0.7-5 s); the two take turns, so their limits add up. Sometimes Google leaves a request hanging,
  // so a slow one gets company: the other lite model after 5 s, the first one again after 9 s, a bigger one after BRAIN_TIMEOUT_MS.
  // The first answer wins.
  // A model that is out of quota is skipped at once, and Gemma helps with typed messages and photos when the others are full.
  // When everything is full we wait for the next minute's quota instead of failing.
  const slow = Number(Deno.env.get("BRAIN_TIMEOUT_MS") ?? 10_000);
  let errors: unknown[] = [];
  try {
    while (true) {
      const lite = LITE_MODELS().filter((m) => !resting(m)).sort(() => Math.random() - 0.5);
      const others = [...BIG_MODELS(), ...(voice ? [] : TEXT_MODELS())].filter((m) => !resting(m));
      const models = [...lite, ...lite.slice(0, 1), ...others];
      const at = (i: number) => i <= lite.length ? [0, 5_000, 9_000][i] ?? 12_000 : Math.max(slow, 12_000) + 3_000 * (i - lite.length - 1);
      if (models.length) {
        try { return await firstAnswer(models.map((model, i) => ({ at: at(i), ask: () => ask(model) }))); }
        catch (e) { errors = (e as AggregateError).errors ?? [e]; }
        // A wrong key or a wrong request does not get better by waiting.
        if (errors.length && errors.every((e) => / failed: 4(?!29)\d\d /.test(String(e)))) throw new Error(`All brain models failed: ${errors.map(String).join(" | ")}`);
      }
      const wait = 3_000 + Math.random() * 4_000;
      if (Date.now() - t0 + wait > patienceMs) throw new BusyError(`All brain models are busy: ${errors.map(String).join(" | ") || "every model is resting"}`);
      timings.brain_waits = (timings.brain_waits ?? 0) + 1;
      await pause(wait);
    }
  } finally { timings.brain_ms = (timings.brain_ms ?? 0) + Date.now() - t0; }
}

/** Text -> MP3 voice note (Emirati-style warm delivery). */
export async function speak(text: string): Promise<Uint8Array> {
  const t0 = Date.now();
  // TTS_PRIMARY = gemini | fish | azure; the others follow as fallbacks when their keys are set.
  const engines: Record<string, ((t: string) => Promise<Uint8Array>) | null> = {
    gemini: speakInner, fish: FISH_KEY() ? fishSpeak : null, azure: AZURE_KEY() ? azureSpeak : null,
  };
  const names = [TTS_PRIMARY(), "gemini", "fish", "azure"].filter((n, i, a) => a.indexOf(n) === i && engines[n]);
  const order = names.map((n) => engines[n]!);
  try {
    let last: unknown;
    for (let i = 0; i < order.length; i++) {
      try {
        const mp3 = await order[i](text);
        timings[`tts_${names[i]}`] = (timings[`tts_${names[i]}`] ?? 0) + 1;
        return mp3;
      } catch (e) { last = e; timings.tts_errors = (timings.tts_errors ?? 0) + 1; console.error("TTS failed, trying next", e); }
    }
    throw last;
  } finally { timings.tts_ms = (timings.tts_ms ?? 0) + Date.now() - t0; }
}
export const isArabic = (t: string) => /[\u0600-\u06FF]/.test(t);
async function speakInner(text: string): Promise<Uint8Array> {
  // Structured prompt: the newer TTS models read a plain "Read this aloud in..." line out loud.
  const arabic = isArabic(text);
  const prompt = "# AUDIO PROFILE: kind young Emirati man from Liwa\n### DIRECTOR'S NOTES\n" +
    (arabic
      ? "Style: warm, calm, respectful, talking to an elderly person. Language: Arabic, word for word as written, Emirati Gulf accent. Pace: clear, not fast.\n"
      : "Style: warm, calm, helping an older seller. Language: English only, word for word as written, with a light Gulf Arabic accent. Pace: clear, not fast.\n") +
    "Only perform the transcript below. Never read these notes.\n#### TRANSCRIPT\n" + text;
  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: TTS_VOICE() } } },
    },
  };
  let j: any, lastErr: unknown;
  const ta = Date.now();
  for (const model of TTS_MODELS().filter((m) => !resting(m))) {
    try { j = await call(model, body, 1, 20_000); break; } catch (e) { lastErr = e; console.error("Gemini TTS model failed", model, e); }
  }
  timings.tts_api_ms = (timings.tts_api_ms ?? 0) + Date.now() - ta;
  if (!j) throw lastErr ?? new Error("Gemini voices are out of quota for now");
  const inline = j?.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData)?.inlineData;
  if (!inline) throw new Error("TTS returned no audio");
  let bytes = b64decode(inline.data);
  let rate = 24000;
  const m = /rate=(\d+)/.exec(inline.mimeType ?? "");
  if (m) rate = Number(m[1]);
  if ((inline.mimeType ?? "").includes("wav")) {
    // strip WAV header, read sample rate from it
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    rate = dv.getUint32(24, true);
    let off = 12;
    while (off < bytes.length - 8) {
      const id = String.fromCharCode(...bytes.subarray(off, off + 4));
      const size = dv.getUint32(off + 4, true);
      if (id === "data") { bytes = bytes.subarray(off + 8, off + 8 + size); break; }
      off += 8 + size;
    }
  }
  // Safety net: if the model also read the notes aloud, the audio is far too long for the text. Use the next voice.
  const seconds = bytes.length / 2 / rate;
  if (seconds > 4 + text.length / 8) throw new Error(`TTS audio too long (${seconds.toFixed(1)} s for ${text.length} chars)`);
  return pcmToMp3(bytes, rate);
}

// Supabase stops a worker after 2 s of computing, with everyone's messages in it. The old JavaScript encoder took 0.3-0.7 s for
// each voice, so a few voices at once were enough. This WebAssembly one takes about 0.07 s and is kept for the next voice.
let mp3Encoder: ReturnType<typeof createMp3Encoder> | undefined;
async function pcmToMp3(pcm: Uint8Array, rate: number): Promise<Uint8Array> {
  const encoder = await (mp3Encoder ??= createMp3Encoder());
  const s = new Int16Array(pcm.slice().buffer, 0, pcm.length >> 1); // slice() ensures alignment
  const samples = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) samples[i] = s[i] / 32768;
  // No await from here on: the encoder is shared by all voices of this worker.
  encoder.configure({ sampleRate: rate as 24000, channels: 1, bitrate: 48 });
  const body = encoder.encode([samples]).slice(), end = encoder.finalize();
  const out = new Uint8Array(body.length + end.length);
  out.set(body);
  out.set(end, body.length);
  return out;
}

export function b64encode(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}
export function b64decode(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Translate a fixed Arabic reply (spoken text + HTML caption) into simple English, with the fast lite model
 *  so the main brain's daily quota is not used. Returns null on any failure (the Arabic is then sent). */
export async function toEnglish(spoken: string, caption?: string): Promise<{ spoken: string; caption: string } | null> {
  const t0 = Date.now();
  try {
    const r = await geminiJson<{ spoken: string; caption: string }>(
      "Translate this Telegram reply from Gulf Arabic into simple, warm English for an older seller in Al Dhafra (UAE). " +
        "Keep every number, price, name of a product, order code, link and emoji. Keep HTML tags (<b>, <i>) exactly as they are. " +
        "Use AED for dirham. Keep the place names (Al Dhafra, Liwa) and the words Hala Dhafra and Qafila. spoken = plain sentences, no symbols.",
      [{ text: JSON.stringify({ spoken, caption: caption ?? "" }) }],
      { type: "OBJECT", properties: { spoken: { type: "STRING" }, caption: { type: "STRING" } }, required: ["spoken", "caption"] },
      "minimal", 15_000);
    return r?.spoken ? r : null;
  } catch (e) { console.error("translate failed", e); return null; }
  finally { timings.translate_ms = (timings.translate_ms ?? 0) + Date.now() - t0; }
}
