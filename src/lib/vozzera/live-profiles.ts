import type { CallTile } from "@/lib/vozzera/away";
import type { UserProfile } from "@/lib/vozzera/profile";
import type { ChatMessage, HistoryMessage } from "@/lib/vozzera/types";

export type LiveProfile = {
  userId: string;
  username: string;
  displayName: string;
  avatarURL: string;
  statusText: string;
  bio?: string;
};

export type LiveProfiles = Record<string, LiveProfile>;

export type ProfileChanges = {
  displayName?: string | undefined;
  avatarURL?: string | undefined;
  statusText?: string | undefined;
  bio?: string | undefined;
};

export type ProfileUpdate = ProfileChanges & { userId: string; username: string };

type UserWithProfile = {
  id: string;
  username: string;
  display_name?: string | undefined;
  avatar_url?: string | undefined;
  status_text?: string | undefined;
  bio?: string | undefined;
};

type MessagesByRoom = Record<string, ChatMessage[]>;

function mergedProfile(current: LiveProfile | undefined, update: ProfileUpdate): LiveProfile {
  const bio = update.bio ?? current?.bio;
  const profile: LiveProfile = {
    userId: update.userId,
    username: update.username,
    displayName: update.displayName ?? current?.displayName ?? "",
    avatarURL: update.avatarURL ?? current?.avatarURL ?? "",
    statusText: update.statusText ?? current?.statusText ?? "",
  };
  if (bio === undefined) return profile;
  return { ...profile, bio };
}

function sameProfile(a: LiveProfile, b: LiveProfile): boolean {
  return (
    a.username === b.username &&
    a.displayName === b.displayName &&
    a.avatarURL === b.avatarURL &&
    a.statusText === b.statusText &&
    a.bio === b.bio
  );
}

export function applyProfileUpdate(profiles: LiveProfiles, update: ProfileUpdate): LiveProfiles {
  const current = profiles[update.userId];
  const next = mergedProfile(current, update);
  if (current && sameProfile(current, next)) return profiles;
  return { ...profiles, [update.userId]: next };
}

export function applyProfileUpdates(
  profiles: LiveProfiles,
  updates: ProfileUpdate[],
): LiveProfiles {
  return updates.reduce((next, update) => applyProfileUpdate(next, update), profiles);
}

export function profileUpdateFromUser(user: UserWithProfile): ProfileUpdate {
  return {
    userId: user.id,
    username: user.username,
    ...(user.display_name !== undefined && { displayName: user.display_name }),
    ...(user.avatar_url !== undefined && { avatarURL: user.avatar_url }),
    ...(user.status_text !== undefined && { statusText: user.status_text }),
    ...(user.bio !== undefined && { bio: user.bio }),
  };
}

function messageWithProfile(message: ChatMessage, update: ProfileUpdate): ChatMessage {
  if (message.userId !== update.userId) return message;
  const displayName = update.displayName ?? message.displayName ?? "";
  const avatarURL = update.avatarURL ?? message.avatarURL ?? "";
  const unchanged =
    displayName === (message.displayName ?? "") && avatarURL === (message.avatarURL ?? "");
  if (unchanged) return message;
  return { ...message, displayName, avatarURL };
}

function roomMessagesWithProfile(messages: ChatMessage[], update: ProfileUpdate): ChatMessage[] {
  const next = messages.map((message) => messageWithProfile(message, update));
  if (next.every((message, index) => message === messages[index])) return messages;
  return next;
}

export function updateMessageProfiles(
  messages: MessagesByRoom,
  update: ProfileUpdate,
): MessagesByRoom {
  const next = Object.fromEntries(
    Object.entries(messages).map(([roomId, entries]) => [
      roomId,
      roomMessagesWithProfile(entries, update),
    ]),
  );
  if (Object.keys(next).every((roomId) => next[roomId] === messages[roomId])) return messages;
  return next;
}

export function updateMessageProfilesWith(
  messages: MessagesByRoom,
  updates: ProfileUpdate[],
): MessagesByRoom {
  return updates.reduce((next, update) => updateMessageProfiles(next, update), messages);
}

export type ProfileUpdateCapture = { updates: ProfileUpdate[]; release: () => void };

export type ProfileJournal = {
  record: (update: ProfileUpdate) => void;
  capture: () => ProfileUpdateCapture;
};

export function createProfileJournal(): ProfileJournal {
  const captures = new Set<ProfileUpdate[]>();

  return {
    record: (update) => {
      for (const updates of captures) updates.push(update);
    },
    capture: () => {
      const updates: ProfileUpdate[] = [];
      captures.add(updates);
      return { updates, release: () => captures.delete(updates) };
    },
  };
}

export async function collectProfileUpdatesDuring<T>(
  journal: ProfileJournal,
  task: () => Promise<T>,
): Promise<{ result: T; updates: ProfileUpdate[] }> {
  const capture = journal.capture();

  try {
    const result = await task();
    return { result, updates: [...capture.updates] };
  } finally {
    capture.release();
  }
}

function historyMessageWithProfile(message: HistoryMessage, update: ProfileUpdate): HistoryMessage {
  if (message.user_id !== update.userId) return message;
  return {
    ...message,
    ...(update.displayName !== undefined && { display_name: update.displayName }),
    ...(update.avatarURL !== undefined && { avatar_url: update.avatarURL }),
  };
}

function historyWithProfiles(messages: HistoryMessage[], updates: ProfileUpdate[]) {
  return messages.map((message) =>
    updates.reduce((next, update) => historyMessageWithProfile(next, update), message),
  );
}

type HistoryPage = { messages: HistoryMessage[] };

type LiveProfilePageFetch<Page extends HistoryPage> = {
  journal: ProfileJournal;
  fetchPage: () => Promise<Page>;
};

export async function fetchPageWithLiveProfiles<Page extends HistoryPage>({
  journal,
  fetchPage,
}: LiveProfilePageFetch<Page>): Promise<Page> {
  const { result: page, updates } = await collectProfileUpdatesDuring(journal, fetchPage);
  if (updates.length === 0) return page;
  return { ...page, messages: historyWithProfiles(page.messages, updates) };
}

export function withLiveProfile(profile: UserProfile, live: LiveProfile): UserProfile {
  return {
    ...profile,
    display_name: live.displayName,
    status_text: live.statusText,
    avatar_url: live.avatarURL,
    bio: live.bio ?? profile.bio,
  };
}

function tileWithProfile(tile: CallTile, profile: LiveProfile | undefined): CallTile {
  if (!profile) return tile;
  return {
    ...tile,
    name: profile.displayName || tile.name,
    username: profile.username,
    avatarURL: profile.avatarURL,
  };
}

export function callTilesWithProfiles(tiles: CallTile[], profiles: LiveProfiles): CallTile[] {
  return tiles.map((tile) => tileWithProfile(tile, profiles[tile.identity]));
}
