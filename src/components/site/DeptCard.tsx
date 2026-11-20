import { Link } from "@tanstack/react-router";
import { ArrowLeft, Ear } from "lucide-react";
import type { Department } from "@/lib/site-data";
import { pageVideoKey, targetVideoKey } from "@/lib/sign-pages";
import { TiltCard } from "./Reveal";
import { SignSlotButton } from "./SignSlotButton";

export function DeptCard({ d }: { d: Department }) {
  return (
    <TiltCard className="relative h-full">
      <Link
        to="/departments/$slug"
        params={{ slug: d.slug }}
        className="group relative block h-[420px] overflow-hidden rounded-3xl shadow-soft transition-shadow duration-500 hover:shadow-lift"
      >
        <img src={d.image} alt={d.name} loading="lazy" width={1280} height={896} className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-110" />
        <div className="absolute inset-0 bg-card-overlay" />
        {d.deafFriendly && (
          <span className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-gold px-3 py-1 text-xs font-bold text-gold-foreground shadow-gold">
            <Ear className="size-3.5" /> يستقبل الصم وضعاف السمع
          </span>
        )}
        <div className="absolute inset-x-0 bottom-0 p-6 text-primary-foreground">
          <h3 className="text-2xl font-bold">{d.name}</h3>
          <p className="mt-2 line-clamp-2 text-sm text-primary-foreground/80 transition-all duration-500 group-hover:line-clamp-none">{d.short}</p>
          <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-gold">
            استكشف القسم <ArrowLeft className="size-4 transition-transform duration-300 group-hover:-translate-x-2" />
          </span>
        </div>
      </Link>
      {/* The department's own sign-language video (beside the card link, not inside it). */}
      <SignSlotButton
        text={d.name}
        label={`شرح قسم ${d.name}`}
        extraKeys={[targetVideoKey("/departments", d.name), pageVideoKey(`/departments/${d.slug}`)]}
        className="absolute left-4 top-4 z-10"
      />
    </TiltCard>
  );
}
