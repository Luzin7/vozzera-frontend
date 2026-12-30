export type ThemeId =
  "vozzera" | "meia-noite" | "nevoa" | "claro" | "brasa" | "synthwave" | "floresta";

export type ThemeMode = "dark" | "light";
export type AccentPresetId = "neutro" | "violeta" | "rosa" | "azul" | "menta" | "verde";
export type AccentStrength = "suave" | "padrao" | "forte";
export type AccentHex = `#${string}`;
export type AccentSelection = "tema" | AccentPresetId | AccentHex;

export type AccentTokens = {
  brand: string;
  soft: string;
  ink: string;
};

export type AccentPreset = AccentTokens & {
  id: AccentPresetId;
  label: string;
};

export type AccentStrengthOption = {
  id: AccentStrength;
  label: string;
};

export type ThemeSurface = {
  mode: ThemeMode;
  worst: string;
  softBase: string;
  softMix: number;
};

export type AccentRuntime = {
  THEME_IDS: readonly ThemeId[];
  THEME_BRANDS: Readonly<Record<ThemeId, AccentTokens>>;
  THEME_SURFACES: Readonly<Record<ThemeId, ThemeSurface>>;
  ACCENT_PRESETS: readonly AccentPreset[];
  ACCENT_STRENGTHS: readonly AccentStrengthOption[];
  parseAccent: (raw: string | null | undefined) => AccentSelection;
  parseStrength: (raw: string | null | undefined) => AccentStrength;
  normalizeHex: (raw: string | null | undefined) => AccentHex | null;
  resolveAccent: (
    theme: ThemeId,
    accent: AccentSelection,
    strength: AccentStrength,
  ) => AccentTokens;
  contrastRatio: (first: string, second: string) => number;
};

