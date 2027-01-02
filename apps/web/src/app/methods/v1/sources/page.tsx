import Link from 'next/link';
import css from '../../../../components/live/Memory.module.css';

export const metadata = {
  title: 'Как читать источники · Руны и Ицзин · Mirastros',
};
const farrer =
  'https://www.gutenberg.org/files/34816/34816-h/34816-h.htm#Page_';
const legge = 'https://archive.org/details/sacredbooksofchi16conf/page/';
export default function Sources() {
  return (
    <main className={css.memory} style={{ maxWidth: 760 }}>
      <Link href="/methods/v1">‹ Методики Mirastros</Link>
      <p>Источники · редакция 1 · редакционный обзор</p>
      <section id="runes">
        <h2>Как прочитать стёртую надпись?</h2>
        <p>
          В сборнике Джеймса Фаррера о Мейсхау одну и ту же надпись № III
          исследователи читают по-разному. Стивенс обращает внимание на форму
          третьего знака. Мунк предполагает, что часть слов могла остаться на
          утраченном камне. Сам Фаррер в примечании возражает, что состояние
          камня даёт мало оснований для такой догадки. Рафн оставляет спорный
          фрагмент без перевода.
        </p>
        <p>
          При чтении источника полезно различать видимые штрихи, реконструкцию
          утраченного текста и гипотезу о его смысле. Современные значения рун в
          раскладах Mirastros из этих надписей не следуют.
        </p>
        <p>
          James Farrer. Runic Inscriptions, Maes-Howe. 1862. Электронное издание
          Project Gutenberg № 34816.
        </p>
        <div className={css.bar}>
          {[
            [25, 'I · связанная руна'],
            [26, 'III · спор о чтении'],
            [28, 'VI и VII · совместное чтение'],
            [30, 'X · рисунок лошади'],
          ].map(([page, title]) => (
            <a key={page} href={farrer + page} rel="noreferrer">
              {title} · с. {page}
            </a>
          ))}
        </div>
        <Link href="/services/runes">К рунам</Link>
      </section>
      <section id="iching" style={{ marginTop: 36 }}>
        <h2>Почему под шестью линиями семь пунктов?</h2>
        <p>
          На рисунке первой гексаграммы Цянь шесть сплошных линий. Начните
          снизу. В английском переводе Джеймса Легга скрытый дракон первой линии
          сменяется драконом в поле. Пятая линия говорит о полёте, шестая — о
          выходе за пределы меры.
        </p>
        <p>
          В издании 1882 года на следующей странице после шестой позиции стоит
          ещё один пронумерованный абзац. Он относится ко всему набору сильных
          линий. В самом знаке остаётся шесть позиций. Седьмой бросок для него
          не нужен.
        </p>
        <p>
          James Legge, перевод с китайского. The Yî King, Oxford, 1882, раздел
          I, Khien. Здесь дан русский пересказ английской версии. Текст
          перевода, примечания переводчика и личное толкование следует читать
          раздельно.
        </p>
        <div className={css.bar}>
          <a href={legge + '57/mode/1up'} rel="noreferrer">
            С. 57 · знак и линии 1–5
          </a>
          <a href={legge + '58/mode/1up'} rel="noreferrer">
            С. 58 · линия 6 и пояснение
          </a>
        </div>
        <Link href="/services/iching">К Ицзин</Link>
      </section>
    </main>
  );
}
