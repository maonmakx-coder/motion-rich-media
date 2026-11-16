import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { MotionConfig } from "motion/react";

type A11y = {
  scale: number;
  contrast: boolean;
  calm: boolean;
  setScale: (n: number) => void;
  toggleContrast: () => void;
  toggleCalm: () => void;
};

const Ctx = createContext<A11y | null>(null);

export function A11yProvider({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState(1);
  const [contrast, setContrast] = useState(false);
  const [calm, setCalm] = useState(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem("a11y") || "{}");
      if (s.scale) setScale(s.scale);
      if (s.contrast) setContrast(true);
      if (s.calm) setCalm(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!calm) return;
    document.querySelectorAll("video").forEach((video) => video.pause());
  }, [calm]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--font-scale", String(scale));
    root.classList.toggle("hc", contrast);
    root.classList.toggle("reduce-motion", calm);
    localStorage.setItem("a11y", JSON.stringify({ scale, contrast, calm }));
  }, [scale, contrast, calm]);

  return (
    <Ctx.Provider
      value={{
        scale,
        contrast,
        calm,
        setScale: (n) => setScale(Math.min(1.4, Math.max(0.9, Math.round(n * 10) / 10))),
        toggleContrast: () => setContrast((v) => !v),
        toggleCalm: () => setCalm((v) => !v),
      }}
    >
      <MotionConfig reducedMotion={calm ? "always" : "never"} transition={calm ? { duration: 0 } : undefined}>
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
