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
  const hits = () =>
    Array.from(ui.container.querySelectorAll('mark'), (el) => el.textContent);
  expect(hits()).toEqual(['моря', 'реки']);
  fireEvent.click(ui.getByRole('button', { name: 'Дорога' }));
  expect(hits()).toEqual(['дороге', 'дорогу']);
  expect(request).toHaveBeenCalledTimes(2);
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

import { DreamMemory, MotifSources } from './MotifSources';
it('matches a dream locally and requires an explicit selection', () => {
  const choose = vi.fn();
  const ui = render(
    <DreamMemory
      readings={[{ ...ritual, question: 'На мосту у леса', reflection: null }]}
      selected=""
      choose={choose}
      dream="У моста был лес. Дома стояли рядом."
    />
  );
  fireEvent.click(ui.getByText('Найти знакомые образы в Таро'));
  expect(ui.getByText(/Мост · Лес/)).toBeTruthy();
  expect(choose).not.toHaveBeenCalled();
  fireEvent.click(ui.getByText('Сравнить с этим раскладом'));
  expect(choose).toHaveBeenCalledWith('two');
  cleanup();
});
it('requests no private data and restricts sources to the active category and motif', async () => {
  const request = vi.mocked(api.request);
  request.mockClear();
  request.mockResolvedValueOnce([
    {
      id: 1,
      motif: 'Дом',
      category: 'dreams',
      quote: 'Верная цитата',
      citation: 'Школа',
      source: 'https://www.gutenberg.org/ebooks/926',
    },
    {
      id: 4,
      motif: 'Дом',
      category: 'dreams',
      source: 'javascript:alert(1)',
      quote: 'Без ссылки',
      citation: 'Книга',
    },
    { id: 2, motif: 'Дом', category: 'tarot', quote: 'Другой раздел' },
    { id: 3, motif: 'Вода', category: 'dreams', quote: 'Другой образ' },
  ]);
  const ui = render(<MotifSources topics={['Дом']} sections={['dreams']} />);
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(ui.getByText('Источники по образу'));
  await ui.findByText(/Верная цитата/);
  expect(ui.getByRole('link', {name:/Открыть источник/}).getAttribute('href')).toBe(
    'https://www.gutenberg.org/ebooks/926'
  );
  expect(request.mock.calls).toEqual([
    ['/documents/passages', { cache: 'no-store' }],
  ]);
  expect(ui.queryByText(/Другой/)).toBeNull();
  cleanup();
});

import { ExperienceMap, threads } from './ExperienceMap';
it('traverses a saved dream, spread and natal snapshot even without shared words', () => {
  const dreamRow = {
    id: 'd',
    type: 'dreams',
    day: '2026-03-01',
    excerpt: 'река',
    reading: 't',
  };
  const card = {
    id: 't',
    type: 'tarot',
    day: '2026-02-28',
    excerpt: 'Мой вопрос',
    natal: { planet: 'Венера', sign: 'Овен' },
  };
  expect(threads([dreamRow])).toEqual([]);
  const ui = render(
    <ExperienceMap
      records={[dreamRow, card]}
      titles={{ dreams: 'Сны', tarot: 'Таро' }}
    />
  );
  fireEvent.click(ui.getByRole('button', { name: 'Таро' }));
  expect(ui.getByText('Мой вопрос')).toBeTruthy();
  fireEvent.click(ui.getByRole('button', { name: 'Натальная карта' }));
  expect(ui.getByText(/Венера · Овен/)).toBeTruthy();
  cleanup();
});

it('matches new motifs across inflections without matching fragments', () => {
  const links = findLinks(
    [{ ...dream, dream_description: 'Под дождём на дереве сидели птицы. Светили звёзды.' }],
    [{ ...ritual, question: 'Фотография птиц и дождя', reflection: 'Под деревьями, под звездами' }]
  );
  expect(links[0].topics).toEqual(['Птица', 'Дождь', 'Дерево', 'Звезда']);
  expect(findLinks(
    [{ ...dream, dream_description: 'Лев, кольцо, меч, луна' }],
    [{ ...ritual, question: 'Слева полумесяц, мечта, крыльцо и лунатик' }]
  )).toEqual([]);
});

it('keeps encyclopedia links scoped and available when the quotation service fails', async () => {
  const request = vi.mocked(api.request);
  request.mockClear();
  request.mockRejectedValueOnce(new Error('offline'));
  const ui = render(<MotifSources topics={['Папоротник','Лев']} sections={['dreams']} />);
  expect(ui.queryByRole('link')).toBeNull();
  fireEvent.click(ui.getByText('Источники по образу'));
  await ui.findByRole('alert');
  expect(ui.getByText('Папоротник · Миллер').getAttribute('href')).toBe('/encyclopedia/v1/miller-ferns');
  expect(ui.queryByText(/Сила/)).toBeNull();
  expect(request.mock.calls).toEqual([['/documents/passages',{cache:'no-store'}]]);
  fireEvent.click(ui.getByText('Скрыть источники'));
  expect(ui.queryByRole('link')).toBeNull();
  cleanup();
});
