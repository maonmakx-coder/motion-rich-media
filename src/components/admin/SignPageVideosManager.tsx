import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { GuideStepVideosManager } from "@/components/admin/GuideStepVideosManager";
import { AlertCircle, CheckCircle2, CircleDashed, FileVideo, Hand, Link2, Play, Plus, RefreshCw, Save, Trash2, Upload, Video, X } from "lucide-react";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import {
  SIGN_PAGES,
  KIND_LABELS,
  SITE_WIDE,
  WHOLE_PAGE_LESSON,
  libraryVideos,
  normalizeSectionTitle,
  pageCoverage,
  pageTitle,
  pageVideoKey,
  pageItemsFromHtml,
  targetVideoKey,
  videosForPage,
  type LibraryVideo,
  type PageItem,
  type PageVideo,
} from "@/lib/sign-pages";
import { linkVideo, unlinkVideo, uploadLibraryVideo, validateSignVideo } from "@/lib/sign-links-client";

const WHOLE_PAGE = "__page__";
const OTHER_TEXT = "__other__";
const AREA_LABELS: Record<PageItem["area"], string> = { top: "أعلى الموقع والقائمة الرئيسية", page: "محتوى الصفحة", bottom: "أسفل الموقع" };
type StatusFilter = "missing" | "linked" | "all";

type Props = { videos: Record<string, SignVideoRow>; onRefresh: () => Promise<void> };

