import { describe, expect, it, vi } from "vitest";

import { parseFrame } from "@/lib/vozzera/chat";
import {
  applyProfileUpdate,
  callTilesWithProfiles,
  collectProfileUpdatesDuring,
  createProfileJournal,
  fetchPageWithLiveProfiles,
  profileUpdateFromUser,
  updateMessageProfiles,
  withLiveProfile,
} from "@/lib/vozzera/live-profiles";
import type { LiveProfile, ProfileUpdate } from "@/lib/vozzera/live-profiles";
import type { UserProfile } from "@/lib/vozzera/profile";
import type { ChatMessage, HistoryMessage } from "@/lib/vozzera/types";

const CAROL_ID = "00000000-0000-4000-8000-0000000000c1";

const makeFrameData = (overrides: Record<string, unknown> = {}) => ({
  user_id: CAROL_ID,
  username: "carol",
  display_name: "Carol Dias",
  avatar_url: "/api/avatars/carol?v=2",
  status_text: "desenhando",
  ...overrides,
});

const receiveProfileFrame = (data: Record<string, unknown>): ProfileUpdate => {
  const event = parseFrame({
    data: JSON.stringify({
      v: 1,
      type: "user.profile.updated",
      topic: "__presence__",
      ts: "2026-11-05T12:00:00.000Z",
      data,
    }),
  } as MessageEvent);
  expect(event?.type).toBe("user.profile.updated");
  return event as ProfileUpdate;
};

const makeProfile = (overrides: Partial<LiveProfile> = {}): LiveProfile => ({
  userId: CAROL_ID,
  username: "carol",
  displayName: "Carol",
  avatarURL: "/api/avatars/carol?v=1",
  statusText: "",
  ...overrides,
});

const makeMessage = (overrides: Partial<ChatMessage> = {}): ChatMessage => ({
  id: "m1",
  roomId: "r1",
  userId: CAROL_ID,
  username: "carol",
  content: "oi",
  createdAt: "2026-08-13T00:00:00Z",
  updatedAt: "",
  replyTo: null,
  ...overrides,
});

const makeUserProfile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: CAROL_ID,
  username: "carol",
  display_name: "Carol",
  bio: "Bio antiga.",
  status_text: "",
  avatar_url: "/api/avatars/carol?v=1",
  ...overrides,
});

describe("applyProfileUpdate", () => {
  it("records the profile of someone who is not in the map yet", () => {
    const update = receiveProfileFrame(makeFrameData({ bio: "Ilustradora." }));

    expect(applyProfileUpdate({}, update)).toEqual({
      [CAROL_ID]: {
        userId: CAROL_ID,
        username: "carol",
        displayName: "Carol Dias",
        avatarURL: "/api/avatars/carol?v=2",
        statusText: "desenhando",
        bio: "Ilustradora.",
      },
    });
  });

  it("replaces name, avatar, status and bio of a known profile", () => {
    const profiles = { [CAROL_ID]: makeProfile({ bio: "Bio antiga." }) };

    const update = receiveProfileFrame(makeFrameData({ bio: "Ilustradora." }));

    expect(applyProfileUpdate(profiles, update)[CAROL_ID]).toEqual({
      userId: CAROL_ID,
      username: "carol",
      displayName: "Carol Dias",
      avatarURL: "/api/avatars/carol?v=2",
      statusText: "desenhando",
      bio: "Ilustradora.",
    });
  });

  it("keeps the known bio when the server does not send one", () => {
    const profiles = { [CAROL_ID]: makeProfile({ bio: "Bio antiga." }) };
    const update = receiveProfileFrame(makeFrameData());

    expect(applyProfileUpdate(profiles, update)[CAROL_ID]?.bio).toBe("Bio antiga.");
  });

  it("clears fields the event sends empty", () => {
    const profiles = { [CAROL_ID]: makeProfile({ statusText: "ocupada", bio: "Bio antiga." }) };
    const update = receiveProfileFrame(
      makeFrameData({ display_name: "", avatar_url: "", status_text: "", bio: "" }),
    );

    expect(applyProfileUpdate(profiles, update)[CAROL_ID]).toEqual({
      userId: CAROL_ID,
      username: "carol",
      displayName: "",
      avatarURL: "",
      statusText: "",
      bio: "",
    });
  });

  it("returns the same map when the echo repeats what is already known", () => {
    const profiles = applyProfileUpdate(
      {},
      {
        userId: CAROL_ID,
        username: "carol",
        displayName: "Carol Dias",
        statusText: "desenhando",
        bio: "Ilustradora.",
        avatarURL: "/api/avatars/carol?v=2",
      },
    );

    const echo = receiveProfileFrame(makeFrameData({ bio: "Ilustradora." }));

    expect(applyProfileUpdate(profiles, echo)).toBe(profiles);
  });

  it("changes only the fields of a partial update", () => {
    const profiles = { [CAROL_ID]: makeProfile({ statusText: "ocupada" }) };

    expect(
      applyProfileUpdate(profiles, { userId: CAROL_ID, username: "carol", avatarURL: "" })[
        CAROL_ID
      ],
    ).toEqual(makeProfile({ statusText: "ocupada", avatarURL: "" }));
  });
});

