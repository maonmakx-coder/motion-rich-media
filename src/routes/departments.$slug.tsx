import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { motion } from "motion/react";
import { BookOpen, Briefcase, CheckCircle2, ClipboardCheck, Ear, FileText, Info, Layers, Target, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHero, SectionTitle } from "@/components/site/PageHero";
import { Reveal, Stagger, StaggerItem } from "@/components/site/Reveal";
import { DeptCard } from "@/components/site/DeptCard";
import { SignSlotButton } from "@/components/site/SignSlotButton";
import { pageVideoKey } from "@/lib/sign-pages";
import { departments } from "@/lib/site-data";

export const Route = createFileRoute("/departments/$slug")({
  staticData: { sitemap: true },
  loader: ({ params }) => {
    const dept = departments.find((d) => d.slug === params.slug);
    if (!dept) throw notFound();
    return { dept };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `قسم ${loaderData.dept.name} | كلية التربية النوعية – جامعة الإسكندرية` },
          { name: "description", content: loaderData.dept.short },
          { property: "og:title", content: `قسم ${loaderData.dept.name}` },
          { property: "og:description", content: loaderData.dept.short },
          { property: "og:type", content: "article" },
          { name: "twitter:card", content: "summary_large_image" },
        ]
      : [{ title: "القسم غير موجود" }, { name: "robots", content: "noindex" }],
  }),
  notFoundComponent: () => (
    <div className="py-40 text-center">
      <h1 className="text-3xl font-bold text-primary">القسم غير موجود</h1>
      <Link to="/departments" className="mt-4 inline-block text-terracotta underline">عرض كل الأقسام</Link>
    </div>
  ),
  component: DeptPage,
});

function DeptPage() {
  const { dept } = Route.useLoaderData();
  const others = departments.filter((d) => d.slug !== dept.slug).slice(0, 3);
  return (
    <>
      <PageHero image={dept.image} eyebrow="قسم علمي" title={`قسم ${dept.name}`} subtitle={dept.short}>
        {dept.deafFriendly && (
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} className="mt-6 inline-flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-bold text-gold-foreground">
            <Ear className="size-4" /> يستقبل الطلاب الصم وضعاف السمع
          </motion.span>
        )}
      </PageHero>

      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-20 lg:grid-cols-3">
        <div className="space-y-10 lg:col-span-2">
          <Reveal>
            <Block icon={Info} title="نبذة عن القسم" deptName={dept.name} extraVideoKeys={[pageVideoKey(`/departments/${dept.slug}`)]}>
              <p className="text-lg text-muted-foreground">{dept.about}</p>
              {!dept.verified && (
                <p className="mt-4 rounded-xl border border-alert bg-alert/15 p-3 text-sm">
                  بعض بيانات هذا القسم في انتظار الاعتماد الرسمي من إدارة الكلية، وستُحدَّث فور توفرها.
                </p>
              )}
            </Block>
          </Reveal>
          <Reveal>
            <Block icon={Target} title="أهداف القسم" deptName={dept.name}>
              <ul className="space-y-3">
                {dept.goals.map((g) => (
                  <li key={g} className="flex gap-3"><CheckCircle2 className="mt-1 size-5 shrink-0 text-success" /> {g}</li>
                ))}
              </ul>
            </Block>
          </Reveal>
          <Reveal>
            <Block icon={BookOpen} title="من المواد الدراسية" deptName={dept.name}>
              <Stagger className="flex flex-wrap gap-2" gap={0.04}>
                {dept.courses.map((c) => (
                  <StaggerItem key={c}>
                    <span className="inline-block rounded-full border border-border bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground transition hover:-translate-y-1 hover:bg-gold hover:text-gold-foreground">{c}</span>
                  </StaggerItem>
                ))}
              </Stagger>
            </Block>
          </Reveal>
          <div className="grid gap-6 md:grid-cols-2">
            <Reveal from="right">
              <Block icon={Layers} title="طبيعة الدراسة" deptName={dept.name}><p className="text-muted-foreground">{dept.studyNature}</p></Block>
            </Reveal>
            <Reveal from="left">
              <Block icon={Briefcase} title="مجالات العمل" deptName={dept.name}>
                <ul className="space-y-2">{dept.careers.map((c) => <li key={c} className="flex gap-2"><span className="mt-2.5 size-2 shrink-0 rounded-full bg-gold" />{c}</li>)}</ul>
              </Block>
            </Reveal>
          </div>
        </div>

        <aside className="space-y-6">
          <Reveal from="left">
            <div className="sticky top-28 space-y-6">
              <div className="rounded-3xl bg-gradient-sea p-6 text-primary-foreground shadow-lift">
                <h3 className="flex items-center gap-2 text-xl font-bold"><ClipboardCheck className="text-gold" /> شروط الالتحاق</h3>
                <ul className="mt-4 space-y-3 text-sm text-primary-foreground/90">
                  {dept.admission.map((a) => <li key={a} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-gold" />{a}</li>)}
                </ul>
              </div>
              <div className="rounded-3xl border border-border bg-card p-6 shadow-soft">
                <h3 className="flex items-center gap-2 text-xl font-bold text-primary"><Users className="text-terracotta" /> أعضاء هيئة التدريس</h3>
                <p className="mt-3 text-sm text-muted-foreground">ستُضاف قائمة أعضاء هيئة التدريس من لوحة الإدارة.</p>
              </div>
              <div className="rounded-3xl border border-border bg-card p-6 shadow-soft">
                <h3 className="flex items-center gap-2 text-xl font-bold text-primary"><FileText className="text-terracotta" /> ملفات ومحاضرات القسم</h3>
                <Button asChild variant="gold" className="mt-4 w-full rounded-full"><Link to="/library">فتح المكتبة التعليمية</Link></Button>
              </div>
            </div>
          </Reveal>
        </aside>
      </section>

      <section className="bg-secondary py-20">
        <div className="mx-auto max-w-7xl px-4">
          <SectionTitle eyebrow="اكتشف أيضاً" title="أقسام أخرى" />
          <Stagger className="mt-10 grid gap-6 md:grid-cols-3">
            {others.map((d) => <StaggerItem key={d.slug}><DeptCard d={d} /></StaggerItem>)}
          </Stagger>
        </div>
      </section>
    </>
  );
}

/**
 * A section of the department page. Beside its title is the section's own small sign-language
 * video button: it plays the video the administrator linked to this title on this department's
 * page (key «sign:/departments/<slug>#<title>»), so every section of every department has its own video.
 */
function Block({ icon: Icon, title, deptName, extraVideoKeys, children }: { icon: typeof Info; title: string; deptName: string; extraVideoKeys?: string[]; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-border bg-card p-7 shadow-soft">
      <div className="mb-5 flex items-center gap-3">
        <h2 className="flex min-w-0 items-center gap-3 text-2xl font-bold text-primary">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-gold text-gold-foreground"><Icon className="size-5" /></span>
          {title}
        </h2>
        <SignSlotButton
          text={title}
          label={`${title} – قسم ${deptName}`}
          extraKeys={extraVideoKeys ?? []}
          // Larger invisible touch area around the small button, for phones.
          className="relative shrink-0 after:absolute after:-inset-2 after:content-['']"
        />
      </div>
      {children}
    </div>
  );
}
