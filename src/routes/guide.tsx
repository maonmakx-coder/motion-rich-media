import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, useScroll } from "motion/react";
import { useRef } from "react";
import { BadgeCheck, Building2, FileStack, GraduationCap, Layers, Scale, UserPlus, Users, Ear, ClipboardList } from "lucide-react";
import heroImg from "@/assets/new-students.jpg";
import gradImg from "@/assets/graduation.jpg";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { PageHero, SectionTitle } from "@/components/site/PageHero";
import { Reveal, Stagger, StaggerItem } from "@/components/site/Reveal";
import { faqs, years } from "@/lib/site-data";
import { SignSlotButton } from "@/components/site/SignSlotButton";
import { pageVideoKey } from "@/lib/sign-pages";

export const Route = createFileRoute("/guide")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "دليل الطالب الجديد | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "كل ما يحتاجه الطالب الجديد: نظام الدراسة، التقديم والتسجيل، الأوراق المطلوبة، التنسيق، الالتحاق بالأقسام، والأسئلة الشائعة." },
      { property: "og:title", content: "دليل الطالب الجديد – كلية التربية النوعية" },
      { property: "og:description", content: "خطوة بخطوة من التنسيق حتى أول محاضرة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GuidePage,
});

const steps = [
  { icon: Building2, t: "التنسيق", d: "سجّل رغباتك عبر موقع التنسيق الإلكتروني واختر كلية التربية النوعية – جامعة الإسكندرية." },
  { icon: BadgeCheck, t: "اختبارات القدرات", d: "إذا رغبت في قسم التربية الفنية، يجب اجتياز اختبار القدرات (فنون) في موعده." },
  { icon: FileStack, t: "تجهيز الأوراق", d: "جهّز المستندات المطلوبة وفق إعلان شؤون الطلاب الرسمي لهذا العام." },
  { icon: UserPlus, t: "التسجيل بالكلية", d: "توجّه لإدارة شؤون الطلاب لتسليم الملف واستلام الكارنيه." },
  { icon: Layers, t: "الالتحاق بالقسم", d: "يتم توزيعك على القسم وفق رغبتك ونتيجة القدرات والقواعد المعتمدة." },
  { icon: GraduationCap, t: "بداية الدراسة", d: "تابع الجداول الدراسية وابدأ رحلتك في الفرقة الأولى." },
];

