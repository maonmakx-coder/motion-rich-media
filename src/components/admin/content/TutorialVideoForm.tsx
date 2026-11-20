import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, FileVideo, ImageIcon, Plus, Save, Upload, X } from "lucide-react";
import { ICON_TUTORIAL_TARGETS, getIconTutorialTarget, iconTutorialKey } from "@/lib/icon-tutorials";
import { formatDateTime, formatFileSize, saveErrorMessage, validateCoverFile, validateVideoFile, type TutorialRecord } from "@/lib/content-library";
import { saveTutorialVideo, type SavePhase } from "@/lib/content-library-client";
import type { UploadHandle } from "@/lib/sign-library-client";
import { mediaUrl } from "@/lib/media";

const PHASE_LABEL: Record<SavePhase, string> = {
  video: "جارٍ رفع الفيديو",
  cover: "جارٍ رفع صورة الغلاف",
  saving: "جارٍ حفظ بيانات الفيديو",
};

const GROUPS = [...new Set(ICON_TUTORIAL_TARGETS.map((target) => target.group))];

function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== "function") {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

type Props = {
  initialTargetId: string;
  records: TutorialRecord[];
  onSaved: (message: string) => Promise<void>;
};

export function TutorialVideoForm({ initialTargetId, records, onSaved }: Props) {
  const byKey = useMemo(() => new Map(records.map((record) => [record.key, record])), [records]);
  const initialRecord = byKey.get(iconTutorialKey(initialTargetId)) ?? null;
  const initialTarget = getIconTutorialTarget(initialTargetId);

  const [targetId, setTargetId] = useState(initialTargetId);
  const [title, setTitle] = useState(initialRecord?.title ?? (initialTarget ? `شرح استخدام ${initialTarget.label}` : ""));
  const [description, setDescription] = useState(initialRecord?.description ?? "");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [videoError, setVideoError] = useState("");
  const [coverError, setCoverError] = useState("");
  const [inputVersion, setInputVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<{ phase: SavePhase; fraction: number } | null>(null);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const uploadRef = useRef<UploadHandle | null>(null);

  const target = getIconTutorialTarget(targetId);
  const existing = byKey.get(iconTutorialKey(targetId)) ?? null;
  const videoPreview = useObjectUrl(videoFile);
  const coverPreview = useObjectUrl(coverFile);

  function selectTarget(nextId: string) {
    const nextTarget = getIconTutorialTarget(nextId);
    const nextRecord = byKey.get(iconTutorialKey(nextId)) ?? null;
    setTargetId(nextId);
    setTitle(nextRecord?.title ?? (nextTarget ? `شرح استخدام ${nextTarget.label}` : ""));
    setDescription(nextRecord?.description ?? "");
    setVideoFile(null);
    setCoverFile(null);
    setVideoError("");
    setCoverError("");
    setInputVersion((value) => value + 1);
    setMessage(null);
  }

  function pickVideo(file: File | null) {
    const error = file ? validateVideoFile(file) : null;
    setVideoError(error ?? "");
    setVideoFile(error ? null : file);
    setMessage(null);
  }

  function pickCover(file: File | null) {
    const error = file ? validateCoverFile(file) : null;
    setCoverError(error ?? "");
    setCoverFile(error ? null : file);
    setMessage(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!target) {
      setMessage({ tone: "error", text: "اختر الأيقونة التي يشرحها الفيديو." });
      return;
    }
    if (!title.trim()) {
      setMessage({ tone: "error", text: "اكتب عنوانًا واضحًا للفيديو." });
      return;
    }
    if (!videoFile && !existing) {
      setMessage({ tone: "error", text: "اختر ملف فيديو لغة الإشارة بصيغة MP4." });
      return;
    }
    if (!videoFile && !coverFile && existing && title.trim() === existing.title && description.trim() === existing.description) {
      setMessage({ tone: "error", text: "لا توجد تغييرات لحفظها." });
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      await saveTutorialVideo({
        target,
        existing,
        title,
        description,
        videoFile,
        coverFile,
        onProgress: (phase, fraction) => setProgress({ phase, fraction }),
        onUpload: (handle) => {
          uploadRef.current = handle;
        },
      });
      setVideoFile(null);
      setCoverFile(null);
      setInputVersion((value) => value + 1);
      const text = existing ? `تم حفظ تعديلات فيديو «${target.label}».` : `تم رفع الفيديو وربطه بأيقونة «${target.label}».`;
      setMessage({ tone: "success", text });
      await onSaved(text);
    } catch (error) {
      console.error("Icon tutorial save failed", error);
      setMessage({ tone: "error", text: saveErrorMessage(error) });
    } finally {
      uploadRef.current = null;
      setSaving(false);
      setProgress(null);
    }
  }

  const percent = progress ? Math.round(progress.fraction * 100) : 0;

  return (
    <form onSubmit={submit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]" aria-label="إضافة فيديو بلغة الإشارة">
      <div className="space-y-4">
        <fieldset disabled={saving} className="space-y-4">
          <label className="block space-y-2 text-sm font-semibold text-foreground">
            الأيقونة التي يشرحها الفيديو
            <select value={targetId} onChange={(event) => selectTarget(event.target.value)} className="h-12 w-full rounded-lg border border-input bg-background px-3" required>
              {GROUPS.map((group) => (
                <optgroup key={group} label={group}>
                  {ICON_TUTORIAL_TARGETS.filter((item) => item.group === group).map((item) => (
                    <option key={item.id} value={item.id}>
                      {byKey.has(iconTutorialKey(item.id)) ? "✓ " : ""}
                      {item.label} · {item.area}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {target && (
            <div className={existing ? "rounded-xl border border-gold/40 bg-gold/5 p-3 text-sm" : "rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm"}>
              <p className="font-bold text-foreground">{target.label}</p>
              <p className="mt-1 text-xs text-muted-foreground">مكانها في الموقع: {target.area} · {target.group}</p>
              <p className="mt-2 text-xs font-semibold text-foreground">
                {existing
                  ? `لهذه الأيقونة فيديو محفوظ منذ ${formatDateTime(existing.createdAt)}. أي ملف جديد ترفعه سيحل محله.`
                  : "لا يوجد فيديو لهذه الأيقونة بعد."}
              </p>
            </div>
          )}

          <label className="block space-y-2 text-sm font-semibold text-foreground">
            عنوان الفيديو
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
          </label>

          <div className="space-y-1">
            <label className="block space-y-2 text-sm font-semibold text-foreground">
              وصف مختصر لما يشرحه الفيديو (اختياري)
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={3} placeholder="مثال: يوضح الفيديو كيف يكبّر الطالب حجم الخط من شريط الأدوات." className="w-full rounded-lg border border-input bg-background p-3" />
            </label>
            <p className="text-left text-xs text-muted-foreground">{description.length} / 500</p>
          </div>

          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm font-semibold text-foreground"><FileVideo className="size-4 text-primary" /> ملف فيديو لغة الإشارة (MP4 حتى 50 ميجابايت)</p>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-input bg-muted/40 p-4 text-sm transition hover:border-primary focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Upload className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-foreground">{videoFile ? <bdi>{videoFile.name}</bdi> : existing ? "اختيار فيديو جديد بدل الحالي" : "اضغط لاختيار ملف الفيديو"}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {videoFile ? formatFileSize(videoFile.size) : existing ? <>الحالي: <bdi>{existing.fileName}</bdi> · اتركه للاحتفاظ به</> : "صيغة MP4 فقط"}
                </span>
              </span>
              <input key={`video-${inputVersion}`} aria-label="ملف فيديو لغة الإشارة" type="file" accept=".mp4,video/mp4" onChange={(event) => pickVideo(event.target.files?.[0] ?? null)} className="sr-only" />
            </label>
            {videoError && <p role="alert" className="text-xs font-semibold text-destructive">{videoError}</p>}
          </div>

          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm font-semibold text-foreground"><ImageIcon className="size-4 text-primary" /> صورة غلاف (اختياري)</p>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-input bg-muted/40 p-3 text-sm transition hover:border-primary focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><ImageIcon className="size-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-foreground">{coverFile ? <bdi>{coverFile.name}</bdi> : "اضغط لاختيار صورة الغلاف"}</span>
                <span className="block text-xs text-muted-foreground">{coverFile ? formatFileSize(coverFile.size) : "JPG أو PNG أو WEBP أو AVIF حتى 20 ميجابايت"}</span>
              </span>
              <input key={`cover-${inputVersion}`} aria-label="صورة غلاف الفيديو" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => pickCover(event.target.files?.[0] ?? null)} className="sr-only" />
            </label>
            <p className="text-xs text-muted-foreground">إذا لم تختر صورة، تُؤخذ صورة الغلاف تلقائيًا من منتصف الفيديو الجديد.</p>
            {coverError && <p role="alert" className="text-xs font-semibold text-destructive">{coverError}</p>}
          </div>
        </fieldset>

        {progress && (
          <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-3">
            <div className="flex items-center justify-between text-sm font-semibold text-foreground">
              <span>{PHASE_LABEL[progress.phase]}</span>
              <span>{percent}%</span>
            </div>
            <div role="progressbar" aria-label={PHASE_LABEL[progress.phase]} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-60">
            {saving ? <Upload className="size-4 animate-pulse" /> : existing ? <Save className="size-4" /> : <Plus className="size-4" />}
            {saving ? "جارٍ الحفظ..." : existing ? "حفظ التعديلات" : "رفع الفيديو وربطه بالأيقونة"}
          </button>
          {saving && progress?.phase !== "saving" && (
            <button type="button" onClick={() => uploadRef.current?.abort()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold text-foreground hover:bg-muted">
              <X className="size-4" /> إلغاء الرفع
            </button>
          )}
        </div>

        {message && (
          <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive" : "flex items-start gap-2 rounded-xl bg-success/10 p-3 text-sm font-semibold text-success"}>
            {message.tone === "success" && <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}
            {message.text}
          </p>
        )}
      </div>

      <aside className="space-y-3 rounded-2xl border border-border bg-muted/30 p-4" aria-label="معاينة الفيديو">
        <h4 className="text-sm font-bold text-foreground">معاينة قبل الحفظ</h4>
        {videoPreview ? (
          <video src={videoPreview} controls playsInline className="aspect-video w-full rounded-xl bg-black object-contain" poster={coverPreview ?? undefined} />
        ) : existing ? (
          <video src={mediaUrl("sign-videos", existing.videoPath)} controls playsInline preload="metadata" className="aspect-video w-full rounded-xl bg-black object-contain" poster={existing.thumbnailPath ? mediaUrl("site-media", existing.thumbnailPath) : undefined} />
        ) : (
          <div className="grid aspect-video w-full place-items-center rounded-xl border border-dashed border-border bg-background text-center text-sm text-muted-foreground">
            <span className="space-y-2 p-4">
              <FileVideo className="mx-auto size-8" />
              <span className="block">اختر ملف الفيديو لمعاينته هنا</span>
            </span>
          </div>
        )}
        {coverPreview && <img src={coverPreview} alt="صورة الغلاف المختارة" className="aspect-video w-full rounded-xl object-cover" />}
        <p className="text-xs leading-5 text-muted-foreground">بعد الحفظ يظهر الفيديو للطلاب عند زر المساعدة بجوار الأيقونة، وفي صفحة «لغة الإشارة».</p>
      </aside>
    </form>
  );
}
