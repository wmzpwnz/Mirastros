'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '../../../services/api';
import type { NatalChart, User, WelcomePlace } from '../../../types';
import { NatalReport } from '../../../components/natal/NatalReport';
import { PlanetLinks } from '../../../components/natal/PlanetLinks';
import { NatalSky } from '../../../components/natal/NatalSky';
import styles from './natal.module.css';

const SIGNS: Record<string, string> = {
  Aries: 'Овен', Taurus: 'Телец', Gemini: 'Близнецы', Cancer: 'Рак', Leo: 'Лев', Virgo: 'Дева',
  Libra: 'Весы', Scorpio: 'Скорпион', Sagittarius: 'Стрелец', Capricorn: 'Козерог', Aquarius: 'Водолей', Pisces: 'Рыбы',
};
const PLANETS: Record<string, { name: string; glyph: string; lens: string }> = {
  sun: { name: 'Солнце', glyph: '☉', lens: 'Самовыражение и чувство собственного пути' },
  moon: { name: 'Луна', glyph: '☾', lens: 'Эмоциональные потребности и привычный способ искать опору' },
  mercury: { name: 'Меркурий', glyph: '☿', lens: 'Мышление, любопытство и обмен идеями' },
  venus: { name: 'Венера', glyph: '♀', lens: 'Симпатии, близость и то, что вы цените' },
  mars: { name: 'Марс', glyph: '♂', lens: 'Инициатива, напор и способ действовать' },
  jupiter: { name: 'Юпитер', glyph: '♃', lens: 'Расширение кругозора и поиск возможностей' },
  saturn: { name: 'Сатурн', glyph: '♄', lens: 'Ответственность, границы и мастерство' },
  uranus: { name: 'Уран', glyph: '♅', lens: 'Самостоятельность и тяга к обновлению' },
  neptune: { name: 'Нептун', glyph: '♆', lens: 'Воображение, идеалы и восприимчивость' },
  pluto: { name: 'Плутон', glyph: '♇', lens: 'Глубокие перемены и работа с тем, что скрыто' },
  north_node: { name: 'Северный узел', glyph: '☊', lens: 'Точка роста и опыт, который постепенно осваивается' },
  south_node: { name: 'Южный узел', glyph: '☋', lens: 'Привычные модели и уже знакомый способ действовать' },
};
const ASPECTS: Record<string, string> = {
  conjunction: 'Соединение', opposition: 'Оппозиция', trine: 'Трин', square: 'Квадрат', sextile: 'Секстиль',
  Conjunction: 'Соединение', Opposition: 'Оппозиция', Trine: 'Трин', Square: 'Квадрат', Sextile: 'Секстиль',
};
const SIGN_LENSES: Record<string, string> = {
  Aries: 'инициативно и прямо', Taurus: 'основательно и чувственно', Gemini: 'через вопросы и обмен идеями', Cancer: 'заботливо и чутко',
  Leo: 'творчески и щедро', Virgo: 'внимательно к деталям и пользе', Libra: 'через диалог и поиск равновесия', Scorpio: 'глубоко и проницательно',
  Sagittarius: 'с интересом к новым горизонтам', Capricorn: 'последовательно и ответственно', Aquarius: 'независимо и оригинально', Pisces: 'образно и восприимчиво',
};
const HOUSE_LENSES: Record<number, string> = {
  1: 'самопрезентации и первых шагов', 2: 'личных ресурсов и ценностей', 3: 'обучения и повседневного общения', 4: 'дома, корней и внутренней опоры',
  5: 'творчества, игры и самовыражения', 6: 'навыков, труда и повседневного ритма', 7: 'партнёрства и близкого диалога', 8: 'общих ресурсов и глубоких перемен',
  9: 'поиска смысла и расширения кругозора', 10: 'призвания и видимого вклада', 11: 'дружбы, сообществ и будущих замыслов', 12: 'тишины, восстановления и внутренней жизни',
};

