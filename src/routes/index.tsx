import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, Command as CommandIcon, Menu, Settings, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { AppViewport } from "@/components/vozzera/AppViewport";
import { AuthForm } from "@/components/vozzera/AuthForm";
import { CommandPalette } from "@/components/vozzera/CommandPalette";
import { ConnectionStatusBanner } from "@/components/vozzera/ConnectionStatusBanner";
import { CreateRoomDialog } from "@/components/vozzera/CreateRoomDialog";
import { EmailRequiredScreen } from "@/components/vozzera/EmailRequiredScreen";
import { MemberList } from "@/components/vozzera/MemberList";
import { MessageComposer } from "@/components/vozzera/MessageComposer";
import { MessageList } from "@/components/vozzera/MessageList";
import { MessageSearchField } from "@/components/vozzera/MessageSearchField";
import { NotificationsNudge } from "@/components/vozzera/NotificationsNudge";
import { RoomSettingsView } from "@/components/vozzera/RoomSettingsView";
import { RoomSidebar } from "@/components/vozzera/RoomSidebar";
import { ServerUnavailableScreen } from "@/components/vozzera/ServerUnavailableScreen";
import { VoiceChatDock } from "@/components/vozzera/VoiceChatDock";
import { VoiceMiniWindow } from "@/components/vozzera/VoiceMiniWindow";
import { WhatsNewDialog } from "@/components/vozzera/WhatsNewDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOnline } from "@/hooks/useOnline";
import { totalUnread, shouldShowReconnectingBanner, typingIndicatorText } from "@/lib/vozzera/chat";
import { filterMessagesByQuery } from "@/lib/vozzera/message-search";
import type { ChatMessage, Room } from "@/lib/vozzera/types";
import { callTilesForView } from "@/lib/vozzera/away";
import { requiresEmailSetup } from "@/lib/vozzera/auth-validation";
import {
  notificationPermissionState,
  readNotificationsNudgeAsked,
  shouldShowNotificationsNudge,
  writeNotificationsNudgeAsked,
} from "@/lib/vozzera/notifications";
import { useEditLastRequest } from "@/lib/vozzera/use-edit-last-request";
import { useInactivity } from "@/lib/vozzera/use-inactivity";
import { useAppBadge } from "@/lib/vozzera/use-app-badge";
import { useInstallPrompt } from "@/lib/vozzera/use-install-prompt";
import { useVoiceMiniWindow } from "@/lib/vozzera/use-voice-mini-window";
import { useChangelog } from "@/lib/vozzera/useChangelog";
import { useChat } from "@/lib/vozzera/useChat";
import type { AwayEndedEvent } from "@/lib/vozzera/useChat";
import { useVoice } from "@/lib/vozzera/useVoice";
import { useVoiceShortcuts } from "@/lib/vozzera/use-voice-shortcuts";

const VoiceCallView = lazy(() =>
  import("@/components/vozzera/VoiceCallView").then((m) => ({ default: m.VoiceCallView })),
);
const ScreenShareDialog = lazy(() =>
  import("@/components/vozzera/ScreenShareDialog").then((m) => ({ default: m.ScreenShareDialog })),
);
const SettingsDialog = lazy(() =>
  import("@/components/vozzera/SettingsDialog").then((m) => ({ default: m.SettingsDialog })),
);

const title = "Vozzera — servidor privado de chat e voz";
const description =
  "Chat em tempo real por convite: salas de texto, histórico e mensagens ao vivo para você e seus amigos.";
