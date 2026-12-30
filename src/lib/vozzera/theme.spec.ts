// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_THEME,
  THEMES,
  THEME_BOOT_SCRIPT,
  THEME_STORAGE_KEY,
  applyTheme,
  getTheme,
  readTheme,
  setTheme,
  themeMode,
  writeTheme,
} from "@/lib/vozzera/theme";

const storage = () => localStorage;

function runBootScript() {
  new Function(THEME_BOOT_SCRIPT)();
}

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.head.innerHTML = "";
});

describe("theme storage", () => {
  it("falls back to the Vozzera theme when nothing is stored", () => {
    expect(readTheme(storage())).toBe(DEFAULT_THEME);
    expect(readTheme(null)).toBe(DEFAULT_THEME);
  });

  it("reads a stored theme", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "nevoa");
    expect(readTheme(storage())).toBe("nevoa");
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
});

describe("applying a theme", () => {
  it("sets data-theme and persists the chosen theme", () => {
    setTheme("meia-noite");
    expect(document.documentElement.getAttribute("data-theme")).toBe("meia-noite");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("meia-noite");
    expect(getTheme()).toBe("meia-noite");
  });

  it("updates the theme-color meta to the theme colour", () => {
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.append(meta);

    setTheme("claro");

    expect(meta.getAttribute("content")).toBe("#f6f8fb");
  });

  it("maps each theme to its colour mode", () => {
    expect(THEMES.map((theme) => theme.id)).toEqual(["vozzera", "meia-noite", "nevoa", "claro"]);
    expect(themeMode("claro")).toBe("light");
    expect(themeMode("vozzera")).toBe("dark");
  });

  it("ignores applying a theme without a document", () => {
    expect(() => applyTheme(null, "claro")).not.toThrow();
  });
});

describe("theme boot script", () => {
  const addThemeColorMeta = (content: string) => {
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("content", content);
    document.head.append(meta);
    return meta;
  };

  it("applies the saved theme and its theme color before the app loads", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "nevoa");
    document.documentElement.removeAttribute("data-theme");
    const meta = addThemeColorMeta("#12171d");

    runBootScript();

    expect(document.documentElement.getAttribute("data-theme")).toBe("nevoa");
    expect(meta.getAttribute("content")).toBe("#141b25");
  });

  it("applies the light theme color before paint so claro does not flash dark chrome", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "claro");
    const meta = addThemeColorMeta("#12171d");

    runBootScript();

    expect(document.documentElement.getAttribute("data-theme")).toBe("claro");
    expect(meta.getAttribute("content")).toBe("#f6f8fb");
  });

  it("applies the default theme and color when there is no saved theme", () => {
    const meta = addThemeColorMeta("#f6f8fb");

    runBootScript();

    expect(document.documentElement.getAttribute("data-theme")).toBe("vozzera");
    expect(meta.getAttribute("content")).toBe("#12171d");
  });

  it("falls back to the default for an invalid saved theme", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "neon");
    const meta = addThemeColorMeta("#f6f8fb");

    runBootScript();

    expect(document.documentElement.getAttribute("data-theme")).toBe("vozzera");
    expect(meta.getAttribute("content")).toBe("#12171d");
  });

  it("creates the theme-color meta when the head has none", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "meia-noite");

    runBootScript();

    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe(
      "#0a0c0f",
    );
  });
});
