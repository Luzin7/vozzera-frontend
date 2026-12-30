import { Check } from "lucide-react";

import { THEMES, setTheme, useTheme } from "@/lib/vozzera/theme";

function ThemePreview({ id }: Readonly<{ id: string }>) {
  return (
    <span
      data-theme={id}
      aria-hidden="true"
      className="flex h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-ink3/20 bg-desk"
    >
      <span className="flex w-1/3 flex-col gap-1.5 bg-console p-1.5">
        <span className="h-1.5 w-full rounded-full bg-raised" />
        <span className="h-1.5 w-2/3 rounded-full bg-hover" />
        <span className="h-1.5 w-3/4 rounded-full bg-raised" />
      </span>
      <span className="flex flex-1 flex-col gap-1.5 bg-stage p-1.5">
        <span className="h-1.5 w-1/2 rounded-full bg-ink3" />
        <span className="h-2 w-4/5 rounded-full bg-panel" />
        <span className="mt-auto h-2.5 w-7 rounded-full bg-brand" />
      </span>
    </span>
  );
}

export function AppearanceSettings() {
  const theme = useTheme();

  return (
    <div className="space-y-3">
      <p id="theme-heading" className="text-sm font-medium text-foreground">
        Tema
      </p>
      <div role="group" aria-labelledby="theme-heading" className="grid gap-2 sm:grid-cols-2">
        {THEMES.map((option) => {
          const selected = theme === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setTheme(option.id)}
              className={`flex items-center gap-3 rounded-[14px] border p-2 text-left text-sm transition-colors ${
                selected
                  ? "border-brand bg-raised font-medium text-ink1"
                  : "border-transparent bg-console text-ink2 hover:bg-hover hover:text-ink1"
              }`}
            >
              <ThemePreview id={option.id} />
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              {selected && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-brand" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
