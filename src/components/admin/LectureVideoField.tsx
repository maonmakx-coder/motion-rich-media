import { VideoFrame } from "@/components/site/VideoFrame";
import { useState } from "react";
import { FileVideo, Play, X } from "lucide-react";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import { formatFileSize } from "@/lib/content-videos";
import { useFilePreview } from "@/hooks/use-file-preview";

type Props = {
  /** The video already saved for the lecture being edited, if any. */
  current: SignVideoRow | null;
  file: File | null;
  onFileChange: (file: File | null) => void;
  /** Changing it clears the file input (after saving). */
  inputKey: number;
  /** Grid placement in the surrounding form. */
  className?: string;
  /** What the saved video belongs to, for the texts («المحاضرة» or «المادة»). */
  owner?: string;
  /** The field's name: «فيديو المحاضرة» (default) or «فيديو الامتحان». */
  title?: string;
};

/**
 * Video part of the «إضافة محاضرة جديدة» form: choose a video from the device, see its name and
 * preview it before saving; the form's «حفظ» saves the lecture and its video together. A lecture that
 * already has a video shows it, and choosing a new file replaces it.
 */
export function LectureVideoField({ current, file, onFileChange, inputKey, className = "sm:col-span-2 lg:col-span-4", owner = "المحاضرة", title = "فيديو المحاضرة" }: Props) {
  const preview = useFilePreview(file);
  const [watchCurrent, setWatchCurrent] = useState(false);

  return (
    <div className={`space-y-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 p-3 ${className}`}>
      <label className="block space-y-2 text-sm font-semibold text-foreground">
        <span className="flex items-center gap-2"><FileVideo className="size-4 text-primary" aria-hidden="true" /> {current ? `استبدال ${title} (اختياري)` : `${title} (اختياري)`} – MP4 حتى 50 ميجابايت</span>
        <input key={inputKey} type="file" accept="video/mp4,video/webm,.mp4,.webm" onChange={(event) => onFileChange(event.target.files?.[0] ?? null)} className="block w-full rounded-lg border border-input bg-background p-2 text-sm font-normal" />
      </label>

      {file && (
        <div className="space-y-2">
          <p className="text-sm text-foreground" data-testid="lecture-video-name">
            الفيديو المختار: <span className="font-bold" dir="auto">{file.name}</span> <span className="text-muted-foreground">({formatFileSize(file.size)})</span>
          </p>
          {preview && (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground">معاينة قبل الحفظ</p>
              <VideoFrame src={preview} controls playsInline aria-label={`معاينة ${title} قبل الحفظ`} maxHeight="60vh" className="mx-0 max-w-lg rounded-lg" />
            </div>
          )}
          <button type="button" onClick={() => onFileChange(null)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"><X className="size-3.5" /> إلغاء اختيار الفيديو</button>
        </div>
      )}

      {current?.video_path && (
        <div className="space-y-2">
          <p className="text-sm text-foreground">
            الفيديو المحفوظ لهذه {owner}: <span className="font-bold" dir="auto">{current.file_name || title}</span>
            {file && <span className="text-muted-foreground"> — سيُستبدل بالفيديو المختار عند الحفظ.</span>}
          </p>
          <button type="button" onClick={() => setWatchCurrent((value) => !value)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted">
            {watchCurrent ? <X className="size-3.5" /> : <Play className="size-3.5" />} {watchCurrent ? "إغلاق الفيديو المحفوظ" : "مشاهدة الفيديو المحفوظ"}
          </button>
          {watchCurrent && <VideoFrame src={mediaUrl("sign-videos", current.video_path)} controls playsInline preload="metadata" maxHeight="60vh" className="mx-0 max-w-lg rounded-lg" />}
        </div>
      )}
    </div>
  );
}
