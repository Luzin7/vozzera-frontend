// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProfileSettings } from "@/components/vozzera/ProfileSettings";
import type { useProfile } from "@/lib/vozzera/use-profile";

type Model = ReturnType<typeof useProfile>;

const makeModel = (overrides: Partial<Model> = {}): Model => ({
  profile: { display_name: "Carol Dias", bio: "Ilustradora.", status_text: "desenhando" },
  avatarURL: "",
  username: "carol",
  loading: false,
  available: true,
  saving: false,
  avatarPhase: "idle",
  avatarBusy: false,
  avatarCancelable: false,
  avatarPreview: "",
  avatarProgress: 0,
  avatarError: "",
  error: "",
  displayNameError: "",
  saved: false,
  change: vi.fn(),
  save: vi.fn(async () => {}),
  reload: vi.fn(),
  changeAvatar: vi.fn(async () => {}),
  saveAvatar: vi.fn(async () => {}),
  removeAvatar: vi.fn(async () => {}),
  cancelAvatar: vi.fn(),
  ...overrides,
});

const renderSettings = (overrides: Partial<Model> = {}) => {
  const model = makeModel(overrides);
  const view = render(createElement(ProfileSettings, { model }));
  return { model, view };
};

const NAME_TAKEN_MESSAGE = "Esse nome pertence a outra pessoa. Escolha outro.";

const nameField = () => screen.getByLabelText("Nome de exibição");

const descriptionOf = (field: HTMLElement) =>
  document.getElementById(field.getAttribute("aria-describedby") ?? "")?.textContent;

const saveButtonClassName = (overrides: Partial<Model>, name: string) => {
  renderSettings(overrides);
  const className = screen.getByRole("button", { name }).className;
  cleanup();
  return className;
};

afterEach(cleanup);

describe("ProfileSettings loading", () => {
  it("shows a skeleton instead of the form", () => {
    renderSettings({ loading: true, available: false });

    expect(screen.getByRole("status").textContent).toBe("Carregando perfil...");
    expect(screen.queryByLabelText("Nome de exibição")).toBeNull();
  });

  it("offers to load again when the profile fails to load", () => {
    const { model } = renderSettings({
      available: false,
      error: "Não foi possível carregar o perfil.",
    });

    expect(screen.getByRole("alert").textContent).toContain("Não foi possível carregar o perfil.");

    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));

    expect(model.reload).toHaveBeenCalledTimes(1);
  });
});

describe("ProfileSettings form", () => {
  it("orders the fields like the approved layout", () => {
    const { view } = renderSettings();

    const ids = Array.from(view.container.querySelectorAll("input, textarea")).map(
      (field) => field.id || field.getAttribute("type"),
    );

    expect(ids).toEqual([
      "file",
      "profile-name",
      "profile-username",
      "profile-bio",
      "profile-status",
    ]);
  });

  it("keeps the username read only", () => {
    renderSettings();

    const username = screen.getByLabelText("Nome de usuário") as HTMLInputElement;

    expect(username.value).toBe("@carol");
    expect(username.readOnly).toBe(true);
    expect(screen.getByText("O nome de usuário é fixo.")).toBeTruthy();
  });

  it("previews the card with the values being edited", () => {
    renderSettings({ avatarPreview: "blob:preview" });

    const preview = within(screen.getByRole("region", { name: "Prévia" }));

    expect(preview.getByText("Carol Dias")).toBeTruthy();
    expect(preview.getByText("@carol")).toBeTruthy();
    expect(preview.getByText("desenhando")).toBeTruthy();
    expect(preview.getByText("Ilustradora.")).toBeTruthy();
    expect(preview.getByRole("presentation", { hidden: true }).getAttribute("src")).toBe(
      "blob:preview",
    );
  });

  it("keeps the counter quiet under the limit", () => {
    renderSettings();

    expect(screen.getByText("10/32").className).toContain("text-muted-foreground");
  });

  it("emphasises the counter at the limit", () => {
    renderSettings({
      profile: { display_name: "a".repeat(32), bio: "", status_text: "" },
    });

    expect(screen.getByText("32/32").className).toContain("text-foreground");
  });

  it("turns the counter destructive over the limit", () => {
    renderSettings({
      profile: { display_name: "", bio: "b".repeat(161), status_text: "" },
    });

    expect(screen.getByText("161/160").className).toContain("text-destructive");
    expect(screen.getByLabelText("Sobre mim").getAttribute("aria-invalid")).toBe("true");
  });

  it("sends each edit to the model", () => {
    const { model } = renderSettings();

    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "em reunião" } });

    expect(model.change).toHaveBeenCalledWith("status_text", "em reunião");
  });
});

describe("ProfileSettings taken display name", () => {
  it("describes the name field with its hint while the name is fine", () => {
    renderSettings();

    expect(nameField().getAttribute("aria-invalid")).toBe("false");
    expect(descriptionOf(nameField())).toBe("Pode ser alterado quando quiser.");
  });

  it("marks the name field invalid", () => {
    renderSettings({ displayNameError: NAME_TAKEN_MESSAGE });

    expect(nameField().getAttribute("aria-invalid")).toBe("true");
  });

  it("describes the name field with the error", () => {
    renderSettings({ displayNameError: NAME_TAKEN_MESSAGE });

    expect(descriptionOf(nameField())).toBe(NAME_TAKEN_MESSAGE);
  });

  it("announces the error once, under the name field", () => {
    renderSettings({ displayNameError: NAME_TAKEN_MESSAGE });

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(NAME_TAKEN_MESSAGE);
    expect(nameField().parentElement?.contains(alert)).toBe(true);
  });

  it("keeps the typed name in the field", () => {
    renderSettings({
      displayNameError: NAME_TAKEN_MESSAGE,
      profile: { display_name: "ana", bio: "", status_text: "" },
    });

    expect((nameField() as HTMLInputElement).value).toBe("ana");
  });
});

