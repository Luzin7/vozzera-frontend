import { resolveApiBaseUrl } from "@/lib/vozzera/api-url";
import type { ProfileFields, UserProfile } from "@/lib/vozzera/profile";
import type {
  CurrentUser,
  DMConversation,
  HistoryMessage,
  LoginResponse,
  MessageReaction,
  PresenceSnapshot,
  RegisterRequest,
  RegisterResponse,
  Room,
  UpdateEmailResponse,
} from "@/lib/vozzera/types";

export const API_BASE: string = resolveApiBaseUrl({
  isProduction: import.meta.env.PROD,
  value: import.meta.env["VITE_API_URL"] as string | undefined,
});

const ERROR_CODE_HEADER = "X-Error-Code";
const DISPLAY_NAME_TAKEN_CODE = "display_name_taken";

export class ApiError extends Error {
  status: number;
  code: string | null;
  constructor(status: number, message: string, code: string | null = null) {
    super(message || `Erro ${status}`);
    this.status = status;
    this.code = code;
    this.name = "ApiError";
  }
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export function isDisplayNameTaken(error: unknown): boolean {
  return error instanceof ApiError && error.code === DISPLAY_NAME_TAKEN_CODE;
}

function parseErrorCode(headers: Headers): string | null {
  const code = headers.get(ERROR_CODE_HEADER)?.trim();
  return code || null;
}

let onUnauthorized: (() => void) | null = null;
let sessionEpoch = 0;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

export function advanceSessionEpoch(): void {
  sessionEpoch += 1;
}

function notifyIfCurrentEpoch(requestEpoch: number): void {
  if (requestEpoch !== sessionEpoch) return;
  onUnauthorized?.();
}

type RequestOptions = RequestInit & { notifyUnauthorized?: boolean };

async function request(path: string, opts: RequestOptions): Promise<Response> {
  const { notifyUnauthorized = true, ...fetchOpts } = opts;
  const requestEpoch = sessionEpoch;
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...fetchOpts,
  });

  if (res.status === 401 && notifyUnauthorized) {
    notifyIfCurrentEpoch(requestEpoch);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ApiError(res.status, text.trim(), parseErrorCode(res.headers));
  }

  return res;
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await request(path, opts);

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function jsonBody(data: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  };
}

function jsonRequest(method: "POST" | "PATCH", data: unknown): RequestInit {
  return { ...jsonBody(data), method };
}

export const login = (username: string, password: string) =>
  api<LoginResponse>("/api/login", {
    ...jsonBody({ username, password }),
    notifyUnauthorized: false,
  });

export const register = ({ username, password, email, inviteCode }: RegisterRequest) =>
  api<RegisterResponse>("/api/register", {
    ...jsonBody({ username, password, email, invite_code: inviteCode }),
    notifyUnauthorized: false,
  });

export const requestPasswordReset = (email: string) =>
  api("/api/forgot-password", { ...jsonBody({ email }), notifyUnauthorized: false });

export const resetPassword = (token: string, password: string) =>
  api("/api/reset-password", { ...jsonBody({ token, password }), notifyUnauthorized: false });

export const logout = () => api<void>("/api/logout", { method: "POST" });

export const listRooms = () => api<Room[]>("/api/rooms");

export const getCurrentUser = () => api<CurrentUser>("/api/me");

export const getUserProfile = (id: string, signal: AbortSignal) =>
  api<UserProfile>(`/api/users/${encodeURIComponent(id)}/profile`, { signal });

const SESSION_PROBE_TIMEOUT_MS = 5000;

export const probeCurrentUser = () =>
  api<CurrentUser>("/api/me", {
    signal: AbortSignal.timeout(SESSION_PROBE_TIMEOUT_MS),
    notifyUnauthorized: false,
  });

export const updateEmail = (email: string) =>
  api<UpdateEmailResponse>("/api/me", jsonRequest("PATCH", { email }));

export const updateProfile = (profile: ProfileFields) =>
  api<ProfileFields>("/api/me", jsonRequest("PATCH", profile));

export function uploadAvatar(
  image: Blob,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
): Promise<{ avatar_url: string }> {
  return new Promise((resolve, reject) => {
    const requestEpoch = sessionEpoch;
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    xhr.open("POST", `${API_BASE}/api/me/avatar`);
    xhr.withCredentials = true;
    xhr.timeout = 120_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded * 100) / event.total));
    };
    xhr.onload = () => {
      signal.removeEventListener("abort", abort);
      if (xhr.status === 401) notifyIfCurrentEpoch(requestEpoch);
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(xhr.status, "Não foi possível alterar a foto."));
        return;
      }
      try {
        resolve(JSON.parse(xhr.responseText) as { avatar_url: string });
      } catch {
        reject(new ApiError(xhr.status, "Resposta inválida ao enviar a foto."));
      }
    };
    xhr.onerror =
      xhr.ontimeout =
      xhr.onabort =
        () => {
          signal.removeEventListener("abort", abort);
          reject(new ApiError(0, "Envio interrompido. Tente novamente."));
        };
    if (signal.aborted) {
      reject(new ApiError(0, "Envio cancelado."));
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
    const form = new FormData();
    form.append("file", image, "avatar");
    xhr.send(form);
  });
}

export const deleteAvatar = () => api<void>("/api/me/avatar", { method: "DELETE" });

type CreateRoomInput = { name: string; hasVoice: boolean; staffOnly: boolean };

