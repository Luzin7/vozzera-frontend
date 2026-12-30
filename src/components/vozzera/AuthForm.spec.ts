// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { toast } from "sonner";

import { AuthForm } from "@/components/vozzera/AuthForm";
import { ApiError, login, register } from "@/lib/vozzera/api";

vi.mock("sonner", () => ({ toast: vi.fn() }));

vi.mock("@/lib/vozzera/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/vozzera/api")>()),
  login: vi.fn(),
  register: vi.fn(),
}));

const WAVING = 'img[src="/mascot/fantasma-oi.svg"]';
const CELEBRATING = 'img[src="/mascot/fantasma-festa.svg"]';

const renderForm = () => {
  const onAuthenticated = vi.fn();
  const view = render(createElement(AuthForm, { onAuthenticated }));

  return { onAuthenticated, container: view.container };
};

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const openInviteForm = () => fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));

const createAccount = () => {
  openInviteForm();
  type("Usuário", "ana");
  type("Email", "ana@example.com");
  type("Senha", "segredo-123");
  type("Confirmar senha", "segredo-123");
  type("Código de convite", "convite-1");
  fireEvent.click(screen.getByRole("button", { name: "Criar conta e entrar" }));
};

const signIn = () => {
  type("Usuário ou email", "ana");
  type("Senha", "segredo-123");
  fireEvent.click(screen.getAllByRole("button", { name: "Entrar" })[1] as HTMLElement);
};

beforeEach(() => {
  vi.mocked(register).mockResolvedValue(undefined as never);
  vi.mocked(login).mockResolvedValue({ username: "ana" } as never);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("greets with the waving pose on the login form", () => {
  const { container } = renderForm();

  expect(container.querySelector(WAVING)).not.toBeNull();
  expect(container.querySelector(CELEBRATING)).toBeNull();
});

it("keeps the waving pose on the invite form", () => {
  const { container } = renderForm();

  openInviteForm();

  expect(container.querySelector(WAVING)).not.toBeNull();
});

it("celebrates once inside the app when the account is created", async () => {
  const { onAuthenticated } = renderForm();

  createAccount();

  await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith("ana"));
  expect(toast).toHaveBeenCalledTimes(1);
  expect(vi.mocked(toast).mock.calls[0]?.[1]).toEqual({
    id: "account-created",
    position: "top-center",
    duration: 6000,
  });
});

it("does not celebrate a plain sign-in", async () => {
  const { onAuthenticated } = renderForm();

  signIn();

  await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith("ana"));
  expect(toast).not.toHaveBeenCalled();
});

it("celebrates on the form when the new account still has to sign in", async () => {
  vi.mocked(login).mockRejectedValue(new ApiError(401, "credenciais inválidas"));
  const { container, onAuthenticated } = renderForm();

  createAccount();

  await waitFor(() =>
    expect(screen.getByRole("status").textContent).toBe("Conta criada, entre agora."),
  );
  expect(container.querySelector(CELEBRATING)).not.toBeNull();
  expect(container.querySelector(WAVING)).toBeNull();
  expect(toast).not.toHaveBeenCalled();
  expect(onAuthenticated).not.toHaveBeenCalled();
});

it("goes back to waving once the created notice is gone", async () => {
  vi.mocked(login).mockRejectedValue(new ApiError(401, "credenciais inválidas"));
  const { container } = renderForm();

  createAccount();
  await waitFor(() => expect(container.querySelector(CELEBRATING)).not.toBeNull());
  openInviteForm();

  expect(container.querySelector(CELEBRATING)).toBeNull();
  expect(container.querySelector(WAVING)).not.toBeNull();
});
