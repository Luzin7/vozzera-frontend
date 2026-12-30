// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AppearanceSettings } from "@/components/vozzera/AppearanceSettings";
import { THEME_STORAGE_KEY } from "@/lib/vozzera/theme";

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

describe("AppearanceSettings", () => {
  it("lists the theme options with the default selected", () => {
    render(createElement(AppearanceSettings));

    expect(screen.getByText("Tema")).toBeTruthy();
    for (const label of ["Vozzera (padrão)", "Meia-noite", "Névoa", "Claro"]) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
    expect(
      screen.getByRole("button", { name: "Vozzera (padrão)" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("switches the theme, marks it selected and persists the choice", () => {
    render(createElement(AppearanceSettings));

    fireEvent.click(screen.getByRole("button", { name: "Névoa" }));

    expect(document.documentElement.getAttribute("data-theme")).toBe("nevoa");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("nevoa");
    expect(screen.getByRole("button", { name: "Névoa" }).getAttribute("aria-pressed")).toBe("true");
    expect(
      screen.getByRole("button", { name: "Vozzera (padrão)" }).getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("starts on the saved theme after a reload", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "claro");

    render(createElement(AppearanceSettings));

    expect(screen.getByRole("button", { name: "Claro" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("falls back to the default when the saved theme is invalid", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "sepia");

    render(createElement(AppearanceSettings));

    expect(
      screen.getByRole("button", { name: "Vozzera (padrão)" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });
});
