import { useCallback, useEffect, useRef, useState } from "react";

export const LEAVE_TRANSITION_MS = 150;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia !== "function") return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export function useLeaveTransition(onLeave: () => void): { leaving: boolean; leave: () => void } {
  const [leaving, setLeaving] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onLeaveRef = useRef(onLeave);

  useEffect(() => {
    onLeaveRef.current = onLeave;
  }, [onLeave]);

  useEffect(
    () => () => {
      if (timerRef.current === null) return;
      clearTimeout(timerRef.current);
      timerRef.current = null;
      onLeaveRef.current();
    },
    [],
  );

  const leave = useCallback(() => {
    if (timerRef.current !== null) return;
    if (prefersReducedMotion()) {
      onLeaveRef.current();
      return;
    }
    setLeaving(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setLeaving(false);
      onLeaveRef.current();
    }, LEAVE_TRANSITION_MS);
  }, []);

  return { leaving, leave };
}
