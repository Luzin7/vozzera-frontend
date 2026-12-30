import { useEffect, useSyncExternalStore } from "react";

import {
  ACCENT_RUNTIME_SOURCE,
  DEFAULT_ACCENT,
  DEFAULT_STRENGTH,
  parseAccent,
  parseStrength,
  resolveAccent,
  type AccentSelection,
  type AccentStrength,
  type AccentTokens,
  type ThemeId,
  type ThemeMode,
} from "@/lib/vozzera/accent";

export type { ThemeId, ThemeMode } from "@/lib/vozzera/accent";

export const THEME_STORAGE_KEY = "vozzera:theme";
export const ACCENT_STORAGE_KEY = "vozzera:accent";
export const ACCENT_STRENGTH_STORAGE_KEY = "vozzera:accent-strength";

export const THEMES = [
  { id: "vozzera", label: "Vozzera", hint: "Padrão", themeColor: "#161618", mode: "dark" },
  { id: "meia-noite", label: "Meia-noite", themeColor: "#0a0c0f", mode: "dark" },
  { id: "nevoa", label: "Névoa", hint: "Frio", themeColor: "#141b25", mode: "dark" },
  { id: "claro", label: "Claro", themeColor: "#f6f8fb", mode: "light" },
  { id: "brasa", label: "Brasa", hint: "Quente", themeColor: "#1e1613", mode: "dark" },
  { id: "synthwave", label: "Synthwave", themeColor: "#201338", mode: "dark" },
  { id: "floresta", label: "Floresta", themeColor: "#13231d", mode: "dark" },
] as const;

export type ThemeOption = (typeof THEMES)[number];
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

export function readAccent(storage: ThemeStorage | null): AccentSelection {
  if (storage === null) return DEFAULT_ACCENT;
  return parseAccent(storage.getItem(ACCENT_STORAGE_KEY));
}

export function writeAccent(storage: ThemeStorage | null, accent: AccentSelection): void {
  storage?.setItem(ACCENT_STORAGE_KEY, accent);
}

export function readAccentStrength(storage: ThemeStorage | null): AccentStrength {
  if (storage === null) return DEFAULT_STRENGTH;
  return parseStrength(storage.getItem(ACCENT_STRENGTH_STORAGE_KEY));
}

export function writeAccentStrength(storage: ThemeStorage | null, strength: AccentStrength): void {
  storage?.setItem(ACCENT_STRENGTH_STORAGE_KEY, strength);
}

export function applyAppearance(
  doc: Document | null,
  theme: ThemeId,
  accent: AccentSelection,
  strength: AccentStrength,
): void {
  if (doc === null) return;
  const root = doc.documentElement;
  root.setAttribute("data-theme", theme);
  const tokens: AccentTokens = resolveAccent(theme, accent, strength);
  root.style.setProperty("--brand", tokens.brand);
  root.style.setProperty("--brand-soft", tokens.soft);
  root.style.setProperty("--brand-ink", tokens.ink);
  const meta = doc.querySelector('meta[name="theme-color"]');
  meta?.setAttribute("content", themeOption(theme).themeColor);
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

export function getAccent(): AccentSelection {
  return readAccent(browserStorage());
}

export function getAccentStrength(): AccentStrength {
  return readAccentStrength(browserStorage());
}

function applyStoredAppearance(): void {
  applyAppearance(browserDocument(), getTheme(), getAccent(), getAccentStrength());
}

function notifyListeners(): void {
  for (const listener of listeners) listener();
}

export function setTheme(id: ThemeId): void {
  writeTheme(browserStorage(), id);
  applyStoredAppearance();
  notifyListeners();
}

export function setAccent(accent: AccentSelection): void {
  writeAccent(browserStorage(), accent);
  applyStoredAppearance();
  notifyListeners();
}

export function setAccentStrength(strength: AccentStrength): void {
  writeAccentStrength(browserStorage(), strength);
  applyStoredAppearance();
  notifyListeners();
}

export function resetAccent(): void {
  const storage = browserStorage();
  writeAccent(storage, DEFAULT_ACCENT);
  writeAccentStrength(storage, DEFAULT_STRENGTH);
  applyStoredAppearance();
  notifyListeners();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function useAppearanceValue<T>(read: () => T, fallback: T): T {
  const value = useSyncExternalStore(subscribe, read, () => fallback);
  useEffect(() => {
    applyStoredAppearance();
  }, [value]);
  return value;
}

export function useTheme(): ThemeId {
  return useAppearanceValue(getTheme, DEFAULT_THEME);
}

export function useAccent(): AccentSelection {
  return useAppearanceValue(getAccent, DEFAULT_ACCENT);
}

export function useAccentStrength(): AccentStrength {
  return useAppearanceValue(getAccentStrength, DEFAULT_STRENGTH);
}

export function themeMode(id: ThemeId): ThemeMode {
  return themeOption(id).mode;
}

const THEME_META: Record<ThemeId, { themeColor: string }> = Object.fromEntries(
  THEMES.map((theme) => [theme.id, { themeColor: theme.themeColor }]),
) as Record<ThemeId, { themeColor: string }>;

export const THEME_BOOT_SCRIPT = `(function(){try{var runtime=(${ACCENT_RUNTIME_SOURCE})();var ids=${JSON.stringify(THEME_IDS)};var meta=${JSON.stringify(THEME_META)};var storedTheme=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var theme=ids.indexOf(storedTheme)>=0?storedTheme:${JSON.stringify(DEFAULT_THEME)};var accent=runtime.parseAccent(localStorage.getItem(${JSON.stringify(ACCENT_STORAGE_KEY)}));var strength=runtime.parseStrength(localStorage.getItem(${JSON.stringify(ACCENT_STRENGTH_STORAGE_KEY)}));var tokens=runtime.resolveAccent(theme,accent,strength);var root=document.documentElement;root.setAttribute("data-theme",theme);root.style.setProperty("--brand",tokens.brand);root.style.setProperty("--brand-soft",tokens.soft);root.style.setProperty("--brand-ink",tokens.ink);var tag=document.querySelector('meta[name="theme-color"]');if(!tag){tag=document.createElement("meta");tag.setAttribute("name","theme-color");document.head.appendChild(tag);}tag.setAttribute("content",meta[theme].themeColor);}catch(error){}})();`;
