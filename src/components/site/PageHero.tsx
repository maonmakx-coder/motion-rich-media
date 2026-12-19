import { motion, useScroll, useTransform } from "motion/react";
import { useRef, type ReactNode } from "react";
import { SplitWords } from "./Reveal";

export function PageHero({ image, eyebrow, title, subtitle, titleAction, children }: { image: string; eyebrow: string; title: string; subtitle?: string; /** Shown beside the page title (e.g. a «شاهد الترجمة الإشارية» button). */ titleAction?: ReactNode; children?: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "30%"]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  return (
    <section ref={ref} className="relative flex min-h-[62vh] items-end overflow-hidden">
      <motion.div style={{ y }} className="absolute inset-0">
        <img src={image} alt="" className="h-full w-full object-cover animate-kenburns" />
      </motion.div>
      <div className="absolute inset-0 bg-gradient-hero" />
      <div className="pattern-arabesque absolute inset-0 opacity-30" />
      <motion.div style={{ opacity }} className="relative mx-auto w-full max-w-7xl px-4 pb-16 pt-32 text-primary-foreground">
        <motion.span
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="inline-block rounded-full bg-gradient-gold px-4 py-1 text-sm font-semibold text-gold-foreground shadow-gold"
        >
          {eyebrow}
        </motion.span>
        {titleAction ? (
          <div className="mt-5 flex max-w-4xl flex-wrap items-center gap-x-5 gap-y-3">
            <h1 className="text-4xl font-bold md:text-6xl">
              <SplitWords text={title} delay={0.15} />
            </h1>
            {titleAction}
          </div>
        ) : (
          <h1 className="mt-5 max-w-4xl text-4xl font-bold md:text-6xl">
            <SplitWords text={title} delay={0.15} />
          </h1>
        )}
        {subtitle && (
          <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mt-5 max-w-2xl text-lg text-primary-foreground/85">
            {subtitle}
          </motion.p>
        )}
        {children}
      </motion.div>
    </section>
  );
}

export function SectionTitle({ eyebrow, title, subtitle, center = false, action }: { eyebrow: string; title: string; subtitle?: string; center?: boolean; /** Shown beside the title (e.g. a «شاهد الترجمة الإشارية» button). */ action?: ReactNode }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <motion.span
        initial={{ opacity: 0, x: 30 }}
        whileInView={{ opacity: 1, x: 0 }}
        viewport={{ once: true }}
        className="inline-flex items-center gap-2 text-sm font-semibold text-terracotta"
      >
        <span className="h-0.5 w-8 rounded-full bg-gold" /> {eyebrow}
      </motion.span>
      {action ? (
        <div className={`mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 ${center ? "justify-center" : ""}`}>
          <motion.h2
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1, duration: 0.7 }}
            className="text-3xl font-bold text-primary md:text-5xl"
          >
            {title}
          </motion.h2>
          {action}
        </div>
      ) : (
        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1, duration: 0.7 }}
          className="mt-3 text-3xl font-bold text-primary md:text-5xl"
        >
          {title}
        </motion.h2>
      )}
      {subtitle && (
        <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.25 }} className="mt-4 text-muted-foreground">
          {subtitle}
        </motion.p>
      )}
    </div>
  );
}
