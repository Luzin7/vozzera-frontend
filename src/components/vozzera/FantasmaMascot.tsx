import { cn } from "@/lib/utils";

export type FantasmaVariant =
  | "oi"
  | "falando"
  | "ouvindo"
  | "mutado"
  | "ausente"
  | "caiu"
  | "procurando"
  | "festa"
  | "glifo"
  | "uma-cor";

export const FANTASMA_VARIANTS: readonly FantasmaVariant[] = [
  "oi",
  "falando",
  "ouvindo",
  "mutado",
  "ausente",
  "caiu",
  "procurando",
  "festa",
  "glifo",
  "uma-cor",
] as const;

const COMPACT_MARKS = new Set<FantasmaVariant>(["glifo", "uma-cor"]);

const VARIANT_LABELS: Record<FantasmaVariant, string> = {
  oi: "Fantasminha acenando",
  falando: "Fantasminha falando",
  ouvindo: "Fantasminha ouvindo",
  mutado: "Fantasminha mutado",
  ausente: "Fantasminha ausente",
  caiu: "Fantasminha desconectado",
  procurando: "Fantasminha procurando",
  festa: "Fantasminha comemorando",
  glifo: "Vozzera",
  "uma-cor": "Vozzera",
};

type Props = {
  variant: FantasmaVariant;
  size?: number;
  label?: string | undefined;
  tile?: boolean;
  className?: string | undefined;
};

export function FantasmaMascot({
  variant,
  size = 48,
  label,
  tile = false,
  className,
}: Readonly<Props>) {
  const isCompact = COMPACT_MARKS.has(variant);
  const width = size;
  const height = isCompact ? Math.round((size * 172) / 140) : size;
  const decorative = label === undefined;
  const image = (
    <img
      src={`/mascot/fantasma-${variant}.svg`}
      alt={decorative ? "" : label || VARIANT_LABELS[variant]}
      aria-hidden={decorative ? true : undefined}
      width={width}
      height={height}
      decoding="async"
      draggable={false}
      data-fantasma={variant}
      className={cn(
        "block shrink-0 select-none object-contain",
        isCompact ? "aspect-[140/172]" : "aspect-square",
        !tile && className,
      )}
    />
  );

  if (!tile) return image;

  return (
    <span
      data-fantasma-tile=""
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[10px] bg-raised p-1.5 shadow-sheen",
        className,
      )}
    >
      {image}
    </span>
  );
}
