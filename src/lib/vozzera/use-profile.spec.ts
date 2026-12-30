// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  deleteAvatar,
  getCurrentUser,
  updateProfile,
  uploadAvatar,
} from "@/lib/vozzera/api";
import { AvatarTypeError, prepareAvatar } from "@/lib/vozzera/avatar-upload";
import type { CurrentUser } from "@/lib/vozzera/types";
import { useProfile } from "@/lib/vozzera/use-profile";

vi.mock("@/lib/vozzera/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/vozzera/api")>()),
  getCurrentUser: vi.fn(),
  updateProfile: vi.fn(),
  uploadAvatar: vi.fn(),
  deleteAvatar: vi.fn(),
}));

vi.mock("@/lib/vozzera/avatar-upload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/vozzera/avatar-upload")>()),
  prepareAvatar: vi.fn(),
}));

const makeUser = (overrides: Partial<CurrentUser> = {}): CurrentUser => ({
  id: "user-1",
  username: "carol",
  role: "user",
  email: "carol@exemplo.test",
  display_name: "Carol",
  bio: "",
  status_text: "",
  avatar_url: "/api/avatars/user-1",
  ...overrides,
});

const NAME_TAKEN_MESSAGE = "Esse nome pertence a outra pessoa. Escolha outro.";

const makeNameTakenError = () => new ApiError(422, NAME_TAKEN_MESSAGE, "display_name_taken");

const photo = new File(["x"], "foto.png", { type: "image/png" });

const openProfile = async () => {
  const view = renderHook(() => useProfile(true));
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
};

const openProfileWithTakenName = async () => {
  vi.mocked(updateProfile).mockRejectedValueOnce(makeNameTakenError());
  const view = await openProfile();
  act(() => view.result.current.change("display_name", "ana"));
  await act(() => view.result.current.save());
  return view;
};

const openProfileWithPreview = async () => {
  const view = await openProfile();
  await act(() => view.result.current.changeAvatar(photo));
  return view;
};

