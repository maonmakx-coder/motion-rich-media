import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  /** What the video explains; read by screen readers as «لغة الإشارة: …». */
  label: string;
};

/**
 * The small blue «شاهد الترجمة الإشارية ▶» button used everywhere on the site, beside every title, text or
 * tool that has a sign-language video. One size and one look on every page.
 */
export const SignLanguageButton = forwardRef<HTMLButtonElement, Props>(function SignLanguageButton({ label, className, type = "button", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      // Part of the sign-language tools: never offered as page content to link a video to.
      data-sign-language-ui=""
      aria-label={`شاهد الترجمة الإشارية: ${label}`}
      title={`شاهد شرح «${label}» بلغة الإشارة`}
      className={cn(
        "relative inline-flex h-7 w-[9.5rem] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-gradient-sea text-xs font-bold leading-none text-white shadow-md ring-1 ring-white/40 transition after:absolute after:-inset-1.5 after:content-[''] hover:scale-105 hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        className,
      )}
      {...rest}
    >
      شاهد الترجمة الإشارية
      <Play className="size-3 fill-current" aria-hidden="true" />
    </button>
  );
});

/** Size of the button above, for placing it beside page elements. */
export const SIGN_BUTTON_SIZE = { width: 152, height: 28 } as const;
