// @vitest-environment jsdom
import { Popover } from "@radix-ui/react-popover";
import { afterEach, describe, expect, it } from "vitest";

import {
  ACCENT_STORAGE_KEY,
  ACCENT_STRENGTH_STORAGE_KEY,
  DEFAULT_THEME,
  THEMES,
  THEME_BOOT_SCRIPT,
  THEME_STORAGE_KEY,
  applyAppearance,
  getAccent,
  getAccentStrength,
  getTheme,
  readAccent,
  readAccentStrength,
  readTheme,
  resetAccent,
  setAccent,
  setAccentStrength,
  setTheme,
  themeMode,
  writeAccent,
  writeAccentStrength,
  writeTheme,
} from "@/lib/vozzera/theme";

const storage = () => localStorage;

function runBootScript() {
  new Function(THEME_BOOT_SCRIPT)();
}

function addThemeColorMeta(content: string) {
  const meta = document.createElement("meta");
  meta.setAttribute("name", "theme-color");
  meta.setAttribute("content", content);
  document.head.append(meta);
  return meta;
}

function cssVar(name: string): string {
  return document.documentElement.style.getPropertyValue(name);
}

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("style");
  document.head.innerHTML = "";
});

void Popover;

describe("theme storage", () => {
  it("falls back to the Vozzera theme when nothing is stored", () => {
    expect(readTheme(storage())).toBe(DEFAULT_THEME);
    expect(readTheme(null)).toBe(DEFAULT_THEME);
  });

  it("reads a stored theme", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "nevoa");
    expect(readTheme(storage())).toBe("nevoa");
    localStorage.setItem(THEME_STORAGE_KEY, "brasa");
    expect(readTheme(storage())).toBe("brasa");
  });

  it("falls back to the default when the stored value is invalid", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "sepia");
    expect(readTheme(storage())).toBe(DEFAULT_THEME);
    expect(getTheme()).toBe(DEFAULT_THEME);
  });

  it("writes the chosen theme without touching other keys", () => {
    localStorage.setItem("vozzera:other", "keep");
    writeTheme(storage(), "claro");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("claro");
    expect(localStorage.getItem("vozzera:other")).toBe("keep");
  });

  it("falls back to the default when writing without storage", () => {
    expect(() => writeTheme(null, "nevoa")).not.toThrow();
  });

  it("maps every theme to its colour mode", () => {
    expect(THEMES.map((theme) => theme.id)).toEqual([
      "vozzera",
      "meia-noite",
      "nevoa",
      "claro",
      "brasa",
      "synthwave",
      "floresta",
    ]);
    expect(themeMode("claro")).toBe("light");
    expect(THEMES.filter((theme) => theme.mode === "light").map((theme) => theme.id)).toEqual([
      "claro",
    ]);
  });
});

describe("accent storage", () => {
  it("defaults to the theme accent and default strength", () => {
    expect(readAccent(storage())).toBe("tema");
    expect(readAccent(null)).toBe("tema");
    expect(readAccentStrength(storage())).toBe("padrao");
    expect(readAccentStrength(null)).toBe("padrao");
  });

  it("reads stored preset and custom accents", () => {
    localStorage.setItem(ACCENT_STORAGE_KEY, "violeta");
    expect(readAccent(storage())).toBe("violeta");
    expect(getAccent()).toBe("violeta");
    localStorage.setItem(ACCENT_STORAGE_KEY, "#C0508A");
    expect(readAccent(storage())).toBe("#c0508a");
  });

  it("falls back when the stored accent or strength is invalid", () => {
    localStorage.setItem(ACCENT_STORAGE_KEY, "sepia");
    localStorage.setItem(ACCENT_STRENGTH_STORAGE_KEY, "extremo");
    expect(readAccent(storage())).toBe("tema");
    expect(readAccentStrength(storage())).toBe("padrao");
    expect(getAccentStrength()).toBe("padrao");
  });

  it("writes accent and strength without touching other keys", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "nevoa");
    writeAccent(storage(), "menta");
    writeAccentStrength(storage(), "forte");
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("menta");
    expect(localStorage.getItem(ACCENT_STRENGTH_STORAGE_KEY)).toBe("forte");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("nevoa");
    expect(() => writeAccent(null, "rosa")).not.toThrow();
    expect(() => writeAccentStrength(null, "suave")).not.toThrow();
  });
});

