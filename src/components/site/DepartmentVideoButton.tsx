import { useState } from "react";
import { Hand, Play } from "lucide-react";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { DEPARTMENT_VIDEO_TEXT, findDepartmentVideo } from "@/lib/department-video";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";

/**
 * «فيديو القسم»: a large button that plays the department's video saved by the administrator.
 * No video is ever made up: when none is saved yet, the window says so.
 */
export function DepartmentVideoButton({ slug, name }: { slug: string; name: string }) {
  const [loading, setLoading] = useState(false);
  const [viewer, setViewer] = useState<{ key: string | null; row: SignVideoRow | null; error: string | null } | null>(null);

  async function open() {
    if (loading) return;
    setLoading(true);
    try {
      const data = await getPublicSiteData();
      const found = findDepartmentVideo(data.videos, slug, name);
      setViewer({ key: found?.key ?? null, row: found?.row ?? null, error: null });
    } catch (error) {
      console.error("Department video lookup failed", error);
      setViewer({ key: null, row: null, error: "تعذر تحميل فيديو القسم حاليًا. تحقق من الاتصال ثم حاول مرة أخرى." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        data-sign-language-ui=""
        data-department-video={slug}
        onClick={() => void open()}
        aria-busy={loading}
        aria-haspopup="dialog"
        aria-label={`فيديو القسم: شرح قسم ${name}`}
        className="group inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-gradient-gold px-6 py-3 text-lg font-bold text-gold-foreground shadow-gold ring-1 ring-gold/60 transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 sm:w-auto"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-md transition group-hover:scale-110">
          <Play className="size-4 translate-x-px fill-current" aria-hidden="true" />
        </span>
        {loading ? "جارٍ فتح الفيديو..." : DEPARTMENT_VIDEO_TEXT}
        <Hand className="size-5 shrink-0 opacity-80" aria-hidden="true" />
      </button>
      {viewer && (
        <SignVideoViewer
          heading={`فيديو قسم ${name}`}
          eyebrow={DEPARTMENT_VIDEO_TEXT}
          description={`شرح قسم ${name} للطلاب بلغة الإشارة.`}
          videos={viewer.row && viewer.key ? [{ key: viewer.key, title: viewer.row.label || `شرح قسم ${name}`, videoPath: viewer.row.video_path, thumbnailPath: viewer.row.thumbnail_path }] : []}
          initialKey={viewer.key}
          emptyMessage={viewer.error ?? "فيديو هذا القسم غير متوفر حاليًا، وسيظهر هنا فور إضافته من إدارة الفيديوهات."}
          onClose={() => setViewer(null)}
        />
      )}
    </>
  );
}
