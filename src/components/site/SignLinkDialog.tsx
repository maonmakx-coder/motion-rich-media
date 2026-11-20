import { useMemo, useState, type FormEvent } from "react";
import { Hand, Link2, Play, Search, Unlink, Upload, X } from "lucide-react";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import {
  KIND_LABELS,
  SITE_WIDE,
  libraryVideos,
  normalizeSectionTitle,
  pageTitle,
  targetVideoKey,
  type LibraryVideo,
  type LinkableKind,
} from "@/lib/sign-pages";
import { linkVideo, unlinkVideo, uploadLibraryVideo, validateSignVideo } from "@/lib/sign-links-client";

type Props = {
  pathname: string;
  /** What was clicked, innermost first, then its larger containers. */
  chain: { kind: LinkableKind; text: string }[];
  videos: Record<string, SignVideoRow>;
  onClose: () => void;
  onChanged: (message: string) => Promise<void>;
};

/** Admin: link one of the library's sign-language videos to the clicked page content. */
export function SignLinkDialog({ pathname, chain, videos, onClose, onChanged }: Props) {
  const [choice, setChoice] = useState(0);
  const chosen = chain[choice] ?? chain[0]!;
  const [text, setText] = useState(chosen.text);
  const [scope, setScope] = useState<"page" | "site">("page");
  const [source, setSource] = useState<"library" | "upload">("library");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(chosen.text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const target = normalizeSectionTitle(text);
  const phrase = target !== chosen.text;
  const key = targetVideoKey(scope === "site" ? SITE_WIDE : pathname, target, phrase);
  const existing = videos[key]?.video_path ? videos[key]! : null;
  const library = useMemo(() => libraryVideos(videos), [videos]);
  const shown = library.filter((video) => !query.trim() || normalizeSectionTitle(`${video.label} ${video.fileName}`).includes(normalizeSectionTitle(query)));
  const picked = library.find((video) => video.videoPath === selected) ?? null;

  function choose(index: number) {
    setChoice(index);
    setText(chain[index]!.text);
    setTitle(chain[index]!.text);
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!target) return setError("اكتب النص أو الكلمة التي يشرحها الفيديو.");
    if (phrase && !normalizeSectionTitle(chosen.text).includes(target)) return setError("الكلمة أو العبارة يجب أن تكون جزءًا من نص العنصر المختار.");
    if (source === "library" && !picked) return setError("اختر فيديو من مكتبة الفيديوهات.");
    if (source === "upload") {
      if (!file) return setError("اختر ملف فيديو لغة الإشارة بصيغة MP4.");
      const invalid = validateSignVideo(file);
      if (invalid) return setError(invalid);
    }
    setBusy(true);
    setError("");
    try {
      const video: LibraryVideo = source === "upload" ? await uploadLibraryVideo(file!, title || target) : picked!;
      await linkVideo(key, title || target, `${KIND_LABELS[chosen.kind]}: ${target}`, video);
      await onChanged(`تم ربط الفيديو بـ«${target}»${scope === "site" ? " في كل صفحات الموقع" : ""}.`);
      onClose();
    } catch (cause) {
      console.error("Sign video link failed", cause);
      const message = cause instanceof Error ? cause.message : "";
      setError(/forbidden|unauthorized|jwt/i.test(message) ? "انتهت جلسة المسؤول. سجّل الدخول من صفحة الإدارة مرة أخرى." : /[ء-ي]/.test(message) ? message : "تعذر حفظ الربط. تحقق من الاتصال ثم حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  async function unlink() {
    if (!existing || busy) return;
    setBusy(true);
    setError("");
    try {
      await unlinkVideo(key);
      await onChanged(`تم إلغاء ربط «${target}». الفيديو باقٍ في مكتبة الفيديوهات.`);
      onClose();
    } catch (cause) {
      console.error("Sign video unlink failed", cause);
      setError("تعذر إلغاء الربط. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-sign-language-ui dir="rtl" className="fixed inset-0 z-[90] grid place-items-center bg-black/40 p-3" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="sign-link-title"
        onSubmit={save}
        className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="sign-link-title" className="flex items-center gap-2 text-lg font-bold text-foreground"><Link2 className="size-5 text-primary" /> ربط فيديو لغة إشارة</h2>
            <p className="mt-1 text-xs text-muted-foreground">صفحة {pageTitle(pathname)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="grid size-9 place-items-center rounded-full hover:bg-muted"><X className="size-5" /></button>
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-bold text-foreground">ما الذي يشرحه الفيديو</legend>
          {chain.map((item, index) => (
            <label key={`${item.kind}:${item.text}`} className={index === choice ? "flex cursor-pointer items-start gap-2 rounded-xl border border-gold bg-gold/10 p-2.5 text-sm" : "flex cursor-pointer items-start gap-2 rounded-xl border border-border p-2.5 text-sm hover:bg-muted"}>
              <input type="radio" name="sign-link-element" checked={index === choice} onChange={() => choose(index)} className="mt-1" />
              <span className="min-w-0"><span className="font-semibold text-primary">{KIND_LABELS[item.kind]}:</span> <span className="text-foreground">{item.text}</span></span>
            </label>
          ))}
        </fieldset>

        <div className="space-y-1">
          <label className="block space-y-1 text-sm font-semibold text-foreground">
            النص المرتبط بالفيديو
            <input value={text} onChange={(event) => setText(event.target.value)} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3 font-normal" />
          </label>
          <p className="text-xs text-muted-foreground">
            {phrase ? "سيظهر زر لغة الإشارة بجانب أي نص يحتوي هذه الكلمة أو العبارة." : "اختصر النص إلى كلمة أو عبارة منه إذا أردت ربط الفيديو بها أينما ظهرت."}
          </p>
        </div>

        <fieldset className="flex flex-wrap gap-2 text-sm">
          <legend className="mb-1 w-full text-sm font-bold text-foreground">أين يظهر</legend>
          <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2"><input type="radio" name="sign-link-scope" checked={scope === "page"} onChange={() => setScope("page")} /> في هذه الصفحة فقط</label>
          <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2"><input type="radio" name="sign-link-scope" checked={scope === "site"} onChange={() => setScope("site")} /> في كل صفحات الموقع</label>
        </fieldset>

        {existing && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success/40 bg-success/5 p-3 text-sm">
            <span className="flex items-center gap-2 text-foreground"><Hand className="size-4 text-success" /> مرتبط حاليًا بفيديو «{existing.label}». الحفظ يستبدل الربط.</span>
            <button type="button" disabled={busy} onClick={() => void unlink()} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"><Unlink className="size-3.5" /> إلغاء الربط</button>
          </div>
        )}

        <div className="space-y-3">
          <div role="tablist" aria-label="مصدر الفيديو" className="flex gap-1 rounded-xl bg-muted p-1 text-sm">
            <button type="button" role="tab" aria-selected={source === "library"} onClick={() => setSource("library")} className={source === "library" ? "flex-1 rounded-lg bg-card px-3 py-2 font-bold text-primary shadow-sm" : "flex-1 rounded-lg px-3 py-2 text-muted-foreground"}>من مكتبة الفيديوهات ({library.length})</button>
            <button type="button" role="tab" aria-selected={source === "upload"} onClick={() => setSource("upload")} className={source === "upload" ? "flex-1 rounded-lg bg-card px-3 py-2 font-bold text-primary shadow-sm" : "flex-1 rounded-lg px-3 py-2 text-muted-foreground"}>رفع فيديو جديد</button>
          </div>

          {source === "library" ? (
            <div className="space-y-2">
              <label className="relative block">
                <span className="sr-only">البحث في مكتبة الفيديوهات</span>
                <Search className="absolute right-3 top-3 size-4 text-muted-foreground" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باسم الفيديو..." className="h-10 w-full rounded-lg border border-input bg-background pr-9 pl-3 text-sm" />
              </label>
              {shown.length === 0 ? (
                <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">{library.length === 0 ? "المكتبة فارغة. ارفع فيديو جديدًا." : "لا توجد فيديوهات مطابقة."}</p>
              ) : (
                <ul className="max-h-60 space-y-1.5 overflow-y-auto" aria-label="فيديوهات المكتبة">
                  {shown.map((video) => (
                    <li key={video.videoPath}>
                      <label className={video.videoPath === selected ? "flex cursor-pointer items-center gap-3 rounded-xl border border-gold bg-gold/10 p-2" : "flex cursor-pointer items-center gap-3 rounded-xl border border-border p-2 hover:bg-muted"}>
                        <input type="radio" name="sign-link-video" checked={video.videoPath === selected} onChange={() => setSelected(video.videoPath)} aria-label={video.label} />
                        {video.thumbnailPath ? <img src={mediaUrl("site-media", video.thumbnailPath)} alt="" className="h-10 w-16 shrink-0 rounded object-cover" /> : <span className="grid h-10 w-16 shrink-0 place-items-center rounded bg-primary/10 text-primary"><Play className="size-4" /></span>}
                        <span className="min-w-0 text-sm"><span className="block truncate font-semibold text-foreground">{video.label}</span><span className="block truncate text-xs text-muted-foreground"><bdi>{video.fileName}</bdi></span></span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {picked && <video key={picked.videoPath} src={mediaUrl("sign-videos", picked.videoPath)} controls playsInline className="aspect-video w-full max-w-sm rounded-lg bg-black" />}
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block space-y-1 text-sm font-semibold text-foreground">
                فيديو لغة الإشارة (MP4 حتى 50 ميجابايت)
                <input type="file" accept="video/mp4,.mp4" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="block w-full rounded-lg border border-dashed border-input bg-muted/40 p-2 text-sm font-normal" />
              </label>
              <p className="text-xs text-muted-foreground">يُحفظ الفيديو في مكتبة الفيديوهات أيضًا، لتستطيع ربطه بأماكن أخرى لاحقًا.</p>
            </div>
          )}
        </div>

        <label className="block space-y-1 text-sm font-semibold text-foreground">
          عنوان الشرح الذي يراه الطالب
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3 font-normal" />
        </label>

        {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm font-semibold text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground disabled:opacity-60">
            {source === "upload" ? <Upload className="size-4" /> : <Link2 className="size-4" />} {busy ? "جارٍ الحفظ..." : "حفظ الربط"}
          </button>
          <button type="button" onClick={onClose} className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted">إلغاء</button>
        </div>
      </form>
    </div>
  );
}
