import { useRef, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ProfileCard, ProfileCardAvatar } from "@/components/vozzera/ProfileCard";
import { characterCount, limitState, PROFILE_LIMITS, type LimitState } from "@/lib/vozzera/profile";
import type { useProfile } from "@/lib/vozzera/use-profile";

type Model = ReturnType<typeof useProfile>;

type Props = { model: Model };

const AVATAR_HINT = "PNG, JPEG ou WebP de até 25 MB. A foto é recortada em quadrado.";
const AVATAR_PENDING_HINT = "Esta foto ainda não foi salva.";
const ACTION_BUTTON = "h-11 sm:h-9";
const BODY = "min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-5";
const LAYOUT = "grid gap-6 @lg:grid-cols-[minmax(0,1fr)_14rem]";
const FOOTER =
  "flex shrink-0 flex-col gap-2 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:px-5";
const SAVE_BUTTON = "h-11 w-full shrink-0 sm:ml-auto sm:h-9 sm:w-44";
const PREVIEW_SURFACE = "max-w-72 overflow-hidden rounded-xl border border-border bg-popover";

const COUNTER_CLASS: Record<LimitState, string> = {
  within: "text-muted-foreground",
  full: "font-medium text-foreground",
  over: "font-medium text-destructive",
};

function LimitCounter({ value, limit }: Readonly<{ value: string; limit: number }>) {
  return (
    <span className={`text-xs tabular-nums ${COUNTER_CLASS[limitState(value, limit)]}`}>
      {characterCount(value)}/{limit}
    </span>
  );
}

function ProfileSettingsSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="status" className={`@container ${BODY}`}>
        <span className="sr-only">Carregando perfil...</span>
        <div className={LAYOUT}>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Skeleton className="h-14 w-14 rounded-2xl" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-28" />
              </div>
            </div>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-36 w-full max-w-72 rounded-xl" />
          </div>
        </div>
      </div>
      <div className={FOOTER}>
        <Skeleton className={SAVE_BUTTON} />
      </div>
    </div>
  );
}

function ProfileLoadError({ model }: Readonly<Props>) {
  return (
    <div role="alert" className={`space-y-3 ${BODY}`}>
      <p className="text-sm text-destructive">{model.error}</p>
      <Button type="button" variant="outline" className={ACTION_BUTTON} onClick={model.reload}>
        Tentar de novo
      </Button>
    </div>
  );
}

type AvatarActionsProps = Props & { onPick: () => void; onRemove: () => void };

function AvatarActions({ model, onPick, onRemove }: Readonly<AvatarActionsProps>) {
  if (model.avatarPhase === "removing")
    return <p className="text-sm text-muted-foreground">Removendo foto...</p>;
  if (model.avatarPhase === "preparing")
    return (
      <>
        <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          Preparando a foto...
        </p>
        <Button
          type="button"
          variant="ghost"
          className={ACTION_BUTTON}
          onClick={model.cancelAvatar}
        >
          Cancelar
        </Button>
      </>
    );
  if (model.avatarPhase === "uploading")
    return (
      <>
        <Progress
          value={model.avatarProgress}
          aria-label="Enviando foto"
          className="min-w-0 flex-1"
        />
        <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">
          {model.avatarProgress}%
        </span>
        <Button
          type="button"
          variant="ghost"
          className={ACTION_BUTTON}
          onClick={model.cancelAvatar}
        >
          Cancelar
        </Button>
      </>
    );
  if (model.avatarPreview)
    return (
      <>
        <Button type="button" className={ACTION_BUTTON} onClick={() => void model.saveAvatar()}>
          Usar foto
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={ACTION_BUTTON}
          onClick={model.cancelAvatar}
        >
          Descartar
        </Button>
      </>
    );
  return (
    <>
      <Button type="button" variant="outline" className={ACTION_BUTTON} onClick={onPick}>
        Alterar foto
      </Button>
      {model.avatarURL && (
        <Button type="button" variant="ghost" className={ACTION_BUTTON} onClick={onRemove}>
          Remover
        </Button>
      )}
    </>
  );
}

function avatarHint(model: Model): string {
  if (model.avatarPhase === "uploading") return "Enviando foto...";
  if (model.avatarPreview) return AVATAR_PENDING_HINT;
  return AVATAR_HINT;
}

