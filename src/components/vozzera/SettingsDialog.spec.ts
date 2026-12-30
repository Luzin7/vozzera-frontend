// @vitest-environment jsdom
import { createElement, Fragment, type ComponentProps } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsDialog } from "@/components/vozzera/SettingsDialog";
import { WhatsNewDialog } from "@/components/vozzera/WhatsNewDialog";
import { useProfile } from "@/lib/vozzera/use-profile";

vi.mock("@/lib/vozzera/use-profile", () => ({ useProfile: vi.fn(() => ({})) }));
vi.mock("@/components/vozzera/ProfileSettings", () => ({
  ProfileSettings: () => createElement("div", { "data-testid": "profile-settings" }),
}));
vi.mock("./MicSettings", () => ({
  MicSettings: () => createElement("div", { "data-testid": "mic-settings" }),
}));
vi.mock("./AppSettings", () => ({ AppSettings: () => null }));
vi.mock("./AppearanceSettings", () => ({
  AppearanceSettings: () => createElement("div", { "data-testid": "appearance-settings" }),
}));
vi.mock("./ChangelogSettings", () => ({ ChangelogSettings: () => null }));
vi.mock("./EmailChangeForm", () => ({ EmailChangeForm: () => null }));

type Props = ComponentProps<typeof SettingsDialog>;

const makeProps = (overrides: Partial<Props> = {}): Props => ({
  open: true,
  onOpenChange: vi.fn(),
  username: "carol",
  email: "carol@exemplo.test",
  micDevices: [],
  selectedDeviceId: null,
  noiseFilter: true,
  krispSupported: true,
  selfMonitor: false,
  pushToTalkEnabled: false,
  pushToTalkKeyLabel: "V",
  soundEnabled: true,
  installOption: "unavailable",
  appBadgeEnabled: false,
  miniWindowSupported: false,
  onSelectDevice: vi.fn(),
  onToggleNoiseFilter: vi.fn(),
  onToggleSelfMonitor: vi.fn(),
  onTogglePushToTalk: vi.fn(),
  onPushToTalkKeyChange: vi.fn(),
  onToggleSound: vi.fn(),
  onInstall: vi.fn(),
  onToggleAppBadge: vi.fn(),
  onUpdateEmail: vi.fn(async () => ""),
  onLogout: vi.fn(),
  ...overrides,
});

type WhatsNewProps = ComponentProps<typeof WhatsNewDialog>;

const makeWhatsNewProps = (overrides: Partial<WhatsNewProps> = {}): WhatsNewProps => ({
  open: true,
  releases: [{ version: "1.4.0", items: [{ title: "Perfil com avatar" }] }],
  onDismiss: vi.fn(),
  ...overrides,
});

const shell = (settings: Props, whatsNew: WhatsNewProps) =>
  createElement(
    Fragment,
    null,
    createElement(SettingsDialog, settings),
    createElement(WhatsNewDialog, whatsNew),
  );

function animateLayersByState() {
  const computeStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) =>
    Object.defineProperty(computeStyle(element, pseudo), "animationName", {
      configurable: true,
      get: () => (element.getAttribute("data-state") === "closed" ? "exit" : "enter"),
    }),
  );
}

function finishExitAnimation(layer: Element) {
  fireEvent(
    layer,
    Object.assign(new Event("animationend", { bubbles: true }), { animationName: "exit" }),
  );
}

const overlayLayer = () => document.body.querySelector("[data-state]:not([role])") as Element;

const bodyLayers = () =>
  Array.from(document.body.children)
    .filter((layer) => layer.hasAttribute("data-state"))
    .map(
      (layer) => `${layer.getAttribute("data-state")} ${layer.getAttribute("role") ?? "overlay"}`,
    );

const tabLabels = () =>
  Array.from(screen.getByRole("navigation").querySelectorAll("button")).map(
    (tab) => tab.textContent,
  );

const settleFocusTimers = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(async () => {
  cleanup();
  await settleFocusTimers();
  vi.clearAllMocks();
});

