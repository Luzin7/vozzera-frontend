import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BellOff,
  Command as CommandIcon,
  Lock,
  Menu,
  MessageSquare,
  Volume2,
  VideoOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { AppViewport } from "@/components/vozzera/AppViewport";
import { AuthForm } from "@/components/vozzera/AuthForm";
import { CallDuration } from "@/components/vozzera/CallDuration";
import { CameraPrivacyNotice } from "@/components/vozzera/CameraPrivacyNotice";
import { CommandPalette } from "@/components/vozzera/CommandPalette";
import { ConnectionStatusBanner } from "@/components/vozzera/ConnectionStatusBanner";
import { CreateRoomDialog } from "@/components/vozzera/CreateRoomDialog";
import { EmailRequiredScreen } from "@/components/vozzera/EmailRequiredScreen";
import { MemberList } from "@/components/vozzera/MemberList";
import { MessageComposer } from "@/components/vozzera/MessageComposer";
import { MessageList } from "@/components/vozzera/MessageList";
import { MessageSearchField } from "@/components/vozzera/MessageSearchField";
import { NoRoomsState } from "@/components/vozzera/NoRoomsState";
import { NotificationsNudge } from "@/components/vozzera/NotificationsNudge";
import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";
import { RoomSettingsView } from "@/components/vozzera/RoomSettingsView";
import { RoomSidebar } from "@/components/vozzera/RoomSidebar";
import { ServerUnavailableScreen } from "@/components/vozzera/ServerUnavailableScreen";
import { VoiceChatDock } from "@/components/vozzera/VoiceChatDock";
import { VoiceMiniWindow } from "@/components/vozzera/VoiceMiniWindow";
import type { Section as SettingsSection } from "@/components/vozzera/SettingsDialog";
import { WhatsNewDialog } from "@/components/vozzera/WhatsNewDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOnline } from "@/hooks/useOnline";
import { totalUnread, shouldShowReconnectingBanner, typingIndicatorText } from "@/lib/vozzera/chat";
import { filterMessagesByQuery } from "@/lib/vozzera/message-search";
import { dmKeyFor, dmPeerDisplayName } from "@/lib/vozzera/dm";
import { DMActionProvider } from "@/lib/vozzera/use-dm-action";
import type { ChatMessage, DMConversation, Room } from "@/lib/vozzera/types";
import { callTilesForView } from "@/lib/vozzera/away";
import { callTilesWithProfiles } from "@/lib/vozzera/live-profiles";
import { LiveProfilesProvider } from "@/lib/vozzera/use-live-profile";
import { requiresEmailSetup } from "@/lib/vozzera/auth-validation";
import {
  notificationPermissionState,
  readNotificationsNudgeAsked,
  shouldShowNotificationsNudge,
  writeNotificationsNudgeAsked,
} from "@/lib/vozzera/notifications";
import { readRoomParamFromSearch, withRoomSearchParam } from "@/lib/vozzera/push";
import { useEditLastRequest } from "@/lib/vozzera/use-edit-last-request";
import { useInactivity } from "@/lib/vozzera/use-inactivity";
import { ReplyTargetProvider, useReplyTarget } from "@/lib/vozzera/use-reply-target";
import { useAppBadge } from "@/lib/vozzera/use-app-badge";
import { useInstallPrompt } from "@/lib/vozzera/use-install-prompt";
import { useVoiceMiniWindow } from "@/lib/vozzera/use-voice-mini-window";
import { voiceChatPlacement } from "@/lib/vozzera/voice-chat-placement";
import { callViewReportsReconnect } from "@/lib/vozzera/voice-stage";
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
const voiceChatDockClassName = { main: "min-h-0 flex-1 md:hidden", aside: "hidden md:flex" };
const mobileCallTitle = "Chamada de voz";

