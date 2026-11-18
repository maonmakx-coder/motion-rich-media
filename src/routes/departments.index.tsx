import { createFileRoute } from "@tanstack/react-router";
import heroImg from "@/assets/dept-art.jpg";
import { DeptCard } from "@/components/site/DeptCard";
import { PageHero } from "@/components/site/PageHero";
import { Stagger, StaggerItem } from "@/components/site/Reveal";
import { departments } from "@/lib/site-data";

export const Route = createFileRoute("/departments/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "الأقسام العلمية | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "تعرّف على أقسام الكلية: تكنولوجيا التعليم، التربية الفنية، التربية الموسيقية، الاقتصاد المنزلي، والعلوم التربوية والنفسية." },
      { property: "og:title", content: "الأقسام العلمية – كلية التربية النوعية" },
      { property: "og:description", content: "خمسة أقسام تجمع بين الفن والعلم والتكنولوجيا." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DepartmentsPage,
});

function DepartmentsPage() {
  return (
    <>
      <PageHero image={heroImg} eyebrow="الأقسام العلمية" title="أقسام تصنع المبدعين" subtitle="اختر القسم الذي يناسب موهبتك وطموحك، واطّلع على المواد ومجالات العمل وشروط الالتحاق." />
      <section className="mx-auto max-w-7xl px-4 py-20">
        <Stagger className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {departments.map((d) => (
            <StaggerItem key={d.slug}>
              <DeptCard d={d} />
            </StaggerItem>
          ))}
        </Stagger>
      </section>
    </>
  );
}