describe("SettingsDialog sections", () => {
  it("lists the profile first, then the account", () => {
    render(createElement(SettingsDialog, makeProps()));

    expect(tabLabels().slice(0, 3)).toEqual(["Perfil", "Conta", "Microfone e voz"]);
  });

  it("opens on the profile", () => {
    render(createElement(SettingsDialog, makeProps()));

    expect(screen.getByRole("dialog", { name: "Seu perfil" })).toBeTruthy();
    expect(screen.getByText("Como você aparece no Vozzera.").className).not.toContain("sr-only");
    expect(screen.getByTestId("profile-settings")).toBeTruthy();
    expect(useProfile).toHaveBeenLastCalledWith(true, undefined);
  });

  it("opens on the section the caller asks for", () => {
    render(createElement(SettingsDialog, makeProps({ initialSection: "microphone" })));

    expect(screen.getByRole("dialog", { name: "Microfone e voz" })).toBeTruthy();
    expect(screen.getByTestId("mic-settings")).toBeTruthy();
    expect(useProfile).toHaveBeenLastCalledWith(false, undefined);
  });

  it("switches section from the tabs", () => {
    render(createElement(SettingsDialog, makeProps()));

    fireEvent.click(screen.getByRole("button", { name: "Conta" }));

    expect(screen.getByRole("dialog", { name: "Conta" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Conta" }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByTestId("profile-settings")).toBeNull();
  });

  it("renders the appearance section with the theme picker", () => {
    render(createElement(SettingsDialog, makeProps()));

    fireEvent.click(screen.getByRole("button", { name: "Aparência" }));

    expect(screen.getByRole("dialog", { name: "Aparência" })).toBeTruthy();
    expect(screen.getByTestId("appearance-settings")).toBeTruthy();
  });

  it("returns to the profile when opened again", () => {
    const props = makeProps();
    const view = render(createElement(SettingsDialog, props));
    fireEvent.click(screen.getByRole("button", { name: "Conta" }));

    view.rerender(createElement(SettingsDialog, { ...props, open: false }));
    view.rerender(createElement(SettingsDialog, { ...props, open: true }));

    expect(screen.getByRole("dialog", { name: "Seu perfil" })).toBeTruthy();
  });

  it("does not load the profile while closed", () => {
    render(createElement(SettingsDialog, makeProps({ open: false })));

    expect(useProfile).toHaveBeenLastCalledWith(false, undefined);
  });

  it("hands the saved profile changes to the caller", () => {
    const onProfileSaved = vi.fn();

    render(createElement(SettingsDialog, makeProps({ onProfileSaved })));

    expect(useProfile).toHaveBeenLastCalledWith(true, onProfileSaved);
  });
});

describe("SettingsDialog close button", () => {
  it("hides the built-in close button", () => {
    render(createElement(SettingsDialog, makeProps()));

    const dialog = screen.getByRole("dialog");

    expect(screen.getByRole("button", { name: "Close" }).parentElement).toBe(dialog);
    expect(dialog.className).toContain("[&>button]:hidden");
  });

  it("closes from a button labelled in Portuguese", () => {
    const props = makeProps();
    render(createElement(SettingsDialog, props));

    const close = screen.getByRole("button", { name: "Fechar" });

    expect(close.parentElement).not.toBe(screen.getByRole("dialog"));

    fireEvent.click(close);

    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it("keeps the tabs and the section title clear of the close button", () => {
    render(createElement(SettingsDialog, makeProps()));

    const tabStrip = screen.getByRole("navigation").parentElement;
    const header = screen.getByRole("heading", { name: "Seu perfil" }).parentElement;

    expect(tabStrip?.className).toContain("pr-12");
    expect(header?.className).toContain("sm:pr-14");
  });

  it("keeps the title outside the scrolling area", () => {
    render(createElement(SettingsDialog, makeProps({ initialSection: "account" })));

    const header = screen.getByRole("heading", { name: "Conta" }).parentElement;

    expect(header?.className).toContain("shrink-0");
    expect(header?.className).not.toContain("overflow-y-auto");
  });
});

describe("SettingsDialog stacking", () => {
  beforeEach(animateLayersByState);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the overlay under the content when reopened before the content finishes closing", () => {
    const props = makeProps();
    const view = render(createElement(SettingsDialog, props));
    view.rerender(createElement(SettingsDialog, { ...props, open: false }));
    finishExitAnimation(overlayLayer());

    expect(bodyLayers()).toEqual(["closed dialog"]);

    view.rerender(createElement(SettingsDialog, { ...props, open: true }));

    expect(bodyLayers()).toEqual(["open overlay", "open dialog"]);
  });

  it("opens above its own overlay right after the what's new dialog is dismissed", () => {
    const settings = makeProps({ open: false });
    const whatsNew = makeWhatsNewProps();
    const view = render(shell(settings, whatsNew));

    fireEvent.click(screen.getByRole("button", { name: "Que massa!" }));
    view.rerender(shell(settings, { ...whatsNew, open: false }));
    view.rerender(shell({ ...settings, open: true }, { ...whatsNew, open: false }));

    expect(whatsNew.onDismiss).toHaveBeenCalledTimes(1);
    expect(bodyLayers()).toEqual([
      "closed overlay",
      "closed dialog",
      "open overlay",
      "open dialog",
    ]);
  });
});