function voiceChatHeaderLabel(open: boolean, unreadCount: number): string {
  if (open) return "Fechar chat da chamada";
  if (unreadCount === 1) return "Abrir chat da chamada (1 não lida)";
  if (unreadCount > 1) return `Abrir chat da chamada (${unreadCount} não lidas)`;
  return "Abrir chat da chamada";
}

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
  const initialUrlRoomRef = useRef<string | null>(
    typeof window === "undefined" ? null : readRoomParamFromSearch(window.location.search),
  );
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
    dms,
    canManageRooms,
    canModerateMessages,
    activeRoom,
    activeDmId,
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
    sendVoiceLeave,
    onlineUsers,
    profiles,
    applyOwnProfile,
    socketStatus,
    openRoom,
    setVoiceChatVisible,
    openDM,
    clearActiveDM,
    openOrCreateDM,
    createRoom,
    updateRoom,
    deleteRoom,
    deleteMessage,
    toggleReaction,
    updateDMMessage,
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
    sendDMMessage,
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
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("profile");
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
  const activeDM = useMemo(
    () => (activeDmId ? (dms.find((dm) => dm.id === activeDmId) ?? null) : null),
    [activeDmId, dms],
  );
  const activeDmKey = activeDmId ? dmKeyFor(activeDmId) : null;
  const activeTargetKey = activeDmKey ?? activeRoom?.id ?? null;
  const activeMessages = useMemo(() => {
    if (!activeTargetKey) return [];
    return messages[activeTargetKey] ?? [];
  }, [messages, activeTargetKey]);
  const { replyingTo, startReply, cancelReply } = useReplyTarget(activeTargetKey, activeMessages);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pendingSearchFocusRef = useRef(false);
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const isOnline = useOnline();
  const voice = useVoice({ sendVoiceLeave });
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
  const voiceJoinFailureRoomId = voice.joinFailure?.roomId ?? null;

  const handleDeleteMessage = useCallback(
    (message: ChatMessage) => void deleteMessage(message),
    [deleteMessage],
  );

  const handleToggleReaction = useCallback(
    (roomId: string, messageId: string, emoji: string) => {
      void toggleReaction(roomId, messageId, emoji);
    },
    [toggleReaction],
  );

  const handleSendMessage = useCallback(
    (content: string, attachmentIds?: string[]) => {
      if (activeDmId) {
        sendDMMessage(activeDmId, content, replyingTo?.id, attachmentIds);
        cancelReply();
        return;
      }
      if (!activeRoom) return;
      sendMessage(activeRoom.id, content, replyingTo?.id, attachmentIds);
      cancelReply();
    },
    [activeDmId, activeRoom, sendDMMessage, sendMessage, replyingTo, cancelReply],
  );

  const handleSelectDM = useCallback(
    (dm: DMConversation) => {
      setSidebarOpen(false);
      setVisibleVoiceRoomId(null);
      setVoiceChatOpen(false);
      setVoiceChatVisible(false);
      setSettingsRoomId(null);
      setSearchQuery("");
      cancelReply();
      void openDM(dm.id);
    },
    [openDM, cancelReply, setVoiceChatVisible],
  );

  const handleOpenDMByUser = useCallback(
    (userId: string) => {
      void openOrCreateDM(userId).then((conversation) => {
        if (!conversation) return;
        setSidebarOpen(false);
        setVisibleVoiceRoomId(null);
        setVoiceChatOpen(false);
        setVoiceChatVisible(false);
        setSettingsRoomId(null);
        setSearchQuery("");
        cancelReply();
      });
    },
    [openOrCreateDM, cancelReply, setVoiceChatVisible],
  );

  const dmAction = useMemo(
    () => ({ currentUserId, onOpenDM: handleOpenDMByUser }),
    [currentUserId, handleOpenDMByUser],
  );

  const handleSelectRoom = useCallback(
    (room: Room) => {
      setSidebarOpen(false);
      setVisibleVoiceRoomId(null);
      setVoiceChatOpen(false);
      setVoiceChatVisible(false);
      setSettingsRoomId(null);
      setSearchQuery("");
      cancelReply();
      void openRoom(room);
    },
    [openRoom, cancelReply, setVoiceChatVisible],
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
      clearActiveDM();
      setVisibleVoiceRoomId(room.id);
      setVoiceChatOpen(false);
      setVoiceChatVisible(false);
      setSettingsRoomId(null);
      if (voiceActiveRoomId === room.id) return;
      if (voiceAwayRoomId === room.id || voiceExitNoticeRoomId === room.id) return;
      void connect(room.id);
    },
    [
      clearActiveDM,
      dismissBanner,
      voiceActiveRoomId,
      voiceAwayRoomId,
      voiceExitNoticeRoomId,
      connect,
      setVoiceChatVisible,
    ],
  );

  const handleOpenVoiceChat = useCallback(
    (room: Room) => {
      setSidebarOpen(false);
      clearActiveDM();
      setVisibleVoiceRoomId(room.id);
      const next = !(voiceChatOpen && visibleVoiceRoomId === room.id);
      setVoiceChatOpen(next);
      setVoiceChatVisible(next);
      if (next) void openRoom(room);
    },
    [clearActiveDM, voiceChatOpen, visibleVoiceRoomId, openRoom, setVoiceChatVisible],
  );

  const handleRevealVoiceRoom = useCallback(
    (room: Room) => {
      setSidebarOpen(false);
      setVisibleVoiceRoomId(room.id);
      setVoiceChatOpen(true);
      void openRoom(room);
    },
    [openRoom],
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
    setVoiceChatVisible(false);
    void disconnect();
  }, [disconnect, setVoiceChatVisible]);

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
      callTilesWithProfiles(
        callTilesForView({
          status: voice.status,
          liveKit: voice.participants,
          presence: callTileRoomId ? (voicePresence[callTileRoomId] ?? []) : [],
          away: callTileRoomId ? (awayPresence[callTileRoomId] ?? []) : [],
          own: currentUserId && username ? { userId: currentUserId, username } : null,
        }),
        profiles,
      ),
    [
      voice.status,
      voice.participants,
      callTileRoomId,
      voicePresence,
      awayPresence,
      currentUserId,
      username,
      profiles,
    ],
  );
  const miniWindowRoomName = rooms.find((room) => room.id === voiceActiveRoomId)?.name ?? "";

  const handleLogout = useCallback(() => {
    setSettingsOpen(false);
    void disconnect();
    void logout();
  }, [disconnect, logout]);

  const openSettingsAt = useCallback((section: SettingsSection) => {
    setSidebarOpen(false);
    setSettingsSection(section);
    setSettingsOpen(true);
  }, []);
  const handleOpenSettings = useCallback(() => openSettingsAt("profile"), [openSettingsAt]);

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
  }, [activeRoom?.id]);

  useEffect(() => {
    if (typeof window === "undefined" || !activeRoom?.id || rooms.length === 0) return;
    const requestedRoomId = initialUrlRoomRef.current;
    if (requestedRoomId) {
      initialUrlRoomRef.current = null;
      const requestedRoom = rooms.find((room) => room.id === requestedRoomId);
      if (requestedRoom?.has_voice) {
        handleRevealVoiceRoom(requestedRoom);
        return;
      }
    }
    const nextUrl = withRoomSearchParam(window.location.href, activeRoom.id);
    if (nextUrl === window.location.href) return;
    window.history.replaceState(window.history.state, "", nextUrl);
  }, [activeRoom?.id, rooms, handleRevealVoiceRoom]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent<unknown>) => {
      const data = event.data;
      if (!data || typeof data !== "object") return;
      const payload = data as { type?: unknown; roomId?: unknown };
      if (payload.type !== "OPEN_ROOM" || typeof payload.roomId !== "string") return;
      const room = rooms.find((item) => item.id === payload.roomId);
      if (!room) return;
      if (room.has_voice) {
        handleRevealVoiceRoom(room);
        return;
      }
      handleSelectRoom(room);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [rooms, handleSelectRoom, handleRevealVoiceRoom]);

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
    setVoiceChatVisible(false);
    void disconnect();
  }, [rooms, voiceActiveRoomId, disconnect, setVoiceChatVisible]);

  useEffect(() => {
    const parkedRoomId = voiceAwayRoomId ?? voiceExitNoticeRoomId ?? voiceJoinFailureRoomId;
    if (!parkedRoomId || rooms.some((room) => room.id === parkedRoomId)) return;

    setVisibleVoiceRoomId(null);
    void disconnect();
  }, [rooms, voiceAwayRoomId, voiceExitNoticeRoomId, voiceJoinFailureRoomId, disconnect]);

  useEffect(() => {
    if (voice.status !== "idle") return;
    if (!activeRoom?.has_voice) return;

    const fallback = rooms.find((room) => !room.has_voice);
    if (!fallback) return;
    void openRoom(fallback);
  }, [voice.status, activeRoom, rooms, openRoom]);

  const filteredMessages = useMemo(
    () => filterMessagesByQuery(activeMessages, searchQuery),
    [activeMessages, searchQuery],
  );
  const textRooms = useMemo(() => rooms.filter((room) => !room.has_voice), [rooms]);
  const typingText = activeTargetKey
    ? typingIndicatorText(Object.values(typingUsers[activeTargetKey] ?? {}), profiles)
    : null;
  const stageHasNotice =
    visibleVoiceRoomId !== null &&
    (voiceExitNoticeRoomId === visibleVoiceRoomId || voiceJoinFailureRoomId === visibleVoiceRoomId);
  const isVoiceViewActive = voice.status !== "idle" || stageHasNotice;
  const visibleVoiceRoom = isVoiceViewActive
    ? (rooms.find((room) => room.id === visibleVoiceRoomId) ?? null)
    : null;
  const visibleJoinFailure =
    visibleVoiceRoom !== null && voiceJoinFailureRoomId === visibleVoiceRoom.id
      ? voice.joinFailure
      : null;
  const voiceChatSlot = voiceChatPlacement({
    isMobile,
    voiceChatOpen,
    hasVoiceRoom: visibleVoiceRoom !== null,
    stageHasNotice,
  });
  const mobileStageHidden = voiceChatSlot === "main";
  const showsMobileCallTitle = isMobile && !mobileStageHidden;
  const settingsRoom = settingsRoomId
    ? (rooms.find((room) => room.id === settingsRoomId) ?? null)
    : null;
  const searchVisible = Boolean(activeRoom) && visibleVoiceRoom === null;
  const voiceChatMessages = visibleVoiceRoom ? (messages[visibleVoiceRoom.id] ?? []) : [];
  const voiceChatTypingText = visibleVoiceRoom
    ? typingIndicatorText(Object.values(typingUsers[visibleVoiceRoom.id] ?? {}), profiles)
    : null;
  const voiceChatLoading =
    visibleVoiceRoom !== null && loadingHistory && voiceChatMessages.length === 0;

  const handleSendVoiceMessage = useCallback(
    (content: string, attachmentIds?: string[], replyToId?: string) => {
      if (!visibleVoiceRoom) return;
      sendMessage(visibleVoiceRoom.id, content, replyToId, attachmentIds);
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

  const showReconnectingBanner =
    shouldShowReconnectingBanner({
      hasConnected,
      online: isOnline,
      socketOpen: socketStatus === "open",
    }) &&
    !callViewReportsReconnect({
      status: voice.status,
      connectionState: voice.connectionState,
      callViewVisible: visibleVoiceRoom !== null,
    });

  useEffect(() => {
    if (socketStatus !== "open") return;
    setHasConnected(true);
  }, [socketStatus]);

  const sidebarProps = {
    rooms,
    dms,
    activeRoomId: visibleVoiceRoom || activeDmId ? null : (activeRoom?.id ?? null),
    activeDmId: visibleVoiceRoom ? null : activeDmId,
    visibleVoiceRoomId: visibleVoiceRoom?.id ?? null,
    onSelectRoom: handleSelectRoom,
    onSelectDM: handleSelectDM,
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
    currentUserId,
    profiles,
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
        <aside className="hidden w-60 shrink-0 border-l border-border bg-sidebar p-3 md:flex">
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

  const voiceUnread = visibleVoiceRoom ? (unread[visibleVoiceRoom.id] ?? 0) : 0;

  const voiceChatDock =
    voiceChatSlot && visibleVoiceRoom ? (
      <VoiceChatDock
        className={voiceChatDockClassName[voiceChatSlot]}
        roomId={visibleVoiceRoom.id}
        roomName={visibleVoiceRoom.name}
        drafts={drafts}
        messages={voiceChatMessages}
        loading={voiceChatLoading}
        typingText={voiceChatTypingText}
        canModerateMessages={canModerateMessages}
        currentUserId={currentUserId}
        disabled={socketStatus !== "open"}
        onDelete={handleDeleteMessage}
        onToggleReaction={handleToggleReaction}
        onSend={handleSendVoiceMessage}
        onTypingChange={setTyping}
        onClose={() => {
          setVoiceChatOpen(false);
          setVoiceChatVisible(false);
        }}
        historyFailed={historyStatus[visibleVoiceRoom.id] === "failed"}
        onRetryHistory={retryHistory}
        olderHistory={olderHistory[visibleVoiceRoom.id]}
        onLoadOlder={loadOlder}
        editLastRequest={editLastRequest}
        onEditLast={requestEditLast}
      />
    ) : null;

  return (
    <DMActionProvider value={dmAction}>
      <LiveProfilesProvider profiles={profiles}>
        <ReplyTargetProvider>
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
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Abrir menu de salas"
                  aria-expanded={sidebarOpen}
                >
                  <Menu className="h-5 w-5" />
                </button>
                <h1 className="flex min-w-0 items-center gap-2 text-base font-semibold text-foreground">
                  {visibleVoiceRoom ? (
                    <>
                      <Volume2 className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                      <span className="min-w-0 truncate">
                        {showsMobileCallTitle ? mobileCallTitle : visibleVoiceRoom.name}
                      </span>
                    </>
                  ) : activeDM ? (
                    <>
                      <ProfileAvatar
                        username={activeDM.peer.username}
                        avatarURL={activeDM.peer.avatar_url}
                        className="h-6 w-6 shrink-0 rounded-[calc(var(--radius-nested)-0.25rem)] text-[10px]"
                      />
                      <span className="min-w-0 truncate">{dmPeerDisplayName(activeDM.peer)}</span>
                      {dmPeerDisplayName(activeDM.peer) !== activeDM.peer.username && (
                        <span className="hidden min-w-0 truncate text-sm font-normal text-ink3 sm:inline">
                          @{activeDM.peer.username}
                        </span>
                      )}
                    </>
                  ) : activeRoom ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="shrink-0 text-lg leading-none text-primary"
                      >
                        #
                      </span>
                      <span className="min-w-0 truncate">{activeRoom.name}</span>
                    </>
                  ) : (
                    "Nenhuma sala selecionada"
                  )}
                </h1>
                {visibleVoiceRoom && mobileStageHidden && (
                  <CallDuration
                    startedAt={callSessions[visibleVoiceRoom.id] ?? null}
                    className="shrink-0 text-sm tabular-nums text-muted-foreground"
                  />
                )}
                {!visibleVoiceRoom && activeRoom?.staff_only && (
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">Só para moderação</span>
                  </span>
                )}
                <div className="ml-auto flex shrink-0 items-center gap-1">
                  {voice.cameraOn && !visibleVoiceRoom && (
                    <button
                      type="button"
                      className="flex h-11 w-11 items-center justify-center rounded-control text-primary md:hidden"
                      onClick={() => void voice.toggleCamera()}
                      aria-label="Câmera ligada. Desligar câmera"
                    >
                      <VideoOff className="h-5 w-5" />
                    </button>
                  )}
                  {visibleVoiceRoom && voiceActiveRoomId === visibleVoiceRoom.id && (
                    <button
                      type="button"
                      className={cn(
                        "relative flex h-11 w-11 items-center justify-center rounded-control hover:bg-muted hover:text-foreground",
                        voiceChatOpen || voiceUnread > 0 ? "text-primary" : "text-muted-foreground",
                      )}
                      onClick={() => handleOpenVoiceChat(visibleVoiceRoom)}
                      aria-label={voiceChatHeaderLabel(voiceChatOpen, voiceUnread)}
                      aria-pressed={voiceChatOpen}
                    >
                      <MessageSquare className="h-5 w-5" />
                      {voiceUnread > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium leading-none tabular-nums text-primary-foreground"
                        >
                          {voiceUnread > 99 ? "99+" : voiceUnread}
                        </span>
                      )}
                    </button>
                  )}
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
                    className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-control text-muted-foreground hover:bg-muted hover:text-foreground md:flex"
                    onClick={() => setPaletteOpen(true)}
                    aria-label="Abrir paleta de comandos"
                    aria-keyshortcuts="Control+K Meta+K"
                  >
                    <CommandIcon className="h-5 w-5" />
                  </button>
                  {activeRoom && !visibleVoiceRoom && (
                    <button
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-muted-foreground hover:bg-muted hover:text-foreground"
                      onClick={() => void toggleNotifications()}
                      aria-label={
                        notificationsEnabled
                          ? "Desativar notificações de desktop"
                          : "Ativar notificações de desktop"
                      }
                    >
                      {notificationsEnabled ? (
                        <Bell className="h-5 w-5" />
                      ) : (
                        <BellOff className="h-5 w-5" />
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
                    className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-foreground/15 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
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

              {visibleVoiceRoom ? (
                <>
                  <Suspense
                    fallback={
                      mobileStageHidden ? null : (
                        <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3">
                          <Skeleton className="h-8 w-48" />
                          <Skeleton className="h-4 w-32" />
                        </div>
                      )
                    }
                  >
                    <VoiceCallView
                      roomName={visibleVoiceRoom.name}
                      status={voice.status}
                      connectionState={voice.connectionState}
                      tiles={callTiles}
                      awayReason={
                        voiceAwayRoomId === visibleVoiceRoom.id
                          ? (voice.awayInfo?.reason ?? null)
                          : null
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
                      onToggleCamera={() => void voice.toggleCamera()}
                      onSelectCameraDevice={(deviceId) => void voice.switchCamera(deviceId)}
                      onSwitchCameraFacingMode={() => void voice.switchCameraFacingMode()}
                      onPrioritizeCamera={voice.prioritizeCamera}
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
                      screenShareEchoWarning={voice.screenShareEchoWarning}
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
                      onToggleMic={handleToggleMic}
                      onToggleDeafen={handleToggleDeafen}
                      onToggleScreenShare={handleToggleScreenShare}
                      onReduceLocalQuality={reduceScreenQuality}
                      onToggleMiniWindow={miniWindow.toggle}
                      onLeave={handleLeaveVoice}
                      onReturn={() => void returnToRoom()}
                      joinFailure={visibleJoinFailure}
                      onRetryJoin={() => void connect(visibleVoiceRoom.id)}
                      onJoinListenOnly={
                        visibleJoinFailure?.canListenOnly
                          ? () => void connect(visibleVoiceRoom.id, { listenOnly: true })
                          : undefined
                      }
                      stageHidden={mobileStageHidden}
                      chatOpen={voiceChatSlot === "aside"}
                    />
                  </Suspense>
                  {mobileStageHidden && voiceChatDock}
                </>
              ) : activeDM && activeDmKey ? (
                <>
                  <MessageList
                    messages={filteredMessages}
                    loading={loadingHistory && activeMessages.length === 0}
                    roomId={activeDmKey}
                    roomName={dmPeerDisplayName(activeDM.peer)}
                    typingText={typingText}
                    canModerateMessages={false}
                    onDelete={handleDeleteMessage}
                    onUpdateMessage={updateDMMessage}
                    onReply={startReply}
                    onRoomClick={handleRoomMention}
                    unreadMarkerMessageId={
                      unreadMarker?.roomId === activeDmKey ? unreadMarker.messageId : null
                    }
                    onUnreadMarkerRead={dismissUnreadMarker}
                    historyFailed={historyStatus[activeDmKey] === "failed"}
                    onRetryHistory={retryHistory}
                    olderHistory={olderHistory[activeDmKey]}
                    onLoadOlder={loadOlder}
                    editLastRequest={editLastRequest}
                    searchQuery={searchQuery}
                    emptyTitle="Nenhuma mensagem ainda"
                    emptyDescription={`Envie a primeira mensagem para @${activeDM.peer.username}`}
                  />
                  <MessageComposer
                    key={activeDmKey}
                    roomId={activeDmKey}
                    roomName={dmPeerDisplayName(activeDM.peer)}
                    drafts={drafts}
                    disabled={socketStatus !== "open"}
                    replyingTo={replyingTo}
                    messages={activeMessages}
                    onSend={handleSendMessage}
                    onCancelReply={cancelReply}
                    onTypingChange={setTyping}
                    onEditLast={requestEditLast}
                  />
                </>
              ) : activeRoom ? (
                <>
                  <MessageList
                    messages={filteredMessages}
                    loading={loadingHistory && activeMessages.length === 0}
                    roomId={activeRoom.id}
                    roomName={activeRoom.name}
                    typingText={typingText}
                    canModerateMessages={canModerateMessages}
                    currentUserId={currentUserId}
                    onDelete={handleDeleteMessage}
                    onReply={startReply}
                    onToggleReaction={handleToggleReaction}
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
                    messages={activeMessages}
                    onSend={handleSendMessage}
                    onCancelReply={cancelReply}
                    onTypingChange={setTyping}
                    onEditLast={requestEditLast}
                  />
                </>
              ) : (
                <NoRoomsState canCreateRoom={canManageRooms} onCreateRoom={handleCreateRoom} />
              )}
            </main>

            {voiceChatSlot === "aside" ? (
              voiceChatDock
            ) : !isMobile ? (
              <MemberList
                onlineUsers={onlineUsers}
                profiles={profiles}
                currentUserId={currentUserId}
                className="hidden md:flex"
              />
            ) : null}

            <Dialog
              open={settingsRoom !== null}
              onOpenChange={(open) => !open && handleCloseRoomSettings()}
            >
              <DialogContent
                className="flex h-[min(42rem,calc(100dvh-2rem))] w-[calc(100%-2rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0 [&>button]:hidden"
                aria-describedby={undefined}
              >
                <DialogTitle className="sr-only">Configurações da sala</DialogTitle>
                <CameraPrivacyNotice
                  cameraOn={voice.cameraOn}
                  onDisable={() => void voice.toggleCamera()}
                />
                {settingsRoom && (
                  <RoomSettingsView
                    key={settingsRoom.id}
                    room={settingsRoom}
                    onClose={handleCloseRoomSettings}
                    onSave={handleSaveRoom}
                    onDelete={handleDeleteRoomForSettings}
                  />
                )}
              </DialogContent>
            </Dialog>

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
                cameraOn={voice.cameraOn}
                onDisableCamera={() => void voice.toggleCamera()}
                open={settingsOpen}
                initialSection={settingsSection}
                onOpenChange={setSettingsOpen}
                onProfileSaved={applyOwnProfile}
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
        </ReplyTargetProvider>
      </LiveProfilesProvider>
    </DMActionProvider>
  );
}
