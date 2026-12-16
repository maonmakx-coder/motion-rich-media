import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VideoFrame } from "@/components/site/VideoFrame";

describe("site video player («ملء الشاشة»)", () => {
  it("takes the video's own shape, so there are no wide black bars, and is never stretched", () => {
    const { container } = render(<VideoFrame src="/v.mp4" controls maxHeight="70vh" />);
    const frame = container.querySelector<HTMLElement>("[data-video-frame]")!;
    const video = container.querySelector("video")!;
    expect(video.className).toContain("object-contain");
    Object.defineProperty(video, "videoWidth", { value: 1080 });
    Object.defineProperty(video, "videoHeight", { value: 1920 });
    fireEvent.loadedMetadata(video);
    expect(frame.style.aspectRatio).toBe(String(1080 / 1920));
  });

  it("shows the video on the whole screen with a clear button, and leaves full screen with it", async () => {
    const { container } = render(<VideoFrame src="/v.mp4" controls />);
    const frame = container.querySelector<HTMLElement>("[data-video-frame]")!;
    let fullscreenElement: Element | null = null;
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
    frame.requestFullscreen = vi.fn(async () => {
      fullscreenElement = frame;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    document.exitFullscreen = vi.fn(async () => {
      fullscreenElement = null;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "عرض الفيديو بملء الشاشة" })));
    expect(frame.requestFullscreen).toHaveBeenCalled();
    expect(frame).toHaveAttribute("data-fullscreen", "on");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "الخروج من ملء الشاشة" })));
    expect(document.exitFullscreen).toHaveBeenCalled();
    expect(frame).toHaveAttribute("data-fullscreen", "off");
  });
});
