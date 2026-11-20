import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, Download, Hand, PlayCircle } from "lucide-react";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";

type LibraryVideo = SignVideoRow & { key: string };

export const Route = createFileRoute("/sign-language")({
  staticData: { sitemap: true },
  component: SignLanguagePage,
  head: () => ({ meta: [{ title: "مكتبة لغة الإشارة | كلية التربية النوعية" }] }),
});

function contentGroup(page: string) {
  if (page === "/deaf-support") return "فيديوهات لغة الإشارة";
  if (page === "icon-tutorials") return "شروحات أيقونات الموقع";
  return "مواد تعليمية أخرى";
}

function SignLanguagePage() {
  const [items, setItems] = useState<LibraryVideo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;

    getPublicSiteData()
      .then((data) => {
        if (!live) return;
        const saved = Object.entries(data.videos)
          .map(([key, video]) => ({ ...video, key }))
          .filter((video) => Boolean(video.video_path))
          .sort((a, b) =>
            contentGroup(a.page).localeCompare(contentGroup(b.page), "ar") ||
            a.lesson.localeCompare(b.lesson, "ar") ||
            a.label.localeCompare(b.label, "ar"),
          );
        setItems(saved);
      })
      .catch((error) => {
        console.error("Sign-language library load failed", error);
        if (live) setItems([]);
      })
      .finally(() => {
        if (live) setLoading(false);
      });

    return () => {
      live = false;
    };
  }, []);

  const groups = [
    {
      title: "فيديوهات لغة الإشارة",
      videos: items.filter((item) => item.page === "/deaf-support"),
    },
    {
      title: "شروحات أيقونات الموقع",
      videos: items.filter((item) => item.page === "icon-tutorials"),
    },
    {
      title: "مواد تعليمية أخرى",
      videos: items.filter((item) => item.page !== "/deaf-support" && item.page !== "icon-tutorials"),
    },
  ].filter((group) => group.videos.length > 0);

  return (
    <main dir="rtl" className="min-h-screen bg-background py-10 sm:py-14">
      <div className="mx-auto max-w-6xl px-4">
        <header className="mb-8 rounded-3xl bg-gradient-to-l from-primary to-primary/80 p-6 text-primary-foreground shadow-sm sm:p-9">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 sm:size-16">
                <Hand className="size-8 sm:size-9" />
              </span>
              <div>
                <p className="text-sm opacity-80">التعلم المرئي والتواصل</p>
                <h1 className="text-2xl font-bold sm:text-3xl">مكتبة لغة الإشارة</h1>
                <p className="mt-2 text-sm opacity-85">جميع الفيديوهات والشروحات المحفوظة في الموقع</p>
              </div>
            </div>
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-full border border-white/30 px-4 py-2 text-sm font-semibold transition hover:bg-white/10"
            >
              <ArrowRight className="size-4" />
              العودة للرئيسية
            </Link>
          </div>
        </header>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold sm:text-2xl">المحتوى المحفوظ</h2>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
            {items.length} فيديو
          </span>
        </div>

        {loading ? (
          <div role="status" className="rounded-2xl border bg-card p-10 text-center text-muted-foreground">
            جارٍ تحميل المحتوى المحفوظ...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-card p-10 text-center">
            <BookOpen className="mx-auto mb-3 size-10 text-muted-foreground" />
            <h2 className="font-bold">لا توجد فيديوهات محفوظة للعرض حاليًا</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              ستظهر هنا تلقائيًا الفيديوهات التي يضيفها مسؤول الموقع من لوحة الإدارة.
            </p>
          </div>
        ) : (
          <div className="space-y-10">
            {groups.map((group) => (
              <section key={group.title}>
                <h2 className="mb-4 flex items-center gap-2 text-lg font-bold sm:text-xl">
                  <PlayCircle className="size-5 text-primary" />
                  {group.title}
                  <span className="text-sm font-normal text-muted-foreground">({group.videos.length})</span>
                </h2>
                <div className="grid gap-5 md:grid-cols-2">
                  {group.videos.map((item) => (
                    <article key={item.key} className="overflow-hidden rounded-2xl border bg-card shadow-sm">
                      {item.video_path ? (
                        <video
                          controls
                          playsInline
                          preload="none"
                          poster={item.thumbnail_path ? mediaUrl("site-media", item.thumbnail_path) : undefined}
                          className="aspect-video w-full bg-black object-contain"
                        >
                          <source src={mediaUrl("sign-videos", item.video_path)} type="video/mp4" />
                          عذرًا، متصفحك لا يدعم تشغيل الفيديو.
                        </video>
                      ) : (
                        <div className="grid aspect-video place-items-center bg-muted">
                          <PlayCircle className="size-12 text-muted-foreground" />
                        </div>
                      )}
                      <div className="p-5">
                        <div className="mb-3 flex flex-wrap gap-2">
                          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                            {contentGroup(item.page)}
                          </span>
                          {item.lesson && (
                            <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                              {item.lesson}
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-bold">{item.label || "شرح بلغة الإشارة"}</h3>
                        {item.description && (
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
                            {item.description}
                          </p>
                        )}
                        {item.video_path && (
                          <a
                            href={mediaUrl("sign-videos", item.video_path, { download: item.file_name || "sign-language.mp4" })}
                            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold transition hover:bg-muted"
                          >
                            <Download className="size-4" />
                            تنزيل الفيديو
                          </a>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
