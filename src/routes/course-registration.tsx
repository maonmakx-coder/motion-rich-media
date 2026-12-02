import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { AlertCircle, BookOpenCheck, CalendarCheck, CheckCircle2, ClipboardCheck, KeyRound, LogIn, Printer, ListChecks, HelpCircle } from "lucide-react";
import heroImg from "@/assets/new-students.jpg";
import { Button } from "@/components/ui/button";
import { PageHero, SectionTitle } from "@/components/site/PageHero";
import { Reveal, Stagger, StaggerItem } from "@/components/site/Reveal";
import { SignSlotButton } from "@/components/site/SignSlotButton";
import { CourseRegistrationPanel } from "@/components/site/CourseRegistrationPanel";
import { college } from "@/lib/site-data";
import type { MouseEvent } from "react";

export const Route = createFileRoute("/course-registration")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "كيفية تسجيل المواد إلكترونيًا | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "شرح مبسّط خطوة بخطوة لتسجيل المواد الدراسية إلكترونيًا لطلاب كلية التربية النوعية، مع شرح بلغة الإشارة." },
      { property: "og:title", content: "كيفية تسجيل المواد إلكترونيًا – كلية التربية النوعية" },
      { property: "og:description", content: "خطوات واضحة لتسجيل موادك الدراسية إلكترونيًا." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CourseRegistrationPage,
});

// Each card is a real link: «بيانات الدخول» opens the student account (sign-in), the other two
// scroll to their sections on this page.
const before = [
  { icon: KeyRound, t: "بيانات الدخول", d: "اسم المستخدم وكلمة المرور الخاصة ببوابة الطالب بالجامعة.", to: "/student" as const, hash: undefined },
  { icon: CalendarCheck, t: "موعد التسجيل", d: "تأكد من فتح باب التسجيل حسب إعلان شؤون الطلاب.", to: undefined, hash: "registration-window" },
  { icon: ListChecks, t: "قائمة المواد", d: "اعرف مواد فرقتك وقسمك من الجدول الدراسي واللائحة.", to: undefined, hash: "course-list" },
];

const cardLinkClass =
  "group block h-full rounded-3xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";

/** Smooth in-page jump that also updates the address bar, so the section can be linked to. */
function scrollToSection(event: MouseEvent<HTMLAnchorElement>, id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  window.history.replaceState(null, "", `#${id}`);
}

const steps = [
  { icon: LogIn, t: "ادخل إلى بوابة الطالب", d: "افتح بوابة الطالب الإلكترونية للجامعة وسجّل الدخول ببياناتك." },
  { icon: BookOpenCheck, t: "افتح صفحة تسجيل المواد", d: "من القائمة اختر «تسجيل المقررات» أو «تسجيل المواد» للفصل الدراسي الحالي." },
  { icon: ListChecks, t: "اختر موادك", d: "حدّد المواد المطلوبة لفرقتك وقسمك، وانتبه للمواد الإجبارية والاختيارية." },
  { icon: ClipboardCheck, t: "راجع اختياراتك", d: "تأكد من أسماء المواد وعدد الساعات وعدم وجود تعارض في المواعيد." },
  { icon: CheckCircle2, t: "أكّد التسجيل", d: "اضغط زر الحفظ أو التأكيد، وانتظر رسالة نجاح التسجيل." },
  { icon: Printer, t: "احفظ الإيصال", d: "اطبع صفحة التسجيل أو احفظ صورة منها للرجوع إليها عند الحاجة." },
];

