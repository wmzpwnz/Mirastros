'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '../../services/api';
import css from './ReadingDesk.module.css';
type Hit = {
  transit: string;
  natal: string;
  angle: number;
  distance: number;
  orb: number;
  aspect: string;
  prompt: string;
};
type Day = {
  needs_chart?: boolean;
  timezone: string;
  samples: { local: string; hits: Hit[] }[];
};
export function SkyDay({
  day,
  names,
}: {
  day: string;
  names: Record<string, string>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, set] = useState<Day>(),
    [slot, pick] = useState(0),
    [error, fail] = useState(false),
    [note, edit] = useState(''),
    [status, info] = useState('');
  async function open() {
    dialog.current?.showModal();
    fail(false);
    pick(0);
    set(undefined);
    try {
      set(
        await api.request<Day>(
          '/horoscope/personal/day?day=' + encodeURIComponent(day),
          { cache: 'no-store' }
        )
      );
    } catch {
      fail(true);
    }
  }
  const sample = data?.samples?.[slot];
  async function save() {
    if (!sample || !note.trim()) return;
    info('Сохраняем…');
    try {
      await api.request('/journal/entries', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Личное небо · ' + sample.local.slice(0, 16).replace('T', ' '),
          entry_type: 'reflection',
          content: note,
          tags: ['horoscope'],
          metadata: {
            method: 'personal-sky-1',
            at: sample.local,
            aspect: sample.hits[0],
          },
        }),
      });
      edit('');
      info('Сохранено в дневнике');
    } catch {
      info('Не удалось сохранить запись.');
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={open}
        style={{ color: '#f5d399', minHeight: 40, fontSize: 13 }}
      >
        ✧ Личное небо ↗
      </button>
      <dialog
        aria-label="Личное небо"
        className={css.card}
        ref={dialog}
        style={{
          color: '#f3ede1',
          margin: 'auto',
          maxWidth: 'min(94vw,540px)',
          maxHeight: '90dvh',
        }}
      >
        <button onClick={() => dialog.current?.close()}>Закрыть ×</button>
        <h2>Личное небо</h2>
        {error ? (
          <p role="alert">Проверьте часовой пояс профиля и соединение.</p>
        ) : !data ? (
          <p>Сверяем координаты…</p>
        ) : data.needs_chart ? (
          <Link href="/services/natal">Построить натальную карту</Link>
        ) : (
          <>
            <p>
              {day.split('-').reverse().join('.')} · {data.timezone}
            </p>
            <small>
              К вашей сохранённой карте, независимо от выбранного общего знака.
              Ближайшие аспекты в пределах 2°.
            </small>
            <div className={css.row}>
              {data.samples.map((s, i) => (
                <button
                  key={s.local}
                  aria-pressed={i === slot}
                  style={{ borderColor: i === slot ? '#f4cb84' : undefined }}
                  onClick={() => {
                    pick(i);
                    info('');
                  }}
                >
                  {s.local.slice(11, 16)}
                </button>
              ))}
            </div>
            {sample?.hits.slice(0, 3).map((h, i) => (
              <div
                key={h.transit + h.natal}
                style={{
                  paddingBlock: 10,
                  borderBottom: '1px solid #e8c17644',
                }}
              >
                <p>
                  Транзит · {names[h.transit]} → натальная карта ·{' '}
                  {names[h.natal]}
                </p>
                <small>
                  {h.aspect} {h.angle}° · угол {h.distance.toFixed(2)}° ·
                  отклонение {h.orb.toFixed(2)}°
                </small>
                {!i && <p>{h.prompt}</p>}
              </div>
            ))}
            {!sample?.hits.length && <p>В этом срезе нет близких аспектов.</p>}
            <label>
              Моё наблюдение
              <textarea
                maxLength={1500}
                value={note}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
            <button
              disabled={!note.trim() || !sample || status === 'Сохраняем…'}
              onClick={save}
            >
              Записать в дневник
            </button>
            <small role="status">{status}</small>
          </>
        )}
      </dialog>
    </>
  );
}
