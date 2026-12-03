import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type PapoExpression = "neutral" | "happy" | "thinking" | "sad" | "listening";

type Props = {
  expression?: PapoExpression;
  size?: number;
  label?: string | undefined;
  className?: string | undefined;
};

const BODY = "var(--papo-body, var(--primary))";
const INK = "var(--papo-ink, var(--primary-foreground))";
const VIEW_BOX = "38 32 178 178";
const BODY_PATH =
  "M122 84C158 84 182 106 182 140C182 157 177 168 168 177C173 186 180 193 189 199C192 201 191 205 187 205C172 205 158 199 148 191C140 193 131 194 122 194C88 194 62 172 62 139C62 106 88 84 122 84Z";
const UPRIGHT_CURL = "M121 90C117 74 110 66 114 54C117 46 126 44 131 49";
const SOUND_WAVE_CLASS = "animate-pulse [animation-duration:1.6s] motion-reduce:animate-none";

const CURL_PATH: Record<PapoExpression, string> = {
  neutral: UPRIGHT_CURL,
  happy: UPRIGHT_CURL,
  listening: UPRIGHT_CURL,
  thinking: "M121 90C119 70 133 58 148 62C157 65 160 74 155 81",
  sad: "M121 90C120 79 111 72 101 75C93 78 89 85 91 93",
};

const FACE: Record<PapoExpression, ReactNode> = {
  neutral: (
    <>
      <ellipse cx="106" cy="136" rx="10.5" ry="14" fill={INK} />
      <ellipse cx="144" cy="136" rx="10.5" ry="14" fill={INK} />
    </>
  ),
  happy: (
    <>
      <path
        d="M95 141Q106 121 117 141"
        fill="none"
        stroke={INK}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M133 141Q144 121 155 141"
        fill="none"
        stroke={INK}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d="M110 157Q125 180 140 157Z" fill={INK} />
    </>
  ),
  thinking: (
    <>
      <ellipse cx="113" cy="130" rx="10" ry="13" fill={INK} />
      <ellipse cx="151" cy="130" rx="10" ry="13" fill={INK} />
      <path
        d="M121 165Q131 164 140 158"
        fill="none"
        stroke={INK}
        strokeWidth="8"
        strokeLinecap="round"
      />
    </>
  ),
  sad: (
    <>
      <ellipse cx="106" cy="141" rx="10" ry="12.5" fill={INK} />
      <ellipse cx="144" cy="141" rx="10" ry="12.5" fill={INK} />
      <path d="M92 124H120V131L92 142Z" fill={BODY} />
      <path d="M130 124H158V142L130 131Z" fill={BODY} />
      <path
        d="M113 171Q125 160 137 171"
        fill="none"
        stroke={INK}
        strokeWidth="8"
        strokeLinecap="round"
      />
    </>
  ),
  listening: (
    <>
      <ellipse cx="99" cy="136" rx="10.5" ry="14" fill={INK} />
      <ellipse cx="137" cy="136" rx="10.5" ry="14" fill={INK} />
      <ellipse cx="118" cy="164" rx="4.8" ry="5.4" fill={INK} />
      <path
        data-papo-wave="near"
        d="M54.5 130A14 14 0 0 0 54.5 146"
        fill="none"
        stroke={BODY}
        strokeWidth="7"
        strokeLinecap="round"
        className={SOUND_WAVE_CLASS}
      />
      <path
        data-papo-wave="far"
        d="M47.2 124.8A23 23 0 0 0 47.2 151.2"
        fill="none"
        stroke={BODY}
        strokeWidth="7"
        strokeLinecap="round"
        opacity=".55"
        className={cn(SOUND_WAVE_CLASS, "[animation-delay:400ms]")}
      />
    </>
  ),
};

function accessibleName(label: string | undefined) {
  if (label === undefined) return { "aria-hidden": true } as const;

  return { role: "img", "aria-label": label } as const;
}

export function Papo({ expression = "neutral", size = 32, label, className }: Readonly<Props>) {
  return (
    <svg
      {...accessibleName(label)}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={VIEW_BOX}
      width={size}
      height={size}
      focusable="false"
      data-papo={expression}
      className={cn("shrink-0", className)}
    >
      <path
        d={CURL_PATH[expression]}
        fill="none"
        stroke={BODY}
        strokeWidth="17"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d={BODY_PATH} fill={BODY} />
      {FACE[expression]}
    </svg>
  );
}
