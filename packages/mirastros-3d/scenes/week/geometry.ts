// Fixed-height band, centres aligned with seven equal-width HTML buttons.
export function points(counts: number[]) {
  const peak = Math.max(1, ...counts);
  return counts.map((count, i) => ({
    x: (i + 0.5) / 7,
    y: count ? 72 - Math.sqrt(count / peak) * 44 : 80,
    radius: count ? 5 + Math.sqrt(count / peak) * 5 : 2,
    filled: count > 0,
  }));
}
