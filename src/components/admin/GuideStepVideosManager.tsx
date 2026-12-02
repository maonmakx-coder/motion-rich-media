import { useState } from "react";
import { AlertCircle, CheckCircle2, Footprints, Play, RefreshCw, Save, Trash2, Upload, X } from "lucide-react";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import { SIGN_PAGES_GROUP } from "@/lib/sign-pages";
import { GUIDE_STEPS, guideStepLabel, guideStepVideoKey } from "@/lib/guide-steps";
import { unlinkVideo, uploadVideoFor, validateSignVideo } from "@/lib/sign-links-client";
import { resetPublicSignVideos } from "@/lib/public-sign-videos";

type Props = { videos: Record<string, SignVideoRow>; onRefresh: () => Promise<void> };
type Notice = { tone: "success" | "error"; text: string };

/**
 * Admin only: «إدارة فيديوهات خطوات التقديم». One video per step of «رحلتك في ست خطوات»; a saved
 * video shows the step's «شاهد الفيديو» button to students, deleting it hides the button again.
 * Shown inside «إدارة فيديوهات لغة الإشارة».
 */
export function GuideStepVideosManager({ videos, onRefresh }: Props) {
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [inputVersion, setInputVersion] = useState<Record<string, number>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notices, setNotices] = useState<Record<string, Notice>>({});
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  const savedCount = GUIDE_STEPS.filter((step) => videos[guideStepVideoKey(step.t)]?.video_path).length;
  const note = (key: string, notice: Notice | null) => setNotices((all) => {
    const next = { ...all };
    if (notice) next[key] = notice;
    else delete next[key];
    return next;
  });
  const clearFile = (key: string) => {
    setFiles((all) => ({ ...all, [key]: null }));
    setInputVersion((all) => ({ ...all, [key]: (all[key] ?? 0) + 1 }));
  };

  function choose(key: string, file: File | null) {
    setFiles((all) => ({ ...all, [key]: file }));
    if (!file) return note(key, null);
    const invalid = validateSignVideo(file);
    note(key, invalid ? { tone: "error", text: invalid } : { tone: "success", text: "اضغط «حفظ الفيديو» لحفظه لهذه الخطوة." });
  }

  async function save(index: number, title: string) {
    const key = guideStepVideoKey(title);
    const file = files[key];
    if (busyKey) return;
    if (!file) return note(key, { tone: "error", text: "اضغط «رفع فيديو» واختر فيديو MP4 أولًا." });
    const invalid = validateSignVideo(file);
    if (invalid) return note(key, { tone: "error", text: invalid });
    const replacing = Boolean(videos[key]?.video_path);
    setBusyKey(key);
    note(key, null);
    try {
      await uploadVideoFor(key, { label: `شرح ${guideStepLabel(index, title)}`, lesson: title, page: SIGN_PAGES_GROUP, folder: "sign-pages" }, file);
      resetPublicSignVideos();
      clearFile(key);
      if (previewKey === key) setPreviewKey(null);
      await onRefresh();
      note(key, { tone: "success", text: replacing ? "تم استبدال الفيديو. يشاهد الطلاب الفيديو الجديد الآن." : "تم حفظ الفيديو. يظهر زر «شاهد الفيديو» للطلاب بجانب هذه الخطوة." });
    } catch (error) {
      console.error("Guide step video save failed", error);
      note(key, { tone: "error", text: "تعذر رفع الفيديو أو حفظه. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      setBusyKey(null);
    }
  }

  async function remove(index: number, title: string) {
    const key = guideStepVideoKey(title);
    if (busyKey) return;
    if (!window.confirm(`حذف فيديو «${guideStepLabel(index, title)}»؟ سيختفي زر «شاهد الفيديو» من هذه الخطوة في صفحة الطلاب.`)) return;
    setBusyKey(key);
    note(key, null);
    try {
      await unlinkVideo(key);
      resetPublicSignVideos();
      if (previewKey === key) setPreviewKey(null);
      await onRefresh();
      note(key, { tone: "success", text: "تم حذف الفيديو، ولن يظهر زر «شاهد الفيديو» لهذه الخطوة." });
    } catch (error) {
      console.error("Guide step video delete failed", error);
      note(key, { tone: "error", text: "تعذر حذف الفيديو. حاول مرة أخرى." });
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section aria-labelledby="guide-step-videos-title" data-guide-step-videos className="space-y-5 rounded-2xl border-2 border-gold/40 bg-gold/5 p-4 sm:p-5">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-gold"><Footprints className="size-4" aria-hidden="true" /> دليل الطالب الجديد · رحلتك في ست خطوات</p>
        <h3 id="guide-step-videos-title" className="mt-1 text-xl font-bold text-foreground">فيديوهات «رحلتك في ست خطوات»</h3>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          لكل خطوة فيديو مستقل. اضغط «رفع فيديو» واختر فيديو MP4 من جهازك، ثم «حفظ الفيديو». يظهر زر «شاهد الفيديو» للطلاب بجانب عنوان الخطوة فقط بعد حفظ فيديو لها، ويختفي عند حذفه.
        </p>
        <p className="mt-2 text-sm font-semibold text-foreground" data-guide-steps-saved>
          الخطوات التي لها فيديو: {savedCount.toLocaleString("ar-EG")} من {GUIDE_STEPS.length.toLocaleString("ar-EG")}
        </p>
      </div>

      <ol className="space-y-3">
        {GUIDE_STEPS.map((step, index) => {
          const key = guideStepVideoKey(step.t);
          const row = videos[key]?.video_path ? videos[key]! : null;
          const file = files[key] ?? null;
          const busy = busyKey === key;
          const notice = notices[key];
          return (
            <li key={key} data-guide-step={step.t} className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-sea text-primary-foreground"><step.icon className="size-5" aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-terracotta">الخطوة {(index + 1).toLocaleString("ar-EG")}</p>
                  <h4 className="font-bold text-foreground">{step.t}</h4>
                </div>
                {row ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-3 py-1 text-xs font-bold text-success"><CheckCircle2 className="size-4" aria-hidden="true" /> تم حفظ الفيديو</span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs font-bold text-muted-foreground"><AlertCircle className="size-4" aria-hidden="true" /> لا يوجد فيديو</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border-2 border-dashed border-primary/40 bg-primary/5 px-3 py-1.5 text-sm font-bold text-primary transition hover:bg-primary/10 focus-within:outline focus-within:outline-2 focus-within:outline-primary">
                  <Upload className="size-4" aria-hidden="true" /> {row ? "استبدال الفيديو" : "رفع فيديو"}
                  <input
                    key={inputVersion[key] ?? 0}
                    type="file"
                    accept="video/mp4,.mp4"
                    disabled={Boolean(busyKey)}
                    aria-label={`${row ? "استبدال فيديو" : "رفع فيديو"} ${guideStepLabel(index, step.t)} (MP4)`}
                    onChange={(event) => choose(key, event.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>
                <span className={`min-w-0 max-w-full truncate text-sm ${file ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{file ? file.name : row ? `الفيديو الحالي: ${row.label}` : "لم يتم اختيار فيديو"}</span>
                {file && (
                  <button type="button" onClick={() => { clearFile(key); note(key, null); }} disabled={busy} aria-label={`إلغاء اختيار الفيديو لـ${step.t}`} className="grid size-9 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-muted disabled:opacity-50"><X className="size-4" aria-hidden="true" /></button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void save(index, step.t)} disabled={!file || Boolean(busyKey)} aria-label={`حفظ الفيديو: ${guideStepLabel(index, step.t)}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">
                  {busy ? <RefreshCw className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />} {busy ? "جارٍ الحفظ..." : "حفظ الفيديو"}
                </button>
                {row && (
                  <>
                    <button type="button" onClick={() => setPreviewKey(previewKey === key ? null : key)} aria-label={`${previewKey === key ? "إخفاء" : "تشغيل"} فيديو ${guideStepLabel(index, step.t)}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted">
                      {previewKey === key ? <X className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />} {previewKey === key ? "إخفاء" : "تشغيل"}
                    </button>
                    <button type="button" onClick={() => void remove(index, step.t)} disabled={Boolean(busyKey)} aria-label={`حذف فيديو ${guideStepLabel(index, step.t)}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-destructive/40 px-3 py-2 text-sm font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50">
                      <Trash2 className="size-4" aria-hidden="true" /> حذف الفيديو
                    </button>
                  </>
                )}
              </div>

              {notice && <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "text-sm font-semibold text-destructive" : "text-sm font-semibold text-success"}>{notice.text}</p>}
              {row && previewKey === key && (
                <video src={mediaUrl("sign-videos", row.video_path!)} controls autoPlay playsInline className="aspect-video w-full max-w-xl rounded-lg bg-black" />
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
