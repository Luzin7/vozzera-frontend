// @vitest-environment jsdom
import { createElement } from "react";
import type { ComponentProps } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VoiceCallView } from "@/components/vozzera/VoiceCallView";
import { LEAVE_TRANSITION_MS } from "@/lib/vozzera/use-leave-transition";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

type ViewProps = ComponentProps<typeof VoiceCallView>;
type Tile = ViewProps["tiles"][number];

const makeTile = (overrides: Partial<Tile> = {}): Tile => ({
  identity: "user-1",
  name: "Ana",
  isLocal: true,
  isAway: false,
  ...overrides,
});

const CAROL = makeTile({ identity: "user-2", name: "Carol", isLocal: false });

const makeProps = (overrides: Partial<ViewProps> = {}): ViewProps => ({
  roomName: "Resenha",
  status: "connected",
  connectionState: "connected",
  tiles: [makeTile(), CAROL],
  awayReason: null,
  exitNoticeReason: null,
  micEnabled: true,
  deafen: false,
  volumes: {},
  screenShareVolumes: {},
  mutedParticipants: {},
  deafenedParticipants: {},
  screenShareEnabled: false,
  screenShareHealth: "ok" as ViewProps["screenShareHealth"],
  screenShares: [],
  liveShares: [],
  watchingIdentities: new Set<string>() as ViewProps["watchingIdentities"],
  localPreview: null,
  qualities: {},
  sessionStartedAt: null,
  miniWindowSupported: false,
  miniWindowOpen: false,
  onToggleMic: vi.fn(),
  onSetVolume: vi.fn(),
  onSetScreenShareVolume: vi.fn(),
  onToggleLocalMute: vi.fn(),
  onToggleLocalScreenShareMute: vi.fn(),
  onToggleDeafen: vi.fn(),
  onToggleScreenShare: vi.fn(),
  onWatchShare: vi.fn(),
  onStopWatchingShare: vi.fn(),
  onReduceLocalQuality: undefined,
  onToggleMiniWindow: vi.fn(),
  onLeave: vi.fn(),
  onReturn: vi.fn(),
  ...overrides,
});