beforeEach(() => {
  vi.mocked(getCurrentUser).mockResolvedValue(makeUser());
  vi.mocked(updateProfile).mockImplementation((profile) => Promise.resolve(profile));
  vi.mocked(prepareAvatar).mockResolvedValue(new Blob(["x"], { type: "image/png" }));
  vi.mocked(deleteAvatar).mockResolvedValue(undefined);
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("useProfile load", () => {
  it("loads the profile again on reload after a failure", async () => {
    vi.mocked(getCurrentUser).mockRejectedValueOnce(new ApiError(500, "falhou"));
    const { result } = await openProfile();
    expect(result.current.available).toBe(false);
    expect(result.current.error).toBe("Não foi possível carregar o perfil.");

    act(() => result.current.reload());

    await waitFor(() => expect(result.current.available).toBe(true));
    expect(result.current.error).toBe("");
    expect(result.current.username).toBe("carol");
  });
});

describe("useProfile fields", () => {
  it("cuts a field at its limit", async () => {
    const { result } = await openProfile();
    act(() => result.current.change("status_text", "x".repeat(70)));
    expect(result.current.profile.status_text).toBe("x".repeat(60));
  });

  it("clears the saved state when saving fails", async () => {
    const { result } = await openProfile();
    await act(() => result.current.save());
    expect(result.current.saved).toBe(true);

    vi.mocked(updateProfile).mockRejectedValueOnce(new ApiError(500, "falhou"));
    await act(() => result.current.save());

    expect(result.current.saved).toBe(false);
    expect(result.current.error).toBe("Não foi possível salvar o perfil. Tente de novo.");
  });
});

describe("useProfile taken display name", () => {
  it("reports the taken name apart from the form error", async () => {
    const { result } = await openProfileWithTakenName();
    expect(result.current.displayNameError).toBe(NAME_TAKEN_MESSAGE);
    expect(result.current.error).toBe("");
  });

  it("keeps the name that was typed", async () => {
    const { result } = await openProfileWithTakenName();
    expect(result.current.profile.display_name).toBe("ana");
  });

  it("clears the saved state", async () => {
    const { result } = await openProfile();
    await act(() => result.current.save());
    vi.mocked(updateProfile).mockRejectedValueOnce(makeNameTakenError());
    await act(() => result.current.save());
    expect(result.current.saved).toBe(false);
  });

  it("announces nothing as saved", async () => {
    const onSaved = vi.fn();
    vi.mocked(updateProfile).mockRejectedValueOnce(makeNameTakenError());
    const { result } = renderHook(() => useProfile(true, onSaved));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(() => result.current.save());
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("drops the error when the name is edited", async () => {
    const { result } = await openProfileWithTakenName();
    act(() => result.current.change("display_name", "ana b"));
    expect(result.current.displayNameError).toBe("");
  });

  it("keeps the error while another field is edited", async () => {
    const { result } = await openProfileWithTakenName();
    act(() => result.current.change("bio", "Ilustradora."));
    expect(result.current.displayNameError).toBe(NAME_TAKEN_MESSAGE);
  });

  it("drops the error once a save goes through", async () => {
    const { result } = await openProfileWithTakenName();
    await act(() => result.current.save());
    expect(result.current.displayNameError).toBe("");
    expect(result.current.saved).toBe(true);
  });

  it("drops the error when the profile is loaded again", async () => {
    const { result } = await openProfileWithTakenName();
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.displayNameError).toBe("");
  });

  it("reports a rejected save without the code as the form error", async () => {
    vi.mocked(updateProfile).mockRejectedValueOnce(new ApiError(422, "Nome muito longo."));
    const { result } = await openProfile();
    await act(() => result.current.save());
    expect(result.current.displayNameError).toBe("");
    expect(result.current.error).toBe("Não foi possível salvar o perfil. Tente de novo.");
  });
});

describe("useProfile avatar", () => {
  it("shows a local preview as soon as a photo is picked, without uploading", async () => {
    let finishPrepare: (blob: Blob) => void = () => undefined;
    vi.mocked(prepareAvatar).mockImplementation(
      () =>
        new Promise<Blob>((resolve) => {
          finishPrepare = resolve;
        }),
    );
    const { result } = await openProfile();
    let pending = Promise.resolve();
    act(() => {
      pending = result.current.changeAvatar(photo);
    });

    expect(result.current.avatarPreview).toBe("blob:preview");
    expect(uploadAvatar).not.toHaveBeenCalled();

    await act(async () => {
      finishPrepare(new Blob(["x"], { type: "image/png" }));
      await pending;
    });

    expect(result.current.avatarPreview).toBe("blob:preview");
    expect(uploadAvatar).not.toHaveBeenCalled();
  });

  it("uploads the picked photo and saves the profile on save", async () => {
    vi.mocked(uploadAvatar).mockResolvedValue({ avatar_url: "/api/avatars/new" });
    const { result } = await openProfileWithPreview();

    await act(() => result.current.save());

    expect(uploadAvatar).toHaveBeenCalledTimes(1);
    expect(updateProfile).toHaveBeenCalledTimes(1);
    expect(vi.mocked(uploadAvatar).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(updateProfile).mock.invocationCallOrder[0] ?? 0,
    );
    expect(result.current.avatarURL).toBe("http://localhost:8080/api/avatars/new");
    expect(result.current.avatarPreview).toBe("");
    expect(result.current.saved).toBe(true);
  });

  it("waits for the photo to be prepared before uploading it on save", async () => {
    let finishPrepare: (blob: Blob) => void = () => undefined;
    vi.mocked(prepareAvatar).mockImplementation(
      () =>
        new Promise<Blob>((resolve) => {
          finishPrepare = resolve;
        }),
    );
    vi.mocked(uploadAvatar).mockResolvedValue({ avatar_url: "/api/avatars/new" });
    const { result } = await openProfile();
    let picking = Promise.resolve();
    act(() => {
      picking = result.current.changeAvatar(photo);
    });

    await act(async () => {
      const saving = result.current.save();
      finishPrepare(new Blob(["x"], { type: "image/png" }));
      await saving;
    });
    await act(() => picking);

    expect(uploadAvatar).toHaveBeenCalledTimes(1);
    expect(updateProfile).toHaveBeenCalledTimes(1);
    expect(result.current.avatarPreview).toBe("");
  });

  it("ignores a second save while the first is still running", async () => {
    let finishUpload: (value: { avatar_url: string }) => void = () => undefined;
    vi.mocked(uploadAvatar).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishUpload = resolve;
        }),
    );
    const { result } = await openProfileWithPreview();

    let first = Promise.resolve();
    act(() => {
      first = result.current.save();
      void result.current.save();
    });
    await act(async () => {
      finishUpload({ avatar_url: "/api/avatars/new" });
      await first;
    });

    expect(uploadAvatar).toHaveBeenCalledTimes(1);
    expect(updateProfile).toHaveBeenCalledTimes(1);
  });

  it("keeps the preview and reports an upload failure apart from the form error", async () => {
    vi.mocked(uploadAvatar).mockRejectedValue(new ApiError(500, "falhou"));
    const { result } = await openProfileWithPreview();

    await act(() => result.current.save());

    expect(result.current.avatarError).toBe("Não foi possível alterar a foto. Tente de novo.");
    expect(result.current.error).toBe("");
    expect(result.current.saved).toBe(false);
    expect(result.current.avatarPreview).toBe("blob:preview");
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("keeps the uploaded photo when the profile save fails afterwards", async () => {
    vi.mocked(uploadAvatar).mockResolvedValue({ avatar_url: "/api/avatars/new" });
    const { result } = await openProfileWithPreview();
    act(() => result.current.change("display_name", "ana"));
    vi.mocked(updateProfile).mockRejectedValueOnce(makeNameTakenError());

    await act(() => result.current.save());

    expect(result.current.avatarURL).toBe("http://localhost:8080/api/avatars/new");
    expect(result.current.avatarPreview).toBe("");
    expect(result.current.displayNameError).toBe(NAME_TAKEN_MESSAGE);
    expect(result.current.saved).toBe(false);
  });

  it("drops the saved confirmation when a photo is picked", async () => {
    const { result } = await openProfile();
    await act(() => result.current.save());
    expect(result.current.saved).toBe(true);

    await act(() => result.current.changeAvatar(photo));

    expect(result.current.saved).toBe(false);
  });

  it("drops the saved confirmation when the photo is removed", async () => {
    const { result } = await openProfile();
    await act(() => result.current.save());
    expect(result.current.saved).toBe(true);

    await act(() => result.current.removeAvatar());

    expect(result.current.saved).toBe(false);
  });

  it("explains a rejected file type", async () => {
    vi.mocked(prepareAvatar).mockRejectedValue(new AvatarTypeError());
    const { result } = await openProfileWithPreview();
    expect(result.current.avatarError).toBe("Use uma foto em PNG, JPEG ou WebP.");
    expect(result.current.avatarPreview).toBe("");
    expect(result.current.avatarPhase).toBe("idle");
  });

  it("discards the preview and the avatar error", async () => {
    vi.mocked(uploadAvatar).mockRejectedValue(new ApiError(0, "falhou"));
    const { result } = await openProfileWithPreview();
    await act(() => result.current.save());
    expect(result.current.avatarError).not.toBe("");

    act(() => result.current.cancelAvatar());

    expect(result.current.avatarError).toBe("");
    expect(result.current.avatarPreview).toBe("");
  });

  it("reports a failed removal next to the avatar", async () => {
    vi.mocked(deleteAvatar).mockRejectedValue(new ApiError(500, "falhou"));
    const { result } = await openProfile();
    await act(() => result.current.removeAvatar());
    expect(result.current.avatarError).toBe("Não foi possível remover a foto. Tente de novo.");
    expect(result.current.avatarURL).toBe("http://localhost:8080/api/avatars/user-1");
  });
});

describe("useProfile saved changes", () => {
  it("announces the saved fields as soon as the server confirms them", async () => {
    const onSaved = vi.fn();
    const { result } = renderHook(() => useProfile(true, onSaved));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.change("display_name", "Carol Dias"));
    act(() => result.current.change("status_text", "desenhando"));
    act(() => result.current.change("bio", "Ilustradora."));

    await act(() => result.current.save());

    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledWith({
      displayName: "Carol Dias",
      statusText: "desenhando",
      bio: "Ilustradora.",
    });
  });

  it("announces nothing when saving fails", async () => {
    vi.mocked(updateProfile).mockRejectedValueOnce(new ApiError(500, "falhou"));
    const onSaved = vi.fn();
    const { result } = renderHook(() => useProfile(true, onSaved));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.save());

    expect(onSaved).not.toHaveBeenCalled();
  });

  it("announces the new photo once the upload finishes", async () => {
    vi.mocked(uploadAvatar).mockResolvedValue({ avatar_url: "/api/avatars/user-1?v=2" });
    const onSaved = vi.fn();
    const { result } = renderHook(() => useProfile(true, onSaved));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(() => result.current.changeAvatar(photo));

    await act(() => result.current.save());

    expect(onSaved).toHaveBeenCalledWith({ avatarURL: "/api/avatars/user-1?v=2" });
  });

  it("announces the removed photo", async () => {
    const onSaved = vi.fn();
    const { result } = renderHook(() => useProfile(true, onSaved));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.removeAvatar());

    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledWith({ avatarURL: "" });
  });
});