export const createRoom = ({ name, hasVoice, staffOnly }: CreateRoomInput) =>
  api<Room>("/api/rooms", jsonBody({ name, has_voice: hasVoice, staff_only: staffOnly }));

type UpdateRoomInput = { name: string; staffOnly?: boolean };

function updateRoomBody({ name, staffOnly }: UpdateRoomInput): Record<string, unknown> {
  if (staffOnly === undefined) return { name };
  return { name, staff_only: staffOnly };
}

export const updateRoom = (roomId: string, input: UpdateRoomInput) =>
  api<Room>(`/api/rooms/${roomId}`, jsonRequest("PATCH", updateRoomBody(input)));

export const deleteRoom = (roomId: string) =>
  api<void>(`/api/rooms/${roomId}`, { method: "DELETE" });

const HISTORY_FETCH_TIMEOUT_MS = 10_000;

export type MessagesPage = { messages: HistoryMessage[]; nextBefore: string | null };

export function parseNextBefore(headers: Headers): string | null {
  const cursor = headers.get("X-Next-Before")?.trim();
  return cursor || null;
}

export async function listMessages(
  roomId: string,
  limit = 50,
  before?: string,
): Promise<MessagesPage> {
  const cursor = before ? `&before=${encodeURIComponent(before)}` : "";
  const res = await request(`/api/rooms/${roomId}/messages?limit=${limit}${cursor}`, {
    signal: AbortSignal.timeout(HISTORY_FETCH_TIMEOUT_MS),
  });

  return {
    messages: (await res.json()) as HistoryMessage[],
    nextBefore: parseNextBefore(res.headers),
  };
}

export const updateMessage = (roomId: string, messageId: string, content: string) =>
  api<HistoryMessage>(`/api/rooms/${roomId}/messages/${messageId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ content }),
  });

export const deleteMessage = (roomId: string, messageId: string) =>
  api(`/api/rooms/${roomId}/messages/${messageId}`, {
    method: "DELETE",
  });

export const addReaction = (roomId: string, messageId: string, emoji: string) =>
  api<MessageReaction>(`/api/rooms/${roomId}/messages/${messageId}/reactions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emoji }),
  });

export const removeReaction = (roomId: string, messageId: string, emoji: string) =>
  api<MessageReaction>(`/api/rooms/${roomId}/messages/${messageId}/reactions`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emoji }),
  });

export type UpdateDMMessageResponse = {
  id: string;
  conversation_id: string;
  content: string;
  updated_at: string;
};

export type DeleteDMMessageResponse = {
  id: string;
  conversation_id: string;
  user_id: string;
  content: string;
  created_at: string;
};

export const createOrGetDM = (peerUserId: string) =>
  api<DMConversation>("/api/dms", jsonBody({ peer_user_id: peerUserId }));

export const listDMs = () => api<DMConversation[]>("/api/dms");

export async function listDMMessages(
  dmId: string,
  limit = 50,
  before?: string,
): Promise<MessagesPage> {
  const cursor = before ? `&before=${encodeURIComponent(before)}` : "";
  const res = await request(`/api/dms/${dmId}/messages?limit=${limit}${cursor}`, {
    signal: AbortSignal.timeout(HISTORY_FETCH_TIMEOUT_MS),
  });

  return {
    messages: (await res.json()) as HistoryMessage[],
    nextBefore: parseNextBefore(res.headers),
  };
}

export const updateDMMessage = (dmId: string, messageId: string, content: string) =>
  api<UpdateDMMessageResponse>(`/api/dms/${dmId}/messages/${messageId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ content }),
  });

export const deleteDMMessage = (dmId: string, messageId: string) =>
  api<DeleteDMMessageResponse>(`/api/dms/${dmId}/messages/${messageId}`, {
    method: "DELETE",
  });

export const getPresence = (signal: AbortSignal) =>
  api<PresenceSnapshot>("/api/presence", { signal });

const PUSH_REQUEST_TIMEOUT_MS = 5000;

function createTimeoutSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  if (externalSignal) {
    if (externalSignal.aborted) controller.abort(externalSignal.reason);
    if (!externalSignal.aborted) {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    },
  };
}

async function apiWithTimeout<T>(
  path: string,
  opts: RequestOptions,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<T> {
  const { signal, cleanup } = createTimeoutSignal(timeoutMs, externalSignal);
  try {
    return await api<T>(path, { ...opts, signal });
  } finally {
    cleanup();
  }
}

export type PushConfig = { enabled: boolean; public_key: string };

export type PushSubscriptionInput = { endpoint: string; p256dh: string; auth: string };

export const getPushConfig = () =>
  apiWithTimeout<PushConfig>("/api/push/config", {}, PUSH_REQUEST_TIMEOUT_MS);

export const savePushSubscription = (subscription: PushSubscriptionInput) =>
  apiWithTimeout<void>("/api/push/subscriptions", jsonBody(subscription), PUSH_REQUEST_TIMEOUT_MS);

export const deletePushSubscription = (endpoint: string, signal?: AbortSignal) =>
  apiWithTimeout<void>(
    "/api/push/subscriptions",
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint }),
    },
    PUSH_REQUEST_TIMEOUT_MS,
    signal,
  );

export function wsUrl(): string {
  if (typeof window === "undefined") return "";
  const base = API_BASE || window.location.origin;
  const url = new URL(base, window.location.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/api/ws";
  url.search = "";
  return url.toString();
}
