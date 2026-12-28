export type Sky = {
  asc: number;
  planets: { key: string; longitude: number; glyph: string; house?: number }[];
  houses: number[];
  aspects: { planet1: string; planet2: string; type: string }[];
};

// Invert SVG's vertical axis. Ascendant remains at nine o'clock before rotation.
export function point(longitude: number, asc: number, r = 1) {
  const angle = ((longitude - asc) * Math.PI) / 180;
  return [-r * Math.cos(angle), -r * Math.sin(angle), 0] as const;
}

export function connections(sky: Sky, selected?: string) {
  const valid = new Set(sky.planets.map((p) => p.key));
  return sky.aspects.filter(
    (a) =>
      valid.has(a.planet1) &&
      valid.has(a.planet2) &&
      (!selected || selected === a.planet1 || selected === a.planet2)
  );
}

// Separate overlapping markers along a radius, preserving their ecliptic longitude.
export function radii(sky: Sky) {
  const placed: number[][] = [];
  return sky.planets.map(({ longitude }) => {
    let radius = 0.76;
    for (const candidate of [0.76, 0.6, 0.44, 0.28, 0.91]) {
      radius = candidate;
      const [x, y] = point(longitude, sky.asc, radius);
      if (placed.every(([a, b]) => Math.hypot(a - x, b - y) > 0.143)) break;
    }
    placed.push([...point(longitude, sky.asc, radius)]);
    return radius;
  });
}

// Longitudes increase through zero between the last and first cusp.
export function houseArc(houses: number[], house?: number) {
  if (
    !house ||
    !Number.isInteger(house) ||
    house < 1 ||
    house > 12 ||
    houses.length !== 12
  )
    return [];
  const start = houses[house - 1],
    end = houses[house % 12];
  const span = (end - start + 360) % 360;
  if (!Number.isFinite(span) || span <= 0 || span >= 180) return [];
  return Array.from({ length: 33 }, (_, i) => start + (span * i) / 32);
}
