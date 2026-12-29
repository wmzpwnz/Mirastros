'use client';
import { useEffect, useRef, useState, useMemo } from 'react';
import { dreamImages, dreamSeed, paintDream } from './dreamScene';
import { api } from '../../services/api';
import css from './Dream.module.css';

type Film = {
  state: 'processing' | 'ready' | 'failed' | 'absent';
  url?: string;
};
function CloudClip({ id }: { id: string }) {
  const [enabled, setEnabled] = useState(false);
  const [film, setFilm] = useState<Film>();
  const [error, setError] = useState('');
  const [run, start] = useState(0);
  useEffect(() => {
    let live = true;
    api
      .request<{ enabled: boolean }>('/dreams/film-status', {
        cache: 'no-store',
      })
      .then((v) => {
        if (live) setEnabled(v.enabled);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let live = true,
      timer = 0;
    async function poll(first: boolean, attempt: number) {
      try {
        const job = await api.request<Film>(
          '/dreams/' + encodeURIComponent(id) + '/film',
          first
            ? { method: 'POST', body: JSON.stringify({ consent: true }) }
            : { cache: 'no-store' },
          true,
          65000
        );
        if (!live) return;
        setFilm(job);
        if (job.state === 'processing') {
          if (attempt < 60)
            timer = window.setTimeout(() => poll(false, attempt + 1), 5000);
          else setError('Создание затянулось. Вернитесь к записи позднее.');
        }
      } catch {
        if (live) setError('Не удалось получить клип. Запись сна сохранена.');
      }
    }
    void poll(run > 0, 0);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [id, enabled, run]);
  if (!enabled) return null;
  return (
    <div className={css.cloud}>
      {error ? (
        <p role="status">{error}</p>
      ) : film?.state === 'ready' ? (
        <video controls playsInline src={film.url} style={{ width: '100%' }} />
      ) : film?.state === 'failed' ? (
        <p>Внешний клип недоступен. Рисованная сцена сохранится в дневнике.</p>
      ) : film?.state === 'processing' ? (
        <p role="status">Давай вернёмся в твой сон. Я собираю его образы…</p>
      ) : film?.state === 'absent' ? (
        <>
          <p>
            Дополнительный клип с ИИ. DeepSeek получит первые 3000 знаков сна,
            Replicate — описание пейзажа без текста записи. Один клип за сутки.
            Видео доступно временно.
          </p>
          <button
            onClick={() => {
              setFilm({ state: 'processing' });
              start(run + 1);
            }}
          >
            Разрешить передачу и создать клип
          </button>
        </>
      ) : null}
    </div>
  );
}
export function DreamCinema({ text, id }: { text: string; id: string }) {
  const images = useMemo(() => dreamImages(text), [text]);
  const seed = useMemo(() => dreamSeed(text), [text]);
  const [theme, select] = useState(images[0] || 'Ночное озеро');
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, play] = useState(false);
  const [recording, record] = useState(false);
  const [download, setDownload] = useState('');
  const [error, fail] = useState(false);
  const [format, setFormat] = useState('');
  useEffect(() => {
    if (
      typeof canvas.current?.captureStream === 'function' &&
      typeof MediaRecorder !== 'undefined'
    ) {
      setFormat(
        ['video/mp4', 'video/webm;codecs=vp8', 'video/webm'].find((t) =>
          MediaRecorder.isTypeSupported?.(t)
        ) || ''
      );
    }
  }, []);
  useEffect(
    () => () => {
      if (download) URL.revokeObjectURL(download);
    },
    [download]
  );
  useEffect(() => {
    const el = canvas.current!;
    paintDream(el, theme, seed, 0);
    if (!playing) return;
    let frame = 0,
      live = true,
      rec: MediaRecorder | undefined,
      stream: MediaStream | undefined;
    const data: Blob[] = [];
    function stop() {
      stream?.getTracks().forEach((t) => t.stop());
    }
    if (recording) {
      try {
        stream = el.captureStream(24);
        rec = new MediaRecorder(stream, { mimeType: format });
        rec.ondataavailable = (e) => {
          if (e.data.size) data.push(e.data);
        };
        rec.onstop = () => {
          stop();
          if (!live) return;
          if (data.length)
            setDownload(URL.createObjectURL(new Blob(data, { type: format })));
          else fail(true);
          record(false);
          play(false);
        };
        rec.onerror = () => {
          if (live) {
            fail(true);
            record(false);
            play(false);
          }
        };
        rec.start();
      } catch {
        stop();
        fail(true);
        record(false);
        play(false);
        return;
      }
    }
    let last = -Infinity;
    const start = performance.now();
    function tick(now: number) {
      const t = Math.max(0, Math.min((now - start) / 8000, 1));
      if (t === 1 || now - last >= 39) {
        paintDream(el, theme, seed, t);
        last = now;
      }
      if (t < 1) frame = requestAnimationFrame(tick);
      else if (rec?.state === 'recording') rec.stop();
      else play(false);
    }
    function interrupt() {
      if (document.hidden && recording) {
        record(false);
        play(false);
        fail(true);
      }
    }
    document.addEventListener('visibilitychange', interrupt);
    frame = requestAnimationFrame(tick);
    return () => {
      document.removeEventListener('visibilitychange', interrupt);
      live = false;
      cancelAnimationFrame(frame);
      if (rec?.state === 'recording') rec.stop();
      stop();
    };
  }, [theme, seed, playing, recording, format]);
  return (
    <section className={css.cinema} aria-label="Кино сна">
      <header>
        <h2>Кино сна</h2>
        <small>08 СЕК · БЕЗ ЗВУКА</small>
      </header>
      <canvas
        ref={canvas}
        width="960"
        height="540"
        aria-label={'Рисованная сцена · ' + theme}
      />
      <p>
        {images.length
          ? 'Образы из записи. Выберите главный.'
          : 'Знакомых образов пока нет. Для этой записи создан фоновый пейзаж.'}
      </p>
      <div className={css.choices}>
        {(images.length ? images : [theme]).map((label) => (
          <button
            key={label}
            disabled={recording}
            aria-pressed={theme === label}
            onClick={() => {
              select(label);
              play(false);
              setDownload('');
              fail(false);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={css.controls}>
        <button
          onClick={() => {
            record(false);
            play(!playing);
          }}
        >
          {playing ? 'Остановить' : 'Смотреть'}
        </button>
        {download ? (
          <a
            download={'mirastros.' + (format.includes('mp4') ? 'mp4' : 'webm')}
            href={download}
          >
            Скачать клип
          </a>
        ) : (
          format && (
            <button
              disabled={playing}
              onClick={() => {
                fail(false);
                record(true);
                play(true);
              }}
            >
              {recording ? 'Запись…' : 'Записать клип'}
            </button>
          )
        )}
      </div>
      <small>
        Рисованная сцена создаётся на устройстве. Текст сна остаётся здесь при
        воспроизведении.
      </small>
      {error && (
        <p role="alert">
          Запись видео недоступна. Сцену можно посмотреть здесь.
        </p>
      )}
      <CloudClip key={id} id={id} />
    </section>
  );
}
