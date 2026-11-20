import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Eye, EyeOff, FolderPlus, Hand, ImagePlus, Loader2, Pencil, Plus, Save, Trash2, Upload, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteSignVideo, saveSignVideo } from "@/lib/admin.functions";
import { mediaUrl } from "@/lib/media";
import {
  DESCRIPTION_MAX,
  LIBRARY_HIDDEN_PAGE,
  LIBRARY_PAGE,
  SUGGESTED_TOPICS,
  TITLE_MAX,
  TOPIC_NAME_MAX,
  formatFileSize,
  formatVideoDate,
  newLibraryKey,
  sortVideos,
  topicName,
  validateCoverFile,
  validateVideoFile,
  type LibraryVideo,
  type SignTopic,
} from "@/lib/sign-library";
import {
  captureVideoCover,
  removeUploadedFiles,
  saveSignTopics,
  uploadWithProgress,
  type UploadHandle,
} from "@/lib/sign-library-client";
import { cn } from "@/lib/utils";

type Props = {
  videos: LibraryVideo[];
  topics: SignTopic[];
  onVideosChanged: () => Promise<void>;
  onTopicsChanged: (topics: SignTopic[]) => void;
};

type Notice = { tone: "success" | "error" | "info"; text: string } | null;
type Stage = "idle" | "video" | "cover" | "saving";

const emptyForm = { title: "", description: "", topicId: "", published: true };

function friendlyError(error: unknown) {
  const text = error instanceof Error ? error.message : "";
  if (text === "Forbidden" || text.includes("Unauthorized")) return "ليست لديك صلاحية إدارة فيديوهات لغة الإشارة. سجّل الدخول بحساب مسؤول المحتوى.";
  if (/[\u0600-\u06FF]/.test(text)) return text; // already a clear Arabic message
  return "تعذر إتمام العملية. حاول مرة أخرى.";
}

function safeMp4Name(name: string) {
  const base = name.replace(/\.mp4$/i, "").replace(/[\\/]/g, "_").slice(0, 240) || "video";
  return `${base}.mp4`;
}

