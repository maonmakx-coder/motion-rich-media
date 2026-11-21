import { Video } from "lucide-react";
import type { IconTutorialTarget } from "@/lib/icon-tutorials";
import { toolIcons } from "@/lib/icon-tutorial-icons";
import { cn } from "@/lib/utils";

type Props = { target: Pick<IconTutorialTarget, "id" | "group" | "label">; linked: boolean };

/**
 * One tile for every tool, the same background, corners and size: the tool's icon in the primary
 * colour (like the section's video icon), with a small video mark when a video is linked to it.
 */
export function IconTutorialToolIcon({ target, linked }: Props) {
  const icons = toolIcons(target);
  return (
    <span className="relative grid size-16 shrink-0 place-items-center rounded-lg border border-primary/15 bg-primary/10 text-primary" data-tool-icon={target.id}>
      <span className="flex items-center gap-0.5" aria-hidden="true">
        {icons.map((Icon, index) => <Icon key={index} className={cn(icons.length > 1 ? "size-6" : "size-7")} strokeWidth={2} />)}
      </span>
      {linked && (
        <span className="absolute -bottom-1 -left-1 grid size-6 place-items-center rounded-full border-2 border-background bg-success text-white" title="فيديو مربوط">
          <Video className="size-3" aria-hidden="true" />
        </span>
      )}
      <span className="sr-only">{linked ? `أيقونة ${target.label} — فيديو مربوط` : `أيقونة ${target.label}`}</span>
    </span>
  );
}
