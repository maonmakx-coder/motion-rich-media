import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BellRing, CheckCircle2, ClipboardList, Ear, Hand, Mic, MicOff, Play, ScrollText, Send, ShieldCheck } from "lucide-react";
import heroImg from "@/assets/deaf-support.jpg";
import techImg from "@/assets/dept-tech.jpg";
import artImg from "@/assets/dept-art.jpg";
import newImg from "@/assets/new-students.jpg";
import eduImg from "@/assets/dept-edu.jpg";
import libraryImg from "@/assets/library.jpg";
import { Button } from "@/components/ui/button";
import { PageHero, SectionTitle } from "@/components/site/PageHero";
import { Reveal, Stagger, StaggerItem } from "@/components/site/Reveal";
import { signTerms } from "@/lib/site-data";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";

export const Route = createFileRoute("/deaf-support")({
  head: () => ({
    meta: [
      { title: "دعم الطلاب الصم وضعاف السمع | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "الأقسام التي تستقبل الطلاب الصم وضعاف السمع، القبول والدمج، فيديوهات لغة الإشارة المصرية، التنبيهات المرئية والتواصل الكتابي." },
      { property: "og:title", content: "دعم الطلاب الصم وضعاف السمع" },
      { property: "og:description", content: "لغة الإشارة المصرية، تنبيهات مرئية، وتواصل كتابي مع إدارة الكلية." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DeafPage,
});

function DeafPage() {
  return (
    <>
      <PageHero image={heroImg} eyebrow="أولوية الكلية" title="الطلاب الصم وضعاف السمع وطلاب الدمج" subtitle="محتوى مرئي واضح، لغة الإشارة المصرية، تنبيهات مرئية، وتواصل كتابي مباشر مع الإدارة." />
      <SignVideos />
      <WelcomingDepts />
      <AdmissionRights />
      <Glossary />
      <Tools />
      <WrittenContact />
    </>
  );
}

function WelcomingDepts() {
  const depts = [
    { slug: "educational-technology", name: "تكنولوجيا التعليم", img: techImg, d: "إنتاج الصور والفيديو والوسائط المتعددة — مجال بصري يناسب الطلاب الصم وضعاف السمع." },
    { slug: "art-education", name: "التربية الفنية", img: artImg, d: "الرسم والنحت والخزف والأشغال الفنية — تعبير بصري وإبداع بلا حدود." },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 py-20">
      <SectionTitle eyebrow="الأقسام" title="أقسام تستقبل الطلاب الصم وضعاف السمع" />
      <div className="mt-10 grid gap-8 md:grid-cols-2">
        {depts.map((d, i) => (
          <Reveal key={d.slug} from={i ? "left" : "right"}>
            <Link to="/departments/$slug" params={{ slug: d.slug }} className="group relative block h-96 overflow-hidden rounded-[2rem] shadow-lift">
              <img src={d.img} alt={d.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.5s] group-hover:scale-110" />
              <div className="absolute inset-0 bg-card-overlay" />
              <div className="absolute bottom-0 p-8 text-primary-foreground">
                <span className="inline-flex items-center gap-1 rounded-full bg-gold px-3 py-1 text-xs font-bold text-gold-foreground"><Ear className="size-3.5" /> متاح للصم وضعاف السمع</span>
                <h3 className="mt-3 text-3xl font-bold">{d.name}</h3>
                <p className="mt-2 text-primary-foreground/85">{d.d}</p>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function AdmissionRights() {
  const blocks = [
    { icon: ClipboardList, t: "شروط القبول وإجراءات التقديم", items: ["التقديم عبر مكتب التنسيق وفق قواعد العام الجامعي.", "تقديم المستندات الطبية المعتمدة لإثبات الإعاقة السمعية.", "التوجه لشؤون الطلاب لاستكمال ملف الدمج."] },
    { icon: ShieldCheck, t: "الحقوق والتسهيلات التعليمية", items: ["إتاحة المحتوى مكتوباً ومرئياً.", "التنبيهات والإعلانات المرئية.", "التواصل الكتابي مع الإدارة وأعضاء هيئة التدريس."] },
    { icon: ScrollText, t: "إجراءات الدمج", items: ["تسجيل الطالب ضمن طلاب الدمج بشؤون الطلاب.", "التنسيق مع القسم العلمي المختص.", "متابعة الطالب خلال الفرق الدراسية."] },
  ];
  return (
    <section className="relative overflow-hidden bg-ink py-20 text-ink-foreground">
      <div className="pattern-arabesque absolute inset-0 opacity-30" />
      <div className="relative mx-auto max-w-7xl px-4">
        <h2 className="text-4xl font-bold">القبول والحقوق <span className="text-gradient-gold">والدمج</span></h2>
        <p className="mt-4 max-w-3xl rounded-2xl border border-alert/60 bg-alert/15 p-4 text-sm">
          ملاحظة: البنود التالية إطار عام في انتظار الاعتماد الرسمي من إدارة الكلية، وتُحدَّث وفق القرارات الرسمية. للتأكيد تواصل مع شؤون الطلاب.
        </p>
        <Stagger className="mt-10 grid gap-6 md:grid-cols-3">
          {blocks.map((b) => (
            <StaggerItem key={b.t}>
              <motion.div whileHover={{ y: -8 }} className="h-full rounded-3xl border border-ink-foreground/10 bg-ink-foreground/5 p-7 backdrop-blur">
                <b.icon className="size-10 text-gold" />
                <h3 className="mt-4 text-xl font-bold">{b.t}</h3>
                <ul className="mt-4 space-y-3 text-sm text-ink-foreground/80">
                  {b.items.map((i) => <li key={i} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-gold" />{i}</li>)}
                </ul>
              </motion.div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

type SignVideoThumbnailProps = {
  src: string;
  fallback: string;
  title: string;
};

function SignVideoThumbnail({ src, fallback, title }: SignVideoThumbnailProps) {
  const [thumbnail, setThumbnail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const previewVideo = document.createElement("video");
    previewVideo.crossOrigin = "anonymous";
    previewVideo.muted = true;
    previewVideo.playsInline = true;
    previewVideo.preload = "auto";
    previewVideo.src = src;

    const showFallback = () => {
      if (!cancelled) setThumbnail(null);
    };

    const captureFrame = () => {
      if (cancelled || !previewVideo.videoWidth || !previewVideo.videoHeight) {
        showFallback();
        return;
      }

      const canvas = document.createElement("canvas");
      const maxWidth = 1200;
      const ratio = Math.min(1, maxWidth / previewVideo.videoWidth);
      canvas.width = Math.max(1, Math.round(previewVideo.videoWidth * ratio));
      canvas.height = Math.max(1, Math.round(previewVideo.videoHeight * ratio));
      const context = canvas.getContext("2d");
      if (!context) {
        showFallback();
        return;
      }

      try {
        context.drawImage(previewVideo, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        if (!cancelled) setThumbnail(dataUrl);
      } catch (error) {
        // The proxy may deny canvas extraction; keep the saved video visible with its fallback art.
        console.warn("Could not extract sign-language video thumbnail", error);
        showFallback();
      } finally {
        previewVideo.pause();
      }
    };

    const onLoadedData = () => {
      if (Number.isFinite(previewVideo.duration) && previewVideo.duration > 1) {
        previewVideo.addEventListener("seeked", captureFrame, { once: true });
        try {
          previewVideo.currentTime = Math.min(1, previewVideo.duration * 0.15);
        } catch {
          captureFrame();
        }
      } else {
        captureFrame();
      }
    };

    previewVideo.addEventListener("loadeddata", onLoadedData, { once: true });
    previewVideo.addEventListener("error", showFallback, { once: true });
    previewVideo.load();

    return () => {
      cancelled = true;
      previewVideo.pause();
      previewVideo.removeAttribute("src");
      previewVideo.load();
    };
  }, [src]);

  return (
    <img
      src={thumbnail ?? fallback}
      alt={title}
      loading="lazy"
      className="h-full w-full object-cover"
    />
  );
}

function SignVideos() {
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [active, setActive] = useState<SignVideoRow | null>(null);
  const slots = [
    { img: newImg, key: "deaf-support:sign-card:0" },
    { img: eduImg, key: "deaf-support:sign-card:1" },
    { img: libraryImg, key: "deaf-support:sign-card:2" },
    { img: techImg, key: "deaf-support:sign-card:3" },
  ];

  useEffect(() => {
    let cancelled = false;
    getPublicSiteData()
      .then((data) => {
        if (!cancelled) setVideos(data.videos);
      })
      .catch((error) => console.error("تعذر تحميل فيديوهات لغة الإشارة", error));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active]);

  const pageVideos = Object.entries(videos).filter(([key, video]) =>
    Boolean(video.video_path) && (
      video.page === "/deaf-support" ||
      video.page === "deaf-support" ||
      key.startsWith("deaf-support:") ||
      key.startsWith("/deaf-support:")
    ),
  );

  const thumbnailFallback = (videoKey: string) =>
    slots.find((slot) => slot.key === videoKey)?.img ?? newImg;

  return (
    <>
      <section className="mx-auto max-w-7xl px-4 py-20">
        <SectionTitle
          eyebrow="فيديوهات مترجمة"
          title="الطلاب الصم وضعاف السمع وطلاب الدمج"
          subtitle="فيديوهات لغة الإشارة المحفوظة لشرح الكلمات والجمل والإعلانات. يمكنك اختيار أي فيديو لمشاهدته بحجم كبير."
        />
        <h2 className="mt-10 text-2xl font-bold text-primary">فيديوهات لغة الإشارة</h2>

        {pageVideos.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-border bg-card p-10 text-center">
            <Hand className="mx-auto size-10 text-gold" aria-hidden="true" />
            <p className="mt-3 font-semibold text-foreground">لا توجد فيديوهات محفوظة لهذه الصفحة حتى الآن.</p>
            <p className="mt-1 text-sm text-muted-foreground">ستظهر هنا الفيديوهات التي تحفظها الإدارة من لوحة التحكم.</p>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {pageVideos.map(([videoKey, video]) => (
              <article
                key={videoKey}
                className="group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-soft transition-shadow hover:shadow-lift"
              >
                <div className="relative aspect-video overflow-hidden bg-slate-100">
                  <SignVideoThumbnail
                    src={mediaUrl("sign-videos", video.video_path!)}
                    fallback={thumbnailFallback(videoKey)}
                    title={video.label || "فيديو لغة الإشارة"}
                  />
                  <button
                    type="button"
                    onClick={() => setActive(video)}
                    aria-label={`تشغيل ${video.label || "فيديو لغة الإشارة"}`}
                    className="absolute inset-0 grid place-items-center bg-black/10 transition hover:bg-black/20 focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold"
                  >
                    <span className="grid size-16 place-items-center rounded-full border border-white/80 bg-gold text-gold-foreground shadow-xl transition group-hover:scale-105">
                      <Play className="size-7 fill-current" />
                    </span>
                  </button>
                </div>
                <div className="space-y-4 p-5">
                  <div>
                    <span className="text-xs font-semibold text-amber-700">لغة الإشارة المصرية</span>
                    <h3 className="mt-2 line-clamp-2 text-xl font-bold leading-relaxed text-slate-900">
                      {video.label || "فيديو لغة الإشارة"}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActive(video)}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gold px-5 py-3 font-bold text-gold-foreground shadow-sm transition hover:brightness-105 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-gold"
                    aria-label={`مشاهدة ${video.label || "فيديو لغة الإشارة"}`}
                  >
                    <Play className="size-5 fill-current" />
                    مشاهدة الفيديو
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
        <p className="mt-5 text-center text-sm text-muted-foreground">
          الفيديوهات متاحة للزوار والطلاب للمشاهدة فقط، وإدارة الملفات محفوظة للمدير.
        </p>
      </section>

      {active?.video_path && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-3 sm:p-6"
          role="presentation"
          onClick={() => setActive(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`فيديو لغة الإشارة: ${active.label}`}
            className="w-full max-w-5xl rounded-2xl border border-border bg-background p-4 shadow-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-foreground">
                {active.label || "فيديو لغة الإشارة"}
              </h2>
              <button
                type="button"
                onClick={() => setActive(null)}
                aria-label="إغلاق الفيديو"
                className="rounded-lg px-3 py-2 text-foreground transition hover:bg-muted"
              >
                ✕
              </button>
            </div>
            <video
              key={active.video_path}
              src={mediaUrl("sign-videos", active.video_path)}
              controls
              controlsList="nodownload"
              disablePictureInPicture
              autoPlay
              playsInline
              preload="metadata"
              className="aspect-video max-h-[75vh] w-full rounded-xl bg-black"
            >
              عذرًا، متصفحك لا يدعم تشغيل الفيديو.
            </video>
          </section>
        </div>
      )}
    </>
  );
}

function Glossary() {
  const [flipped, setFlipped] = useState<string | null>(null);
  return (
    <section className="bg-secondary py-20">
      <div className="mx-auto max-w-7xl px-4">
        <SectionTitle eyebrow="قاموس" title="مكتبة المصطلحات الجامعية" subtitle="اضغط على البطاقة لترى معنى المصطلح. ستُضاف إشارة كل مصطلح بالفيديو." />
        <Stagger className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4" gap={0.06}>
          {signTerms.map((t) => {
            const on = flipped === t.term;
            return (
              <StaggerItem key={t.term}>
                <button onClick={() => setFlipped(on ? null : t.term)} className="relative h-40 w-full [perspective:1000px]" aria-pressed={on}>
                  <motion.div animate={{ rotateY: on ? 180 : 0 }} transition={{ duration: 0.6 }} className="relative h-full w-full [transform-style:preserve-3d]">
                    <div className="absolute inset-0 grid place-items-center rounded-2xl bg-card p-4 text-xl font-bold text-primary shadow-soft [backface-visibility:hidden]">{t.term}</div>
                    <div className="absolute inset-0 grid place-items-center rounded-2xl bg-gradient-sea p-4 text-center text-sm text-primary-foreground shadow-lift [backface-visibility:hidden] [transform:rotateY(180deg)]">{t.hint}</div>
                  </motion.div>
                </button>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}

type SR = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onend: () => void };

function Tools() {
  const [flash, setFlash] = useState(false);
  const [listening, setListening] = useState(false);
  const [text, setText] = useState("");
  const [supported, setSupported] = useState(true);
  const rec = useRef<SR | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const C = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!C) {
      setSupported(false);
      return;
    }
    const r = new C();
    r.lang = "ar-EG";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let out = "";
      for (let i = 0; i < e.results.length; i++) out += (e.results[i]?.[0]?.transcript ?? "") + " ";
      setText(out);
    };
    r.onend = () => setListening(false);
    rec.current = r;
  }, []);

  const triggerAlert = () => {
    setFlash(true);
    toast.warning("تنبيه مرئي: هذا مثال لتنبيه يظهر بدلاً من الصوت");
    setTimeout(() => setFlash(false), 2400);
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-20">
      <AnimatePresence>
        {flash && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: [0, 0.6, 0, 0.6, 0] }} exit={{ opacity: 0 }} transition={{ duration: 2.2 }} className="pointer-events-none fixed inset-0 z-[70] border-[14px] border-alert bg-alert/30" />
        )}
      </AnimatePresence>
      <SectionTitle eyebrow="أدوات" title="أدوات تساعدك كل يوم" />
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <Reveal from="right">
          <div className="h-full rounded-3xl border border-border bg-card p-8 shadow-soft">
            <BellRing className="size-12 text-alert" />
            <h3 className="mt-4 text-2xl font-bold text-primary">التنبيهات المرئية</h3>
            <p className="mt-2 text-muted-foreground">كل الإعلانات العاجلة تظهر بوميض لوني وشريط متحرك أعلى الصفحة بدلاً من الأصوات.</p>
            <Button variant="gold" size="lg" className="mt-6 rounded-full" onClick={triggerAlert}>جرّب التنبيه المرئي</Button>
          </div>
        </Reveal>
        <Reveal from="left">
          <div className="h-full rounded-3xl bg-gradient-sea p-8 text-primary-foreground shadow-lift">
            <Mic className="size-12 text-gold" />
            <h3 className="mt-4 text-2xl font-bold">تحويل الكلام إلى نص</h3>
            <p className="mt-2 text-primary-foreground/80">اطلب من المتحدث أن يتكلم قرب الجهاز، وسيظهر كلامه مكتوباً أمامك مباشرة.</p>
            {supported ? (
              <Button
                variant={listening ? "glass" : "gold"}
                size="lg"
                className="mt-6 rounded-full"
                onClick={() => {
                  if (!rec.current) return;
                  if (listening) rec.current.stop();
                  else {
                    setText("");
                    rec.current.start();
                    setListening(true);
                  }
                }}
              >
                {listening ? <><MicOff /> إيقاف</> : <><Mic /> ابدأ الاستماع</>}
              </Button>
            ) : (
              <p className="mt-6 rounded-xl bg-primary-foreground/10 p-3 text-sm">هذه الميزة تعمل على متصفح Chrome أو Edge.</p>
            )}
            <div className="mt-5 min-h-28 rounded-2xl bg-primary-foreground/10 p-4 text-lg leading-relaxed" aria-live="polite">
              {text || <span className="text-primary-foreground/50">سيظهر النص هنا...</span>}
              {listening && <span className="mr-1 inline-block h-5 w-1 animate-pulse bg-gold align-middle" />}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function WrittenContact() {
  return (
    <section className="px-4 pb-24">
      <Reveal from="zoom" className="mx-auto max-w-3xl rounded-[2rem] border border-border bg-card p-8 shadow-lift md:p-12">
        <Send className="size-12 text-terracotta" />
        <h2 className="mt-4 text-3xl font-bold text-primary">تواصل كتابيًا مع إدارة الكلية</h2>
        <p className="mt-2 text-muted-foreground">
          أرسل شكوى أو اقتراحًا من بوابة الطالب ليصل مباشرة إلى صندوق وارد الإدارة. يمكنك إرفاق صور،
          ومتابعة حالة الرسالة وقراءة رد الإدارة من حسابك.
        </p>
        <Link
          to="/student"
          className="mt-8 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 font-bold text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Send className="size-4" />
          فتح صندوق الشكاوى والاقتراحات
        </Link>
      </Reveal>
    </section>
  );
}
