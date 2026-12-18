import React from 'react';
import { expect, it } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import {
  direction,
  disc,
  side,
} from '../../../../../packages/mirastros-3d/scenes/lunar/phase';
import { Pair } from './Oracles';

it('matches illuminated area with light direction on both sides', () => {
  for (const waxing of [true, false]) {
    for (const percent of [0, 1, 25, 50, 73, 99, 100]) {
      const { x, z } = direction(percent, waxing);
      expect(Math.hypot(x, z)).toBeCloseTo(1);
      expect((1 + z) * 50).toBeCloseTo(percent);
      expect(waxing ? x : -x).toBeGreaterThanOrEqual(0);
    }
  }
  expect(side('full_moon', false)).toBe(false);
  expect(side('new_moon', true)).toBe(true);
  expect(disc(0, true)).toBe('');
  expect(disc(50, false)).toContain('L50 0');
  expect(() => direction(101, true)).toThrow();
});
it('keeps selection order and clears the route on deselection', () => {
  const cards = [27, 3].map((number, i) => ({
    number,
    name: i ? 'Корабль' : 'Письмо',
    keywords: ['образ'],
    meaning: 'смысл',
  }));
  const ui = render(<Pair cards={cards} />);
  const [letter, ship] = ui.getAllByRole('button');
  fireEvent.click(ship);
  fireEvent.click(letter);
  expect(ui.getByText('Корабль → Письмо')).toBeTruthy();
  expect(ui.getByText(/весть издалека/)).toBeTruthy();
  fireEvent.click(letter);
  expect(ui.queryByText(/весть издалека/)).toBeNull();
  ui.unmount();
});
