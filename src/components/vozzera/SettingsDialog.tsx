import { CameraPrivacyNotice } from "@/components/vozzera/CameraPrivacyNotice";
import { Label } from "@/components/ui/label";
import { AppWindow, ContactRound, LogOut, Mic2, Sparkles, User, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import type { ProfileChanges } from "@/lib/vozzera/live-profiles";
import { useProfile } from "@/lib/vozzera/use-profile";
import { ProfileSettings } from "@/components/vozzera/ProfileSettings";
import { appSettingsAvailable } from "@/lib/vozzera/pwa";
import type { InstallOption } from "@/lib/vozzera/pwa";
import type { MicDevice } from "@/lib/vozzera/voice";
import { AppSettings } from "./AppSettings";
import { ChangelogSettings } from "./ChangelogSettings";
import { EmailChangeForm } from "./EmailChangeForm";
import { MicSettings } from "./MicSettings";

export type Section = "microphone" | "app" | "whats-new" | "account" | "profile";

type Props = {
  cameraOn?: boolean;
  onDisableCamera?: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSection?: Section;
  username: string | null;
  email: string | null;
  micDevices: MicDevice[];
  selectedDeviceId: string | null;
  noiseFilter: boolean;
  krispSupported: boolean | null;
  selfMonitor: boolean;
  pushToTalkEnabled: boolean;
  pushToTalkKeyLabel: string;
  soundEnabled: boolean;
  installOption: InstallOption;
  appBadgeEnabled: boolean;
  miniWindowSupported: boolean;
  onSelectDevice: (deviceId: string) => void;
  onToggleNoiseFilter: (enabled: boolean) => void;
  onToggleSelfMonitor: (enabled: boolean) => void;
  onTogglePushToTalk: (enabled: boolean) => void;
  onPushToTalkKeyChange: (code: string, label: string) => void;
  onToggleSound: (enabled: boolean) => void;
  onInstall: () => void;
  onToggleAppBadge: (enabled: boolean) => void;
  onUpdateEmail: (email: string) => Promise<string>;
  onLogout: () => void;
  onProfileSaved?: ((changes: ProfileChanges) => void) | undefined;
};

type SectionEntry = {
  id: Section;
  label: string;
  icon: typeof Mic2;
  title: string;
  description: string;
  descriptionVisible?: boolean;
};

const profileSection: SectionEntry = {
  id: "profile",
  label: "Perfil",
  icon: ContactRound,
  title: "Seu perfil",
  description: "Como você aparece no Vozzera.",
  descriptionVisible: true,
};

const sections: SectionEntry[] = [
  profileSection,
  {
    id: "account",
    label: "Conta",
    icon: User,
    title: "Conta",
    description: "Sessão e saída da conta",
  },
  {
    id: "microphone",
    label: "Microfone e voz",
    icon: Mic2,
    title: "Microfone e voz",
    description: "Ajustes de microfone e áudio da chamada",
  },
  {
    id: "app",
    label: "App",
    icon: AppWindow,
    title: "App",
    description: "Instalação do Vozzera como app e preferências da janela",
  },
  {
    id: "whats-new",
    label: "Novidades",
    icon: Sparkles,
    title: "Novidades",
    description: "Principais atualizações que chegaram ao Vozzera",
  },
];

const SECTION_BODY = "flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4 sm:px-5 sm:pb-5";

export function SettingsDialog({
  cameraOn = false,
  onDisableCamera,
  open,
  onOpenChange,
  initialSection = "profile",
  username,
  email,
  micDevices,
  selectedDeviceId,
  noiseFilter,
  krispSupported,
  selfMonitor,
  pushToTalkEnabled,
  pushToTalkKeyLabel,
  soundEnabled,
  installOption,
  appBadgeEnabled,
  miniWindowSupported,
  onSelectDevice,
  onToggleNoiseFilter,
  onToggleSelfMonitor,
  onTogglePushToTalk,
  onPushToTalkKeyChange,
  onToggleSound,
  onInstall,
  onToggleAppBadge,
  onUpdateEmail,
  onLogout,
  onProfileSaved,
}: Readonly<Props>) {
  const [selectedSection, setSelectedSection] = useState<Section>(initialSection);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSelectedSection(initialSection);
  }
  const capturingPushToTalkKeyRef = useRef(false);
  const setCapturingPushToTalkKey = useCallback((capturing: boolean) => {
    capturingPushToTalkKeyRef.current = capturing;
  }, []);
  const visibleSections = sections.filter(
    ({ id }) => id !== "app" || appSettingsAvailable(installOption),
  );
  const current = visibleSections.find(({ id }) => id === selectedSection) ?? profileSection;
  const section = current.id;
  const profile = useProfile(open && section === "profile", onProfileSaved);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onEscapeKeyDown={(event) => {
          if (capturingPushToTalkKeyRef.current) event.preventDefault();
        }}
        className="flex h-[min(660px,calc(100dvh-2rem))] w-[calc(100%-2rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-lg p-0 sm:flex-row [&>button]:hidden"
      >
        <div className="shrink-0 border-b border-border bg-muted/30 pr-12 sm:w-44 sm:border-b-0 sm:border-r sm:pr-0">
          <nav className="flex gap-0.5 overflow-x-auto p-2 sm:flex-col sm:overflow-x-visible">
            {visibleSections.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={section === id ? "page" : undefined}
                onClick={() => setSelectedSection(id)}
                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-sm transition-colors sm:px-2 ${
                  section === id
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="shrink-0 px-4 pb-4 pt-4 sm:px-5 sm:pr-14">
            <DialogTitle className="text-base">{current.title}</DialogTitle>
            <DialogDescription
              className={
                current.descriptionVisible ? "mt-1 text-sm text-muted-foreground" : "sr-only"
              }
            >
              {current.description}
            </DialogDescription>
          </div>
          <CameraPrivacyNotice cameraOn={cameraOn} onDisable={() => onDisableCamera?.()} />
          {section === "microphone" && (
            <div className={SECTION_BODY}>
              <MicSettings
                micDevices={micDevices}
                selectedDeviceId={selectedDeviceId}
                noiseFilter={noiseFilter}
                krispSupported={krispSupported}
                selfMonitor={selfMonitor}
                pushToTalkEnabled={pushToTalkEnabled}
                pushToTalkKeyLabel={pushToTalkKeyLabel}
                onSelectDevice={onSelectDevice}
                onToggleNoiseFilter={onToggleNoiseFilter}
                onToggleSelfMonitor={onToggleSelfMonitor}
                onTogglePushToTalk={onTogglePushToTalk}
                onPushToTalkKeyChange={onPushToTalkKeyChange}
                onPushToTalkCaptureChange={setCapturingPushToTalkKey}
              />
              <div className="mt-5 flex items-center justify-between gap-2 border-t border-border pt-5">
                <div>
                  <Label htmlFor="sound-toggle">Som ao receber mensagem com a aba escondida</Label>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Som curto e discreto quando chega mensagem com a aba minimizada.
                  </p>
                </div>
                <Switch id="sound-toggle" checked={soundEnabled} onCheckedChange={onToggleSound} />
              </div>
            </div>
          )}
          {section === "app" && (
            <div className={SECTION_BODY}>
              <AppSettings
                installOption={installOption}
                appBadgeEnabled={appBadgeEnabled}
                miniWindowSupported={miniWindowSupported}
                onInstall={onInstall}
                onToggleAppBadge={onToggleAppBadge}
              />
            </div>
          )}
          {section === "whats-new" && (
            <div className={SECTION_BODY}>
              <ChangelogSettings />
            </div>
          )}
          {section === "profile" && <ProfileSettings model={profile} />}
          {section === "account" && (
            <div className={SECTION_BODY}>
              <div className="mb-6">
                <p className="text-sm text-muted-foreground">Entrando como</p>
                <p className="text-sm font-medium text-foreground">{username ?? "você"}</p>
                <p className="mt-1 text-sm text-muted-foreground">{email ?? "sem email"}</p>
              </div>
              <EmailChangeForm onSubmit={onUpdateEmail} />
              <Button variant="destructive" className="mt-4 min-h-11 self-start" onClick={onLogout}>
                <LogOut className="h-4 w-4" />
                Sair
              </Button>
            </div>
          )}
        </div>
        <div className="absolute right-1 top-2">
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Fechar"
              className="h-11 w-11 text-muted-foreground hover:text-foreground"
            >
              <X />
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
