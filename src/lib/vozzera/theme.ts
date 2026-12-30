import { useEffect, useSyncExternalStore } from "react";

export const THEME_STORAGE_KEY = "vozzera:theme";

export const THEMES = [
  { id: "vozzera", label: "Vozzera (padrão)", themeColor: "#12171d", mode: "dark" },
  { id: "meia-noite", label: "Meia-noite", themeColor: "#0a0c0f", mode: "dark" },
  { id: "nevoa", label: "Névoa", themeColor: "#141b25", mode: "dark" },
  { id: "claro", label: "Claro", themeColor: "#f6f8fb", mode: "light" },
] as const;

export type ThemeOption = (typeof THEMES)[number];
export type ThemeId = ThemeOption["id"];
export type ThemeMode = ThemeOption["mode"];
export type ThemeStorage = Pick<Storage, "getItem" | "setItem">;

export const DEFAULT_THEME: ThemeId = "vozzera";

const THEME_IDS: readonly string[] = THEMES.map(({ id }) => id);
const listeners = new Set<() => void>();

function isThemeId(value: string | null): value is ThemeId {
  return value !== null && THEME_IDS.includes(value);
}

function themeOption(id: ThemeId): ThemeOption {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}

export function readTheme(storage: ThemeStorage | null): ThemeId {
  if (storage === null) return DEFAULT_THEME;
  const stored = storage.getItem(THEME_STORAGE_KEY);
  return isThemeId(stored) ? stored : DEFAULT_THEME;
}

export function writeTheme(storage: ThemeStorage | null, id: ThemeId): void {
  storage?.setItem(THEME_STORAGE_KEY, id);
}

export function applyTheme(doc: Document | null, id: ThemeId): void {
  if (doc === null) return;
  doc.documentElement.setAttribute("data-theme", id);
  const meta = doc.querySelector('meta[name="theme-color"]');
  meta?.setAttribute("content", themeOption(id).themeColor);
}

function browserStorage(): ThemeStorage | null {
  return typeof localStorage === "undefined" ? null : localStorage;
}

function browserDocument(): Document | null {
  return typeof document === "undefined" ? null : document;
}

export function getTheme(): ThemeId {
  return readTheme(browserStorage());
}

export function setTheme(id: ThemeId): void {
  writeTheme(browserStorage(), id);
  applyTheme(browserDocument(), id);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme(): ThemeId {
  const theme = useSyncExternalStore(subscribe, getTheme, () => DEFAULT_THEME);
  useEffect(() => {
    applyTheme(browserDocument(), theme);
  }, [theme]);
  return theme;
}

export function themeMode(id: ThemeId): ThemeMode {
  return themeOption(id).mode;
}

const THEME_COLORS: Record<ThemeId, string> = Object.fromEntries(
  THEMES.map((theme) => [theme.id, theme.themeColor]),
) as Record<ThemeId, string>;

export const THEME_BOOT_SCRIPT = `(function(){try{var ids=${JSON.stringify(THEME_IDS)};var colors=${JSON.stringify(THEME_COLORS)};var stored=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var theme=ids.indexOf(stored)>=0?stored:${JSON.stringify(DEFAULT_THEME)};document.documentElement.setAttribute("data-theme",theme);var meta=document.querySelector('meta[name="theme-color"]');if(!meta){meta=document.createElement("meta");meta.setAttribute("name","theme-color");document.head.appendChild(meta);}meta.setAttribute("content",colors[theme]);}catch(error){}})();`;
