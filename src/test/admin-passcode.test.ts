import { describe, expect, it } from "vitest";
import { matchesAdminPasscode } from "@/lib/admin-passcode";

describe("matchesAdminPasscode", () => {
  it("accepts the required administrator passcode 1590", () => {
    expect(matchesAdminPasscode("1590", "1590")).toBe(true);
  });

  it("rejects a different passcode", () => {
    expect(matchesAdminPasscode("1596", "1590")).toBe(false);
  });

  it("supports trimmed comma-separated server configuration", () => {
    expect(matchesAdminPasscode("1590", " 0000, 1590 , 2468 ")).toBe(true);
  });

  it("fails closed when the server secret is missing", () => {
    expect(matchesAdminPasscode("1590", undefined)).toBe(false);
  });
});