describe("updateMessageProfiles", () => {
  it("updates the author of loaded messages in every room", () => {
    const other = makeMessage({ id: "m2", userId: "u2", username: "rafa" });
    const messages = {
      r1: [makeMessage(), other],
      r2: [makeMessage({ id: "m3", roomId: "r2" })],
    };

    const next = updateMessageProfiles(messages, receiveProfileFrame(makeFrameData()));

    expect(next["r1"]).toEqual([
      makeMessage({ displayName: "Carol Dias", avatarURL: "/api/avatars/carol?v=2" }),
      other,
    ]);
    expect(next["r2"]).toEqual([
      makeMessage({
        id: "m3",
        roomId: "r2",
        displayName: "Carol Dias",
        avatarURL: "/api/avatars/carol?v=2",
      }),
    ]);
  });

  it("keeps rooms without messages from that author untouched", () => {
    const messages = {
      r1: [makeMessage()],
      r2: [makeMessage({ id: "m2", roomId: "r2", userId: "u2", username: "rafa" })],
    };

    expect(updateMessageProfiles(messages, receiveProfileFrame(makeFrameData()))["r2"]).toBe(
      messages.r2,
    );
  });

  it("returns the same messages when the echo repeats what is already shown", () => {
    const update = receiveProfileFrame(makeFrameData());
    const messages = updateMessageProfiles({ r1: [makeMessage()] }, update);

    expect(updateMessageProfiles(messages, update)).toBe(messages);
  });

  it("changes only the avatar when the update has no name", () => {
    const messages = { r1: [makeMessage({ displayName: "Carol", avatarURL: "/a?v=1" })] };

    expect(
      updateMessageProfiles(messages, { userId: CAROL_ID, username: "carol", avatarURL: "" })["r1"],
    ).toEqual([makeMessage({ displayName: "Carol", avatarURL: "" })]);
  });
});

describe("profileUpdateFromUser", () => {
  it("maps the profile returned by the API", () => {
    expect(profileUpdateFromUser(makeUserProfile())).toEqual({
      userId: CAROL_ID,
      username: "carol",
      displayName: "Carol",
      avatarURL: "/api/avatars/carol?v=1",
      statusText: "",
      bio: "Bio antiga.",
    });
  });

  it("leaves out what the API did not send", () => {
    expect(profileUpdateFromUser({ id: CAROL_ID, username: "carol" })).toEqual({
      userId: CAROL_ID,
      username: "carol",
    });
  });
});

describe("withLiveProfile", () => {
  it("puts the live name, avatar, status and bio over the fetched profile", () => {
    const live = makeProfile({
      displayName: "Carol Dias",
      avatarURL: "/api/avatars/carol?v=2",
      statusText: "desenhando",
      bio: "Ilustradora.",
    });

    expect(withLiveProfile(makeUserProfile(), live)).toEqual({
      id: CAROL_ID,
      username: "carol",
      display_name: "Carol Dias",
      bio: "Ilustradora.",
      status_text: "desenhando",
      avatar_url: "/api/avatars/carol?v=2",
    });
  });

  it("keeps the fetched bio when the live profile has none", () => {
    expect(withLiveProfile(makeUserProfile(), makeProfile()).bio).toBe("Bio antiga.");
  });
});

describe("callTilesWithProfiles", () => {
  const tile = { identity: CAROL_ID, name: "carol", isLocal: false, isAway: false };

  it("shows the live display name and avatar on the tile", () => {
    const profiles = applyProfileUpdate({}, receiveProfileFrame(makeFrameData()));

    expect(callTilesWithProfiles([tile], profiles)).toEqual([
      {
        ...tile,
        name: "Carol Dias",
        username: "carol",
        avatarURL: "/api/avatars/carol?v=2",
      },
    ]);
  });

  it("falls back to the call name when there is no display name", () => {
    const profiles = { [CAROL_ID]: makeProfile({ displayName: "" }) };

    expect(callTilesWithProfiles([tile], profiles)[0]?.name).toBe("carol");
  });

  it("leaves the tile as it is when the person has no profile", () => {
    expect(callTilesWithProfiles([tile], {})).toEqual([tile]);
  });
});

