import { CancelledError } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/vozzera/api";
import { isRequestCancelled, isSessionRejected } from "@/lib/vozzera/session";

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
