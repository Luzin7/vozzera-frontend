import { MonitorUp } from "lucide-react";

import { AWAY_TOOLTIP_TEXT, sidebarEntriesFor } from "@/lib/vozzera/away";
import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";
import type { LiveProfiles } from "@/lib/vozzera/live-profiles";
import type { AwayEntry, VoiceParticipant } from "@/lib/vozzera/types";

type Props = {
  participants: VoiceParticipant[];
  away: AwayEntry[];
  profiles?: LiveProfiles | undefined;
};

export function VoicePresenceList({ participants, away, profiles = {} }: Readonly<Props>) {
  const entries = sidebarEntriesFor(participants, away);
  if (entries.length === 0) return null;

  return (
    <ul aria-label="Participantes na chamada" className="mb-1 ml-8 mt-1 space-y-2">
      {entries.map((entry) => (
        <li
          key={entry.userId}
          title={entry.isAway ? AWAY_TOOLTIP_TEXT : undefined}
          className={`flex items-center gap-2 min-w-0 text-sm text-muted-foreground ${
            entry.isAway ? "opacity-50" : ""
          }`}
        >
          <span className="relative shrink-0">
            <ProfileAvatar
              username={entry.username}
              avatarURL={profiles[entry.userId]?.avatarURL}
              className="h-6 w-6 rounded-md text-[10px]"
            />
            {entry.isAway ? (
              <span
                aria-hidden="true"
                className="absolute -right-1.5 -top-1.5 font-mono text-[10px] font-semibold text-muted-foreground"
              >
                zzz
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="absolute bottom-0 right-0 h-2 w-2 rounded-full border border-sidebar bg-primary"
              />
            )}
          </span>
          <span className="truncate">{profiles[entry.userId]?.displayName || entry.username}</span>
          {participants.some(
            (participant) => participant.user_id === entry.userId && participant.streaming,
          ) && (
            <span title="Transmitindo" aria-label="Transmitindo">
              <MonitorUp aria-hidden="true" className="h-4 w-4 text-primary" />
            </span>
          )}
          {entry.isAway && <span className="sr-only">{AWAY_TOOLTIP_TEXT}</span>}
        </li>
      ))}
    </ul>
  );
}
