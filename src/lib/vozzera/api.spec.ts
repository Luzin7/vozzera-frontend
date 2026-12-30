import { afterEach, describe, expect, it, vi } from "vitest";

import {
  addReaction,
  advanceSessionEpoch,
  api,
  ApiError,
  createOrGetDM,
  createRoom,
  deleteDMMessage,
  deletePushSubscription,
  deleteRoom,
  getCurrentUser,
  getPushConfig,
  isDisplayNameTaken,
  isUnauthorized,
  listDMMessages,
  listDMs,
  listMessages,
  listRooms,
  login,
  parseNextBefore,
  probeCurrentUser,
  register,
  removeReaction,
  requestPasswordReset,
  resetPassword,
  savePushSubscription,
  setUnauthorizedHandler,
  updateDMMessage,
  updateEmail,
  updateRoom,
  uploadAvatar,
  wsUrl,
} from "@/lib/vozzera/api";

type WindowLike = { window?: { location: { origin: string } } };

describe("ApiError", () => {
  it("carries status, message and name", () => {
    const error = new ApiError(403, "Código de convite inválido.");
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(403);
    expect(error.message).toBe("Código de convite inválido.");
    expect(error.name).toBe("ApiError");
  });

  it("falls back to a default message", () => {
    expect(new ApiError(500, "").message).toBe("Erro 500");
  });

  it("carries the error code it was given", () => {
    expect(new ApiError(422, "Nome em uso.", "display_name_taken").code).toBe("display_name_taken");
  });

  it("has no error code unless one is given", () => {
    expect(new ApiError(422, "Nome em uso.").code).toBeNull();
  });
});

describe("api", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends credentials and returns parsed json on 2xx", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ id: "r1" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(api<{ id: string }>("/api/rooms")).resolves.toEqual({ id: "r1" });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/rooms"),
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("throws ApiError with the text body on non-2xx", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Usuário ou senha incorretos.", { status: 401 })),
    );

    await expect(api("/api/login")).rejects.toMatchObject({
      status: 401,
      message: "Usuário ou senha incorretos.",
    });
  });

  it("reads the error code header of a rejected request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("Esse nome pertence a outra pessoa. Escolha outro.", {
            status: 422,
            headers: { "X-Error-Code": "display_name_taken" },
          }),
      ),
    );

    await expect(api("/api/me")).rejects.toMatchObject({
      status: 422,
      message: "Esse nome pertence a outra pessoa. Escolha outro.",
      code: "display_name_taken",
    });
  });

  it("leaves the error code empty when the server sends none", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Nome muito longo.", { status: 422 })),
    );

    await expect(api("/api/me")).rejects.toMatchObject({
      status: 422,
      message: "Nome muito longo.",
      code: null,
    });
  });

  it("treats a blank error code header as no code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("falhou", { status: 500, headers: { "X-Error-Code": "  " } })),
    );

    await expect(api("/api/me")).rejects.toMatchObject({ status: 500, code: null });
  });

  it("returns undefined on 204", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 204 })),
    );

    await expect(api("/api/rooms/1", { method: "DELETE" })).resolves.toBeUndefined();
  });
});

describe("register", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the required email in the request body", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ message: "ok", id: "u1" }), { status: 201 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await register({
      username: "brian",
      password: "password",
      email: "brian@example.com",
      inviteCode: "convite",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/register"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          username: "brian",
          password: "password",
          email: "brian@example.com",
          invite_code: "convite",
        }),
      }),
    );
  });
});

describe("password reset", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("requests a reset email with the given address", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ message: "ok" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await requestPasswordReset("brian@example.com");

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/forgot-password"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "brian@example.com" }),
      }),
    );
  });

  it("resets the password with token and new password", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ message: "ok" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await resetPassword("tok123", "newsecret123");

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/reset-password"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ token: "tok123", password: "newsecret123" }),
      }),
    );
  });
});

describe("room management", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads the current user role and email", async () => {
    const currentUser = { id: "u1", username: "luan", role: "mod", email: "luan@example.com" };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(currentUser), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getCurrentUser()).resolves.toEqual(currentUser);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/me"),
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("updates the email with a PATCH to /api/me", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ message: "Email atualizado", email: "novo@example.com" }), {
          status: 200,
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(updateEmail("novo@example.com")).resolves.toEqual({
      message: "Email atualizado",
      email: "novo@example.com",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/me"),
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ email: "novo@example.com" }),
      }),
    );
  });

  it("creates a room with its voice and staff_only flags", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: "r1",
            name: "voz",
            created_by: "u1",
            has_voice: true,
            staff_only: true,
            created_at: "",
          }),
          { status: 201 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await createRoom({ name: "voz", hasVoice: true, staffOnly: true });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/rooms"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "voz", has_voice: true, staff_only: true }),
      }),
    );
  });

  it("lists rooms from /api/rooms", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await listRooms();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/rooms$/),
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("renames, hides and deletes rooms with the expected payloads", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "r1",
            name: "novo",
            created_by: null,
            has_voice: false,
            staff_only: false,
            created_at: "",
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "r1",
            name: "novo",
            created_by: null,
            has_voice: false,
            staff_only: true,
            created_at: "",
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await updateRoom("r1", { name: "novo" });
    await updateRoom("r1", { name: "novo", staffOnly: true });
    await deleteRoom("r1");

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/api/rooms/r1"),
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ name: "novo" }) }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/api/rooms/r1"),
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ name: "novo", staff_only: true }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("/api/rooms/r1"),
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});