/** Admin: link the administrator's own sign-language videos to each page of the site and its content. */
export function SignPageVideosManager({ videos, onRefresh }: Props) {
  const [path, setPath] = useState(SIGN_PAGES[0]!.path);
  const [items, setItems] = useState<PageItem[]>([]);
  const [scanState, setScanState] = useState<"idle" | "loading" | "done" | "failed">("idle");
  const [target, setTarget] = useState(WHOLE_PAGE);
  const [otherText, setOtherText] = useState("");
  const [phrase, setPhrase] = useState(false);
  const [siteWide, setSiteWide] = useState(false);
  const [source, setSource] = useState<"library" | "upload">("upload");
  const [selected, setSelected] = useState("");
  const [title, setTitle] = useState("");
  const [titleEdited, setTitleEdited] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [inputVersion, setInputVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("missing");
  const formRef = useRef<HTMLFormElement>(null);

  const coverage = useMemo(() => pageCoverage(videos), [videos]);
  const found = useMemo(() => videosForPage(videos, path), [videos, path]);
  const library = useMemo(() => libraryVideos(videos), [videos]);
  const text = target === WHOLE_PAGE ? null : normalizeSectionTitle(target === OTHER_TEXT ? otherText : target);
  const key = text ? targetVideoKey(siteWide ? SITE_WIDE : path, text, phrase) : pageVideoKey(path);
  const existing = videos[key]?.video_path ? videos[key] : null;

  // Read everything on the page as it is now (menu, headings, buttons, fields, texts...).
  useEffect(() => {
    let cancelled = false;
    setItems([]);
    setScanState("loading");
    fetch(path, { headers: { accept: "text/html" } })
      .then((response) => (response.ok ? response.text() : Promise.reject(new Error(String(response.status)))))
      .then((html) => {
        if (cancelled) return;
        setItems(pageItemsFromHtml(html));
        setScanState("done");
      })
      .catch((error) => {
        console.warn("Page sections could not be read", error);
        if (!cancelled) {
          setItems([]);
          setScanState("failed");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  useEffect(() => {
    if (titleEdited) return;
    setTitle(text ? `شرح «${text}»` : `شرح صفحة ${pageTitle(path)}`);
  }, [text, path, titleEdited]);

  function choosePage(nextPath: string) {
    setPath(nextPath);
    setTarget(WHOLE_PAGE);
    setOtherText("");
    setPhrase(false);
    setSiteWide(false);
    setTitleEdited(false);
    setFile(null);
    setInputVersion((value) => value + 1);
    setMessage(null);
    setPreviewKey(null);
  }

  /** «تغيير الفيديو»: open a saved link in the form, so a new video can be chosen and saved for the same place. */
  function editLink(video: PageVideo) {
    if (video.target === null) {
      setTarget(WHOLE_PAGE);
      setOtherText("");
    } else if (!video.phrase && items.some((item) => item.text === video.target)) {
      setTarget(video.target);
      setOtherText("");
    } else {
      setTarget(OTHER_TEXT);
      setOtherText(video.target);
    }
    setPhrase(video.phrase);
    setSiteWide(video.siteWide);
    setTitle(video.title);
    setTitleEdited(true);
    setFile(null);
    setInputVersion((value) => value + 1);
    setMessage({ tone: "success", text: `اختر الفيديو الجديد لـ«${video.target ?? `صفحة ${pageTitle(path)}`}» ثم اضغط «حفظ الفيديو».` });
    formRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  /** «إضافة فيديو» for a text that has none yet: selects it in the form, ready for «رفع فيديو». */
  function addFor(item: PageItem) {
    setTarget(item.text);
    setOtherText("");
    setPhrase(false);
    setSiteWide(item.area !== "page");
    setTitleEdited(false);
    setSource("upload");
    setFile(null);
    setInputVersion((value) => value + 1);
    setMessage({ tone: "success", text: `اضغط «رفع فيديو» واختر فيديو MP4 لـ«${item.text}»، ثم اضغط «حفظ الفيديو».` });
    formRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (target === OTHER_TEXT && !text) return setMessage({ tone: "error", text: "اكتب النص أو الكلمة كما تظهر في الصفحة." });
    if (!title.trim()) return setMessage({ tone: "error", text: "اكتب عنوانًا للفيديو." });
    const picked = library.find((video) => video.videoPath === selected) ?? null;
    if (source === "library" && !picked) return setMessage({ tone: "error", text: "اختر فيديو من مكتبة الفيديوهات." });
    if (source === "upload") {
      if (!file) return setMessage({ tone: "error", text: "اختر فيديو لغة الإشارة بصيغة MP4." });
      const invalid = validateSignVideo(file);
      if (invalid) return setMessage({ tone: "error", text: invalid });
    }

    setBusy(true);
    setMessage(null);
    try {
      const video: LibraryVideo = source === "upload" ? await uploadLibraryVideo(file!, title) : picked!;
      await linkVideo(key, title, text ?? WHOLE_PAGE_LESSON, video);
      setMessage({ tone: "success", text: existing ? `تم حفظ الفيديو الجديد لـ«${text ?? `صفحة ${pageTitle(path)}`}». الفيديو السابق باقٍ في المكتبة.` : `تم حفظ الفيديو وربطه ${text ? `بـ«${text}»` : `بصفحة ${pageTitle(path)}`}.` });
      setFile(null);
      setInputVersion((value) => value + 1);
      await onRefresh();
    } catch (error) {
      console.error("Sign page video save failed", error);
      setMessage({ tone: "error", text: "تعذر رفع الفيديو أو حفظ الربط. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  async function unlink(video: PageVideo) {
    if (typeof window !== "undefined" && typeof window.confirm === "function" && !window.confirm(`حذف فيديو «${video.title}» من ${video.target ? `«${video.target}»` : "الصفحة"}؟ لن يظهر زر «شاهد الفيديو» لهذا الجزء بعد الحذف.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await unlinkVideo(video.key);
      if (previewKey === video.key) setPreviewKey(null);
      await onRefresh();
      setMessage({ tone: "success", text: `تم حذف الفيديو من ${video.target ? `«${video.target}»` : "الصفحة"}. نسخة الفيديو باقية في مكتبة الفيديوهات إن احتجت إليها لاحقًا.` });
    } catch (error) {
      console.error("Sign page video unlink failed", error);
      setMessage({ tone: "error", text: "تعذر حذف الفيديو. حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  const own = [...(found.page ? [found.page] : []), ...[...found.targets, ...found.phrases].filter((video) => !video.siteWide)];
  const everywhere = [...found.targets, ...found.phrases].filter((video) => video.siteWide);

  // Every text on the page, with its video status («موجود» / «يحتاج إلى فيديو»).
  const linkedByKey = new Map([...own, ...everywhere].map((video) => [video.key, video]));
  const statusRows = items.map((item) => {
    const itemKey = targetVideoKey(item.area === "page" ? path : SITE_WIDE, item.text);
    return { item, video: videos[itemKey]?.video_path ? linkedByKey.get(itemKey) ?? null : null };
  });
  const pageRows = statusRows.filter((entry) => entry.item.area === "page");
  const missingCount = pageRows.filter((entry) => !entry.video).length;
  const linkedCount = pageRows.length - missingCount;
  const shownRows = pageRows.filter((entry) => (statusFilter === "all" ? true : statusFilter === "missing" ? !entry.video : Boolean(entry.video)));

  const renderLink = (video: PageVideo) => {
    const missing = video.target !== null && !video.phrase && !video.siteWide && scanState === "done" && items.length > 0 && !items.some((item) => item.text === video.target);
    return (
      <li key={video.key} className="space-y-2 rounded-xl border border-border bg-background p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-foreground">{video.title}</p>
            <p className="text-xs text-muted-foreground">{video.target === null ? "شرح الصفحة كاملة" : video.phrase ? `كلمة أو عبارة: «${video.target}»` : `النص: «${video.target}»`}</p>
            {missing && <p className="mt-1 text-xs font-semibold text-gold">قد لا يكون هذا النص ظاهرًا الآن في الصفحة؛ الربط محفوظ، ويمكنك ربط الفيديو بالنص الجديد.</p>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={busy} onClick={() => editLink(video)} aria-label={`تغيير فيديو ${video.title}`} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-primary/40 bg-primary/5 px-2.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/10 disabled:opacity-50">
              <Video className="size-3.5" aria-hidden="true" /> تغيير الفيديو
            </button>
            <button type="button" onClick={() => setPreviewKey(previewKey === video.key ? null : video.key)} aria-label={`${previewKey === video.key ? "إخفاء" : "تشغيل"} ${video.title}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted">
              {previewKey === video.key ? <X className="size-3.5" /> : <Play className="size-3.5" />} {previewKey === video.key ? "إخفاء" : "تشغيل"}
            </button>
            <button type="button" disabled={busy} onClick={() => void unlink(video)} aria-label={`حذف فيديو ${video.title}`} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50">
              <Trash2 className="size-3.5" aria-hidden="true" /> حذف الفيديو
            </button>
          </div>
        </div>
        {previewKey === video.key && video.row.video_path && (
          <video src={mediaUrl("sign-videos", video.row.video_path)} controls autoPlay playsInline className="aspect-video w-full max-w-xl rounded-lg bg-black" />
        )}
      </li>
    );
  };

  return (
    <section aria-labelledby="sign-pages-title" className="space-y-6 rounded-2xl border-2 border-primary/25 bg-card p-5 shadow-soft sm:p-6">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-gold"><Hand className="size-4" /> لغة الإشارة في كل الموقع</p>
        <h2 id="sign-pages-title" className="mt-1 text-2xl font-bold text-foreground">إدارة فيديوهات لغة الإشارة</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          اختر الصفحة، ثم العنوان أو الفقرة أو النص، ثم «رفع فيديو» و«حفظ الفيديو». يظهر للطلاب والزوار زر «شاهد الفيديو ▶» بجانب هذا النص تحديدًا، ويُحفظ الفيديو بشكل دائم. شرح الصفحة كاملة يعمل من زر «لغة الإشارة» الثابت بجانب الشاشة.
        </p>
        <p className="mt-2 flex max-w-3xl items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm leading-6 text-foreground">
          <Link2 className="mt-1 size-4 shrink-0 text-primary" />
          لربط فيديو بأي عنصر في القائمة الرئيسية أو زر أو خانة إدخال أو تعليمات أو جدول: اختر الصفحة، ثم اختر العنصر من قائمة «ما الذي يشرحه الفيديو» (أو اكتب نصه كما يظهر)، ثم ارفع الفيديو أو اختره من المكتبة. يظهر بجانبه زر «شاهد الفيديو» تلقائيًا.
        </p>
      </div>

      {/* «رحلتك في ست خطوات» (دليل الطالب الجديد): one video per step, saved here. */}
      <GuideStepVideosManager videos={videos} onRefresh={onRefresh} />

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[560px] text-right text-sm">
          <caption className="sr-only">حالة فيديوهات لغة الإشارة لكل صفحة</caption>
          <thead className="bg-muted text-foreground"><tr><th className="p-3">الصفحة</th><th className="p-3">شرح الصفحة كاملة</th><th className="p-3">نصوص وعناصر مرتبطة</th><th className="p-3"><span className="sr-only">إجراء</span></th></tr></thead>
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

      <div className="space-y-3 rounded-2xl border border-border bg-background p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="sign-status-title" className="flex items-center gap-2 font-bold text-foreground"><Video className="size-5 text-primary" aria-hidden="true" /> حالة الفيديوهات في صفحة {pageTitle(path)}</h3>
          <div role="group" aria-label="عرض النصوص حسب حالة الفيديو" className="flex flex-wrap gap-1.5 text-xs">
            {([
              ["missing", `تحتاج إلى فيديو (${missingCount})`],
              ["linked", `لها فيديو (${linkedCount})`],
              ["all", `الكل (${pageRows.length})`],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={statusFilter === value} onClick={() => setStatusFilter(value)} className={statusFilter === value ? "rounded-full bg-primary px-3 py-1.5 font-bold text-primary-foreground" : "rounded-full border border-border px-3 py-1.5 font-semibold text-foreground hover:bg-muted"}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {scanState === "loading" ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><RefreshCw className="size-4 animate-spin" aria-hidden="true" /> جارٍ قراءة نصوص الصفحة...</p>
        ) : scanState === "failed" ? (
          <p className="text-sm text-muted-foreground">تعذر قراءة نصوص الصفحة الآن؛ يمكنك اختيار «نص أو كلمة أخرى» في النموذج وكتابة النص.</p>
        ) : shownRows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{statusFilter === "missing" ? "كل نصوص هذه الصفحة لها فيديو." : statusFilter === "linked" ? "لم يُضف فيديو لأي نص في هذه الصفحة بعد." : "لا توجد نصوص في هذه الصفحة."}</p>
        ) : (
          <ul aria-labelledby="sign-status-title" className="max-h-[28rem] space-y-1.5 overflow-y-auto pe-1">
            {shownRows.map(({ item, video }) => (
              <li key={item.text} data-sign-status={video ? "linked" : "missing"} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">{KIND_LABELS[item.kind]}</p>
                  <p className="line-clamp-2 text-sm font-semibold text-foreground">{item.text}</p>
                </div>
                {video ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-success"><CheckCircle2 className="size-4" aria-hidden="true" /> الفيديو موجود</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-terracotta"><AlertCircle className="size-4" aria-hidden="true" /> غير موجود – يحتاج إلى إضافة فيديو</span>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {video ? (
                    <>
                      <button type="button" onClick={() => setPreviewKey(previewKey === video.key ? null : video.key)} aria-label={`تشغيل فيديو «${item.text}»`} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted">
                        <Play className="size-3.5" aria-hidden="true" /> تشغيل
                      </button>
                      <button type="button" disabled={busy} onClick={() => editLink(video)} aria-label={`تعديل أو استبدال فيديو «${item.text}»`} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-primary/40 bg-primary/5 px-2.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/10 disabled:opacity-50">
                        <Video className="size-3.5" aria-hidden="true" /> تعديل / استبدال
                      </button>
                      <button type="button" disabled={busy} onClick={() => void unlink(video)} aria-label={`حذف فيديو «${item.text}»`} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-destructive/40 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50">
                        <Trash2 className="size-3.5" aria-hidden="true" /> حذف
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => addFor(item)} aria-label={`إضافة فيديو لـ«${item.text}»`} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:brightness-110 disabled:opacity-50">
                      <Plus className="size-3.5" aria-hidden="true" /> إضافة فيديو
                    </button>
                  )}
                </div>
                {video && previewKey === video.key && video.row.video_path && (
                  <video src={mediaUrl("sign-videos", video.row.video_path)} controls autoPlay playsInline className="aspect-video w-full max-w-xl rounded-lg bg-black" />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <form ref={formRef} onSubmit={submit} className="scroll-mt-28 grid gap-4 rounded-2xl border border-border bg-background p-4 sm:p-5 md:grid-cols-2" aria-label="ربط فيديو لغة إشارة بصفحة أو نص">
        <label className="space-y-2 text-sm font-semibold text-foreground">
          الصفحة
          <select value={path} onChange={(event) => choosePage(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3">
            {SIGN_PAGES.map((page) => <option key={page.path} value={page.path}>{page.title}</option>)}
          </select>
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          ما الذي يشرحه الفيديو
          <select
            value={target}
            onChange={(event) => {
              const value = event.target.value;
              setTarget(value);
              setPhrase(false);
              // Menu and header items are on every page.
              setSiteWide(items.find((item) => item.text === value)?.area === "top" || items.find((item) => item.text === value)?.area === "bottom");
              setMessage(null);
            }}
            className="h-11 w-full rounded-lg border border-input bg-background px-3"
          >
            <option value={WHOLE_PAGE}>الصفحة كاملة</option>
            {(["top", "page", "bottom"] as const).map((area) => {
              const inArea = items.filter((item) => item.area === area);
              return inArea.length ? (
                <optgroup key={area} label={AREA_LABELS[area]}>
                  {inArea.map((item) => (
                    <option key={item.text} value={item.text}>
                      {videos[targetVideoKey(item.area === "page" ? path : SITE_WIDE, item.text)]?.video_path ? "✓ " : ""}
                      {KIND_LABELS[item.kind]}: {item.text.length > 70 ? `${item.text.slice(0, 70)}…` : item.text}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
            <option value={OTHER_TEXT}>نص أو كلمة أخرى (اكتبها)</option>
          </select>
          <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
            {scanState === "loading" ? <><RefreshCw className="size-3 animate-spin" /> جارٍ قراءة عناصر الصفحة...</> : scanState === "failed" ? "تعذر قراءة عناصر الصفحة؛ يمكنك كتابة النص." : `عناصر الصفحة الحالية: ${items.length}`}
          </span>
        </label>
        {target === OTHER_TEXT && (
          <div className="space-y-2 md:col-span-2">
            <label className="block space-y-2 text-sm font-semibold text-foreground">
              النص كما يظهر في الصفحة (عنوان، زر، تعليمات، خانة...)
              <input value={otherText} onChange={(event) => setOtherText(event.target.value)} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
            </label>
            <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={phrase} onChange={(event) => setPhrase(event.target.checked)} /> كلمة أو عبارة: اعرض الزر بجانب أي نص يحتويها</label>
          </div>
        )}
        {target !== WHOLE_PAGE && (
          <label className="flex items-center gap-2 text-sm text-foreground md:col-span-2"><input type="checkbox" checked={siteWide} onChange={(event) => setSiteWide(event.target.checked)} /> اعرضه في كل صفحات الموقع (مثل أزرار وروابط أعلى الموقع)</label>
        )}
        <fieldset className="space-y-2 md:col-span-2">
          <legend className="mb-1 text-sm font-semibold text-foreground">مصدر الفيديو</legend>
          <div className="flex flex-wrap gap-2 text-sm">
            <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2"><input type="radio" name="sign-page-source" checked={source === "upload"} onChange={() => setSource("upload")} /> رفع فيديو جديد (MP4)</label>
            <label className="flex items-center gap-2 rounded-lg border border-border px-3 py-2"><input type="radio" name="sign-page-source" checked={source === "library"} onChange={() => setSource("library")} /> من مكتبة الفيديوهات ({library.length})</label>
          </div>
        </fieldset>
        {source === "library" ? (
          <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">
            فيديو من المكتبة
            <select value={selected} onChange={(event) => setSelected(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3">
              <option value="">اختر فيديو...</option>
              {library.map((video) => <option key={video.videoPath} value={video.videoPath}>{video.label}</option>)}
            </select>
          </label>
        ) : (
          <div className="space-y-2 text-sm font-semibold text-foreground">
            <span>فيديو لغة الإشارة (MP4 حتى 50 ميجابايت)</span>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed border-primary/40 bg-primary/5 p-2 text-primary transition hover:bg-primary/10 focus-within:outline focus-within:outline-2 focus-within:outline-primary">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-primary-foreground"><Upload className="size-4" aria-hidden="true" /> رفع فيديو</span>
              <span className={`min-w-0 truncate text-sm ${file ? "font-semibold text-foreground" : "font-normal text-muted-foreground"}`}>{file ? file.name : "لم يتم اختيار فيديو"}</span>
              <input key={inputVersion} type="file" accept="video/mp4,.mp4" aria-label="فيديو لغة الإشارة (MP4 حتى 50 ميجابايت)" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="sr-only" />
            </label>
          </div>
        )}
        <label className="space-y-2 text-sm font-semibold text-foreground">
          عنوان الفيديو
          <input value={title} onChange={(event) => { setTitle(event.target.value); setTitleEdited(true); }} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
        </label>
        {existing && <p className="rounded-lg bg-gold/10 p-3 text-sm text-foreground md:col-span-2">لهذا الجزء فيديو مرتبط بالفعل («{existing.label}»). «حفظ الفيديو» يستبدله بالفيديو الجديد، ويبقى الفيديو السابق في المكتبة.</p>}
        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
          <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-60">
            <Save className="size-4" aria-hidden="true" /> {busy ? "جارٍ الحفظ..." : "حفظ الفيديو"}
          </button>
          {message && <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-sm font-semibold text-destructive" : "text-sm font-semibold text-success"}>{message.text}</p>}
        </div>
      </form>

      <div className="space-y-3">
        <h3 className="flex items-center gap-2 font-bold text-foreground"><FileVideo className="size-5 text-primary" /> روابط صفحة {pageTitle(path)}</h3>
        {own.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">لم يُربط فيديو بهذه الصفحة أو محتواها بعد.</p>
        ) : (
          <ul className="space-y-2">{own.map(renderLink)}</ul>
        )}
        {everywhere.length > 0 && (
          <>
            <h3 className="pt-2 font-bold text-foreground">روابط تظهر في كل صفحات الموقع</h3>
            <ul className="space-y-2">{everywhere.map(renderLink)}</ul>
          </>
        )}
        {found.other.length > 0 && <p className="text-xs text-muted-foreground">تظهر أيضًا في زر «لغة الإشارة» لهذه الصفحة {found.other.length} فيديوهات محفوظة سابقًا (تدار من قسم فيديوهات الكلمات والجمل).</p>}
      </div>
    </section>
  );
}
