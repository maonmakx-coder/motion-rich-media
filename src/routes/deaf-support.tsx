import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BellRing, CheckCircle2, ClipboardList, Ear, Mic, MicOff, Play, Search, ScrollText, Send, ShieldCheck } from "lucide-react";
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

function SignVideos() {
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [active, setActive] = useState<SignVideoRow | null>(null);
  const [search, setSearch] = useState("");
  const [selectedLesson, setSelectedLesson] = useState("all");
  const [loading, setLoading] = useState(true);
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
      .catch((error) => console.error("تعذر تحميل فيديوهات لغة الإشارة", error))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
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

  // Only display completed uploads saved for this page. Media remains in private Storage.
  const savedVideos = Object.entries(videos)
    .filter(([key, video]) =>
      Boolean(video.video_path) && (
        video.page === "/deaf-support" ||
        video.page === "deaf-support" ||
        key.startsWith("deaf-support:") ||
        key.startsWith("/deaf-support:")
      )
    )
    .sort((a, b) => {
      const byLesson = (a[1].lesson || "").localeCompare(b[1].lesson || "", "ar");
      return byLesson || a[1].label.localeCompare(b[1].label, "ar");
    });
  const lessons = Array.from(new Set(savedVideos.map(([, video]) => video.lesson?.trim()).filter((lesson): lesson is string => Boolean(lesson))))
    .sort((a, b) => a.localeCompare(b, "ar"));
  const filteredVideos = savedVideos.filter(([, video]) => {
    const normalizedSearch = search.trim().toLocaleLowerCase("ar-EG");
    const matchesSearch = !normalizedSearch || [video.label, video.description, video.lesson]
      .join(" ")
      .toLocaleLowerCase("ar-EG")
      .includes(normalizedSearch);
    return matchesSearch && (selectedLesson === "all" || video.lesson === selectedLesson);
  });

  return (
    <>
      <section className="mx-auto max-w-7xl px-4 py-20">
        <SectionTitle
          eyebrow="التعلم المرئي"
          title="مكتبة تعلم لغة الإشارة المصرية"
          subtitle="دروس وشروحات مرئية بلغة الإشارة المصرية، مرتبة حسب الموضوع والدرس لتسهيل الوصول إلى المحتوى."
        />
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-primary">فيديوهات تعليمية بلغة الإشارة</h2>
            <p className="mt-1 text-sm text-muted-foreground">اضغط على أي فيديو لتشغيله داخل الموقع.</p>
          </div>
          <span className="rounded-full bg-secondary px-4 py-2 text-sm font-bold text-primary">{savedVideos.length} فيديو متاح</span>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_240px]">
          <label className="relative">
            <span className="sr-only">البحث في فيديوهات لغة الإشارة</span>
            <Search className="absolute right-3 top-3.5 size-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث باسم الفيديو أو الوصف أو الدرس..."
              className="h-12 w-full rounded-xl border border-input bg-background pr-10 pl-3 text-sm text-foreground"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-muted-foreground">
            تصنيف الدروس
            <select value={selectedLesson} onChange={(event) => setSelectedLesson(event.target.value)} className="h-12 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground">
              <option value="all">جميع الدروس</option>
              {lessons.map((lesson) => <option key={lesson} value={lesson}>{lesson}</option>)}
            </select>
          </label>
        </div>

        {loading ? (
          <div className="mt-6 rounded-3xl bg-card p-8 text-center text-muted-foreground">جارٍ تحميل مكتبة الفيديوهات...</div>
        ) : filteredVideos.length > 0 ? (
          <Stagger className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {filteredVideos.map(([videoKey, video]) => {
              const slotIndex = slots.findIndex((slot) => slot.key === videoKey);
              const thumbnail = video.thumbnail_path
                ? mediaUrl("site-media", video.thumbnail_path)
                : (slots[slotIndex >= 0 ? slotIndex : 0]?.img ?? newImg);
              return (
                <StaggerItem key={videoKey}>
                  <article className="group h-full overflow-hidden rounded-3xl border border-border bg-white text-slate-900 shadow-soft transition-all duration-500 hover:-translate-y-1 hover:shadow-lift dark:bg-card dark:text-foreground">
                    <div className="relative aspect-video overflow-hidden bg-muted">
                      <img
                        src={thumbnail}
                        alt={video.label || "فيديو لغة الإشارة"}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 grid place-items-center bg-black/10 transition group-hover:bg-black/20">
                        <span className="grid size-16 place-items-center rounded-full border border-white/80 bg-gold text-gold-foreground shadow-xl transition group-hover:scale-110">
                          <Play className="size-7 fill-current" />
                        </span>
                      </div>
                      <span className="absolute right-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-slate-800 shadow-sm">
                        لغة الإشارة المصرية
                      </span>
                      {video.lesson && <span className="absolute bottom-3 right-3 max-w-[85%] truncate rounded-full bg-ink/90 px-3 py-1 text-xs font-semibold text-white">{video.lesson}</span>}
                    </div>
                    <div className="flex h-full flex-col p-5">
                      <h3 className="line-clamp-2 text-xl font-bold leading-relaxed text-slate-900 dark:text-foreground">
                        {video.label || "شرح بلغة الإشارة"}
                      </h3>
                      <p className="mt-2 min-h-12 text-sm leading-7 text-slate-600 dark:text-muted-foreground">
                        {video.description?.trim() || "شرح مرئي يساعدك على تعلم الإشارة والتطبيق خطوة بخطوة."}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActive(video)}
                        className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gold px-5 py-3 font-bold text-gold-foreground shadow-sm transition hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-gold"
                        aria-label={`مشاهدة ${video.label || "فيديو لغة الإشارة"}`}
                      >
                        <Play className="size-5 fill-current" />
                        مشاهدة الفيديو
                      </button>
                    </div>
                  </article>
                </StaggerItem>
              );
            })}
          </Stagger>
        ) : (
          <div className="mt-6 rounded-3xl border border-dashed border-border bg-card p-10 text-center">
            <Play className="mx-auto size-10 text-gold" />
            <p className="mt-3 font-bold text-foreground">{savedVideos.length > 0 ? "لا توجد فيديوهات تطابق البحث أو التصنيف." : "ستظهر فيديوهات لغة الإشارة هنا بعد حفظها من الإدارة."}</p>
            <p className="mt-1 text-sm text-muted-foreground">{savedVideos.length > 0 ? "جرّب كلمة بحث أخرى أو اختر جميع الدروس." : "الفيديوهات المحفوظة في الإدارة هي التي تظهر هنا للطلاب والزوار."}</p>
          </div>
        )}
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
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-foreground">{active.label || "فيديو لغة الإشارة"}</h2>
                {active.lesson && <p className="mt-1 text-sm text-muted-foreground">{active.lesson}</p>}
              </div>
              <button
                type="button"
                onClick={() => setActive(null)}
                aria-label="إغلاق الفيديو"
                className="rounded-lg px-3 py-2 text-foreground transition hover:bg-muted"
              >
                ✕
              </button>
            </div>
            {active.description && <p className="mb-3 text-sm leading-7 text-muted-foreground">{active.description}</p>}
            <video
              key={active.video_path}
              src={mediaUrl("sign-videos", active.video_path)}
              poster={active.thumbnail_path ? mediaUrl("site-media", active.thumbnail_path) : undefined}
              controls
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
