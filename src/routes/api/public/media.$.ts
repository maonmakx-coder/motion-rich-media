import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { PUBLIC_BUCKETS, type PublicBucket } from "@/lib/media";

// Each servable file must be referenced by a row the public can read (RLS hides
// unpublished rows from the publishable client), so unlisted or draft files 404.
const REFERENCES: Record<PublicBucket, Array<[string, string]>> = {
  "sign-videos": [["sign_videos", "video_path"]],
  "site-media": [["gallery_images", "image_path"], ["news_items", "image_path"], ["sign_videos", "thumbnail_path"], ["site_content", "value"]],
  documents: [["library_items", "file_path"], ["schedule_files", "file_path"]],
};

// Library rows are readable only by students of the same department and year
// (RLS), so their files are matched with the server key: a file is still served
// only when an existing library row points at it.
const SERVER_CHECKED_TABLES = new Set(["library_items"]);

async function isPubliclyReferenced(bucket: PublicBucket, path: string) {
  const url = process.env["SUPABASE_URL"];
  const anon = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !anon) return false;
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const db = createClient(url, anon, options);
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  const serverDb = serviceKey ? createClient(url, serviceKey, options) : null;
  for (const [table, column] of REFERENCES[bucket]) {
    const client = SERVER_CHECKED_TABLES.has(table) ? serverDb : db;
    if (!client) continue;
    const { data, error } = await client.from(table as never).select(column).eq(column, path).limit(1);
    if (!error && data && data.length > 0) return true;
  }
  return false;
}

// Streams files from the private site buckets (videos, images, documents) with
// range support so videos can seek. Complaint attachments are never served here.
export const Route = createFileRoute("/api/public/media/$")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const splat = params._splat ?? "";
        const [bucket, ...rest] = splat.split("/");
        const path = rest.map((s) => decodeURIComponent(s)).join("/");
        if (!bucket || !(PUBLIC_BUCKETS as readonly string[]).includes(bucket) || !path || path.includes("..")) {
          return new Response("Not found", { status: 404 });
        }
        if (!(await isPubliclyReferenced(bucket as PublicBucket, path))) {
          return new Response("Not found", { status: 404 });
        }
        const base = process.env["SUPABASE_URL"];
        const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
        if (!base || !key) return new Response("Storage unavailable", { status: 503 });
        const headers: Record<string, string> = { apikey: key };
        if (!key.startsWith("sb_")) headers["Authorization"] = `Bearer ${key}`;
        const range = request.headers.get("range");
        if (range) headers["Range"] = range;
        const url = `${base}/storage/v1/object/authenticated/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
        const res = await fetch(url, { headers });
        if (!res.ok && res.status !== 206) return new Response("Not found", { status: res.status === 400 ? 404 : res.status });
        const out = new Headers();
        for (const h of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
          const v = res.headers.get(h);
          if (v) out.set(h, v);
        }
        if (!out.has("accept-ranges")) out.set("accept-ranges", "bytes");
        out.set("cache-control", "public, max-age=300");
        const dl = new URL(request.url).searchParams.get("download");
        if (dl !== null) {
          const name = dl || path.split("/").pop() || "file";
          out.set("content-disposition", `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
        }
        return new Response(res.body, { status: res.status, headers: out });
      },
    },
  },
});
