import { cn } from "@/lib/utils";
import collegeLogo from "@/assets/college-logo.png.asset.json";

// Official college emblem supplied by the college (lighthouse shield).
export function Logo({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <img
        src={collegeLogo.url}
        alt="شعار كلية التربية النوعية"
        width={40}
        height={55}
        data-keep-original
        className="h-14 w-auto shrink-0 drop-shadow-md"
      />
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
