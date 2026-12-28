import React from 'react';
import { it, expect, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { WeeklyReport, weeklyTheme } from './WeeklyReport';
afterEach(cleanup);
const dates = Array.from({ length: 7 }, (_, i) => '2026-03-0' + (i + 1));
const records = ['Маяк и мост', 'Мост', 'У маяка'].map((excerpt, i) => ({
  excerpt,
  id: String(i),
  day: dates[i === 2 ? 3 : 0],
  type: 'dreams',
}));
const week = {
  start: dates[0],
  end: dates[6],
  timezone: 'UTC',
  counts: { dreams: 33 },
  calendar: Object.fromEntries(
    dates.map((day, i) => [day, i === 0 ? 32 : i === 3 ? 1 : 0])
  ),
  records,
};
it('requires distinct days and breaks ties by number of entries', () => {
  expect(weeklyTheme(records.slice(0, 2))).toBeUndefined();
  expect(weeklyTheme(records)?.label).toBe('Маяк');
  expect(
    weeklyTheme([...records, { ...records[2], id: '3', excerpt: 'Мост' }])
      ?.label
  ).toBe('Мост');
});
it('uses full totals, opens the latest match and lets readers inspect missing days', () => {
  const v = render(<WeeklyReport week={week} titles={{ dreams: 'Сны' }} />);
  v.getByText(/Записей · 33/);
  expect(v.container.querySelector('mark')?.textContent).toContain('маяка');
  expect(v.getByRole('link', { name: /Сны/ }).getAttribute('href')).toBe(
    '/history/dreams/2'
  );
  fireEvent.click(v.getByLabelText('01.03, записей 32'));
  v.getByText(/Часть записей/);
  fireEvent.click(v.getByLabelText('02.03, записей 0'));
  v.getByText(/Нет записей/);
  expect(v.container.querySelectorAll('svg circle')).toHaveLength(8);
});
it('omits the plot on older servers', () => {
  expect(
    render(<WeeklyReport week={{ ...week, calendar: undefined }} titles={{}} />)
      .container.childElementCount
  ).toBe(0);
});
