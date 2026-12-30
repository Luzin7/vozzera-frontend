// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProfileCard } from "@/components/vozzera/ProfileCard";

afterEach(cleanup);

const longUsername = "maria_fernanda_de_albuquerque_santos_oliveira";

describe("ProfileCard", () => {
  it("shows the display name, handle, status and bio", () => {
    render(
      createElement(ProfileCard, {
        username: "carol",
        displayName: "Carol Dias",
        statusText: "desenhando até tarde",
        bio: "Ilustradora.",
      }),
    );

    expect(screen.getByText("Carol Dias")).toBeTruthy();
    expect(screen.getByText("@carol")).toBeTruthy();
    expect(screen.getByText("desenhando até tarde")).toBeTruthy();
    expect(screen.getByText("Ilustradora.")).toBeTruthy();
  });

  it("uses the username when there is no display name", () => {
    render(createElement(ProfileCard, { username: "carol" }));

    expect(screen.getByText("carol")).toBeTruthy();
  });

  it("wraps a long handle inside the card", () => {
    render(createElement(ProfileCard, { username: longUsername }));

    expect(screen.getByText(`@${longUsername}`).className).toContain("break-words");
  });

  it("wraps a long status inside the card", () => {
    render(createElement(ProfileCard, { username: "carol", statusText: "k".repeat(60) }));

    const status = screen.getByText("k".repeat(60));

    expect(status.className).toContain("break-words");
    expect(status.className).toContain("max-w-full");
  });

  it("shows the initials in a rounded square without a photo", () => {
    render(createElement(ProfileCard, { username: "carol" }));

    expect(screen.getByText("CA").className).toContain("rounded-panel");
  });

  it("shows the photo in a rounded square", () => {
    const view = render(
      createElement(ProfileCard, { username: "carol", avatarSrc: "blob:preview" }),
    );

    const photo = view.container.querySelector("img");

    expect(photo?.getAttribute("src")).toBe("blob:preview");
    expect(photo?.className).toContain("rounded-panel");
  });

  it("falls back to the initials when the photo fails to load", () => {
    const view = render(
      createElement(ProfileCard, { username: "carol", avatarSrc: "http://localhost:8080/x" }),
    );

    fireEvent.error(view.container.querySelector("img") as HTMLImageElement);

    expect(view.container.querySelector("img")).toBeNull();
    expect(screen.getByText("CA")).toBeTruthy();
  });

  it("shows Enviar mensagem when allowed and hides it otherwise", () => {
    const onSendMessage = vi.fn();
    const { rerender } = render(
      createElement(ProfileCard, { username: "carol", canMessage: true, onSendMessage }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    expect(onSendMessage).toHaveBeenCalledTimes(1);

    rerender(createElement(ProfileCard, { username: "carol", canMessage: false, onSendMessage }));
    expect(screen.queryByRole("button", { name: "Enviar mensagem" })).toBeNull();
  });
});
