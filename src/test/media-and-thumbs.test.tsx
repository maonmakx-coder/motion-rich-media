import { fireEvent, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const referenced = new Set<string>();
const createSignedUrl = vi.fn(async (path: string) => ({ data: { signedUrl: `https://storage.example/sign/${path}?token=t` }, error: null }));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: (_column: string, value: string) => ({ limit: async () => ({ data: referenced.has(value) ? [{}] : [], error: null }) }),
      }),
    }),
    storage: { from: () => ({ createSignedUrl }) },
  }),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({ upload: vi.fn() }) } } }));
vi.mock("@/lib/admin.functions", () => ({ setVideoThumbnail: vi.fn() }));

const { Route } = await import("@/routes/api/public/media.$");
const { VideoThumb } = await import("@/components/admin/VideoThumb");

type Handler = (input: { request: Request; params: { _splat: string } }) => Promise<Response>;
const get = (Route as unknown as { options: { server: { handlers: { GET: Handler } } } }).options.server.handlers.GET;
const ask = (splat: string, query = "") => get({ request: new Request(`https://site.example/api/public/media/${splat}${query}`), params: { _splat: splat } });

describe("site media on any host (Vercel included)", () => {
  beforeEach(() => {
    referenced.clear();
    createSignedUrl.mockClear();
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "service-role-test";
    process.env["SUPABASE_URL"] = "https://project.supabase.co";
    process.env["SUPABASE_PUBLISHABLE_KEY"] = "sb_publishable_test";
  });

  it("sends a video to a signed storage link", async () => {
    referenced.add("admin/clip.mp4");
    const response = await ask("sign-videos/admin/clip.mp4");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://storage.example/sign/admin/clip.mp4?token=t");
  });

  it("serves WEBM videos the same way", async () => {
    referenced.add("news/clip.webm");
    expect((await ask("sign-videos/news/clip.webm")).status).toBe(302);
  });

  it("never signs links without the server key (visitors have no direct storage access)", async () => {
    delete process.env["SUPABASE_SERVICE_ROLE_KEY"];
    referenced.add("admin/clip.mp4");
    expect((await ask("sign-videos/admin/clip.mp4")).status).toBe(503);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("keeps unlisted files hidden", async () => {
    expect((await ask("sign-videos/admin/draft.mp4")).status).toBe(404);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("asks storage for a download name when downloading", async () => {
    referenced.add("admin/clip.mp4");
    await ask("sign-videos/admin/clip.mp4", "?download=lecture.mp4");
    expect(createSignedUrl).toHaveBeenCalledWith("admin/clip.mp4", expect.any(Number), { download: "lecture.mp4" });
  });
});

describe("«مكتبة فيديوهات الموقع» thumbnails", () => {
  it("shows a default picture, never a black square, when a video has no thumbnail", () => {
    const { container } = render(<VideoThumb thumbnailPath={null} />);
    expect(container.querySelector('[data-video-thumb="default"]')).not.toBeNull();
  });

  it("shows the saved thumbnail, and the default picture when it cannot load", () => {
    const { container } = render(<VideoThumb thumbnailPath="video-thumbnails/a.jpg" />);
    const image = container.querySelector('img[data-video-thumb="real"]');
    expect(image?.getAttribute("src")).toContain("/api/public/media/site-media/video-thumbnails/a.jpg");
    fireEvent.error(image!);
    expect(container.querySelector('[data-video-thumb="default"]')).not.toBeNull();
  });

  it("shows a freshly made thumbnail first", () => {
    const { container } = render(<VideoThumb thumbnailPath="video-thumbnails/a.jpg" freshUrl="blob:fresh" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:fresh");
  });
});
