// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AppearanceSettings } from "@/components/vozzera/AppearanceSettings";
import {
  ACCENT_STORAGE_KEY,
  ACCENT_STRENGTH_STORAGE_KEY,
  THEME_STORAGE_KEY,
} from "@/lib/vozzera/theme";

const THEME_BUTTONS = [
  "Vozzera Padrão",
  "Meia-noite",
  "Névoa Frio",
  "Claro",
  "Brasa Quente",
  "Synthwave",
  "Floresta",
];

const PRESET_LABELS = ["Neutro", "Violeta", "Rosa", "Azul", "Menta", "Verde"];

function cssVar(name: string): string {
  return document.documentElement.style.getPropertyValue(name);
}

function expectBrand(brand: string, soft?: string, ink?: string) {
  expect(cssVar("--brand")).toBe(brand);
  if (soft !== undefined) expect(cssVar("--brand-soft")).toBe(soft);
  if (ink !== undefined) expect(cssVar("--brand-ink")).toBe(ink);
}

function pressed(name: string): string | null {
  return button(name).getAttribute("aria-pressed");
}

function colorInput(): HTMLInputElement {
  return screen.getByLabelText("Outra cor") as HTMLInputElement;
}

function renderSettings() {
  return render(createElement(AppearanceSettings));
}

function button(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("style");
});

describe("AppearanceSettings themes", () => {
  it("lists all seven themes with hints and selects Vozzera by default", () => {
    renderSettings();

    expect(screen.getByText("Tema")).toBeTruthy();
    for (const name of THEME_BUTTONS) {
      expect(button(name)).toBeTruthy();
    }
    expect(pressed("Vozzera Padrão")).toBe("true");
    for (const name of THEME_BUTTONS.slice(1)) {
      expect(pressed(name)).toBe("false");
    }
  });

  it("switches the theme, marks it selected and persists the choice", () => {
    renderSettings();

    fireEvent.click(button("Névoa Frio"));

    expect(document.documentElement.getAttribute("data-theme")).toBe("nevoa");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("nevoa");
    expect(pressed("Névoa Frio")).toBe("true");
    expect(pressed("Vozzera Padrão")).toBe("false");
    expectBrand("#7cc8f2");
  });

  it("renders previews with each theme brand", () => {
    renderSettings();

    const themePreviews = Array.from(document.querySelectorAll<HTMLElement>("button [data-theme]"));
    expect(themePreviews).toHaveLength(7);
    expect(themePreviews.map((node) => node.getAttribute("data-theme"))).toEqual([
      "vozzera",
      "meia-noite",
      "nevoa",
      "claro",
      "brasa",
      "synthwave",
      "floresta",
    ]);
    expect(themePreviews[4]?.getAttribute("style")).toContain("--brand: #f5a623");
  });

  it("starts on the saved theme after a reload", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "claro");

    renderSettings();

    expect(pressed("Claro")).toBe("true");
  });

  it("falls back to the default when the saved theme is invalid", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "sepia");

    renderSettings();

    expect(pressed("Vozzera Padrão")).toBe("true");
  });
});

describe("AppearanceSettings accent", () => {
  it("defaults to the theme accent and lists the presets and custom color", () => {
    renderSettings();

    expect(screen.getByText("Cor de destaque")).toBeTruthy();
    expect(pressed("Do tema")).toBe("true");
    for (const label of PRESET_LABELS) {
      expect(pressed(label)).toBe("false");
    }
    const custom = colorInput();
    expect(custom.type).toBe("color");
    expect(custom.value).toBe("#dce3ec");
    expect(screen.getByText("Outra cor")).toBeTruthy();
  });

  it("applies, marks and persists a preset accent", () => {
    renderSettings();

    fireEvent.click(button("Violeta"));

    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("violeta");
    expect(pressed("Violeta")).toBe("true");
    expect(pressed("Do tema")).toBe("false");
    expectBrand("#9b8cff", "#1c1740", "#150c3d");
    expect(colorInput().value).toBe("#9b8cff");
  });

  it("applies a custom color through the color input", () => {
    renderSettings();

    fireEvent.change(screen.getByLabelText("Outra cor"), { target: { value: "#c0508a" } });

    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("#c0508a");
    expectBrand("#ca6c9d");
    expect(colorInput().value).toBe("#c0508a");
  });

  it("keeps previews on the override brand while an override is active", () => {
    localStorage.setItem(ACCENT_STORAGE_KEY, "rosa");

    renderSettings();

    const claroPreview = document.querySelector<HTMLElement>('[data-theme="claro"]');
    expect(claroPreview?.getAttribute("style")).toContain("--brand: #bc1561");
  });

  it("recomputes the accent when switching to the light theme", () => {
    localStorage.setItem(ACCENT_STORAGE_KEY, "violeta");

    renderSettings();
    fireEvent.click(button("Claro"));

    expect(document.documentElement.getAttribute("data-theme")).toBe("claro");
    expectBrand("#5238ff", "#e0dbff", "#ffffff");
  });

  it("disables intensity while using the theme accent and enables it for overrides", () => {
    renderSettings();

    expect((button("Suave") as HTMLButtonElement).disabled).toBe(true);
    expect((button("Padrão") as HTMLButtonElement).disabled).toBe(true);
    expect((button("Forte") as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(button("Menta"));

    expect((button("Suave") as HTMLButtonElement).disabled).toBe(false);
    expect(pressed("Padrão")).toBe("true");
  });

  it("persists the intensity and re-derives the accent", () => {
    localStorage.setItem(ACCENT_STORAGE_KEY, "violeta");

    renderSettings();
    fireEvent.click(button("Suave"));

    expect(localStorage.getItem(ACCENT_STRENGTH_STORAGE_KEY)).toBe("suave");
    expect(pressed("Suave")).toBe("true");
    expectBrand("#a89dee");

    fireEvent.click(button("Forte"));

    expect(localStorage.getItem(ACCENT_STRENGTH_STORAGE_KEY)).toBe("forte");
    expectBrand("#afa3ff");
  });

  it("keeps neutral accents fixed across intensities", () => {
    renderSettings();

    fireEvent.click(button("Neutro"));
    fireEvent.click(button("Forte"));

    expect(pressed("Neutro")).toBe("true");
    expectBrand("#dce3ec", "#1d2128", "#0b0f14");
  });

  it("restores the default accent and intensity", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "floresta");
    localStorage.setItem(ACCENT_STORAGE_KEY, "rosa");
    localStorage.setItem(ACCENT_STRENGTH_STORAGE_KEY, "forte");

    renderSettings();
    expect((button("Restaurar padrão") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button("Restaurar padrão"));

    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("tema");
    expect(localStorage.getItem(ACCENT_STRENGTH_STORAGE_KEY)).toBe("padrao");
    expect(pressed("Do tema")).toBe("true");
    expect(pressed("Padrão")).toBe("true");
    expectBrand("#4fd1b5");
    expect((button("Restaurar padrão") as HTMLButtonElement).disabled).toBe(true);
  });
});
