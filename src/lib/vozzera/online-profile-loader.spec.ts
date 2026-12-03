import { afterEach, describe, expect, it, vi } from "vitest";

import { createOnlineProfileLoader } from "@/lib/vozzera/online-profile-loader";
import type { OnlineProfileLoaderDeps } from "@/lib/vozzera/online-profile-loader";
import type { UserProfile } from "@/lib/vozzera/profile";

const makeProfile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: "bia",
  username: "bia",
  display_name: "Bia",
  bio: "",
  status_text: "",
  avatar_url: "",
  ...overrides,
});

const makePendingProfile = () => {
  let land: (profile: UserProfile) => void = () => undefined;
  const promise = new Promise<UserProfile>((resolve) => {
    land = resolve;
  });
  return { promise, land };
};

const makeDeps = () => ({
  fetchProfile: vi.fn<OnlineProfileLoaderDeps["fetchProfile"]>().mockResolvedValue(makeProfile()),
  isKnown: vi.fn<OnlineProfileLoaderDeps["isKnown"]>().mockReturnValue(false),
  apply: vi.fn<OnlineProfileLoaderDeps["apply"]>(),
  timeoutMs: 5000,
});

const makeLoadingDeps = (pending = makePendingProfile().promise) => {
  const deps = makeDeps();
  deps.fetchProfile.mockReturnValue(pending);
  return deps;
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.useRealTimers();
});

describe("createOnlineProfileLoader", () => {
  it("applies the profile of someone unknown", async () => {
    const deps = makeDeps();
    createOnlineProfileLoader(deps).load("bia");
    await settle();
    expect(deps.fetchProfile.mock.calls.map(([userId]) => userId)).toEqual(["bia"]);
    expect(deps.apply.mock.calls).toEqual([[makeProfile()]]);
  });

  it("asks for nothing when the person is already known", async () => {
    const deps = makeDeps();
    deps.isKnown.mockReturnValue(true);
    createOnlineProfileLoader(deps).load("bia");
    await settle();
    expect(deps.fetchProfile).not.toHaveBeenCalled();
    expect(deps.apply).not.toHaveBeenCalled();
  });

  it("asks once while the same person is still loading", () => {
    const deps = makeLoadingDeps();
    const loader = createOnlineProfileLoader(deps);
    loader.load("bia");
    loader.load("bia");
    expect(deps.fetchProfile).toHaveBeenCalledTimes(1);
  });

  it("asks separately for different people", () => {
    const deps = makeLoadingDeps();
    const loader = createOnlineProfileLoader(deps);
    loader.load("bia");
    loader.load("caio");
    expect(deps.fetchProfile.mock.calls.map(([userId]) => userId)).toEqual(["bia", "caio"]);
  });

  it("asks again after a failed request", async () => {
    const deps = makeDeps();
    deps.fetchProfile.mockRejectedValue(new TypeError("Failed to fetch"));
    const loader = createOnlineProfileLoader(deps);
    loader.load("bia");
    await settle();
    loader.load("bia");
    expect(deps.fetchProfile).toHaveBeenCalledTimes(2);
    expect(deps.apply).not.toHaveBeenCalled();
  });

  it("aborts the request that takes longer than the timeout", () => {
    vi.useFakeTimers();
    const deps = makeLoadingDeps();
    createOnlineProfileLoader(deps).load("bia");
    vi.advanceTimersByTime(4999);
    expect(deps.fetchProfile.mock.calls[0]?.[1].aborted).toBe(false);
    vi.advanceTimersByTime(1);
    expect(deps.fetchProfile.mock.calls[0]?.[1].aborted).toBe(true);
  });

  it("asks again once the timeout gave up on the person", () => {
    vi.useFakeTimers();
    const deps = makeLoadingDeps();
    const loader = createOnlineProfileLoader(deps);
    loader.load("bia");
    vi.advanceTimersByTime(5000);
    loader.load("bia");
    expect(deps.fetchProfile).toHaveBeenCalledTimes(2);
  });

  it("drops a profile that lands after the timeout", async () => {
    vi.useFakeTimers();
    const pending = makePendingProfile();
    const deps = makeLoadingDeps(pending.promise);
    createOnlineProfileLoader(deps).load("bia");
    vi.advanceTimersByTime(5000);
    pending.land(makeProfile());
    await vi.advanceTimersByTimeAsync(0);
    expect(deps.apply).not.toHaveBeenCalled();
  });

  it("aborts what is loading when cancelled", () => {
    const deps = makeLoadingDeps();
    const loader = createOnlineProfileLoader(deps);
    loader.load("bia");
    loader.cancel();
    expect(deps.fetchProfile.mock.calls[0]?.[1].aborted).toBe(true);
  });

  it("drops a profile that lands after the cancel", async () => {
    const pending = makePendingProfile();
    const deps = makeLoadingDeps(pending.promise);
    const loader = createOnlineProfileLoader(deps);
    loader.load("bia");
    loader.cancel();
    pending.land(makeProfile());
    await settle();
    expect(deps.apply).not.toHaveBeenCalled();
  });

  it("asks again for the same person after a cancel", () => {
    const deps = makeLoadingDeps();
    const loader = createOnlineProfileLoader(deps);
    loader.load("bia");
    loader.cancel();
    loader.load("bia");
    expect(deps.fetchProfile).toHaveBeenCalledTimes(2);
  });

  it("keeps the newer request deduped when a cancelled one settles", async () => {
    const cancelled = makePendingProfile();
    const deps = makeLoadingDeps();
    deps.fetchProfile.mockReturnValueOnce(cancelled.promise);
    const loader = createOnlineProfileLoader(deps);
    loader.load("bia");
    loader.cancel();
    loader.load("bia");
    cancelled.land(makeProfile());
    await settle();
    loader.load("bia");
    expect(deps.fetchProfile).toHaveBeenCalledTimes(2);
  });
});
