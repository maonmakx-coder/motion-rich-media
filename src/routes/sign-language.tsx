import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Hand, Play, RefreshCw, Video } from "lucide-react";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";

export const Route = createFileRoute("/sign-language")({
  staticData: { sitemap: true },
  component: SignLanguagePage,
  head: () => ({ meta: [{ title: "لغة الإشارة | كلية التربية النوعية" }] }),
});

function SignLanguagePage() {
  const [videos, setVideos] = useState<SignVideoRow[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const loadVideos = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const data = await getPublicSiteData();
      const savedVideos = Object.values(data.videos)
        .filter((video) => Boolean(video.video_path))
        .sort((a, b) => {
          const lessonOrder = a.lesson.localeCompare(b.lesson, "ar");
          return lessonOrder || a.label.localeCompare(b.label, "ar");
        });
      setVideos(savedVideos);
      setActiveKey((current) => savedVideos.some((video) => video.key === current) ? current : null);
    } catch (error) {
      console.error("Unable to load saved sign-language videos", error);
      setMessage("تعذر تحميل فيديوهات لغة الإشارة. تحقق من الاتصال ثم أعد المحاولة.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVideos();
  }, [loadVideos]);

  return (
    <main dir="rtl" className="min-h-screen bg-background py-12">
      <div className="mx-auto max-w-6xl px-4">
        <header className="mb-8 rounded-3xl bg-gradient-to-l from-primary to-primary/80 p-8 text-primary-foreground">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white/15">
                <Hand className="size-9" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm opacity-80">التعلم المرئي والتواصل</p>
                <h1 className="text-3xl font-bold">لغة الإشارة</h1>
                <p className="mt-2 opacity-80">فيديوهات الشرح الحقيقية التي تم رفعها وحفظها على الموقع</p>
              </div>
            </div>
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/10 px-4 py-2 text-sm font-bold text-primary-foreground transition hover:bg-white/20"
            >
              إدارة فيديوهات الشرح
            </Link>
          </div>
        </header>

        <section aria-labelledby="saved-sign-videos-title">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-gold">
                <Video className="size-4" aria-hidden="true" />
                المكتبة المحفوظة
              </p>
              <h2 id="saved-sign-videos-title" className="mt-1 text-2xl font-bold text-foreground">
                فيديوهات لغة الإشارة
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                اضغط «شاهد الفيديو» بجوار الشرح المطلوب لبدء تشغيل ملف الفيديو المحفوظ مباشرة.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadVideos()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} aria-hidden="true" />
              تحديث الفيديوهات
            </button>
          </div>

          {message && <p role="status" className="mb-4 rounded-xl bg-muted p-4 text-sm text-foreground">{message}</p>}

          {loading ? (
            <p role="status" className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
              جارٍ تحميل فيديوهات لغة الإشارة المحفوظة...
            </p>
          ) : videos.length > 0 ? (
            <div className="grid gap-5 md:grid-cols-2">
              {videos.map((video) => {
                const isActive = activeKey === video.key;
                const source = video.video_path ? mediaUrl("sign-videos", video.video_path) : null;
                return (
                  <article key={video.key} className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
                    {video.thumbnail_path && (
                      <img
                        src={mediaUrl("site-media", video.thumbnail_path)}
                        alt=""
                        loading="lazy"
                        className="h-48 w-full bg-muted object-cover"
                      />
                    )}
                    <div className="space-y-4 p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-lg font-bold text-foreground">{video.label || "شرح بلغة الإشارة"}</h3>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {[video.lesson, video.page].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveKey(isActive ? null : video.key)}
                          aria-expanded={isActive}
                          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Play className="size-4" aria-hidden="true" />
                          {isActive ? "إغلاق الفيديو" : "شاهد الفيديو"}
                        </button>
                      </div>

                      {video.description && (
                        <p className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{video.description}</p>
                      )}

                      {isActive && source && (
                        <video
                          key={source}
                          src={source}
                          poster={video.thumbnail_path ? mediaUrl("site-media", video.thumbnail_path) : undefined}
                          controls
                          autoPlay
                          playsInline
                          preload="metadata"
                          className="aspect-video max-h-[65vh] w-full rounded-xl bg-black"
                        >
                          عذرًا، متصفحك لا يدعم تشغيل الفيديو.
                        </video>
                      )}
                      {video.file_name && <p className="text-xs text-muted-foreground">الملف المحفوظ: {video.file_name}</p>}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p role="status" className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground">
              لا توجد فيديوهات لغة إشارة محفوظة حاليًا.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
