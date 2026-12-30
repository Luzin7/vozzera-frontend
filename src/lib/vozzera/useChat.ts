import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  addReaction as addReactionApi,
  advanceSessionEpoch,
  ApiError,
  createOrGetDM as createOrGetDMApi,
  createRoom as createRoomApi,
  deleteDMMessage as deleteDMMessageApi,
  deleteMessage as deleteMessageApi,
  deleteRoom as deleteRoomApi,
  getCurrentUser,
  getPresence,
  getUserProfile,
  isUnauthorized,
  listDMMessages,
  listDMs,
  listMessages,
  listRooms,
  logout as logoutApi,
  removeReaction as removeReactionApi,
  setUnauthorizedHandler,
  updateDMMessage as updateDMMessageApi,
  updateEmail as updateEmailApi,
  updateRoom as updateRoomApi,
} from "@/lib/vozzera/api";
import {
  applyDMMessageToConversations,
  DM_KEY_PREFIX,
  dmKeyFor,
  dmMessageFromEvent,
  sortDMs,
  updateDMPeerProfile,
  upsertDM,
} from "@/lib/vozzera/dm";
import {
  appendMessage,
  addOnlineUser,
  backoffDelay,
  clearActiveRoomId,
  clearUnread,
  createTypingAnnouncer,
  expireTypingUsers,
  firstTextRoom,
  firstUnreadMessageId,
  incrementUnread,
  readActiveRoomId,
  removeOnlineUser,
  removeRoom,
  removeTypingUser,
  shouldNotifyRoomMessage,
  replaceOnlineUsers,
  totalUnread,
  TYPING_EXPIRY_TICK_MS,
  TYPING_RESEND_INTERVAL_MS,
  TYPING_START_DELAY_MS,
  updateTypingUsers,
  updateVoicePresence,
  upsertRoom,
  writeActiveRoomId,
} from "@/lib/vozzera/chat";
import { applySessionSnapshot, dropSessionWithoutPresence } from "@/lib/vozzera/call-session";
import type { CallSessions } from "@/lib/vozzera/call-session";
import { applyAwaySnapshot, createAwayConfirmation } from "@/lib/vozzera/away";
import type { AwayPresence } from "@/lib/vozzera/away";
import type { OnlineUsers, TypingUsers, VoicePresence } from "@/lib/vozzera/chat";
import {
  applyProfileUpdate,
  applyProfileUpdates,
  createProfileJournal,
  fetchPageWithLiveProfiles,
  profileUpdateFromUser,
  updateMessageProfiles,
  updateMessageProfilesWith,
} from "@/lib/vozzera/live-profiles";
import type { LiveProfiles, ProfileChanges } from "@/lib/vozzera/live-profiles";
import {
  canNotify,
  initialNotificationsEnabled,
  notificationPermissionGranted,
  playMessageSound,
  readSoundEnabled,
  showLocalNotification,
  writeNotificationsEnabled,
  writeSoundEnabled,
} from "@/lib/vozzera/notifications";
import {
  isPushSupported,
  readRoomParamFromSearch,
  syncPushSubscription,
  unsubscribePush,
} from "@/lib/vozzera/push";
import {
  diffRoomSubscriptions,
  HISTORY_REFETCH_DELAY_MS,
  createLiveEditTracker,
  historyFailureStatus,
  markHistoryStatus,
  markStaleRooms,
  mergeHistory,
  mergeOlderPage,
  loadOlderPage,
  needsHistory,
  patchOlderHistory,
  seedOlderHistory,
  refetchHistoryStaggered,
  rememberRecentRoom,
  roomsToRefetch,
  shouldRefetchAfterStatus,
} from "@/lib/vozzera/chat-history";
import type { HistoryStatuses, OlderHistories } from "@/lib/vozzera/chat-history";
import { createDraftStore } from "@/lib/vozzera/message-display";
import { canManageRooms, canModerateMessages, canSeeRoom } from "@/lib/vozzera/permissions";
import {
  applyReactionAdded,
  applyReactionRemoved,
  replaceReactionSummary,
  restoreReactionEntry,
  shouldAddReaction,
  updateMessageReactions,
} from "@/lib/vozzera/reactions";
import { createOnlineProfileLoader } from "@/lib/vozzera/online-profile-loader";
import { addUnknownPresenceUsers, resyncPresence } from "@/lib/vozzera/presence-resync";
import { checkSessionAlive, isRequestCancelled, isSessionRejected } from "@/lib/vozzera/session";
import type {
  AwayEndedReason,
  ChatMessage,
  CurrentUser,
  DMConversation,
  OutboundEvent,
  Room,
  UserRole,
} from "@/lib/vozzera/types";
import { fromEvent, fromHistory, ZERO_UUID } from "@/lib/vozzera/types";
import { useAuth } from "@/lib/vozzera/useAuth";
import { useSocket } from "@/lib/vozzera/useSocket";

const HISTORY_PAGE_SIZE = 50;
const PRESENCE_FETCH_TIMEOUT_MS = 10_000;
const ONLINE_PROFILE_TIMEOUT_MS = 5000;

export type AwayEndedEventReason = AwayEndedReason | "snapshot_absent";

export type AwayEndedEvent = { roomId: string; userId: string; reason: AwayEndedEventReason };

type ChatOptions = { onAwayEnded?: (event: AwayEndedEvent) => void };