describe("ProfileSettings avatar", () => {
  it("offers only the change action without a photo", () => {
    renderSettings();

    expect(screen.getByRole("button", { name: "Alterar foto" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remover" })).toBeNull();
  });

  it("sends the chosen file to the model", () => {
    const { model, view } = renderSettings();
    const file = new File(["x"], "foto.png", { type: "image/png" });

    fireEvent.change(view.container.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    });

    expect(model.changeAvatar).toHaveBeenCalledWith(file);
  });

  it("asks to use or discard a prepared photo", () => {
    const { model } = renderSettings({ avatarPreview: "blob:preview" });

    expect(screen.getByText("Esta foto ainda não foi salva.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Alterar foto" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Usar foto" }));
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));

    expect(model.saveAvatar).toHaveBeenCalledTimes(1);
    expect(model.cancelAvatar).toHaveBeenCalledTimes(1);
  });

  it("says the photo is being prepared before any upload", () => {
    renderSettings({ avatarPhase: "preparing", avatarBusy: true, avatarCancelable: true });

    expect(screen.getByText("Preparando a foto...")).toBeTruthy();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the real upload progress with a single cancel action", () => {
    const { model } = renderSettings({
      avatarPhase: "uploading",
      avatarBusy: true,
      avatarCancelable: true,
      avatarPreview: "blob:preview",
      avatarProgress: 42,
    });

    expect(screen.getByRole("progressbar", { name: "Enviando foto" })).toBeTruthy();
    expect(screen.getByText("42%")).toBeTruthy();
    expect(screen.queryByText("Preparando a foto...")).toBeNull();
    expect(screen.queryByRole("button", { name: "Usar foto" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(model.cancelAvatar).toHaveBeenCalledTimes(1);
  });

  it("starts the upload progress at zero", () => {
    renderSettings({ avatarPhase: "uploading", avatarBusy: true, avatarPreview: "blob:preview" });

    expect(screen.getByText("0%")).toBeTruthy();
  });

  it("shows the avatar error next to the photo, before the fields", () => {
    renderSettings({ avatarError: "A foto passa de 25 MB. Escolha um arquivo menor." });

    const alert = screen.getByRole("alert");
    const firstField = screen.getByLabelText("Nome de exibição");

    expect(alert.textContent).toBe("A foto passa de 25 MB. Escolha um arquivo menor.");
    expect(
      alert.compareDocumentPosition(firstField) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByText("Perfil salvo.")).toBeNull();
  });

  it("asks for confirmation before removing the photo", () => {
    const { model } = renderSettings({ avatarURL: "http://localhost:8080/api/avatars/user-1" });

    fireEvent.click(screen.getByRole("button", { name: "Remover" }));

    const dialog = within(screen.getByRole("alertdialog", { name: "Remover foto de perfil?" }));

    expect(dialog.getByText("Você volta a aparecer com as iniciais.")).toBeTruthy();
    expect(model.removeAvatar).not.toHaveBeenCalled();

    fireEvent.click(dialog.getByRole("button", { name: "Remover" }));

    expect(model.removeAvatar).toHaveBeenCalledTimes(1);
  });

  it("keeps the photo when the removal is cancelled", () => {
    const { model } = renderSettings({ avatarURL: "http://localhost:8080/api/avatars/user-1" });

    fireEvent.click(screen.getByRole("button", { name: "Remover" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(model.removeAvatar).not.toHaveBeenCalled();
  });

  it("says the photo is being removed", () => {
    renderSettings({ avatarPhase: "removing", avatarBusy: true });

    expect(screen.getByText("Removendo foto...")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Alterar foto" })).toBeNull();
  });
});

describe("ProfileSettings save", () => {
  it("saves the profile", () => {
    const { model } = renderSettings();

    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    expect(model.save).toHaveBeenCalledTimes(1);
  });

  it("keeps the save button size while saving", () => {
    const idle = saveButtonClassName({}, "Salvar alterações");
    const saving = saveButtonClassName({ saving: true }, "Salvando...");

    expect(saving).toBe(idle);
    expect(saving).toContain("sm:w-44");
  });

  it("disables the save button while saving", () => {
    renderSettings({ saving: true });

    expect(
      (screen.getByRole("button", { name: "Salvando..." }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("confirms the save", () => {
    renderSettings({ saved: true });

    expect(screen.getByRole("status").textContent).toBe("Perfil salvo.");
  });

  it("shows the save error instead of the confirmation", () => {
    renderSettings({ error: "Não foi possível salvar o perfil. Tente de novo.", saved: true });

    expect(screen.getByRole("alert").textContent).toBe(
      "Não foi possível salvar o perfil. Tente de novo.",
    );
    expect(screen.queryByText("Perfil salvo.")).toBeNull();
  });
});
