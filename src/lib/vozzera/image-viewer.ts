export function stepImageIndex(index: number, step: number, count: number) {
  return Math.min(Math.max(index + step, 0), count - 1);
}
