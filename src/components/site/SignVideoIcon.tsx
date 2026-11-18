import { Hand, Play } from "lucide-react";
import { cn } from "@/lib/utils";

/** "Videos translated into sign language": a signing hand with a small play badge. */
export function SignVideoIcon({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-grid size-4 shrink-0 place-items-center", className)} aria-hidden="true">
      <Hand className="size-full" strokeWidth={2.2} />
      <span className="absolute -bottom-1 -end-1.5 grid size-[62%] place-items-center rounded-full bg-ink text-gold ring-1 ring-gold">
        <Play className="size-[58%] translate-x-[8%] fill-current" strokeWidth={0} />
      </span>
    </span>
  );
}
