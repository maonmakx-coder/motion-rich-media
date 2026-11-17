import { describe, expect, it } from "vitest";
import {
  ICON_TUTORIAL_PAGE,
  ICON_TUTORIAL_TARGETS,
  getIconTutorialTarget,
  iconTutorialKey,
} from "@/lib/icon-tutorials";

describe("icon tutorial registry", () => {
  it("uses unique stable ids for each tutorial target", () => {
    const ids = ICON_TUTORIAL_TARGETS.map((target) => target.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("creates a persistent sign-video key for every target", () => {
    for (const target of ICON_TUTORIAL_TARGETS) {
      expect(iconTutorialKey(target.id)).toBe(`icon-tutorial:${target.id}`);
      expect(iconTutorialKey(target.id).length).toBeLessThanOrEqual(300);
      expect(target.group).toBeTruthy();
      expect(target.label).toBeTruthy();
      expect(target.area).toBeTruthy();
    }
  });

  it("resolves known targets and rejects unknown ones", () => {
    expect(ICON_TUTORIAL_PAGE).toBe("icon-tutorials");
    expect(getIconTutorialTarget("header.search")?.label).toBe("البحث في الموقع");
    expect(getIconTutorialTarget("missing.icon")).toBeNull();
  });
});
