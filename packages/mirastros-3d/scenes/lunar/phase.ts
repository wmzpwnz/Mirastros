export function direction(percent: number, waxing: boolean) {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100)
    throw new RangeError('Invalid illumination');
  const z = percent / 50 - 1;
  return { x: (waxing ? 1 : -1) * Math.sqrt(Math.max(0, 1 - z * z)), z };
}
export function side(phase: string, waxing?: boolean) {
  return waxing ?? (phase.startsWith('waxing') || phase === 'first_quarter');
}
// The projected terminator is half an ellipse. Use an SVG arc for the preview.
export function disc(percent: number, waxing: boolean) {
  const { z } = direction(percent, waxing);
  if (percent === 0) return '';
  const edge = waxing ? 1 : 0;
  const arc =
    z === 0
      ? 'L50 0'
      : 'A' +
        Math.abs(z * 50) +
        ' 50 0 0 ' +
        (z > 0 ? edge : 1 - edge) +
        ' 50 0';
  return 'M50 0 A50 50 0 0 ' + edge + ' 50 100 ' + arc + 'Z';
}
