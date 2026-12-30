import {
  ChevronRight,
  Hash,
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  MonitorX,
  PhoneOff,
  Plus,
  Settings,
  Settings2,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  HeadphoneOff,
  Headphones,
} from "lucide-react";
import { memo, useRef, type KeyboardEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CallDuration } from "@/components/vozzera/CallDuration";
import { FantasmaMascot } from "@/components/vozzera/FantasmaMascot";
import { ParticipantMenu } from "@/components/vozzera/ParticipantMenu";
import { SpeakingRing } from "@/components/vozzera/SpeakingRing";
import type { AwayPresence } from "@/lib/vozzera/away";
import type { CallSessions } from "@/lib/vozzera/call-session";
import { VoicePresenceList } from "@/components/vozzera/VoicePresenceList";
import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";
import { RoomRowTooltip } from "@/components/vozzera/RoomRowTooltip";
import { cn } from "@/lib/utils";
import { labelWithShortcut } from "@/lib/vozzera/voice-shortcuts";
import { nextRoomIndex, type VoicePresence } from "@/lib/vozzera/chat";
import type { LiveProfiles } from "@/lib/vozzera/live-profiles";
import { dmKeyFor, dmPeerDisplayName } from "@/lib/vozzera/dm";
import type { DMConversation, Room } from "@/lib/vozzera/types";
import type { SocketStatus } from "@/lib/vozzera/useSocket";
import { useCanShareScreen } from "@/lib/vozzera/use-can-share-screen";
import type { ScreenShare, VoiceStatus } from "@/lib/vozzera/useVoice";
import type { CallParticipant } from "@/lib/vozzera/call-participants";
import { isParticipantLocallyInaudible, isParticipantMuted } from "@/lib/vozzera/voice";

type Props = {
  className?: string;
  loading?: boolean;
  rooms: Room[];
  dms?: DMConversation[];
  activeRoomId: string | null;
  activeDmId?: string | null;
  visibleVoiceRoomId: string | null;
  onSelectRoom: (room: Room) => void;
  onSelectDM?: (dm: DMConversation) => void;
  onSelectVoiceRoom: (room: Room) => void;
  onCreateRoom: () => void;
  canManageRooms: boolean;
  onOpenVoiceChat: (room: Room) => void;
  onOpenRoomSettings: (room: Room) => void;
  voiceChatOpen: boolean;
  settingsRoomId: string | null;
  onOpenSettings: () => void;
  username: string | null;
  currentUserId?: string | null | undefined;
  profiles?: LiveProfiles | undefined;
  status: SocketStatus;
  voiceStatus: VoiceStatus;
  voiceRoomId: string | null;
  voiceParticipants: CallParticipant[];
  voicePresence: VoicePresence;
  awayPresence: AwayPresence;
  callSessions: CallSessions;
  micEnabled: boolean;
  onToggleMic: () => void;
  cameraOn?: boolean;
  onToggleCamera?: () => void;
  onLeaveVoice: () => void;
  unread: Record<string, number>;
  volumes: Record<string, number>;
  screenShareVolumes: Record<string, number>;
  onSetVolume: (name: string, volume: number) => void;
  onSetScreenShareVolume: (name: string, volume: number) => void;
  onToggleLocalMute: (name: string) => void;
  onToggleLocalScreenShareMute: (name: string) => void;
  screenShareEnabled: boolean;
  onToggleScreenShare: () => void;
  screenShares: ScreenShare[];
  mutedParticipants: Record<string, boolean>;
  deafenedParticipants: Record<string, boolean>;
  deafen: boolean;
  onToggleDeafen: () => void;
};

const statusLabel: Record<SocketStatus, string> = {
  open: "conectado",
  connecting: "conectando",
  closed: "offline",
};

const STAFF_ONLY_NOTE = "Só para moderação";
const LEAVE_LABEL = "Sair da chamada";
const ROW_ACTION_PADDING = ["pr-2", "pr-10", "pr-[4.5rem]"] as const;

const statusColor: Record<SocketStatus, string> = {
  open: "bg-live",
  connecting: "bg-ink3",
  closed: "bg-danger",
};

function unreadSuffix(count: number): string {
  if (count <= 0) return "";
  return count === 1 ? " (1 não lida)" : ` (${count} não lidas)`;
}