export function SignLibraryManager({ videos, topics, onVideosChanged, onTopicsChanged }: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LibraryVideo | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState("");
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [newTopic, setNewTopic] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [topicBusy, setTopicBusy] = useState(false);
  const uploadRef = useRef<UploadHandle | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const busy = stage !== "idle";

  // Local preview of a newly chosen cover image.
  useEffect(() => {
    if (!coverFile) {
      setCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const counts = {
    total: videos.length,
    published: videos.filter((video) => video.published).length,
    hidden: videos.filter((video) => !video.published).length,
  };

  function openNew() {
    setEditing(null);
    setForm({ ...emptyForm, topicId: topics[0]?.id ?? "" });
    setVideoFile(null);
    setCoverFile(null);
    setFieldError("");
    setNotice(null);
    setFormOpen(true);
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  function openEdit(video: LibraryVideo) {
    setEditing(video);
    setForm({ title: video.title, description: video.description, topicId: video.topicId, published: video.published });
    setVideoFile(null);
    setCoverFile(null);
    setFieldError("");
    setNotice(null);
    setFormOpen(true);
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  function closeForm() {
    setFormOpen(false);
    setEditing(null);
    setForm(emptyForm);
    setVideoFile(null);
    setCoverFile(null);
    setFieldError("");
  }

  function pickVideo(file: File | null) {
    if (!file) return setVideoFile(null);
    const error = validateVideoFile(file);
    if (error) {
      setFieldError(error);
      setVideoFile(null);
      return;
    }
    setFieldError("");
    setVideoFile(file);
    if (!form.title.trim()) setForm((current) => ({ ...current, title: file.name.replace(/\.mp4$/i, "").slice(0, TITLE_MAX) }));
  }

  function pickCover(file: File | null) {
    if (!file) return setCoverFile(null);
    const error = validateCoverFile(file);
    if (error) {
      setFieldError(error);
      setCoverFile(null);
      return;
    }
    setFieldError("");
    setCoverFile(file);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) return setFieldError("اكتب اسم الموضوع أو الكلمة أو الجملة.");
    if (!form.topicId || !topics.some((topic) => topic.id === form.topicId)) return setFieldError("اختر القسم أو الموضوع الذي يتبعه الفيديو.");
    if (!editing && !videoFile) return setFieldError("اختر ملف الفيديو بصيغة MP4.");
    setFieldError("");
    setNotice(null);

    const key = editing?.key ?? newLibraryKey();
    const uploadedVideos: string[] = [];
    const uploadedCovers: string[] = [];
    try {
      let videoPath = editing?.videoPath ?? "";
      let fileName = editing?.fileName ?? "";
      if (videoFile) {
        const path = `sign-language/${crypto.randomUUID()}.mp4`;
        setStage("video");
        setProgress(0);
        uploadRef.current = uploadWithProgress("sign-videos", path, videoFile, "video/mp4", setProgress);
        await uploadRef.current.promise;
        uploadRef.current = null;
        uploadedVideos.push(path);
        videoPath = path;
        fileName = safeMp4Name(videoFile.name);
      }

      // A cover for every card: the chosen image, or a frame taken from the new video.
      let cover: Blob | null = coverFile;
      let coverType = coverFile?.type ?? "image/jpeg";
      if (!cover && videoFile && !editing?.thumbnailPath) {
        cover = await captureVideoCover(videoFile).catch(() => null);
        coverType = "image/jpeg";
      }
      let thumbnailPath: string | undefined;
      if (cover) {
        const extension = coverType === "image/png" ? "png" : coverType === "image/webp" ? "webp" : "jpg";
        const path = `sign-language-covers/${crypto.randomUUID()}.${extension}`;
        setStage("cover");
        setProgress(0);
        uploadRef.current = uploadWithProgress("site-media", path, cover, coverType, setProgress);
        await uploadRef.current.promise;
        uploadRef.current = null;
        uploadedCovers.push(path);
        thumbnailPath = path;
      }

      setStage("saving");
      await saveSignVideo({
        data: {
          key,
          label: title,
          description: form.description.trim(),
          lesson: form.topicId,
          page: form.published ? LIBRARY_PAGE : LIBRARY_HIDDEN_PAGE,
          video_path: videoPath,
          file_name: fileName,
          ...(thumbnailPath !== undefined ? { thumbnail_path: thumbnailPath } : {}),
        },
      });
      setNotice({
        tone: "success",
        text: editing
          ? "تم حفظ التعديلات بنجاح."
          : form.published
            ? "تم رفع الفيديو وحفظه ونشره للطلاب بنجاح."
            : "تم رفع الفيديو وحفظه مخفيًا. يمكنك نشره في أي وقت.",
      });
      closeForm();
      await onVideosChanged();
    } catch (error) {
      uploadRef.current = null;
      await removeUploadedFiles("sign-videos", uploadedVideos);
      await removeUploadedFiles("site-media", uploadedCovers);
      console.error("Saving sign-language video failed", error);
      setNotice({ tone: "error", text: friendlyError(error) });
    } finally {
      setStage("idle");
      setProgress(0);
    }
  }

  async function togglePublished(video: LibraryVideo) {
    setBusyKey(video.key);
    setNotice(null);
    try {
      await saveSignVideo({
        data: {
          key: video.key,
          label: video.title,
          description: video.description,
          lesson: video.topicId || "عام",
          page: video.published ? LIBRARY_HIDDEN_PAGE : LIBRARY_PAGE,
          video_path: video.videoPath,
          file_name: safeMp4Name(video.fileName),
        },
      });
      setNotice({ tone: "success", text: video.published ? `تم إخفاء «${video.title}» مؤقتًا عن الطلاب.` : `تم نشر «${video.title}» للطلاب.` });
      await onVideosChanged();
    } catch (error) {
      console.error("Changing publication failed", error);
      setNotice({ tone: "error", text: friendlyError(error) });
    } finally {
      setBusyKey(null);
    }
  }

  async function remove(video: LibraryVideo) {
    setBusyKey(video.key);
    setNotice(null);
    try {
      // The server deletes the files from storage first and the record only after that succeeded.
      await deleteSignVideo({ data: { key: video.key } });
      setConfirmDelete(null);
      if (editing?.key === video.key) closeForm();
      setNotice({ tone: "success", text: `تم حذف «${video.title}» وملفاته من التخزين.` });
      await onVideosChanged();
    } catch (error) {
      console.error("Deleting sign-language video failed", error);
      setNotice({ tone: "error", text: friendlyError(error) });
    } finally {
      setBusyKey(null);
    }
  }

  async function storeTopics(next: SignTopic[], success: string) {
    setTopicBusy(true);
    setNotice(null);
    try {
      await saveSignTopics(next);
      onTopicsChanged(next);
      setNotice({ tone: "success", text: success });
      return true;
    } catch (error) {
      console.error("Saving sign-language topics failed", error);
      setNotice({ tone: "error", text: friendlyError(error) });
      return false;
    } finally {
      setTopicBusy(false);
    }
  }

  async function addTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newTopic.trim();
    if (!name) return;
    if (topics.some((topic) => topic.name === name)) {
      setNotice({ tone: "error", text: "هذا الموضوع موجود بالفعل." });
      return;
    }
    if (await storeTopics([...topics, { id: crypto.randomUUID(), name, description: "" }], `تمت إضافة موضوع «${name}».`)) setNewTopic("");
  }

  async function addSuggestedTopics() {
    const missing = SUGGESTED_TOPICS.filter((name) => !topics.some((topic) => topic.name === name));
    if (missing.length === 0) return;
    await storeTopics([...topics, ...missing.map((name) => ({ id: crypto.randomUUID(), name, description: "" }))], "تمت إضافة الموضوعات المقترحة.");
  }

  async function renameTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!renaming) return;
    const name = renaming.name.trim();
    if (!name) return;
    if (await storeTopics(topics.map((topic) => (topic.id === renaming.id ? { ...topic, name } : topic)), "تم تعديل اسم الموضوع.")) setRenaming(null);
  }

  async function deleteTopic(topic: SignTopic) {
    const used = videos.filter((video) => video.topicId === topic.id).length;
    if (used > 0) {
      setNotice({ tone: "error", text: `لا يمكن حذف «${topic.name}» لأن به ${used} فيديو. انقل الفيديوهات إلى موضوع آخر أو احذفها أولًا.` });
      return;
    }
    if (!window.confirm(`حذف موضوع «${topic.name}»؟`)) return;
    await storeTopics(topics.filter((item) => item.id !== topic.id), `تم حذف موضوع «${topic.name}».`);
  }

  const stageText =
    stage === "video" ? `جارٍ رفع الفيديو… ${Math.round(progress * 100)}%` : stage === "cover" ? `جارٍ رفع صورة الغلاف… ${Math.round(progress * 100)}%` : stage === "saving" ? "جارٍ حفظ البيانات…" : "";
  const currentCover = coverPreview ?? (editing?.thumbnailPath ? mediaUrl("site-media", editing.thumbnailPath) : null);

  return (
    <section aria-labelledby="sign-manage-title" className="rounded-3xl border-2 border-gold/50 bg-card p-5 shadow-soft sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/15 px-3 py-1 text-xs font-bold text-gold-foreground ring-1 ring-gold/40">
            <Hand className="size-3.5" aria-hidden="true" /> لمسؤول إدارة المحتوى فقط
          </span>
          <h2 id="sign-manage-title" className="mt-3 text-2xl font-bold text-primary">إضافة فيديو لغة الإشارة</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            ارفع فيديو مستقلًا لكل موضوع أو كلمة أو جملة، واختر الموضوع الذي يتبعه. تُحفظ الملفات في التخزين الدائم وتظهر للطلاب فور نشرها.
          </p>
        </div>
        <Button type="button" variant="gold" size="lg" className="rounded-full" onClick={openNew} disabled={busy}>
          <Plus /> إضافة فيديو جديد
        </Button>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "كل الفيديوهات", value: counts.total },
          { label: "منشورة للطلاب", value: counts.published },
          { label: "مخفية مؤقتًا", value: counts.hidden },
          { label: "الموضوعات", value: topics.length },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl bg-muted/60 p-4 text-center">
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="mt-1 text-2xl font-bold text-foreground">{item.value}</dd>
          </div>
        ))}
      </dl>

      {notice && (
        <p
          role="status"
          className={cn(
            "mt-5 flex items-start gap-2 rounded-2xl p-4 text-sm",
            notice.tone === "success" && "bg-success/10 text-foreground ring-1 ring-success/30",
            notice.tone === "error" && "bg-destructive/10 text-destructive ring-1 ring-destructive/30",
            notice.tone === "info" && "bg-muted text-foreground",
          )}
        >
          {notice.tone === "success" && <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />}
          {notice.text}
        </p>
      )}

      {/* Topics */}
      <div className="mt-6 rounded-2xl border border-border bg-background p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-lg font-bold text-foreground">
            <FolderPlus className="size-5 text-primary" aria-hidden="true" /> الموضوعات والأقسام
          </h3>
          {SUGGESTED_TOPICS.some((name) => !topics.some((topic) => topic.name === name)) && (
            <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={topicBusy} onClick={() => void addSuggestedTopics()}>
              إضافة الموضوعات المقترحة
            </Button>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">مثل: الحروف الأبجدية، الأرقام، التحية والتعارف، الأسرة، المشاعر. أضف أي موضوع جديد وسيظهر للطلاب عند نشر أول فيديو فيه.</p>
        {topics.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {topics.map((topic) => {
              const used = videos.filter((video) => video.topicId === topic.id).length;
              return (
                <li key={topic.id} className="flex items-center gap-1 rounded-full border border-border bg-card py-1 pe-1 ps-3 text-sm">
                  {renaming?.id === topic.id ? (
                    <form onSubmit={(event) => void renameTopic(event)} className="flex items-center gap-1">
                      <Input value={renaming.name} maxLength={TOPIC_NAME_MAX} onChange={(event) => setRenaming({ id: topic.id, name: event.target.value })} className="h-8 w-40" aria-label="الاسم الجديد للموضوع" autoFocus />
                      <Button type="submit" size="sm" variant="ghost" disabled={topicBusy} aria-label="حفظ الاسم">
                        <Save className="size-4" />
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setRenaming(null)} aria-label="إلغاء">
                        <X className="size-4" />
                      </Button>
                    </form>
                  ) : (
                    <>
                      <span className="font-semibold text-foreground">{topic.name}</span>
                      <span className="text-xs text-muted-foreground">({used})</span>
                      <Button type="button" size="sm" variant="ghost" className="size-8 rounded-full p-0" disabled={topicBusy} onClick={() => setRenaming({ id: topic.id, name: topic.name })} aria-label={`تعديل اسم ${topic.name}`}>
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button type="button" size="sm" variant="ghost" className="size-8 rounded-full p-0 text-destructive" disabled={topicBusy} onClick={() => void deleteTopic(topic)} aria-label={`حذف موضوع ${topic.name}`}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">لا توجد موضوعات بعد. أضف موضوعًا أولًا ثم ارفع الفيديوهات الخاصة به.</p>
        )}
        <form onSubmit={(event) => void addTopic(event)} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="new-sign-topic">اسم الموضوع الجديد</label>
          <Input id="new-sign-topic" value={newTopic} maxLength={TOPIC_NAME_MAX} onChange={(event) => setNewTopic(event.target.value)} placeholder="اسم موضوع جديد، مثل: الألوان" className="h-11" />
          <Button type="submit" className="h-11 rounded-xl" disabled={topicBusy || !newTopic.trim()}>
            <Plus /> إضافة موضوع
          </Button>
        </form>
      </div>

      {/* Add / edit form */}
      {formOpen && (
        <form ref={formRef} onSubmit={(event) => void submit(event)} className="mt-6 scroll-mt-28 rounded-2xl border border-primary/20 bg-primary/[0.03] p-4 sm:p-6" aria-labelledby="sign-form-title">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h3 id="sign-form-title" className="text-xl font-bold text-foreground">{editing ? `تعديل: ${editing.title}` : "فيديو جديد"}</h3>
            <Button type="button" variant="ghost" size="sm" onClick={closeForm} disabled={busy} aria-label="إغلاق النموذج">
              <X className="size-5" />
            </Button>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <label className="grid gap-2 text-sm font-semibold text-foreground md:col-span-2">
              اسم الموضوع أو الكلمة أو الجملة
              <Input value={form.title} maxLength={TITLE_MAX} onChange={(event) => setForm({ ...form, title: event.target.value })} required placeholder="مثال: حرف الألف — أو: صباح الخير" className="h-11 font-normal" />
            </label>

            <label className="grid gap-2 text-sm font-semibold text-foreground">
              القسم أو الموضوع التابع له
              <select value={form.topicId} onChange={(event) => setForm({ ...form, topicId: event.target.value })} required className="h-11 rounded-md border border-input bg-background px-3 font-normal">
                <option value="" disabled>اختر الموضوع</option>
                {topics.map((topic) => (
                  <option key={topic.id} value={topic.id}>{topic.name}</option>
                ))}
              </select>
              {topics.length === 0 && <span className="text-xs font-normal text-destructive">أضف موضوعًا من «الموضوعات والأقسام» أولًا.</span>}
            </label>

            <fieldset className="grid gap-2 text-sm">
              <legend className="mb-2 font-semibold text-foreground">حالة الفيديو</legend>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
                {[
                  { value: true, label: "منشور للطلاب", icon: Eye },
                  { value: false, label: "مخفي مؤقتًا", icon: EyeOff },
                ].map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={form.published === option.value}
                    onClick={() => setForm({ ...form, published: option.value })}
                    className={cn(
                      "flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 font-semibold transition",
                      form.published === option.value ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-background/60",
                    )}
                  >
                    <option.icon className="size-4" aria-hidden="true" /> {option.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-2 text-sm md:col-span-2">
              <label htmlFor="sign-video-description" className="font-semibold text-foreground">وصف الفيديو</label>
              <Textarea id="sign-video-description" value={form.description} maxLength={DESCRIPTION_MAX} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={3} placeholder="ما الذي يشرحه الفيديو؟" aria-describedby="sign-video-description-count" />
              <span id="sign-video-description-count" className="text-xs text-muted-foreground">{form.description.length} / {DESCRIPTION_MAX} حرف</span>
            </div>

            <div className="grid gap-2 text-sm">
              <span className="font-semibold text-foreground">ملف الفيديو (MP4، حتى 50 ميجابايت)</span>
              <label className={cn("flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-4 text-center transition", videoFile ? "border-success/60 bg-success/5" : "border-border hover:border-primary/50 hover:bg-muted/40", busy && "pointer-events-none opacity-60")}>
                <Video className="size-8 text-primary" aria-hidden="true" />
                {videoFile ? (
                  <span className="font-semibold text-foreground">{videoFile.name} · {formatFileSize(videoFile.size)}</span>
                ) : editing ? (
                  <span className="text-muted-foreground">الفيديو الحالي: {editing.fileName}<br />اختر ملفًا جديدًا لاستبداله (اختياري)</span>
                ) : (
                  <span className="text-muted-foreground">اضغط لاختيار فيديو من الجهاز</span>
                )}
                <input type="file" accept="video/mp4,.mp4" className="sr-only" disabled={busy} onChange={(event) => pickVideo(event.target.files?.[0] ?? null)} aria-label="اختيار ملف الفيديو" />
              </label>
            </div>

            <div className="grid gap-2 text-sm">
              <span className="font-semibold text-foreground">صورة الغلاف (JPG أو PNG أو WEBP، حتى 5 ميجابايت)</span>
              <label className={cn("relative flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-dashed p-4 text-center transition", coverFile ? "border-success/60" : "border-border hover:border-primary/50 hover:bg-muted/40", busy && "pointer-events-none opacity-60")}>
                {currentCover ? (
                  <img src={currentCover} alt="معاينة صورة الغلاف" className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <>
                    <ImagePlus className="size-8 text-primary" aria-hidden="true" />
                    <span className="text-muted-foreground">اضغط لاختيار صورة غلاف<br /><span className="text-xs">إن لم تخترها تُؤخذ صورة من الفيديو تلقائيًا</span></span>
                  </>
                )}
                {currentCover && <span className="relative rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white">تغيير صورة الغلاف</span>}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(event) => pickCover(event.target.files?.[0] ?? null)} aria-label="اختيار صورة الغلاف" />
              </label>
            </div>
          </div>

          {fieldError && <p role="alert" className="mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{fieldError}</p>}

          {busy && (
            <div className="mt-5" role="status" aria-live="polite">
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" /> {stageText}
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                <div className="h-full rounded-full bg-gradient-to-l from-gold to-primary transition-[width]" style={{ width: `${stage === "saving" ? 100 : Math.round(progress * 100)}%` }} />
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <Button type="submit" size="lg" className="rounded-full" disabled={busy || topics.length === 0}>
              <Upload /> {editing ? "حفظ التعديلات" : "رفع وحفظ الفيديو"}
            </Button>
            {busy && (stage === "video" || stage === "cover") ? (
              <Button type="button" size="lg" variant="outline" className="rounded-full" onClick={() => uploadRef.current?.abort()}>
                إلغاء الرفع
              </Button>
            ) : (
              <Button type="button" size="lg" variant="outline" className="rounded-full" onClick={closeForm} disabled={busy}>
                إلغاء
              </Button>
            )}
          </div>
        </form>
      )}

      {/* All videos, including hidden ones */}
      <div className="mt-8">
        <h3 className="text-lg font-bold text-foreground">كل فيديوهات لغة الإشارة ({videos.length})</h3>
        {videos.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-muted/60 p-5 text-center text-sm text-muted-foreground">لم تُرفع فيديوهات بعد. اضغط «إضافة فيديو جديد» للبدء.</p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {sortVideos(videos, "newest").map((video) => {
              const cover = video.thumbnailPath ? mediaUrl("site-media", video.thumbnailPath) : null;
              const working = busyKey === video.key;
              return (
                <li key={video.key} className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-3 sm:flex-row sm:items-center">
                  <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-muted sm:w-36">
                    {cover ? <img src={cover} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="grid h-full w-full place-items-center bg-gradient-to-l from-primary to-primary/80"><Hand className="size-8 text-primary-foreground/40" aria-hidden="true" /></span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", video.published ? "bg-success/15 text-success" : "bg-muted text-muted-foreground")}>{video.published ? "منشور" : "مخفي"}</span>
                      <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs text-primary">{topicName(topics, video.topicId) || "بدون موضوع"}</span>
                      <span className="text-xs text-muted-foreground">{formatVideoDate(video.createdAt)}</span>
                    </div>
                    <p className="mt-1 truncate font-bold text-foreground">{video.title}</p>
                    {video.description && <p className="line-clamp-1 text-sm text-muted-foreground">{video.description}</p>}
                  </div>
                  {confirmDelete === video.key ? (
                    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`تأكيد حذف ${video.title}`}>
                      <span className="text-sm font-semibold text-destructive">حذف الفيديو وملفاته نهائيًا؟</span>
                      <Button type="button" size="sm" variant="destructive" disabled={working} onClick={() => void remove(video)}>
                        {working ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} تأكيد الحذف
                      </Button>
                      <Button type="button" size="sm" variant="outline" disabled={working} onClick={() => setConfirmDelete(null)}>إلغاء</Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="outline" disabled={busy || working} onClick={() => openEdit(video)}>
                        <Pencil className="size-4" /> تعديل
                      </Button>
                      <Button type="button" size="sm" variant="outline" disabled={busy || working} onClick={() => void togglePublished(video)}>
                        {working ? <Loader2 className="size-4 animate-spin" /> : video.published ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        {video.published ? "إخفاء" : "نشر"}
                      </Button>
                      <Button type="button" size="sm" variant="outline" className="text-destructive" disabled={busy || working} onClick={() => setConfirmDelete(video.key)}>
                        <Trash2 className="size-4" /> حذف
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
