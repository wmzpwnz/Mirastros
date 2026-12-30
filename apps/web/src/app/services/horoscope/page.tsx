'use client';

import {SkyDay} from '../../../components/live/SkyDay';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '../../../services/api';
import type { Horoscope, User } from '../../../types';
import styles from './horoscope.module.css';

type Period = 'daily' | 'weekly' | 'monthly';
type TransitPlanet = { sign?: string; degree?: number };
type TransitSnapshot = { date?: string; snapshot_time_utc?: string; planets?: Record<string, TransitPlanet> };
type HoroscopeBasis = { solar_house?: number; theme?: string; reflection_question?: string; reference_time_utc?: string };

const PERIODS: Array<{ id: Period; name: string }> = [
  { id: 'daily', name: 'Сегодня' },
  { id: 'weekly', name: 'Неделя' },
  { id: 'monthly', name: 'Месяц' },
];
const ZODIAC_SIGNS = [
  { id: 'aries', name: 'Овен', symbol: '♈' }, { id: 'taurus', name: 'Телец', symbol: '♉' },
  { id: 'gemini', name: 'Близнецы', symbol: '♊' }, { id: 'cancer', name: 'Рак', symbol: '♋' },
  { id: 'leo', name: 'Лев', symbol: '♌' }, { id: 'virgo', name: 'Дева', symbol: '♍' },
  { id: 'libra', name: 'Весы', symbol: '♎' }, { id: 'scorpio', name: 'Скорпион', symbol: '♏' },
  { id: 'sagittarius', name: 'Стрелец', symbol: '♐' }, { id: 'capricorn', name: 'Козерог', symbol: '♑' },
  { id: 'aquarius', name: 'Водолей', symbol: '♒' }, { id: 'pisces', name: 'Рыбы', symbol: '♓' },
];
const PLANET_NAMES: Record<string, string> = {
  sun: 'Солнце', moon: 'Луна', mercury: 'Меркурий', venus: 'Венера', mars: 'Марс',
  jupiter: 'Юпитер', saturn: 'Сатурн', uranus: 'Уран', neptune: 'Нептун', pluto: 'Плутон',
};
const SIGN_NAMES: Record<string, string> = Object.fromEntries(ZODIAC_SIGNS.map(sign => [sign.id, sign.name]));
const localizedSign = (value?: string) => value ? SIGN_NAMES[value.toLowerCase()] || value : '—';
const PERIOD_RANGE = (period: string) => period === 'weekly' || period === 'monthly';
const isValidSign = (value: string | null): boolean => !!value && ZODIAC_SIGNS.some(sign => sign.id === value);

