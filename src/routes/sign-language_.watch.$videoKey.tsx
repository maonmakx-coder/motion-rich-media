import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Hand, Loader2, Maximize, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/media";
import { formatVideoDate, topicName, sortVideos, type LibraryVideo, type SignTopic } from "@/lib/sign-library";
import { isContentAdmin, loadLibraryVideo, loadSignLibrary } from "@/lib/sign-library-client";
import { SignLibraryCard } from "@/components/sign-language/SignLibraryCard";

export const Route = createFileRoute("/sign-language_/watch/$videoKey")({
  // One page per video (data-driven); the sign-language page itself is in the sitemap.
  staticData: { sitemap: false },
  component: SignVideoPlayerPage,
  head: () => ({ meta: [{ title: "مشاهدة فيديو لغة الإشارة | كلية التربية النوعية" }] }),
});

type LoadState = { status: "loading" } | { status: "missing" } | { status: "error" } | { status: "ready"; video: LibraryVideo; topics: SignTopic[]; related: LibraryVideo[] };

function SignVideoPlayerPage() {
  const { videoKey } = Route.useParams();
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let live = true;
    setState({ status: "loading" });
    (async () => {
      try {
        const [video, admin] = await Promise.all([loadLibraryVideo(videoKey), isContentAdmin().catch(() => false)]);
        // Hidden videos are only previewed by the content administrator.
        if (!video || (!video.published && !admin)) {
          if (live) setState({ status: "missing" });
          return;
        }
        const library = await loadSignLibrary({ includeHidden: false });
        const related = sortVideos(
          library.videos.filter((item) => item.topicId === video.topicId && item.key !== video.key),
          "name",
        ).slice(0, 6);
        if (live) setState({ status: "ready", video, topics: library.topics, related });
      } catch (error) {
        console.error("Loading sign-language video failed", error);
        if (live) setState({ status: "error" });
      }
    })();
    return () => {
      live = false;
    };
  }, [videoKey]);

  return (
    <main dir="rtl" className="min-h-screen bg-background py-10">
      <div className="mx-auto max-w-5xl px-4">
        <Button asChild variant="outline" size="lg" className="mb-6 rounded-full">
          <Link to="/sign-language">
            <ArrowRight /> الرجوع إلى جميع فيديوهات لغة الإشارة
          </Link>
        </Button>

        {state.status === "loading" && (
          <p className="flex items-center gap-2 text-muted-foreground" role="status">
            <Loader2 className="size-5 animate-spin" aria-hidden="true" /> جارٍ تحميل الفيديو...
          </p>
        )}
        {(state.status === "missing" || state.status === "error") && (
          <div className="rounded-3xl border border-dashed border-border bg-card p-10 text-center">
            <Hand className="mx-auto size-10 text-primary" aria-hidden="true" />
            <p className="mt-3 text-lg font-bold text-foreground">{state.status === "missing" ? "هذا الفيديو غير متاح حاليًا" : "تعذر تحميل الفيديو"}</p>
            <p className="mt-1 text-sm text-muted-foreground">{state.status === "missing" ? "ربما تم حذفه أو إخفاؤه مؤقتًا." : "تحقق من الاتصال ثم حدّث الصفحة."}</p>
          </div>
        )}
        {state.status === "ready" && <PlayerView video={state.video} topics={state.topics} related={state.related} />}
      </div>
    </main>
  );
}

function PlayerView({ video, topics, related }: { video: LibraryVideo; topics: SignTopic[]; related: LibraryVideo[] }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const topic = topicName(topics, video.topicId);
  const cover = video.thumbnailPath ? mediaUrl("site-media", video.thumbnailPath) : undefined;

  function togglePlay() {
    const element = videoRef.current;
    if (!element) return;
    if (element.paused) void element.play().catch(() => {});
    else element.pause();
  }

  function toggleMute() {
    const element = videoRef.current;
    if (!element) return;
    element.muted = !element.muted;
  }

  function changeVolume(value: number) {
    const element = videoRef.current;
    if (!element) return;
    element.volume = value;
    element.muted = value === 0;
  }

  function fullscreen() {
    const element = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    const frame = frameRef.current;
    if (!element) return;
    if (frame?.requestFullscreen) void frame.requestFullscreen().catch(() => element.webkitEnterFullscreen?.());
    else element.webkitEnterFullscreen?.();
  }

  return (
    <article>
      <div ref={frameRef} className="overflow-hidden rounded-3xl bg-black shadow-lift">
        <video
          ref={videoRef}
          key={video.videoPath}
          src={mediaUrl("sign-videos", video.videoPath)}
          poster={cover}
          controls
          playsInline
          preload="metadata"
          className="aspect-video max-h-[75vh] w-full bg-black object-contain"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onVolumeChange={(event) => {
            setMuted(event.currentTarget.muted);
            setVolume(event.currentTarget.volume);
          }}
        >
          عذرًا، متصفحك لا يدعم تشغيل الفيديو.
        </video>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3" role="group" aria-label="التحكم في الفيديو">
        <Button type="button" variant="gold" size="lg" className="rounded-full" onClick={togglePlay}>
          {playing ? <Pause /> : <Play />} {playing ? "إيقاف مؤقت" : "تشغيل"}
        </Button>
        <Button type="button" variant="outline" size="lg" className="rounded-full" onClick={toggleMute} aria-pressed={muted}>
          {muted ? <VolumeX /> : <Volume2 />} {muted ? "تشغيل الصوت" : "كتم الصوت"}
        </Button>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>مستوى الصوت</span>
          <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={(event) => changeVolume(Number(event.target.value))} className="w-28 accent-[var(--color-gold)]" aria-label="مستوى الصوت" />
        </label>
        <Button type="button" variant="outline" size="lg" className="rounded-full sm:ms-auto" onClick={fullscreen}>
          <Maximize /> ملء الشاشة
        </Button>
      </div>

      <div className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-soft">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-xs font-bold text-gold-foreground">
            <Hand className="size-3.5" aria-hidden="true" /> فيديو لغة إشارة
          </span>
          {topic && <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{topic}</span>}
          {!video.published && <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">مخفي عن الطلاب (معاينة المسؤول)</span>}
          <span className="text-xs text-muted-foreground">{formatVideoDate(video.createdAt)}</span>
        </div>
        <h1 className="mt-3 text-3xl font-bold text-primary">{video.title}</h1>
        {video.description && <p className="mt-3 whitespace-pre-wrap leading-8 text-foreground/90">{video.description}</p>}
      </div>

      {related.length > 0 && (
        <section className="mt-10" aria-labelledby="related-title">
          <h2 id="related-title" className="mb-4 text-xl font-bold text-foreground">فيديوهات أخرى في «{topic}»</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <SignLibraryCard key={item.key} video={item} topic={topic} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
