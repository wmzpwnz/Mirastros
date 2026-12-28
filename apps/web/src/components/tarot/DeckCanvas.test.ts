import { describe, expect, it } from 'vitest';
import { pose } from '../../../../../packages/mirastros-3d/scenes/tarot/layout';
import { quality } from '../../../../../packages/mirastros-3d/core/quality';

describe('Tarot table', () => {
  it('aligns the open fan to the six DOM controls', () => {
    for (const width of [38, 52, 88]) {
      for (let i = 0; i < 6; i++) {
        const card = pose(i, 1, 0, 0, width);
        expect(card.x).toBeCloseTo((i - 2.5) * width);
        expect(Math.abs(card.y)).toBeLessThan(width / 5);
        expect(pose(i, 1, 1, 0, width).z).toBeGreaterThan(
          pose(5, 1, 0, 0, width).z
        );
        expect(pose(i, 1, 0, 1, width).scale).toBeLessThan(card.scale);
      }
    }
  });
  it('keeps the stack centered and limits resolution', () => {
    expect(Math.abs(pose(0, 0, 0, 0, 60).x)).toBeLessThan(4);
    expect(quality(4, 3)).toEqual({ fps: 30, ratio: 1.25 });
    expect(quality(8, 3)).toEqual({ fps: 60, ratio: 2 });
    expect(quality(8, 1).ratio).toBe(1);
  });
});

import { dealFans } from './fans';
it('offers every slot once and keeps previous picks reserved across shuffles', () => {
  for (const picked of [[], [17], [0, 2, 55, 77]]) {
    const fans = dealFans(picked);
    expect(fans).toHaveLength(13);
    expect(fans.every((f) => f.length === 6)).toBe(true);
    expect(new Set(fans.flat())).toEqual(
      new Set(Array.from({ length: 78 }, (_, i) => i))
    );
    expect(fans.flat().slice(78 - picked.length)).toEqual(picked);
  }
});