const renderView = (props: ViewProps) => render(createElement(VoiceCallView, props));
const micButton = () => screen.getByRole("button", { name: /^(Mutar|Desmutar) \(/ });
const deafenButton = () => screen.getByRole("button", { name: /nsurdecer \(/ });
const leaveButton = () => screen.getByRole("button", { name: "Sair da chamada" });
const BLOCKED = {
  title: "O navegador bloqueou o microfone",
  detail: "Libere o acesso nas permissões do site e tente de novo.",
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("VoiceCallView heading", () => {
  it("names the room inside the stage", () => {
    renderView(makeProps());
    expect(screen.getByRole("heading", { name: "Resenha" })).toBeTruthy();
  });

  it("counts the people in the call", () => {
    renderView(makeProps());
    expect(screen.getByText("2 pessoas na chamada")).toBeTruthy();
  });

  it("shows the call time next to the count", () => {
    renderView(makeProps({ sessionStartedAt: Date.now() - 65_000 }));
    expect(screen.getByRole("timer", { name: "Duração da chamada" })).toBeTruthy();
  });

  it("tells a lone user what happens next", () => {
    renderView(makeProps({ tiles: [makeTile()] }));
    expect(screen.getByText("Só você na chamada")).toBeTruthy();
    expect(screen.getByText("Quem entrar na chamada aparece aqui.")).toBeTruthy();
  });

  it("puts the listening mascot beside the lone user hint", () => {
    const { container } = renderView(makeProps({ tiles: [makeTile()] }));
    const mascots = container.querySelectorAll("img[data-fantasma]");
    expect(mascots).toHaveLength(1);
    expect(mascots[0]?.getAttribute("data-fantasma")).toBe("ouvindo");
    expect(mascots[0]?.getAttribute("width")).toBe("32");
    expect(mascots[0]?.parentElement?.textContent).toBe("Quem entrar na chamada aparece aqui.");
  });

  it("leaves the mascot to the call chat while it is open", () => {
    const { container } = renderView(makeProps({ tiles: [makeTile()], chatOpen: true }));
    expect(screen.getByText("Quem entrar na chamada aparece aqui.")).toBeTruthy();
    expect(container.querySelectorAll("img[data-fantasma]")).toHaveLength(0);
  });

  it("keeps the mascot out of a call with company", () => {
    const { container } = renderView(makeProps());
    expect(container.querySelectorAll("img[data-fantasma]")).toHaveLength(0);
  });
});

describe("VoiceCallView joining", () => {
  it("announces the join in the stage", () => {
    renderView(makeProps({ status: "connecting", tiles: [] }));
    expect(screen.getByRole("status").textContent).toBe("Entrando na chamada…");
  });

  it("keeps the toggles in place but disabled", () => {
    renderView(makeProps({ status: "connecting", tiles: [] }));
    expect(micButton().hasAttribute("disabled")).toBe(true);
    expect(deafenButton().hasAttribute("disabled")).toBe(true);
  });

  it("turns leaving into cancelling", () => {
    const onLeave = vi.fn();
    renderView(makeProps({ status: "connecting", tiles: [], onLeave }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar entrada" }));
    act(() => vi.advanceTimersByTime(LEAVE_TRANSITION_MS));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});

describe("VoiceCallView reconnecting", () => {
  it("reports the reconnection in one status line", () => {
    renderView(makeProps({ connectionState: "reconnecting" }));
    expect(screen.getAllByText("Reconectando à chamada…")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toBe("Reconectando à chamada…");
  });

  it("keeps the people and the toggles reachable", () => {
    renderView(makeProps({ connectionState: "reconnecting" }));
    expect(screen.getByText("Carol")).toBeTruthy();
    expect(micButton().hasAttribute("disabled")).toBe(false);
    expect(deafenButton().hasAttribute("disabled")).toBe(false);
  });

  it("flags the tiles grid so stale speaking rings drop", () => {
    const { container } = renderView(makeProps({ connectionState: "reconnecting" }));
    expect(container.querySelectorAll('[data-reconnecting="true"]')).toHaveLength(1);
  });

  it("stays silent while the connection holds", () => {
    renderView(makeProps());
    expect(screen.getByRole("status").textContent).toBe("");
  });
});

describe("VoiceCallView join failure", () => {
  const failed = (overrides: Partial<ViewProps> = {}) =>
    makeProps({ status: "idle", tiles: [], joinFailure: BLOCKED, ...overrides });

  it("explains the failure inside the stage", () => {
    renderView(failed());
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("O navegador bloqueou o microfone")).toBeTruthy();
    expect(
      within(alert).getByText("Libere o acesso nas permissões do site e tente de novo."),
    ).toBeTruthy();
  });

  it("retries from the stage", () => {
    const onRetryJoin = vi.fn();
    renderView(failed({ onRetryJoin }));
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(onRetryJoin).toHaveBeenCalledTimes(1);
  });

  it("closes the stage without a transition", () => {
    const onLeave = vi.fn();
    renderView(failed({ onLeave }));
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it("offers only retry and close", () => {
    renderView(failed({ onRetryJoin: vi.fn() }));
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Tentar de novo",
      "Fechar",
    ]);
  });

  it("offers only close without a way to retry", () => {
    renderView(failed());
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Fechar"]);
  });

  it("offers to join listening only between retry and close", () => {
    renderView(failed({ onRetryJoin: vi.fn(), onJoinListenOnly: vi.fn() }));
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Tentar de novo",
      "Entrar só ouvindo",
      "Fechar",
    ]);
  });

  it("joins listening only from the stage", () => {
    const onJoinListenOnly = vi.fn();
    renderView(failed({ onJoinListenOnly }));
    fireEvent.click(screen.getByRole("button", { name: "Entrar só ouvindo" }));
    expect(onJoinListenOnly).toHaveBeenCalledTimes(1);
  });

  it("shows the disconnected mascot above the failure", () => {
    const { container } = renderView(failed());
    const mascots = container.querySelectorAll("img[data-fantasma]");
    expect(mascots).toHaveLength(1);
    expect(mascots[0]?.getAttribute("data-fantasma")).toBe("caiu");
    expect(mascots[0]?.getAttribute("width")).toBe("48");
  });

  it("stays out of a connected call", () => {
    renderView(makeProps({ joinFailure: BLOCKED }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("VoiceCallView exit notice", () => {
  const exited = (overrides: Partial<ViewProps> = {}) =>
    makeProps({ status: "idle", tiles: [], exitNoticeReason: "connection", ...overrides });

  it("offers to join again", () => {
    const onReturn = vi.fn();
    renderView(exited({ onReturn }));
    expect(screen.getByText("A conexão de voz caiu.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Entrar de novo" }));
    expect(onReturn).toHaveBeenCalledTimes(1);
  });

  it("offers only rejoin and close", () => {
    renderView(exited());
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Entrar de novo",
      "Fechar",
    ]);
  });

  it("stays without a mascot", () => {
    const { container } = renderView(exited());
    expect(container.querySelectorAll("img[data-fantasma]")).toHaveLength(0);
  });
});

describe("VoiceCallView hidden stage", () => {
  it("drops the stage and keeps the call controls", () => {
    renderView(makeProps({ stageHidden: true }));
    expect(screen.queryByRole("heading", { name: "Resenha" })).toBeNull();
    expect(screen.queryByText("Carol")).toBeNull();
    expect(micButton()).toBeTruthy();
    expect(deafenButton()).toBeTruthy();
    expect(leaveButton()).toBeTruthy();
  });

  it("stops growing so the chat takes the room", () => {
    const { container } = renderView(makeProps({ stageHidden: true }));
    expect(container.firstElementChild?.className).toContain("shrink-0");
    expect(container.firstElementChild?.className).not.toContain("flex-1");
  });

  it("fills the room while the stage shows", () => {
    const { container } = renderView(makeProps());
    expect(container.firstElementChild?.className).toContain("flex-1");
  });

  it("renders a borderless floating control strip above the chat", () => {
    renderView(makeProps({ stageHidden: true }));
    const bar = micButton().closest("div");
    expect(bar?.classList.contains("border-b")).toBe(false);
    expect(bar?.classList.contains("border-t")).toBe(false);
    expect(bar?.classList.contains("bg-glass-bar")).toBe(true);
    expect(bar?.classList.contains("shadow-float")).toBe(true);
  });

  it("renders a borderless floating control dock under a visible stage", () => {
    renderView(makeProps());
    const bar = micButton().closest("div");
    expect(bar?.classList.contains("border-t")).toBe(false);
    expect(bar?.classList.contains("border-b")).toBe(false);
    expect(bar?.classList.contains("bg-glass-bar")).toBe(true);
    expect(bar?.classList.contains("shadow-float")).toBe(true);
  });

  it("reports the reconnect over the control strip", () => {
    renderView(makeProps({ stageHidden: true, connectionState: "reconnecting" }));
    expect(screen.getAllByText("Reconectando à chamada…")).toHaveLength(1);
  });

  it("keeps the control strip quiet on a healthy call", () => {
    renderView(makeProps({ stageHidden: true }));
    expect(screen.queryByText("Reconectando à chamada…")).toBeNull();
  });

  it("reports the reconnect once on a visible stage", () => {
    renderView(makeProps({ connectionState: "reconnecting" }));
    expect(screen.getAllByText("Reconectando à chamada…")).toHaveLength(1);
  });

  it("keeps the away bar reachable", () => {
    const onReturn = vi.fn();
    renderView(makeProps({ status: "away", stageHidden: true, onReturn }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(onReturn).toHaveBeenCalledTimes(1);
  });
});

describe("VoiceCallView controls", () => {
  it("marks a muted microphone with a red icon on a tinted button", () => {
    renderView(makeProps({ micEnabled: false }));
    expect(micButton().className).toContain("bg-danger-soft");
    expect(micButton().className).toContain("text-danger");
    expect(micButton().className).not.toContain("text-destructive-foreground");
  });

  it("marks deafen with a red icon on a tinted button", () => {
    renderView(makeProps({ deafen: true }));
    expect(deafenButton().className).toContain("bg-danger-soft");
    expect(deafenButton().className).toContain("text-danger");
    expect(deafenButton().className).not.toContain("text-destructive-foreground");
  });

  it("keeps an open microphone neutral", () => {
    renderView(makeProps());
    expect(micButton().className).toContain("bg-secondary");
    expect(micButton().className).not.toContain("text-destructive");
  });

  it("reserves solid red for leaving", () => {
    renderView(makeProps());
    expect(leaveButton().className).toContain("bg-destructive");
    expect(leaveButton().className).toContain("text-destructive-foreground");
  });

  it("drops the native tooltips", () => {
    renderView(makeProps());
    expect(micButton().getAttribute("title")).toBeNull();
    expect(deafenButton().getAttribute("title")).toBeNull();
  });

  it("hides the desktop device selector with a single camera", () => {
    renderView(
      makeProps({
        cameraOn: true,
        cameraAvailable: true,
        cameraDevices: [{ deviceId: "one", label: "Webcam" }],
      }),
    );
    expect(screen.queryByRole("button", { name: "Selecionar câmera" })).toBeNull();
  });

  it("offers the desktop device selector when multiple cameras exist", () => {
    renderView(
      makeProps({
        cameraOn: true,
        cameraAvailable: true,
        cameraDevices: [
          { deviceId: "one", label: "Webcam" },
          { deviceId: "two", label: "Externa" },
        ],
      }),
    );
    expect(screen.getByRole("button", { name: "Selecionar câmera" })).toBeTruthy();
  });

  it("keeps the settings out of the control bar", () => {
    renderView(makeProps());
    const bar = leaveButton().parentElement?.parentElement;
    const labels = Array.from(
      bar?.querySelectorAll("button") ?? [],
      (button) => button.textContent,
    );
    expect(labels).toEqual([
      micButton().textContent,
      deafenButton().textContent,
      "Ligar câmera",
      "Compartilhar tela",
      "Sair da chamada",
    ]);
  });

  it("leaves after the stage fades", () => {
    const onLeave = vi.fn();
    renderView(makeProps({ onLeave }));
    fireEvent.click(leaveButton());
    expect(onLeave).not.toHaveBeenCalled();
    expect(leaveButton().hasAttribute("disabled")).toBe(true);
    act(() => vi.advanceTimersByTime(LEAVE_TRANSITION_MS));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it("leaves from the away bar", () => {
    const onLeave = vi.fn();
    renderView(makeProps({ status: "away", onLeave }));
    fireEvent.click(leaveButton());
    act(() => vi.advanceTimersByTime(LEAVE_TRANSITION_MS));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});

describe("VoiceCallView screen share echo warning", () => {
  const ECHO_WARNING =
    "O áudio da chamada pode dar eco neste compartilhamento. Para evitar, compartilhe uma aba específica em vez da tela inteira.";

  it("shows the echo warning inside an output element while actively sharing when provided", () => {
    renderView(makeProps({ screenShareEnabled: true, screenShareEchoWarning: ECHO_WARNING }));
    const warning = screen.getByText(ECHO_WARNING);
    expect(warning.closest("output")?.textContent).toBe(ECHO_WARNING);
  });

  it("hides the echo warning when not sharing or when warning is null", () => {
    renderView(makeProps({ screenShareEnabled: false, screenShareEchoWarning: ECHO_WARNING }));
    expect(screen.queryByText(ECHO_WARNING)).toBeNull();

    cleanup();
    renderView(makeProps({ screenShareEnabled: true, screenShareEchoWarning: null }));
    expect(screen.queryByText(ECHO_WARNING)).toBeNull();
  });
});
