import { useMemo, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  CircleHelp,
  FileVideo,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { deleteSignVideo, saveSignVideo } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import {
  ICON_TUTORIAL_PAGE,
  ICON_TUTORIAL_TARGETS,
  getIconTutorialTarget,
  iconTutorialKey,
} from "@/lib/icon-tutorials";

type IconTutorialManagerProps = {
  videos: Record<string, SignVideoRow>;
  onRefresh: () => Promise<void>;
};

async function captureTutorialThumbnail(file: File): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      video.addEventListener("error", () => reject(new Error("تعذر قراءة الفيديو لإنشاء صورة غلاف.")), { once: true });
      video.addEventListener("loadedmetadata", () => {
        const target = Number.isFinite(video.duration) && video.duration > 0 ? Math.min(1, video.duration / 2) : 0;
        if (target > 0) {
          video.addEventListener("seeked", () => resolve(), { once: true });
          video.currentTime = target;
        } else if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          resolve();
        } else {
          video.addEventListener("loadeddata", () => resolve(), { once: true });
        }
      }, { once: true });
      video.load();
    });

    if (!video.videoWidth || !video.videoHeight) throw new Error("ملف الفيديو لا يحتوي على إطار صالح.");
    const scale = Math.min(1, 960 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("تعذر إنشاء صورة مصغرة للفيديو.");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("تعذر حفظ صورة الفيديو.")), "image/jpeg", 0.86);
    });
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export function IconTutorialManager({ videos, onRefresh }: IconTutorialManagerProps) {
  const [targetId, setTargetId] = useState(ICON_TUTORIAL_TARGETS[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [fileInputVersion, setFileInputVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "ready" | "missing">("all");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  const selectedTarget = getIconTutorialTarget(targetId);
  const selectedKey = iconTutorialKey(targetId);
  const existingVideo = videos[selectedKey]?.page === ICON_TUTORIAL_PAGE && videos[selectedKey]?.video_path
    ? videos[selectedKey]
    : null;

  const tutorialRows = useMemo(
    () => ICON_TUTORIAL_TARGETS.map((target) => {
      const video = videos[iconTutorialKey(target.id)];
      const saved = video?.page === ICON_TUTORIAL_PAGE && video.video_path ? video : null;
      return { target, video: saved };
    }),
    [videos],
  );
  const linkedCount = tutorialRows.filter((row) => Boolean(row.video)).length;
  const groups = [...new Set(ICON_TUTORIAL_TARGETS.map((target) => target.group))];
  const filteredRows = tutorialRows.filter(({ target, video }) => {
    const query = [target.label, target.group, target.area, video?.label, video?.description].join(" ").toLocaleLowerCase("ar-EG");
    return (groupFilter === "all" || target.group === groupFilter) &&
      (statusFilter === "all" || (statusFilter === "ready" ? Boolean(video) : !video)) &&
      (!search.trim() || query.includes(search.trim().toLocaleLowerCase("ar-EG")));
  });

  function selectTarget(nextId: string) {
    const nextTarget = getIconTutorialTarget(nextId);
    const nextVideo = videos[iconTutorialKey(nextId)];
    const saved = nextVideo?.page === ICON_TUTORIAL_PAGE && nextVideo.video_path ? nextVideo : null;
    setTargetId(nextId);
    setTitle(saved?.label ?? (nextTarget ? `شرح استخدام ${nextTarget.label}` : ""));
    setDescription(saved?.description ?? "");
    setVideoFile(null);
    setCoverFile(null);
    setFileInputVersion((value) => value + 1);
    setFeedback("");
  }

  function editTutorial(targetIdToEdit: string) {
    selectTarget(targetIdToEdit);
    document.getElementById("icon-tutorial-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function saveTutorial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTarget || !title.trim()) {
      setFeedback("اختر الأيقونة واكتب عنوانًا واضحًا للفيديو.");
      return;
    }
    if (!existingVideo?.video_path && !videoFile) {
      setFeedback("ارفع ملف فيديو MP4 لربطه بهذه الأيقونة.");
      return;
    }
    if (videoFile) {
      if (!videoFile.name.toLowerCase().endsWith(".mp4") || (videoFile.type && videoFile.type !== "video/mp4")) {
        setFeedback("يسمح برفع فيديو بصيغة MP4 فقط.");
        return;
      }
      if (videoFile.size > 50 * 1024 * 1024) {
        setFeedback("الحد الأقصى لحجم الفيديو 50 ميجابايت.");
        return;
      }
    }
    if (coverFile) {
      if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(coverFile.type)) {
        setFeedback("صورة الغلاف يجب أن تكون JPG أو PNG أو WEBP أو AVIF.");
        return;
      }
      if (coverFile.size > 20 * 1024 * 1024) {
        setFeedback("الحد الأقصى لحجم صورة الغلاف 20 ميجابايت.");
        return;
      }
    }

    setSaving(true);
    setFeedback("");
    let uploadedVideoPath: string | null = null;
    let uploadedThumbnailPath: string | null = null;
    let saved = false;
    let nextVideoPath = existingVideo?.video_path ?? "";
    let nextFileName = existingVideo?.file_name ?? "icon-tutorial.mp4";
    let nextThumbnailPath = existingVideo?.thumbnail_path ?? null;

    try {
      if (videoFile) {
        uploadedVideoPath = `icon-tutorials/${crypto.randomUUID()}.mp4`;
        const { error } = await supabase.storage.from("sign-videos").upload(uploadedVideoPath, videoFile, {
          contentType: "video/mp4",
          upsert: false,
        });
        if (error) throw error;
        nextVideoPath = uploadedVideoPath;
        nextFileName = videoFile.name;

        // A new video without a newly selected cover should not keep an unrelated old thumbnail.
        nextThumbnailPath = null;
        if (!coverFile) {
          try {
            const thumbnail = await captureTutorialThumbnail(videoFile);
            uploadedThumbnailPath = `icon-tutorial-thumbnails/${crypto.randomUUID()}.jpg`;
            const { error: thumbnailError } = await supabase.storage.from("site-media").upload(uploadedThumbnailPath, thumbnail, {
              contentType: "image/jpeg",
              upsert: false,
            });
            if (thumbnailError) throw thumbnailError;
            nextThumbnailPath = uploadedThumbnailPath;
          } catch (thumbnailError) {
            // A failed thumbnail upload must never leave a path pointing to a missing object.
            uploadedThumbnailPath = null;
            nextThumbnailPath = null;
            console.warn("Icon tutorial thumbnail could not be generated", thumbnailError);
          }
        }
      }

      if (coverFile) {
        uploadedThumbnailPath = `icon-tutorial-thumbnails/${crypto.randomUUID()}-${coverFile.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
        const { error } = await supabase.storage.from("site-media").upload(uploadedThumbnailPath, coverFile, {
          contentType: coverFile.type,
          upsert: false,
        });
        if (error) throw error;
        nextThumbnailPath = uploadedThumbnailPath;
      }

      await saveSignVideo({
        data: {
          key: selectedKey,
          label: title.trim(),
          description: description.trim(),
          lesson: selectedTarget.group,
          page: ICON_TUTORIAL_PAGE,
          video_path: nextVideoPath,
          file_name: nextFileName,
          thumbnail_path: nextThumbnailPath,
        },
      });
      saved = true;
      await onRefresh().catch((refreshError) => console.error("Icon tutorial refresh failed after saving", refreshError));
      setFeedback(existingVideo ? "تم حفظ تعديلات الفيديو وربطه بالأيقونة." : "تم حفظ الفيديو وربطه بالأيقونة بنجاح.");
      setVideoFile(null);
      setCoverFile(null);
      setFileInputVersion((value) => value + 1);
    } catch (error) {
      console.error("Icon tutorial save failed", error);
      if (!saved) {
        if (uploadedVideoPath) await supabase.storage.from("sign-videos").remove([uploadedVideoPath]);
        if (uploadedThumbnailPath) await supabase.storage.from("site-media").remove([uploadedThumbnailPath]);
      }
      setFeedback("تعذر رفع الفيديو أو حفظ بياناته. تحقق من اتصال الإنترنت وصلاحيات التخزين ثم حاول مرة أخرى.");
    } finally {
      setSaving(false);
    }
  }

  async function removeTutorial(targetIdToRemove: string) {
    const target = getIconTutorialTarget(targetIdToRemove);
    if (!target) return;
    if (!window.confirm(`هل تريد حذف فيديو شرح «${target.label}»؟`)) return;
    setSaving(true);
    setFeedback("");
    try {
      await deleteSignVideo({ data: { key: iconTutorialKey(targetIdToRemove) } });
      await onRefresh();
      if (targetIdToRemove === targetId) {
        setTitle(`شرح استخدام ${target.label}`);
        setDescription("");
        setVideoFile(null);
        setCoverFile(null);
        setFileInputVersion((value) => value + 1);
      }
      setFeedback("تم حذف الفيديو وبيانات الربط من المكتبة.");
    } catch (error) {
      console.error("Icon tutorial delete failed", error);
      setFeedback("تعذر حذف الفيديو. حاول مرة أخرى.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-6 rounded-2xl border-2 border-primary/25 bg-card p-5 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-gold"><CircleHelp className="size-4" /> إدارة المحتوى التعليمي</p>
          <h2 className="mt-1 text-2xl font-bold text-foreground">لوحة تحكم إدارة فيديوهات شرح الأيقونات</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">ارفع فيديو لغة الإشارة المصرية، وحدد الأيقونة التي يشرحها. يظهر كل فيديو محفوظ في صفحة «لغة الإشارة»، ويظهر أيضًا عند زر المساعدة بجوار الأداة داخل صفحات الموقع (أدوات أعلى الموقع تُشرح في صفحة «لغة الإشارة»).</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-2 text-xs font-bold text-primary"><Video className="size-4" /> مكتبة دائمة</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">الأيقونات المسجلة في الدليل</p><p className="mt-1 text-2xl font-bold text-foreground">{ICON_TUTORIAL_TARGETS.length}</p></div>
        <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">فيديوهات محفوظة ومربوطة</p><p className="mt-1 text-2xl font-bold text-success">{linkedCount}</p></div>
        <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">أيقونات تنتظر فيديو</p><p className="mt-1 text-2xl font-bold text-foreground">{ICON_TUTORIAL_TARGETS.length - linkedCount}</p></div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <form id="icon-tutorial-form" onSubmit={saveTutorial} className="space-y-4 rounded-2xl border border-border bg-background p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Upload className="size-5" /></span>
            <div>
              <h3 className="font-bold text-foreground">{existingVideo ? "تعديل فيديو الأيقونة" : "إضافة فيديو جديد"}</h3>
              <p className="text-xs text-muted-foreground">اربط شرحًا مستقلًا بكل أداة</p>
            </div>
          </div>

          <label className="block space-y-2 text-sm font-semibold text-foreground">
            الأيقونة أو الأداة التي سيشرحها الفيديو
            <select value={targetId} onChange={(event) => selectTarget(event.target.value)} className="h-12 w-full rounded-lg border border-input bg-background px-3" required>
              {groups.map((group) => (
                <optgroup key={group} label={group}>
                  {ICON_TUTORIAL_TARGETS.filter((target) => target.group === group).map((target) => (
                    <option key={target.id} value={target.id}>{target.label} · {target.area}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {selectedTarget && (
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">
              <p className="font-bold text-foreground">{selectedTarget.label}</p>
              <p className="mt-1 text-xs text-muted-foreground">مكان الأداة: {selectedTarget.area}</p>
            </div>
          )}

          <label className="block space-y-2 text-sm font-semibold text-foreground">
            عنوان الفيديو
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="مثال: طريقة استخدام البحث في الموقع" className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
          </label>

          <label className="block space-y-2 text-sm font-semibold text-foreground">
            وصف مختصر للفيديو (اختياري)
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={3} placeholder="اكتب ما الذي سيتعلمه الطالب من هذا الشرح..." className="w-full rounded-lg border border-input bg-background p-3" />
          </label>

          <label className="block space-y-2 text-sm font-semibold text-foreground">
            فيديو لغة الإشارة بصيغة MP4 (حتى 50 ميجابايت)
            <input key={fileInputVersion} type="file" accept=".mp4,video/mp4" onChange={(event) => setVideoFile(event.target.files?.[0] ?? null)} className="block w-full text-sm text-foreground" required={!existingVideo?.video_path} />
          </label>
          {existingVideo?.file_name && <p className="text-xs text-muted-foreground">الفيديو الحالي: {existingVideo.file_name}. اترك اختيار الملف فارغًا للاحتفاظ به.</p>}

          <label className="block space-y-2 text-sm font-semibold text-foreground">
            صورة غلاف للفيديو (اختياري، حتى 20 ميجابايت)
            <input key={fileInputVersion} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setCoverFile(event.target.files?.[0] ?? null)} className="block w-full text-sm text-foreground" />
          </label>
          <p className="text-xs leading-5 text-muted-foreground">عند عدم اختيار صورة غلاف، يحاول النظام استخراج صورة تلقائيًا من الفيديو الجديد.</p>

          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
              {saving ? <><Upload className="size-4 animate-pulse" /> جارٍ الحفظ...</> : <><Plus className="size-4" /> {existingVideo ? "حفظ التعديلات" : "حفظ الفيديو وربطه بالأيقونة"}</>}
            </button>
            {existingVideo && <button type="button" disabled={saving} onClick={() => selectTarget(targetId)} className="rounded-xl border border-border px-4 py-3 text-sm font-semibold text-foreground hover:bg-muted">إلغاء التعديلات</button>}
          </div>
          {feedback && <p role="status" className="rounded-xl bg-muted p-3 text-sm text-foreground">{feedback}</p>}
        </form>

        <div className="space-y-4">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-foreground"><FileVideo className="size-5 text-primary" /> مكتبة الفيديوهات وربط الأيقونات</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">تظهر هنا جميع مواضع الأيقونات المسجلة، مع حالة وجود فيديو لكل موضع.</p>
          </div>
          <label className="relative block">
            <Search className="absolute right-3 top-3 size-4 text-muted-foreground" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث باسم الأيقونة أو الصفحة..." className="h-10 w-full rounded-lg border border-input bg-background pr-9 pl-3 text-sm text-foreground" />
          </label>
          <div className="flex flex-wrap gap-2">
            <select value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm text-foreground">
              <option value="all">كل الأقسام</option>
              {groups.map((group) => <option key={group} value={group}>{group}</option>)}
            </select>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "all" | "ready" | "missing")} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm text-foreground">
              <option value="all">كل الحالات</option>
              <option value="ready">لها فيديو</option>
              <option value="missing">تحتاج فيديو</option>
            </select>
          </div>

          <div className="max-h-[760px] space-y-2 overflow-y-auto pr-1">
            {filteredRows.map(({ target, video }) => (
              <article key={target.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background p-3">
                {video?.thumbnail_path ? (
                  <img src={mediaUrl("site-media", video.thumbnail_path)} alt="" className="size-16 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="grid size-16 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><CircleHelp className="size-7" /></span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-foreground">{target.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{target.area} · {target.group}</p>
                  {video ? (
                    <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-success"><CheckCircle2 className="size-3.5" /> {video.label}</p>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">لم يتم ربط فيديو بعد</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" disabled={saving} onClick={() => editTutorial(target.id)} aria-label={`تعديل شرح ${target.label}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50">
                    <Pencil className="size-3.5" /> {video ? "تعديل" : "إضافة"}
                  </button>
                  {video && (
                    <button type="button" disabled={saving} onClick={() => void removeTutorial(target.id)} aria-label={`حذف شرح ${target.label}`} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-2.5 py-2 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50">
                      <Trash2 className="size-3.5" /> حذف
                    </button>
                  )}
                </div>
              </article>
            ))}
            {filteredRows.length === 0 && <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">لا توجد أيقونات مطابقة للبحث أو الفلاتر.</p>}
          </div>
        </div>
      </div>
      <p className="text-xs leading-6 text-muted-foreground">يُحفظ ملف الفيديو في مساحة التخزين الخاصة «sign-videos»، وتحفظ بيانات العنوان والوصف ومعرّف الأيقونة والغلاف في جدول «sign_videos». لا تُحذف فيديوهات لغة الإشارة الأخرى أو بياناتها.</p>
    </section>
  );
}
