import React from 'react';
import { it, expect, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { findLinks } from './links';
import { Memory } from './Memory';
import { api } from '../../services/api';
vi.mock('../../services/api', () => ({ api: { request: vi.fn() } }));
const dream = {
  id: 'one',
  created_at: '2025-01-02',
  dream_description: 'На дороге увидел дом у моря',
  reading_context: { reading_id: 'selected' },
};
const ritual = {
  reading_id: 'two',
  timestamp: '2025-01-01',
  question: 'Что взять в дорогу?',
  reflection: 'У реки',
  cards: [{ name: 'Маг', reversed: true }],
};
it('puts explicit choices first and matches only original words and notes', () => {
  const source = [
    ritual,
    { ...ritual, reading_id: 'selected', question: null, reflection: null },
  ];
  const before = JSON.stringify(source);
  const pairs = findLinks([dream], source);
  expect(pairs.map((p) => p.topics)).toEqual([[], ['Вода', 'Дорога']]);
  expect(pairs[0].selected).toBe(true);
  expect(JSON.stringify(source)).toBe(before);
  expect(
    findLinks(
      [dream],
      [
        {
          ...ritual,
          question: 'Дорогой подарок, домашний уют, океанариум',
          reflection: null,
        },
      ]
    )
  ).toEqual([]);
});
it('waits for consent, clears the comparison and retries without stale data', async () => {
  const request = vi.mocked(api.request);
  request
    .mockResolvedValueOnce({ dreams: [dream] })
    .mockResolvedValueOnce({ readings: [ritual] })
    .mockResolvedValueOnce({ dreams: [] })
    .mockResolvedValueOnce({ readings: [] })
    .mockRejectedValueOnce(Error())
    .mockResolvedValueOnce({ readings: [] });
  const ui = render(<Memory />);
  expect(request).not.toHaveBeenCalled();
  const toggle = () =>
    fireEvent.click(ui.getByRole('button', { name: /Сопоставить|Закрыть/ }));
  toggle();
  await ui.findByText('Маг ↓');
  toggle();
  expect(ui.queryByText('Маг ↓')).toBeNull();
  toggle();
  await ui.findByText(/совпадений пока нет/);
  toggle();
  toggle();
  await ui.findByRole('alert');
  cleanup();
});

it('compares distinct services only after weekly review is requested', async () => {
  const records = ['dreams', 'iching', 'lenormand'].map((type, i) => ({
    type,
    id: String(i),
    day: '2026-03-03',
    excerpt: i === 2 ? 'Река' : 'Дорога',
  }));
  vi.mocked(api.request).mockResolvedValueOnce({
    records,
    start: '2026-03-01',
    end: '2026-03-07',
    timezone: 'UTC',
    counts: { dreams: 1, iching: 1, lenormand: 1 },
  });
  const ui = render(<Memory />);
  fireEvent.click(ui.getByText('Моя неделя'));
  await ui.findByText(/Дорога · 2/);
  expect(ui.queryByText(/Вода · 1/)).toBeNull();
  expect(ui.getByText(/Ицзин ↗/).getAttribute('href')).toBe(
    '/history/iching/1'
  );
  cleanup();
});
