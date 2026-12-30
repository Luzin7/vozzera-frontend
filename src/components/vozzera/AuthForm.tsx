import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AccountCreatedToast } from "@/components/vozzera/AccountCreatedToast";
import { ForgotPasswordForm } from "@/components/vozzera/ForgotPasswordForm";
import { FantasmaMascot } from "@/components/vozzera/FantasmaMascot";
import { login, register } from "@/lib/vozzera/api";
import { authFormErrorMessageFor } from "@/lib/vozzera/auth-errors";
import {
  passwordConfirmationErrorFor,
  registrationEmailErrorFor,
  submitAuthCredentials,
  switchAuthMode,
} from "@/lib/vozzera/auth-validation";
import {
  MAX_LOGIN_IDENTIFIER_LENGTH,
  MAX_USERNAME_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "@/lib/vozzera/types";

type Mode = "login" | "register" | "forgot";

const ACCOUNT_CREATED_TOAST = {
  id: "account-created",
  position: "top-center",
  duration: 6000,
} as const;

function identifierLabelFor(mode: Mode): string {
  if (mode === "login") return "Usuário ou email";
  return "Usuário";
}

function identifierMaxLengthFor(mode: Mode): number {
  if (mode === "login") return MAX_LOGIN_IDENTIFIER_LENGTH;
  return MAX_USERNAME_LENGTH;
}

type Props = {
  notice?: string | null;
  onAuthenticated: (username: string) => void;
};

export function AuthForm({ notice, onAuthenticated }: Readonly<Props>) {
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [email, setEmail] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [registeredNotice, setRegisteredNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const changeMode = (next: Mode) => {
    const draft = switchAuthMode({ mode, error, registeredNotice, confirmation }, next);
    setMode(draft.mode);
    setError(draft.error);
    setRegisteredNotice(draft.registeredNotice);
    setConfirmation(draft.confirmation);
  };

  const validate = () => {
    const name = username.trim();
    if (!name)
      return mode === "login" ? "Informe usuário ou email." : "Escolha um nome de usuário.";
    if (name.length > identifierMaxLengthFor(mode))
      return mode === "login"
        ? `Usuário ou email deve ter no máximo ${MAX_LOGIN_IDENTIFIER_LENGTH} caracteres.`
        : `Nome de usuário deve ter no máximo ${MAX_USERNAME_LENGTH} caracteres.`;
    if (password.length < MIN_PASSWORD_LENGTH)
      return `Senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
    if (mode === "register") {
      const confirmationProblem = passwordConfirmationErrorFor(password, confirmation);
      if (confirmationProblem) return authFormErrorMessageFor(confirmationProblem);
      const emailProblem = registrationEmailErrorFor(email);
      if (emailProblem) return emailProblem;
      if (!inviteCode.trim()) return "Informe o código de convite.";
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "forgot") return;
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    setBusy(true);
    setError(null);
    setRegisteredNotice(null);
    const name = username.trim();

    try {
      const result = await submitAuthCredentials(
        mode,
        { username: name, password, email: email.trim(), inviteCode: inviteCode.trim() },
        { register, login },
      );
      if (result.status === "failed") {
        setError(result.message);
        return;
      }
      if (result.status === "registered") {
        setMode("login");
        setRegisteredNotice(result.notice);
        setPassword("");
        return;
      }
      if (mode === "register")
        toast(<AccountCreatedToast username={result.username} />, ACCOUNT_CREATED_TOAST);
      onAuthenticated(result.username);
    } finally {
      setBusy(false);
    }
  };

  const displayNotice = notice ?? registeredNotice;

  return (
    <div className="flex min-h-screen items-center justify-center bg-desk px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <FantasmaMascot
            variant={registeredNotice ? "festa" : "oi"}
            size={112}
            className="mx-auto -mb-1"
          />
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink1">Vozzera</h1>
          <p className="mt-1 text-sm text-ink2">
            Servidor privado de texto e voz. Só pra quem tem convite.
          </p>
        </div>

        {displayNotice && (
          <p
            role="status"
            className="mb-4 rounded-[14px] bg-raised px-3 py-2 text-center text-sm text-ink2"
          >
            {displayNotice}
          </p>
        )}

        <div className="rounded-[22px] bg-panel p-6 shadow-card">
          {mode === "forgot" ? (
            <ForgotPasswordForm onBack={() => changeMode("login")} />
          ) : (
            <>
              <div className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-inset p-1">
                {(["login", "register"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => changeMode(m)}
                    className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                      mode === m
                        ? "bg-raised font-medium text-amber shadow-sheen"
                        : "text-ink2 hover:text-ink1"
                    }`}
                  >
                    {m === "login" ? "Entrar" : "Criar conta"}
                  </button>
                ))}
              </div>

              <form noValidate onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="username">{identifierLabelFor(mode)}</Label>
                  <Input
                    id="username"
                    name="username"
                    value={username}
                    maxLength={identifierMaxLengthFor(mode)}
                    autoComplete="username"
                    onChange={(e) => setUsername(e.target.value)}
                  />
                  {mode === "register" && (
                    <p className="text-xs text-muted-foreground">
                      O nome de usuário é fixo; você poderá escolher um nome de exibição depois.
                    </p>
                  )}
                </div>

                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      value={email}
                      autoComplete="email"
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="password">Senha</Label>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    value={password}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="confirm-password">Confirmar senha</Label>
                    <Input
                      id="confirm-password"
                      name="confirmPassword"
                      type="password"
                      autoComplete="new-password"
                      value={confirmation}
                      onChange={(e) => setConfirmation(e.target.value)}
                    />
                  </div>
                )}

                {mode === "register" && (
                  <div className="space-y-2">
                    <Label htmlFor="invite">Código de convite</Label>
                    <Input
                      id="invite"
                      name="inviteCode"
                      value={inviteCode}
                      onChange={(event) => setInviteCode(event.target.value)}
                    />
                  </div>
                )}

                {error && (
                  <p className="rounded-[14px] bg-danger-soft px-3 py-2 text-sm text-danger">
                    {error}
                  </p>
                )}

                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? "Aguarde..." : mode === "login" ? "Entrar" : "Criar conta e entrar"}
                </Button>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => setMode("forgot")}
                    className="block w-full text-center text-sm text-muted-foreground hover:text-foreground"
                  >
                    Esqueci minha senha
                  </button>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
