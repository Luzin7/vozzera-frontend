import { DisconnectReason } from "livekit-client";

import { ApiError } from "@/lib/vozzera/api";

export type VoiceJoinFailure = { title: string; detail: string };
export type RoomJoinFailure = VoiceJoinFailure & { roomId: string; canListenOnly: boolean };

const MICROPHONE_FAILURES: Readonly<Record<string, VoiceJoinFailure>> = {
  NotAllowedError: {
    title: "O navegador bloqueou o microfone",
    detail: "Libere o acesso nas permissões do site e tente de novo.",
  },
  NotFoundError: {
    title: "Nenhum microfone encontrado",
    detail: "Conecte um e tente de novo.",
  },
  NotReadableError: {
    title: "Não consegui usar o microfone",
    detail: "Feche o app que está usando ele e tente de novo.",
  },
  OverconstrainedError: {
    title: "O microfone escolhido não está mais disponível",
    detail: "Escolha outro em Microfone e voz, nas configurações.",
  },
};

const RETRY_DETAIL = "Tente de novo.";
const JOIN_FAILED_TITLE = "Não consegui entrar na chamada";
const MICROPHONE_UNAVAILABLE_TITLE = "Não consegui preparar o microfone";
const MICROPHONE_TOGGLE_FAILED_MESSAGE = "Não consegui alterar o microfone.";
export const NOISE_FILTER_FAILED_MESSAGE = "Não consegui aplicar o filtro de ruído.";
export const NOISE_FILTER_SKIPPED_ON_JOIN_MESSAGE =
  "Não consegui ativar a redução de ruído. Você entrou sem ela.";
const SERVER_FAILURE_STATUS = 500;

export class MicrophoneUnavailableError extends Error {
  constructor() {
    super(`${MICROPHONE_UNAVAILABLE_TITLE}.`);
    this.name = "MicrophoneUnavailableError";
  }
}
export class MicDeviceSwitchFailedError extends Error {
  constructor() {
    super("Não consegui trocar o microfone.");
    this.name = "MicDeviceSwitchFailedError";
  }
}

const CALL_CLOSED_MESSAGE = "A chamada foi encerrada.";
const CONNECTION_LOST_MESSAGE = "A conexão de voz caiu. Entre na chamada de novo.";

const DISCONNECT_MESSAGES: ReadonlyMap<DisconnectReason, string | null> = new Map([
  [DisconnectReason.CLIENT_INITIATED, null],
  [DisconnectReason.DUPLICATE_IDENTITY, "Você entrou nessa chamada em outra aba ou dispositivo."],
  [DisconnectReason.PARTICIPANT_REMOVED, "Você foi removido da chamada."],
  [DisconnectReason.ROOM_DELETED, CALL_CLOSED_MESSAGE],
  [DisconnectReason.ROOM_CLOSED, CALL_CLOSED_MESSAGE],
]);

function microphoneFailureFor(error: unknown): VoiceJoinFailure | null {
  if (!(error instanceof DOMException)) return null;
  return MICROPHONE_FAILURES[error.name] ?? null;
}

function refusedRequestMessageFor(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status >= SERVER_FAILURE_STATUS) return null;
  return error.message;
}

export function microphoneErrorMessageFor(error: unknown): string | null {
  const failure = microphoneFailureFor(error);
  if (!failure) return null;
  return `${failure.title}. ${failure.detail}`;
}

export function voiceDisconnectMessageFor(reason: DisconnectReason | undefined): string | null {
  if (reason === undefined) return CONNECTION_LOST_MESSAGE;
  const message = DISCONNECT_MESSAGES.get(reason);
  if (message === undefined) return CONNECTION_LOST_MESSAGE;
  return message;
}

export function voiceJoinFailureFor(error: unknown): VoiceJoinFailure {
  const microphoneFailure = microphoneFailureFor(error);
  if (microphoneFailure) return microphoneFailure;
  if (error instanceof MicrophoneUnavailableError)
    return { title: MICROPHONE_UNAVAILABLE_TITLE, detail: RETRY_DETAIL };
  return { title: JOIN_FAILED_TITLE, detail: refusedRequestMessageFor(error) ?? RETRY_DETAIL };
}

function isMicrophoneFailure(error: unknown): boolean {
  if (error instanceof MicrophoneUnavailableError) return true;
  return microphoneFailureFor(error) !== null;
}

export function roomJoinFailureFor(roomId: string, error: unknown): RoomJoinFailure {
  return { ...voiceJoinFailureFor(error), roomId, canListenOnly: isMicrophoneFailure(error) };
}

export function voiceJoinErrorMessageFor(error: unknown): string {
  const microphoneMessage = microphoneErrorMessageFor(error);
  if (microphoneMessage) return microphoneMessage;
  if (error instanceof MicrophoneUnavailableError) return error.message;
  return refusedRequestMessageFor(error) ?? `${JOIN_FAILED_TITLE}. ${RETRY_DETAIL}`;
}

export function microphoneToggleErrorMessageFor(error: unknown): string {
  return microphoneErrorMessageFor(error) ?? MICROPHONE_TOGGLE_FAILED_MESSAGE;
}
