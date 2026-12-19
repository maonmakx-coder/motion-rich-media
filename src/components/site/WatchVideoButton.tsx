import { SignSlotButton } from "@/components/site/SignSlotButton";

/**
 * The small blue «شاهد الترجمة الإشارية ▶» button beside a title or step: shown only when the admin has saved
 * a sign-language video for that title on this page («إدارة فيديوهات لغة الإشارة»), and plays that
 * video. No saved video → no button and no empty space.
 */
export function WatchVideo({ text, label, extraKeys }: { text: string; label?: string; extraKeys?: string[] }) {
  return <SignSlotButton variant="play" onlyWhenSaved text={text} label={label ?? `شرح «${text}»`} extraKeys={extraKeys ?? []} />;
}
