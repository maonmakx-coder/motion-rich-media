import { useMemo, useState } from "react";
import { AlertTriangle, CheckSquare, ExternalLink, Film, MoveRight, Pencil, Play, Plus, RefreshCw, Replace, Search, Square, Trash2, Upload, X } from "lucide-react";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import { deleteSignVideo, moveSignVideo, saveSignVideo } from "@/lib/admin.functions";
import { uploadVideoFor, validateNewsVideo, validateSignVideo } from "@/lib/sign-links-client";
import { resetPublicSignVideos } from "@/lib/public-sign-videos";
import { SIGN_PAGES, SIGN_PAGES_GROUP, SITE_WIDE, WHOLE_PAGE_LESSON } from "@/lib/sign-pages";
import { NEWS_VIDEO_PREFIX } from "@/lib/content-videos";
import { buildVideoLibrary, filterVideoLibrary, placementKey, sectionTitle, VIDEO_SECTIONS, type LibraryEntry, type VideoSectionId } from "@/lib/video-library";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";

type Props = { videos: Record<string, SignVideoRow>; onRefresh: () => Promise<void> };
type Notice = { tone: "success" | "error"; text: string };
type Panel = { key: string; mode: "rename" | "replace" | "move" } | null;

const PLACES = [...SIGN_PAGES, { path: SITE_WIDE, title: "كل صفحات الموقع" }];
const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm";
// Compact video rows: one short line per video, buttons side by side.
const rowButton = "inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-border px-1.5 text-[11px] font-semibold leading-none text-foreground hover:bg-muted disabled:opacity-50";
// Keeps the buttons of every row in the same place when a row has no «نقل» or «مكانه في الموقع».
const rowButtonSpace = `${rowButton} invisible`;
const smallButton = "inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50";

const folderOf = (path: string | null) => (path && path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "sign-pages");
const fileNameOf = (row: SignVideoRow) => row.file_name || (row.video_path ?? "video.mp4").split("/").pop() || "video.mp4";
const errorText = (error: unknown, fallback: string) => (error instanceof Error && /[؀-ۿ]/.test(error.message) ? error.message : fallback);

/**
 * Admin only: «مكتبة فيديوهات الموقع». Every video of the site in one list (from the sign_videos
 * table): play, rename, replace, move, delete, add, search and filter by section. Deleting asks
 * first and removes only the chosen videos; a stored file still used elsewhere is kept.
 */
