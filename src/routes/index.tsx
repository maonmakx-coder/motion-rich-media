import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, useScroll, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, BookOpen, CalendarDays, ChevronDown, Ear, Eye, FileDown, GraduationCap, HandHelping,
  Lightbulb, MessageSquareText, Play, Sparkles, Target, Users, Video,
} from "lucide-react";
import heroImg from "@/assets/hero-campus.jpg";
import heroVideo from "@/assets/hero-campus.mp4.asset.json";
import deafImg from "@/assets/deaf-support.jpg";
import libraryImg from "@/assets/library.jpg";
import gradImg from "@/assets/graduation.jpg";
import newImg from "@/assets/new-students.jpg";
import artImg from "@/assets/dept-art.jpg";
import musicImg from "@/assets/dept-music.jpg";
import techImg from "@/assets/dept-tech.jpg";
import homeImg from "@/assets/dept-home.jpg";
import eduImg from "@/assets/dept-edu.jpg";
import { Button } from "@/components/ui/button";
import { AlertTicker } from "@/components/site/AlertTicker";
import { DeptCard } from "@/components/site/DeptCard";
import { ImportantDates } from "@/components/site/ImportantDates";
import { NewsVideoButton } from "@/components/site/NewsVideoButton";
import { useNewsVideos } from "@/hooks/use-news-videos";
import { SectionTitle } from "@/components/site/PageHero";
import { Counter, Reveal, SplitWords, Stagger, StaggerItem } from "@/components/site/Reveal";
import { departments } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import { useA11y } from "@/components/site/a11y";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "كلية التربية النوعية – جامعة الإسكندرية | البوابة الإلكترونية" },
      { name: "description", content: "الأقسام العلمية، دليل الطالب الجديد، الجداول، المكتبة التعليمية ودعم الطلاب الصم وضعاف السمع بكلية التربية النوعية – جامعة الإسكندرية." },
      { property: "og:title", content: "كلية التربية النوعية – جامعة الإسكندرية" },
      { property: "og:description", content: "بوابة شاملة للطلاب والطلاب الجدد وأعضاء هيئة التدريس، مع دعم خاص للطلاب الصم وضعاف السمع." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <>
      <Hero />
      <AlertTicker />
      <About />
      <Stats />
      <Departments />
      <DeafFeature />
      <NewsAndDates />
      <Services />
      <Gallery />
      <FinalCta />
    </>
  );
}

// The hero video is stored with Lovable's hosting, which serves it at a relative "/__l5e/" address.
// Other hosts (e.g. Vercel) do not have that address, so there it is loaded from the published
// Lovable site instead: the current address first, then the older one if that one fails.
const LOVABLE_SITES = ["https://university-fse.lovable.app", "https://motion-rich-media.lovable.app"];
const onLovableHosting = (hostname: string) => hostname.endsWith(".lovable.app") || hostname.endsWith(".lovableproject.com") || hostname === "localhost" || hostname === "127.0.0.1";

function useHeroVideoSrc() {
  const [src, setSrc] = useState(heroVideo.url);
  const [site, setSite] = useState(-1);
  useEffect(() => {
    if (heroVideo.url.startsWith("/") && !onLovableHosting(window.location.hostname)) {
      setSite(0);
      setSrc(`${LOVABLE_SITES[0]}${heroVideo.url}`);
    }
  }, []);
  /** The video could not load from this address: try the next Lovable address (the poster stays meanwhile). */
  const onError = () => {
    const next = site + 1;
    if (site < 0 || next >= LOVABLE_SITES.length) return;
    setSite(next);
    setSrc(`${LOVABLE_SITES[next]}${heroVideo.url}`);
  };
  return { src, onError };
}

