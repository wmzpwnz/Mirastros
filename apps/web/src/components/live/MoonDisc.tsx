import { disc } from '../../../../../packages/mirastros-3d/scenes/lunar/phase';
export function MoonDisc({
  percent,
  waxing,
}: {
  percent: number;
  waxing: boolean;
}) {
  return (
    <svg viewBox="0 0 100 100" width="100%" aria-hidden="true">
      <circle cx="50" cy="50" r="50" fill="#22253f" />
      <path d={disc(percent, waxing)} fill="#dedcec" />
      <circle
        cx="50"
        cy="50"
        r="49.7"
        fill="none"
        stroke="#adbed7"
        strokeWidth=".5"
      />
    </svg>
  );
}
