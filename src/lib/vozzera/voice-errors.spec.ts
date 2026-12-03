import { DisconnectReason } from "livekit-client";
import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/vozzera/api";
import {
  MicrophoneUnavailableError,
  microphoneErrorMessageFor,
  microphoneToggleErrorMessageFor,
  voiceDisconnectMessageFor,
  voiceJoinErrorMessageFor,
  roomJoinFailureFor,
  voiceJoinFailureFor,
} from "@/lib/vozzera/voice-errors";

function domException(name: string): DOMException {
  return new DOMException("", name);
}

describe("microphoneErrorMessageFor", () => {
  it("explains a blocked microphone permission", () => {
    expect(microphoneErrorMessageFor(domException("NotAllowedError"))).toContain(
      "bloqueou o microfone",
    );
  });

  it("reports a missing microphone", () => {
    expect(microphoneErrorMessageFor(domException("NotFoundError"))).toContain("Nenhum microfone");
  });

  it("reports a microphone held by another app", () => {
    expect(microphoneErrorMessageFor(domException("NotReadableError"))).toContain("Feche o app");
  });

  it("reports a selected microphone that is gone", () => {
    expect(microphoneErrorMessageFor(domException("OverconstrainedError"))).toBe(
      "O microfone escolhido não está mais disponível. Escolha outro em Microfone e voz, nas configurações.",
    );
  });

  it("leaves other failures to the caller", () => {
    expect(microphoneErrorMessageFor(new Error("could not establish signal connection"))).toBe(
      null,
    );
  });
});

describe("voiceDisconnectMessageFor", () => {
  it("stays silent when the user left on purpose", () => {
    expect(voiceDisconnectMessageFor(DisconnectReason.CLIENT_INITIATED)).toBe(null);
  });

  it("explains a session taken over by another tab", () => {
    expect(voiceDisconnectMessageFor(DisconnectReason.DUPLICATE_IDENTITY)).toBe(
      "Você entrou nessa chamada em outra aba ou dispositivo.",
    );
  });

  it("explains a removal from the call", () => {
    expect(voiceDisconnectMessageFor(DisconnectReason.PARTICIPANT_REMOVED)).toBe(
      "Você foi removido da chamada.",
    );
  });

  it("explains a closed call", () => {
    expect(voiceDisconnectMessageFor(DisconnectReason.ROOM_DELETED)).toBe(
      "A chamada foi encerrada.",
    );
    expect(voiceDisconnectMessageFor(DisconnectReason.ROOM_CLOSED)).toBe(
      "A chamada foi encerrada.",
    );
  });

  it("reports any other drop as a lost connection", () => {
    expect(voiceDisconnectMessageFor(undefined)).toBe(
      "A conexão de voz caiu. Entre na chamada de novo.",
    );
    expect(voiceDisconnectMessageFor(DisconnectReason.SIGNAL_CLOSE)).toBe(
      "A conexão de voz caiu. Entre na chamada de novo.",
    );
  });
});

describe("voiceJoinErrorMessageFor", () => {
  it("translates microphone failures", () => {
    expect(voiceJoinErrorMessageFor(domException("NotAllowedError"))).toContain(
      "bloqueou o microfone",
    );
  });

  it("keeps the server message of a refused request", () => {
    expect(voiceJoinErrorMessageFor(new ApiError(404, "Sala não encontrada"))).toBe(
      "Sala não encontrada",
    );
  });

  it("hides the server message of a server failure", () => {
    expect(voiceJoinErrorMessageFor(new ApiError(500, "Erro ao gerar token"))).toBe(
      "Não consegui entrar na chamada. Tente de novo.",
    );
  });

  it("explains a microphone that could not be prepared", () => {
    expect(voiceJoinErrorMessageFor(new MicrophoneUnavailableError())).toBe(
      "Não consegui preparar o microfone.",
    );
  });

  it("hides internal connection errors behind a generic message", () => {
    expect(voiceJoinErrorMessageFor(new Error("could not establish signal connection"))).toBe(
      "Não consegui entrar na chamada. Tente de novo.",
    );
  });
});

describe("voiceJoinFailureFor", () => {
  it("splits a blocked microphone into what happened and what to do", () => {
    expect(voiceJoinFailureFor(domException("NotAllowedError"))).toEqual({
      title: "O navegador bloqueou o microfone",
      detail: "Libere o acesso nas permissões do site e tente de novo.",
    });
  });

  it("splits a missing microphone into what happened and what to do", () => {
    expect(voiceJoinFailureFor(domException("NotFoundError"))).toEqual({
      title: "Nenhum microfone encontrado",
      detail: "Conecte um e tente de novo.",
    });
  });

  it("explains a microphone that could not be prepared", () => {
    expect(voiceJoinFailureFor(new MicrophoneUnavailableError())).toEqual({
      title: "Não consegui preparar o microfone",
      detail: "Tente de novo.",
    });
  });

  it("keeps the server message of a refused request as the detail", () => {
    expect(voiceJoinFailureFor(new ApiError(404, "Sala não encontrada"))).toEqual({
      title: "Não consegui entrar na chamada",
      detail: "Sala não encontrada",
    });
  });

  it("hides the server message of a server failure", () => {
    expect(voiceJoinFailureFor(new ApiError(500, "Erro ao gerar token"))).toEqual({
      title: "Não consegui entrar na chamada",
      detail: "Tente de novo.",
    });
  });

  it("hides internal connection errors", () => {
    expect(voiceJoinFailureFor(new Error("could not establish signal connection"))).toEqual({
      title: "Não consegui entrar na chamada",
      detail: "Tente de novo.",
    });
  });
});

describe("microphoneToggleErrorMessageFor", () => {
  it("translates microphone failures", () => {
    expect(microphoneToggleErrorMessageFor(domException("NotAllowedError"))).toContain(
      "bloqueou o microfone",
    );
  });

  it("falls back to a generic message", () => {
    expect(microphoneToggleErrorMessageFor(new Error("track ended"))).toBe(
      "Não consegui alterar o microfone.",
    );
  });
});

describe("roomJoinFailureFor", () => {
  it("offers listen-only when the browser blocks the microphone", () => {
    expect(roomJoinFailureFor("r1", domException("NotAllowedError"))).toEqual({
      roomId: "r1",
      title: "O navegador bloqueou o microfone",
      detail: "Libere o acesso nas permissões do site e tente de novo.",
      canListenOnly: true,
    });
  });

  it("offers listen-only when there is no microphone", () => {
    expect(roomJoinFailureFor("r1", domException("NotFoundError")).canListenOnly).toBe(true);
  });

  it("offers listen-only when the microphone could not be prepared", () => {
    expect(roomJoinFailureFor("r1", new MicrophoneUnavailableError()).canListenOnly).toBe(true);
  });

  it("refuses listen-only when the join itself failed", () => {
    expect(roomJoinFailureFor("r1", new ApiError(500, "Erro ao gerar token"))).toEqual({
      roomId: "r1",
      title: "Não consegui entrar na chamada",
      detail: "Tente de novo.",
      canListenOnly: false,
    });
  });
});
