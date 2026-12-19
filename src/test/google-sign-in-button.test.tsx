import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GoogleSignInButton } from "@/components/site/GoogleSignInButton";

const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

afterEach(() => {
  delete window.google;
});

describe("GoogleSignInButton", () => {
  it("keeps the usual button while no Client ID is set", () => {
    render(<GoogleSignInButton clientId="" onCredential={() => undefined} fallback={<button type="button">old</button>} />);
    expect(screen.getByRole("button", { name: "old" })).toBeInTheDocument();
  });

  it("shows Google's button and passes the token with the nonce Google was given", async () => {
    let config: { nonce?: string; callback: (response: { credential?: string }) => void; client_id: string } | null = null;
    const renderButton = vi.fn((parent: HTMLElement) => {
      parent.innerHTML = "<div role='button'>Google</div>";
    });
    window.google = {
      accounts: {
        id: {
          initialize: (value) => {
            config = value;
          },
          renderButton,
          cancel: () => undefined,
        },
      },
    };
    const onCredential = vi.fn();
    render(<GoogleSignInButton clientId="123.apps.googleusercontent.com" onCredential={onCredential} fallback={<button type="button">old</button>} />);
    await settle();
    expect(screen.queryByRole("button", { name: "old" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Google" })).toBeInTheDocument();
    expect(renderButton).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ locale: "ar" }));
    const given = config!;
    expect(given.client_id).toBe("123.apps.googleusercontent.com");
    await act(async () => {
      given.callback({ credential: "id-token" });
    });
    expect(onCredential).toHaveBeenCalledWith("id-token", expect.any(String));
    const raw = onCredential.mock.calls[0]![1] as string;
    expect(await sha256Hex(raw)).toBe(given.nonce);
  });
});
