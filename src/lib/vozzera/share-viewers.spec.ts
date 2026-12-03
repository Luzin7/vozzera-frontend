import { expect, it, vi } from "vitest";
import type { Room } from "livekit-client";

import { announceShareViewer, updateShareViewers } from "./share-viewers";

it("emite mudanças de espectadores uma vez e ignora mensagens inválidas", () => {
  const viewers = new Set<string>();
  expect(updateShareViewers(viewers, "ana", new Uint8Array([1]))).toBe("join");
  expect(updateShareViewers(viewers, "ana", new Uint8Array([1]))).toBeNull();
  expect(updateShareViewers(viewers, "ana", new Uint8Array([2]))).toBeNull();
  expect(updateShareViewers(viewers, "ana", new Uint8Array([0]))).toBe("leave");
  expect(updateShareViewers(viewers, "ana", new Uint8Array([0]))).toBeNull();
});

it("cancela a repetição de entrada quando o espectador sai", () => {
  vi.useFakeTimers();
  try {
    const publishData = vi.fn().mockResolvedValue(undefined);
    const room = { localParticipant: { publishData } } as unknown as Room;
    announceShareViewer(room, "ana", true);
    announceShareViewer(room, "ana", false);
    vi.advanceTimersByTime(6000);
    expect(publishData).toHaveBeenCalledTimes(2);
    expect(publishData.mock.calls[1]?.[0]).toEqual(new Uint8Array([0]));
  } finally {
    vi.useRealTimers();
  }
});