function Hero() {
  const ref = useRef<HTMLElement>(null);
  const heroClip = useHeroVideoSrc();
  const { motionRun, calm } = useA11y();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "35%"]);
  const scale = useTransform(scrollYProgress, [0, 1], [1, 1.15]);
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  return (
    <section ref={ref} className="relative flex min-h-[100svh] items-center overflow-hidden">
      <motion.div style={{ y, scale }} className="absolute inset-0">
        <video
          className="h-full w-full object-cover"
          src={heroClip.src}
          onError={heroClip.onError}
          poster={heroImg}
          autoPlay
          muted
          loop
          playsInline
          aria-hidden="true"
        />
      </motion.div>
      <div className="absolute inset-0 bg-gradient-hero" />
      <div className="pattern-arabesque absolute inset-0 opacity-25" />
      <div className="absolute -left-20 top-1/4 size-72 rounded-full bg-gold/25 blur-3xl animate-float" />
      <div className="absolute -right-10 bottom-10 size-96 rounded-full bg-sea/30 blur-3xl animate-float-slow" />

      <motion.div style={{ opacity: fade }} className="relative mx-auto w-full max-w-7xl px-4 pb-24 pt-40 text-primary-foreground">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-4 py-1.5 text-[0.8125rem] leading-6 backdrop-blur-md md:text-sm md:leading-[1.75]"
        >
          <Sparkles className="size-4 text-gold" /> جامعة الإسكندرية · منذ ميلاد الكلية في خدمة التعليم النوعي
        </motion.div>
        <h1 className="mt-6 max-w-5xl text-[2.6rem] font-bold leading-[1.3] md:text-7xl md:leading-[1.15]">
          <SplitWords text="كلية التربية النوعية" delay={0.3} />
          <br />
          <span className="text-gradient-gold">
            <SplitWords text="إبداع · فن · تكنولوجيا" delay={0.7} />
          </span>
        </h1>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.1, duration: 0.8 }}
          className="mt-6 max-w-2xl text-base leading-8 text-primary-foreground/85 md:text-xl md:leading-[1.75]"
        >
          بوابتك الإلكترونية للأقسام والجداول والمحاضرات، بدعم حقيقي للطلاب الصم وضعاف السمع وطلاب الدمج.
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.3 }}
          className="mt-9 flex flex-wrap gap-3"
        >
          <Button asChild variant="gold" size="xl">
            <Link to="/guide">
              <GraduationCap /> دليل الطالب الجديد
            </Link>
          </Button>
          <Button asChild variant="glass" size="xl">
            <Link to="/deaf-support">
              <Ear /> دعم الصم وضعاف السمع
            </Link>
          </Button>
        </motion.div>

        <div className="mt-14 hidden gap-4 md:flex">
          {([
            { icon: Users, t: "5 أقسام علمية", d: "فنون وتكنولوجيا وموسيقى", to: "/departments" },
            { icon: CalendarDays, t: "جداول محدثة", d: "محاضرات وامتحانات PDF", to: "/schedules" },
            { icon: BookOpen, t: "مكتبة رقمية", d: "محاضرات وملخصات ومراجع", to: "/library" },
          ] as const).map((c, i) => (
            <motion.div
              key={c.t}
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.5 + i * 0.15, duration: 0.7 }}
              className="flex"
            >
              {/* The whole card is the link, and the link itself never moves: a press anywhere on
                  the card (even its edge while it lifts) opens the page. Only its look moves. */}
              <Link to={c.to} className="group flex w-full cursor-pointer rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                <span className="flex w-full items-center gap-3 rounded-2xl border border-primary-foreground/20 bg-primary-foreground/10 px-5 py-4 backdrop-blur-md transition duration-300 group-hover:-translate-y-2 group-hover:border-gold/70 group-hover:bg-primary-foreground/15 group-active:scale-[0.97]">
                  <span className="grid size-11 place-items-center rounded-xl bg-gradient-gold text-gold-foreground">
                    <c.icon className="size-5" />
                  </span>
                  <span>
                    <span className="block font-bold">{c.t}</span>
                    <span className="text-xs text-primary-foreground/75">{c.d}</span>
                  </span>
                </span>
              </Link>
            </motion.div>
          ))}
        </div>
      </motion.div>

      <motion.a
        key={`scroll-hint-${motionRun}`}
        href="#about"
        aria-label="انتقل للأسفل"
        animate={calm ? { y: 0 } : { y: [0, 12, 0] }}
        transition={calm ? { duration: 0 } : { repeat: Infinity, duration: 2 }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 grid size-12 place-items-center rounded-full border border-primary-foreground/40 text-primary-foreground"
      >
        <ChevronDown />
      </motion.a>
    </section>
  );
}

