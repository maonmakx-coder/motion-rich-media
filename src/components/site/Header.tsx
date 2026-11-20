import { Link, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion, useScroll, useMotionValueEvent } from "motion/react";
import { Contrast, Mail, Menu, Minus, Moon, Pause, Phone, Plus, Search, Sun, X } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { college } from "@/lib/site-data";
import { Logo } from "./Logo";
import { SearchDialog } from "./SearchDialog";
import { useA11y } from "./a11y";
import { IconTutorialButton } from "./IconTutorialButton";
import { NotificationBell } from "./NotificationBell";

export const navItems = [
  { to: "/", label: "الرئيسية" },
  { to: "/departments", label: "الأقسام" },
  { to: "/guide", label: "دليل الطالب الجديد" },
  { to: "/deaf-support", label: "الصم وضعاف السمع" },
  { to: "/schedules", label: "الجداول" },
  { to: "/library", label: "المكتبة" },
  { to: "/news", label: "الأخبار" },
  { to: "/gallery", label: "معرض الصور" },
  { to: "/student", label: "حساب الطالب" },
] as const;

export function Header() {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const a11y = useA11y();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useMotionValueEvent(scrollY, "change", (v) => setScrolled(v > 40));
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const solid = scrolled || pathname !== "/";

  return (
    <>
      <div className="relative z-50 bg-ink text-ink-foreground">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs">
          <div className="flex items-center gap-4 opacity-90">
            <a href={`tel:${college.phone.replace(/\s/g, "")}`} className="flex items-center gap-1 hover:text-gold">
              <Phone className="size-3.5" /> <span dir="ltr">{college.phone}</span>
            </a>
            <a href={`mailto:${college.email}`} className="hidden items-center gap-1 hover:text-gold sm:flex">
              <Mail className="size-3.5" /> {college.email}
            </a>
          </div>
          <div className="flex items-center gap-1" role="toolbar" aria-label="أدوات تسهيل القراءة">
            <span className="hidden opacity-75 md:inline">تسهيل القراءة:</span>
            <div className="flex items-center gap-0.5">
              <button aria-label="تكبير الخط" onClick={() => a11y.setScale(a11y.scale + 0.1)} className="grid size-7 place-items-center rounded-md hover:bg-ink-foreground/10">
                <Plus className="size-3.5" />
              </button>
              <IconTutorialButton tutorialId="accessibility.font-increase" label="تكبير حجم الخط" className="grid size-5 place-items-center rounded-md text-ink-foreground/70 hover:bg-ink-foreground/10" />
            </div>
            <div className="flex items-center gap-0.5">
              <button aria-label="تصغير الخط" onClick={() => a11y.setScale(a11y.scale - 0.1)} className="grid size-7 place-items-center rounded-md hover:bg-ink-foreground/10">
                <Minus className="size-3.5" />
              </button>
              <IconTutorialButton tutorialId="accessibility.font-decrease" label="تصغير حجم الخط" className="grid size-5 place-items-center rounded-md text-ink-foreground/70 hover:bg-ink-foreground/10" />
            </div>
            <div className="flex items-center gap-0.5">
              <button aria-pressed={a11y.contrast} aria-label="التباين العالي" onClick={a11y.toggleContrast} className={cn("flex h-7 items-center gap-1 rounded-md px-2 hover:bg-ink-foreground/10", a11y.contrast && "bg-gold text-gold-foreground")}>
                <Contrast className="size-3.5" /> <span className="hidden sm:inline">تباين</span>
              </button>
              <IconTutorialButton tutorialId="accessibility.high-contrast" label="التباين العالي" className="grid size-5 place-items-center rounded-md text-ink-foreground/70 hover:bg-ink-foreground/10" />
            </div>
            <div className="flex items-center gap-0.5">
              <button aria-pressed={a11y.dark} aria-label={a11y.dark ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"} onClick={a11y.toggleDark} className="flex h-7 items-center gap-1 rounded-md px-2 hover:bg-ink-foreground/10">
                {a11y.dark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />} <span className="hidden sm:inline">{a11y.dark ? "فاتح" : "داكن"}</span>
              </button>
              <IconTutorialButton tutorialId="accessibility.theme" label="الوضع الفاتح والداكن" className="grid size-5 place-items-center rounded-md text-ink-foreground/70 hover:bg-ink-foreground/10" />
            </div>
            <div className="flex items-center gap-0.5">
              <button aria-pressed={a11y.calm} aria-label="إيقاف الحركة" onClick={a11y.toggleCalm} className={cn("flex h-7 items-center gap-1 rounded-md px-2 hover:bg-ink-foreground/10", a11y.calm && "bg-gold text-gold-foreground")}>
                <Pause className="size-3.5" /> <span className="hidden sm:inline">إيقاف الحركة</span>
              </button>
              <IconTutorialButton tutorialId="accessibility.reduce-motion" label="إيقاف الحركة" className="grid size-5 place-items-center rounded-md text-ink-foreground/70 hover:bg-ink-foreground/10" />
            </div>
          </div>
        </div>
      </div>

      <motion.header
        initial={{ y: -80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "sticky top-0 z-40 transition-all duration-500",
          solid ? "border-b border-border/60 bg-background/85 shadow-soft backdrop-blur-xl" : "bg-transparent",
          pathname === "/" && !scrolled && "-mb-[76px]",
        )}
      >
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4">
          <Link to="/" aria-label="الصفحة الرئيسية">
            <Logo light={!solid} />
          </Link>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="القائمة الرئيسية">
            {navItems.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                activeOptions={{ exact: n.to === "/" }}
                className={cn(
                  "group relative rounded-full px-3 py-2 text-sm font-medium transition-colors",
                  solid ? "text-foreground hover:text-primary" : "text-primary-foreground/90 hover:text-primary-foreground",
                )}
                activeProps={{ className: "!text-gold" }}
              >
                {n.label}
                <span className="absolute inset-x-3 -bottom-0.5 h-0.5 origin-right scale-x-0 rounded-full bg-gold transition-transform duration-300 group-hover:origin-left group-hover:scale-x-100" />
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1 sm:gap-2">
            <div className="flex items-center gap-0.5 sm:gap-1">
              <NotificationBell solid={solid} />
              <button
                onClick={() => setSearch(true)}
                aria-label="بحث في الموقع"
                className={cn(
                  "flex h-10 items-center gap-2 rounded-full border px-3 text-sm transition-all hover:scale-105 sm:px-4",
                  solid ? "border-border bg-card text-muted-foreground" : "border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground backdrop-blur",
                )}
              >
                <Search className="size-4" /> <span className="hidden sm:inline">بحث</span>
              </button>
              <IconTutorialButton tutorialId="header.search" label="البحث في الموقع" className={cn("grid size-7 place-items-center rounded-full sm:size-8", solid ? "text-muted-foreground hover:bg-muted" : "text-primary-foreground hover:bg-primary-foreground/10")} />
            </div>
            <div className="flex items-center gap-0.5 lg:hidden">
              <button
                onClick={() => setOpen((o) => !o)}
                aria-label="القائمة"
                className={cn("grid size-10 place-items-center rounded-full", solid ? "bg-primary text-primary-foreground" : "bg-primary-foreground/15 text-primary-foreground")}
              >
                {open ? <X className="size-5" /> : <Menu className="size-5" />}
              </button>
              <IconTutorialButton tutorialId="header.mobile-menu" label="القائمة الرئيسية على الهاتف" className={cn("grid size-7 place-items-center rounded-full", solid ? "text-muted-foreground hover:bg-muted" : "text-primary-foreground hover:bg-primary-foreground/10")} />
            </div>
          </div>
        </div>
        <AnimatePresence>
          {open && (
            <motion.nav
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-border bg-background lg:hidden"
            >
              <div className="flex flex-col p-4">
                {navItems.map((n, i) => (
                  <motion.div key={n.to} initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.05 }}>
                    <Link to={n.to} className="block rounded-xl px-4 py-3 font-medium hover:bg-secondary" activeProps={{ className: "bg-secondary text-primary" }} activeOptions={{ exact: n.to === "/" }}>
                      {n.label}
                    </Link>
                  </motion.div>
                ))}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </motion.header>
      <SearchDialog open={search} onOpenChange={setSearch} />
    </>
  );
}