function createAccentRuntime(): AccentRuntime {
  type Rgb = [number, number, number];
  type Hsl = [number, number, number];

  const THEME_IDS: ThemeId[] = [
    "vozzera",
    "meia-noite",
    "nevoa",
    "claro",
    "brasa",
    "synthwave",
    "floresta",
  ];

  const THEME_BRANDS: Record<ThemeId, AccentTokens> = {
    vozzera: { brand: "#dce3ec", soft: "#1d2128", ink: "#0b0f14" },
    "meia-noite": { brand: "#dce3ec", soft: "#1c2026", ink: "#0b0f14" },
    nevoa: { brand: "#7cc8f2", soft: "#16303f", ink: "#05161f" },
    claro: { brand: "#3d444d", soft: "#e2e6eb", ink: "#ffffff" },
    brasa: { brand: "#f5a623", soft: "#33220f", ink: "#190e01" },
    synthwave: { brand: "#ff6ac1", soft: "#3a1838", ink: "#22061a" },
    floresta: { brand: "#4fd1b5", soft: "#123128", ink: "#04231d" },
  };

  const THEME_SURFACES: Record<ThemeId, ThemeSurface> = {
    vozzera: { mode: "dark", worst: "#0a0a0b", softBase: "#0e0e10", softMix: 0.18 },
    "meia-noite": { mode: "dark", worst: "#000000", softBase: "#050607", softMix: 0.18 },
    nevoa: { mode: "dark", worst: "#0d1219", softBase: "#0f1620", softMix: 0.18 },
    claro: { mode: "light", worst: "#dde4ec", softBase: "#ffffff", softMix: 0.18 },
    brasa: { mode: "dark", worst: "#0d0907", softBase: "#120c09", softMix: 0.18 },
    synthwave: { mode: "dark", worst: "#0d0718", softBase: "#100822", softMix: 0.18 },
    floresta: { mode: "dark", worst: "#060d0a", softBase: "#08110d", softMix: 0.18 },
  };

  const ACCENT_PRESETS: AccentPreset[] = [
    { id: "neutro", label: "Neutro", brand: "#dce3ec", soft: "#1d2128", ink: "#0b0f14" },
    { id: "violeta", label: "Violeta", brand: "#9b8cff", soft: "#1c1740", ink: "#150c3d" },
    { id: "rosa", label: "Rosa", brand: "#f07ab0", soft: "#361426", ink: "#3a0c22" },
    { id: "azul", label: "Azul", brand: "#6cc4f0", soft: "#122633", ink: "#05161f" },
    { id: "menta", label: "Menta", brand: "#4fd1b5", soft: "#0c2a25", ink: "#04231d" },
    { id: "verde", label: "Verde", brand: "#7fd36b", soft: "#132b10", ink: "#0c2a08" },
  ];

  const ACCENT_STRENGTHS: AccentStrengthOption[] = [
    { id: "suave", label: "Suave" },
    { id: "padrao", label: "Padrão" },
    { id: "forte", label: "Forte" },
  ];

  const NEUTRAL_DARK: AccentTokens = { brand: "#dce3ec", soft: "#1d2128", ink: "#0b0f14" };
  const NEUTRAL_LIGHT: AccentTokens = { brand: "#3d444d", soft: "#e2e6eb", ink: "#ffffff" };
  const MIN_CONTRAST = 4.5;

  function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  function toHex(value: number): string {
    const rounded = Math.round(clamp(value, 0, 255));
    return (rounded < 16 ? "0" : "") + rounded.toString(16);
  }

  function rgbToHex(rgb: Rgb): string {
    return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
  }

  function hexToRgb(hex: string): Rgb {
    const value = Number.parseInt(hex.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }

  function channelLuminance(channel: number): number {
    const unit = channel / 255;
    return unit <= 0.04045 ? unit / 12.92 : Math.pow((unit + 0.055) / 1.055, 2.4);
  }

  function luminance(hex: string): number {
    const rgb = hexToRgb(hex);
    return (
      0.2126 * channelLuminance(rgb[0]) +
      0.7152 * channelLuminance(rgb[1]) +
      0.0722 * channelLuminance(rgb[2])
    );
  }

  function contrastRatio(first: string, second: string): number {
    const firstLuminance = luminance(first);
    const secondLuminance = luminance(second);
    return (
      (Math.max(firstLuminance, secondLuminance) + 0.05) /
      (Math.min(firstLuminance, secondLuminance) + 0.05)
    );
  }

  function rgbToHsl(rgb: Rgb): Hsl {
    const red = rgb[0] / 255;
    const green = rgb[1] / 255;
    const blue = rgb[2] / 255;
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const light = (max + min) / 2;
    if (max === min) return [0, 0, light];
    const delta = max - min;
    const saturation = light > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    let hue = 0;
    if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    return [hue * 60, saturation, light];
  }

  function hueToChannel(value: number, min: number, max: number): number {
    const hue = ((value % 1) + 1) % 1;
    if (hue * 6 < 1) return min + (max - min) * hue * 6;
    if (hue * 2 < 1) return max;
    if (hue * 3 < 2) return min + (max - min) * (2 / 3 - hue) * 6;
    return min;
  }

  function hslToRgb(hsl: Hsl): Rgb {
    const hue = (((hsl[0] % 360) + 360) % 360) / 360;
    const saturation = clamp(hsl[1], 0, 1);
    const light = clamp(hsl[2], 0, 1);
    if (saturation === 0) {
      const gray = light * 255;
      return [gray, gray, gray];
    }
    const max = light <= 0.5 ? light * (1 + saturation) : light + saturation - light * saturation;
    const min = 2 * light - max;
    return [
      hueToChannel(hue + 1 / 3, min, max) * 255,
      hueToChannel(hue, min, max) * 255,
      hueToChannel(hue - 1 / 3, min, max) * 255,
    ];
  }

  function mixRgb(from: Rgb, to: Rgb, weight: number): Rgb {
    return [
      from[0] + (to[0] - from[0]) * weight,
      from[1] + (to[1] - from[1]) * weight,
      from[2] + (to[2] - from[2]) * weight,
    ];
  }

  function copyTokens(tokens: AccentTokens): AccentTokens {
    return { brand: tokens.brand, soft: tokens.soft, ink: tokens.ink };
  }

  function normalizeHex(raw: string | null | undefined): AccentHex | null {
    if (typeof raw !== "string") return null;
    const value = raw.trim().toLowerCase();
    return /^#[0-9a-f]{6}$/.test(value) ? (value as AccentHex) : null;
  }

  function parseAccent(raw: string | null | undefined): AccentSelection {
    if (typeof raw !== "string") return "tema";
    const value = raw.trim().toLowerCase();
    if (value === "tema") return "tema";
    const preset = ACCENT_PRESETS.find((item) => item.id === value);
    if (preset !== undefined) return preset.id;
    return normalizeHex(value) ?? "tema";
  }

  function parseStrength(raw: string | null | undefined): AccentStrength {
    if (raw === "suave" || raw === "forte" || raw === "padrao") return raw;
    return "padrao";
  }

  function findPreset(id: string): AccentPreset | null {
    return ACCENT_PRESETS.find((preset) => preset.id === id) ?? null;
  }

  function themeBrand(theme: string): AccentTokens {
    const key: ThemeId = Object.prototype.hasOwnProperty.call(THEME_BRANDS, theme)
      ? (theme as ThemeId)
      : "vozzera";
    return THEME_BRANDS[key];
  }

  function themeSurface(theme: string): ThemeSurface {
    const key: ThemeId = Object.prototype.hasOwnProperty.call(THEME_SURFACES, theme)
      ? (theme as ThemeId)
      : "vozzera";
    return THEME_SURFACES[key];
  }

  function pickInk(brand: string): string {
    const hsl = rgbToHsl(hexToRgb(brand));
    const darkInk = rgbToHex(hslToRgb([hsl[0], clamp(hsl[1] * 0.75, 0.25, 0.75), 0.07]));
    return contrastRatio(darkInk, brand) >= contrastRatio("#ffffff", brand) ? darkInk : "#ffffff";
  }

  function deriveAccent(
    baseHex: string,
    strength: AccentStrength,
    surface: ThemeSurface,
  ): AccentTokens | null {
    const hsl = rgbToHsl(hexToRgb(baseHex));
    const hue = hsl[0];
    let saturation = hsl[1];
    let light = hsl[2];
    if (strength === "suave") saturation *= 0.7;
    if (strength === "forte") {
      if (saturation > 0) saturation += (1 - saturation) * 0.4;
      light = surface.mode === "dark" ? light + (1 - light) * 0.2 : light * 0.94;
    }
    const direction = surface.mode === "dark" ? 1 : -1;
    const softBase = hexToRgb(surface.softBase);
    for (let step = 0; step < 80; step += 1) {
      const candidate = hslToRgb([hue, saturation, light + direction * step * 0.015]);
      const brand = rgbToHex(candidate);
      const ink = pickInk(brand);
      const soft = rgbToHex(mixRgb(softBase, candidate, surface.softMix));
      const readable =
        contrastRatio(ink, brand) >= MIN_CONTRAST &&
        contrastRatio(brand, soft) >= MIN_CONTRAST &&
        contrastRatio(brand, surface.worst) >= MIN_CONTRAST;
      if (readable) return { brand, soft, ink };
    }
    return null;
  }

  function resolveAccent(
    theme: ThemeId,
    accent: AccentSelection,
    strength: AccentStrength,
  ): AccentTokens {
    const fallback = themeBrand(theme);
    const surface = themeSurface(theme);
    if (accent === "tema") return copyTokens(fallback);
    if (accent === "neutro") {
      return copyTokens(surface.mode === "light" ? NEUTRAL_LIGHT : NEUTRAL_DARK);
    }
    const preset = findPreset(accent);
    if (preset !== null && strength === "padrao" && surface.mode === "dark") {
      return { brand: preset.brand, soft: preset.soft, ink: preset.ink };
    }
    const base = preset !== null ? preset.brand : normalizeHex(accent);
    if (base === null) return copyTokens(fallback);
    return deriveAccent(base, strength, surface) ?? copyTokens(fallback);
  }

  return {
    THEME_IDS,
    THEME_BRANDS,
    THEME_SURFACES,
    ACCENT_PRESETS,
    ACCENT_STRENGTHS,
    parseAccent,
    parseStrength,
    normalizeHex,
    resolveAccent,
    contrastRatio,
  };
}

const runtime = createAccentRuntime();

export const THEME_IDS: readonly ThemeId[] = runtime.THEME_IDS;
export const THEME_BRANDS: Readonly<Record<ThemeId, AccentTokens>> = runtime.THEME_BRANDS;
export const THEME_SURFACES: Readonly<Record<ThemeId, ThemeSurface>> = runtime.THEME_SURFACES;
export const ACCENT_PRESETS: readonly AccentPreset[] = runtime.ACCENT_PRESETS;
export const ACCENT_STRENGTHS: readonly AccentStrengthOption[] = runtime.ACCENT_STRENGTHS;

export const DEFAULT_ACCENT: AccentSelection = "tema";
export const DEFAULT_STRENGTH: AccentStrength = "padrao";

export const parseAccent = runtime.parseAccent;
export const parseStrength = runtime.parseStrength;
export const normalizeHex = runtime.normalizeHex;
export const resolveAccent = runtime.resolveAccent;
export const contrastRatio = runtime.contrastRatio;

export const ACCENT_RUNTIME_SOURCE = createAccentRuntime.toString();
