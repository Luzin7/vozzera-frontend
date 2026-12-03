// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { API_BASE } from "@/lib/vozzera/api";
import { parseFrame } from "@/lib/vozzera/chat";
import { applyProfileUpdate } from "@/lib/vozzera/live-profiles";
import type { ProfileUpdate } from "@/lib/vozzera/live-profiles";

import { VoicePresenceList } from "./VoicePresenceList";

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

afterEach(cleanup);

it("identifica somente a pessoa transmitindo para quem observa a chamada", () => {
  const view = render(
    createElement(VoicePresenceList, {
      participants: [
        { sid: "1", user_id: "ana", username: "Ana", streaming: true },
        { sid: "2", user_id: "bia", username: "Bia" },
      ],
      away: [],
    }),
  );
  const rows = view.getAllByRole("listitem");
  expect(within(rows[0]!).getByLabelText("Transmitindo")).toBeTruthy();
  expect(within(rows[1]!).queryByLabelText("Transmitindo")).toBeNull();
});

it("shows the name and avatar another client saved for someone in the call", () => {
  const view = render(
    createElement(VoicePresenceList, {
      participants: [{ sid: "1", user_id: CAROL_ID, username: "carol" }],
      away: [],
      profiles: applyProfileUpdate({}, receiveProfileFrame(makeFrameData())),
    }),
  );

  expect(view.getByRole("listitem").textContent).toBe("Carol Dias");
  expect(view.container.querySelector("img")?.getAttribute("src")).toBe(
    `${API_BASE}/api/avatars/${CAROL_ID}?v=2`,
  );
});
