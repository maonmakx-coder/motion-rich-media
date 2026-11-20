import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSingleAction, withTimeout } from "@/hooks/use-single-action";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("one press runs an action once", () => {
  it("ignores presses while the action runs and is ready again when it ends", () => {
    const { result } = renderHook(() => useSingleAction());
    let first = false;
    let second = true;
    act(() => {
      first = result.current.begin();
      second = result.current.begin(); // same moment, before the screen updates
    });
    expect([first, second]).toEqual([true, false]);
    expect(result.current.busy).toBe(true);
    act(() => result.current.setBusy(false));
    expect(result.current.busy).toBe(false);
    let again = false;
    act(() => {
      again = result.current.begin();
    });
    expect(again).toBe(true);
  });

  it("is ready again when the page is restored with the back button", () => {
    const { result } = renderHook(() => useSingleAction());
    act(() => {
      result.current.begin();
      result.current.leavePage();
    });
    act(() => {
      window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    });
    expect(result.current.busy).toBe(false);
  });

  it("does not stay waiting if the page never leaves", () => {
    const { result } = renderHook(() => useSingleAction());
    act(() => {
      result.current.begin();
      result.current.leavePage(20000);
    });
    act(() => vi.advanceTimersByTime(19000));
    expect(result.current.busy).toBe(true);
    act(() => vi.advanceTimersByTime(1500));
    expect(result.current.busy).toBe(false);
  });

  it("gives up on a request that never answers", async () => {
    const never = new Promise(() => {});
    const timed = withTimeout(never, 30000);
    vi.advanceTimersByTime(30001);
    await expect(timed).rejects.toThrow("انتهت مهلة الاتصال");
    await expect(withTimeout(Promise.resolve(5), 30000)).resolves.toBe(5);
  });
});
