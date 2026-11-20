import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Copy, Eraser, Mic, MicOff, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TRANSCRIPT_STORAGE_KEY, useLiveTranscription } from "@/hooks/use-live-transcription";
import { appendSpokenText } from "@/lib/transcript";

function readSaved() {
  try {
    return window.sessionStorage.getItem(TRANSCRIPT_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function save(text: string) {
  try {
    if (text) window.sessionStorage.setItem(TRANSCRIPT_STORAGE_KEY, text);
    else window.sessionStorage.removeItem(TRANSCRIPT_STORAGE_KEY);
  } catch {
    /* storage unavailable: the text stays on screen */
  }
}

/**
 * Speech-to-text and typing in one text box, at the same time. Everything spoken is added to the
 * end of the box (on a new line after typed text), the person can type or edit anywhere at any
 * moment, and nothing spoken or typed is replaced or removed.
 */
export const LiveTranscriber = memo(function LiveTranscriber() {
  const { supported, status, finalText, interimText, error, start, stop, clear } = useLiveTranscription("ar-EG");
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const textRef = useRef(""); // the box's latest value, for effects
  const appliedRef = useRef(""); // spoken words already placed in the box
  const afterSpokenRef = useRef<string | null>(null); // the box right after the last spoken words
  const keepSelectionRef = useRef<[number, number] | null>(null);
  const followRef = useRef(true);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const active = status === "listening" || status === "starting";

  const update = (next: string) => {
    textRef.current = next;
    setText(next);
    save(next);
  };

  // The text of this tab survives a reload.
  useEffect(() => {
    const saved = readSaved();
    if (saved) {
      textRef.current = saved;
      setText(saved);
    }
  }, []);

  // New confirmed spoken words are added to the box; what was typed stays as it is.
  useEffect(() => {
    const applied = appliedRef.current;
    appliedRef.current = finalText;
    if (!finalText) return;
    let added = finalText.startsWith(applied) ? finalText.slice(applied.length) : "";
    if (!finalText.startsWith(applied)) {
      // The recogniser corrected its last words: add only the part that is new.
      let same = 0;
      while (same < applied.length && applied[same] === finalText[same]) same++;
      added = finalText.slice(same);
    }
    if (!added.trim()) return;
    const area = areaRef.current;
    if (area && document.activeElement === area) keepSelectionRef.current = [area.selectionStart, area.selectionEnd];
    const current = textRef.current;
    const next = appendSpokenText(current, added, afterSpokenRef.current === current);
    afterSpokenRef.current = next;
    update(next);
  }, [finalText]);

  // Grow with the text (long speech is shown in full), keep the cursor where the person is typing,
  // and follow new words unless the person scrolled up to read.
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${Math.max(area.scrollHeight, 112)}px`;
    const selection = keepSelectionRef.current;
    keepSelectionRef.current = null;
    if (selection) area.setSelectionRange(selection[0], selection[1]);
    if (followRef.current) area.scrollTop = area.scrollHeight;
  }, [text]);

  function clearAll() {
    clear();
    appliedRef.current = "";
    afterSpokenRef.current = null;
    update("");
  }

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
          ) : status === "paused" && text ? (
            <>
              <Play /> استكمال الاستماع
            </>
          ) : (
            <>
              <Mic /> ابدأ الاستماع
            </>
          )}
        </Button>
        {text && (
          <>
            <Button
              variant="glass"
              size="lg"
              className="rounded-full"
              onClick={() => {
                void navigator.clipboard?.writeText(text.trim()).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              <Copy /> {copied ? "تم النسخ" : "نسخ النص"}
            </Button>
            <Button variant="glass" size="lg" className="rounded-full" onClick={clearAll}>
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
      <label htmlFor="live-transcript" className="mt-2 block text-sm font-semibold text-primary-foreground/90">
        النص: الكلام المنطوق يُكتب هنا تلقائيًا، ويمكنك الكتابة أو التعديل بيدك في أي وقت
      </label>
      <textarea
        ref={areaRef}
        id="live-transcript"
        value={text}
        onChange={(event) => update(event.target.value)}
        onScroll={(event) => {
          const area = event.currentTarget;
          followRef.current = area.scrollHeight - area.scrollTop - area.clientHeight < 40;
        }}
        dir="rtl"
        lang="ar"
        rows={4}
        spellCheck={false}
        placeholder="سيظهر الكلام هنا، ويمكنك الكتابة بيدك في نفس المكان..."
        className="mt-2 block max-h-[60vh] min-h-28 w-full resize-y overflow-y-auto rounded-2xl border border-primary-foreground/20 bg-primary-foreground/10 p-4 text-lg leading-relaxed text-primary-foreground placeholder:text-primary-foreground/50 focus:outline-none focus:ring-2 focus:ring-gold"
      />
      <p className="mt-2 min-h-6 text-base leading-relaxed text-primary-foreground/70" aria-live="polite" data-testid="interim-speech">
        {active && interimText ? (
          <>
            <Mic className="ml-1 inline size-4 text-gold" aria-hidden="true" />
            يُكتب الآن: {interimText}
          </>
        ) : null}
      </p>
      <p className="mt-1 text-xs text-primary-foreground/70">الكلام المنطوق يُضاف دائمًا في نهاية النص (في سطر جديد بعد ما تكتبه بيدك)، ولا يُحذف أو يُستبدل أي شيء كتبته.</p>
    </>
  );
});