describe("wsUrl", () => {
  afterEach(() => {
    delete (globalThis as WindowLike).window;
  });

  it("returns empty when window is unavailable", () => {
    expect(wsUrl()).toBe("");
  });

  it("derives ws:// from the api base", () => {
    (globalThis as WindowLike).window = { location: { origin: "http://example.com" } };
    expect(wsUrl()).toBe("ws://localhost:8080/api/ws");
  });
});

describe("isUnauthorized", () => {
  it("recognizes a rejected session", () => {
    expect(isUnauthorized(new ApiError(401, "Token inválido"))).toBe(true);
  });

  it("does not treat server or network failures as a rejected session", () => {
    expect(isUnauthorized(new ApiError(500, "Erro ao buscar usuário"))).toBe(false);
    expect(isUnauthorized(new TypeError("Failed to fetch"))).toBe(false);
  });
});

describe("isDisplayNameTaken", () => {
  it("recognizes the taken display name code", () => {
    expect(isDisplayNameTaken(new ApiError(422, "Nome em uso.", "display_name_taken"))).toBe(true);
  });

  it("does not treat other rejected profiles as a taken name", () => {
    expect(isDisplayNameTaken(new ApiError(422, "Nome muito longo."))).toBe(false);
    expect(isDisplayNameTaken(new ApiError(422, "Nome muito longo.", "other_code"))).toBe(false);
    expect(isDisplayNameTaken(new TypeError("Failed to fetch"))).toBe(false);
  });
});

describe("probeCurrentUser", () => {
  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it("checks the session with a timeout", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ id: "u1" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await probeCurrentUser();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/me"),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("does not trigger the global unauthorized handler on 401", async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response("Token inválido", { status: 401 }),
    );
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal("fetch", fetchMock);

    await expect(probeCurrentUser()).rejects.toMatchObject({ status: 401 });
    expect(fetchMock.mock.calls[0]?.[1]).not.toHaveProperty("notifyUnauthorized");
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe("unauthorized handler", () => {
  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it("triggers the global unauthorized handler on 401 by default", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Token inválido", { status: 401 })),
    );

    await expect(api("/api/rooms")).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("does not trigger the global unauthorized handler for unauthenticated auth endpoints", async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response("Credenciais inválidas", { status: 401 }),
    );
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal("fetch", fetchMock);

    await expect(login("luan", "errada")).rejects.toMatchObject({ status: 401 });
    await expect(
      register({
        username: "luan",
        password: "secret",
        email: "luan@example.com",
        inviteCode: "convite",
      }),
    ).rejects.toMatchObject({ status: 401 });
    await expect(requestPasswordReset("luan@example.com")).rejects.toMatchObject({ status: 401 });
    await expect(resetPassword("tok", "nova")).rejects.toMatchObject({ status: 401 });

    expect(onUnauthorized).not.toHaveBeenCalled();
    for (const [, init] of fetchMock.mock.calls) {
      expect(init).not.toHaveProperty("notifyUnauthorized");
    }
  });

  it("ignores a late 401 from a previous session epoch", async () => {
    let resolveFetch: (response: Response) => void = () => undefined;
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
      ),
    );

    const pending = api("/api/presence");
    advanceSessionEpoch();
    resolveFetch(new Response("Token inválido", { status: 401 }));

    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("triggers the global unauthorized handler when a 401 matches the current session epoch", async () => {
    let resolveFetch: (response: Response) => void = () => undefined;
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
      ),
    );

    advanceSessionEpoch();
    const pending = api("/api/presence");
    resolveFetch(new Response("Token inválido", { status: 401 }));

    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});