export default function HoroscopePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedSign = searchParams.get('sign');
  const requestedDate = searchParams.get('date') || undefined;
  const [user, setUser] = useState<User | null>(null);
  const [selectedSign, setSelectedSign] = useState(isValidSign(requestedSign) ? requestedSign! : 'aries');
  const [period, setPeriod] = useState<Period>('daily');
  const [horoscopes, setHoroscopes] = useState<Record<Period, Horoscope | null>>({ daily: null, weekly: null, monthly: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showBasis, setShowBasis] = useState(false);
  const [showAllTransits, setShowAllTransits] = useState(false);
  const isPremium = user?.subscriptionTier === 'premium' || user?.subscriptionTier === 'platinum';
  const selectedZodiac = useMemo(() => ZODIAC_SIGNS.find(sign => sign.id === selectedSign) || ZODIAC_SIGNS[0], [selectedSign]);
  const activeHoroscope = horoscopes[period];
  const transitData = activeHoroscope?.transit_data as { current_transits?: TransitSnapshot; interpretation_basis?: HoroscopeBasis } | undefined;
  const snapshot = transitData?.current_transits;
  const basis = transitData?.interpretation_basis;
  const planetEntries = Object.entries(snapshot?.planets || {});
  const visiblePlanets = showAllTransits ? planetEntries : planetEntries.slice(0, 4);

  useEffect(() => {
    if (isValidSign(requestedSign)) setSelectedSign(requestedSign!);
    const requestedPeriod = searchParams.get('period');
    if (requestedPeriod === 'weekly' || requestedPeriod === 'monthly' || requestedPeriod === 'daily') setPeriod(requestedPeriod);
  }, [requestedSign, searchParams]);

  useEffect(() => {
    let live = true;
    void api.getCurrentUser().then(current => {
      if (!live) return;
      setUser(current);
      if (!isValidSign(requestedSign) && current?.zodiacSign && isValidSign(current.zodiacSign.toLowerCase())) {
        setSelectedSign(current.zodiacSign.toLowerCase());
      }
    }).catch(() => { if (live) setUser(null); });
    return () => { live = false; };
  }, [requestedSign]);

  useEffect(() => {
    const locked = !isPremium && period !== 'daily';
    if (locked) {
      setPeriod('daily');
      return;
    }
    let live = true;
    setLoading(true);
    setError('');
    void api.getHoroscope(selectedSign, period, period === 'daily' ? requestedDate : undefined)
      .then(result => { if (live) setHoroscopes(previous => ({ ...previous, [period]: result })); })
      .catch(() => { if (live) { setHoroscopes(previous => ({ ...previous, [period]: null })); setError('Не удалось получить прогноз. Попробуйте обновить страницу.'); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [selectedSign, period, isPremium, requestedDate]);

  const dateLabel = activeHoroscope?.periodRangeLabel || (requestedDate || new Date().toISOString().slice(0, 10));
  const isExperimentalPeriod = PERIOD_RANGE(period);

  return <main className={styles.page}>
    <header className={styles.topbar}>
      <Link href="/dashboard" className={styles.back}>← <span>Главная</span></Link>
      <Link href="/dashboard" className={styles.brand} aria-label="Mirastros"><span className={styles.brandSeal}>✧</span><span>MIRASTROS</span></Link>
      <Link href="/services/horoscope/methodology" className={styles.methodLink}>Методика <span>↗</span></Link>
    </header>

    <section className={styles.dashboard} aria-label="Гороскоп Mirastros">
      <div className={styles.headingRow}>
          <div><p className={styles.eyebrow}>ЗАПИСЬ НЕБА · {dateLabel}</p><h1>Гороскоп <em>{period === 'daily' ? 'дня' : period === 'weekly' ? 'недели' : 'месяца'}</em></h1></div>
        <SkyDay key={dateLabel} day={requestedDate || new Date().toISOString().slice(0,10)} names={PLANET_NAMES}/>
      </div>

      <nav className={styles.periods} aria-label="Период прогноза">
        {PERIODS.map(item => {
          const locked = !isPremium && item.id !== 'daily';
          return <button key={item.id} type="button" aria-current={period === item.id ? 'page' : undefined}
            className={`${styles.period} ${period === item.id ? styles.periodActive : ''} ${locked ? styles.periodLocked : ''}`}
            onClick={() => locked ? router.push('/subscription') : setPeriod(item.id)}>
            {item.name}{locked && <span aria-hidden="true"> ◈</span>}
          </button>;
        })}
      </nav>

      <div className={`${styles.hero} ${isExperimentalPeriod ? styles.experimental : ''}`}>
        <div className={styles.heroArt} aria-hidden="true">
          <span className={styles.orbit} /><span className={styles.orbitInner} />
          <img key={selectedSign} src={`/zodiac/${selectedSign}.png`} alt="" className={styles.signArt} />
        </div>
        <div className={styles.heroFrame} aria-hidden="true"><i /><i /><i /><i /></div>
        <div className={styles.heroCopy}>
          <p className={styles.heroKicker}>{isExperimentalPeriod ? 'ЭКСПЕРИМЕНТАЛЬНЫЙ ПЕРИОД' : 'СОЛНЕЧНЫЙ ЗНАК · ОБЩИЙ ПРОГНОЗ'}</p>
          <div className={styles.signTitle}><span className={styles.signGlyph}>{selectedZodiac.symbol}</span><h2>{selectedZodiac.name}</h2></div>
          <div className={styles.heroRule}><span>✧</span></div>
          <p className={styles.contentLabel}>{isExperimentalPeriod ? 'Периодическая интерпретация' : 'Символическая тема дня'}</p>
          {loading ? <div className={styles.loading}><span />Сверяем небесные координаты…</div> : error ? <p className={styles.error} role="alert">{error}</p> : activeHoroscope ? <>
            <p className={styles.prediction}>{activeHoroscope.plainText || activeHoroscope.prediction}</p>
            {!isExperimentalPeriod && activeHoroscope.advice && <p className={styles.practice}><span>ШАГ ДЛЯ СЕБЯ</span>{activeHoroscope.advice}</p>}
            {!isExperimentalPeriod && basis?.reflection_question && <p className={styles.question}><span>ВОПРОС ДНЯ</span>{basis.reflection_question}</p>}
          </> : null}
          <button type="button" className={styles.basisToggle} aria-expanded={showBasis} onClick={() => setShowBasis(value => !value)}>
            {showBasis ? 'Скрыть основание' : 'Почему Мирастрос выбрал эту тему?'}<span>{showBasis ? '−' : '+'}</span>
          </button>
          {showBasis && <div className={styles.basisPanel}>
            {isExperimentalPeriod ? <p>Недельный и месячный прогнозы пока используют прежнюю редакционную модель. Они помечены как экспериментальные и не входят в ссылочную методику Mirastros.</p> : <>
              <p>Расчётный факт: Луна в знаке {localizedSign(snapshot?.planets?.moon?.sign)} в контрольный момент {snapshot?.snapshot_time_utc || '12:00'} UTC.</p>
              <p>Правило: солнечный знак считается первым целознаковым домом; дом Луны — разность индексов знаков по кругу зодиака плюс один.</p>
              <p>Это символическая астрологическая интерпретация, не проверенное предсказание события.</p>
            </>}
            <Link href="/services/horoscope/methodology">Открытая методика, формула и границы точности →</Link>
          </div>}
        </div>
      </div>

      {!isExperimentalPeriod && <section className={styles.skyPanel} aria-label="Положения планет">
        <div className={styles.skyHeading}><div><p className={styles.eyebrow}>ЭФЕМЕРИДНЫЙ СНИМОК</p><h2>Планеты в знаках</h2></div><span>12:00 UTC · геоцентрически</span></div>
        <div className={styles.planetRail}>
          {visiblePlanets.map(([key, position]) => <div className={styles.planetFact} key={key}>
            <span className={styles.planetGlyph}>{key === 'sun' ? '☉' : key === 'moon' ? '☾' : '✧'}</span>
            <span className={styles.planetLabel}>{PLANET_NAMES[key] || key}</span>
            <strong>{localizedSign(position.sign)}</strong>
            <small>{Number(position.degree || 0).toFixed(1)}°</small>
          </div>)}
          {!planetEntries.length && <p className={styles.noFacts}>Положения планет пока не получены.</p>}
        </div>
        {planetEntries.length > 4 && <button className={styles.moreFacts} type="button" onClick={() => setShowAllTransits(value => !value)}>{showAllTransits ? 'Свернуть' : 'Все 10 планет'} <span>{showAllTransits ? '−' : '+'}</span></button>}
        <p className={styles.skyNote}>Лунная фаза и освещённость находятся в разделе «Лунный календарь» и не смешиваются с гороскопом.</p>
      </section>}

      <nav className={styles.signPicker} aria-label="Выбрать солнечный знак">
        {ZODIAC_SIGNS.map(sign => <button type="button" key={sign.id} aria-label={`Гороскоп: ${sign.name}`} aria-pressed={selectedSign === sign.id}
          className={`${styles.signChoice} ${selectedSign === sign.id ? styles.signChoiceActive : ''}`} onClick={() => setSelectedSign(sign.id)}>
          <span>{sign.symbol}</span><small>{sign.name}</small>
        </button>)}
      </nav>

      <footer className={styles.footer}><span>Мирастрос показывает астрологический символический взгляд, а не гарантированный прогноз.</span><Link href="/services/lunar">Лунный календарь →</Link></footer>
    </section>
  </main>;
}