function CourseRegistrationPage() {
  return (
    <>
      <PageHero image={heroImg} eyebrow="خدمات الطلاب" title="كيفية تسجيل المواد إلكترونيًا" subtitle="خطوات بسيطة وواضحة لتسجيل موادك الدراسية من أي مكان." />

      <section className="mx-auto max-w-4xl px-4 pt-12">
        <Reveal>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-3xl border border-border bg-card p-6 shadow-soft">
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-primary">شرح الصفحة بلغة الإشارة</h2>
              <p className="mt-1 text-sm text-muted-foreground">اضغط الزر لمشاهدة فيديو يشرح خطوات تسجيل المواد.</p>
            </div>
            <SignSlotButton text="كيفية تسجيل المواد إلكترونيًا" label="شرح تسجيل المواد إلكترونيًا بلغة الإشارة" variant="watch" className="shrink-0" />
          </div>
        </Reveal>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16">
        <SectionTitle center eyebrow="قبل أن تبدأ" title="جهّز هذه الأشياء" />
        <Stagger className="mt-10 grid gap-6 md:grid-cols-3">
          {before.map((c) => {
            const card = (
              <motion.div whileHover={{ y: -8 }} whileTap={{ y: -2, scale: 0.98 }} className="h-full cursor-pointer rounded-3xl border border-border bg-card p-7 shadow-soft transition-shadow duration-300 group-hover:shadow-lift group-active:shadow-lift">
                <c.icon className="size-10 text-terracotta" />
                <h3 className="mt-4 text-xl font-bold text-primary">{c.t}</h3>
                <p className="mt-2 text-muted-foreground">{c.d}</p>
              </motion.div>
            );
            return (
              <StaggerItem key={c.t} className="h-full">
                {c.to ? (
                  <Link to={c.to} className={cardLinkClass} data-card={c.t}>{card}</Link>
                ) : (
                  <a href={`#${c.hash}`} onClick={(event) => scrollToSection(event, c.hash!)} className={cardLinkClass} data-card={c.t}>{card}</a>
                )}
              </StaggerItem>
            );
          })}
        </Stagger>
      </section>

      <CourseRegistrationPanel />

      <section className="bg-secondary py-20">
        <div className="mx-auto max-w-4xl px-4">
          <SectionTitle center eyebrow="خطوة بخطوة" title="خطوات تسجيل المواد" />
          <div className="relative mt-14">
            <div className="absolute right-7 top-0 h-full w-1 rounded-full bg-gradient-gold" />
            <div className="space-y-8">
              {steps.map((s, i) => (
                <Reveal key={s.t} from="left">
                  <div className="relative flex gap-4 sm:gap-6">
                    <span className="relative z-10 grid size-15 shrink-0 place-items-center rounded-2xl bg-gradient-sea text-primary-foreground shadow-lift">
                      <s.icon className="size-7" />
                    </span>
                    <div className="min-w-0 flex-1 rounded-3xl bg-card p-6 shadow-soft">
                      <span className="text-sm font-bold text-terracotta">الخطوة {(i + 1).toLocaleString("ar-EG")}</span>
                      <h3 className="mt-1 text-xl font-bold text-primary">{s.t}</h3>
                      <p className="mt-2 text-muted-foreground">{s.d}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-16">
        <Reveal>
          <div className="rounded-3xl border border-border bg-card p-7 shadow-soft">
            <div className="flex items-center gap-3">
              <AlertCircle className="size-8 shrink-0 text-gold" />
              <h3 className="text-xl font-bold text-primary">ملاحظات مهمة</h3>
            </div>
            <ul className="mt-4 list-disc space-y-2 pe-2 ps-6 text-muted-foreground">
              <li>أسماء القوائم والمواعيد قد تختلف كل عام؛ المرجع النهائي هو إعلان شؤون الطلاب الرسمي (بانتظار اعتماد الكلية لتفاصيل هذا العام).</li>
              <li>لا تشارك كلمة المرور مع أي شخص.</li>
              <li>إذا ظهرت مشكلة أثناء التسجيل، تواصل مع شؤون الطلاب قبل انتهاء الموعد.</li>
            </ul>
          </div>
        </Reveal>
        <Reveal className="mt-8">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-3xl bg-gradient-sea p-6 text-primary-foreground shadow-soft sm:flex">
            <HelpCircle className="size-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-bold">تحتاج مساعدة؟</h3>
              <p className="text-sm opacity-90">اتصل بالكلية على {college.phone} أو راسلنا على {college.email}</p>
            </div>
            <Button asChild variant="secondary" className="col-span-2 rounded-full"><Link to="/guide">دليل الطالب الجديد</Link></Button>
          </div>
        </Reveal>
      </section>
    </>
  );
}
