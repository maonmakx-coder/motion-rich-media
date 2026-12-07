import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Translation of the site's Arabic text into English («الترجمة» in the reading toolbar), through
// Lovable's AI gateway. The key stays on the server. Requests are small and bounded, and every
// answer is remembered, so the same text is translated once per server.
const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";
const MAX_TEXTS = 80;
const MAX_TEXT_LENGTH = 2000;
const MAX_TOTAL_LENGTH = 16000;
const CACHE_LIMIT = 20000;

const cache = new Map<string, string>();

const PROMPT = `You translate the user interface and content of an Arabic university website (Faculty of Specific Education, Alexandria University) into clear, natural English.
You receive a JSON object {"texts": [...]}; reply with ONLY a JSON object {"translations": [...]} with exactly one English string per input, in the same order.
Rules: translate every Arabic word; keep numbers, dates, times, emails, URLs, codes and punctuation meaning; convert Arabic-Indic digits to Western digits; transliterate personal names; keep the same tone (short button labels stay short); never add explanations.`;

async function askGateway(texts: string[]) {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("TRANSLATION_UNAVAILABLE");
  const response = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: PROMPT },
        { role: "user", content: JSON.stringify({ texts }) },
      ],
    }),
  });
  if (!response.ok) {
    console.error("translate: gateway answered", response.status);
    throw new Error(response.status === 429 ? "TRANSLATION_BUSY" : "TRANSLATION_UNAVAILABLE");
  }
  const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const raw = body.choices?.[0]?.message?.content ?? "";
  const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
  const parsed = z.object({ translations: z.array(z.string()) }).safeParse(JSON.parse(json || "{}"));
  if (!parsed.success || parsed.data.translations.length !== texts.length) throw new Error("TRANSLATION_UNAVAILABLE");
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
    const texts = [...new Set(data.texts)];
    const missing = texts.filter((t) => !cache.has(t));
    for (let i = 0; i < missing.length; i += 40) {
      const part = missing.slice(i, i + 40);
      const answers = await askGateway(part);
      part.forEach((text, index) => {
        if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
        cache.set(text, answers[index]!.trim() || text);
      });
    }
    return { translations: data.texts.map((t) => cache.get(t) ?? t) };
  });