function RoomRowActions({
  room,
  connected,
  chatOpen,
  unreadCount = 0,
  settingsOpen,
  canManageRooms,
  onOpenChat,
  onOpenSettings,
}: Readonly<{
  room: Room;
  connected: boolean;
  chatOpen: boolean;
  unreadCount?: number;
  settingsOpen: boolean;
  canManageRooms: boolean;
  onOpenChat?: () => void;
  onOpenSettings: () => void;
}>) {
  return (
    <div className="absolute right-0 top-1/2 z-10 flex -translate-y-1/2 items-center gap-0.5 pr-1 opacity-100 transition-opacity md:right-1 md:pointer-events-none md:opacity-0 md:group-hover:pointer-events-auto md:group-hover:opacity-100 md:group-focus-within:pointer-events-auto md:group-focus-within:opacity-100">
      {connected && onOpenChat && (
        <Button
          size="icon"
          variant="ghost"
          className={cn(
            "relative h-7 w-7 shrink-0 text-muted-foreground/60 transition-colors hover:bg-foreground/15 hover:text-foreground [&_svg]:size-4",
            (chatOpen || unreadCount > 0) && "text-primary hover:text-primary",
          )}
          onClick={onOpenChat}
        >
          <MessageSquare />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-medium leading-none tabular-nums text-primary-foreground"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
          <span className="sr-only">
            Chat da chamada {room.name}
            {unreadSuffix(unreadCount)}
          </span>
        </Button>
      )}
      {canManageRooms && (
        <Button
          size="icon"
          variant="ghost"
          className={cn(
            "h-7 w-7 shrink-0 text-muted-foreground/60 transition-colors hover:bg-foreground/15 hover:text-foreground [&_svg]:size-4",
            settingsOpen && "text-primary hover:text-primary",
          )}
          onClick={onOpenSettings}
        >
          <Settings />
          <span className="sr-only">Configurações da sala {room.name}</span>
        </Button>
      )}
    </div>
  );
}

function VoiceControlButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: Readonly<{
  label: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">
          <Button
            size="icon"
            variant="ghost"
            className={cn(
              "h-11 w-11 md:h-8 md:w-8 [&_svg]:size-5 md:[&_svg]:size-4.5",
              active && "text-destructive hover:text-destructive",
            )}
            onClick={onClick}
            disabled={disabled}
          >
            {children}
            <span className="sr-only">{label}</span>
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export const RoomSidebar = memo(function RoomSidebar({
  className,
  loading = false,
  rooms,
  dms = [],
  activeRoomId,
  activeDmId = null,
  visibleVoiceRoomId,
  onSelectRoom,
  onSelectDM,
  onSelectVoiceRoom,
  onCreateRoom,
  canManageRooms,
  onOpenVoiceChat,
  onOpenRoomSettings,
  voiceChatOpen,
  settingsRoomId,
  onOpenSettings,
  username,
  currentUserId,
  profiles = {},
  status,
  voiceStatus,
  voiceRoomId,
  voiceParticipants,
  voicePresence,
  awayPresence,
  callSessions,
  micEnabled,
  onToggleMic,
  cameraOn = false,
  onToggleCamera,
  onLeaveVoice,
  unread,
  volumes,
  screenShareVolumes,
  onSetVolume,
  onSetScreenShareVolume,
  onToggleLocalMute,
  onToggleLocalScreenShareMute,
  screenShareEnabled,
  onToggleScreenShare,
  screenShares,
  mutedParticipants,
  deafenedParticipants,
  deafen,
  onToggleDeafen,
}: Readonly<Props>) {
  const sidebarRef = useRef<HTMLElement>(null);
  const canShare = useCanShareScreen();
  const textRooms = rooms.filter((r) => !r.has_voice);
  const voiceRooms = rooms.filter((r) => r.has_voice);
  const currentVoiceRoom = voiceRooms.find((r) => r.id === voiceRoomId) ?? null;
  const showCallPanel = voiceStatus !== "idle" && voiceRoomId !== visibleVoiceRoomId;

  const focusRoom = (event: KeyboardEvent<HTMLButtonElement>, group: string) => {
    const buttons = Array.from(
      sidebarRef.current?.querySelectorAll<HTMLButtonElement>(`[data-room-nav="${group}"]`) ?? [],
    );
    const currentIndex = buttons.indexOf(event.currentTarget);
    const nextIndex = nextRoomIndex(event.key, currentIndex, buttons.length);

    if (nextIndex === null) return;

    event.preventDefault();
    buttons[nextIndex]?.focus();
  };

  if (loading) {
    return (
      <aside className={cn("flex w-60 shrink-0 flex-col bg-console", className)}>
        <div className="flex h-14 items-center justify-between px-4 pr-16 md:pr-4">
          <span className="flex items-center gap-2.5 text-lg font-medium tracking-[-0.02em] text-ink1">
            <FantasmaMascot variant="glifo" size={18} tile />
            <span>Vozzera</span>
          </span>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto p-2">
          <section>
            <Skeleton className="mb-2 ml-2 mt-1 h-3 w-14" />
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="mb-1.5 h-8 w-full rounded-nested" />
            ))}
          </section>
          <section>
            <Skeleton className="mb-2 ml-2 mt-1 h-3 w-14" />
            <Skeleton className="mb-1.5 h-8 w-full rounded-nested" />
            <Skeleton className="h-8 w-full rounded-nested" />
          </section>
          <section>
            <Skeleton className="mb-2 ml-2 mt-1 h-3 w-14" />
            <Skeleton className="mb-1.5 h-8 w-full rounded-nested" />
          </section>
        </nav>
        <div className="bg-void/50 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 space-y-1.5">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
            <Skeleton className="h-8 w-8 rounded-control" />
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside ref={sidebarRef} className={cn("flex w-60 shrink-0 flex-col bg-console", className)}>
      <div className="flex h-14 items-center justify-between px-4 pr-16 md:pr-4">
        <span className="flex items-center gap-2.5 text-lg font-medium tracking-[-0.02em] text-ink1">
          <FantasmaMascot variant="glifo" size={18} tile />
          <span>Vozzera</span>
        </span>
        {canManageRooms && (
          <Button
            size="icon"
            variant="ghost"
            className="h-11 w-11 rounded-control text-ink3 transition-colors hover:bg-hover hover:text-ink1 md:h-8 md:w-8 [&_svg]:size-5 md:[&_svg]:size-4.5"
            onClick={onCreateRoom}
          >
            <Plus />
            <span className="sr-only">Nova sala</span>
          </Button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto p-2">
        <section>
          <h2 className="px-2 py-1 text-xs font-medium text-ink3">Texto</h2>
          {textRooms.length === 0 && (
            <p className="px-2 py-1 text-xs text-ink3">Nenhuma sala ainda.</p>
          )}
          {textRooms.map((room) => (
            <div key={room.id} className="group relative rounded-nested py-0.5">
              <RoomRowTooltip name={room.name} note={room.staff_only ? STAFF_ONLY_NOTE : undefined}>
                <Button
                  variant="ghost"
                  data-room-nav="text"
                  onClick={() => onSelectRoom(room)}
                  onKeyDown={(event) => focusRoom(event, "text")}
                  className={`flex min-h-11 w-full min-w-0 justify-start gap-2 rounded-nested py-1 pl-2 text-[15px] leading-6 transition-colors md:h-8 md:min-h-8 [&_svg]:size-4.5 ${ROW_ACTION_PADDING[Number(canManageRooms)]} ${
                    room.id === activeRoomId
                      ? "bg-raised font-medium text-ink1 shadow-sheen"
                      : "text-ink2 hover:bg-hover hover:text-ink1"
                  }`}
                >
                  <Hash className="opacity-70" />
                  <span
                    data-room-name=""
                    className={unread[room.id] ? "truncate font-medium text-ink1" : "truncate"}
                  >
                    {room.name}
                  </span>
                  {room.staff_only && (
                    <span className="inline-flex shrink-0">
                      <Lock aria-hidden="true" className="size-3! text-ink3" />
                      <span className="sr-only">{STAFF_ONLY_NOTE}</span>
                    </span>
                  )}
                  {unread[room.id] ? (
                    <span className="ml-auto rounded-full bg-brand px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none tabular-nums text-brand-ink">
                      {unread[room.id]}
                    </span>
                  ) : null}
                </Button>
              </RoomRowTooltip>
              {canManageRooms && (
                <RoomRowActions
                  room={room}
                  connected={false}
                  chatOpen={false}
                  settingsOpen={settingsRoomId === room.id}
                  canManageRooms={canManageRooms}
                  onOpenSettings={() => onOpenRoomSettings(room)}
                />
              )}
            </div>
          ))}
        </section>

        <section>
          <h2 className="px-2 py-1 text-xs font-medium text-ink3">Voz</h2>
          {voiceRooms.length === 0 && (
            <p className="px-2 py-1 text-xs text-ink3">Nenhuma sala de voz.</p>
          )}
          {voiceRooms.map((room) => {
            const isConnected = room.id === voiceRoomId;
            const isSelected = room.id === visibleVoiceRoomId;
            const onlineParticipants = voicePresence[room.id] ?? [];
            const awayEntries = awayPresence[room.id] ?? [];
            const actionCount = Number(isConnected) + Number(canManageRooms);
            const isConnecting = isConnected && voiceStatus === "connecting";
            return (
              <div key={room.id} className="group flex flex-col rounded-nested py-0.5">
                <div className="relative">
                  <RoomRowTooltip
                    name={room.name}
                    note={room.staff_only ? STAFF_ONLY_NOTE : undefined}
                  >
                    <Button
                      variant="ghost"
                      data-room-nav="voice"
                      onClick={() => onSelectVoiceRoom(room)}
                      onKeyDown={(event) => focusRoom(event, "voice")}
                      className={`flex min-h-11 w-full min-w-0 items-center justify-start gap-2 rounded-nested py-1 pl-2 text-[15px] leading-6 transition-colors md:h-8 md:min-h-8 [&_svg]:size-4.5 ${ROW_ACTION_PADDING[actionCount]} ${
                        isSelected
                          ? "bg-raised font-medium text-ink1 shadow-sheen"
                          : "text-ink2 hover:bg-hover hover:text-ink1"
                      }`}
                    >
                      <Volume2 className="opacity-70" />
                      <span data-room-name="" className="truncate">
                        {room.name}
                      </span>
                      {room.staff_only && (
                        <span className="inline-flex shrink-0">
                          <Lock aria-hidden="true" className="size-3! text-ink3" />
                          <span className="sr-only">{STAFF_ONLY_NOTE}</span>
                        </span>
                      )}
                      <span className="ml-auto flex shrink-0 items-center gap-1">
                        {onlineParticipants.length > 0 && !isConnecting && (
                          <CallDuration
                            startedAt={callSessions[room.id] ?? null}
                            className="min-w-[7ch] text-right font-mono text-[11px] tabular-nums text-ink3"
                          />
                        )}
                        {unread[room.id] ? (
                          <span className="rounded-full bg-brand px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none tabular-nums text-brand-ink">
                            {unread[room.id]}
                          </span>
                        ) : null}
                        {isConnecting && (
                          <span className="inline-flex shrink-0 text-muted-foreground">
                            <Loader2
                              aria-hidden="true"
                              className="size-4! animate-spin motion-reduce:animate-none"
                            />
                            <span className="sr-only">Conectando…</span>
                          </span>
                        )}
                      </span>
                    </Button>
                  </RoomRowTooltip>
                  {(isConnected || canManageRooms) && (
                    <RoomRowActions
                      room={room}
                      connected={isConnected}
                      chatOpen={voiceChatOpen && isSelected}
                      unreadCount={unread[room.id] ?? 0}
                      settingsOpen={settingsRoomId === room.id}
                      canManageRooms={canManageRooms}
                      onOpenChat={() => onOpenVoiceChat(room)}
                      onOpenSettings={() => onOpenRoomSettings(room)}
                    />
                  )}
                </div>

                {isConnected && voiceStatus === "connected" && voiceParticipants.length > 0 && (
                  <ul className="mb-1 ml-8 mt-1 space-y-2">
                    {voiceParticipants.map(({ identity, name, isLocal, cameraOn }) => {
                      const displayName = profiles[identity]?.displayName || name;
                      const isMuted = isParticipantMuted({
                        identity,
                        isLocal,
                        micEnabled,
                        mutedParticipants,
                      });
                      const isStreaming = isLocal
                        ? screenShareEnabled
                        : screenShares.some((share) => share.identity === identity) ||
                          onlineParticipants.some(
                            (participant) =>
                              participant.user_id === identity && participant.streaming,
                          );
                      const isLocalMuted = !isLocal && volumes[identity] === 0;
                      const isLocallyInaudible = isParticipantLocallyInaudible(
                        isLocal,
                        volumes[identity],
                      );
                      const isScreenShareLocallyMuted =
                        !isLocal && screenShareVolumes[identity] === 0;

                      const row = (
                        <span className="flex min-w-0 items-center gap-2">
                          <SpeakingRing
                            identity={identity}
                            baseClassName="flex h-6 w-6 shrink-0 items-center justify-center rounded-[calc(var(--radius-nested)-0.25rem)] transition-[box-shadow] duration-150 motion-reduce:transition-none"
                            speakingClassName="shadow-[0_0_0_2px_var(--live)]"
                            idleClassName="shadow-none"
                          >
                            <ProfileAvatar
                              username={name}
                              avatarURL={profiles[identity]?.avatarURL}
                              className="h-6 w-6 rounded-[calc(var(--radius-nested)-0.25rem)] text-[10px]"
                            />
                          </SpeakingRing>
                          <span className="truncate">{displayName}</span>
                          {isMuted && <MicOff className="h-4 w-4 shrink-0 text-destructive" />}
                          {((isLocal && deafen) || deafenedParticipants[identity]) && (
                            <HeadphoneOff
                              aria-label={
                                isLocal
                                  ? "Você está no mudo total"
                                  : `${displayName} está no mudo total`
                              }
                              className="h-4 w-4 shrink-0 text-muted-foreground"
                            />
                          )}
                          {isStreaming && <MonitorUp className="h-4 w-4 shrink-0 text-primary" />}
                          {cameraOn && (
                            <Video
                              aria-label={
                                isLocal
                                  ? "Sua câmera está ligada"
                                  : `${name} está com a câmera ligada`
                              }
                              className="h-3 w-3 shrink-0 text-primary"
                            />
                          )}
                          {isLocallyInaudible && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="inline-flex shrink-0">
                                  <VolumeX
                                    aria-hidden="true"
                                    className="h-4 w-4 text-muted-foreground"
                                  />
                                  <span className="sr-only">Silenciado para você</span>
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>Silenciado para você</TooltipContent>
                            </Tooltip>
                          )}
                        </span>
                      );

                      return (
                        <li key={identity} className="text-sm text-muted-foreground">
                          {isLocal ? (
                            row
                          ) : (
                            <ParticipantMenu
                              name={displayName}
                              username={profiles[identity]?.username ?? name}
                              volume={volumes[identity] ?? 1}
                              screenShareVolume={screenShareVolumes[identity] ?? 1}
                              locallyMuted={isLocalMuted}
                              screenShareLocallyMuted={isScreenShareLocallyMuted}
                              isMuted={isMuted}
                              isStreaming={isStreaming}
                              identity={identity}
                              onSetVolume={(volume) => onSetVolume(identity, volume)}
                              onSetScreenShareVolume={(volume) =>
                                onSetScreenShareVolume(identity, volume)
                              }
                              onToggleLocalMute={() => onToggleLocalMute(identity)}
                              onToggleLocalScreenShareMute={() =>
                                onToggleLocalScreenShareMute(identity)
                              }
                            >
                              {row}
                            </ParticipantMenu>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {isConnected && voiceStatus === "connected" && voiceParticipants.length > 0 ? (
                  <VoicePresenceList
                    participants={[]}
                    profiles={profiles}
                    away={awayEntries.filter(
                      (entry) =>
                        !voiceParticipants.some(({ identity }) => identity === entry.userId),
                    )}
                  />
                ) : (
                  <VoicePresenceList
                    participants={onlineParticipants}
                    away={awayEntries}
                    profiles={profiles}
                  />
                )}
              </div>
            );
          })}
        </section>

        {dms.length > 0 && onSelectDM && (
          <section>
            <h2 className="px-2 py-1 text-xs font-medium text-muted-foreground">
              Mensagens diretas
            </h2>
            {dms.map((dm) => {
              const dmKey = dmKeyFor(dm.id);
              const dmUnread = unread[dmKey] ?? 0;
              const peerName = dmPeerDisplayName(dm.peer);
              const isSelected = dm.id === activeDmId;

              return (
                <div key={dm.id} className="group rounded-nested py-0.5">
                  <Button
                    variant="ghost"
                    data-dm-nav=""
                    onClick={() => onSelectDM(dm)}
                    className={`flex min-h-11 w-full min-w-0 items-center justify-start gap-2 rounded-nested py-1 pl-2 pr-2 text-[15px] leading-6 transition-colors md:h-8 md:min-h-8 ${
                      isSelected
                        ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                        : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                    }`}
                  >
                    <ProfileAvatar
                      username={dm.peer.username}
                      avatarURL={dm.peer.avatar_url}
                      className="h-6 w-6 shrink-0 rounded-[calc(var(--radius-nested)-0.25rem)] text-[10px]"
                    />
                    <span
                      className={
                        dmUnread > 0
                          ? "min-w-0 flex-1 truncate text-left font-medium text-sidebar-foreground"
                          : "min-w-0 flex-1 truncate text-left"
                      }
                    >
                      {peerName}
                    </span>
                    {dmUnread > 0 ? (
                      <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 font-mono text-xs font-medium leading-none tabular-nums text-primary-foreground">
                        {dmUnread}
                      </span>
                    ) : (
                      <ChevronRight
                        aria-hidden="true"
                        className="size-3.5! shrink-0 opacity-40 transition-opacity group-hover:opacity-80"
                      />
                    )}
                  </Button>
                </div>
              );
            })}
          </section>
        )}
      </nav>

      {currentVoiceRoom && showCallPanel && (
        <div className="mx-2 mb-2 rounded-panel bg-panel px-3 py-2.5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-live">
                {voiceStatus === "connected" ? "Voz conectada" : "Conectando…"}
              </p>
              <p className="truncate text-xs text-ink2">{currentVoiceRoom.name}</p>
            </div>
            <div className="flex shrink-0 items-center">
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="hidden md:inline-flex">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-11 w-11 md:h-8 md:w-8 [&_svg]:size-5 md:[&_svg]:size-4.5"
                        onClick={onToggleScreenShare}
                        disabled={voiceStatus !== "connected" || !canShare}
                      >
                        {screenShareEnabled ? <MonitorX /> : <MonitorUp />}
                        <span className="sr-only">
                          {screenShareEnabled ? "Parar de compartilhar tela" : "Compartilhar tela"}
                        </span>
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {canShare
                      ? screenShareEnabled
                        ? "Parar de compartilhar tela"
                        : "Compartilhar tela"
                      : "Compartilhar tela não é suportado neste dispositivo"}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <VoiceControlButton
                label={labelWithShortcut(
                  deafen ? "Parar de ensurdecer" : "Ensurdecer",
                  "toggle-deafen",
                )}
                active={deafen}
                disabled={voiceStatus !== "connected"}
                onClick={onToggleDeafen}
              >
                {deafen ? <HeadphoneOff /> : <Headphones />}
              </VoiceControlButton>
              <VoiceControlButton
                label={labelWithShortcut(micEnabled ? "Mutar" : "Desmutar", "toggle-mic")}
                active={!micEnabled}
                disabled={voiceStatus !== "connected"}
                onClick={onToggleMic}
              >
                {micEnabled ? <Mic /> : <MicOff />}
              </VoiceControlButton>
              {cameraOn && onToggleCamera && (
                <VoiceControlButton
                  label="Desligar câmera"
                  active
                  disabled={voiceStatus !== "connected"}
                  onClick={onToggleCamera}
                >
                  <VideoOff className="h-4 w-4" />
                </VoiceControlButton>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon"
                    variant="destructive"
                    className="ml-1 h-11 w-11 md:h-8 md:w-8 [&_svg]:size-5 md:[&_svg]:size-4.5"
                    onClick={onLeaveVoice}
                  >
                    <PhoneOff />
                    <span className="sr-only">{LEAVE_LABEL}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{LEAVE_LABEL}</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>
      )}

      <div className="bg-void/50 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <ProfileAvatar
              username={username ?? "você"}
              avatarURL={currentUserId ? profiles[currentUserId]?.avatarURL : undefined}
              className="h-8 w-8 shrink-0 rounded-[calc(var(--radius-panel)-0.5rem)] text-xs"
            />
            <div className="min-w-0">
              <p className="truncate text-[15px] font-medium text-ink1">
                {(currentUserId && profiles[currentUserId]?.displayName) || username || "você"}
              </p>
              <p className="flex items-center gap-1.5 text-xs text-ink2">
                <span className={`inline-block h-2 w-2 rounded-full ${statusColor[status]}`} />
                {statusLabel[status]}
              </p>
            </div>
          </div>
          <Button
            size="icon"
            variant="ghost"
            className="h-11 w-11 rounded-control text-ink3 transition-colors hover:bg-hover hover:text-ink1 md:h-8 md:w-8 [&_svg]:size-5 md:[&_svg]:size-4.5"
            onClick={onOpenSettings}
          >
            <Settings2 />
            <span className="sr-only">Configurações</span>
          </Button>
        </div>
      </div>
    </aside>
  );
});
