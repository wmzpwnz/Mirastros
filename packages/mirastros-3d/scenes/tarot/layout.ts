// Orthographic screen coordinates in CSS pixels. Buttons use the same centers.
export function pose(
  slot: number,
  opening: number,
  lift: number,
  taken: number,
  width: number
) {
  const offset = slot - 2.5;
  return {
    x: offset * width * (0.022 + 0.978 * opening),
    y:
      width *
      ((0.09 - 0.039 * offset * offset) * opening +
        0.025 * offset * (1 - opening) +
        lift * 0.12 +
        taken * 0.25),
    z: width * (slot * 0.04 + lift * 0.48 + taken * 0.63),
    tilt: 0.14 + lift * 0.19 + taken * 0.36,
    rotation: 0.09 * (1 - opening) - offset * 0.072 * opening,
    scale: 1 - taken * 0.32,
  };
}
