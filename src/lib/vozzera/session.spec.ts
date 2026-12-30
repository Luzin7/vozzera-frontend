import { CancelledError } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, setUnauthorizedHandler } from "@/lib/vozzera/api";
import { checkSessionAlive, isRequestCancelled, isSessionRejected } from "@/lib/vozzera/session";

describe("isSessionRejected", () => {
  it("recognizes a 401 from the server", () => {
    expect(isSessionRejected(new ApiError(401, "Token inválido"))).toBe(true);
  });

  it("does not treat cancelled or aborted requests as a rejected session", () => {
    expect(isSessionRejected(new CancelledError())).toBe(false);
    expect(isSessionRejected(new DOMException("Aborted", "AbortError"))).toBe(false);
  });

  it("does not treat server or network failures as a rejected session", () => {
    expect(isSessionRejected(new ApiError(500, "Erro ao listar salas"))).toBe(false);
    expect(isSessionRejected(new TypeError("Failed to fetch"))).toBe(false);
  });
});

describe("isRequestCancelled", () => {
  it("recognizes React Query cancellations and AbortError", () => {
    expect(isRequestCancelled(new CancelledError())).toBe(true);
    expect(isRequestCancelled(new DOMException("Aborted", "AbortError"))).toBe(true);
  });

  it("does not treat auth, server or network failures as cancellations", () => {
    expect(isRequestCancelled(new ApiError(401, "Token inválido"))).toBe(false);
    expect(isRequestCancelled(new ApiError(500, "Erro ao listar salas"))).toBe(false);
    expect(isRequestCancelled(new TypeError("Failed to fetch"))).toBe(false);
  });
});

describe("checkSessionAlive", () => {
  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it("returns true when the session probe succeeds", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ id: "u1" }), { status: 200 })),
    );

    await expect(checkSessionAlive()).resolves.toBe(true);
  });

  it("returns false on 401 without triggering the global unauthorized handler", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Token inválido", { status: 401 })),
    );

    await expect(checkSessionAlive()).resolves.toBe(false);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("returns true on server or network failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Erro interno", { status: 500 })),
    );
    await expect(checkSessionAlive()).resolves.toBe(true);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(checkSessionAlive()).resolves.toBe(true);
  });
});