function GuidePage() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start center", "end center"] });
  return (
    <>
      <PageHero
        image={heroImg}
        eyebrow="أهلاً بك"
        title="دليل الطالب الجديد"
        subtitle="خطوة بخطوة من التنسيق حتى أول محاضرة."
        // The saved «شرح صفحة دليل الطالب الجديد» video.
        titleAction={<WatchVideo text="دليل الطالب الجديد" label="شرح دليل الطالب الجديد" extraKeys={[pageVideoKey("/guide")]} />}
      />

      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-20 md:grid-cols-3">
        {[
          { icon: Scale, t: "نظام الدراسة", d: "أربع فرق دراسية يحصل بعدها الطالب على البكالوريوس في التربية النوعية." },
          { icon: Users, t: "خدمات شؤون الطلاب", d: "التسجيل، الكارنيهات، الشهادات، الإفادات، ومتابعة الملفات." },
          { icon: Ear, t: "طلاب الدمج", d: "إجراءات خاصة ودعم للطلاب الصم وضعاف السمع.", to: "/deaf-support" as const },
        ].map((c, i) => (
          <Reveal key={c.t} delay={i * 0.12}>
            <motion.div whileHover={{ y: -8 }} className="h-full rounded-3xl border border-border bg-card p-7 shadow-soft">
              <c.icon className="size-10 text-terracotta" />
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                <h3 className="text-xl font-bold text-primary">{c.t}</h3>
                <WatchVideo text={c.t} />
              </div>
              <p className="mt-2 text-muted-foreground">{c.d}</p>
              {c.to && <Link to={c.to} className="mt-3 inline-block font-semibold text-terracotta underline-offset-4 hover:underline">اقرأ المزيد</Link>}
            </motion.div>
          </Reveal>
        ))}
      </section>

      <section className="bg-secondary py-20">
        <div className="mx-auto max-w-4xl px-4">
          <SectionTitle center eyebrow="خطوات التقديم" title="رحلتك في ست خطوات" action={<WatchVideo text="رحلتك في ست خطوات" label="شرح خطوات التقديم الست" />} />
          <div ref={ref} className="relative mt-14">
            <div className="absolute right-7 top-0 h-full w-1 rounded-full bg-border" />
            <motion.div style={{ scaleY: scrollYProgress }} className="absolute right-7 top-0 h-full w-1 origin-top rounded-full bg-gradient-gold" />
            <div className="space-y-10">
              {steps.map((s, i) => (
                <Reveal key={s.t} from="left">
                  <div className="relative flex gap-6">
                    <span className="relative z-10 grid size-15 shrink-0 place-items-center rounded-2xl bg-gradient-sea text-primary-foreground shadow-lift">
                      <s.icon className="size-7" />
                    </span>
                    <div className="flex-1 rounded-3xl bg-card p-6 shadow-soft">
                      <span className="text-sm font-bold text-terracotta">الخطوة {(i + 1).toLocaleString("ar-EG")}</span>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
                        <h3 className="text-xl font-bold text-primary">{s.t}</h3>
                        <WatchVideo text={s.t} label={`الخطوة ${(i + 1).toLocaleString("ar-EG")}: ${s.t}`} />
                      </div>
                      <p className="mt-2 text-muted-foreground">{s.d}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20">
        <SectionTitle eyebrow="الفرق الدراسية" title="نظام الفرق" action={<WatchVideo text="نظام الفرق" label="شرح نظام الفرق الدراسية" />} />
        <Stagger className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {years.map((y, i) => (
            <StaggerItem key={y}>
              <div className="group relative overflow-hidden rounded-3xl bg-gradient-sea p-7 text-primary-foreground shadow-soft">
                <span className="absolute -left-6 -top-6 font-display text-9xl font-bold text-primary-foreground/10 transition-transform duration-700 group-hover:scale-125">{(i + 1).toLocaleString("ar-EG")}</span>
                <h3 className="relative text-2xl font-bold">{y}</h3>
                <p className="relative mt-2 text-sm text-primary-foreground/80">{["مقررات تأسيسية وتربوية عامة", "تعمق في مواد التخصص", "تطبيقات متقدمة وتربية عملية", "مشروع التخرج والتدريب الميداني"][i]}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
        <Reveal className="mt-10">
          <div className="flex flex-wrap items-center gap-4 rounded-3xl border border-border bg-card p-6 shadow-soft">
            <ClipboardList className="size-10 text-gold" />
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <h3 className="text-xl font-bold text-primary">اللوائح الدراسية</h3>
                <WatchVideo text="اللوائح الدراسية" />
              </div>
              <p className="text-sm text-muted-foreground">تُتاح اللائحة الداخلية للكلية للتنزيل فور رفعها من لوحة الإدارة.</p>
            </div>
            <Button asChild variant="sea" className="rounded-full"><a href="https://edusp.alexu.edu.eg/index.php/ba/academic-programs" target="_blank" rel="noreferrer">البرامج الأكاديمية الرسمية</a></Button>
          </div>
        </Reveal>
      </section>

      <section className="relative overflow-hidden py-20">
        <img src={gradImg} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-15" />
        <div className="relative mx-auto max-w-3xl px-4">
          <SectionTitle center eyebrow="أسئلة شائعة" title="عندك سؤال؟" action={<WatchVideo text="عندك سؤال؟" label="شرح الأسئلة الشائعة" />} />
          <Reveal className="mt-10">
            <Accordion type="single" collapsible className="space-y-3">
              {faqs.map((f, i) => (
                <AccordionItem key={f.q} value={`f${i}`} className="rounded-2xl border border-border bg-card px-5 shadow-soft">
                  <AccordionTrigger className="text-right text-lg font-semibold text-primary hover:no-underline">{f.q}</AccordionTrigger>
                  <AccordionContent className="text-base text-muted-foreground">{f.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>
      </section>
    </>
  );
}

/** The page's small blue «شاهد الفيديو ▶» button: plays the video the admin linked to this title. */
function WatchVideo({ text, label, extraKeys }: { text: string; label?: string; extraKeys?: string[] }) {
  return <SignSlotButton variant="play" text={text} label={label ?? `شرح «${text}»`} extraKeys={extraKeys ?? []} />;
}
