import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

// Placeholder emblem until the official college/university logos are provided.
export function Logo({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-gradient-gold shadow-gold">
        <span className="absolute inset-1 rounded-full border border-gold-foreground/25" />
        <GraduationCap className="size-6 text-gold-foreground" />
      </span>
      <span className="leading-tight">
        <span className={cn("block font-display text-lg font-bold", light ? "text-primary-foreground" : "text-primary")}>
          كلية التربية النوعية
        </span>
        <span className={cn("block text-xs", light ? "text-primary-foreground/75" : "text-muted-foreground")}>
          جامعة الإسكندرية
        </span>
      </span>
    </span>
  );
}
