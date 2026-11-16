// Files live in private storage buckets and are served through /api/public/media,
// which only exposes the buckets listed here (never complaint attachments).
export const PUBLIC_BUCKETS = ["sign-videos", "site-media", "documents"] as const;
export type PublicBucket = (typeof PUBLIC_BUCKETS)[number];

export function mediaUrl(bucket: PublicBucket, path: string, opts?: { download?: string }) {
  const p = path.split("/").map(encodeURIComponent).join("/");
  const q = opts?.download ? `?download=${encodeURIComponent(opts.download)}` : "";
  return `/api/public/media/${bucket}/${p}${q}`;
}

export function fileExt(name: string) {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1]!.toLowerCase() : "bin";
}

export function newFilePath(folder: string, fileName: string) {
  return `${folder}/${Date.now()}-${crypto.randomUUID()}.${fileExt(fileName)}`;
}