function About() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y1 = useTransform(scrollYProgress, [0, 1], [60, -60]);
  const y2 = useTransform(scrollYProgress, [0, 1], [-40, 80]);
  const pillars = [
    { icon: Eye, t: "الرؤية", d: "أن تكون الكلية رائدة في إعداد المعلم النوعي المبدع محلياً وإقليمياً." },
    { icon: Target, t: "الرسالة", d: "إعداد معلم مؤهل بأعلى مستوى من الكفاءة، وتقديم خدمات تدريبية وبحثية واستشارية للمجتمع." },
    { icon: Lightbulb, t: "الأهداف", d: "تمكين الطلاب من المهارات المهنية والإبداعية، والتطوير المستمر للبرامج لمواكبة سوق العمل." },
  ];
  return (
    <section id="about" className="relative overflow-hidden py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 lg:grid-cols-2">
        <div ref={ref} className="relative h-[520px]">
          <motion.img style={{ y: y1 }} src={gradImg} alt="احتفال تخرج طلاب الكلية" loading="lazy" className="absolute right-0 top-0 h-[70%] w-[75%] rounded-3xl object-cover shadow-lift" />
          <motion.img style={{ y: y2 }} src={libraryImg} alt="طلاب في المكتبة" loading="lazy" className="absolute bottom-0 left-0 h-[55%] w-[60%] rounded-3xl border-8 border-background object-cover shadow-lift" />
          <motion.div
            initial={{ scale: 0, rotate: -20 }}
            whileInView={{ scale: 1, rotate: 0 }}
            viewport={{ once: true }}
            transition={{ type: "spring", delay: 0.3 }}
            className="absolute left-[40%] top-[45%] grid size-28 place-items-center rounded-full bg-gradient-gold text-center text-gold-foreground shadow-gold animate-pulse-ring"
          >
            <span className="font-display text-sm font-bold leading-tight">
              منذ
              <br />
              <span className="text-2xl">1988</span>
              <br />
              التربية الفنية
            </span>
          </motion.div>
        </div>
        <div>
          <SectionTitle
            eyebrow="عن الكلية"
            title="نصنع معلماً مبدعاً لمجتمع يتغير"
            subtitle="تسعى كلية التربية النوعية بجامعة الإسكندرية إلى تحقيق الجودة والتميز، وتقديم مناهج تمكّن الطلاب من المهارات المهنية والإبداعية في جميع المجالات، وإعداد معلم مؤهل قادر على المنافسة في سوق العمل."
          />
          <Stagger className="mt-10 space-y-4">
            {pillars.map((p) => (
              <StaggerItem key={p.t}>
                <motion.div whileHover={{ x: -8 }} className="flex gap-4 rounded-2xl border border-border bg-card p-5 shadow-soft">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-sea text-primary-foreground">
                    <p.icon className="size-6" />
                  </span>
                  <div>
                    <h3 className="text-xl font-bold text-primary">{p.t}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{p.d}</p>
                  </div>
                </motion.div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </div>
    </section>
  );
}

function Stats() {
  const stats = [
    { n: 5, s: "", l: "أقسام علمية" },
    { n: 4, s: "", l: "فرق دراسية" },
    { n: 1988, s: "", l: "بداية قسم التربية الفنية" },
    { n: 24, s: "/7", l: "بوابة إلكترونية متاحة" },
  ];
  return (
    <section className="relative overflow-hidden bg-gradient-sea py-20 text-primary-foreground">
      <div className="pattern-arabesque absolute inset-0 opacity-30" />
      <div className="absolute -top-20 right-1/3 size-80 rounded-full bg-gold/20 blur-3xl animate-float" />
      <Stagger className="relative mx-auto grid max-w-7xl grid-cols-2 gap-8 px-4 md:grid-cols-4">
        {stats.map((s) => (
          <StaggerItem key={s.l} className="text-center">
            <div className="font-display text-5xl font-bold text-gold md:text-6xl">
              <Counter to={s.n} suffix={s.s} />
            </div>
            <div className="mt-2 text-primary-foreground/80">{s.l}</div>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}

function Departments() {
  return (
    <section className="py-24">
      <div className="mx-auto max-w-7xl px-4">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionTitle eyebrow="الأقسام العلمية" title="اختر شغفك، وابدأ رحلتك" subtitle="خمسة أقسام تجمع بين الفن والعلم والتكنولوجيا." />
          <Button asChild variant="sea" size="lg" className="rounded-full">
            <Link to="/departments">
              كل الأقسام <ArrowLeft />
            </Link>
          </Button>
        </div>
        <Stagger className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {departments.map((d, i) => (
            <StaggerItem key={d.slug} className={i === 0 ? "lg:col-span-2" : ""}>
              <DeptCard d={d} />
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

function DeafFeature() {
  const { motionRun, calm } = useA11y();
  const features = [
    { icon: Video, t: "فيديوهات بلغة الإشارة المصرية" },
    { icon: Eye, t: "تنبيهات مرئية بدل الصوتية" },
    { icon: MessageSquareText, t: "تواصل كتابي مع الإدارة" },
    { icon: BookOpen, t: "قاموس المصطلحات الجامعية" },
  ];
  return (
    <section className="relative overflow-hidden bg-ink py-24 text-ink-foreground">
      <div className="pattern-arabesque absolute inset-0 opacity-30" />
      <div className="absolute left-10 top-10 size-96 rounded-full bg-gold/15 blur-3xl animate-float-slow" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 lg:grid-cols-2">
        <Reveal from="right">
          <span className="inline-flex items-center gap-2 rounded-full bg-gold px-4 py-1 text-sm font-bold text-gold-foreground">
            <Ear className="size-4" /> أولوية الكلية
          </span>
          <h2 className="mt-5 text-4xl font-bold md:text-5xl">
            مساحة خاصة <span className="text-gradient-gold">للطلاب الصم وضعاف السمع</span>
          </h2>
          <p className="mt-5 text-lg text-ink-foreground/75">
            معلومات القبول والدمج، والأقسام التي تستقبل الطلاب الصم وضعاف السمع وعلى رأسها تكنولوجيا التعليم والتربية الفنية، مع محتوى مرئي واضح وسهل الفهم.
          </p>
          <Stagger className="mt-8 grid gap-3 sm:grid-cols-2">
            {features.map((f) => (
              <StaggerItem key={f.t}>
                <motion.div whileHover={{ scale: 1.04 }} className="flex items-center gap-3 rounded-2xl border border-ink-foreground/10 bg-ink-foreground/5 p-4 backdrop-blur">
                  <f.icon className="size-6 text-gold" />
                  <span className="font-medium">{f.t}</span>
                </motion.div>
              </StaggerItem>
            ))}
          </Stagger>
          <Button asChild variant="gold" size="xl" className="mt-9">
            <Link to="/deaf-support">
              ادخل صفحة الدعم <ArrowLeft />
            </Link>
          </Button>
        </Reveal>
        <Reveal from="left" className="relative">
          <div className="relative overflow-hidden rounded-[2rem] shadow-lift">
            <img src={deafImg} alt="طالبة تتواصل بلغة الإشارة داخل قاعة دراسية" loading="lazy" className="aspect-[4/3] w-full object-cover animate-kenburns" />
            <div className="absolute inset-0 bg-card-overlay opacity-60" />
            <Link to="/deaf-support" className="absolute inset-0 grid place-items-center" aria-label="فيديوهات لغة الإشارة">
              <span className="grid size-20 place-items-center rounded-full bg-gold text-gold-foreground animate-pulse-ring">
                <Play className="size-8 fill-current" />
              </span>
            </Link>
          </div>
          <motion.div
            key={`float-badge-${motionRun}`}
            animate={calm ? { y: 0 } : { y: [0, -14, 0] }}
            transition={calm ? { duration: 0 } : { repeat: Infinity, duration: 5 }}
            className="absolute -bottom-6 -right-4 flex items-center gap-3 rounded-2xl bg-card p-4 text-card-foreground shadow-lift"
          >
            <HandHelping className="size-8 text-terracotta" />
            <span className="text-sm font-semibold">دعم الدمج والتسهيلات</span>
          </motion.div>
        </Reveal>
      </div>
    </section>
  );
}

function NewsAndDates() {
  const newsVideos = useNewsVideos();
  const [items, setItems] = useState<Array<{
    id: string;
    title: string;
    body: string;
    tag: string;
    published_on: string;
    urgent: boolean;
    image_path: string | null;
  }>>([]);

  useEffect(() => {
    let live = true;
    const loadNews = async () => {
      const { data, error } = await supabase
        .from("news_items")
        .select("id,title,body,tag,published_on,urgent,image_path")
        .eq("published", true)
        .order("published_on", { ascending: false })
        .limit(4);
      if (!live) return;
      if (error) console.error("Homepage news load failed", error);
      else setItems((data ?? []) as typeof items);
    };

    void loadNews();
    const channel = supabase
      .channel("homepage-published-news")
      .on("postgres_changes", { event: "*", schema: "public", table: "news_items" }, () => {
        void loadNews();
      })
      .subscribe();

    return () => {
      live = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  const cardImages = [newImg, artImg, techImg, eduImg];

  return (
    <section className="py-24">
      <div className="mx-auto max-w-7xl px-4">
        <SectionTitle eyebrow="آخر الأخبار" title="ما الجديد في الكلية؟" />
        <div className="mt-12 grid gap-8 lg:grid-cols-3">
          <Stagger className="grid gap-5 lg:col-span-2 md:grid-cols-2">
            {items.map((n, i) => (
              <StaggerItem key={n.id}>
                {/* The whole card opens the news item (a link over the card); the video button sits above it. */}
                <div className="group relative block overflow-hidden rounded-3xl border border-border bg-card shadow-soft transition-all duration-500 hover:-translate-y-2 hover:shadow-lift has-[a:focus-visible]:outline has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-gold">
                  <div className="relative h-44 overflow-hidden">
                    <img
                      src={n.image_path ? mediaUrl("site-media", n.image_path) : cardImages[i % cardImages.length]}
                      alt={n.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                    />
                    <span className="absolute right-3 top-3 rounded-full bg-background/90 px-3 py-1 text-xs font-semibold text-primary">{n.tag}</span>
                    {n.urgent && <span className="absolute left-3 top-3 rounded-full bg-alert px-3 py-1 text-xs font-bold text-alert-foreground">عاجل</span>}
                  </div>
                  <div className="p-5">
                    <time className="text-xs text-muted-foreground">{new Date(n.published_on).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}</time>
                    <h3 className="mt-2 text-lg font-bold text-primary group-hover:text-terracotta">{n.title}</h3>
                    {newsVideos[n.id] && <NewsVideoButton newsId={n.id} title={n.title} video={newsVideos[n.id]!} className="mt-2" />}
                    <span className="mt-3 flex w-fit items-center gap-2 text-sm font-bold text-terracotta">اقرأ المزيد <ArrowLeft className="size-4" /></span>
                  </div>
                  <Link to="/news" search={{ newsId: n.id }} aria-label={`اقرأ تفاصيل ${n.title}`} className="absolute inset-0 z-[1] rounded-3xl focus-visible:outline-none" />
                </div>
              </StaggerItem>
            ))}
          </Stagger>
          <Reveal from="left">
            {/* Each card opens its details (they used to be text only, with nothing to press). */}
            <ImportantDates />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function Services() {
  const items = [
    { icon: GraduationCap, t: "دليل الطالب الجديد", d: "خطوات التقديم والأوراق والتنسيق", to: "/guide" },
    { icon: CalendarDays, t: "الجداول والامتحانات", d: "حسب القسم والفرقة", to: "/schedules" },
    { icon: BookOpen, t: "المكتبة التعليمية", d: "محاضرات وملخصات ومراجع", to: "/library" },
    { icon: Ear, t: "دعم الصم وضعاف السمع", d: "لغة الإشارة والتواصل الكتابي", to: "/deaf-support" },
  ] as const;
  return (
    <section className="relative overflow-hidden bg-secondary py-24">
      <div className="pattern-arabesque absolute inset-0 opacity-50" />
      <div className="relative mx-auto max-w-7xl px-4">
        <SectionTitle center eyebrow="الخدمات الطلابية" title="كل ما تحتاجه في مكان واحد" />
        <Stagger className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((s) => (
            <StaggerItem key={s.t}>
              <Link to={s.to} className="group relative block h-full overflow-hidden rounded-3xl bg-card p-7 shadow-soft transition-all duration-500 hover:-translate-y-3 hover:shadow-lift">
                <span className="absolute -left-10 -top-10 size-32 rounded-full bg-gold/15 transition-transform duration-700 group-hover:scale-[3]" />
                <span className="relative grid size-16 place-items-center rounded-2xl bg-gradient-sea text-primary-foreground transition-transform duration-500 group-hover:rotate-12 group-hover:scale-110">
                  <s.icon className="size-8" />
                </span>
                <h3 className="relative mt-6 text-xl font-bold text-primary">{s.t}</h3>
                <p className="relative mt-2 text-sm text-muted-foreground">{s.d}</p>
                <ArrowLeft className="relative mt-5 text-terracotta transition-transform duration-300 group-hover:-translate-x-2" />
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

function Gallery() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const x1 = useTransform(scrollYProgress, [0, 1], ["-15%", "5%"]);
  const x2 = useTransform(scrollYProgress, [0, 1], ["10%", "-15%"]);
  const row1 = [artImg, musicImg, techImg, gradImg, homeImg];
  const row2 = [libraryImg, newImg, eduImg, deafImg, heroImg];
  return (
    <section ref={ref} className="overflow-hidden py-24">
      <div className="mx-auto max-w-7xl px-4">
        <SectionTitle center eyebrow="حياة الكلية" title="لحظات من داخل كليتنا" />
      </div>
      <div className="mt-12 space-y-5">
        <motion.div style={{ x: x1 }} className="flex gap-5">
          {row1.map((src, i) => (
            <motion.img whileHover={{ scale: 1.05, rotate: -1 }} key={i} src={src} alt="" loading="lazy" className="h-64 w-96 shrink-0 rounded-3xl object-cover shadow-soft" />
          ))}
        </motion.div>
        <motion.div style={{ x: x2 }} className="flex gap-5">
          {row2.map((src, i) => (
            <motion.img whileHover={{ scale: 1.05, rotate: 1 }} key={i} src={src} alt="" loading="lazy" className="h-64 w-96 shrink-0 rounded-3xl object-cover shadow-soft" />
          ))}
        </motion.div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="px-4 pb-24">
      <Reveal from="zoom" className="relative mx-auto max-w-7xl overflow-hidden rounded-[2.5rem] shadow-lift">
        <img src={gradImg} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover animate-kenburns" />
        <div className="absolute inset-0 bg-gradient-hero" />
        <div className="relative px-8 py-20 text-center text-primary-foreground md:py-28">
          <h2 className="text-4xl font-bold md:text-6xl">
            مستقبلك <span className="text-gradient-gold">يبدأ من هنا</span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-lg text-primary-foreground/85">تعرّف على خطوات الالتحاق بالكلية واختر القسم المناسب لموهبتك.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button asChild variant="gold" size="xl">
              <Link to="/guide">ابدأ بدليل الطالب</Link>
            </Button>
            <Button asChild variant="glass" size="xl">
              <Link to="/departments">تعرف على الأقسام</Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
