import { useNavigate } from "@tanstack/react-router";
import { BookOpen, Building2, FileText, HelpCircle, Megaphone, Compass } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { departments, faqs, libraryItems, news } from "@/lib/site-data";

const pages = [
  { label: "الرئيسية", to: "/" },
  { label: "الأقسام العلمية", to: "/departments" },
  { label: "دليل الطالب الجديد", to: "/guide" },
  { label: "كيفية تسجيل المواد إلكترونيًا", to: "/course-registration" },
  { label: "الطلاب الصم وضعاف السمع", to: "/deaf-support" },
  { label: "الجداول الدراسية والامتحانات", to: "/schedules" },
  { label: "المكتبة التعليمية", to: "/library" },
  { label: "الأخبار والإعلانات", to: "/news" },
] as const;

export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const go = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="ابحث في الموقع: قسم، خبر، محاضرة، سؤال..." />
      <CommandList dir="rtl">
        <CommandEmpty>لا توجد نتائج مطابقة.</CommandEmpty>
        <CommandGroup heading="الصفحات">
          {pages.map((p) => (
            <CommandItem key={p.to} onSelect={() => go(() => navigate({ to: p.to }))}>
              <Compass /> {p.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="الأقسام">
          {departments.map((d) => (
            <CommandItem
              key={d.slug}
              value={`${d.name} ${d.short}`}
              onSelect={() => go(() => navigate({ to: "/departments/$slug", params: { slug: d.slug } }))}
            >
              <Building2 /> {d.name}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="الأخبار">
          {news.map((n) => (
            <CommandItem key={n.id} value={n.title} onSelect={() => go(() => navigate({ to: "/news", search: { newsId: undefined } }))}>
              <Megaphone /> {n.title}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="المكتبة">
          {libraryItems.map((l) => (
            <CommandItem key={l.id} value={`${l.title} ${l.dept}`} onSelect={() => go(() => navigate({ to: "/library" }))}>
              {l.type === "مرجع" ? <BookOpen /> : <FileText />} {l.title}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="الأسئلة الشائعة">
          {faqs.map((f) => (
            <CommandItem key={f.q} value={f.q} onSelect={() => go(() => navigate({ to: "/guide" }))}>
              <HelpCircle /> {f.q}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
