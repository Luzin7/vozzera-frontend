import { describe, expect, it } from "vitest";

import {
  ACCENT_PRESETS,
  ACCENT_STRENGTHS,
  ACCENT_RUNTIME_SOURCE,
  DEFAULT_ACCENT,
  DEFAULT_STRENGTH,
  THEME_BRANDS,
  THEME_IDS,
  THEME_SURFACES,
  contrastRatio,
  normalizeHex,
  parseAccent,
  parseStrength,
  resolveAccent,
  type AccentSelection,
  type AccentStrength,
  type ThemeId,
} from "@/lib/vozzera/accent";

const STRENGTHS: readonly AccentStrength[] = ["suave", "padrao", "forte"];
const DARK_THEMES = THEME_IDS.filter((theme) => THEME_SURFACES[theme].mode === "dark");
const CUSTOM_COLORS: AccentSelection[] = [
  "#c0508a",
  "#1a3a8a",
  "#e8b923",
  "#7a7a7a",
  "#000000",
  "#ffffff",
  "#123456",
  "#ff2d2d",
  "#00ff00",
  "#ff00ff",
  "#808080",
  "#4a90d9",
];
type AccentTuple = [brand: string, soft: string, ink: string];
const NEUTRAL_DARK: AccentTuple = ["#dce3ec", "#1d2128", "#0b0f14"];
const NEUTRAL_LIGHT: AccentTuple = ["#3d444d", "#e2e6eb", "#ffffff"];
const MIN_TEXT_CONTRAST = 4.5;

function expectAccent(
  theme: ThemeId,
  accent: AccentSelection,
  strength: AccentStrength,
  [brand, soft, ink]: AccentTuple,
) {
  expect(resolveAccent(theme, accent, strength)).toEqual({ brand, soft, ink });
}

function channelSpread(hex: string): number {
  const channels = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
  const values = channels.filter((value) => !Number.isNaN(value));
  return Math.max(...values) - Math.min(...values);
}

function isReadable(theme: ThemeId, accent: AccentSelection, strength: AccentStrength): boolean {
  const tokens = resolveAccent(theme, accent, strength);
  const worstSurface = THEME_SURFACES[theme].worst;
  return (
    contrastRatio(tokens.ink, tokens.brand) >= MIN_TEXT_CONTRAST &&
    contrastRatio(tokens.brand, tokens.soft) >= MIN_TEXT_CONTRAST &&
    contrastRatio(tokens.brand, worstSurface) >= MIN_TEXT_CONTRAST
  );
}

describe("accent presets and strengths", () => {
  it("exposes the documented presets", () => {
    expect(
      ACCENT_PRESETS.map(({ id, label, brand, soft, ink }) => [id, label, brand, soft, ink]),
    ).toEqual([
      ["neutro", "Neutro", "#dce3ec", "#1d2128", "#0b0f14"],
      ["violeta", "Violeta", "#9b8cff", "#1c1740", "#150c3d"],
      ["rosa", "Rosa", "#f07ab0", "#361426", "#3a0c22"],
      ["azul", "Azul", "#6cc4f0", "#122633", "#05161f"],
      ["menta", "Menta", "#4fd1b5", "#0c2a25", "#04231d"],
      ["verde", "Verde", "#7fd36b", "#132b10", "#0c2a08"],
    ]);
  });

  it("exposes the documented strengths", () => {
    expect(ACCENT_STRENGTHS).toEqual([
      { id: "suave", label: "Suave" },
      { id: "padrao", label: "Padrão" },
      { id: "forte", label: "Forte" },
    ]);
    expect(DEFAULT_ACCENT).toBe("tema");
    expect(DEFAULT_STRENGTH).toBe("padrao");
  });

  it("lists all seven themes", () => {
    expect(THEME_IDS).toEqual([
      "vozzera",
      "meia-noite",
      "nevoa",
      "claro",
      "brasa",
      "synthwave",
      "floresta",
    ]);
  });
});

describe("accent parsing", () => {
  it("normalizes accent selections and falls back to the theme default", () => {
    expect(parseAccent("VIOLETA")).toBe("violeta");
    expect(parseAccent(" #C0508A ")).toBe("#c0508a");
    expect(parseAccent("tema")).toBe("tema");
    for (const raw of [null, undefined, "", "sepia", "#fff", "#12345g", "#c0508a00"]) {
      expect(parseAccent(raw)).toBe("tema");
    }
  });

  it("normalizes custom hex colors", () => {
    expect(normalizeHex("#C0508A")).toBe("#c0508a");
    expect(normalizeHex("#fff")).toBeNull();
    expect(normalizeHex(null)).toBeNull();
  });

  it("falls back to the default strength", () => {
    expect(parseStrength("suave")).toBe("suave");
    expect(parseStrength("forte")).toBe("forte");
    expect(parseStrength("padrao")).toBe("padrao");
    for (const raw of [null, undefined, "", "extremo", "2"]) {
      expect(parseStrength(raw)).toBe("padrao");
    }
  });
});

