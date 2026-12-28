import { it, expect } from 'vitest';
import {
  connections,
  point,
  radii,
  type Sky,
} from '../../../../../packages/mirastros-3d/scenes/natal/geometry';
import { toAbsoluteLongitude } from './NatalChartWheel';

const sky: Sky = {
  asc: 2,
  houses: [],
  planets: ['sun', 'venus', 'mars'].map((key, i) => ({
    key,
    longitude: [358, 2, 92][i],
    glyph: '',
  })),
  aspects: [
    { planet1: 'venus', planet2: 'mars', type: 'square' },
    { planet1: 'mars', planet2: 'sun', type: 'square' },
  ],
};
it('keeps ascendant on the left and matches SVG handedness', () => {
  expect(point(2, 2)[0]).toBeCloseTo(-1);
  expect(point(92, 2)[1]).toBeCloseTo(-1);
  expect(toAbsoluteLongitude({ sign: 'Pisces', degree: 28 })).toBe(358);
});
it('keeps nearby markers separate across the zodiac seam', () => {
  const r = radii(sky);
  expect(r[0]).not.toBe(r[1]);
  expect(r[0]).toBe(r[2]);
});
it('only displays supplied aspects, including reversed endpoints', () => {
  expect(connections(sky, 'venus')).toEqual([sky.aspects[0]]);
  expect(connections(sky, 'mars')).toEqual(sky.aspects);
  expect(connections({ ...sky, planets: sky.planets.slice(0, 2) })).toEqual([]);
  expect(connections({ ...sky, aspects: [] })).toEqual([]);
});

import { houseArc } from '../../../../../packages/mirastros-3d/scenes/natal/geometry';
it('traces unequal house sectors through zero and skips absent cusps', () => {
  const cusps = [352, 19, 51, 80, 113, 142, 172, 199, 231, 260, 293, 322];
  const arc = houseArc(cusps, 1);
  expect(arc[0]).toBe(352);
  expect(arc[32]).toBe(379);
  expect(houseArc(cusps, 12)[32]).toBe(352);
  expect(houseArc(cusps, 0)).toEqual([]);
  expect(houseArc([...cusps.slice(0, 11), NaN], 11)).toEqual([]);
});
