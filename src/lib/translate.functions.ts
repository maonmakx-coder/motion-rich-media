import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabaseUrl } from "@/lib/server-env";

// Translation of the site's Arabic text into English («الترجمة» in the reading toolbar), through
// Lovable's AI gateway. The key stays on the server. Every text is translated once: answers are kept
// in memory and in the shared table public.site_translations, so later visitors get them at once.
const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
// A fast model without "thinking": short answers come back in about a second.
const MODEL = "google/gemini-2.5-flash-lite";
const MAX_TEXTS = 60;
const MAX_TEXT_LENGTH = 2000;
const MAX_TOTAL_LENGTH = 12000;
const CHUNK = 20; // texts per gateway call; the calls run side by side
const CACHE_LIMIT = 20000;
const ARABIC = /[؀-ۿ]/;

const memory = new Map<string, string>();

const PROMPT = `You translate the user interface and content of an Arabic university website (Faculty of Specific Education, Alexandria University) into clear, natural English.
You receive a JSON object {"texts": [...]}; reply with ONLY a JSON object {"translations": [...]} with exactly one English string per input, in the same order.
Rules: translate every Arabic word and keep all the meaning (never shorten or drop content); keep numbers, dates, times, emails, URLs, codes and punctuation; convert Arabic-Indic digits to Western digits; transliterate personal names; keep the same tone (short button labels stay short); never add explanations.`;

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

async function askGateway(texts: string[], attempt = 0): Promise<string[]> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("TRANSLATION_UNAVAILABLE");
  const response = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: PROMPT },
        { role: "user", content: JSON.stringify({ texts }) },
      ],
    }),
  });
  if (!response.ok) {
    console.error("translate: gateway answered", response.status);
    if ((response.status === 429 || response.status >= 500) && attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 700));
      return askGateway(texts, 1);
    }
    throw new Error(response.status === 429 ? "TRANSLATION_BUSY" : "TRANSLATION_UNAVAILABLE");
  }
  const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const raw = body.choices?.[0]?.message?.content ?? "";
  const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
  const parsed = z.object({ translations: z.array(z.string()) }).safeParse(JSON.parse(json || "{}"));
  if (!parsed.success || parsed.data.translations.length !== texts.length) {
    // A chunk that came back incomplete is retried once, in halves, before giving up.
    if (attempt === 0 && texts.length > 1) {
      const half = Math.ceil(texts.length / 2);
      return [...(await askGateway(texts.slice(0, half), 1)), ...(await askGateway(texts.slice(half), 1))];
    }
    throw new Error("TRANSLATION_UNAVAILABLE");
  }
  return parsed.data.translations;
}

export const translateTexts = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z
      .object({ texts: z.array(z.string().trim().min(1).max(MAX_TEXT_LENGTH)).min(1).max(MAX_TEXTS) })
      .refine((d) => d.texts.reduce((sum, t) => sum + t.length, 0) <= MAX_TOTAL_LENGTH, "too long")
      .parse(data),
  )
  .handler(async ({ data }): Promise<{ translations: string[] }> => {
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

    // 2. The rest from the gateway, in small chunks side by side.
    if (missing.length) {
      const chunks: string[][] = [];
      for (let i = 0; i < missing.length; i += CHUNK) chunks.push(missing.slice(i, i + CHUNK));
      const fresh: Array<{ target_lang: string; source_hash: string; source: string; translated: string }> = [];
      await Promise.all(
        chunks.map(async (chunk) => {
          const answers = await askGateway(chunk);
          chunk.forEach((text, index) => {
            const english = answers[index]!.trim() || text;
            remember(text, english);
            if (hashes.has(text)) fresh.push({ target_lang: "en", source_hash: hashes.get(text)!, source: text, translated: english });
          });
        }),
      );
      if (db && fresh.length) {
        const { error } = await db.from("site_translations" as never).upsert(fresh as never, { onConflict: "target_lang,source_hash", ignoreDuplicates: true });
        if (error) console.error("translate: cache write failed", error.message);
      }
    }
    return { translations: data.texts.map((t) => memory.get(t) ?? t) };
  });
