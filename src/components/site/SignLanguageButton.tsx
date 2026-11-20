import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Hand, Play } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  /** What the video explains; read by screen readers as «لغة الإشارة: …». */
  label: string;
};

/**
 * The small «لغة الإشارة» button used everywhere on the site: a sign-language hand and a ▶ video
 * icon. One size and one look on every page, beside every element that has a sign-language video.
 */
export const SignLanguageButton = forwardRef<HTMLButtonElement, Props>(function SignLanguageButton({ label, className, type = "button", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      // Part of the sign-language tools: never offered as page content to link a video to.
      data-sign-language-ui=""
      aria-label={`لغة الإشارة: ${label}`}
      title={`لغة الإشارة — شاهد شرح «${label}» بالفيديو`}
      className={cn(
        "inline-flex h-7 w-12 shrink-0 items-center justify-center gap-0.5 rounded-full border-2 border-background bg-gold text-gold-foreground shadow-md ring-1 ring-gold/60 transition hover:scale-105 hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        className,
      )}
      {...rest}
    >
      <Hand className="size-4" aria-hidden="true" />
      <Play className="size-3 fill-current" aria-hidden="true" />
    </button>
  );
});

/** Size of the button above, for placing it beside page elements. */
export const SIGN_BUTTON_SIZE = { width: 48, height: 28 } as const;
