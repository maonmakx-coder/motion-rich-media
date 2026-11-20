import { describe, expect, it, vi } from "vitest";
import { verifyAdminMagicLink } from "@/lib/admin-auth";

describe("administrator magic-link session", () => {
  it("exchanges the one-time token for a real Supabase session", async () => {
    const session = { access_token: "admin-session" };
    const verifyOtp = vi.fn().mockResolvedValue({ data: { session }, error: null });
    const client = { auth: { verifyOtp } } as unknown as Parameters<typeof verifyAdminMagicLink>[0];

    await expect(verifyAdminMagicLink(client, "one-time-hash")).resolves.toBe(session);
    expect(verifyOtp).toHaveBeenCalledWith({
      token_hash: "one-time-hash",
      type: "magiclink",
    });
  });

  it("rejects an empty token without contacting Supabase", async () => {
    const verifyOtp = vi.fn();
    const client = { auth: { verifyOtp } } as unknown as Parameters<typeof verifyAdminMagicLink>[0];

    await expect(verifyAdminMagicLink(client, "  ")).rejects.toThrow("ADMIN_AUTH_TOKEN_MISSING");
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("surfaces expired or invalid one-time tokens", async () => {
    const verifyOtp = vi.fn().mockResolvedValue({
      data: { session: null },
      error: new Error("Token has expired"),
    });
    const client = { auth: { verifyOtp } } as unknown as Parameters<typeof verifyAdminMagicLink>[0];

    await expect(verifyAdminMagicLink(client, "expired-hash")).rejects.toThrow("Token has expired");
  });
});
