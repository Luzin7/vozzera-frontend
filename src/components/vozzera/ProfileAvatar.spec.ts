// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";

const renderAvatar = (avatarURL?: string) =>
  render(createElement(ProfileAvatar, { username: "carol", avatarURL, className: "h-9 w-9" }));

afterEach(cleanup);

it("shows the initials in the interface typeface", () => {
  const view = renderAvatar();
  const fallback = view.container.querySelector("span");

  expect(fallback?.textContent).toBe("CA");
  expect(fallback?.className).toContain("font-bold");
  expect(fallback?.className).not.toContain("font-mono");
});

it("falls back to the initials when the picture fails", () => {
  const view = renderAvatar("/api/avatars/carol.png");
  const picture = view.container.querySelector("img");

  expect(picture).not.toBeNull();
  fireEvent.error(picture as HTMLImageElement);

  expect(view.container.querySelector("img")).toBeNull();
  expect(view.container.querySelector("span")?.textContent).toBe("CA");
});