describe("theme default accents", () => {
  it.each(THEME_IDS)("keeps the %s theme brand readable on its surfaces", (theme) => {
    expect(isReadable(theme, "tema", "padrao")).toBe(true);
    const tokens = THEME_BRANDS[theme];
    expect(contrastRatio(tokens.ink, tokens.brand)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrastRatio(tokens.brand, tokens.soft)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  it.each(STRENGTHS)("ignores intensity %s when the accent comes from the theme", (strength) => {
    for (const theme of THEME_IDS) {
      expect(resolveAccent(theme, "tema", strength)).toEqual(THEME_BRANDS[theme]);
    }
  });

  it("uses readable default brands for the new themes", () => {
    expect(THEME_BRANDS.brasa).toEqual({ brand: "#f5a623", soft: "#33220f", ink: "#190e01" });
    expect(THEME_BRANDS.synthwave).toEqual({ brand: "#ff6ac1", soft: "#3a1838", ink: "#22061a" });
    expect(THEME_BRANDS.floresta).toEqual({ brand: "#4fd1b5", soft: "#123128", ink: "#04231d" });
  });
});

describe("accent overrides", () => {
  it.each(DARK_THEMES)("returns curated preset triples on %s at default strength", (theme) => {
    for (const preset of ACCENT_PRESETS) {
      expectAccent(theme, preset.id, "padrao", [preset.brand, preset.soft, preset.ink]);
    }
  });

  it("keeps the neutral override neutral on every theme and strength", () => {
    for (const theme of THEME_IDS) {
      const expected = THEME_SURFACES[theme].mode === "light" ? NEUTRAL_LIGHT : NEUTRAL_DARK;
      for (const strength of STRENGTHS) {
        expectAccent(theme, "neutro", strength, expected);
      }
    }
  });

  it("derives readable tokens for presets, custom colors, themes and strengths", () => {
    const accents: AccentSelection[] = [
      ...ACCENT_PRESETS.map((preset) => preset.id),
      ...CUSTOM_COLORS,
    ];
    for (const theme of THEME_IDS) {
      for (const accent of accents) {
        for (const strength of STRENGTHS) {
          expect(isReadable(theme, accent, strength), `${theme} ${accent} ${strength}`).toBe(true);
        }
      }
    }
  });

  it("darkens accents on the light theme and keeps white ink", () => {
    const violetDerived = resolveAccent("claro", "violeta", "padrao");
    expectAccent("claro", "violeta", "padrao", ["#5238ff", "#e0dbff", "#ffffff"]);
    expect(contrastRatio(violetDerived.brand, "#dde4ec")).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expectAccent("claro", "rosa", "padrao", ["#bc1561", "#f3d5e3", "#ffffff"]);
  });

  it("derives preset accents at soft and strong intensities", () => {
    expectAccent("vozzera", "violeta", "suave", ["#a89dee", "#2a2838", "#0b081b"]);
    expectAccent("vozzera", "violeta", "forte", ["#afa3ff", "#2b293b", "#08041f"]);
    expectAccent("claro", "violeta", "suave", ["#5c49df", "#e2def9", "#ffffff"]);
  });

  it("derives custom colors at every strength", () => {
    expectAccent("vozzera", "#c0508a", "suave", ["#bc7a9c", "#2d2129", "#160d12"]);
    expectAccent("vozzera", "#c0508a", "padrao", ["#ca6c9d", "#301f29", "#180c12"]);
    expectAccent("vozzera", "#c0508a", "forte", ["#e15fa2", "#341d2a", "#1b0912"]);
    expectAccent("claro", "#c0508a", "padrao", ["#a63c73", "#efdce6", "#ffffff"]);
  });

  it("lowers chroma when soft and raises it when strong", () => {
    for (const theme of ["vozzera", "claro"] as const) {
      const soft = resolveAccent(theme, "#c0508a", "suave").brand;
      const standard = resolveAccent(theme, "#c0508a", "padrao").brand;
      const strong = resolveAccent(theme, "#c0508a", "forte").brand;
      expect(channelSpread(soft)).toBeLessThan(channelSpread(standard));
      expect(channelSpread(strong)).toBeGreaterThan(channelSpread(standard));
    }
  });

  it("falls back to the theme brand for an unknown accent", () => {
    expectAccent("vozzera", "sepia" as AccentSelection, "padrao", [
      THEME_BRANDS.vozzera.brand,
      THEME_BRANDS.vozzera.soft,
      THEME_BRANDS.vozzera.ink,
    ]);
  });

  it("computes WCAG contrast ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });

  it("embeds a self-contained runtime for the boot script", () => {
    const booted = new Function(`return (${ACCENT_RUNTIME_SOURCE})();`);
    expect(() => booted()).not.toThrow();
    expect(ACCENT_RUNTIME_SOURCE).not.toContain("import");
  });
});