const notifyError = (message: string) => toast.error(message, { id: message });
const offlineBanner = "Você está offline. A conexão volta sozinha.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const awayEndedRef = useRef<(event: AwayEndedEvent) => void>(() => undefined);
  const handleAwayEndedEvent = useCallback(
    (event: AwayEndedEvent) => awayEndedRef.current(event),
    [],
  );
  const {
    username,
    email,
    currentUserId,
    authed,
    sessionUnavailable,
    retrySession,
    rooms,
    canManageRooms,
    canModerateMessages,
    activeRoom,
    messages,
    banner,
    loadingHistory,
    historyStatus,
    retryHistory,
    olderHistory,
    loadOlder,
    drafts,
    unread,
    unreadMarker,
    typingUsers,
    voicePresence,
    awayPresence,
    callSessions,
    awayPresenceRef,
    voicePresenceRef,
    setAwayIntent,
    dropAwayIntent,
    resendAwayIntent,
    onlineUsers,
    socketStatus,
    openRoom,
    createRoom,
    updateRoom,
    deleteRoom,
    deleteMessage,
    logout,
    authenticate,
    dismissBanner,
    showBanner,
    updateEmail,
    notificationsEnabled,
    toggleNotifications,
    soundEnabled,
    toggleSound,
    sendMessage,
    setTyping,
    dismissUnreadMarker,
  } = useChat({ onAwayEnded: handleAwayEndedEvent });
  const {
    shouldShow: shouldShowChangelog,
    releases: unseenChangelogReleases,
    dismiss: dismissChangelog,
  } = useChangelog(authed === true);
  const [roomDialogOpen, setRoomDialogOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [screenShareOpen, setScreenShareOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [visibleVoiceRoomId, setVisibleVoiceRoomId] = useState<string | null>(null);
  const [voiceChatOpen, setVoiceChatOpen] = useState(false);
  const [settingsRoomId, setSettingsRoomId] = useState<string | null>(null);
  const [nudgeAsked, setNudgeAsked] = useState(false);
  const [clientReady, setClientReady] = useState(false);
  const [hasConnected, setHasConnected] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pendingSearchFocusRef = useRef(false);
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const isOnline = useOnline();
  const voice = useVoice();
  const { error: voiceError, clearError: clearVoiceError } = voice;
  const { request: editLastRequest, requestEditLast } = useEditLastRequest();
  const {
    screenShareEnabled,
    activeRoomId: voiceActiveRoomId,
    returnToRoom,
    connect,
    disconnect,
    setScreenShare,
    reduceScreenQuality,
    ensureKrispLoaded,
    toggleDeafen,
    toggleMic,
  } = voice;
  const voiceAwayRoomId = voice.awayInfo?.roomId ?? null;
  const voiceExitNoticeRoomId = voice.exitNotice?.roomId ?? null;

  const handleDeleteMessage = useCallback(
    (message: ChatMessage) => void deleteMessage(message),
    [deleteMessage],
  );

  const handleSendMessage = useCallback(
    (content: string) => {
      if (!activeRoom) return;
      sendMessage(activeRoom.id, content, replyingTo?.id);
      setReplyingTo(null);
    },
    [activeRoom, sendMessage, replyingTo],
  );

  const handleReplyMessage = useCallback((message: ChatMessage) => setReplyingTo(message), []);

  const handleCancelReply = useCallback(() => setReplyingTo(null), []);

  const handleSelectRoom = useCallback(
    (room: Room) => {
      setSidebarOpen(false);
      setVisibleVoiceRoomId(null);
      setVoiceChatOpen(false);
      setSettingsRoomId(null);
      setSearchQuery("");
      setReplyingTo(null);
      void openRoom(room);
    },
    [openRoom],
  );

  const handleRoomMention = useCallback(
    (roomName: string) => {
      const room = rooms.find((r) => r.name === roomName);
      if (room) handleSelectRoom(room);
    },
    [rooms, handleSelectRoom],
  );

  const handleSelectVoiceRoom = useCallback(
    (room: Room) => {
      setSidebarOpen(false);
      dismissBanner();
      setVisibleVoiceRoomId(room.id);
      setVoiceChatOpen(false);
      setSettingsRoomId(null);
      if (voiceActiveRoomId === room.id) return;
      if (voiceAwayRoomId === room.id || voiceExitNoticeRoomId === room.id) return;
      void connect(room.id);
    },
    [dismissBanner, voiceActiveRoomId, voiceAwayRoomId, voiceExitNoticeRoomId, connect],
  );

  const handleOpenVoiceChat = useCallback(
    (room: Room) => {
      setSidebarOpen(false);
      setVisibleVoiceRoomId(room.id);
      const next = !(voiceChatOpen && visibleVoiceRoomId === room.id);
      setVoiceChatOpen(next);
      if (next) void openRoom(room);
    },
    [voiceChatOpen, visibleVoiceRoomId, openRoom],
  );

  const handleOpenRoomSettings = useCallback((room: Room) => {
    setSidebarOpen(false);
    setSettingsRoomId(room.id);
  }, []);

  const handleCloseRoomSettings = useCallback(() => setSettingsRoomId(null), []);

  const handleCreateRoom = useCallback(() => {
    setSidebarOpen(false);
    setRoomDialogOpen(true);
  }, []);

  const focusMessageSearch = useCallback(() => {
    pendingSearchFocusRef.current = true;
    setPaletteOpen(false);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchQuery("");
    searchInputRef.current?.focus();
  }, []);

  const handleSaveRoom = useCallback(
    (roomId: string, input: { name: string; staffOnly: boolean }) => updateRoom(roomId, input),
    [updateRoom],
  );

  const handleDeleteRoomForSettings = useCallback(
    (roomId: string) => deleteRoom(roomId),
    [deleteRoom],
  );

  const handleToggleMic = useCallback(() => toggleMic(), [toggleMic]);

  const handleLeaveVoice = useCallback(() => {
    setVisibleVoiceRoomId(null);
    setVoiceChatOpen(false);
    void disconnect();
  }, [disconnect]);

  const handleToggleScreenShare = useCallback(() => {
    if (screenShareEnabled) {
      void setScreenShare(false);
      return;
    }
    setScreenShareOpen(true);
  }, [screenShareEnabled, setScreenShare]);

  const handleToggleDeafen = useCallback(() => toggleDeafen(), [toggleDeafen]);

  const installPrompt = useInstallPrompt();
  const appBadge = useAppBadge(totalUnread(unread));
  const miniWindow = useVoiceMiniWindow({
    active: voice.status === "connected",
    onError: notifyError,
  });
  useVoiceShortcuts({
    enabled: voice.status === "connected",
    miniWindowContainer: miniWindow.container,
    onToggleMic: handleToggleMic,
    onToggleDeafen: handleToggleDeafen,
  });
  const inactivity = useInactivity({
    enabled: authed === true,
    voice,
    currentUserId,
    awayPresenceRef,
    voicePresenceRef,
    notificationsEnabled,
    miniWindowContainer: miniWindow.container,
    setAwayIntent,
    dropAwayIntent,
    resendAwayIntent,
  });
  awayEndedRef.current = inactivity.handleAwayEnded;
  const callTileRoomId = voice.activeRoomId ?? voice.awayInfo?.roomId ?? null;
  const callTiles = useMemo(
    () =>
      callTilesForView({
        status: voice.status,
        liveKit: voice.participants,
        presence: callTileRoomId ? (voicePresence[callTileRoomId] ?? []) : [],
        away: callTileRoomId ? (awayPresence[callTileRoomId] ?? []) : [],
        own: currentUserId && username ? { userId: currentUserId, username } : null,
      }),
    [
      voice.status,
      voice.participants,
      callTileRoomId,
      voicePresence,
      awayPresence,
      currentUserId,
      username,
    ],
  );
  const miniWindowRoomName = rooms.find((room) => room.id === voiceActiveRoomId)?.name ?? "";

  const handleLogout = useCallback(() => {
    setSettingsOpen(false);
    void disconnect();
    void logout();
  }, [disconnect, logout]);

  const handleOpenSettings = useCallback(() => {
    setSidebarOpen(false);
    setSettingsOpen(true);
  }, []);

  const dismissNotificationsNudge = useCallback(() => {
    writeNotificationsNudgeAsked(typeof localStorage === "undefined" ? null : localStorage, true);
    setNudgeAsked(true);
  }, []);

  const enableNotificationsFromNudge = useCallback(() => {
    dismissNotificationsNudge();
    void toggleNotifications();
  }, [dismissNotificationsNudge, toggleNotifications]);

  useEffect(() => {
    setNudgeAsked(
      readNotificationsNudgeAsked(typeof localStorage === "undefined" ? null : localStorage),
    );
    setClientReady(true);
  }, []);

  useEffect(() => {
    if (!voiceError) return;
    toast.error(voiceError, { id: voiceError });
    clearVoiceError();
  }, [voiceError, clearVoiceError]);

  useEffect(() => {
    if (settingsOpen) void ensureKrispLoaded();
  }, [settingsOpen, ensureKrispLoaded]);

  useEffect(() => {
    if (!isOnline) {
      showBanner(offlineBanner);
      return;
    }

    if (banner === offlineBanner) dismissBanner();
  }, [isOnline, banner, showBanner, dismissBanner]);

  useEffect(() => {
    if (isMobile) return;
    setSidebarOpen(false);
  }, [isMobile]);

  useEffect(() => {
    setSearchQuery("");
    setReplyingTo(null);
  }, [activeRoom?.id]);

  useEffect(() => {
    if (paletteOpen || !pendingSearchFocusRef.current) return;

    pendingSearchFocusRef.current = false;
    const frame = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [paletteOpen]);

  useEffect(() => {
    if (!voiceActiveRoomId) return;
    if (rooms.some((room) => room.id === voiceActiveRoomId)) return;

    setVisibleVoiceRoomId(null);
    setVoiceChatOpen(false);
    void disconnect();
  }, [rooms, voiceActiveRoomId, disconnect]);

  useEffect(() => {
    const parkedRoomId = voiceAwayRoomId ?? voiceExitNoticeRoomId;
    if (!parkedRoomId || rooms.some((room) => room.id === parkedRoomId)) return;

    setVisibleVoiceRoomId(null);
    void disconnect();
  }, [rooms, voiceAwayRoomId, voiceExitNoticeRoomId, disconnect]);

  useEffect(() => {
    if (voice.status !== "idle") return;
    if (!activeRoom?.has_voice) return;

    const fallback = rooms.find((room) => !room.has_voice);
    if (!fallback) return;
    void openRoom(fallback);
  }, [voice.status, activeRoom, rooms, openRoom]);

  const activeMessages = useMemo(() => {
    if (!activeRoom) return [];
    return messages[activeRoom.id] ?? [];
  }, [messages, activeRoom]);
  const filteredMessages = useMemo(
    () => filterMessagesByQuery(activeMessages, searchQuery),
    [activeMessages, searchQuery],
  );
  const textRooms = useMemo(() => rooms.filter((room) => !room.has_voice), [rooms]);

  useEffect(() => {
    if (!replyingTo) return;
    const targetExists = activeMessages.some((message) => message.id === replyingTo.id);
    if (!targetExists) setReplyingTo(null);
  }, [activeMessages, replyingTo]);
  const typingText = activeRoom
    ? typingIndicatorText(Object.values(typingUsers[activeRoom.id] ?? {}))
    : null;
  const isVoiceViewActive =
    voice.status !== "idle" ||
    (visibleVoiceRoomId !== null && voiceExitNoticeRoomId === visibleVoiceRoomId);
  const visibleVoiceRoom = isVoiceViewActive
    ? (rooms.find((room) => room.id === visibleVoiceRoomId) ?? null)
    : null;
  const settingsRoom = settingsRoomId
    ? (rooms.find((room) => room.id === settingsRoomId) ?? null)
    : null;
  const searchVisible = Boolean(activeRoom) && visibleVoiceRoom === null && settingsRoom === null;
  const voiceChatMessages = visibleVoiceRoom ? (messages[visibleVoiceRoom.id] ?? []) : [];
  const voiceChatTypingText = visibleVoiceRoom
    ? typingIndicatorText(Object.values(typingUsers[visibleVoiceRoom.id] ?? {}))
    : null;
  const voiceChatLoading =
    visibleVoiceRoom !== null && loadingHistory && voiceChatMessages.length === 0;

  const handleSendVoiceMessage = useCallback(
    (content: string) => {
      if (!visibleVoiceRoom) return;
      sendMessage(visibleVoiceRoom.id, content);
    },
    [visibleVoiceRoom, sendMessage],
  );

  const changelogStatus = queryClient.getQueryState(["changelog"])?.status;
  const changelogSettled = changelogStatus === "success" || changelogStatus === "error";

  const showNotificationsNudge = shouldShowNotificationsNudge({
    clientReady,
    authenticated: authed === true,
    changelogSettled,
    changelogOpen: shouldShowChangelog,
    notificationsEnabled,
    asked: nudgeAsked,
    permission: notificationPermissionState(),
  });

  const showReconnectingBanner = shouldShowReconnectingBanner({
    hasConnected,
    online: isOnline,
    socketOpen: socketStatus === "open",
  });

  useEffect(() => {
    if (socketStatus !== "open") return;
    setHasConnected(true);
  }, [socketStatus]);

  const sidebarProps = {
    rooms,
    activeRoomId: visibleVoiceRoom ? null : (activeRoom?.id ?? null),
    visibleVoiceRoomId: visibleVoiceRoom?.id ?? null,
    onSelectRoom: handleSelectRoom,
    onSelectVoiceRoom: handleSelectVoiceRoom,
    onCreateRoom: handleCreateRoom,
    canManageRooms,
    onOpenVoiceChat: handleOpenVoiceChat,
    onOpenRoomSettings: handleOpenRoomSettings,
    voiceChatOpen,
    settingsRoomId,
    onOpenSettings: handleOpenSettings,
    username,
    status: socketStatus,
    voiceStatus: voice.status,
    voiceRoomId: voice.activeRoomId,
    voiceParticipants: voice.participants,
    voicePresence,
    awayPresence,
    callSessions,
    micEnabled: voice.micEnabled,
    onToggleMic: handleToggleMic,
    cameraOn: voice.cameraOn,
    onToggleCamera: () => void voice.toggleCamera(),
    onLeaveVoice: handleLeaveVoice,
    unread,
    volumes: voice.volumes,
    screenShareVolumes: voice.screenShareVolumes,
    onSetVolume: voice.setParticipantVolume,
    onSetScreenShareVolume: voice.setScreenShareVolume,
    onToggleLocalMute: voice.toggleLocalMute,
    onToggleLocalScreenShareMute: voice.toggleLocalScreenShareMute,
    screenShareEnabled: voice.screenShareEnabled,
    onToggleScreenShare: handleToggleScreenShare,
    screenShares: voice.screenShares,
    mutedParticipants: voice.mutedParticipants,
    deafenedParticipants: voice.deafenedParticipants,
    deafen: voice.deafen,
    onToggleDeafen: handleToggleDeafen,
  };

  if (sessionUnavailable) {
    return <ServerUnavailableScreen onRetry={retrySession} />;
  }

  if (authed === null) {
    return (
      <AppViewport>
        <RoomSidebar {...sidebarProps} loading className="hidden md:flex" />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <header className="flex h-14 w-full shrink-0 items-center gap-2 border-b border-border px-2 sm:px-4">
            <Skeleton className="h-4 w-40" />
          </header>
          <MessageList
            loading
            messages={[]}
            roomId=""
            roomName=""
            typingText={null}
            canModerateMessages={false}
            onDelete={() => {}}
            onRoomClick={undefined}
          />
        </main>
        <aside className="hidden w-48 shrink-0 border-l border-border bg-sidebar p-3 md:flex">
          <Skeleton className="h-3 w-14" />
          <div className="mt-3 space-y-2">
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
          </div>
        </aside>
      </AppViewport>
    );
  }

  if (!authed) {
    return <AuthForm notice={banner} onAuthenticated={authenticate} />;
  }

  if (requiresEmailSetup(email)) {
    return <EmailRequiredScreen onUpdateEmail={updateEmail} onLogout={handleLogout} />;
  }

  return (
    <AppViewport>
      {inactivity.warning && (
        <div
          role="alert"
          className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-3 border-b border-border bg-muted px-4 py-2 text-sm text-foreground"
        >
          <span>{inactivity.warning.text}</span>
          <Button size="sm" onClick={inactivity.continueHere}>
            Continuar aqui
          </Button>
        </div>
      )}
      {isMobile ? (
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent
            side="left"
            className="h-dvh w-[min(20rem,calc(100vw-2rem))] max-w-none p-0 [&>button]:right-2 [&>button]:top-1.5 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center"
          >
            <SheetTitle className="sr-only">Salas do Vozzera</SheetTitle>
            <RoomSidebar {...sidebarProps} className="h-full w-full border-r-0" />
          </SheetContent>
        </Sheet>
      ) : (
        <RoomSidebar {...sidebarProps} className="hidden md:flex" />
      )}

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 w-full shrink-0 items-center gap-2 border-b border-border px-2 sm:px-4">
          <button
            type="button"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Abrir menu de salas"
            aria-expanded={sidebarOpen}
          >
            <Menu className="h-5 w-5" />
          </button>
          <h1 className="min-w-0 truncate text-sm font-semibold text-foreground">
            {settingsRoom ? (
              <span className="flex items-center gap-2">
                <Settings className="h-4 w-4" />
                {settingsRoom.name}
              </span>
            ) : visibleVoiceRoom ? (
              <span className="flex items-center gap-2">
                <Volume2 className="h-4 w-4" />
                {visibleVoiceRoom.name}
              </span>
            ) : activeRoom ? (
              `# ${activeRoom.name}`
            ) : (
              "Nenhuma sala selecionada"
            )}
          </h1>
          {!visibleVoiceRoom && !settingsRoom && (
            <span className="hidden min-w-0 truncate text-xs text-muted-foreground sm:inline">
              {activeRoom?.staff_only
                ? "· só para mod e admin"
                : "· todos os membros do servidor leem esta sala"}
            </span>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {searchVisible && (
              <MessageSearchField
                value={searchQuery}
                matchCount={filteredMessages.length}
                totalCount={activeMessages.length}
                inputRef={searchInputRef}
                onChange={setSearchQuery}
                onClear={clearSearch}
              />
            )}
            <button
              type="button"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => setPaletteOpen(true)}
              aria-label="Abrir paleta de comandos"
              aria-keyshortcuts="Control+K Meta+K"
            >
              <CommandIcon className="h-4 w-4" />
            </button>
            {activeRoom && !visibleVoiceRoom && !settingsRoom && (
              <button
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => void toggleNotifications()}
                aria-label={
                  notificationsEnabled
                    ? "Desativar notificações de desktop"
                    : "Ativar notificações de desktop"
                }
              >
                {notificationsEnabled ? (
                  <Bell className="h-4 w-4" />
                ) : (
                  <BellOff className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </header>

        <ConnectionStatusBanner visible={showReconnectingBanner} />

        {banner && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-3 border-b border-border bg-muted px-4 py-2 text-xs text-muted-foreground"
          >
            <span>{banner}</span>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Fechar aviso"
              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/15 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <NotificationsNudge
          visible={showNotificationsNudge}
          onEnable={enableNotificationsFromNudge}
          onDismiss={dismissNotificationsNudge}
        />

        {settingsRoom ? (
          <RoomSettingsView
            key={settingsRoom.id}
            room={settingsRoom}
            onClose={handleCloseRoomSettings}
            onSave={handleSaveRoom}
            onDelete={handleDeleteRoomForSettings}
          />
        ) : visibleVoiceRoom ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <Suspense
              fallback={
                <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3">
                  <Skeleton className="h-8 w-48" />
                  <Skeleton className="h-4 w-32" />
                </div>
              }
            >
              <VoiceCallView
                roomName={visibleVoiceRoom.name}
                status={voice.status}
                connectionState={voice.connectionState}
                tiles={callTiles}
                awayReason={
                  voiceAwayRoomId === visibleVoiceRoom.id ? (voice.awayInfo?.reason ?? null) : null
                }
                exitNoticeReason={
                  voiceExitNoticeRoomId === visibleVoiceRoom.id
                    ? (voice.exitNotice?.reason ?? null)
                    : null
                }
                micEnabled={voice.micEnabled}
                cameraOn={voice.cameraOn}
                cameraAvailable={voice.cameraAvailable}
                cameraMessage={voice.cameraMessage}
                cameraDevices={voice.cameraDevices}
                activeCameraDeviceId={voice.activeCameraDeviceId}
                deafen={voice.deafen}
                volumes={voice.volumes}
                screenShareVolumes={voice.screenShareVolumes}
                onSetVolume={voice.setParticipantVolume}
                onSetScreenShareVolume={voice.setScreenShareVolume}
                onToggleLocalMute={voice.toggleLocalMute}
                onToggleLocalScreenShareMute={voice.toggleLocalScreenShareMute}
                mutedParticipants={voice.mutedParticipants}
                deafenedParticipants={voice.deafenedParticipants}
                screenShareEnabled={voice.screenShareEnabled}
                screenShareHealth={voice.screenShareHealth}
                screenShares={voice.screenShares}
                liveShares={voice.liveShares}
                watchingIdentities={voice.watchingIdentities}
                onWatchShare={voice.watchShare}
                onStopWatchingShare={voice.stopWatchingShare}
                localPreview={voice.localPreview}
                qualities={voice.qualities}
                sessionStartedAt={callSessions[visibleVoiceRoom.id] ?? null}
                miniWindowSupported={miniWindow.supported}
                miniWindowOpen={miniWindow.isOpen}
                mobileChatOpen={isMobile && voiceChatOpen}
                onToggleMic={handleToggleMic}
                onToggleCamera={() => void voice.toggleCamera()}
                onSelectCameraDevice={(deviceId) => void voice.switchCamera(deviceId)}
                onSwitchCameraFacingMode={() => void voice.switchCameraFacingMode()}
                onToggleDeafen={handleToggleDeafen}
                onToggleScreenShare={handleToggleScreenShare}
                onReduceLocalQuality={reduceScreenQuality}
                onToggleMiniWindow={miniWindow.toggle}
                onLeave={handleLeaveVoice}
                onReturn={() => void returnToRoom()}
              />
            </Suspense>
            {isMobile && voiceChatOpen && (
              <VoiceChatDock
                className="min-h-0 flex-1 md:hidden"
                roomId={visibleVoiceRoom.id}
                roomName={visibleVoiceRoom.name}
                drafts={drafts}
                messages={voiceChatMessages}
                loading={voiceChatLoading}
                typingText={voiceChatTypingText}
                canModerateMessages={canModerateMessages}
                disabled={socketStatus !== "open"}
                onDelete={handleDeleteMessage}
                onSend={handleSendVoiceMessage}
                onTypingChange={setTyping}
                onClose={() => setVoiceChatOpen(false)}
                historyFailed={historyStatus[visibleVoiceRoom.id] === "failed"}
                onRetryHistory={retryHistory}
                olderHistory={olderHistory[visibleVoiceRoom.id]}
                onLoadOlder={loadOlder}
                editLastRequest={editLastRequest}
                onEditLast={requestEditLast}
              />
            )}
          </div>
        ) : activeRoom ? (
          <>
            <MessageList
              messages={filteredMessages}
              loading={loadingHistory && activeMessages.length === 0}
              roomId={activeRoom.id}
              roomName={activeRoom.name}
              typingText={typingText}
              canModerateMessages={canModerateMessages}
              onDelete={handleDeleteMessage}
              onReply={handleReplyMessage}
              onRoomClick={handleRoomMention}
              unreadMarkerMessageId={
                unreadMarker?.roomId === activeRoom.id ? unreadMarker.messageId : null
              }
              onUnreadMarkerRead={dismissUnreadMarker}
              historyFailed={historyStatus[activeRoom.id] === "failed"}
              onRetryHistory={retryHistory}
              olderHistory={olderHistory[activeRoom.id]}
              onLoadOlder={loadOlder}
              editLastRequest={editLastRequest}
              searchQuery={searchQuery}
            />
            <MessageComposer
              key={activeRoom.id}
              roomId={activeRoom.id}
              roomName={activeRoom.name}
              drafts={drafts}
              disabled={socketStatus !== "open"}
              replyingTo={replyingTo}
              onSend={handleSendMessage}
              onCancelReply={handleCancelReply}
              onTypingChange={setTyping}
              onEditLast={requestEditLast}
            />
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center px-6 text-center">
            <div>
              <p className="text-sm font-medium text-foreground">Nenhuma sala de texto ainda</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {canManageRooms
                  ? "Crie a primeira no botão + da barra lateral."
                  : "Aguarde um moderador criar uma sala."}
              </p>
            </div>
          </div>
        )}
      </main>

      {voiceChatOpen && visibleVoiceRoom && !settingsRoom ? (
        <VoiceChatDock
          className="hidden md:flex"
          roomId={visibleVoiceRoom.id}
          roomName={visibleVoiceRoom.name}
          drafts={drafts}
          messages={voiceChatMessages}
          loading={voiceChatLoading}
          typingText={voiceChatTypingText}
          canModerateMessages={canModerateMessages}
          disabled={socketStatus !== "open"}
          onDelete={handleDeleteMessage}
          onSend={handleSendVoiceMessage}
          onTypingChange={setTyping}
          onClose={() => setVoiceChatOpen(false)}
          historyFailed={historyStatus[visibleVoiceRoom.id] === "failed"}
          onRetryHistory={retryHistory}
          olderHistory={olderHistory[visibleVoiceRoom.id]}
          onLoadOlder={loadOlder}
          editLastRequest={editLastRequest}
          onEditLast={requestEditLast}
        />
      ) : (
        <MemberList
          onlineUsers={onlineUsers}
          currentUserId={currentUserId}
          className="hidden md:flex"
        />
      )}

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        rooms={textRooms}
        canCreateRoom={canManageRooms}
        canFocusSearch={searchVisible}
        notificationsEnabled={notificationsEnabled}
        onSelectRoom={handleSelectRoom}
        onFocusSearch={focusMessageSearch}
        onCreateRoom={handleCreateRoom}
        onOpenSettings={handleOpenSettings}
        onToggleNotifications={() => void toggleNotifications()}
      />

      <CreateRoomDialog
        open={roomDialogOpen}
        onOpenChange={setRoomDialogOpen}
        existingRooms={rooms}
        onCreate={createRoom}
      />

      <Suspense fallback={null}>
        <ScreenShareDialog
          open={screenShareOpen}
          onOpenChange={setScreenShareOpen}
          onStart={(intent) => void voice.setScreenShare(true, intent)}
        />
      </Suspense>

      <Suspense fallback={null}>
        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          username={username}
          email={email}
          micDevices={voice.micDevices}
          selectedDeviceId={voice.selectedDeviceId}
          noiseFilter={voice.noiseFilter}
          krispSupported={voice.krispSupported}
          selfMonitor={voice.selfMonitor}
          pushToTalkEnabled={voice.pushToTalkEnabled}
          pushToTalkKeyLabel={voice.pushToTalkBinding.label}
          soundEnabled={soundEnabled}
          installOption={installPrompt.installOption}
          appBadgeEnabled={appBadge.enabled}
          miniWindowSupported={miniWindow.supported}
          onSelectDevice={(deviceId) => void voice.setMicDevice(deviceId)}
          onToggleNoiseFilter={(enabled) => void voice.setNoiseFilter(enabled)}
          onToggleSelfMonitor={(enabled) => void voice.setSelfMonitor(enabled)}
          onTogglePushToTalk={voice.setPushToTalkEnabled}
          onPushToTalkKeyChange={voice.setPushToTalkBinding}
          onToggleSound={toggleSound}
          onInstall={() => void installPrompt.install()}
          onToggleAppBadge={appBadge.setEnabled}
          onUpdateEmail={updateEmail}
          onLogout={handleLogout}
        />
      </Suspense>

      {miniWindow.container &&
        createPortal(
          <VoiceMiniWindow
            roomName={miniWindowRoomName}
            tiles={callTiles}
            micEnabled={voice.micEnabled}
            deafen={voice.deafen}
            mutedParticipants={voice.mutedParticipants}
            onToggleMic={handleToggleMic}
            onToggleDeafen={handleToggleDeafen}
            onLeave={handleLeaveVoice}
          />,
          miniWindow.container,
        )}

      <WhatsNewDialog
        open={shouldShowChangelog}
        releases={unseenChangelogReleases}
        onDismiss={dismissChangelog}
      />
    </AppViewport>
  );
}
