'use client';
import { useState } from 'react';
import { RouteScene } from './RouteScene';
import { Pieces } from './Pieces';
import styles from './Live.module.css';

type Hex = {
  number: number;
  prompt?: string;
  position?: string;
  chinese: string;
  binary: string;
  throws?: number[][];
};
type Cast = {
  primary_hexagram: Hex;
  changing_lines: number[];
  resulting_hexagram?: Hex;
};

export function Changes({ cast }: { cast: Cast }) {
  const primary = cast.primary_hexagram;
  const [count, setCount] = useState(primary.throws ? 0 : 6);
  const [changed, setChanged] = useState<number[]>([]);
  const complete =
    changed.length > 0 && changed.length === cast.changing_lines.length;
  const coins = primary.throws?.[count - 1];
  return (
    <section className={styles.stage}>
      {primary.throws && (
        <button
          className={styles.action}
          disabled={count === 6}
          onClick={() => setCount(count + 1)}
        >
          <span className={styles.coins}>
            {coins && (
              <Pieces
                items={coins.map((v) => ({
                  symbol: String(v),
                  coin: true,
                  open: true,
                  turn: count,
                }))}
              />
            )}
            {(coins || ['✦', '✦', '✦']).map((v, i) => (
              <i data-piece key={i}>
                {v}
              </i>
            ))}
          </span>
          {count < 6
            ? 'Открыть бросок ' + (count + 1) + ' из 6'
            : 'Все шесть бросков открыты'}
        </button>
      )}
      <div className={styles.row}>
        <div>
          <strong>
            {count === 6
              ? primary.number + ' · ' + primary.chinese
              : 'Исходный знак'}
          </strong>
          {primary.binary.split('').map((bit, i) => {
            const line = 6 - i;
            const moving = cast.changing_lines.includes(line);
            return (
              <button
                key={i}
                className={styles.line}
                disabled={!moving || count < 6}
                aria-label={'Линия ' + line + (moving ? ', меняющаяся' : '')}
                aria-pressed={changed.includes(line)}
                onClick={() =>
                  setChanged(
                    changed.includes(line)
                      ? changed.filter((v) => v !== line)
                      : [...changed, line]
                  )
                }
              >
                {line <= count && (
                  <span>
                    {bit === '1' ? '━━━━━' : '━━　━━'} {moving ? '✧' : ''}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {changed.length > 0 && (
          <div>
            <strong>
              {complete && cast.resulting_hexagram
                ? cast.resulting_hexagram.number +
                  ' · ' +
                  cast.resulting_hexagram.chinese
                : 'Переход'}
            </strong>
            {primary.binary.split('').map((bit, i) => (
              <div key={i} className={styles.line}>
                {(bit === '1') !== changed.includes(6 - i) ? '━━━━━' : '━━　━━'}
              </div>
            ))}
          </div>
        )}
      </div>
      {count === 6 && (
        <p>
          {cast.changing_lines.length
            ? 'Коснитесь каждой золотой линии, чтобы увидеть превращение.'
            : 'Все шесть линий устойчивы.'}
        </p>
      )}
      <details>
        <summary>Почему такой результат?</summary>
        <p>
          Линии читаются снизу вверх. Нечётная сумма даёт целую линию, чётная —
          прерывистую. Меняются линии со значениями 6 и 9.
        </p>
        {primary.throws?.map((t, i) => (
          <p key={i}>
            {i + 1} · {t.join(' + ')} = {t.reduce((a, b) => a + b, 0)}
          </p>
        ))}
        <a
          href="https://ctext.org/book-of-changes"
          target="_blank"
          rel="noreferrer"
        >
          Книга перемен · исходный текст и перевод Джеймса Легга ↗
        </a>
        <p>
          <a href="/methods/v1#coins">Пример превращения линии →</a>
        </p>
      </details>
    </section>
  );
}

type Rune = {
  name: string;
  symbol: string;
  reversed: boolean;
  interpretation: string;
};
export function Stones({ runes }: { runes: Rune[] }) {
  const [opened, setOpened] = useState<number[]>([]);
  return (
    <section className={styles.stage}>
      <p>Коснитесь камня, чтобы открыть руну</p>
      <div className={styles.row}>
        <Pieces
          items={runes.map((r, i) => ({
            symbol: r.symbol,
            coin: false,
            reversed: r.reversed,
            open: opened.includes(i),
          }))}
        />
        {runes.map((r, i) => (
          <button
            key={i}
            data-piece
            className={styles.stone}
            aria-pressed={opened.includes(i)}
            aria-label={'Камень ' + (i + 1)}
            onClick={() => !opened.includes(i) && setOpened([...opened, i])}
          >
            <span
              style={{ transform: r.reversed ? 'rotate(180deg)' : undefined }}
            >
              {opened.includes(i) ? r.symbol : '✧'}
            </span>
          </button>
        ))}
      </div>
      {opened.map((i) => (
        <article key={i}>
          <strong>
            {i + 1} · {runes[i].name} {runes[i].reversed && '· перевёрнутая'}
          </strong>
          <p>Современное прочтение · {runes[i].interpretation}</p>
        </article>
      ))}
      <details>
        <summary>Почему такой результат?</summary>
        <p>
          <a href="/methods/v1#runes">Источники и границы метода →</a>
          <br />
          Старший футарк — исторический ряд из 24 знаков. Здесь программа
          выбирает разные руны случайно и отдельно определяет ориентацию.
          Перевёрнутые значения принадлежат современной практике гадания.
        </p>
        <a href="https://www.britannica.com/topic/runic-alphabet">
          История письма · Encyclopaedia Britannica ↗
        </a>
      </details>
    </section>
  );
}

type Card = {
  number: number;
  prompt?: string;
  position?: string;
  name: string;
  keywords: string[];
  meaning: string;
};
export function Pair({ cards }: { cards: Card[] }) {
  const [pair, setPair] = useState<number[]>([]);
  const voyage =
    pair.length === 2 &&
    pair.some((i) => cards[i].number === 27) &&
    pair.some((i) => cards[i].number === 3);
  return (
    <section className={styles.stage}>
      <p>Выберите две карты в порядке чтения</p>
      <div className={styles.row}>
        {cards.map((c, i) => (
          <button
            key={i}
            className={styles.tile}
            aria-pressed={pair.includes(i)}
            onClick={() =>
              setPair(
                pair.includes(i)
                  ? pair.filter((n) => n !== i)
                  : pair.length === 2
                  ? [i]
                  : [...pair, i]
              )
            }
          >
            <strong>{c.number}</strong>
            {c.name}
            {c.position && <small>{c.position}</small>}
          </button>
        ))}
      </div>
      {pair.length === 2 && (
        <div key={pair.join('-')}>
          <p>
            {cards[pair[0]].name} → {cards[pair[1]].name}
          </p>
          <div className={styles.routeFrame}>
            <RouteScene
              ship={voyage ? (cards[pair[0]].number === 3 ? 0 : 1) : -1}
            />
            <svg
              viewBox="0 0 360 78"
              className={styles.voyage}
              aria-hidden="true"
            >
              <path
                d="M5 61 Q70 50 126 62 T255 61 T355 59 M10 68 Q69 58 123 68 T249 66 T351 64"
                stroke="#958bb7"
                opacity=".6"
                fill="none"
              />
              <path
                className={styles.thread}
                d="M22 51 Q180 -28 338 51"
                stroke="#e9bf76"
                strokeWidth="1.7"
                fill="none"
                pathLength="1"
              />
              <text x="8" y="55" fill="#ffdb8d" fontSize="22">
                {voyage && cards[pair[0]].number === 27
                  ? '✉'
                  : voyage
                  ? ''
                  : '✧'}
              </text>
              <text x="326" y="55" fill="#ffdb8d" fontSize="22">
                {voyage && cards[pair[1]].number === 27
                  ? '✉'
                  : voyage
                  ? ''
                  : '✦'}
              </text>
              {voyage && (
                <g
                  transform={
                    cards[pair[0]].number === 3
                      ? 'translate(22 51)'
                      : 'translate(338 51)'
                  }
                  fill="#eac77a"
                >
                  <path d="M-14 0H14L8 7H-8Z M-1 -22V-3H-12Z M1 -18L11 -3H1Z" />
                </g>
              )}
            </svg>
          </div>
          <p>
            {voyage
              ? cards[pair[0]].number === 27 && cards[pair[1]].prompt
                ? 'Тема Письма — сообщение. Корабль добавляет расстояние. Какую весть вы ждёте издалека?'
                : 'Письмо даёт образ сообщения, Корабль — расстояния. Одно из возможных прочтений — весть издалека.'
              : cards[pair[1]].prompt
              ? 'Тема пары — ' +
                cards[pair[0]].keywords[0] +
                '. ' +
                cards[pair[1]].prompt
              : 'Как образ «' +
                cards[pair[1]].keywords[0] +
                '» уточняет тему «' +
                cards[pair[0]].keywords[0] +
                '»?'}
          </p>
          <details>
            <summary>Почему такой результат?</summary>
            <p>
              В чтении Mirastros первая карта задаёт тему, вторая уточняет её.
              Поменяйте порядок и сравните вопросы.{' '}
              <a href="/methods/v1#lenormand-ru-1">Методика и версия →</a>
            </p>
            {pair.map((i) => (
              <p key={i}>
                {cards[i].name} · {cards[i].meaning}
              </p>
            ))}
          </details>
        </div>
      )}
    </section>
  );
}
