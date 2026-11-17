import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type SignVideoRow = { key: string; label: string; description: string; lesson: string; page: string; video_path: string | null; file_name: string | null; thumbnail_path: string | null };
export type SiteData = {
  content: Record<string, { kind: string; value: string }>;
  videos: Record<string, SignVideoRow>;
};

function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"] ?? "";
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

// Public: editable page text/images and the sign-language video map (no private data).
export const getPublicSiteData = createServerFn({ method: "GET" }).handler(async (): Promise<SiteData> => {
  const out: SiteData = { content: {}, videos: {} };
  try {
    const sb = publicClient();
    const [c, v] = await Promise.all([
      sb.from("site_content").select("key, kind, value").limit(5000),
      sb.from("sign_videos").select("key, label, description, lesson, page, video_path, file_name, thumbnail_path").limit(5000),
    ]);
    for (const r of c.data ?? []) out.content[r.key] = { kind: r.kind, value: r.value };
    for (const r of v.data ?? []) out.videos[r.key] = r;
  } catch (e) {
    console.error("getPublicSiteData failed", e);
  }
  return out;
});
