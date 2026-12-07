import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { MotionConfig } from "motion/react";

type A11y = {
  scale: number;
  contrast: boolean;
  calm: boolean;
  dark: boolean;
  /** Changes each time motion is turned back on: give it as `key` to looping animations so they restart. */
  motionRun: number;
  setScale: (n: number) => void;
  toggleContrast: () => void;
  toggleCalm: () => void;
  toggleDark: () => void;
};

const Ctx = createContext<A11y | null>(null);

export function A11yProvider({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState(1);
  const [contrast, setContrast] = useState(false);
  const [calm, setCalm] = useState(false);
  const [dark, setDark] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [motionRun, setMotionRun] = useState(0);

  // Read preferences after hydration. Do not write defaults back to storage before
  // the saved values have been restored.
  useEffect(() => {
    try {
      const raw = localStorage.getItem("a11y");
      if (raw) {
        const saved = JSON.parse(raw) as Record<string, unknown>;
        if (typeof saved["scale"] === "number" && Number.isFinite(saved["scale"])) {
          setScale(Math.min(1.4, Math.max(0.9, Math.round(saved["scale"] * 10) / 10)));
        }
        setContrast(saved["contrast"] === true);
        setCalm(saved["calm"] === true);
        setDark(saved["dark"] === true);
      }
    } catch {
      // Ignore unavailable or malformed browser storage.
    } finally {
      setHydrated(true);
    }
  }, []);

  // «إيقاف الحركة» pauses the videos that are playing (and decorative videos that would start by
  // themselves); «تشغيل الحركة» plays exactly those again.
  useEffect(() => {
    if (!calm) return;
    const pause = (video: HTMLVideoElement) => {
      if (video.paused) return;
      video.dataset["calmPaused"] = "true";
      video.pause();
    };
    document.querySelectorAll("video").forEach(pause);
    const onPlay = (event: Event) => {
      const video = event.target;
      if (video instanceof HTMLVideoElement && video.autoplay && video.muted && video.loop) pause(video);
    };
    document.addEventListener("play", onPlay, true);
    return () => {
      document.removeEventListener("play", onPlay, true);
      document.querySelectorAll<HTMLVideoElement>("video").forEach((video) => {
        const wasPlaying = video.dataset["calmPaused"] === "true";
        delete video.dataset["calmPaused"];
        if (wasPlaying || (video.paused && video.autoplay && video.muted && video.loop)) void video.play().catch(() => undefined);
      });
    };
  }, [calm]);

  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    root.style.setProperty("--font-scale", String(scale));
    root.classList.toggle("hc", contrast);
    root.classList.toggle("reduce-motion", calm);
    root.classList.toggle("dark", dark);
    try {
      localStorage.setItem("a11y", JSON.stringify({ scale, contrast, calm, dark }));
    } catch {
      // The controls remain usable when browser storage is unavailable.
    }
  }, [hydrated, scale, contrast, calm, dark]);

  return (
    <Ctx.Provider
      value={{
        scale,
        contrast,
        calm,
        dark,
        setScale: (n) => setScale(Math.min(1.4, Math.max(0.9, Math.round(n * 10) / 10))),
        toggleContrast: () => setContrast((v) => !v),
        motionRun,
        toggleCalm: () =>
          setCalm((v) => {
            if (v) setMotionRun((n) => n + 1);
            return !v;
          }),
        toggleDark: () => setDark((v) => !v),
      }}
    >
      <MotionConfig
        reducedMotion={calm ? "always" : "never"}
        {...(calm ? { transition: { duration: 0 } } : {})}
      >
        {children}
      </MotionConfig>
    </Ctx.Provider>
  );
}

export function useA11y() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useA11y outside provider");
  return c;
}
