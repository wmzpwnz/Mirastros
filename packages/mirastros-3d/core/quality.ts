export function quality(cores: number, ratio: number) {
  const economical = cores > 0 && cores <= 4;
  return {
    fps: economical ? 30 : 60,
    ratio: Math.min(ratio, economical ? 1.25 : 2),
  };
}
