import React from 'react';
import { fireEvent, render, cleanup } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';
import { NatalReport } from './NatalReport';
import type { NatalChart } from '../../types';

const chart: NatalChart = {
  id: 'private-chart',
  userId: 'private-person',
  calculatedAt: '2026-01-01',
  planets: { sun: { sign: 'Ari', degree: 0, house: 1, retrograde: false } },
  houses: [],
  aspects: [],
  calculationMetadata: {
    birth_datetime_utc: '1990-04-12T23:00:00Z',
    coordinates: { latitude: 0, longitude: -73.56 },
    birth_timezone: 'Test/Zone',
  },
};
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('prints only selected fields and clears consent after printing', () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  const ui = render(
    <NatalReport chart={chart} names={{}} aspects={{}} sign={(s) => s || '—'} />
  );
  const button = ui.getByRole('button'),
    option = ui.getByRole('checkbox') as HTMLInputElement;
  const report = () => document.querySelector('[data-natal-report]');
  expect(report()).toBeNull();
  for (const include of [false, true]) {
    if (include) fireEvent.click(option);
    fireEvent.click(button);
    const text = report()?.textContent ?? '';
    expect(text).toContain('0,00000°');
    expect(text).not.toContain('private-');
    for (const secret of ['1990-04-12', 'Test/Zone', '-73,56000°'])
      expect(text.includes(secret)).toBe(include);
    fireEvent(window, new Event('afterprint'));
    expect(report()).toBeNull();
    expect(option.checked).toBe(false);
  }
  expect(print).toHaveBeenCalledTimes(2);
});
