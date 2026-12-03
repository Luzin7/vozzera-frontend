// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LEAVE_TRANSITION_MS, useLeaveTransition } from "@/lib/vozzera/use-leave-transition";

const stubReducedMotion = (matches: boolean) => vi.stubGlobal("matchMedia", () => ({ matches }));

beforeEach(() => {
  vi.useFakeTimers();
  stubReducedMotion(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useLeaveTransition", () => {
  it("leaves only after the transition", () => {
    const onLeave = vi.fn();
    const { result } = renderHook(() => useLeaveTransition(onLeave));

    act(() => result.current.leave());
    expect(result.current.leaving).toBe(true);
    expect(onLeave).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(LEAVE_TRANSITION_MS));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(result.current.leaving).toBe(false);
  });

  it("leaves at once under reduced motion", () => {
    stubReducedMotion(true);
    const onLeave = vi.fn();
    const { result } = renderHook(() => useLeaveTransition(onLeave));

    act(() => result.current.leave());
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(result.current.leaving).toBe(false);
  });

  it("leaves once when asked twice", () => {
    const onLeave = vi.fn();
    const { result } = renderHook(() => useLeaveTransition(onLeave));

    act(() => result.current.leave());
    act(() => result.current.leave());
    act(() => vi.advanceTimersByTime(LEAVE_TRANSITION_MS));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it("still leaves when the view goes away mid-transition", () => {
    const onLeave = vi.fn();
    const { result, unmount } = renderHook(() => useLeaveTransition(onLeave));

    act(() => result.current.leave());
    unmount();
    expect(onLeave).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(LEAVE_TRANSITION_MS);
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});