const SIGN_ABBREVIATIONS: Record<string, string> = {
  Ari: 'Aries', Tau: 'Taurus', Gem: 'Gemini', Can: 'Cancer', Leo: 'Leo', Vir: 'Virgo',
  Lib: 'Libra', Sco: 'Scorpio', Sag: 'Sagittarius', Cap: 'Capricorn', Aqu: 'Aquarius', Pis: 'Pisces',
};
function signName(sign?: string) {
  if (!sign) return '—';
  const normalized = sign[0]?.toUpperCase() + sign.slice(1).toLowerCase();
  const fullName = SIGN_ABBREVIATIONS[normalized] || normalized;
  return SIGNS[fullName] || sign;
}
function degrees(value?: number) {
  if (!Number.isFinite(value)) return '';
  const totalMinutes = Math.max(0, Math.round((value as number) * 60));
  const whole = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${whole}°${String(minutes).padStart(2, '0')}′`;
}
function placeFromProfile(user: User | null): WelcomePlace | null {
  const location = user?.birthLocation;
  if (!location || typeof location !== 'object' || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude) || !location.city) return null;
  return { city: location.city, country: location.country || '', latitude: location.latitude, longitude: location.longitude, label: [location.city, location.country].filter(Boolean).join(', ') };
}

type ChartView = 'overview' | 'planets' | 'aspects' | 'passport';

const systems:Record<string,string>={placidus:'Плацидус',equal:'Равные дома',whole_sign:'Целые знаки',koch:'Кох',campanus:'Кампанус',regiomontanus:'Региомонтанус'};
export default function NatalChartPage() {
  const [user, setUser] = useState<User | null>(null);
  const [system,setSystem]=useState('placidus');
  const [chart, setChart] = useState<NatalChart | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [placeQuery, setPlaceQuery] = useState('');
  const [place, setPlace] = useState<WelcomePlace | null>(null);
  const [places, setPlaces] = useState<WelcomePlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState('');
  const [focused, setFocused] = useState(false);
  const [selectedPlanet, setSelectedPlanet] = useState('sun');
  const [showMethod, setShowMethod] = useState(false);
  const [chartView, setChartView] = useState<ChartView>('overview');

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const current = await api.getCurrentUser();
        if (!live) return;
        setUser(current);
        setDate(current?.birthDate || '');
        setTime(current?.birthTime ? String(current.birthTime).slice(0, 5) : '');
        const savedPlace = placeFromProfile(current);
        if (savedPlace) { setPlace(savedPlace); setPlaceQuery(savedPlace.label); }
        if (current) {
          const saved = await api.getNatalChart();
          if (live && saved) {setChart(saved);setSystem(saved.calculationMetadata?.house_system||'placidus');}
        }
      } catch { /* The form remains usable with explicitly entered birth data. */ }
      finally { if (live) setLoading(false); }
    })();
    return () => { live = false; };
  }, []);

  const planets = chart?.planets || {};
  const ascendant = chart?.ascendant || chart?.houses?.find(house => house.number === 1) || chart?.houses?.[0];
  const bigThree = useMemo(() => [
    { key: 'sun', label: 'Солнце', value: planets.sun, note: 'Ваш центр и направление самовыражения' },
    { key: 'moon', label: 'Луна', value: planets.moon, note: 'Ваши чувства и внутренние потребности' },
    { key: 'ascendant', label: 'Асцендент', value: ascendant, note: 'Первое движение навстречу миру' },
  ], [planets, ascendant]);

  const searchPlaces = async () => {
    const query = placeQuery.trim();
    if (query.length < 3) { setError('Введите хотя бы три буквы города и нажмите «Найти»'); return; }
    setSearching(true); setError(''); setPlaces([]); setPlace(null);
    try { setPlaces(await api.searchBirthplaces(query)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Не удалось найти город. Попробуйте ещё раз.'); }
    finally { setSearching(false); }
  };

  const calculate = async () => {
    if (!date || !time || !place) {
      setError(!place ? 'Выберите точный город рождения из результатов поиска.' : 'Укажите дату и местное время рождения.');
      return;
    }
    setCalculating(true); setError('');
    try {
      const next = await api.calculateNatalChart({
        name: user?.fullName || 'Путник', birthDate: date,
        birthTime: time.length === 5 ? `${time}:00` : time,
        latitude: place.latitude, longitude: place.longitude,
        city: place.city, country: place.country, houseSystem: system, generateInterpretation: false,
      });
      setChart(next);
      setSelectedPlanet('sun');
      setChartView('overview');
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      setError(message.includes('Требуется авторизация')
        ? 'Войдите в аккаунт — базовый расчёт натальной карты бесплатный.'
        : message || 'Не удалось построить карту. Проверьте данные рождения.');
    }
    finally { setCalculating(false); }
  };

  const selectedInfo = selectedPlanet === 'ascendant'
    ? { name: 'Асцендент', glyph: '↗', lens: 'Первое впечатление и способ входить в новые обстоятельства' }
    : PLANETS[selectedPlanet] || PLANETS.sun;
  const selectedPosition = selectedPlanet === 'ascendant'
    ? (ascendant ? { ...ascendant, house: 1 } : undefined)
    : planets[selectedPlanet];
  const selectedSign = Object.keys(SIGNS).find(sign => signName(selectedPosition?.sign) === SIGNS[sign]);
  const selectedHouse = selectedPosition?.house;

  if (loading) return <main className={styles.loading}><span className={styles.loadingStar}>✧</span><p>Собираем небесную карту</p></main>;

  return <main className={styles.page}>
    <header className={styles.topbar}>
      <Link href="/dashboard" className={styles.back}>← <span>Главная</span></Link>
      <div className={styles.brand}><span className={styles.brandMark}>✧</span><span>МИРАСТРОС</span></div>
      <button type="button" className={styles.methodTop} onClick={() => chart ? setChartView('passport') : setShowMethod(v => !v)}>{chart ? 'Методика' : 'О методе'}</button>
    </header>

    {!chart ? <section className={styles.entry}>
      <div className={styles.entryIntro}>
        <div className={styles.entryArtwork}><img src="/images/portals/natal.webp" alt="" /></div>
        <div className={styles.entryCopy}>
          <p className={styles.eyebrow}>Атлас рождения · доступен бесплатно</p>
          <h1>Небо <em>рождения</em></h1>
          <p className={styles.lede}>Планеты, знаки, дома и связи между ними — собранные в одну понятную карту.</p>
          <div className={styles.standardTag}><span>♒</span> Тропический зодиак <i /> {systems[system]} <i /> Геоцентрическая карта</div>
          <Link href="/services/natal/methodology" className={styles.methodologyInline}>Как устроен расчёт <span>→</span></Link>
          {showMethod && <p className={styles.methodHint}>Положения рассчитываются по местному времени рождения, выбранным координатам и историческому часовому поясу. Толкование не изменяет расчётные данные.</p>}
        </div>
      </div>
      <form className={styles.formCard} onSubmit={event => { event.preventDefault(); void calculate(); }}>
        <div className={styles.formHeading}><span>✦</span><div><p className={styles.eyebrow}>Три точные опоры</p><h2>Данные рождения</h2></div></div>
        <div className={styles.fields}>
          <label className={styles.field}><span>Дата</span><input type="date" value={date} onChange={e => setDate(e.target.value)} required /></label>
          <label className={styles.field}><span>Система домов</span><select style={{background:'#101627',color:'#f5dfb9',padding:8,borderRadius:6,width:'100%'}} value={system} onChange={e=>setSystem(e.target.value)}>{Object.entries(systems).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
          <label className={styles.field}><span>Местное время</span><input type="time" value={time} onChange={e => setTime(e.target.value)} required /><small>Время на часах в городе рождения. Без него нельзя точно определить дома и Асцендент.</small></label>
          <div className={styles.field}>
            <span>Город рождения</span>
            <div className={styles.placeSearch}><input value={placeQuery} placeholder="Например, Казань, Россия" onChange={e => { setPlaceQuery(e.target.value); setPlace(null); setPlaces([]); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void searchPlaces(); } }} aria-label="Город рождения" /><button type="button" onClick={() => void searchPlaces()} disabled={searching}>{searching ? 'Ищем…' : 'Найти'}</button></div>
            {places.length > 0 && <ul className={styles.placeList}>{places.map((item, i) => <li key={`${item.latitude}:${item.longitude}:${i}`}><button type="button" onClick={() => { setPlace(item); setPlaceQuery(item.label); setPlaces([]); setError(''); }}>{item.label}<span>Выбрать →</span></button></li>)}</ul>}
            {place && <small className={styles.placeConfirmed}>✦ {place.label} · координаты и часовой пояс выбраны</small>}
            {!place && <small>Выберите точное место из списка, чтобы не подменять координаты.</small>}
          </div>
        </div>
        <div className={styles.dataNote}><span>✧</span><p>Время вводится как местное историческое время. Сохранённая карта доступна в вашем профиле.</p></div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.primary} type="submit" disabled={calculating}>{calculating ? <><span className={styles.spin}>✧</span> Строим карту…</> : <>Построить мою карту <span>→</span></>}</button>
        <p className={styles.formNote}>{user ? 'Бесплатный расчёт · данные сохранятся в вашей истории' : <>Бесплатно · <Link href="/auth/login">войдите в аккаунт</Link> для расчёта</>}</p>
      </form>
    </section> : <section className={styles.result}>
      <header className={styles.chartHeader}>
        <div><p className={styles.eyebrow}>Личный небесный атлас</p><h1>Карта <em>рождения</em></h1><p>Начните с трёх опор, затем откройте планеты и связи.</p></div>
        <button type="button" className={styles.editData} onClick={() => { setChart(null); setChartView('overview'); }}><span>＋</span> Изменить данные</button>
      </header>
      <nav className={styles.chartNav} aria-label="Разделы натальной карты">
        {([
          ['overview', 'Обзор', '✧'],
          ['planets', 'Планеты', '☉'],
          ['aspects', 'Аспекты', '⌁'],
          ['passport', 'Методика', '⌖'],
        ] as const).map(([key, label, glyph]) => <button type="button" key={key} className={chartView === key ? styles.navActive : ''} aria-label={key === 'passport' ? 'Паспорт расчёта' : label} aria-pressed={chartView === key} onClick={() => setChartView(key)}><span aria-hidden="true">{glyph}</span>{label}</button>)}
      </nav>

      {chartView === 'overview' && <div className={styles.overview}>
        <section className={styles.wheelPanel}>
          <NatalSky chart={chart} names={PLANETS} selected={focused ? selectedPlanet : undefined} onSelect={key => {
            setFocused(!focused || key !== selectedPlanet);
            setSelectedPlanet(key);
          }} />
        </section>
        <section className={styles.summaryPanel}>
          <div className={styles.panelHead}><span>ТРИ ОПОРЫ ВАШЕЙ КАРТЫ</span><Link href="/services/natal/methodology">О методе ↗</Link></div>
          <div className={styles.bigThree}>{bigThree.map(item => <button key={item.key} className={`${styles.bigItem} ${selectedPlanet === item.key ? styles.bigSelected : ''}`} onClick={() => { setSelectedPlanet(item.key); setFocused(item.key !== "ascendant"); }} aria-pressed={selectedPlanet === item.key}>
            <span className={styles.bigGlyph}>{item.key === 'ascendant' ? '↗' : PLANETS[item.key]?.glyph}</span><span className={styles.bigLabel}>{item.label}</span><strong>{signName(item.value?.sign)}</strong>
          </button>)}</div>
          <div className={styles.interpretation} aria-live="polite">
            <div className={styles.interpretationKicker}>{selectedInfo.name.toUpperCase()} · {selectedHouse ? `ДОМ ${selectedHouse}` : 'ЗНАК'}</div>
            <h2>{signName(selectedPosition?.sign)} <span>{degrees(selectedPosition?.degree)}</span></h2>
            {selectedPosition ? <><p><b>{selectedInfo.lens}.</b> В знаке {signName(selectedPosition.sign)} эта тема может проявляться {SIGN_LENSES[selectedSign || ''] || 'характерным для знака образом'}{selectedHouse ? <>; {selectedHouse}-й дом связывает её с темой {HOUSE_LENSES[selectedHouse] || 'личного опыта'}</> : ''}.</p><p className={styles.reflection}>Где вы уже замечаете эту тему в своей жизни?</p></> : <p>Эта позиция не найдена в расчётных данных карты.</p>}
          </div>
          {focused && <details className={styles.connections}>
            <summary>Почему подсвечены эти связи?</summary>
            <PlanetLinks key={selectedPlanet+chart.calculatedAt} chart={chart} planet={selectedPlanet} names={PLANETS} labels={ASPECTS} onSelect={setSelectedPlanet} />
            <button onClick={() => setFocused(false)}>Показать все линии</button>
          </details>}
          <div className={styles.summaryFooter}><span>Выберите планету или одну из трёх опор</span><span>✦ Карта доступна бесплатно</span></div>
        </section>
      </div>}

      {chartView === 'planets' && <section className={styles.detailView}>
        <div className={styles.viewHeading}><div><p className={styles.eyebrow}>Чтение карты</p><h2>Планеты и сферы жизни</h2></div><span>Нажмите на планету, чтобы увидеть её значение</span></div>
        <div className={styles.planetLayout}>
          <div className={styles.planetGrid}>{Object.entries(PLANETS).map(([key, info], i) => {
            const position = planets[key];
            if (!position) return null;
            return <button key={key} className={`${styles.planetCard} ${selectedPlanet === key ? styles.planetActive : ''}`} onClick={() => {setSelectedPlanet(key);setFocused(true)}} aria-pressed={selectedPlanet === key}>
              <span className={styles.planetGlyph}>{info.glyph}</span><span className={styles.planetName}>{info.name}</span><strong>{signName(position.sign)}</strong><small>{position.house ? `${position.house}-й дом` : 'Дом не указан'} · {degrees(position.degree)}</small><i>{String(i + 1).padStart(2, '0')}</i>
            </button>;
          })}</div>
          <div className={styles.planetReading}><span className={styles.readingGlyph}>{selectedInfo.glyph}</span><p className={styles.eyebrow}>Символическая трактовка</p><h3>{selectedInfo.name} в знаке {signName(selectedPosition?.sign)}</h3><p>{selectedInfo.lens}. Такое положение может проявляться {SIGN_LENSES[selectedSign || ''] || 'свойственным знаку образом'}{selectedHouse ? <>; {selectedHouse}-й дом связан с темой {HOUSE_LENSES[selectedHouse] || 'личного опыта'}</> : ''}.</p><p className={styles.reflection}>Наблюдение для себя: где эта тема проявляется сейчас?</p></div>
        </div>
      </section>}

      {chartView === 'aspects' && <section className={styles.detailView}>
        <div className={styles.viewHeading}><div><p className={styles.eyebrow}>Взаимодействие положений</p><h2>Аспекты карты</h2></div><span>Геометрические углы между планетами · показаны данные расчёта</span></div>
        <div className={styles.aspectGrid}>{chart.aspects.map((aspect, i) => <article className={styles.aspectCard} key={`${aspect.planet1}-${aspect.type}-${aspect.planet2}`}><span className={styles.aspectNumber}>{String(i + 1).padStart(2, '0')}</span><div><strong>{PLANETS[aspect.planet1.toLowerCase()]?.name || aspect.planet1} <i>✧</i> {PLANETS[aspect.planet2.toLowerCase()]?.name || aspect.planet2}</strong><p>{ASPECTS[aspect.type] || aspect.type} · орбис {Number(aspect.orb).toFixed(1)}°</p></div></article>)}{chart.aspects.length === 0 && <p className={styles.noAspects}>В этой карте нет аспектов, прошедших пороги выбранной системы расчёта.</p>}</div>
      </section>}

      {chartView === 'passport' && <section className={styles.methodPanel}>
        <div><p className={styles.eyebrow}>Открытая методика · редакция 4</p><h2>Паспорт расчёта</h2><NatalReport chart={chart} names={PLANETS} aspects={ASPECTS} sign={signName} system={systems[chart.calculationMetadata?.house_system || ""]}/><a download="mirastros-natal.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({...chart,userId:undefined,id:undefined},null,2))}>Скачать личную карту с координатами · JSON ↓</a><p>Положения рассчитаны для местного времени выбранного места рождения и переведены в UTC с учётом исторических правил часового пояса.</p><Link href="/services/natal/methodology" className={styles.methodologyLink}>Полная методика и формат цитирования <span>→</span></Link></div>
        <dl><div><dt>Редакция расчёта</dt><dd>{chart.calculationMetadata?.version || 'Не указана для этой карты'}</dd></div><div><dt>Зодиак</dt><dd>Тропический</dd></div><div><dt>Перспектива</dt><dd>Геоцентрическая · видимые положения</dd></div><div><dt>Система домов</dt><dd>{systems[chart.calculationMetadata?.house_system||'']||'Не указана'}</dd></div><div><dt>Лунный узел</dt><dd>{chart.calculationMetadata?.lunar_node || 'Средний узел'}</dd></div><div><dt>Часовой пояс</dt><dd>{chart.calculationMetadata?.birth_timezone || 'Уточняется для сохранённой карты'}</dd></div><div><dt>База часовых поясов</dt><dd>{chart.calculationMetadata?.timezone_database_version || '—'}</dd></div><div><dt>Момент UTC</dt><dd>{chart.calculationMetadata?.birth_datetime_utc ? new Date(chart.calculationMetadata.birth_datetime_utc).toISOString().replace('T', ' ').slice(0, 19) : '—'}</dd></div><div><dt>Координаты</dt><dd>{chart.calculationMetadata?.coordinates ? `${chart.calculationMetadata.coordinates.latitude.toFixed(4)}, ${chart.calculationMetadata.coordinates.longitude.toFixed(4)}` : '—'}</dd></div><div><dt>Движок</dt><dd>{chart.calculationMetadata?.engine || 'Kerykeion'} {chart.calculationMetadata?.engine_version || ''}</dd></div><div><dt>Эфемериды</dt><dd>{chart.calculationMetadata?.ephemeris || 'Swiss Ephemeris'} {chart.calculationMetadata?.ephemeris_version || ''}</dd></div></dl>
      </section>}
      <p className={styles.disclaimer}>Расчётные положения отделены от символического толкования. Астрология — инструмент самонаблюдения, не диагноз и не гарантия события.</p>
    </section>}

    <footer className={styles.footer}><span>МИРАСТРОС · ЛИЧНЫЙ НЕБЕСНЫЙ АТЛАС</span><Link href="/history">Моя история →</Link><Link href="/services">Все направления</Link></footer>
  </main>;
}
