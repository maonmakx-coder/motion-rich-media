import { describe, expect, it, vi } from "vitest";
import { ADMIN_EMAIL, matchesAdminPasscode, openAdminSession } from "@/lib/admin-session";

describe("admin passcode", () => {
  it("accepts the administrator passcode 1590 configured on the server", () => {
    expect(matchesAdminPasscode("1590", "1590")).toBe(true);
    expect(matchesAdminPasscode(" 1590 ", "1590")).toBe(true);
    expect(matchesAdminPasscode("1590", " 0000, 1590 ,2468")).toBe(true);
  });

  it("rejects other codes and fails closed without a server secret", () => {
    expect(matchesAdminPasscode("1596", "1590")).toBe(false);
    expect(matchesAdminPasscode("159", "1590")).toBe(false);
    expect(matchesAdminPasscode("", "1590")).toBe(false);
    expect(matchesAdminPasscode("1590", undefined)).toBe(false);
    expect(matchesAdminPasscode("1590", " , ")).toBe(false);
  });
});

const session = { access_token: "access", refresh_token: "refresh", user: { id: "admin-id", email: ADMIN_EMAIL } };

function clients(overrides: { generateLink?: ReturnType<typeof vi.fn>; verifyOtp?: ReturnType<typeof vi.fn>; createUser?: ReturnType<typeof vi.fn> } = {}) {
  const admin = {
    generateLink: overrides.generateLink ?? vi.fn().mockResolvedValue({ data: { properties: { hashed_token: "hash-1" }, user: { id: "admin-id" } }, error: null }),
    createUser: overrides.createUser ?? vi.fn().mockResolvedValue({ data: { user: { id: "admin-id" } }, error: null }),
  };
  const auth = {
    verifyOtp: overrides.verifyOtp ?? vi.fn().mockResolvedValue({ data: { session, user: session.user }, error: null }),
    signInWithPassword: vi.fn(),
  };
  return { admin, auth };
}

describe("opening the admin session after a valid passcode", () => {
  it("uses a single-use token for the existing admin account instead of a password sign-in", async () => {
    const { admin, auth } = clients();
    const result = await openAdminSession(admin as never, auth as never);
    expect(result.session).toBe(session);
    expect(admin.generateLink).toHaveBeenCalledWith({ type: "magiclink", email: "admin@edusp-portal.app" });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "hash-1", type: "magiclink" });
    expect(admin.createUser).not.toHaveBeenCalled();
    expect(auth.signInWithPassword).not.toHaveBeenCalled(); // blocked by CAPTCHA protection
  });

  it("creates the reserved admin account only when it does not exist yet", async () => {
    const generateLink = vi.fn()
      .mockResolvedValueOnce({ data: { properties: null, user: null }, error: { message: "User not found" } })
      .mockResolvedValueOnce({ data: { properties: { hashed_token: "hash-2" }, user: { id: "admin-id" } }, error: null });
    const { admin, auth } = clients({ generateLink });
    const result = await openAdminSession(admin as never, auth as never);
    expect(result.session).toBe(session);
    expect(admin.createUser).toHaveBeenCalledWith({ email: ADMIN_EMAIL, email_confirm: true, user_metadata: { full_name: "مدير الموقع" } });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "hash-2", type: "magiclink" });
  });

  it("reports a server problem instead of a session when a step fails", async () => {
    const noToken = clients({ generateLink: vi.fn().mockResolvedValue({ data: { properties: null, user: null }, error: { message: "Database error" } }) });
    expect(await openAdminSession(noToken.admin as never, noToken.auth as never)).toEqual({ session: null, reason: "sign-in token not generated: Database error" });
    expect(noToken.admin.createUser).not.toHaveBeenCalled();

    const badVerify = clients({ verifyOtp: vi.fn().mockResolvedValue({ data: { session: null, user: null }, error: { message: "Token has expired or is invalid" } }) });
    expect(await openAdminSession(badVerify.admin as never, badVerify.auth as never)).toEqual({ session: null, reason: "sign-in token not verified: Token has expired or is invalid" });
  });

  it("never returns a session that belongs to another account", async () => {
    const other = { ...session, user: { id: "student", email: "student@example.com" } };
    const { admin, auth } = clients({ verifyOtp: vi.fn().mockResolvedValue({ data: { session: other, user: other.user }, error: null }) });
    expect((await openAdminSession(admin as never, auth as never)).session).toBeNull();
  });
});
