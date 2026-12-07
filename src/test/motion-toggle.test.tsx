import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { A11yProvider, useA11y } from "@/components/site/a11y";

function Switch() {
  const a11y = useA11y();
  return (
    <button type="button" onClick={a11y.toggleCalm} data-run={a11y.motionRun}>
      {a11y.calm ? "تشغيل الحركة" : "إيقاف الحركة"}
    </button>
  );
}

describe("«إيقاف الحركة» / «تشغيل الحركة»", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("stops and restarts every kind of motion, many times in a row", async () => {
    const paused = new WeakMap<HTMLMediaElement, boolean>();
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(function (this: HTMLMediaElement) {
      return paused.get(this) ?? false;
    });
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLMediaElement) {
      paused.set(this, true);
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) {
      paused.set(this, false);
      return Promise.resolve();
    });

    render(
      <A11yProvider>
        <Switch />
        <video data-testid="hero" autoPlay muted loop />
        <video data-testid="lesson" />
      </A11yProvider>,
    );
    const hero = screen.getByTestId("hero") as HTMLVideoElement;
    const lesson = screen.getByTestId("lesson") as HTMLVideoElement;
    paused.set(lesson, true); // a lesson video the student has not started

    for (let round = 1; round <= 3; round++) {
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "إيقاف الحركة" })));
      expect(document.documentElement).toHaveClass("reduce-motion");
      expect(hero.paused).toBe(true);
      expect(screen.getByRole("button")).toHaveTextContent("تشغيل الحركة");

      await act(async () => fireEvent.click(screen.getByRole("button", { name: "تشغيل الحركة" })));
      expect(document.documentElement).not.toHaveClass("reduce-motion");
      expect(hero.paused).toBe(false);
      expect(lesson.paused).toBe(true); // not started by the switch
      expect(screen.getByRole("button")).toHaveAttribute("data-run", String(round));
    }
  });
});
