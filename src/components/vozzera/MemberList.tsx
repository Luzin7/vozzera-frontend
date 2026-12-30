import { cn } from "@/lib/utils";
import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";
import { ProfileCardTrigger } from "@/components/vozzera/ProfileCardTrigger";
import type { OnlineUser, OnlineUsers } from "@/lib/vozzera/chat";
import type { LiveProfile, LiveProfiles } from "@/lib/vozzera/live-profiles";

type Props = {
  className?: string;
  onlineUsers: OnlineUsers;
  profiles: LiveProfiles;
  currentUserId: string | null;
};

function sortUsersByUsername(users: OnlineUser[]) {
  return [...users].sort((a, b) =>
    a.username.localeCompare(b.username, "pt-BR", { sensitivity: "base" }),
  );
}

type RowProps = { user: OnlineUser; profile: LiveProfile | undefined };

function MemberRow({ user, profile }: Readonly<RowProps>) {
  return (
    <ProfileCardTrigger
      userId={user.userId}
      username={user.username}
      displayName={profile?.displayName}
      className={cn(
        "flex h-10 w-full items-center gap-3 rounded-panel px-2 text-left text-[15px] hover:bg-sidebar-accent/60",
        !user.online && "opacity-60",
      )}
    >
      <span className="relative shrink-0">
        <ProfileAvatar
          username={user.username}
          avatarURL={profile?.avatarURL}
          className="h-8 w-8 rounded-[calc(var(--radius-panel)-0.5rem)] text-xs"
        />
        <span
          aria-hidden="true"
          className={cn(
            "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-sidebar",
            user.online ? "bg-primary" : "bg-muted-foreground",
          )}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate leading-tight text-sidebar-foreground">
          {profile?.displayName || user.username}
        </span>
        {profile?.statusText && (
          <span className="block truncate text-xs leading-tight text-muted-foreground">
            {profile.statusText}
          </span>
        )}
      </span>
    </ProfileCardTrigger>
  );
}

export function MemberList({ className, onlineUsers, profiles }: Readonly<Props>) {
  const users = sortUsersByUsername(Object.values(onlineUsers));
  const online = users.filter((user) => user.online);
  const offline = users.filter((user) => !user.online);

  return (
    <aside
      className={cn(
        "flex w-60 shrink-0 flex-col border-l border-border bg-sidebar py-3",
        className,
      )}
    >
      <h2 className="mb-2 px-4 text-xs font-semibold text-muted-foreground">
        Por aqui ({online.length})
      </h2>
      {users.length === 0 && <p className="px-4 text-sm text-muted-foreground">Nenhum membro.</p>}
      <nav className="flex-1 overflow-y-auto px-2">
        <ul aria-label="Membros online" className="space-y-0.5">
          {online.map((user) => (
            <li key={user.userId}>
              <MemberRow user={user} profile={profiles[user.userId]} />
            </li>
          ))}
        </ul>
        {offline.length > 0 && (
          <h3 className="mb-1 mt-4 px-2 py-1 text-xs font-semibold text-muted-foreground">
            Offline ({offline.length})
          </h3>
        )}
        <ul aria-label="Membros offline" className="space-y-0.5">
          {offline.map((user) => (
            <li key={user.userId}>
              <MemberRow user={user} profile={profiles[user.userId]} />
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
