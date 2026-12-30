# Mirastros Daily Horoscope Standard

Edition: `mirastros-solar-daily-1`
Status: reproducible product convention; not independently expert-certified.
Last updated: 2026-11-28.

## Scope

A general Sun-sign daily reading. It is not a natal chart, a personalized transit reading, or a claim of scientifically validated prediction. Reproducibility applies to the ephemeris position and house index. The meaning attached to a position is symbolic editorial interpretation.

## Calculation contract

- Date: requested Gregorian civil date; default is the current UTC date.
- Snapshot: 12:00 UTC on that date.
- Zodiac: tropical.
- Perspective: geocentric.
- Engine: Kerykeion 5.1.12 and `pyswisseph` 2.10.3.2. These versions must remain pinned and be included in deployment metadata.
- Planet positions exposed: Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune and Pluto. Kerykeion three-letter sign abbreviations are normalized to full sign names before interpretation and display. The daily theme trigger is the transiting Moon sign.
- Sign order, with zero-based index: Aries, Taurus, Gemini, Cancer, Leo, Virgo, Libra, Scorpio, Sagittarius, Capricorn, Aquarius, Pisces.
- The selected solar sign is conventionally assigned whole-sign solar house 1. Trigger house is `((moon_sign_index - solar_sign_index) mod 12) + 1`.
- A missing or unrecognized Moon sign must not be replaced with a fabricated value. Return a neutral unavailable basis and expose the calculation failure to logs/operations.

## Interpretive map

Each house has one Mirastros theme, reflection question and small practice. Themes are a product editorial vocabulary, not a universal attribution:

1. Identity and initiative
2. Personal resources and values
3. Communication, learning and nearby tasks
4. Home, roots and inner stability
5. Creativity, joy and self-expression
6. Daily rhythm and useful skills
7. Partnership and dialogue
8. Trust, shared resources and change
9. Learning, worldview and new horizons
10. Long-term goals and contribution
11. Friendship, communities and future plans
12. Quiet, recovery and inner life

The output must state the observed Moon sign and degree, date, reference time, solar sign, derived solar house, and the symbolic theme. Do not imply that the Moon sign proves a real-world event will occur.

## Excluded unsupported content

Do not show pseudo-precision ratings for love, money, career or health; lucky numbers or colors; arbitrary favorable time windows; compatibility claims; or Moon illumination/phase in the horoscope. Moon phase and illumination belong to the Lunar Calendar. Weekly/monthly implementations are legacy experimental products and are outside this edition until separately versioned and documented.

## Public references

- Swiss Ephemeris project information and documentation: <https://www.astro.com/swisseph/swephinfo_e.htm>
- Kerykeion source and documentation: <https://github.com/g-battaglia/kerykeion>
- Kerykeion 5.1.12 package record: <https://pypi.org/project/Kerykeion/5.1.12/>

These references document calculation software, not the Mirastros interpretive convention. Kerykeion and Swiss Ephemeris licensing terms must be reviewed for the deployment and commercial distribution model. A public formula and versioned method make results inspectable; neither guarantees expert endorsement or universal astrological agreement.

## Design contract

The Horoscope section uses a warm gold and violet celestial palette, differentiated from the Matrix and Tarot palettes. Keep the Sun-sign artwork intact and visible, frame the daily reading as an illuminated observatory panel, and use restrained orbit and breathing motion. Main action and daily meaning remain compact on mobile; planetary data and calculation details are secondary and expandable. Respect `prefers-reduced-motion` and safe areas. Do not borrow the Lunar Calendar's phase/illumination visual as a horoscope metric.

### Быстрый просмотр

HoroscopeQuickView обращается к серверной методике через общий клиент. Дублирующий маршрут Next.js со случайной генерацией удалён. Недоступность API не даёт оснований формировать запасной прогноз из случайных текстов.

## Персональный слой personal-sky-1

Общий прогноз по солнечному знаку остаётся на 12:00 UTC. Для личного обзора берём сохранённые долготы карты и движущиеся тела на 08:00, 14:00, 20:00 местного дня. При отсутствии зоны используется UTC. Неоднозначные и пропущенные местные моменты исключаются. По кратчайшей дуге ищем ближайшие 0°, 60°, 90°, 120° и 180°, оставляем орбис до 2° включительно, сортируем по орбису. Это три среза дня. Точный момент наступления аспекта между ними неизвестен. Вопрос для дневника является редакционной подсказкой.
