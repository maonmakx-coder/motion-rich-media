import { memo, useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Copy, Eraser, Mic, MicOff, Play, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SPEECH_LANGUAGES, useLiveTranscription, type SpeechLanguage } from "@/hooks/use-live-transcription";
import { saveMessageDraft } from "@/lib/message-draft";
import { mergeTranscript } from "@/lib/transcript";
import { cn } from "@/lib/utils";

/** The speech-to-text controls and live text area for the deaf-support tools card. */
export const LiveTranscriber = memo(function LiveTranscriber() {
  const [language, setLanguage] = useState<SpeechLanguage>("ar-EG");
  const { supported, status, finalText, interimText, error, start, pause, stopAndGetText, clear } = useLiveTranscription(language);
  const navigate = useNavigate();
  const outputRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const active = status === "listening" || status === "starting";
  const hasText = Boolean(finalText || interimText);
  const fullText = mergeTranscript(finalText, interimText);

  // Follow the newest words.
  useEffect(() => {
    const output = outputRef.current;
    if (output) output.scrollTop = output.scrollHeight;
  }, [finalText, interimText]);

  async function stopAndSend() {
    setSending(true);
    setNotice("");
    const text = (await stopAndGetText()).trim();
    if (!text) {
      setSending(false);
      setNotice("لا يوجد نص لإرساله بعد.");
      return;
    }
    if (!saveMessageDraft(text)) {
      setSending(false);
      setNotice("تعذر نقل النص. انسخه ثم الصقه في رسالتك.");
      return;
    }
    // The student portal opens the message form with this text in it.
    void navigate({ to: "/student" });
  }

  if (!supported) {
    return <p className="mt-6 rounded-xl bg-primary-foreground/10 p-3 text-sm">هذه الميزة تعمل على متصفح Chrome أو Edge أو Safari.</p>;
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-2 text-sm" role="radiogroup" aria-label="لغة التحدث">
        <span className="text-primary-foreground/80">لغة التحدث:</span>
        {SPEECH_LANGUAGES.map((option) => (
          <button
            key={option.code}
            type="button"
            role="radio"
            aria-checked={language === option.code}
            disabled={active || sending}
            onClick={() => setLanguage(option.code)}
            className={cn(
              "rounded-full border px-3 py-1 font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
              language === option.code
                ? "border-gold bg-gold text-gold-foreground"
                : "border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant={active ? "glass" : "gold"} size="lg" className="rounded-full" disabled={sending} onClick={active ? pause : start}>
          {active ? (
            <>
              <MicOff /> إيقاف مؤقت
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
        {hasText && (
          <Button variant={active ? "gold" : "glass"} size="lg" className="rounded-full" disabled={sending} onClick={() => void stopAndSend()}>
            <Send /> {sending ? "جارٍ الإرسال..." : active ? "إيقاف وإرسال النص" : "إرسال النص"}
          </Button>
        )}
        {hasText && !active && (
          <>
            <Button
              variant="glass"
              size="lg"
              className="rounded-full"
              onClick={() => {
                void navigator.clipboard?.writeText(fullText).then(() => {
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
          notice ||
          (status === "starting"
            ? "جارٍ تشغيل الميكروفون..."
            : status === "listening"
              ? "يستمع الآن — تحدّث بشكل طبيعي"
              : status === "paused"
                ? "متوقف مؤقتًا"
                : "")}
      </p>
      <div
        ref={outputRef}
        className="mt-2 max-h-72 min-h-28 overflow-y-auto rounded-2xl bg-primary-foreground/10 p-4 text-lg leading-relaxed"
        aria-live="polite"
        lang="ar"
        dir="rtl"
      >
        {hasText ? (
          <>
            <span>{finalText}</span>
            {interimText && <span className="text-primary-foreground/60">{finalText ? ` ${interimText}` : interimText}</span>}
          </>
        ) : (
          <span className="text-primary-foreground/50">سيظهر النص هنا...</span>
        )}
        {active && <span className="mr-1 inline-block h-5 w-1 animate-pulse bg-gold align-middle" />}
      </div>
      {hasText && <p className="mt-2 text-xs text-primary-foreground/70">«إرسال النص» يفتح نموذج الرسائل في بوابة الطالب وفيه نصك جاهز لإرساله إلى إدارة الكلية.</p>}
    </>
  );
});
