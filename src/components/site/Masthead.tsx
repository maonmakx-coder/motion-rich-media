import { motion } from "motion/react";
import { GraduationCap } from "lucide-react";
import buildingPhoto from "@/assets/hero-campus.jpg";

// College identity strip. The building photo and emblem are temporary
// until the college sends its real building photo and official logo.
export function Masthead() {
  return (
    <div className="relative z-30 overflow-hidden border-b border-border/70 bg-card">
      <div className="pattern-arabesque pointer-events-none absolute inset-0 opacity-[0.07]" />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-gold/10 to-transparent" />
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="relative mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:gap-5 sm:py-4"
      >
        {/* Building photo */}
        <figure className="group relative hidden h-20 w-32 shrink-0 overflow-hidden rounded-xl border-2 border-gold/70 shadow-soft sm:block md:h-24 md:w-40">
          <img
            src={buildingPhoto}
            alt="مبنى كلية التربية النوعية – جامعة الإسكندرية"
            className="size-full object-cover transition-transform duration-[1.5s] group-hover:scale-110"
            loading="eager"
          />
          <span className="absolute inset-0 bg-gradient-to-t from-ink/40 to-transparent" />
        </figure>

        {/* Emblem */}
        <motion.span
          initial={{ scale: 0.6, rotate: -20, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ delay: 0.2, type: "spring", stiffness: 180, damping: 14 }}
          className="relative grid size-14 shrink-0 place-items-center rounded-full bg-gradient-gold shadow-gold md:size-20"
          aria-label="شعار الكلية"
          role="img"
        >
          <span className="absolute inset-1.5 rounded-full border-2 border-gold-foreground/25" />
          <span className="absolute inset-3 rounded-full border border-gold-foreground/15" />
          <GraduationCap className="size-7 text-gold-foreground md:size-10" />
        </motion.span>

        {/* Gold divider */}
        <span className="hidden h-16 w-0.5 shrink-0 rounded-full bg-gradient-gold md:block" />

        {/* Names */}
        <div className="min-w-0 flex-1">
          <p className="font-display text-base font-bold leading-snug text-primary sm:text-xl md:text-2xl">
            كلية التربية النوعية <span className="text-gold">–</span> جامعة الإسكندرية
          </p>
          <p dir="ltr" lang="en" className="mt-0.5 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground sm:text-xs md:text-sm">
            Faculty of Specific Education – Alexandria University
          </p>
          <p className="mt-2 inline-flex flex-wrap items-center gap-x-2 rounded-2xl sm:rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-medium text-foreground md:text-sm">
            <span className="size-1.5 rounded-full bg-gold" />
            قسم تكنولوجيا التعليم
            <span className="text-gold">–</span>
            <span dir="ltr" lang="en">Educational Technology</span>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
