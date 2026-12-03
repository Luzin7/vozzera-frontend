// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";
import { ProfileCardTrigger } from "@/components/vozzera/ProfileCardTrigger";
import { useIsMobile } from "@/hooks/use-mobile";
import { API_BASE, getUserProfile } from "@/lib/vozzera/api";
import { applyProfileUpdate } from "@/lib/vozzera/live-profiles";
import type { LiveProfiles, ProfileUpdate } from "@/lib/vozzera/live-profiles";
import type { UserProfile } from "@/lib/vozzera/profile";
import { LiveProfilesProvider } from "@/lib/vozzera/use-live-profile";
import { parseFrame } from "@/lib/vozzera/chat";

vi.mock("@/lib/vozzera/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/vozzera/api")>()),
  getUserProfile: vi.fn(),
}));

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: vi.fn() }));

const makeProfile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: "user-1",
  username: "carol",
  display_name: "Carol Dias",
  bio: "Ilustradora.",
  status_text: "desenhando até tarde",
  avatar_url: "",
  ...overrides,
});

const openCard = () => {
  render(
    createElement(ProfileCardTrigger, { userId: "user-1", username: "carol", children: "Carol" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Ver perfil de carol" }));
};

const CAROL_ID = "00000000-0000-4000-8000-0000000000c1";

const makeFrameData = (overrides: Record<string, string> = {}) => ({
  user_id: CAROL_ID,
  username: "carol",
  display_name: "Carol D.",
  status_text: "em reunião",
  avatar_url: `/api/avatars/${CAROL_ID}?v=2`,
  ...overrides,
});

const receiveProfileFrame = (data: Record<string, string>) => {
  const event = parseFrame({
    data: JSON.stringify({
      v: 1,
      type: "user.profile.updated",
      topic: "__presence__",
      ts: "2026-11-05T12:00:00.000Z",
      data,
    }),
  } as MessageEvent);

  expect(event?.type).toBe("user.profile.updated");

  return event as ProfileUpdate;
};

const liveCard = (profiles: LiveProfiles) =>
  createElement(
    LiveProfilesProvider,
    { profiles },
    createElement(ProfileCardTrigger, { userId: CAROL_ID, username: "carol", children: "Carol" }),
  );

const openLiveCard = async (profiles: LiveProfiles) => {
  const view = render(liveCard(profiles));
  fireEvent.click(screen.getByRole("button", { name: "Ver perfil de carol" }));
  await screen.findByText("Ilustradora.");

  return view;
};

const cardAvatarSource = () => screen.getByRole("dialog").querySelector("img")?.getAttribute("src");

const placeTriggers = (top: number) =>
  vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, top, 120, 40));

beforeEach(() => {
  vi.mocked(useIsMobile).mockReturnValue(false);
  vi.mocked(getUserProfile).mockResolvedValue(makeProfile());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("ProfileCardTrigger", () => {
  it("loads the profile only when the card opens", async () => {
    render(
      createElement(ProfileCardTrigger, { userId: "user-1", username: "carol", children: "Carol" }),
    );

    expect(getUserProfile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Ver perfil de carol" }));

    expect(await screen.findByText("Carol Dias")).toBeTruthy();
    expect(getUserProfile).toHaveBeenCalledTimes(1);
  });

  it("shows a skeleton while the profile loads", () => {
    vi.mocked(getUserProfile).mockReturnValue(new Promise(() => {}));

    openCard();

    expect(screen.getByRole("status").textContent).toBe("Carregando perfil...");
  });

  it("keeps the card away from the viewport edge", () => {
    openCard();

    expect(screen.getByRole("dialog").className).toContain("w-72");
    expect(screen.getByRole("dialog").className).toContain("overflow-y-auto");
  });

  it("opens below a trigger in the upper half of the viewport", () => {
    placeTriggers(100);

    openCard();

    expect(screen.getByRole("dialog").getAttribute("data-side")).toBe("bottom");
  });

  it("opens above a trigger in the lower half of the viewport", () => {
    placeTriggers(700);

    openCard();

    expect(screen.getByRole("dialog").getAttribute("data-side")).toBe("top");
  });

  it("loads the profile again after a failure", async () => {
    vi.mocked(getUserProfile).mockRejectedValueOnce(new Error("offline"));

    openCard();

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Não foi possível carregar o perfil.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));

    expect(await screen.findByText("Carol Dias")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(getUserProfile).toHaveBeenCalledTimes(2);
  });

  it("opens as a sheet with a close button on mobile", async () => {
    vi.mocked(useIsMobile).mockReturnValue(true);

    openCard();

    expect(await screen.findByText("Carol Dias")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Perfil de carol" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("open profile card with live updates", () => {
  it("shows the name, avatar, status and bio another client just saved", async () => {
    const view = await openLiveCard({});

    view.rerender(
      liveCard(applyProfileUpdate({}, receiveProfileFrame(makeFrameData({ bio: "Agora pinto." })))),
    );

    expect(screen.getByText("Carol D.")).toBeTruthy();
    expect(screen.getByText("em reunião")).toBeTruthy();
    expect(screen.getByText("Agora pinto.")).toBeTruthy();
    expect(screen.queryByText("Carol Dias")).toBeNull();
    expect(screen.queryByText("Ilustradora.")).toBeNull();
    expect(cardAvatarSource()).toBe(`${API_BASE}/api/avatars/${CAROL_ID}?v=2`);
  });

  it("keeps the loaded bio when the server sends the event without it", async () => {
    const view = await openLiveCard({});

    view.rerender(liveCard(applyProfileUpdate({}, receiveProfileFrame(makeFrameData()))));

    expect(screen.getByText("Carol D.")).toBeTruthy();
    expect(screen.getByText("Ilustradora.")).toBeTruthy();
  });

  it("clears the status and the avatar another client removed", async () => {
    vi.mocked(getUserProfile).mockResolvedValue(
      makeProfile({ avatar_url: `/api/avatars/${CAROL_ID}?v=1` }),
    );
    const view = await openLiveCard({});

    view.rerender(
      liveCard(
        applyProfileUpdate(
          {},
          receiveProfileFrame(makeFrameData({ status_text: "", avatar_url: "" })),
        ),
      ),
    );

    expect(screen.queryByText("desenhando até tarde")).toBeNull();
    expect(cardAvatarSource()).toBeUndefined();
  });

  it("trusts the loaded profile over what was known before the card opened", async () => {
    await openLiveCard(applyProfileUpdate({}, receiveProfileFrame(makeFrameData())));

    expect(screen.getByText("Carol Dias")).toBeTruthy();
    expect(screen.queryByText("Carol D.")).toBeNull();
  });
});

describe("ProfileCardTrigger affordance", () => {
  it("names the trigger after the display name", () => {
    render(
      createElement(ProfileCardTrigger, {
        userId: "user-1",
        username: "carol",
        displayName: "Carol Dias",
        children: "Carol Dias",
      }),
    );

    expect(screen.getByRole("button", { name: "Ver perfil de Carol Dias" })).toBeTruthy();
  });

  it("shows a pointer and a focus ring next to the caller classes", () => {
    render(
      createElement(ProfileCardTrigger, {
        userId: "user-1",
        username: "carol",
        className: "hover:underline",
        children: "Carol",
      }),
    );

    expect(screen.getByRole("button", { name: "Ver perfil de carol" }).className).toBe(
      "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:underline",
    );
  });

  it("stays in the tab order by default", () => {
    render(
      createElement(ProfileCardTrigger, { userId: "user-1", username: "carol", children: "Carol" }),
    );

    expect(screen.getByRole("button", { name: "Ver perfil de carol" }).tabIndex).toBe(0);
  });

  it("opens the card from an initials avatar kept out of the tab order", async () => {
    render(
      createElement(ProfileCardTrigger, {
        userId: "user-1",
        username: "carol",
        pointerOnly: true,
        children: createElement(ProfileAvatar, { username: "carol", className: "h-10 w-10" }),
      }),
    );

    fireEvent.click(screen.getByText("CA"));

    expect(await screen.findByText("Carol Dias")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver perfil de carol" }).tabIndex).toBe(-1);
  });
});
