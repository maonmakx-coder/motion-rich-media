import { memo, useEffect, useRef, useState } from "react";
import { Copy, Eraser, Mic, MicOff, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLiveTranscription } from "@/hooks/use-live-transcription";

/** The speech-to-text controls and live text area for the deaf-support tools card. */
export const LiveTranscriber = memo(function LiveTranscriber() {
  const { supported, status, finalText, interimText, error, start, stop, clear } = useLiveTranscription("ar-EG");
  const outputRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const active = status === "listening" || status === "starting";
  const hasText = Boolean(finalText || interimText);

  // Follow the newest words, unless the person scrolled up to read earlier text.
  const followRef = useRef(true);
  useEffect(() => {
    const output = outputRef.current;
    if (output && followRef.current) output.scrollTop = output.scrollHeight;
  }, [finalText, interimText]);

  if (!supported) {
    return <p className="mt-6 rounded-xl bg-primary-foreground/10 p-3 text-sm">هذه الميزة تعمل على متصفح Chrome أو Edge أو Safari.</p>;
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button variant={active ? "glass" : "gold"} size="lg" className="rounded-full" onClick={active ? stop : start}>
          {active ? (
            <>
              <MicOff /> إيقاف الاستماع
            </>
          ) : status === "paused" && hasText ? (
            <>
              <Play /> استكمال الاستماع
            </>
          ) : (
            <>
              <Mic /> ابدأ الاستماع
            </>
          )}
        </Button>
        {hasText && !active && (
          <>
            <Button
              variant="glass"
              size="lg"
              className="rounded-full"
              onClick={() => {
                void navigator.clipboard?.writeText(`${finalText} ${interimText}`.trim()).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              <Copy /> {copied ? "تم النسخ" : "نسخ النص"}
            </Button>
            <Button variant="glass" size="lg" className="rounded-full" onClick={clear}>
              <Eraser /> مسح
            </Button>
          </>
        )}
      </div>
      <p className="mt-3 min-h-5 text-sm text-primary-foreground/80" role="status">
        {error ||
          (status === "starting"
            ? "جارٍ تشغيل الميكروفون..."
            : status === "listening"
              ? "يستمع الآن — يستمر الاستماع حتى تضغط «إيقاف الاستماع»، حتى لو توقفت عن الكلام قليلًا"
              : status === "paused"
                ? "تم إيقاف الاستماع — النص محفوظ"
                : "")}
      </p>
      <div
        ref={outputRef}
        onScroll={(event) => {
          const output = event.currentTarget;
          followRef.current = output.scrollHeight - output.scrollTop - output.clientHeight < 40;
        }}
        className="mt-2 max-h-72 min-h-28 overflow-y-auto rounded-2xl bg-primary-foreground/10 p-4 text-lg leading-relaxed"
        aria-live="polite"
        lang="ar"
      >
        {hasText ? (
          <>
            <span>{finalText}</span>
            {interimText && <span className="text-primary-foreground/60">{finalText ? " " : ""}{interimText}</span>}
          </>
        ) : (
          <span className="text-primary-foreground/50">سيظهر النص هنا...</span>
        )}
        {active && <span className="mr-1 inline-block h-5 w-1 animate-pulse bg-gold align-middle" />}
      </div>
    </>
  );
});