function AvatarControl({ model }: Readonly<Props>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <ProfileCardAvatar
          src={model.avatarPreview || model.avatarURL}
          username={model.username}
          alt="Sua foto de perfil"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-medium leading-none">Foto de perfil</p>
          <div className="flex h-11 items-center gap-2 sm:h-9">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Escolher foto de perfil"
              className="sr-only"
              tabIndex={-1}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void model.changeAvatar(file);
              }}
            />
            <AvatarActions
              model={model}
              onPick={() => inputRef.current?.click()}
              onRemove={() => setConfirmingRemoval(true)}
            />
          </div>
        </div>
      </div>
      <div className="min-h-10">
        {model.avatarError && (
          <p role="alert" className="text-sm text-destructive">
            {model.avatarError}
          </p>
        )}
        {!model.avatarError && <p className="text-xs text-muted-foreground">{avatarHint(model)}</p>}
      </div>
      <AlertDialog open={confirmingRemoval} onOpenChange={setConfirmingRemoval}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Remover foto de perfil?</AlertDialogTitle>
            <AlertDialogDescription>Você volta a aparecer com as iniciais.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 sm:h-9">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive", className: "h-11 sm:h-9" })}
              onClick={() => void model.removeAvatar()}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ProfileFields({ model }: Readonly<Props>) {
  const { profile, username, displayNameError } = model;
  const displayNameOverLimit =
    limitState(profile.display_name, PROFILE_LIMITS.displayName) === "over";
  return (
    <>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="profile-name">Nome de exibição</Label>
          <LimitCounter value={profile.display_name} limit={PROFILE_LIMITS.displayName} />
        </div>
        <Input
          id="profile-name"
          value={profile.display_name}
          placeholder={username}
          aria-invalid={displayNameOverLimit || displayNameError !== ""}
          aria-describedby={displayNameError ? "profile-name-error" : "profile-name-hint"}
          onChange={(event) => model.change("display_name", event.target.value)}
        />
        {displayNameError && (
          <p id="profile-name-error" role="alert" className="text-xs text-destructive">
            {displayNameError}
          </p>
        )}
        {!displayNameError && (
          <p id="profile-name-hint" className="text-xs text-muted-foreground">
            Pode ser alterado quando quiser.
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="profile-username">Nome de usuário</Label>
        <Input
          id="profile-username"
          value={`@${username}`}
          readOnly
          aria-describedby="profile-username-hint"
          className="text-muted-foreground"
        />
        <p id="profile-username-hint" className="text-xs text-muted-foreground">
          O nome de usuário é fixo.
        </p>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="profile-bio">Sobre mim</Label>
          <LimitCounter value={profile.bio} limit={PROFILE_LIMITS.bio} />
        </div>
        <Textarea
          id="profile-bio"
          rows={3}
          value={profile.bio}
          aria-invalid={limitState(profile.bio, PROFILE_LIMITS.bio) === "over"}
          onChange={(event) => model.change("bio", event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="profile-status">Status</Label>
          <LimitCounter value={profile.status_text} limit={PROFILE_LIMITS.statusText} />
        </div>
        <Input
          id="profile-status"
          value={profile.status_text}
          aria-invalid={limitState(profile.status_text, PROFILE_LIMITS.statusText) === "over"}
          onChange={(event) => model.change("status_text", event.target.value)}
        />
      </div>
    </>
  );
}

function SaveFeedback({ model }: Readonly<Props>) {
  if (model.error)
    return (
      <p role="alert" className="min-w-0 text-sm text-destructive">
        {model.error}
      </p>
    );
  if (model.saved)
    return (
      <p role="status" className="min-w-0 text-sm text-muted-foreground">
        Perfil salvo.
      </p>
    );
  return null;
}

export function ProfileSettings({ model }: Readonly<Props>) {
  if (model.loading) return <ProfileSettingsSkeleton />;
  if (!model.available) return <ProfileLoadError model={model} />;
  const { profile, username } = model;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`@container ${BODY}`}>
        <div className={LAYOUT}>
          <div className="space-y-4">
            <AvatarControl model={model} />
            <ProfileFields model={model} />
          </div>
          <section aria-labelledby="profile-preview-title" className="space-y-2">
            <h3 id="profile-preview-title" className="text-xs font-medium text-muted-foreground">
              Prévia
            </h3>
            <div className={PREVIEW_SURFACE}>
              <ProfileCard
                username={username}
                displayName={profile.display_name.trim()}
                statusText={profile.status_text.trim()}
                bio={profile.bio.trim()}
                avatarSrc={model.avatarPreview || model.avatarURL}
              />
            </div>
          </section>
        </div>
      </div>
      <div className={FOOTER}>
        <SaveFeedback model={model} />
        <Button
          type="button"
          className={SAVE_BUTTON}
          disabled={model.saving}
          onClick={() => void model.save()}
        >
          {model.saving ? "Salvando..." : "Salvar alterações"}
        </Button>
      </div>
    </div>
  );
}
