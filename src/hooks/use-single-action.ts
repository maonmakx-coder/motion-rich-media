import { useCallback, useEffect, useRef, useState } from "react";

/** Fails if `promise` takes longer than `ms`, so a button never waits forever on a bad connection. */
export function withTimeout<T>(promise: Promise<T>, ms: number, message = "انتهت مهلة الاتصال. تحقق من الإنترنت وحاول مرة أخرى.") {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/**
 * One press runs an action once:
 * - `begin()` starts an action only if none is running (a double press or a second press while
 *   waiting does nothing) — the check is immediate, before the screen updates;
 * - `setBusy(false)` makes the buttons ready again when the action ends, fails or is cancelled;
 * - `leavePage()` is for actions that open another site (Google / Microsoft sign-in): the buttons
 *   stay waiting while the browser leaves, and become ready again if it does not;
 * - coming back to the page with the browser's back button (which can restore the page exactly as
 *   it was left, button still waiting) makes the buttons ready again.
 */
export function useSingleAction() {
  const runningRef = useRef(false);
  const leaveTimerRef = useRef<number | null>(null);
  const [busy, setBusyState] = useState(false);

  const setBusy = useCallback((value: boolean) => {
    runningRef.current = value;
    setBusyState(value);
    if (!value && leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  const begin = useCallback(() => {
    if (runningRef.current) return false;
    runningRef.current = true;
    setBusyState(true);
    return true;
  }, []);

  const leavePage = useCallback(
    (ms = 20000) => {
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = window.setTimeout(() => setBusy(false), ms);
    },
    [setBusy],
  );

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
    };
  }, [setBusy]);

  return { busy, begin, setBusy, leavePage };
}
