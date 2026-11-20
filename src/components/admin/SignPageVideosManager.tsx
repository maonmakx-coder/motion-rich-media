import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, CircleDashed, FileVideo, Hand, Play, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { deleteSignVideo, saveSignVideo } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import {
  SIGN_PAGES,
  SIGN_PAGES_GROUP,
  WHOLE_PAGE_LESSON,
  normalizeSectionTitle,
  pageCoverage,
  pageTitle,
  pageVideoKey,
  sectionTitlesFromHtml,
  sectionVideoKey,
  videosForPage,
} from "@/lib/sign-pages";

const WHOLE_PAGE = "__page__";
const OTHER_SECTION = "__other__";

async function captureCover(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("timeout")), 15000);
      video.addEventListener("error", () => reject(new Error("decode")), { once: true });
      video.addEventListener("loadedmetadata", () => {
        const done = () => {
          window.clearTimeout(timer);
          resolve();
        };
        const target = Number.isFinite(video.duration) && video.duration > 0 ? Math.min(1, video.duration / 2) : 0;
        if (target > 0) {
          video.addEventListener("seeked", done, { once: true });
          video.currentTime = target;
        } else {
          video.addEventListener("loadeddata", done, { once: true });
        }
      }, { once: true });
    });
    if (!video.videoWidth || !video.videoHeight) throw new Error("no frame");
    const scale = Math.min(1, 960 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no blob"))), "image/jpeg", 0.86));
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

type Props = { videos: Record<string, SignVideoRow>; onRefresh: () => Promise<void> };

/** Admin: link the administrator's own sign-language videos to each page of the site and its sections. */
export function SignPageVideosManager({ videos, onRefresh }: Props) {
  const [path, setPath] = useState(SIGN_PAGES[0]!.path);
  const [sections, setSections] = useState<string[]>([]);
  const [scanState, setScanState] = useState<"idle" | "loading" | "done" | "failed">("idle");
  const [target, setTarget] = useState(WHOLE_PAGE);
  const [otherSection, setOtherSection] = useState("");
  const [title, setTitle] = useState("");
  const [titleEdited, setTitleEdited] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [inputVersion, setInputVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  const coverage = useMemo(() => pageCoverage(videos), [videos]);
  const found = useMemo(() => videosForPage(videos, path), [videos, path]);
  const section = target === WHOLE_PAGE ? null : normalizeSectionTitle(target === OTHER_SECTION ? otherSection : target);
  const key = section ? sectionVideoKey(path, section) : pageVideoKey(path);
  const existing = videos[key]?.video_path ? videos[key] : null;

  // Read the page's current section headings, so videos follow the page as it is now.
  useEffect(() => {
    let cancelled = false;
    setScanState("loading");
    fetch(path, { headers: { accept: "text/html" } })
      .then((response) => (response.ok ? response.text() : Promise.reject(new Error(String(response.status)))))
      .then((html) => {
        if (cancelled) return;
        setSections(sectionTitlesFromHtml(html));
        setScanState("done");
      })
      .catch((error) => {
        console.warn("Page sections could not be read", error);
        if (!cancelled) {
          setSections([]);
          setScanState("failed");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  useEffect(() => {
    if (titleEdited) return;
    setTitle(section ? `شرح قسم «${section}»` : `شرح صفحة ${pageTitle(path)}`);
  }, [section, path, titleEdited]);

  function choosePage(nextPath: string) {
    setPath(nextPath);
    setTarget(WHOLE_PAGE);
    setOtherSection("");
    setTitleEdited(false);
    setFile(null);
    setInputVersion((value) => value + 1);
    setMessage(null);
    setPreviewKey(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (target === OTHER_SECTION && !section) return setMessage({ tone: "error", text: "اكتب عنوان القسم كما يظهر في الصفحة." });
    if (!title.trim()) return setMessage({ tone: "error", text: "اكتب عنوانًا للفيديو." });
    if (!file) return setMessage({ tone: "error", text: "اختر فيديو لغة الإشارة بصيغة MP4." });
    if (!file.name.toLowerCase().endsWith(".mp4") || (file.type && file.type !== "video/mp4")) return setMessage({ tone: "error", text: "يسمح برفع فيديو MP4 فقط." });
    if (file.size > 50 * 1024 * 1024) return setMessage({ tone: "error", text: "الحد الأقصى لحجم الفيديو 50 ميجابايت." });

    setBusy(true);
    setMessage(null);
    const videoPath = `sign-pages/${crypto.randomUUID()}.mp4`;
    let coverPath: string | null = null;
    try {
      const { error: uploadError } = await supabase.storage.from("sign-videos").upload(videoPath, file, { contentType: "video/mp4", upsert: false });
      if (uploadError) throw uploadError;
      try {
        const cover = await captureCover(file);
        const path = `sign-page-covers/${crypto.randomUUID()}.jpg`;
        const { error: coverError } = await supabase.storage.from("site-media").upload(path, cover, { contentType: "image/jpeg", upsert: false });
        if (!coverError) coverPath = path;
      } catch (error) {
        console.warn("Cover could not be created", error);
      }
      try {
        await saveSignVideo({
          data: {
            key,
            label: title.trim(),
            description: "",
            lesson: section ?? WHOLE_PAGE_LESSON,
            page: SIGN_PAGES_GROUP,
            video_path: videoPath,
            file_name: file.name,
            thumbnail_path: coverPath,
          },
        });
      } catch (error) {
        await supabase.storage.from("sign-videos").remove([videoPath]);
        if (coverPath) await supabase.storage.from("site-media").remove([coverPath]);
        throw error;
      }
      setMessage({ tone: "success", text: existing ? "تم استبدال الفيديو بالفيديو الجديد." : `تم رفع الفيديو وربطه ${section ? `بقسم «${section}»` : `بصفحة ${pageTitle(path)}`}.` });
      setFile(null);
      setInputVersion((value) => value + 1);
      await onRefresh();
    } catch (error) {
      console.error("Sign page video upload failed", error);
      setMessage({ tone: "error", text: "تعذر رفع الفيديو أو حفظ بياناته. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  async function remove(videoKey: string, name: string) {
    if (!window.confirm(`حذف فيديو «${name}»؟ سيُحذف ملف الفيديو نهائيًا.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await deleteSignVideo({ data: { key: videoKey } });
      if (previewKey === videoKey) setPreviewKey(null);
      await onRefresh();
      setMessage({ tone: "success", text: `تم حذف فيديو «${name}».` });
    } catch (error) {
      console.error("Sign page video delete failed", error);
      setMessage({ tone: "error", text: "تعذر حذف الفيديو. حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  const linked = [...(found.page ? [found.page] : []), ...found.sections];

  return (
    <section aria-labelledby="sign-pages-title" className="space-y-6 rounded-2xl border-2 border-primary/25 bg-card p-5 shadow-soft sm:p-6">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-gold"><Hand className="size-4" /> لغة الإشارة في كل الموقع</p>
        <h2 id="sign-pages-title" className="mt-1 text-2xl font-bold text-foreground">فيديوهات شرح الصفحات والأقسام بلغة الإشارة</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          ارفع فيديو لغة الإشارة الذي سجلته لشرح صفحة كاملة أو قسم محدد منها. يظهر شرح الصفحة عند الضغط على زر «لغة الإشارة» أو «شاهد الفيديو» بجانب الشاشة، ويظهر زر «شاهد الفيديو» بجانب عنوان كل قسم له فيديو.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[560px] text-right text-sm">
          <caption className="sr-only">حالة فيديوهات لغة الإشارة لكل صفحة</caption>
          <thead className="bg-muted text-foreground"><tr><th className="p-3">الصفحة</th><th className="p-3">شرح الصفحة كاملة</th><th className="p-3">أقسام لها فيديو</th><th className="p-3"><span className="sr-only">إجراء</span></th></tr></thead>
          <tbody>
            {coverage.map((page) => (
              <tr key={page.path} className={page.path === path ? "border-t border-border bg-primary/5" : "border-t border-border"}>
                <td className="p-3"><span className="font-semibold text-foreground">{page.title}</span> <span className="text-xs text-muted-foreground" dir="ltr">{page.path}</span></td>
                <td className="p-3">{page.hasPageVideo ? <span className="inline-flex items-center gap-1 font-semibold text-success"><CheckCircle2 className="size-4" /> موجود</span> : <span className="inline-flex items-center gap-1 text-muted-foreground"><CircleDashed className="size-4" /> لا يوجد</span>}</td>
                <td className="p-3 text-foreground">{page.sectionCount}</td>
                <td className="p-3"><button type="button" onClick={() => choosePage(page.path)} aria-label={`إدارة فيديوهات صفحة ${page.title}`} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted">{page.path === path ? "الصفحة المختارة" : "اختيار"}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={submit} className="grid gap-4 rounded-2xl border border-border bg-background p-4 sm:p-5 md:grid-cols-2" aria-label="رفع فيديو شرح بلغة الإشارة لصفحة أو قسم">
        <label className="space-y-2 text-sm font-semibold text-foreground">
          الصفحة
          <select value={path} onChange={(event) => choosePage(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3">
            {SIGN_PAGES.map((page) => <option key={page.path} value={page.path}>{page.title}</option>)}
          </select>
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          ما الذي يشرحه الفيديو
          <select value={target} onChange={(event) => { setTarget(event.target.value); setMessage(null); }} className="h-11 w-full rounded-lg border border-input bg-background px-3">
            <option value={WHOLE_PAGE}>الصفحة كاملة</option>
            {sections.map((heading) => <option key={heading} value={heading}>{videos[sectionVideoKey(path, heading)]?.video_path ? "✓ " : ""}القسم: {heading}</option>)}
            <option value={OTHER_SECTION}>قسم آخر (اكتب عنوانه)</option>
          </select>
          <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
            {scanState === "loading" ? <><RefreshCw className="size-3 animate-spin" /> جارٍ قراءة أقسام الصفحة...</> : scanState === "failed" ? "تعذر قراءة أقسام الصفحة؛ يمكنك كتابة عنوان القسم." : `أقسام الصفحة الحالية: ${sections.length}`}
          </span>
        </label>
        {target === OTHER_SECTION && (
          <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">
            عنوان القسم كما يظهر في الصفحة
            <input value={otherSection} onChange={(event) => setOtherSection(event.target.value)} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
          </label>
        )}
        <label className="space-y-2 text-sm font-semibold text-foreground">
          عنوان الفيديو
          <input value={title} onChange={(event) => { setTitle(event.target.value); setTitleEdited(true); }} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          فيديو لغة الإشارة (MP4 حتى 50 ميجابايت)
          <input key={inputVersion} type="file" accept="video/mp4,.mp4" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="block w-full rounded-lg border border-dashed border-input bg-muted/40 p-2 text-sm" />
        </label>
        {existing && <p className="rounded-lg bg-gold/10 p-3 text-sm text-foreground md:col-span-2">لهذا الجزء فيديو محفوظ بالفعل («{existing.label}»). الفيديو الجديد سيحل محله.</p>}
        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
          <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-60">
            <Upload className="size-4" /> {busy ? "جارٍ الرفع والحفظ..." : existing ? "استبدال الفيديو" : "رفع الفيديو وربطه"}
          </button>
          {message && <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-sm font-semibold text-destructive" : "text-sm font-semibold text-success"}>{message.text}</p>}
        </div>
      </form>

      <div className="space-y-3">
        <h3 className="flex items-center gap-2 font-bold text-foreground"><FileVideo className="size-5 text-primary" /> فيديوهات صفحة {pageTitle(path)}</h3>
        {linked.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">لم يُربط فيديو بهذه الصفحة أو أقسامها بعد.</p>
        ) : (
          <ul className="space-y-2">
            {linked.map((video) => {
              const missing = video.section !== null && scanState === "done" && !sections.includes(video.section);
              return (
                <li key={video.key} className="space-y-2 rounded-xl border border-border bg-background p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{video.title}</p>
                      <p className="text-xs text-muted-foreground">{video.section ? `القسم: ${video.section}` : "شرح الصفحة كاملة"}</p>
                      {missing && <p className="mt-1 text-xs font-semibold text-gold">هذا القسم لم يعد موجودًا بنفس العنوان في الصفحة؛ ارفع الفيديو للقسم الجديد أو احذف هذا الفيديو.</p>}
                    </div>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => setPreviewKey(previewKey === video.key ? null : video.key)} aria-label={`${previewKey === video.key ? "إخفاء" : "تشغيل"} ${video.title}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted">
                        {previewKey === video.key ? <X className="size-3.5" /> : <Play className="size-3.5" />} {previewKey === video.key ? "إخفاء" : "تشغيل"}
                      </button>
                      <button type="button" disabled={busy} onClick={() => void remove(video.key, video.title)} aria-label={`حذف ${video.title}`} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50">
                        <Trash2 className="size-3.5" /> حذف
                      </button>
                    </div>
                  </div>
                  {previewKey === video.key && video.row.video_path && (
                    <video src={mediaUrl("sign-videos", video.row.video_path)} controls autoPlay playsInline className="aspect-video w-full max-w-xl rounded-lg bg-black" />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {found.other.length > 0 && <p className="text-xs text-muted-foreground">تظهر أيضًا في زر «لغة الإشارة» لهذه الصفحة {found.other.length} فيديوهات محفوظة سابقًا (تدار من قسم فيديوهات الكلمات والجمل).</p>}
      </div>
    </section>
  );
}
