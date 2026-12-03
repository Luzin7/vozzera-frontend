export function imgSrcSources(apiBase: string, isDev: boolean): string {
  const devSources = isDev ? [apiBase] : [];
  return ["'self'", "data:", "blob:", "https:", ...devSources].filter(Boolean).join(" ");
}
