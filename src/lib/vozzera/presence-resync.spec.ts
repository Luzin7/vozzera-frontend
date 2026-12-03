import { describe, expect, it, vi } from "vitest";

import { createProfileJournal } from "@/lib/vozzera/live-profiles";
import type { ProfileUpdate } from "@/lib/vozzera/live-profiles";
import {
  addUnknownPresenceUsers,
  presenceProfileUpdates,
  resyncPresence,
} from "@/lib/vozzera/presence-resync";
import type { PresenceSnapshot } from "@/lib/vozzera/types";

type PresenceResyncDeps = Parameters<typeof resyncPresence>[0];

const makePresence = (overrides: Partial<PresenceSnapshot> = {}): PresenceSnapshot => ({
  online: 1,
  offline: 1,
  total: 2,
  online_users: [
    {
      user_id: "u1",
      username: "carol",
      display_name: "Carol Dias",
      avatar_url: "/api/avatars/u1?v=2",
      status_text: "desenhando",
    },
  ],
  offline_users: [{ user_id: "u2", username: "luan", display_name: "Luan" }],
  ...overrides,
});

const carolFromSnapshot: ProfileUpdate = {
  userId: "u1",
  username: "carol",
  displayName: "Carol Dias",
  avatarURL: "/api/avatars/u1?v=2",
  statusText: "desenhando",
};

const luanFromSnapshot: ProfileUpdate = {
  userId: "u2",
  username: "luan",
  displayName: "Luan",
  avatarURL: "",
  statusText: "",
};

const makeDeps = (overrides: Partial<PresenceResyncDeps> = {}): PresenceResyncDeps => ({
  fetchPresence: vi.fn(async () => makePresence()),
  journal: createProfileJournal(),
  apply: vi.fn(),
  wait: vi.fn(async () => undefined),
  delayFor: (attempt) => 1000 * 2 ** attempt,
  isCancelled: () => false,
  isUnauthorizedError: () => false,
  onError: vi.fn(),
  ...overrides,
});

describe("presenceProfileUpdates", () => {
  it("maps who is around and who is offline", () => {
    expect(presenceProfileUpdates(makePresence())).toEqual([carolFromSnapshot, luanFromSnapshot]);
  });

  it("clears the name, avatar and status the snapshot no longer carries", () => {
    const presence = makePresence({
      online_users: [{ user_id: "u1", username: "carol" }],
      offline_users: [],
    });
    expect(presenceProfileUpdates(presence)).toEqual([
      { userId: "u1", username: "carol", displayName: "", avatarURL: "", statusText: "" },
    ]);
  });

  it("maps nothing when the snapshot has no user lists", () => {
    expect(presenceProfileUpdates({ online: 0, offline: 0, total: 0 })).toEqual([]);
  });
});

describe("addUnknownPresenceUsers", () => {
  it("adds the members this client has not seen yet", () => {
    expect(addUnknownPresenceUsers({}, makePresence())).toEqual({
      u1: { userId: "u1", username: "carol", online: true },
      u2: { userId: "u2", username: "luan", online: false },
    });
  });

  it("keeps the live state of members already known", () => {
    const users = {
      u1: { userId: "u1", username: "carol", online: false },
      u2: { userId: "u2", username: "luan", online: true },
    };
    expect(addUnknownPresenceUsers(users, makePresence())).toBe(users);
  });
});

describe("resyncPresence", () => {
  it("applies the profiles of the fetched snapshot", async () => {
    const presence = makePresence();
    const deps = makeDeps({ fetchPresence: async () => presence });
    await resyncPresence(deps);
    expect(deps.apply).toHaveBeenCalledExactlyOnceWith({
      presence,
      updates: [carolFromSnapshot, luanFromSnapshot],
    });
  });

  it("puts a change received during the fetch after the snapshot", async () => {
    const journal = createProfileJournal();
    const received: ProfileUpdate = { userId: "u1", username: "carol", statusText: "almoçando" };
    const presence = makePresence();
    const deps = makeDeps({
      journal,
      fetchPresence: async () => {
        journal.record(received);
        return presence;
      },
    });
    await resyncPresence(deps);
    expect(deps.apply).toHaveBeenCalledExactlyOnceWith({
      presence,
      updates: [carolFromSnapshot, luanFromSnapshot, received],
    });
  });

  it("retries with a growing wait until the snapshot arrives", async () => {
    const fetchPresence = vi
      .fn<PresenceResyncDeps["fetchPresence"]>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue(makePresence());
    const deps = makeDeps({ fetchPresence });
    await resyncPresence(deps);
    expect(vi.mocked(deps.wait).mock.calls).toEqual([[1000], [2000]]);
    expect(fetchPresence).toHaveBeenCalledTimes(3);
    expect(deps.apply).toHaveBeenCalledTimes(1);
  });

  it("reports each failed attempt", async () => {
    const failure = new TypeError("Failed to fetch");
    const fetchPresence = vi
      .fn<PresenceResyncDeps["fetchPresence"]>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValue(makePresence());
    const deps = makeDeps({ fetchPresence });
    await resyncPresence(deps);
    expect(deps.onError).toHaveBeenCalledExactlyOnceWith(failure);
  });

  it("gives up when the session is no longer valid", async () => {
    const fetchPresence = vi
      .fn<PresenceResyncDeps["fetchPresence"]>()
      .mockRejectedValue(new TypeError("unauthorized"));
    const deps = makeDeps({ fetchPresence, isUnauthorizedError: () => true });
    await resyncPresence(deps);
    expect(fetchPresence).toHaveBeenCalledTimes(1);
    expect(deps.wait).not.toHaveBeenCalled();
    expect(deps.apply).not.toHaveBeenCalled();
  });

  it("stops retrying once cancelled during the wait", async () => {
    let cancelled = false;
    const fetchPresence = vi
      .fn<PresenceResyncDeps["fetchPresence"]>()
      .mockRejectedValue(new TypeError("Failed to fetch"));
    const deps = makeDeps({
      fetchPresence,
      isCancelled: () => cancelled,
      wait: vi.fn(async () => {
        cancelled = true;
      }),
    });
    await resyncPresence(deps);
    expect(fetchPresence).toHaveBeenCalledTimes(1);
  });

  it("drops a snapshot that lands after being cancelled", async () => {
    let cancelled = false;
    const deps = makeDeps({
      isCancelled: () => cancelled,
      fetchPresence: async () => {
        cancelled = true;
        return makePresence();
      },
    });
    await resyncPresence(deps);
    expect(deps.apply).not.toHaveBeenCalled();
  });

  it("does not report a failure that lands after being cancelled", async () => {
    let cancelled = false;
    const deps = makeDeps({
      isCancelled: () => cancelled,
      fetchPresence: async () => {
        cancelled = true;
        throw new TypeError("Failed to fetch");
      },
    });
    await resyncPresence(deps);
    expect(deps.onError).not.toHaveBeenCalled();
    expect(deps.wait).not.toHaveBeenCalled();
  });
});
