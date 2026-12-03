import type { OnlineUsers } from "@/lib/vozzera/chat";
import { collectProfileUpdatesDuring } from "@/lib/vozzera/live-profiles";
import type { ProfileJournal, ProfileUpdate } from "@/lib/vozzera/live-profiles";
import type { PresenceSnapshot } from "@/lib/vozzera/types";

type PresenceUser = NonNullable<PresenceSnapshot["online_users"]>[number];

function snapshotProfile(user: PresenceUser): ProfileUpdate {
  return {
    userId: user.user_id,
    username: user.username,
    displayName: user.display_name ?? "",
    avatarURL: user.avatar_url ?? "",
    statusText: user.status_text ?? "",
  };
}

export function presenceProfileUpdates(presence: PresenceSnapshot): ProfileUpdate[] {
  return [...(presence.online_users ?? []), ...(presence.offline_users ?? [])].map(snapshotProfile);
}

export function addUnknownPresenceUsers(
  users: OnlineUsers,
  presence: PresenceSnapshot,
): OnlineUsers {
  const snapshotUsers = [
    ...(presence.online_users ?? []).map((user) => ({ user, online: true })),
    ...(presence.offline_users ?? []).map((user) => ({ user, online: false })),
  ];
  const unknown = snapshotUsers.filter(({ user }) => !users[user.user_id]);
  if (unknown.length === 0) return users;

  return {
    ...users,
    ...Object.fromEntries(
      unknown.map(({ user, online }) => [
        user.user_id,
        { userId: user.user_id, username: user.username, online },
      ]),
    ),
  };
}

export type PresenceResync = { presence: PresenceSnapshot; updates: ProfileUpdate[] };

type PresenceResyncDeps = {
  fetchPresence: () => Promise<PresenceSnapshot>;
  journal: ProfileJournal;
  apply: (resync: PresenceResync) => void;
  wait: (ms: number) => Promise<void>;
  delayFor: (attempt: number) => number;
  isCancelled: () => boolean;
  isUnauthorizedError: (error: unknown) => boolean;
  onError: (error: unknown) => void;
};

type AttemptOutcome = "done" | "retry";

async function attemptPresenceResync(deps: PresenceResyncDeps): Promise<AttemptOutcome> {
  try {
    const { result: presence, updates } = await collectProfileUpdatesDuring(
      deps.journal,
      deps.fetchPresence,
    );
    if (deps.isCancelled()) return "done";

    deps.apply({ presence, updates: [...presenceProfileUpdates(presence), ...updates] });
    return "done";
  } catch (error) {
    if (deps.isCancelled()) return "done";
    if (deps.isUnauthorizedError(error)) return "done";

    deps.onError(error);
    return "retry";
  }
}

export async function resyncPresence(deps: PresenceResyncDeps): Promise<void> {
  for (let attempt = 0; !deps.isCancelled(); attempt += 1) {
    const outcome = await attemptPresenceResync(deps);
    if (outcome === "done") return;

    await deps.wait(deps.delayFor(attempt));
  }
}