export function SiteVideoLibraryManager({ videos, onRefresh }: Props) {
  const entries = useMemo(() => buildVideoLibrary(videos), [videos]);
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<VideoSectionId | "all">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [playing, setPlaying] = useState<LibraryEntry | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [moveDraft, setMoveDraft] = useState({ path: "/", text: "" });
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [adding, setAdding] = useState(false);
  const [addDraft, setAddDraft] = useState({ name: "", path: "/", text: "" });
  const [addFile, setAddFile] = useState<File | null>(null);

  const shown = useMemo(() => filterVideoLibrary(entries, query, section), [entries, query, section]);
  const counts = useMemo(() => {
    const all = new Map<VideoSectionId, number>();
    for (const entry of entries) all.set(entry.section, (all.get(entry.section) ?? 0) + 1);
    return all;
  }, [entries]);
  const fileUses = useMemo(() => {
    const uses = new Map<string, number>();
    for (const row of Object.values(videos)) if (row.video_path) uses.set(row.video_path, (uses.get(row.video_path) ?? 0) + 1);
    return uses;
  }, [videos]);
  // Only videos still in the list can stay selected.
  const chosen = entries.filter((entry) => selected.has(entry.key));
  const allShownSelected = shown.length > 0 && shown.every((entry) => selected.has(entry.key));

  async function refresh() {
    resetPublicSignVideos();
    await onRefresh();
  }

  function toggle(key: string) {
    setConfirming(false);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleShown() {
    setConfirming(false);
    setSelected((current) => {
      const next = new Set(current);
      for (const entry of shown) {
        if (allShownSelected) next.delete(entry.key);
        else next.add(entry.key);
      }
      return next;
    });
  }

  function openPanel(entry: LibraryEntry, mode: "rename" | "replace" | "move") {
    if (panel?.key === entry.key && panel.mode === mode) return setPanel(null);
    setNotice(null);
    setPanel({ key: entry.key, mode });
    setNameDraft(entry.name);
    setReplaceFile(null);
    setMoveDraft({ path: entry.path ?? "/", text: entry.siteText ?? "" });
  }

  async function run(action: () => Promise<string>, failure: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const done = await action();
      await refresh();
      setNotice({ tone: "success", text: done });
    } catch (error) {
      console.error("Video library action failed", error);
      setNotice({ tone: "error", text: errorText(error, failure) });
    } finally {
      setBusy(false);
    }
  }

  async function deleteChosen() {
    const list = chosen;
    if (!list.length || busy) return;
    setBusy(true);
    setNotice(null);
    const failed: string[] = [];
    for (const entry of list) {
      try {
        await deleteSignVideo({ data: { key: entry.key } });
      } catch (error) {
        console.error("Video delete failed", entry.key, error);
        failed.push(entry.name);
      }
    }
    try {
      await refresh();
    } catch (error) {
      console.error("Video list refresh failed", error);
    }
    setSelected(new Set(failed.length ? list.filter((entry) => failed.includes(entry.name)).map((entry) => entry.key) : []));
    setConfirming(false);
    setPlaying(null);
    setPanel(null);
    setBusy(false);
    const deleted = list.length - failed.length;
    setNotice(failed.length
      ? { tone: "error", text: `تم حذف ${deleted.toLocaleString("ar-EG")} من ${list.length.toLocaleString("ar-EG")}. تعذر حذف: ${failed.join("، ")}.` }
      : { tone: "success", text: deleted === 1 ? `تم حذف الفيديو «${list[0]!.name}» وإزالة ربطه من الموقع. لم تتغير أي فيديوهات أخرى.` : `تم حذف ${deleted.toLocaleString("ar-EG")} فيديوهات وإزالة ربطها من الموقع. لم تتغير أي فيديوهات أخرى.` });
  }

  function deleteOne(entry: LibraryEntry) {
    setSelected(new Set([entry.key]));
    setConfirming(true);
    setNotice(null);
    document.getElementById("video-library-confirm")?.scrollIntoView?.({ block: "nearest" });
  }

  const rename = (entry: LibraryEntry) => run(async () => {
    const label = nameDraft.trim();
    if (!label) throw new Error("اكتب اسم الفيديو.");
    const row = entry.row;
    await saveSignVideo({ data: { key: row.key, label, description: row.description ?? "", lesson: row.lesson || "عام", page: row.page, video_path: row.video_path!, file_name: fileNameOf(row), thumbnail_path: row.thumbnail_path } });
    setPanel(null);
    return `تم تغيير اسم الفيديو إلى «${label}».`;
  }, "تعذر حفظ الاسم. حاول مرة أخرى.");

  const replace = (entry: LibraryEntry) => run(async () => {
    if (!replaceFile) throw new Error("اختر ملف الفيديو الجديد أولًا.");
    const news = entry.key.startsWith(NEWS_VIDEO_PREFIX);
    const invalid = (news ? validateNewsVideo : validateSignVideo)(replaceFile);
    if (invalid) throw new Error(invalid);
    const row = entry.row;
    await uploadVideoFor(entry.key, { label: row.label, lesson: row.lesson || "عام", page: row.page, description: row.description ?? "", folder: folderOf(row.video_path), validate: news ? validateNewsVideo : validateSignVideo }, replaceFile);
    setPanel(null);
    setReplaceFile(null);
    return `تم استبدال فيديو «${entry.name}». يظهر الفيديو الجديد في نفس مكانه على الموقع.`;
  }, "تعذر رفع الفيديو الجديد. تحقق من الاتصال ثم حاول مرة أخرى.");

  const move = (entry: LibraryEntry) => run(async () => {
    const text = moveDraft.text.trim();
    const to = placementKey(moveDraft.path, text);
    if (to === entry.key) throw new Error("هذا هو مكان الفيديو الحالي.");
    if (videos[to]) throw new Error(`يوجد فيديو محفوظ بالفعل في هذا المكان («${videos[to]!.label}»). احذفه أو استبدله أولًا.`);
    await moveSignVideo({ data: { from: entry.key, to, lesson: text || WHOLE_PAGE_LESSON } });
    setPanel(null);
    const where = PLACES.find((place) => place.path === moveDraft.path)?.title ?? moveDraft.path;
    return `تم نقل «${entry.name}» إلى ${text ? `«${text}» في ` : ""}${where}.`;
  }, "تعذر نقل الفيديو. حاول مرة أخرى.");

  const add = () => run(async () => {
    const name = addDraft.name.trim();
    if (!name) throw new Error("اكتب اسم الفيديو كما سيظهر في الموقع.");
    if (!addFile) throw new Error("اضغط «اختيار فيديو» واختر ملف MP4.");
    const invalid = validateSignVideo(addFile);
    if (invalid) throw new Error(invalid);
    const text = addDraft.text.trim();
    const key = placementKey(addDraft.path, text);
    if (videos[key] && !window.confirm(`يوجد فيديو محفوظ في هذا المكان («${videos[key]!.label}»). هل تريد استبداله بالفيديو الجديد؟`)) throw new Error("لم يتم الحفظ. الفيديو الحالي كما هو.");
    await uploadVideoFor(key, { label: name, lesson: text || WHOLE_PAGE_LESSON, page: SIGN_PAGES_GROUP, folder: "sign-pages" }, addFile);
    setAdding(false);
    setAddDraft({ name: "", path: "/", text: "" });
    setAddFile(null);
    return `تم حفظ «${name}» في مكتبة فيديوهات الموقع، ويظهر زر «شاهد الفيديو» في مكانه على الموقع.`;
  }, "تعذر حفظ الفيديو. تحقق من الاتصال ثم حاول مرة أخرى.");

  return (
    <section id="site-video-library" aria-labelledby="site-video-library-title" className="space-y-3 rounded-2xl border-2 border-gold/50 bg-card p-3 shadow-soft sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Film className="size-4 shrink-0 text-gold" aria-hidden="true" />
            <h2 id="site-video-library-title" className="text-lg font-bold leading-tight text-foreground">مكتبة فيديوهات الموقع</h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground" data-library-total>
              عدد الفيديوهات: {entries.length.toLocaleString("ar-EG")}
            </span>
          </div>
          <p className="mt-0.5 max-w-3xl text-xs leading-5 text-muted-foreground">
            كل فيديوهات الموقع في مكان واحد. كل فيديو محفوظ في قاعدة البيانات ومربوط بمكانه على الموقع. أي تعديل أو استبدال أو نقل أو حذف هنا يظهر في الموقع مباشرة.
          </p>
        </div>
        <button type="button" onClick={() => { setAdding((open) => !open); setNotice(null); }} aria-expanded={adding} className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-primary px-3 py-1 text-xs font-bold text-primary-foreground hover:opacity-90">
          {adding ? <X className="size-3.5" aria-hidden="true" /> : <Plus className="size-3.5" aria-hidden="true" />} {adding ? "إغلاق" : "إضافة فيديو جديد"}
        </button>
      </div>

      {adding && (
        <form onSubmit={(event) => { event.preventDefault(); void add(); }} aria-label="إضافة فيديو جديد" className="grid gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-semibold text-foreground">اسم الفيديو (كما يظهر في الموقع)
            <input value={addDraft.name} onChange={(event) => setAddDraft((draft) => ({ ...draft, name: event.target.value }))} maxLength={200} className={inputClass} />
          </label>
          <label className="space-y-1 text-sm font-semibold text-foreground">الصفحة
            <select value={addDraft.path} onChange={(event) => setAddDraft((draft) => ({ ...draft, path: event.target.value }))} className={inputClass}>
              {PLACES.map((place) => <option key={place.path} value={place.path}>{place.title}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-semibold text-foreground sm:col-span-2">النص على الموقع الذي يشرحه الفيديو (اتركه فارغًا لشرح الصفحة كاملة)
            <input value={addDraft.text} onChange={(event) => setAddDraft((draft) => ({ ...draft, text: event.target.value }))} maxLength={200} placeholder="مثال: نظام الفرق" className={inputClass} />
          </label>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border-2 border-dashed border-primary/40 bg-background px-3 py-1.5 text-sm font-bold text-primary focus-within:outline focus-within:outline-2 focus-within:outline-primary">
              <Upload className="size-4" aria-hidden="true" /> اختيار فيديو
              <input type="file" accept="video/mp4,.mp4" aria-label="ملف الفيديو الجديد (MP4)" onChange={(event) => setAddFile(event.target.files?.[0] ?? null)} className="sr-only" />
            </label>
            <span className="text-sm text-muted-foreground">{addFile ? addFile.name : "لم يتم اختيار فيديو"}</span>
            <button type="submit" disabled={busy} className="ms-auto inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">
              {busy ? <RefreshCw className="size-4 animate-spin" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />} حفظ الفيديو
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-3 sm:grid-cols-[1fr_16rem]">
        <label className="relative block">
          <span className="sr-only">البحث عن فيديو باسمه</span>
          <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث عن فيديو باسمه..." className={`${inputClass} pr-9`} />
        </label>
        <label className="block">
          <span className="sr-only">تصفية حسب القسم</span>
          <select aria-label="تصفية حسب القسم" value={section} onChange={(event) => setSection(event.target.value as VideoSectionId | "all")} className={inputClass}>
            <option value="all">كل الأقسام ({entries.length.toLocaleString("ar-EG")})</option>
            {VIDEO_SECTIONS.filter((item) => counts.get(item.id)).map((item) => <option key={item.id} value={item.id}>{item.title} ({counts.get(item.id)!.toLocaleString("ar-EG")})</option>)}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 p-3">
        <button type="button" onClick={toggleShown} disabled={!shown.length} className={smallButton}>
          {allShownSelected ? <CheckSquare className="size-4" aria-hidden="true" /> : <Square className="size-4" aria-hidden="true" />} {allShownSelected ? "إلغاء تحديد الظاهر" : "تحديد كل الظاهر"}
        </button>
        <span className="text-sm text-foreground" data-selected-count>المحدد: {chosen.length.toLocaleString("ar-EG")}</span>
        {chosen.length > 0 && <button type="button" onClick={() => { setSelected(new Set()); setConfirming(false); }} className={smallButton}>إلغاء التحديد</button>}
        <button type="button" onClick={() => { setConfirming(true); setNotice(null); }} disabled={!chosen.length || busy} className="ms-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-destructive px-3 py-1.5 text-sm font-bold text-destructive-foreground disabled:opacity-40">
          <Trash2 className="size-4" aria-hidden="true" /> حذف المحدد ({chosen.length.toLocaleString("ar-EG")})
        </button>
      </div>

      {confirming && chosen.length > 0 && (
        <div id="video-library-confirm" role="alertdialog" aria-labelledby="video-library-confirm-title" className="space-y-3 rounded-2xl border-2 border-destructive/50 bg-destructive/5 p-4">
          <p id="video-library-confirm-title" className="flex items-center gap-2 font-bold text-destructive"><AlertTriangle className="size-5" aria-hidden="true" /> تأكيد حذف {chosen.length === 1 ? "هذا الفيديو" : `${chosen.length.toLocaleString("ar-EG")} فيديوهات`}</p>
          <ul className="list-inside list-disc space-y-1 text-sm text-foreground">
            {chosen.map((entry) => <li key={entry.key}><span className="font-semibold">{entry.name}</span> — {sectionTitle(entry.section)} · {entry.place}{entry.siteText ? ` · «${entry.siteText}»` : ""}</li>)}
          </ul>
          <p className="text-sm text-muted-foreground">سيُحذف الفيديو وربطه من قاعدة البيانات ويختفي زره من الموقع. لن يتغير أي فيديو آخر، والملف المستخدم في مكان آخر يبقى محفوظًا.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void deleteChosen()} disabled={busy} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-destructive px-4 py-2 text-sm font-bold text-destructive-foreground disabled:opacity-50">
              {busy ? <RefreshCw className="size-4 animate-spin" aria-hidden="true" /> : <Trash2 className="size-4" aria-hidden="true" />} {busy ? "جارٍ الحذف..." : "نعم، احذف"}
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="inline-flex min-h-10 items-center rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted">إلغاء</button>
          </div>
        </div>
      )}

      {notice && <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive" : "rounded-xl bg-success/10 p-3 text-sm font-semibold text-success"}>{notice.text}</p>}

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">لا توجد فيديوهات مطابقة.</p>
      ) : (
        <ul aria-label="فيديوهات الموقع" className="max-h-[75vh] space-y-1 overflow-y-auto pe-1" data-video-list>
          {shown.map((entry) => {
            const isSelected = selected.has(entry.key);
            const open = panel?.key === entry.key ? panel.mode : null;
            const shared = (fileUses.get(entry.row.video_path ?? "") ?? 0) > 1;
            return (
              <li key={entry.key} data-video-key={entry.key} className={`rounded-lg border px-2 py-1 ${isSelected ? "border-destructive/50 bg-destructive/5" : "border-border bg-background"}`}>
                <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1 md:grid-cols-[auto_auto_minmax(0,1fr)_auto]" data-video-row>
                  <input type="checkbox" checked={isSelected} onChange={() => toggle(entry.key)} aria-label={`تحديد ${entry.name}`} className="size-4 shrink-0 accent-primary" />
                  {entry.row.thumbnail_path ? (
                    <img src={mediaUrl("site-media", entry.row.thumbnail_path)} alt="" loading="lazy" className="h-7 w-12 shrink-0 rounded bg-muted object-cover" data-video-thumb />
                  ) : (
                    <span className="grid h-7 w-12 shrink-0 place-items-center rounded bg-gradient-sea text-primary-foreground" data-video-thumb><Film className="size-3.5" aria-hidden="true" /></span>
                  )}
                  <div className="min-w-0">
                    <h3 className="truncate text-[13px] font-bold leading-5 text-foreground" title={entry.name}>{entry.name}</h3>
                    <p className="flex min-w-0 items-center gap-1.5 text-[11px] leading-4">
                      <span className="shrink-0 rounded-full bg-gold/15 px-1.5 font-bold text-terracotta">{sectionTitle(entry.section)}</span>
                      <span className="truncate text-muted-foreground" title={`${entry.place}${entry.siteText ? ` · «${entry.siteText}»` : ""} · ${fileNameOf(entry.row)}`}>
                        {entry.place}{entry.siteText && entry.siteText !== entry.name ? ` · النص: «${entry.siteText}»` : ""} · <span dir="auto">{fileNameOf(entry.row)}</span>{shared ? " · الملف مستخدم في مكان آخر أيضًا" : ""}
                      </span>
                    </p>
                  </div>
                  <div className="col-span-3 flex flex-nowrap items-center gap-1 overflow-x-auto md:col-span-1">
                    <button type="button" onClick={() => setPlaying(entry)} aria-label={`تشغيل ${entry.name}`} className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-gradient-sea px-1.5 text-[11px] font-bold leading-none text-primary-foreground"><Play className="size-3 fill-current" aria-hidden="true" /> تشغيل</button>
                    <button type="button" onClick={() => openPanel(entry, "rename")} aria-expanded={open === "rename"} aria-label={`تعديل اسم ${entry.name}`} className={rowButton}><Pencil className="size-3" aria-hidden="true" /> تعديل</button>
                    <button type="button" onClick={() => openPanel(entry, "replace")} aria-expanded={open === "replace"} aria-label={`استبدال ${entry.name}`} className={rowButton}><Replace className="size-3" aria-hidden="true" /> استبدال</button>
                    {entry.movable ? <button type="button" onClick={() => openPanel(entry, "move")} aria-expanded={open === "move"} aria-label={`نقل ${entry.name}`} className={rowButton}><MoveRight className="size-3" aria-hidden="true" /> نقل</button> : <span aria-hidden="true" className={rowButtonSpace}><MoveRight className="size-3" /> نقل</span>}
                    {entry.path ? <a href={entry.path} target="_blank" rel="noreferrer" className={rowButton}><ExternalLink className="size-3" aria-hidden="true" /> مكانه في الموقع</a> : <span aria-hidden="true" className={rowButtonSpace}><ExternalLink className="size-3" /> مكانه في الموقع</span>}
                    <button type="button" onClick={() => deleteOne(entry)} disabled={busy} aria-label={`حذف ${entry.name}`} className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-destructive/40 px-1.5 text-[11px] font-semibold leading-none text-destructive hover:bg-destructive/5 disabled:opacity-50"><Trash2 className="size-3" aria-hidden="true" /> حذف</button>
                  </div>
                </div>

                {open === "rename" && (
                  <form onSubmit={(event) => { event.preventDefault(); void rename(entry); }} className="mt-1.5 flex flex-wrap items-end gap-2 rounded-xl bg-muted/60 p-3">
                    <label className="min-w-[14rem] flex-1 space-y-1 text-sm font-semibold text-foreground">اسم الفيديو
                      <input value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} maxLength={200} className={inputClass} />
                    </label>
                    <button type="submit" disabled={busy} className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">حفظ الاسم</button>
                  </form>
                )}
                {open === "replace" && (
                  <form onSubmit={(event) => { event.preventDefault(); void replace(entry); }} className="mt-1.5 flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 p-3">
                    <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border-2 border-dashed border-primary/40 bg-background px-3 py-1.5 text-sm font-bold text-primary focus-within:outline focus-within:outline-2 focus-within:outline-primary">
                      <Upload className="size-4" aria-hidden="true" /> اختيار الفيديو الجديد
                      <input type="file" accept={entry.key.startsWith(NEWS_VIDEO_PREFIX) ? "video/mp4,video/webm,.mp4,.webm" : "video/mp4,.mp4"} aria-label={`الفيديو الجديد لـ${entry.name}`} onChange={(event) => setReplaceFile(event.target.files?.[0] ?? null)} className="sr-only" />
                    </label>
                    <span className="text-sm text-muted-foreground">{replaceFile ? replaceFile.name : "لم يتم اختيار فيديو"}</span>
                    <button type="submit" disabled={busy || !replaceFile} className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الرفع..." : "حفظ الفيديو الجديد"}</button>
                  </form>
                )}
                {open === "move" && (
                  <form onSubmit={(event) => { event.preventDefault(); void move(entry); }} className="mt-1.5 grid gap-2 rounded-xl bg-muted/60 p-3 sm:grid-cols-[14rem_1fr_auto] sm:items-end">
                    <label className="space-y-1 text-sm font-semibold text-foreground">نقل إلى صفحة
                      <select value={moveDraft.path} onChange={(event) => setMoveDraft((draft) => ({ ...draft, path: event.target.value }))} className={inputClass}>
                        {PLACES.map((place) => <option key={place.path} value={place.path}>{place.title}</option>)}
                      </select>
                    </label>
                    <label className="space-y-1 text-sm font-semibold text-foreground">النص على الموقع (فارغ = الصفحة كاملة)
                      <input value={moveDraft.text} onChange={(event) => setMoveDraft((draft) => ({ ...draft, text: event.target.value }))} maxLength={200} className={inputClass} />
                    </label>
                    <button type="submit" disabled={busy} className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">نقل الفيديو</button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {playing && (
        <SignVideoViewer
          heading={playing.name}
          eyebrow={sectionTitle(playing.section)}
          videos={[{ key: playing.key, title: playing.name, videoPath: playing.row.video_path, thumbnailPath: playing.row.thumbnail_path }]}
          initialKey={playing.key}
          onClose={() => setPlaying(null)}
        />
      )}
    </section>
  );
}
