import { Check } from "lucide-react";
import type { CSSProperties } from "react";

import {
  ACCENT_PRESETS,
  ACCENT_STRENGTHS,
  normalizeHex,
  resolveAccent,
  type AccentSelection,
  type AccentStrength,
  type AccentTokens,
  type ThemeId,
} from "@/lib/vozzera/accent";
import {
  THEMES,
  type ThemeOption,
  resetAccent,
  setAccent,
  setAccentStrength,
  setTheme,
  useAccent,
  useAccentStrength,
  useTheme,
} from "@/lib/vozzera/theme";

function tokenStyle(tokens: AccentTokens): CSSProperties {
  return {
    "--brand": tokens.brand,
    "--brand-soft": tokens.soft,
    "--brand-ink": tokens.ink,
  } as CSSProperties;
}

function chipClass(selected: boolean): string {
  return `inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ${
    selected
      ? "border-brand bg-raised font-medium text-ink1"
      : "border-transparent bg-console text-ink2 hover:bg-hover hover:text-ink1"
  }`;
}

function customColorValue(
  accent: AccentSelection,
  strength: AccentStrength,
  theme: ThemeId,
): string {
  if (accent.startsWith("#")) return accent;
  return resolveAccent(theme, accent, strength).brand;
}

function themeLabel(option: ThemeOption): string {
  return "hint" in option ? `${option.label} ${option.hint}` : option.label;
}

function ThemePreview({ id, tokens }: Readonly<{ id: ThemeId; tokens: AccentTokens }>) {
  return (
    <span
      data-theme={id}
      aria-hidden="true"
      style={tokenStyle(tokens)}
      className="flex h-11 w-16 shrink-0 overflow-hidden rounded-[calc(var(--radius-panel)-0.5rem)] border border-ink3/20 bg-desk"
    >
      <span className="flex w-1/3 flex-col gap-1 bg-console p-1">
        <span className="h-1 w-full rounded-full bg-raised" />
        <span className="h-1 w-2/3 rounded-full bg-hover" />
        <span className="h-1 w-3/4 rounded-full bg-raised" />
      </span>
      <span className="flex flex-1 flex-col gap-1 bg-stage p-1">
        <span className="h-1 w-1/2 rounded-full bg-ink3" />
        <span className="h-1.5 w-4/5 rounded-full bg-panel" />
        <span className="mt-auto h-2 w-6 rounded-full bg-brand" />
      </span>
    </span>
  );
}

export function AppearanceSettings() {
  const theme = useTheme();
  const accent = useAccent();
  const strength = useAccentStrength();
  const themeBrand = resolveAccent(theme, "tema", "padrao");
  const strengthEnabled = accent !== "tema";
  const isDefault = accent === "tema" && strength === "padrao";
  const customSelected = accent.startsWith("#");

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <p id="theme-heading" className="text-sm font-medium text-foreground">
          Tema
        </p>
        <fieldset
          aria-labelledby="theme-heading"
          className="m-0 grid min-w-0 gap-2 border-0 p-0 sm:grid-cols-2"
        >
          {THEMES.map((option) => {
            const selected = theme === option.id;
            const tokens = resolveAccent(option.id, accent, strength);
            return (
              <button
                key={option.id}
                type="button"
                aria-label={themeLabel(option)}
                aria-pressed={selected}
                onClick={() => setTheme(option.id)}
                className={`flex items-center gap-3 rounded-panel border p-2 text-left text-sm transition-colors ${
                  selected
                    ? "border-brand bg-raised text-ink1"
                    : "border-transparent bg-console text-ink2 hover:bg-hover hover:text-ink1"
                }`}
              >
                <ThemePreview id={option.id} tokens={tokens} />
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5">
                  <span className={`truncate ${selected ? "font-medium" : ""}`}>
                    {option.label}
                  </span>
                  {"hint" in option && <span className="text-xs text-ink3">{option.hint}</span>}
                </span>
                {selected && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-brand" />}
              </button>
            );
          })}
        </fieldset>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p id="accent-heading" className="text-sm font-medium text-foreground">
            Cor de destaque
          </p>
          <button
            type="button"
            onClick={resetAccent}
            disabled={isDefault}
            className="rounded-full px-2 py-1 text-xs text-ink2 transition-colors hover:bg-hover hover:text-ink1 disabled:pointer-events-none disabled:opacity-40"
          >
            Restaurar padrão
          </button>
        </div>
        <fieldset
          aria-labelledby="accent-heading"
          className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0"
        >
          <button
            type="button"
            aria-pressed={accent === "tema"}
            onClick={() => setAccent("tema")}
            className={chipClass(accent === "tema")}
          >
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-full ring-1 ring-inset ring-ink3/30"
              style={{ backgroundColor: themeBrand.brand }}
            />
            <span>Do tema</span>
          </button>
          {ACCENT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={accent === preset.id}
              onClick={() => setAccent(preset.id)}
              className={chipClass(accent === preset.id)}
            >
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 rounded-full ring-1 ring-inset ring-ink3/30"
                style={{ backgroundColor: preset.brand }}
              />
              {preset.label}
            </button>
          ))}
          <label className={chipClass(customSelected)}>
            <input
              type="color"
              aria-label="Outra cor"
              value={customColorValue(accent, strength, theme)}
              onChange={(event) => {
                const next = normalizeHex(event.target.value);
                if (next !== null) setAccent(next);
              }}
              className="h-4 w-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
            />
            <span>Outra cor</span>
          </label>
        </fieldset>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3">
        <p id="strength-heading" className="text-sm font-medium text-foreground">
          Intensidade
        </p>
        <fieldset
          aria-labelledby="strength-heading"
          className="m-0 inline-flex min-w-0 gap-1 rounded-full border-0 bg-console p-1"
        >
          {ACCENT_STRENGTHS.map((option) => {
            const selected = strength === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                disabled={!strengthEnabled}
                onClick={() => setAccentStrength(option.id)}
                className={`rounded-full px-3 py-1 text-xs transition-colors disabled:opacity-40 ${
                  selected ? "bg-raised font-medium text-ink1" : "text-ink2 hover:text-ink1"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </fieldset>
      </section>
    </div>
  );
}
