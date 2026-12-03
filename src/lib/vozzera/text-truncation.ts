type MeasuredText = Readonly<{ scrollWidth: number; clientWidth: number }>;

export function isTextTruncated(element: MeasuredText | null): boolean {
  if (!element) return false;

  return element.scrollWidth > element.clientWidth;
}
