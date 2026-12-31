import '@testing-library/jest-dom/vitest';
import React from 'react';
import { beforeEach, it, expect, vi } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import { DayLinks } from './DayLinks';
import { api } from '../../services/api';

vi.mock('../../services/api', () => ({ api: { request: vi.fn() } }));
const today = '2027-01-01';
const props = {
  today,
  account: 'alice',
  href: '/services/horoscope',
  card: 'Звезда',
  forecast: {
    prediction: 'Тема',
    date: today,
    transit_data: {
      method_version: 'mirastros-solar-daily-1',
      interpretation_basis: { trigger_sign: 'aries', theme: 'общение' },
    },
  },
};
const result = {
  version: 'day-links-1',
  date: today,
  natal_moon: 0,
  pair: {
    dream: 'abc',
    reading: 'xyz',
    selected: true,
    daily: false,
    labels: ['Мост'],
    dream_day: today,
    reading_day: '2026-12-29',
    natal: { planet: 'Венера', sign: 'Лев' },
  },
};
beforeEach(() => {
  vi.mocked(api.request).mockReset();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});
function open() {
  const ui = render(<DayLinks {...props} />);
  fireEvent.click(ui.getByRole('button', { name: 'Связи дня' }));
  expect(api.request).not.toHaveBeenCalled();
  fireEvent.click(ui.getByText('Сопоставить мои записи'));
  return ui;
}
it('uses only a consented, dated pair and shows the lunar comparison without WebGL', async () => {
  vi.mocked(api.request).mockResolvedValueOnce(result);
  const ui = open();
  await ui.findByText('Луна в том же знаке');
  expect(api.request).toHaveBeenCalledWith('/history/day-links', {
    method: 'POST',
    cache: 'no-store',
    body: JSON.stringify({ account: 'alice', consent: true }),
  });
  expect(ui.getByText(/Звезда/)).toHaveTextContent('общение');
  expect(ui.container.querySelectorAll('svg circle[r="9"]')).toHaveLength(2);
  expect(ui.getByText(/Венера/)).toBeVisible();
  expect(ui.getByText(/Сон ·/)).toHaveAttribute('href', '/history/dreams/abc');
  expect(ui.getByText(/Таро ·/)).toHaveAttribute(
    'href',
    '/services/tarot?reading=xyz'
  );
  fireEvent.click(ui.getByLabelText('Закрыть связи дня'));
  expect(ui.queryByText(/Венера/)).toBeNull();
});
it('does not present a stale pair after account change', async () => {
  let finish!: (v: unknown) => void;
  vi.mocked(api.request).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  const ui = open();
  fireEvent(window, new StorageEvent('storage', { key: 'accessToken' }));
  await act(async () => finish(result));
  expect(ui.queryByText(/Венера/)).toBeNull();
  expect(ui.queryByRole('dialog')).toBeNull();
});
it('handles failure, retry and an empty journal without making up links', async () => {
  vi.mocked(api.request)
    .mockRejectedValueOnce(Error())
    .mockResolvedValueOnce({ ...result, natal_moon: null, pair: null });
  const ui = open();
  fireEvent.click(await ui.findByText('Попробовать снова'));
  await ui.findByText(/пары «сон и расклад» пока нет/);
  expect(ui.queryByText(/знаки совпали/i)).toBeNull();
});
it('blocks another calendar day', async () => {
  vi.mocked(api.request).mockResolvedValueOnce({
    ...result,
    date: '2026-12-31',
  });
  const ui = open();
  await ui.findByText(/Дата профиля изменилась/);
  expect(ui.queryByText(/Венера/)).toBeNull();
});

it('switches consented pair evidence locally and keeps distinct reading counts', async () => {
  vi.mocked(api.request).mockResolvedValueOnce({
    ...result,
    alternatives: [
      { ...result.pair, dream: 'second', selected: false, natal: null },
    ],
    repeated: [{ label: 'Мост', dreams: 2, readings: 1 }],
  });
  const ui = open();
  await ui.findByText(/разных раскладов — 1/);
  expect(ui.getByText(/сегодняшней темой/)).toHaveTextContent('общение');
  fireEvent.click(ui.getByLabelText('Следующая связь'));
  expect(ui.queryByText(/Венера/)).toBeNull();
  expect(ui.getByText(/Сон ·/)).toHaveAttribute(
    'href',
    '/history/dreams/second'
  );
  fireEvent.click(ui.getByLabelText('Предыдущая связь'));
  expect(ui.getByText(/Венера/)).toBeVisible();
  expect(api.request).toHaveBeenCalledTimes(1);
});

it('does not attach yesterday’s horoscope to today’s journal', async () => {
  vi.mocked(api.request).mockResolvedValueOnce(result);
  const ui = render(
    <DayLinks {...props} forecast={{ ...props.forecast, date: '2026-12-31' }} />
  );
  fireEvent.click(ui.getByRole('button', { name: 'Связи дня' }));
  fireEvent.click(ui.getByText('Сопоставить мои записи'));
  await ui.findByText(/Венера/);
  expect(ui.queryByText(/общение/)).toBeNull();
});
