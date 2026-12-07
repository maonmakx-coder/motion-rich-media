import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabaseUrl } from "@/lib/server-env";

// Translation of the site's Arabic text into English («الترجمة» in the reading toolbar), through
// Lovable's AI gateway. The key stays on the server. Every text is translated once: answers are kept
// in memory and in the shared table public.site_translations, so later visitors get them at once.
//
// Reliability: the gateway limits how many calls arrive at once («busy», HTTP 429). Calls are
// therefore few (larger chunks), limited to a few at a time, retried after a short wait (as the
// gateway asks), and the last try goes to a second model. A chunk that still fails does not fail the
// others: its texts come back as null and the page asks for them again a little later.
const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
// Fast models without "thinking": short answers come back in about a second.
const MODEL = "google/gemini-2.5-flash-lite";
const FALLBACK_MODEL = "google/gemini-2.5-flash";
const MAX_TEXTS = 60;
const MAX_TEXT_LENGTH = 2000;
const MAX_TOTAL_LENGTH = 12000;
const CHUNK = 30; // texts per gateway call
const GATE = 3; // gateway calls at once from this server
const TRIES = 3;
const CACHE_LIMIT = 20000;
const ARABIC = /[؀-ۿ]/;

const memory = new Map<string, string>();

const PROMPT = `You translate the user interface and content of an Arabic university website (Faculty of Specific Education, Alexandria University) into clear, natural English.
You receive a JSON object {"texts": [...]}; reply with ONLY a JSON object {"translations": [...]} with exactly one English string per input, in the same order.
Rules: translate every Arabic word and keep all the meaning (never shorten or drop content); keep numbers, dates, times, emails, URLs, codes and punctuation; convert Arabic-Indic digits to Western digits; transliterate personal names; keep the same tone (short button labels stay short); never add explanations.`;

class GatewayError extends Error {
  constructor(
    code: "TRANSLATION_BUSY" | "TRANSLATION_UNAVAILABLE",
    readonly retryAfter = 0,
  ) {
    super(code);
  }
}

function remember(text: string, english: string) {
  if (memory.size >= CACHE_LIMIT) memory.delete(memory.keys().next().value as string);
  memory.set(text, english);
}

async function hashOf(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function store() {
  const url = supabaseUrl();
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// At most GATE gateway calls at once; the others wait their turn.
let running = 0;
const queued: Array<() => void> = [];
async function gated<T>(work: () => Promise<T>): Promise<T> {
  if (running >= GATE) await new Promise<void>((resolve) => queued.push(resolve));
  running++;
  try {
    return await work();
  } finally {
    running--;
    queued.shift()?.();
  }
}

/** One call to the gateway; answers exactly one English text per Arabic text, or throws. */
async function callGateway(texts: string[], model: string): Promise<string[]> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new GatewayError("TRANSLATION_UNAVAILABLE");
  const response = await gated(() =>
    fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: PROMPT },
          { role: "user", content: JSON.stringify({ texts }) },
        ],
      }),
    }),
  );
  if (!response.ok) {
    console.error("translate: gateway answered", response.status);
    const seconds = Number(response.headers.get("retry-after"));
    const busy = response.status === 429 || response.status >= 500;
    throw new GatewayError(busy ? "TRANSLATION_BUSY" : "TRANSLATION_UNAVAILABLE", Number.isFinite(seconds) ? seconds * 1000 : 0);
  }
  const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const raw = body.choices?.[0]?.message?.content ?? "";
  const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
  let parsed;
  try {
    parsed = z.object({ translations: z.array(z.string()) }).safeParse(JSON.parse(json || "{}"));
  } catch {
    parsed = null;
  }
  if (!parsed?.success || parsed.data.translations.length !== texts.length) {
    // A chunk that came back incomplete is asked again in halves.
    if (texts.length > 1) {
      const half = Math.ceil(texts.length / 2);
      const [a, b] = await Promise.all([callGateway(texts.slice(0, half), model), callGateway(texts.slice(half), model)]);
      return [...a, ...b];
    }
    throw new GatewayError("TRANSLATION_BUSY");
  }
  return parsed.data.translations;
}

/** Tries again after a short wait when the gateway is busy; the last try uses the second model. */
async function askGateway(texts: string[]): Promise<string[]> {
  let last: unknown;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    try {
      return await callGateway(texts, attempt === TRIES - 1 ? FALLBACK_MODEL : MODEL);
    } catch (error) {
      last = error;
      if (error instanceof GatewayError && error.message === "TRANSLATION_UNAVAILABLE" && !process.env["LOVABLE_API_KEY"]) break;
      if (attempt < TRIES - 1) {
        const asked = error instanceof GatewayError ? error.retryAfter : 0;
        await sleep(Math.min(Math.max(asked, 600 * 2 ** attempt + Math.random() * 300), 3000));
      }
    }
  }
  throw last;
}

export const translateTexts = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z
      .object({ texts: z.array(z.string().trim().min(1).max(MAX_TEXT_LENGTH)).min(1).max(MAX_TEXTS) })
      .refine((d) => d.texts.reduce((sum, t) => sum + t.length, 0) <= MAX_TOTAL_LENGTH, "too long")
      .parse(data),
  )
  .handler(async ({ data }): Promise<{ translations: Array<string | null>; problem: string | null }> => {
    const texts = [...new Set(data.texts)].filter((t) => ARABIC.test(t));
    let missing = texts.filter((t) => !memory.has(t));

    // 1. The shared table: texts any visitor already had translated.
    const db = missing.length ? store() : null;
    const hashes = new Map<string, string>();
    if (db) {
      await Promise.all(missing.map(async (t) => hashes.set(t, await hashOf(t))));
      const { data: rows, error } = await db.from("site_translations" as never).select("source_hash, translated").eq("target_lang", "en").in("source_hash", [...hashes.values()]);
      if (error) console.error("translate: cache read failed", error.message);
      const found = new Map(((rows ?? []) as Array<{ source_hash: string; translated: string }>).map((r) => [r.source_hash, r.translated]));
      for (const t of missing) {
        const english = found.get(hashes.get(t)!);
        if (english) remember(t, english);
      }
      missing = missing.filter((t) => !memory.has(t));
    }

    // 2. The rest from the gateway, in chunks; a chunk that fails leaves only its own texts out.
    let problem: string | null = null;
    if (missing.length) {
      const chunks: string[][] = [];
      for (let i = 0; i < missing.length; i += CHUNK) chunks.push(missing.slice(i, i + CHUNK));
      const fresh: Array<{ target_lang: string; source_hash: string; source: string; translated: string }> = [];
      await Promise.all(
        chunks.map(async (chunk) => {
          try {
            const answers = await askGateway(chunk);
            chunk.forEach((text, index) => {
              const english = answers[index]!.trim() || text;
              remember(text, english);
              if (hashes.has(text)) fresh.push({ target_lang: "en", source_hash: hashes.get(text)!, source: text, translated: english });
            });
          } catch (error) {
            problem = error instanceof Error ? error.message : "TRANSLATION_UNAVAILABLE";
          }
        }),
      );
      if (db && fresh.length) {
        const { error } = await db.from("site_translations" as never).upsert(fresh as never, { onConflict: "target_lang,source_hash", ignoreDuplicates: true });
        if (error) console.error("translate: cache write failed", error.message);
      }
    }
    // Texts without Arabic letters come back as they are; texts not translated yet come back as null.
    return { translations: data.texts.map((t) => (ARABIC.test(t) ? memory.get(t) ?? null : t)), problem };
  });
