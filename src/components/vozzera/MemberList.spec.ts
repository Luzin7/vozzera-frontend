// @vitest-environment jsdom
import { createElement, type ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { MemberList } from "@/components/vozzera/MemberList";
import { API_BASE } from "@/lib/vozzera/api";
import { parseFrame } from "@/lib/vozzera/chat";
import type { OnlineUser, OnlineUsers } from "@/lib/vozzera/chat";
import { applyProfileUpdate } from "@/lib/vozzera/live-profiles";
import type { LiveProfiles, ProfileUpdate } from "@/lib/vozzera/live-profiles";

vi.mock("@/components/vozzera/ProfileCardTrigger", () => ({
  ProfileCardTrigger: ({ children }: { children: ReactNode }) => children,
}));

const makeUser = (overrides: Partial<OnlineUser> = {}): OnlineUser => ({
  userId: "u-ana",
  username: "ana",
  online: true,
  ...overrides,
});

const CAROL_ID = "00000000-0000-4000-8000-0000000000c1";

const makeFrameData = (overrides: Record<string, string> = {}) => ({
  user_id: CAROL_ID,
  username: "carol",
  display_name: "Carol Dias",
  status_text: "desenhando",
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

const renderList = (users: OnlineUser[], profiles: LiveProfiles = {}) => {
  const onlineUsers: OnlineUsers = Object.fromEntries(users.map((user) => [user.userId, user]));

  return render(createElement(MemberList, { onlineUsers, profiles, currentUserId: "u-ana" }));
};

const memberRow = (label: string) => within(screen.getByRole("list", { name: label }));

afterEach(cleanup);

it("counts who is around in the heading", () => {
  renderList([
    makeUser(),
    makeUser({ userId: "u-carol", username: "carol" }),
    makeUser({ userId: "u-rafa", username: "rafa", online: false }),
  ]);

  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Por aqui (2)");
});

it("counts who is offline in its own heading", () => {
  renderList([makeUser(), makeUser({ userId: "u-rafa", username: "rafa", online: false })]);

  expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Offline (1)");
});

it("hides the offline heading when everyone is around", () => {
  renderList([makeUser()]);

  expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
});

it("shows the name, status and avatar another client saved for a member who is around", () => {
  const profiles = applyProfileUpdate({}, receiveProfileFrame(makeFrameData()));

  const view = renderList([makeUser({ userId: CAROL_ID, username: "carol" })], profiles);

  expect(memberRow("Membros online").getByText("Carol Dias")).toBeTruthy();
  expect(memberRow("Membros online").getByText("desenhando")).toBeTruthy();
  expect(view.container.querySelector("img")?.getAttribute("src")).toBe(
    `${API_BASE}/api/avatars/${CAROL_ID}?v=2`,
  );
});

it("shows the saved name for a member who is offline", () => {
  const profiles = applyProfileUpdate({}, receiveProfileFrame(makeFrameData()));

  renderList([makeUser({ userId: CAROL_ID, username: "carol", online: false })], profiles);

  expect(memberRow("Membros offline").getByText("Carol Dias")).toBeTruthy();
});

it("falls back to the username while a member has no profile", () => {
  renderList([makeUser({ userId: CAROL_ID, username: "carol" })]);

  expect(memberRow("Membros online").getByText("carol")).toBeTruthy();
});
