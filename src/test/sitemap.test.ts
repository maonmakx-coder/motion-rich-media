import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { departments } from "@/lib/site-data";
import { sitemapStaticPaths, sitemapPathForLocation, sitemapXML } from "@/lib/sitemap";

function routerInstance() {
  return createRouter({ routeTree, context: { queryClient: new QueryClient() } });
}

describe("Public sitemap access", () => {
  it("includes public pages but excludes accounts and endpoints", () => {
    const paths = sitemapStaticPaths(routerInstance());
    expect(paths).toContain("/");
    expect(paths).toContain("/schedules");
    expect(paths).not.toContain("/student");
    expect(paths).not.toContain("/admin");
    expect(paths).not.toContain("/sitemap.xml");
    expect(paths.some((path) => path.startsWith("/api/"))).toBe(false);
  });

  it("includes all five existing department pages", () => {
    const router = routerInstance();
    const paths = departments.map((department) => {
      const location = router.buildLocation({ to: "/departments/$slug", params: { slug: department.slug }, search: () => ({}), hash: "" });
      return sitemapPathForLocation(router, location, "/departments/$slug");
    });
    expect(paths).toHaveLength(5);
    expect(paths.every((path) => typeof path === "string")).toBe(true);
    expect(paths).toContain("/departments/educational-psychological-sciences");
  });

  it("uses the published origin without inventing lastmod", () => {
    const xml = sitemapXML("https://motion-rich-media.lovable.app", [{ path: "/" }]);
    expect(xml).toContain("<loc>https://motion-rich-media.lovable.app/</loc>");
    expect(xml).not.toContain("<lastmod>");
    expect(() => sitemapXML("https://motion-rich-media.lovable.app", [{ path: "//other.example/" }])).toThrow();
  });
});