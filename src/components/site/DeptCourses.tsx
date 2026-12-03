import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { years } from "@/lib/site-data";
import { COURSE_COLUMNS, normalizeCourse, registrationDb, formatHours, type Course, type RawCourse } from "@/lib/course-registration";

/** Study subjects for one department, from the admin-managed course catalogue, grouped by year. */
export function DeptCourses({ slug }: { slug: string }) {
  const [courses, setCourses] = useState<Course[] | null>(null);
  useEffect(() => {
    let alive = true;
    registrationDb.from("course_catalog").select(COURSE_COLUMNS).eq("dept_slug", slug).order("year_index").order("sort_order")
      .then(({ data }) => { if (alive) setCourses(((data ?? []) as RawCourse[]).map(normalizeCourse)); });
    return () => { alive = false; };
  }, [slug]);

  const groups = years.map((y, i) => ({ y, list: (courses ?? []).filter((c) => c.year_index === i) })).filter((g) => g.list.length);

  return (
    <div className="rounded-3xl border border-border bg-card p-6 shadow-soft md:p-8">
      <h2 className="mb-5 flex items-center gap-3 text-2xl font-bold text-primary">
        <span className="grid size-11 place-items-center rounded-2xl bg-gradient-gold text-primary"><BookOpen className="size-5" /></span>
        المواد الدراسية
      </h2>
      {courses === null ? (
        <p className="text-muted-foreground">جارٍ تحميل المواد…</p>
      ) : groups.length === 0 ? (
        <p className="text-muted-foreground">ستُضاف مواد هذا القسم من لوحة الإدارة قريباً.</p>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <div key={g.y}>
              <h3 className="mb-3 font-bold text-terracotta">{g.y}</h3>
              <ul className="grid gap-3 sm:grid-cols-2">
                {g.list.map((c) => (
                  <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-secondary/50 p-3">
                    <span className="min-w-0 font-medium">{c.name}</span>
                    <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{formatHours(c.credit_hours)} ساعة</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