class FakeXMLHttpRequest {
  static latest: FakeXMLHttpRequest | null = null;
  status = 0;
  responseText = "";
  withCredentials = false;
  timeout = 0;
  upload = { onprogress: null as ((event: ProgressEvent) => void) | null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor() {
    FakeXMLHttpRequest.latest = this;
  }

  open() {}
  send() {}
  abort() {
    this.onabort?.();
  }
}

describe("uploadAvatar unauthorized epoch guard", () => {
  afterEach(() => {
    FakeXMLHttpRequest.latest = null;
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it("ignores a late 401 from a previous session epoch", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal("XMLHttpRequest", FakeXMLHttpRequest);

    const pending = uploadAvatar(new Blob(["img"]), new AbortController().signal, () => undefined);
    advanceSessionEpoch();
    if (!FakeXMLHttpRequest.latest) throw new Error("XMLHttpRequest was not constructed");
    FakeXMLHttpRequest.latest.status = 401;
    FakeXMLHttpRequest.latest.onload?.();

    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("triggers the global unauthorized handler when a 401 matches the current session epoch", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal("XMLHttpRequest", FakeXMLHttpRequest);

    advanceSessionEpoch();
    const pending = uploadAvatar(new Blob(["img"]), new AbortController().signal, () => undefined);
    if (!FakeXMLHttpRequest.latest) throw new Error("XMLHttpRequest was not constructed");
    FakeXMLHttpRequest.latest.status = 401;
    FakeXMLHttpRequest.latest.onload?.();

    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});

describe("parseNextBefore", () => {
  it("treats a blank header as no cursor", () => {
    expect(parseNextBefore(new Headers({ "X-Next-Before": "  " }))).toBeNull();
  });
});

describe("listMessages", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("fetches with a timeout signal", async () => {
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await listMessages("r1", 50);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/rooms/r1/messages?limit=50"),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("returns messages and the next cursor from the header", async () => {
    const body = JSON.stringify([{ id: "m1" }]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(body, { status: 200, headers: { "X-Next-Before": "abc==" } })),
    );

    const page = await listMessages("r1", 50);

    expect(page).toEqual({ messages: [{ id: "m1" }], nextBefore: "abc==" });
  });

  it("returns a null cursor when there is no older history", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("[]", { status: 200 })),
    );

    expect((await listMessages("r1", 50)).nextBefore).toBeNull();
  });

  it("sends the cursor url-encoded as before", async () => {
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await listMessages("r1", 50, "a+b/c=");

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/rooms/r1/messages?limit=50&before=a%2Bb%2Fc%3D"),
      expect.anything(),
    );
  });
});

describe("push API", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("gets push config", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ enabled: true, public_key: "vapid-key" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(getPushConfig()).resolves.toEqual({ enabled: true, public_key: "vapid-key" });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/push/config"),
      expect.objectContaining({ credentials: "include", signal: expect.any(AbortSignal) }),
    );
  });

  it("saves push subscription as JSON and handles 204", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      savePushSubscription({ endpoint: "https://push.test/1", p256dh: "k1", auth: "a1" }),
    ).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/push/subscriptions"),
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: "https://push.test/1", p256dh: "k1", auth: "a1" }),
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it("deletes push subscription with JSON body and handles 204", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    await expect(
      deletePushSubscription("https://push.test/1", controller.signal),
    ).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/push/subscriptions"),
      expect.objectContaining({
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: "https://push.test/1" }),
        signal: expect.any(AbortSignal),
      }),
    );
  });
});

describe("message reactions api", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts and deletes reactions with json content-type", async () => {
    const summary = { emoji: "🔥", count: 1, user_ids: ["u1"] };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(summary), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ emoji: "🔥", count: 0, user_ids: [] }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(addReaction("r1", "m1", "🔥")).resolves.toEqual(summary);
    await expect(removeReaction("r1", "m1", "🔥")).resolves.toEqual({
      emoji: "🔥",
      count: 0,
      user_ids: [],
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/api/rooms/r1/messages/m1/reactions"),
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji: "🔥" }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/api/rooms/r1/messages/m1/reactions"),
      expect.objectContaining({
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji: "🔥" }),
      }),
    );
  });
});

describe("dm API", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens or creates a DM conversation via POST /api/dms", async () => {
    const conv = {
      id: "dm-1",
      peer: { user_id: "u2", username: "carol", display_name: "Carol", avatar_url: "" },
      last_message: null,
      last_message_at: null,
      created_at: "2026-12-01T12:00:00Z",
    };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(conv), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createOrGetDM("u2")).resolves.toEqual(conv);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/dms"),
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ peer_user_id: "u2" }),
      }),
    );
  });

  it("lists DM conversations and paginated messages", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("[]", { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: "m1" }]), {
          status: 200,
          headers: { "X-Next-Before": "cur==" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(listDMs()).resolves.toEqual([]);
    await expect(listDMMessages("dm-1", 50, "a+b")).resolves.toEqual({
      messages: [{ id: "m1" }],
      nextBefore: "cur==",
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/api/dms/dm-1/messages?limit=50&before=a%2Bb"),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("updates and deletes a DM message", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "m1",
            conversation_id: "dm-1",
            content: "novo",
            updated_at: "2026-12-01T12:01:00Z",
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "m1",
            conversation_id: "dm-1",
            user_id: "u1",
            content: "novo",
            created_at: "2026-12-01T12:00:00Z",
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await updateDMMessage("dm-1", "m1", "novo");
    await deleteDMMessage("dm-1", "m1");

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/api/dms/dm-1/messages/m1"),
      expect.objectContaining({
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "novo" }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/api/dms/dm-1/messages/m1"),
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});