describe("applying appearance", () => {
  it("sets data-theme and the theme brand tokens", () => {
    applyAppearance(document, "brasa", "tema", "padrao");
    expect(document.documentElement.getAttribute("data-theme")).toBe("brasa");
    expect(cssVar("--brand")).toBe("#f5a623");
    expect(cssVar("--brand-soft")).toBe("#33220f");
    expect(cssVar("--brand-ink")).toBe("#190e01");
  });

  it("sets data-theme and persists the chosen theme", () => {
    setTheme("meia-noite");
    expect(document.documentElement.getAttribute("data-theme")).toBe("meia-noite");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("meia-noite");
    expect(getTheme()).toBe("meia-noite");
    expect(cssVar("--brand")).toBe("#dce3ec");
  });

  it("updates the theme-color meta to the theme colour", () => {
    const meta = addThemeColorMeta("#161618");

    setTheme("claro");
    expect(meta.getAttribute("content")).toBe("#f6f8fb");

    setTheme("synthwave");
    expect(meta.getAttribute("content")).toBe("#201338");
  });

  it("persists and applies the accent override", () => {
    setAccent("violeta");
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("violeta");
    expect(cssVar("--brand")).toBe("#9b8cff");
    expect(cssVar("--brand-soft")).toBe("#1c1740");
    expect(cssVar("--brand-ink")).toBe("#150c3d");

    setAccentStrength("forte");
    expect(localStorage.getItem(ACCENT_STRENGTH_STORAGE_KEY)).toBe("forte");
    expect(cssVar("--brand")).toBe("#afa3ff");
    expect(cssVar("--brand-soft")).toBe("#2b293b");
    expect(cssVar("--brand-ink")).toBe("#08041f");
  });

  it("recomputes the accent when the theme changes", () => {
    setAccent("violeta");
    setTheme("claro");
    expect(document.documentElement.getAttribute("data-theme")).toBe("claro");
    expect(cssVar("--brand")).toBe("#5238ff");
    expect(cssVar("--brand-soft")).toBe("#e0dbff");
    expect(cssVar("--brand-ink")).toBe("#ffffff");
  });

  it("applies custom hex accents", () => {
    setAccent("#c0508a");
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("#c0508a");
    expect(cssVar("--brand")).toBe("#ca6c9d");
  });

  it("restores the theme accent and default strength", () => {
    setTheme("floresta");
    setAccent("rosa");
    setAccentStrength("forte");

    resetAccent();

    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("tema");
    expect(localStorage.getItem(ACCENT_STRENGTH_STORAGE_KEY)).toBe("padrao");
    expect(cssVar("--brand")).toBe("#4fd1b5");
    expect(cssVar("--brand-soft")).toBe("#123128");
  });

  it("ignores applying without a document", () => {
    expect(() => applyAppearance(null, "claro", "tema", "padrao")).not.toThrow();
  });
});

describe("theme boot script", () => {
  it.each([
    { stored: "nevoa", theme: "nevoa", color: "#141b25", brand: "#7cc8f2" },
    { stored: "claro", theme: "claro", color: "#f6f8fb", brand: "#3d444d" },
    { stored: "brasa", theme: "brasa", color: "#1e1613", brand: "#f5a623" },
    { stored: "synthwave", theme: "synthwave", color: "#201338", brand: "#ff6ac1" },
    { stored: "floresta", theme: "floresta", color: "#13231d", brand: "#4fd1b5" },
    { stored: "meia-noite", theme: "meia-noite", color: "#0a0c0f", brand: "#dce3ec" },
    { stored: null, theme: "vozzera", color: "#161618", brand: "#dce3ec" },
    { stored: "neon", theme: "vozzera", color: "#161618", brand: "#dce3ec" },
  ])(
    "applies $theme and its theme color when the stored theme is $stored",
    ({ stored, theme, color, brand }) => {
      if (stored !== null) localStorage.setItem(THEME_STORAGE_KEY, stored);
      const meta = addThemeColorMeta("#161618");

      runBootScript();

      expect(document.documentElement.getAttribute("data-theme")).toBe(theme);
      expect(meta.getAttribute("content")).toBe(color);
      expect(cssVar("--brand")).toBe(brand);
    },
  );

  it("creates the theme-color meta when the head has none", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "meia-noite");

    runBootScript();

    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe(
      "#0a0c0f",
    );
  });

  it("applies the saved accent and intensity before paint", () => {
    localStorage.setItem(ACCENT_STORAGE_KEY, "violeta");
    localStorage.setItem(ACCENT_STRENGTH_STORAGE_KEY, "forte");

    runBootScript();

    expect(document.documentElement.getAttribute("data-theme")).toBe("vozzera");
    expect(cssVar("--brand")).toBe("#afa3ff");
    expect(cssVar("--brand-soft")).toBe("#2b293b");
    expect(cssVar("--brand-ink")).toBe("#08041f");
  });

  it("recomputes the saved accent for the light theme", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "claro");
    localStorage.setItem(ACCENT_STORAGE_KEY, "violeta");

    runBootScript();

    expect(cssVar("--brand")).toBe("#5238ff");
    expect(cssVar("--brand-soft")).toBe("#e0dbff");
    expect(cssVar("--brand-ink")).toBe("#ffffff");
  });

  it("applies saved custom colors and ignores invalid accent settings", () => {
    localStorage.setItem(ACCENT_STORAGE_KEY, "#c0508a");
    localStorage.setItem(ACCENT_STRENGTH_STORAGE_KEY, "suave");

    runBootScript();

    expect(cssVar("--brand")).toBe("#bc7a9c");

    localStorage.setItem(ACCENT_STORAGE_KEY, "sepia");
    localStorage.setItem(ACCENT_STRENGTH_STORAGE_KEY, "extremo");
    runBootScript();

    expect(cssVar("--brand")).toBe("#dce3ec");
    expect(cssVar("--brand-soft")).toBe("#1d2128");
    expect(cssVar("--brand-ink")).toBe("#0b0f14");
  });
});