export function useChat(options?: ChatOptions) {
  const { username, setUsername, clearUsername } = useAuth();
  const queryClient = useQueryClient();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [dms, setDms] = useState<DMConversation[]>([]);
  const [role, setRole] = useState<UserRole | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [activeDmId, setActiveDmId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, ChatMessage[]>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyStatus, setHistoryStatus] = useState<HistoryStatuses>({});
  const [olderHistory, setOlderHistory] = useState<OlderHistories>({});
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [unreadMarker, setUnreadMarker] = useState<{
    roomId: string;
    messageId: string;
  } | null>(null);
  const [typingUsers, setTypingUsers] = useState<TypingUsers>({});
  const [voicePresence, setVoicePresence] = useState<VoicePresence>({});
  const [awayPresence, setAwayPresence] = useState<AwayPresence>({});
  const [callSessions, setCallSessions] = useState<CallSessions>({});
  const [onlineUsers, setOnlineUsers] = useState<OnlineUsers>({});
  const [profiles, setProfiles] = useState<LiveProfiles>({});
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => {
    if (typeof localStorage === "undefined") return false;
    return initialNotificationsEnabled(localStorage);
  });
  const [soundEnabled, setSoundEnabled] = useState(() => {
    if (typeof localStorage === "undefined") return false;
    return readSoundEnabled(localStorage);
  });
  const awayPresenceRef = useRef(awayPresence);
  const voicePresenceRef = useRef(voicePresence);
  const awayConfirmationRef = useRef(createAwayConfirmation());
  const onAwayEndedRef = useRef(options?.onAwayEnded);
  const activeRoomRef = useRef(activeRoom);
  const activeDmIdRef = useRef(activeDmId);
  const roomsRef = useRef(rooms);
  const dmsRef = useRef(dms);
  const notificationsEnabledRef = useRef(notificationsEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  const selectedInitialRoomRef = useRef(false);
  const resubscribeRoomRef = useRef<((roomId: string) => void) | null>(null);
  const messagesRef = useRef(messages);
  const historyStatusRef = useRef(historyStatus);
  const olderHistoryRef = useRef(olderHistory);
  const subscribedRoomsRef = useRef(new Set<string>());
  const hasOpenedBeforeRef = useRef(false);
  const deletedMessageIdsRef = useRef(new Set<string>());
  const liveEditsRef = useRef(createLiveEditTracker());
  const pendingReactionsRef = useRef(new Set<string>());
  const isVoiceChatClosedRef = useRef(false);
  const recentRoomIdsRef = useRef<string[]>([]);
  const profileJournalRef = useRef(createProfileJournal());
  const presenceResyncRef = useRef(0);
  const sessionPresenceAbortRef = useRef<AbortController | null>(null);
  const sessionLoadIdRef = useRef(0);
  const mountedRef = useRef(false);
  const profilesRef = useRef(profiles);
  const drafts = useMemo(() => createDraftStore(), []);
  const onlineProfiles = useMemo(
    () =>
      createOnlineProfileLoader({
        fetchProfile: getUserProfile,
        isKnown: (userId) => profilesRef.current[userId] !== undefined,
        apply: (profile) =>
          setProfiles((prev) => {
            if (prev[profile.id]) return prev;
            return applyProfileUpdate(prev, profileUpdateFromUser(profile));
          }),
        timeoutMs: ONLINE_PROFILE_TIMEOUT_MS,
      }),
    [],
  );

  onAwayEndedRef.current = options?.onAwayEnded;
  activeRoomRef.current = activeRoom;
  activeDmIdRef.current = activeDmId;
  roomsRef.current = rooms;
  dmsRef.current = dms;
  messagesRef.current = messages;
  profilesRef.current = profiles;
  historyStatusRef.current = historyStatus;
  notificationsEnabledRef.current = notificationsEnabled;
  soundEnabledRef.current = soundEnabled;

  const commitVoicePresence = useCallback((next: VoicePresence) => {
    voicePresenceRef.current = next;
    setVoicePresence(next);
  }, []);

  const commitAwayPresence = useCallback((next: AwayPresence) => {
    awayPresenceRef.current = next;
    setAwayPresence(next);
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      sessionPresenceAbortRef.current?.abort();
      sessionPresenceAbortRef.current = null;
      onlineProfiles.cancel();
    };
  }, [onlineProfiles]);

  const cancelPresenceResync = useCallback(() => {
    presenceResyncRef.current += 1;
  }, []);

  const startPresenceResync = useCallback(() => {
    presenceResyncRef.current += 1;
    const generation = presenceResyncRef.current;

    void resyncPresence({
      fetchPresence: () => getPresence(AbortSignal.timeout(PRESENCE_FETCH_TIMEOUT_MS)),
      journal: profileJournalRef.current,
      apply: ({ presence, updates }) => {
        setProfiles((prev) => applyProfileUpdates(prev, updates));
        setMessages((prev) => updateMessageProfilesWith(prev, updates));
        setOnlineUsers((prev) => addUnknownPresenceUsers(prev, presence));
      },
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      delayFor: backoffDelay,
      isCancelled: () => !mountedRef.current || generation !== presenceResyncRef.current,
      isUnauthorizedError: isUnauthorized,
      onError: (error) => console.error("Falha ao atualizar a presença:", error),
    });
  }, []);

  const endSession = useCallback(() => {
    advanceSessionEpoch();
    void unsubscribePush({ notifyBackend: false });
    sessionLoadIdRef.current += 1;
    sessionPresenceAbortRef.current?.abort();
    sessionPresenceAbortRef.current = null;
    cancelPresenceResync();
    setBanner(null);
    clearUsername();
    setAuthed(false);
    setRooms([]);
    setDms([]);
    dmsRef.current = [];
    setRole(null);
    setEmail(null);
    setCurrentUserId(null);
    setActiveRoom(null);
    setActiveDmId(null);
    activeRoomRef.current = null;
    activeDmIdRef.current = null;
    setMessages({});
    setHistoryStatus({});
    historyStatusRef.current = {};
    olderHistoryRef.current = {};
    setOlderHistory({});
    hasOpenedBeforeRef.current = false;
    deletedMessageIdsRef.current = new Set();
    liveEditsRef.current.clear();
    pendingReactionsRef.current.clear();
    isVoiceChatClosedRef.current = false;
    recentRoomIdsRef.current = [];
    drafts.clearAll();
    setUnread({});
    setUnreadMarker(null);
    setTypingUsers({});
    setCallSessions({});
    commitVoicePresence({});
    commitAwayPresence({});
    awayConfirmationRef.current.reset();
    setOnlineUsers({});
    onlineProfiles.cancel();
    setProfiles({});
    selectedInitialRoomRef.current = false;
    clearActiveRoomId(typeof localStorage === "undefined" ? null : localStorage);
    queryClient.removeQueries({ queryKey: ["rooms"] });
    queryClient.removeQueries({ queryKey: ["me"] });
  }, [
    cancelPresenceResync,
    clearUsername,
    commitAwayPresence,
    commitVoicePresence,
    drafts,
    onlineProfiles,
    queryClient,
  ]);

  useEffect(() => {
    setUnauthorizedHandler(endSession);

    return () => setUnauthorizedHandler(null);
  }, [endSession]);

  const loadSession = useCallback(async () => {
    sessionLoadIdRef.current += 1;
    const loadId = sessionLoadIdRef.current;
    sessionPresenceAbortRef.current?.abort();
    const presenceController = new AbortController();
    const presenceTimer = setTimeout(() => presenceController.abort(), PRESENCE_FETCH_TIMEOUT_MS);
    sessionPresenceAbortRef.current = presenceController;

    try {
      const [nextRooms, currentUser, presence, nextDms] = await Promise.all([
        queryClient.ensureQueryData({
          queryKey: ["rooms"],
          queryFn: () => listRooms(),
          staleTime: 30_000,
        }),
        queryClient.ensureQueryData({
          queryKey: ["me"],
          queryFn: getCurrentUser,
          staleTime: 5 * 60_000,
        }),
        getPresence(presenceController.signal).catch(() => null),
        listDMs().catch(() => null),
      ]);
      if (loadId !== sessionLoadIdRef.current) return;

      setRooms(nextRooms);
      if (Array.isArray(nextDms)) setDms(sortDMs(nextDms));
      setUsername(currentUser.username);
      setRole(currentUser.role);
      setEmail(currentUser.email);
      setCurrentUserId(currentUser.id);
      setOnlineUsers((prev) => {
        if (!presence) {
          return addOnlineUser(prev, { userId: currentUser.id, username: currentUser.username });
        }

        const onlineList = (presence.online_users ?? []).map((u) => ({
          userId: u.user_id,
          username: u.username,
        }));
        const offlineList = (presence.offline_users ?? []).map((u) => ({
          userId: u.user_id,
          username: u.username,
        }));
        const next = replaceOnlineUsers(prev, onlineList);

        for (const user of offlineList) {
          if (!next[user.userId]) {
            next[user.userId] = { ...user, online: false };
          }
        }

        return next;
      });
      setProfiles((prev) =>
        applyProfileUpdates(prev, [
          profileUpdateFromUser(currentUser),
          ...[...(presence?.online_users ?? []), ...(presence?.offline_users ?? [])].map((user) =>
            profileUpdateFromUser({ ...user, id: user.user_id }),
          ),
        ]),
      );
      setAuthed(true);
      if (notificationsEnabledRef.current && notificationPermissionGranted()) {
        void syncPushSubscription(true).then((status) => {
          if (status === "error") {
            console.warn("Falha ao sincronizar assinatura Web Push.");
          }
        });
      }
      if (!presence) startPresenceResync();
    } catch (err) {
      if (loadId !== sessionLoadIdRef.current) return;

      if (isRequestCancelled(err)) {
        setSessionUnavailable(true);
        return;
      }

      if (isSessionRejected(err)) {
        setAuthed(false);
        return;
      }

      setAuthed(null);
      setSessionUnavailable(true);
    } finally {
      clearTimeout(presenceTimer);
      if (sessionPresenceAbortRef.current === presenceController) {
        sessionPresenceAbortRef.current = null;
      }
    }
  }, [queryClient, setUsername, startPresenceResync]);

  const retrySession = useCallback(() => {
    setSessionUnavailable(false);
    void loadSession();
  }, [loadSession]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const removeRoomLocally = useCallback(
    (roomId: string) => {
      setRooms((prev) => prev.filter((room) => room.id !== roomId));
      setMessages((prev) => removeRoom(prev, roomId));
      setHistoryStatus((prev) => removeRoom(prev, roomId));
      olderHistoryRef.current = removeRoom(olderHistoryRef.current, roomId);
      setOlderHistory((prev) => removeRoom(prev, roomId));
      setUnread((prev) => removeRoom(prev, roomId));
      setTypingUsers((prev) => removeRoom(prev, roomId));
      setCallSessions((prev) => removeRoom(prev, roomId));
      commitVoicePresence(removeRoom(voicePresenceRef.current, roomId));
      commitAwayPresence(removeRoom(awayPresenceRef.current, roomId));
      setActiveRoom((current) => (current?.id === roomId ? null : current));
      setUnreadMarker((current) => (current?.roomId === roomId ? null : current));
    },
    [commitAwayPresence, commitVoicePresence],
  );

  const handleRoomEvent = useCallback(
    (event: Extract<OutboundEvent, { type: "room" }>) => {
      if (event.action === "deleted") {
        removeRoomLocally(event.id);
        queryClient.setQueryData<Room[]>(["rooms"], (prev) =>
          prev?.filter((room) => room.id !== event.id),
        );
        return;
      }

      const current = roomsRef.current.find((room) => room.id === event.id);
      const room: Room = {
        id: event.id,
        name: event.name,
        created_by: current?.created_by ?? null,
        has_voice: event.has_voice,
        staff_only: event.staff_only,
        created_at: event.created_at,
        updated_at: current?.updated_at ?? null,
      };

      if (!canSeeRoom(room, role)) {
        removeRoomLocally(room.id);
        queryClient.setQueryData<Room[]>(["rooms"], (prev) =>
          prev?.filter((item) => item.id !== room.id),
        );
        return;
      }

      setRooms((prev) => upsertRoom(prev, room));
      queryClient.setQueryData<Room[]>(["rooms"], (prev) => upsertRoom(prev ?? [], room));
      setActiveRoom((active) => (active?.id === room.id ? { ...active, ...room } : active));

      if (event.staff_only) resubscribeRoomRef.current?.(room.id);
    },
    [queryClient, removeRoomLocally, role],
  );

  const handleMessageEvent = useCallback(
    (event: Extract<OutboundEvent, { type: "message" }>) => {
      if (event.action === "deleted") {
        deletedMessageIdsRef.current.add(event.id);
        setMessages((prev) => ({
          ...prev,
          [event.room_id]: (prev[event.room_id] ?? []).filter((message) => message.id !== event.id),
        }));
        return;
      }

      if (event.action === "created") {
        setMessages((prev) => appendMessage(prev, fromEvent(event)));
        setTypingUsers((prev) => removeTypingUser(prev, event.room_id, event.user_id));

        const room = roomsRef.current.find((r) => r.id === event.room_id);
        const hidden = typeof document !== "undefined" && document.hidden;
        const activeClosedVoiceRoom =
          activeRoomRef.current?.has_voice === true && isVoiceChatClosedRef.current;
        const isViewingRoom =
          event.room_id === activeRoomRef.current?.id && !activeClosedVoiceRoom && !hidden;
        if (
          !isViewingRoom &&
          shouldNotifyRoomMessage(room, voicePresenceRef.current, currentUserId)
        ) {
          setUnread((prev) => incrementUnread(prev, event.room_id));

          if (
            typeof document !== "undefined" &&
            canNotify(notificationsEnabledRef.current, document.hidden)
          ) {
            void showLocalNotification(`# ${room?.name ?? "Sala"}`, {
              body: `${event.username ?? "Alguém"}: ${event.content ?? ""}`,
              tag: `room:${event.room_id}`,
              data: {
                roomId: event.room_id,
                url: `/?room=${encodeURIComponent(event.room_id)}`,
              },
            });
          }

          if (typeof document !== "undefined" && soundEnabledRef.current) {
            playMessageSound();
          }
        }

        if (event.room_id === activeRoomRef.current?.id && event.user_id === currentUserId) {
          setUnreadMarker(null);
        }

        return;
      }

      if (event.action === "updated") {
        liveEditsRef.current.markEdited(event.id);
        setMessages((prev) => ({
          ...prev,
          [event.room_id]: (prev[event.room_id] ?? []).map((message) =>
            message.id === event.id
              ? {
                  ...message,
                  content: event.content,
                  updatedAt: event.updated_at ? event.updated_at : message.updatedAt,
                }
              : message,
          ),
        }));
      }
    },
    [currentUserId],
  );

  const refreshDMs = useCallback(async () => {
    try {
      const next = await listDMs();
      if (!mountedRef.current) return;
      if (Array.isArray(next)) setDms(sortDMs(next));
    } catch (err) {
      if (isUnauthorized(err)) setAuthed(false);
    }
  }, []);

  const handleDMEvent = useCallback(
    (
      event: Extract<
        OutboundEvent,
        {
          type:
            | "dm.message.created"
            | "dm.message.updated"
            | "dm.message.deleted"
            | "dm.reaction_added"
            | "dm.reaction_removed"
            | "dm.typing";
        }
      >,
    ) => {
      const dmKey = dmKeyFor(event.conversation_id);

      if (event.type === "dm.typing") {
        setTypingUsers((prev) =>
          updateTypingUsers(
            prev,
            {
              type: "typing",
              action: event.action,
              room_id: dmKey,
              user_id: event.user_id,
              username: event.username,
            },
            currentUserId,
            Date.now(),
          ),
        );
        return;
      }

      if (event.type === "dm.message.deleted") {
        deletedMessageIdsRef.current.add(event.id);
        setMessages((prev) => ({
          ...prev,
          [dmKey]: (prev[dmKey] ?? []).filter((message) => message.id !== event.id),
        }));
        return;
      }

      if (event.type === "dm.message.updated") {
        liveEditsRef.current.markEdited(event.id);
        setMessages((prev) => ({
          ...prev,
          [dmKey]: (prev[dmKey] ?? []).map((message) =>
            message.id === event.id
              ? { ...message, content: event.content, updatedAt: event.updated_at }
              : message,
          ),
        }));
        return;
      }

      if (event.type !== "dm.message.created") return;

      const isKnown = dmsRef.current.some((item) => item.id === event.conversation_id);
      setMessages((prev) => appendMessage(prev, dmMessageFromEvent(event)));
      setTypingUsers((prev) => removeTypingUser(prev, dmKey, event.user_id));
      setDms((prev) => applyDMMessageToConversations(prev, event, currentUserId));
      if (!isKnown) void refreshDMs();

      const isFromPeer = event.user_id !== currentUserId;
      const isHidden = typeof document !== "undefined" && document.hidden;
      if (isFromPeer && (activeDmIdRef.current !== event.conversation_id || isHidden)) {
        setUnread((prev) => incrementUnread(prev, dmKey));

        if (
          typeof document !== "undefined" &&
          canNotify(notificationsEnabledRef.current, document.hidden)
        ) {
          new Notification(event.display_name || event.username, {
            body: event.content,
          });
        }

        if (typeof document !== "undefined" && soundEnabledRef.current) {
          playMessageSound();
        }
      }

      if (activeDmIdRef.current === event.conversation_id && event.user_id === currentUserId) {
        setUnreadMarker(null);
      }
    },
    [currentUserId, refreshDMs],
  );

  const handleEvent = useCallback(
    (event: OutboundEvent) => {
      if (
        event.type === "dm.message.created" ||
        event.type === "dm.message.updated" ||
        event.type === "dm.message.deleted" ||
        event.type === "dm.reaction_added" ||
        event.type === "dm.reaction_removed" ||
        event.type === "dm.typing"
      ) {
        handleDMEvent(event);
        return;
      }

      if (event.type === "error") {
        const message = event.error ?? "Erro no servidor.";
        toast.error(message, { id: message });
        return;
      }

      if (event.type === "room") {
        handleRoomEvent(event);
        return;
      }

      if (event.type === "typing") {
        setTypingUsers((prev) => updateTypingUsers(prev, event, currentUserId, Date.now()));
        return;
      }

      if (
        event.type === "voice.presence.joined" ||
        event.type === "voice.presence.left" ||
        event.type === "voice.presence.snapshot"
      ) {
        const nextPresence = updateVoicePresence(voicePresenceRef.current, event);
        commitVoicePresence(nextPresence);
        setCallSessions((prev) => dropSessionWithoutPresence(prev, nextPresence, event.room_id));
        return;
      }

      if (event.type === "voice.away.snapshot") {
        commitAwayPresence(applyAwaySnapshot(awayPresenceRef.current, event.room_id, event.away));
        if (
          currentUserId !== null &&
          awayConfirmationRef.current.observe(event.room_id, event.away, currentUserId)
        ) {
          onAwayEndedRef.current?.({
            roomId: event.room_id,
            userId: currentUserId,
            reason: "snapshot_absent",
          });
        }
        return;
      }

      if (event.type === "voice.session.snapshot") {
        const receivedAt = Date.now();
        setCallSessions((prev) => applySessionSnapshot(prev, event, receivedAt));
        return;
      }

      if (event.type === "voice.away.resync") {
        awayConfirmationRef.current.reset();
        return;
      }

      if (event.type === "voice.away.ended") {
        onAwayEndedRef.current?.({
          roomId: event.room_id,
          userId: event.user_id,
          reason: event.reason,
        });
        return;
      }

      if (event.type === "user.profile.updated") {
        profileJournalRef.current.record(event);
        setProfiles((prev) => applyProfileUpdate(prev, event));
        setMessages((prev) => updateMessageProfiles(prev, event));
        setDms((prev) => updateDMPeerProfile(prev, event));
        return;
      }

      if (event.type === "user.online") {
        setOnlineUsers((prev) =>
          addOnlineUser(prev, { userId: event.userId, username: event.username }),
        );
        onlineProfiles.load(event.userId);
        return;
      }

      if (event.type === "user.offline") {
        setOnlineUsers((prev) => removeOnlineUser(prev, event.userId, event.username));
        return;
      }

      if (event.type === "presence.snapshot") {
        setOnlineUsers((prev) => replaceOnlineUsers(prev, event.online_users));
        return;
      }

      if (event.type === "reaction") {
        if (event.room_id === ZERO_UUID) return;
        setMessages((prev) =>
          updateMessageReactions(prev, event.room_id, event.message_id, (reactions) =>
            event.action === "added"
              ? applyReactionAdded(reactions, {
                  emoji: event.emoji,
                  userId: event.user_id,
                  count: event.count,
                })
              : applyReactionRemoved(reactions, {
                  emoji: event.emoji,
                  userId: event.user_id,
                  count: event.count,
                }),
          ),
        );
        return;
      }

      if (event.type !== "message" || event.room_id === ZERO_UUID) return;
      handleMessageEvent(event);
    },
    [
      commitAwayPresence,
      commitVoicePresence,
      currentUserId,
      handleDMEvent,
      handleMessageEvent,
      handleRoomEvent,
      onlineProfiles,
    ],
  );

  const {
    status,
    subscribeRoom,
    unsubscribeRoom,
    resubscribeRoom,
    sendMessage,
    sendDMMessage,
    sendTyping,
    sendDMTyping,
    sendVoiceLeave,
    setAwayIntent,
    dropAwayIntent,
    resendAwayIntent,
  } = useSocket({
    enabled: authed === true,
    onEvent: handleEvent,
    onProtocolError: setBanner,
    onSessionExpired: () => {
      endSession();
      setBanner("Sessão encerrada no servidor. Entre novamente.");
    },
    isSessionAlive: checkSessionAlive,
  });

  resubscribeRoomRef.current = resubscribeRoom;

  useEffect(() => {
    const { toSubscribe, toUnsubscribe } = diffRoomSubscriptions(
      subscribedRoomsRef.current,
      rooms.map((room) => room.id),
    );

    for (const roomId of toSubscribe) subscribeRoom(roomId);
    for (const roomId of toUnsubscribe) {
      unsubscribeRoom(roomId);
      setCallSessions((prev) => removeRoom(prev, roomId));
    }
    subscribedRoomsRef.current = new Set(toSubscribe);
  }, [rooms, subscribeRoom, unsubscribeRoom]);

  useEffect(() => {
    if (status !== "connecting") return;
    awayConfirmationRef.current.reset();
  }, [status]);

  const typingAnnouncer = useMemo(
    () =>
      createTypingAnnouncer({
        send: sendTyping,
        startDelayMs: TYPING_START_DELAY_MS,
        resendIntervalMs: TYPING_RESEND_INTERVAL_MS,
      }),
    [sendTyping],
  );

  const dmTypingAnnouncer = useMemo(
    () =>
      createTypingAnnouncer({
        send: sendDMTyping,
        startDelayMs: TYPING_START_DELAY_MS,
        resendIntervalMs: TYPING_RESEND_INTERVAL_MS,
      }),
    [sendDMTyping],
  );

  const setTyping = useCallback(
    (typing: boolean) => {
      const dmId = activeDmIdRef.current;
      if (dmId) {
        typingAnnouncer.stop();
        if (!typing) {
          dmTypingAnnouncer.stop();
          return;
        }
        dmTypingAnnouncer.typing(dmId);
        return;
      }

      dmTypingAnnouncer.stop();
      const roomId = activeRoomRef.current?.id;

      if (!typing || !roomId) {
        typingAnnouncer.stop();
        return;
      }

      typingAnnouncer.typing(roomId);
    },
    [dmTypingAnnouncer, typingAnnouncer],
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setTypingUsers((prev) => expireTypingUsers(prev, Date.now()));
    }, TYPING_EXPIRY_TICK_MS);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      typingAnnouncer.stop();
      dmTypingAnnouncer.stop();
    };
  }, [dmTypingAnnouncer, typingAnnouncer]);

  const fetchMessages = useCallback(
    (targetId: string, before?: string) =>
      fetchPageWithLiveProfiles({
        journal: profileJournalRef.current,
        fetchPage: () =>
          targetId.startsWith(DM_KEY_PREFIX)
            ? listDMMessages(targetId.slice(DM_KEY_PREFIX.length), HISTORY_PAGE_SIZE, before)
            : listMessages(targetId, HISTORY_PAGE_SIZE, before),
      }),
    [],
  );

  const loadHistory = useCallback(
    async (roomId: string) => {
      const knownBeforeFetch = new Set((messagesRef.current[roomId] ?? []).map((m) => m.id));
      const editCheckpoint = liveEditsRef.current.checkpoint();
      const page = await fetchMessages(roomId);
      olderHistoryRef.current = seedOlderHistory(olderHistoryRef.current, roomId, page.nextBefore);
      setOlderHistory((prev) => seedOlderHistory(prev, roomId, page.nextBefore));
      const fetched = page.messages.map((message) => fromHistory(message, roomId));
      const options = {
        deletedIds: deletedMessageIdsRef.current,
        editedDuringFetchIds: liveEditsRef.current.editedSince(editCheckpoint),
        knownBeforeFetch,
        pageSize: HISTORY_PAGE_SIZE,
      };

      setMessages((prev) => ({
        ...prev,
        [roomId]: mergeHistory(prev[roomId] ?? [], fetched, options),
      }));

      return mergeHistory(messagesRef.current[roomId] ?? [], fetched, options);
    },
    [fetchMessages],
  );

  const commitOlderHistory = useCallback(
    (roomId: string, patch: Parameters<typeof patchOlderHistory>[2]) => {
      olderHistoryRef.current = patchOlderHistory(olderHistoryRef.current, roomId, patch);
      setOlderHistory(olderHistoryRef.current);
    },
    [],
  );

  const loadOlder = useCallback(
    (roomId: string) =>
      loadOlderPage({
        roomId,
        getHistories: () => olderHistoryRef.current,
        fetchPage: (cursor) => fetchMessages(roomId, cursor),
        commit: commitOlderHistory,
        applyPage: (page) => {
          const older = page.messages.map((message) => fromHistory(message, roomId));
          setMessages((prev) => ({
            ...prev,
            [roomId]: mergeOlderPage(prev[roomId] ?? [], older, {
              deletedIds: deletedMessageIdsRef.current,
            }),
          }));
        },
        onUnauthorized: () => setAuthed(false),
        onFailure: () =>
          toast.error("Não consegui carregar as mensagens antigas.", {
            id: "older-history-failed",
          }),
        isUnauthorizedError: isUnauthorized,
      }),
    [commitOlderHistory, fetchMessages],
  );

  const loadRoomHistory = useCallback(
    async (roomId: string, unreadCount: number) => {
      setHistoryStatus((prev) => markHistoryStatus(prev, roomId, "loading"));
      historyStatusRef.current = markHistoryStatus(historyStatusRef.current, roomId, "loading");
      setLoadingHistory(true);

      try {
        const merged = await loadHistory(roomId);
        setHistoryStatus((prev) => markHistoryStatus(prev, roomId, "loaded"));
        historyStatusRef.current = markHistoryStatus(historyStatusRef.current, roomId, "loaded");

        const markerId = firstUnreadMessageId(merged, unreadCount);
        const activeKey = activeDmIdRef.current
          ? dmKeyFor(activeDmIdRef.current)
          : activeRoomRef.current?.id;
        if (activeKey === roomId && markerId) {
          setUnreadMarker({ roomId, messageId: markerId });
        }
      } catch (err) {
        setHistoryStatus((prev) => markHistoryStatus(prev, roomId, "failed"));
        historyStatusRef.current = markHistoryStatus(historyStatusRef.current, roomId, "failed");

        if (isUnauthorized(err)) {
          setAuthed(false);
          return;
        }

        toast.error("Não consegui carregar o histórico.", { id: "history-load-failed" });
      } finally {
        setLoadingHistory(false);
      }
    },
    [loadHistory],
  );

  const setVoiceChatVisible = useCallback((visible: boolean) => {
    isVoiceChatClosedRef.current = !visible;
  }, []);

  const openRoom = useCallback(
    async (room: Room) => {
      if (room.has_voice) isVoiceChatClosedRef.current = false;

      if (room.id === activeRoomRef.current?.id && activeDmIdRef.current === null) {
        if (room.has_voice) {
          setUnread((prev) => clearUnread(prev, room.id));
        }
        return;
      }

      setTyping(false);
      setActiveDmId(null);
      activeDmIdRef.current = null;
      setActiveRoom(room);
      activeRoomRef.current = room;
      if (!room.has_voice) {
        writeActiveRoomId(typeof localStorage === "undefined" ? null : localStorage, room.id);
      }
      const unreadCount = unread[room.id] ?? 0;
      const cachedMessages = messages[room.id];
      const cachedMarkerId = cachedMessages
        ? firstUnreadMessageId(cachedMessages, unreadCount)
        : null;
      setUnreadMarker(cachedMarkerId ? { roomId: room.id, messageId: cachedMarkerId } : null);
      setUnread((prev) => clearUnread(prev, room.id));
      subscribeRoom(room.id);
      recentRoomIdsRef.current = rememberRecentRoom(recentRoomIdsRef.current, room.id);

      if (!needsHistory(historyStatusRef.current, room.id)) return;

      await loadRoomHistory(room.id, unreadCount);
    },
    [loadRoomHistory, messages, setTyping, subscribeRoom, unread],
  );

  const openDM = useCallback(
    async (dmId: string) => {
      if (dmId === activeDmIdRef.current && activeRoomRef.current === null) return;

      setTyping(false);
      setActiveRoom(null);
      activeRoomRef.current = null;
      setActiveDmId(dmId);
      activeDmIdRef.current = dmId;
      selectedInitialRoomRef.current = true;
      const dmKey = dmKeyFor(dmId);
      const unreadCount = unread[dmKey] ?? 0;
      const cachedMessages = messages[dmKey];
      const cachedMarkerId = cachedMessages
        ? firstUnreadMessageId(cachedMessages, unreadCount)
        : null;
      setUnreadMarker(cachedMarkerId ? { roomId: dmKey, messageId: cachedMarkerId } : null);
      setUnread((prev) => clearUnread(prev, dmKey));

      if (!needsHistory(historyStatusRef.current, dmKey)) return;

      await loadRoomHistory(dmKey, unreadCount);
    },
    [loadRoomHistory, messages, setTyping, unread],
  );

  const clearActiveDM = useCallback(() => {
    setActiveDmId(null);
    activeDmIdRef.current = null;
  }, []);

  const openOrCreateDM = useCallback(
    async (peerUserId: string) => {
      if (!peerUserId || peerUserId === currentUserId) return null;

      try {
        const conversation = await createOrGetDMApi(peerUserId);
        setDms((prev) => upsertDM(prev, conversation));
        await openDM(conversation.id);
        return conversation;
      } catch (err) {
        if (isUnauthorized(err)) {
          setAuthed(false);
          return null;
        }
        toast.error("Não consegui abrir a conversa direta.", { id: "dm-open-failed" });
        return null;
      }
    },
    [currentUserId, openDM],
  );

  const retryHistory = useCallback(
    async (roomId: string) => {
      if (!needsHistory(historyStatusRef.current, roomId)) return;
      await loadRoomHistory(roomId, 0);
    },
    [loadRoomHistory],
  );

  useEffect(() => {
    if (status === "closed" || status === "connecting") return;

    const shouldRefetch = shouldRefetchAfterStatus({
      hasOpenedBefore: hasOpenedBeforeRef.current,
      status,
    });
    hasOpenedBeforeRef.current = true;
    if (!shouldRefetch) return;

    startPresenceResync();
    void refreshDMs();

    let cancelled = false;
    const roomIds = roomsToRefetch(
      historyStatusRef.current,
      roomsRef.current.map((room) => room.id),
      {
        activeRoomId: activeRoomRef.current?.id ?? null,
        recentRoomIds: recentRoomIdsRef.current,
      },
    );
    if (activeDmIdRef.current) {
      const activeDmKey = dmKeyFor(activeDmIdRef.current);
      if (historyStatusRef.current[activeDmKey] !== undefined && !roomIds.includes(activeDmKey)) {
        roomIds.push(activeDmKey);
      }
    }

    const staleStatuses = markStaleRooms(historyStatusRef.current, roomIds);
    historyStatusRef.current = staleStatuses;
    setHistoryStatus(staleStatuses);

    void refetchHistoryStaggered({
      roomIds,
      fetchRoom: async (roomId) => {
        await loadHistory(roomId);
      },
      onError: (roomId, error) => {
        console.error(`Falha ao atualizar o histórico da sala ${roomId}:`, error);
        const failureStatus = historyFailureStatus(roomId, activeRoomRef.current?.id ?? null);
        setHistoryStatus((prev) => markHistoryStatus(prev, roomId, failureStatus));
        historyStatusRef.current = markHistoryStatus(
          historyStatusRef.current,
          roomId,
          failureStatus,
        );
      },
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      delayMs: HISTORY_REFETCH_DELAY_MS,
      isCancelled: () => cancelled,
    });

    return () => {
      cancelled = true;
      cancelPresenceResync();
    };
  }, [status, loadHistory, refreshDMs, startPresenceResync, cancelPresenceResync]);

  const dismissUnreadMarker = useCallback((roomId: string) => {
    setUnreadMarker((current) => (current?.roomId === roomId ? null : current));
  }, []);

  useEffect(() => {
    if (selectedInitialRoomRef.current || activeRoom || activeDmId || rooms.length === 0) return;

    const storage = typeof localStorage === "undefined" ? null : localStorage;
    const requestedId =
      typeof window === "undefined" ? null : readRoomParamFromSearch(window.location.search);
    const requestedRoom = requestedId
      ? rooms.find((room) => room.id === requestedId && !room.has_voice)
      : undefined;
    const persistedId = readActiveRoomId(storage);
    const persistedRoom = persistedId
      ? rooms.find((room) => room.id === persistedId && !room.has_voice)
      : undefined;

    const room = requestedRoom ?? persistedRoom ?? firstTextRoom(rooms);

    if (room) {
      selectedInitialRoomRef.current = true;
      void openRoom(room);
    }
  }, [rooms, activeRoom, activeDmId, openRoom]);

  const applyRoomUpdate = useCallback(
    (room: Room) => {
      setRooms((prev) => upsertRoom(prev, room));
      queryClient.setQueryData<Room[]>(["rooms"], (prev) => upsertRoom(prev ?? [], room));
      setActiveRoom((current) => (current?.id === room.id ? { ...current, ...room } : current));
    },
    [queryClient],
  );

  const createRoom = useCallback(
    async (input: { name: string; hasVoice: boolean; staffOnly: boolean }) => {
      const room = await createRoomApi(input);

      applyRoomUpdate(room);

      if (!room.has_voice) void openRoom(room);
    },
    [applyRoomUpdate, openRoom],
  );

  const updateRoom = useCallback(
    async (roomId: string, input: { name: string; staffOnly?: boolean }) => {
      applyRoomUpdate(await updateRoomApi(roomId, input));
    },
    [applyRoomUpdate],
  );

  const deleteRoom = useCallback(
    async (roomId: string) => {
      await deleteRoomApi(roomId);
      removeRoomLocally(roomId);
      queryClient.setQueryData<Room[]>(["rooms"], (prev) =>
        prev?.filter((room) => room.id !== roomId),
      );
    },
    [queryClient, removeRoomLocally],
  );

  const deleteMessage = useCallback(async ({ id, roomId }: ChatMessage) => {
    try {
      const request = roomId.startsWith(DM_KEY_PREFIX)
        ? deleteDMMessageApi(roomId.slice(DM_KEY_PREFIX.length), id)
        : deleteMessageApi(roomId, id);
      await request;
      deletedMessageIdsRef.current.add(id);

      setMessages((prev) => ({
        ...prev,
        [roomId]: (prev[roomId] ?? []).filter((message) => message.id !== id),
      }));
    } catch (err) {
      if (isUnauthorized(err)) {
        setAuthed(false);
        return;
      }

      toast.error("Não consegui excluir a mensagem.", { id: "message-delete-failed" });
    }
  }, []);

  const toggleReaction = useCallback(
    async (roomId: string, messageId: string, emoji: string) => {
      if (!currentUserId) return;
      const target = messagesRef.current[roomId]?.find((message) => message.id === messageId);
      if (!target) return;

      const key = `${roomId}:${messageId}:${emoji}`;
      if (pendingReactionsRef.current.has(key)) return;
      pendingReactionsRef.current.add(key);

      const adding = shouldAddReaction(target.reactions, emoji, currentUserId);
      const previousEntry = target.reactions?.find((reaction) => reaction.emoji === emoji);
      setMessages((prev) =>
        updateMessageReactions(prev, roomId, messageId, (reactions) =>
          adding
            ? applyReactionAdded(reactions, { emoji, userId: currentUserId })
            : applyReactionRemoved(reactions, { emoji, userId: currentUserId }),
        ),
      );

      try {
        const summary = adding
          ? await addReactionApi(roomId, messageId, emoji)
          : await removeReactionApi(roomId, messageId, emoji);
        setMessages((prev) =>
          updateMessageReactions(prev, roomId, messageId, (reactions) =>
            replaceReactionSummary(reactions, summary),
          ),
        );
      } catch (err) {
        setMessages((prev) =>
          updateMessageReactions(prev, roomId, messageId, (reactions) =>
            restoreReactionEntry(reactions, emoji, previousEntry),
          ),
        );
        if (isUnauthorized(err)) {
          setAuthed(false);
          return;
        }
        const message =
          err instanceof ApiError && err.message ? err.message : "Não consegui atualizar a reação.";
        toast.error(message, { id: "reaction-update-failed" });
      } finally {
        pendingReactionsRef.current.delete(key);
      }
    },
    [currentUserId],
  );

  const updateDMMessage = useCallback((dmKey: string, messageId: string, content: string) => {
    const dmId = dmKey.startsWith(DM_KEY_PREFIX) ? dmKey.slice(DM_KEY_PREFIX.length) : dmKey;
    return updateDMMessageApi(dmId, messageId, content);
  }, []);

  const authenticate = useCallback(
    (name: string) => {
      advanceSessionEpoch();
      void queryClient.cancelQueries({ queryKey: ["rooms"] });
      void queryClient.cancelQueries({ queryKey: ["me"] });
      queryClient.removeQueries({ queryKey: ["rooms"] });
      queryClient.removeQueries({ queryKey: ["me"] });
      setUsername(name);
      setBanner(null);
      selectedInitialRoomRef.current = false;
      void loadSession();
    },
    [queryClient, setUsername, loadSession],
  );

  const logout = useCallback(async () => {
    await unsubscribePush();
    try {
      await logoutApi();
    } catch {
      // best-effort: estado local é limpo mesmo se o servidor não responder
    } finally {
      endSession();
    }
  }, [endSession]);

  const dismissBanner = useCallback(() => setBanner(null), []);

  const showBanner = useCallback((message: string) => setBanner(message), []);

  const applyOwnProfile = useCallback(
    (changes: ProfileChanges) => {
      if (!currentUserId || !username) return;
      const update = { ...changes, userId: currentUserId, username };
      profileJournalRef.current.record(update);
      setProfiles((prev) => applyProfileUpdate(prev, update));
      setMessages((prev) => updateMessageProfiles(prev, update));
    },
    [currentUserId, username],
  );

  const updateEmail = useCallback(
    async (next: string) => {
      const updated = await updateEmailApi(next);
      setEmail(updated.email);
      queryClient.setQueryData<CurrentUser>(["me"], (prev) => {
        if (!prev) return prev;
        return { ...prev, email: updated.email };
      });
      return updated.email;
    },
    [queryClient],
  );

  const toggleNotifications = useCallback(async () => {
    if (typeof Notification === "undefined") return;

    const next = !notificationsEnabledRef.current;

    if (!next) {
      writeNotificationsEnabled(typeof localStorage === "undefined" ? null : localStorage, false);
      setNotificationsEnabled(false);
      if (isPushSupported()) void syncPushSubscription(false);
      return;
    }

    if (Notification.permission === "default") {
      await Notification.requestPermission();
    }

    if (!notificationPermissionGranted()) {
      toast.error(
        "Notificações bloqueadas no navegador. Libere nas configurações do navegador e tente de novo.",
        { id: "notifications-blocked" },
      );
      return;
    }

    writeNotificationsEnabled(typeof localStorage === "undefined" ? null : localStorage, true);
    setNotificationsEnabled(true);
    if (!isPushSupported()) return;
    const status = await syncPushSubscription(true);
    if (status === "error") {
      toast.error("Não foi possível ativar as notificações em segundo plano.", {
        id: "push-sync-failed",
      });
    }
  }, []);

  const toggleSound = useCallback(async () => {
    const next = !soundEnabledRef.current;
    writeSoundEnabled(typeof localStorage === "undefined" ? null : localStorage, next);
    setSoundEnabled(next);
  }, []);

  const baseTitle = "Vozzera — servidor privado de chat e voz";

  useEffect(() => {
    const render = () => {
      if (typeof document === "undefined") return;

      const count = totalUnread(unread);
      document.title = count > 0 && document.hidden ? `(${count}) ${baseTitle}` : baseTitle;
    };

    render();

    document.addEventListener("visibilitychange", render);
    window.addEventListener("focus", render);

    return () => {
      document.removeEventListener("visibilitychange", render);
      window.removeEventListener("focus", render);
    };
  }, [unread]);

  return {
    username,
    email,
    currentUserId,
    onlineUsers,
    profiles,
    applyOwnProfile,
    authed,
    sessionUnavailable,
    retrySession,
    rooms,
    dms,
    canManageRooms: canManageRooms(role),
    canModerateMessages: canModerateMessages(role),
    activeRoom,
    activeDmId,
    messages,
    banner,
    loadingHistory,
    historyStatus,
    olderHistory,
    loadOlder,
    retryHistory,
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
    socketStatus: status,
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
  };
}