const makeHistoryMessage = (overrides: Partial<HistoryMessage> = {}): HistoryMessage => ({
  id: "m1",
  content: "oi",
  created_at: "2026-08-13T00:00:00Z",
  user_id: CAROL_ID,
  username: "carol",
  display_name: "Carol",
  avatar_url: "/api/avatars/carol?v=1",
  ...overrides,
});

const makeUpdate = (overrides: Partial<ProfileUpdate> = {}): ProfileUpdate => ({
  userId: CAROL_ID,
  username: "carol",
  displayName: "Carol Dias",
  avatarURL: "/api/avatars/carol?v=2",
  statusText: "desenhando",
  ...overrides,
});

const makePendingFetch = <T>() => {
  let land: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => {
    land = resolve;
  });
  return { promise, land };
};

describe("collectProfileUpdatesDuring", () => {
  it("collects what arrives while the task is running", async () => {
    const journal = createProfileJournal();
    const fetch = makePendingFetch<string>();
    const collecting = collectProfileUpdatesDuring(journal, () => fetch.promise);
    journal.record(makeUpdate());
    fetch.land("pronto");
    expect(await collecting).toEqual({ result: "pronto", updates: [makeUpdate()] });
  });

  it("leaves out what arrived before the task started", async () => {
    const journal = createProfileJournal();
    journal.record(makeUpdate());
    const collected = await collectProfileUpdatesDuring(journal, async () => "pronto");
    expect(collected.updates).toEqual([]);
  });

  it("leaves out what arrives after the task finished", async () => {
    const journal = createProfileJournal();
    const collected = await collectProfileUpdatesDuring(journal, async () => "pronto");
    journal.record(makeUpdate());
    expect(collected.updates).toEqual([]);
  });

  it("stops collecting when the task fails", async () => {
    const release = vi.fn();
    const journal = { record: vi.fn(), capture: () => ({ updates: [], release }) };
    const failure = new TypeError("Failed to fetch");
    await expect(collectProfileUpdatesDuring(journal, () => Promise.reject(failure))).rejects.toBe(
      failure,
    );
    expect(release).toHaveBeenCalledTimes(1);
  });
});

describe("fetchPageWithLiveProfiles", () => {
  it("puts the name and avatar changed during the fetch over the fetched author", async () => {
    const journal = createProfileJournal();
    const fetch = makePendingFetch<{ messages: HistoryMessage[]; nextBefore: string | null }>();
    const loading = fetchPageWithLiveProfiles({ journal, fetchPage: () => fetch.promise });
    journal.record(makeUpdate());
    fetch.land({ messages: [makeHistoryMessage()], nextBefore: "cursor-1" });
    expect(await loading).toEqual({
      messages: [
        makeHistoryMessage({ display_name: "Carol Dias", avatar_url: "/api/avatars/carol?v=2" }),
      ],
      nextBefore: "cursor-1",
    });
  });

  it("keeps the last of several changes received during the fetch", async () => {
    const journal = createProfileJournal();
    const fetch = makePendingFetch<{ messages: HistoryMessage[] }>();
    const loading = fetchPageWithLiveProfiles({ journal, fetchPage: () => fetch.promise });
    journal.record(makeUpdate({ displayName: "Carol D." }));
    journal.record(makeUpdate({ displayName: "Carolina" }));
    fetch.land({ messages: [makeHistoryMessage()] });
    expect((await loading).messages[0]?.display_name).toBe("Carolina");
  });

  it("keeps messages of other authors as fetched", async () => {
    const journal = createProfileJournal();
    const fetch = makePendingFetch<{ messages: HistoryMessage[] }>();
    const fromLuan = makeHistoryMessage({ id: "m2", user_id: "u2", username: "luan" });
    const loading = fetchPageWithLiveProfiles({ journal, fetchPage: () => fetch.promise });
    journal.record(makeUpdate());
    fetch.land({ messages: [fromLuan] });
    expect((await loading).messages[0]).toBe(fromLuan);
  });

  it("changes only the avatar when the update has no name", async () => {
    const journal = createProfileJournal();
    const fetch = makePendingFetch<{ messages: HistoryMessage[] }>();
    const loading = fetchPageWithLiveProfiles({ journal, fetchPage: () => fetch.promise });
    journal.record({ userId: CAROL_ID, username: "carol", avatarURL: "/api/avatars/carol?v=3" });
    fetch.land({ messages: [makeHistoryMessage()] });
    expect((await loading).messages).toEqual([
      makeHistoryMessage({ avatar_url: "/api/avatars/carol?v=3" }),
    ]);
  });

  it("returns the page as fetched when nothing changed meanwhile", async () => {
    const journal = createProfileJournal();
    const page = { messages: [makeHistoryMessage()], nextBefore: null };
    const loaded = await fetchPageWithLiveProfiles({ journal, fetchPage: async () => page });
    expect(loaded).toBe(page);
  });
});
