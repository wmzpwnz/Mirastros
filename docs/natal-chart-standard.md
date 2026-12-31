# Mirastros Natal Chart Standard

## Purpose and claim

The first release is a **reproducible implementation of Western tropical natal astrology**, not a claim that one interpretive school is universally accepted or scientifically validated. A reader can inspect the exact birth inputs and calculation convention and reproduce the same chart with a compatible engine.

## Calculation contract, edition 2

- Input is the civil date and **local wall-clock time** recorded at the birthplace, plus the selected place's latitude and longitude.
- Birth time is accepted at minute precision, matching the calculation engine's input precision; seconds are rejected rather than recorded but ignored.
- Place search returns an explicit choice; the client must never silently substitute default coordinates.
- `tzfpy` maps coordinates to an IANA time-zone identifier. Python `ZoneInfo` applies the time-zone rules for the birth date. Nonexistent and ambiguous local times at a clock transition are rejected with an explanation; the service must not silently choose an offset.
- Kerykeion is pinned at `5.1.12`; its Swiss Ephemeris binding (`pyswisseph`) is pinned at `2.10.3.2`. The engine receives the resolved IANA time zone, tropical zodiac, apparent geocentric perspective, and Placidus house code (`P`). The engine and ephemeris versions, time-zone database edition, resolved time zone, UTC instant, and coordinates are persisted with the chart.
- The north node is the mean lunar node; the south node is calculated as its opposite point.
- A change to calculation semantics increments `calculation_version`. Stored charts with an earlier or missing version are recomputed from the user's saved birth inputs when the user requests their chart.
- A calculation error must remain visible as an error. Never replace a missing house with House 1, invent a noon birth time, or fall back to a different city or house system without telling the user.

## Reading contract

- Geometry and positions are calculated data. Interpretive text is a separate editorial/AI layer and cannot modify positions, houses, or aspects.
- Every interpretive statement is framed as a symbolic lens for reflection, not a fixed trait, diagnosis, or guaranteed prediction.
- The first reading explains Sun, Moon, and Ascendant, then planets by sign and house, then major aspects. Each item states what the symbol represents, how the sign modifies its expression, and which life area the house describes.
- An unknown birth time must not produce a full wheel with invented angles or houses. A future date-only mode may show only positions that are stable for the civil day and label any sign that changes during that day as uncertain.
- Method disclosure stays available from the result: local birth input, chosen place/coordinates, resolved time zone, UTC conversion, zodiac, house system, calculation engine/version, and chart edition.

## Naming and responsible reference

Use the user-facing label **«Натальная карта · тропическая система, дома Плацидуса»**. Do not call the reading “the universal method” or “scientifically proven”. A professional reference requires the edition, calculation engine/version, input time convention, time zone, coordinates, and house system; citing only “Mirastros” is not enough to reproduce a chart.

## Known implementation boundary

This release currently requires a known birth time for a full chart. Public entry points that allow an unknown time must continue to describe only the limited Sun/Moon/day-level result they actually calculate; they must not imply that houses or Ascendant are available. A separately designed date-only chart remains future work.

## Access

The basic natal chart calculation, saved result, wheel, planetary positions, houses,
and aspects are available to every authenticated account, including the free tier.
The calculation is not a subscription feature. Paid tiers may offer separate
astrological services or extended editorial/AI interpretation, but they must not
block opening or recalculating the base chart.

## Commercial dependency gate

The repository pins Kerykeion `5.1.12`; its published package metadata identifies its license as **AGPL-3.0**. It depends on Swiss Ephemeris through `pyswisseph`, which also has licensing terms that require review for commercial use. Before presenting this implementation as a closed-source commercial product, have the deployment/licensing model reviewed and either comply with the applicable licenses or select an appropriately licensed calculation engine. This technical specification does not grant a commercial license.

## Edition 3 · mirastros-natal-3

The previous reader relied on an optional aspects_list field. Edition 3 uses the ten extracted planetary longitudes. For each unordered pair use the shorter arc on the circle. Retain the nearest of 0, 60, 90, 120 and 180 degrees if its absolute difference is at most 6 degrees before rounding. This fixed orb is a Mirastros convention. Applying/separating is left unknown. Test cases include 358° and 2° (conjunction, orb 4°), 2° and 98° (square, orb 6°), and 2° and 98.001° (excluded). Existing charts follow the version refresh policy above. No independent review is claimed.

## Presentation revision 4 · optional celestial sphere

The calculation remains mirastros-natal-3. Both views share the longitude conversion and the whitelist of supplied aspect types. For ecliptic longitude L and first cusp A, the scene places a marker at (−r cos(L−A), −r sin(L−A), 0) before tilt and rotation. Angles in the formula are converted to radians. The Three.js vertical axis points up, opposite to SVG. With A = 2°, L = 2° is left and L = 92° is down.

Radius can vary to separate close markers. The arc height, marker sizes, decorative stars and lighting are illustrative. This diagram does not encode physical distances, latitude, visibility or the sky as seen by an observer. The projected separation on screen must never be used to calculate an aspect. Selecting a body filters existing pairs in either order. Missing pairs remain absent. The list supports selection even when projected markers overlap.

## Presentation revision 5 · house sectors and navigation

The calculation remains mirastros-natal-3. Use the supplied house of the selected planet and the numbered cusps. For house h, start at cusp h and sample 33 longitudes from start to start + ((next − start + 360) mod 360), wrapping house 12 to 1. Do not draw a band if either cusp is missing or the span falls outside (0°, 180°). A cusp at 352° followed by 19° spans 27°. The annulus has illustrative radii 0.693 and 0.83. The flat diagram marks the starting cusp. Aspect navigation uses only the supplied pairs and their stored orbs. Displayed angles 0°, 60°, 90°, 120° and 180° are reference angles.

A recalculation updates calculated_at and updated_at together in UTC. The [Tarot link](linked-experiences-review.md) is a saved reference to one calculation. It has no effect on houses, aspects or the distribution of cards.

## Действующая редакция mirastros-natal-5

Вход остаётся поминутным. ZoneInfo переводит местное время в UTC с учётом секунд исторического смещения. Два варианта fold проверяются обратным переводом. При нуле или двух разных допустимых моментах расчёт останавливается. Дома считаются на этом UTC, планеты и средний узел получают те же дату, часы, минуты и секунды в одном вызове Kerykeion с tz_str=UTC. Ранее повторная конвертация через pytz округляла смещение до минут. Сохранённые результаты автоматически не меняются.

[Семь карт](../apps/web/public/natal-checks-v5.json) воспроизводятся командой `PYTHONPATH=. python compare_sky.py` из apps/backend с astronomy-engine==2.1.19. Максимальное расхождение среди 70 долгот 0,004292° с округлением вверх. Тесты в tests/test_sky_standard.py отдельно проверяют местный полдень в Париже (1900), Москве и Катманду (1910), Монровии (1971), перевод часов в Нью-Йорке, пропущенный день в Апиа и получасовой переход на Лорд-Хау. Правила [IANA tzdb](https://www.iana.org/time-zones) для старых дат могут уточняться. Для спорного места нужно сверить историческую юрисдикцию.

## Архив mirastros-natal-4

Старые результаты остаются в редакции, указанной в их метаданных. В новой редакции ASC и MC берутся из углов Swiss Ephemeris отдельно от куспидов I и X. Разница существенна для равных домов и целых знаков. Поддержаны Плацидус, Кох, равные дома от ASC, целые знаки, Кампанус и Региомонтан. Если система на широте не определена, пользователь выбирает другую явно.

[Контрольные карты и промежуточные значения](../apps/web/public/natal-checks-v4.json) воспроизводятся на коммите 716820d из apps/backend командой `python compare_sky.py` с дополнительной зависимостью astronomy-engine==2.1.19. Сравниваем эклиптические долготы десяти тел на один момент UTC. Ошибка равна модулю кратчайшего угла между результатами. Порог проекта 0,02° на каждую долготу.

| Место и местное время | Система | Наибольшее отклонение |
|---|---|---|
| Дашогуз 13.04.1990 05:00 | Плацидус | 0,001252° и менее |
| Лондон 01.01.2000 12:00 | Целые знаки | 0,003119° и менее |
| Тромсё 21.06.2024 08:00 | Равные | 0,003296° и менее |

Оба движка получают один UTC из Mirastros. Эта проверка оставляет открытыми вопросы истории часовых поясов, правильности координат, углов карты, домов и трактовок. Справочные материалы доступны в [Swiss Ephemeris](https://www.astro.com/swisseph/swephprg.htm) и [Astronomy Engine](https://github.com/cosinekitty/astronomy).

## Соляр solar-2 и хорар horary-2

Основа sky-1 использует тропические геоцентрические положения Moshier, UT, географические координаты места и его зону IANA. Возвращение ищется функцией solcross_ut по натальной долготе Солнца в выбранном местном году. Проверка отклонения после поиска допускает максимум 0,00001°. При двух пересечениях сохраняем оба и выбираем ближайшее к ожидаемому числу тропических лет от рождения. При отсутствии пересечения или неоднозначном местном времени рождения пользователь получает пояснение.

Хорар фиксирует момент получения вопроса сервисом в UTC и строит дома по выбранному пользователем месту. Местное время приводится в выгрузке. Карта не определяет сроки событий. Контрольные проверки находятся в tests/test_sky_standard.py.

## Дополнительная сверка geometry-1

[Открытые ожидаемые значения](../apps/web/public/geometry-1.json) получены отдельным скриптом [reference_geometry.py](../apps/backend/reference_geometry.py). В скрипте нет обращения к Mirastros, Kerykeion или Swiss Ephemeris. Для повторной генерации требуется astronomy-engine==2.1.19. Входы с фиксированным смещением заданы вручную. В тесте [test_geometry.py](../apps/backend/tests/test_geometry.py) сервис независимо определяет UTC по координатам и гражданскому времени. Внешней рецензии формул ещё нет.

Местное звёздное время получается из гринвичского с поправкой на долготу. Наклон эклиптики извлекается из матрицы перехода от истинного экватора даты к эклиптике даты. ASC определяется пересечением с восточным горизонтом, MC с меридианом. Для равных домов от ASC и для целых знаков шаг составляет 30°. Для Региомонтануса делим экватор, для Кампануса первый вертикал. Через точку деления и север горизонта проводим большой круг, затем пересекаем его с эклиптикой. Плацидус проверяется делением собственной полудуги точки на трети с итерацией прямого восхождения. Кох использует полудугу точки MC. Ниже указаны верхние границы наблюдавшейся разницы, округлённые вверх.

| Место | Систем | Максимум по ASC, MC и куспидам | Отклонение соляра 2027 |
|---|---:|---:|---:|
| Дашогуз | 6 | 0,000030° | 23 с |
| Лондон | 6 | 0,000060° | 19 с |
| Тромсё | 2 | 0,000028° | 15 с |
| Сидней | 6 | 0,000015° | 11 с |
| Буэнос-Айрес | 6 | 0,000031° | 5 с |

Для соляра отдельный движок определяет собственную видимую натальную долготу Солнца и ищет её повтор в интервале вокруг годовщины. Порог сопоставления между движками 300 секунд, для геометрии 0,02°. Внутренняя невязка solar-2 проверяется отдельно. Полярный случай проверяет только равные дома и целые знаки. Этот набор не подтверждает историческое смещение для произвольной местности и даты.

## Печатный паспорт

Раздел «Методика» открывает печать через системное окно браузера. При наличии соответствующей функции в браузере или ОС можно сохранить PDF. Печатный документ собирается локально из рассчитанной карты. Он содержит положения планет, узлы, ASC, MC, двенадцать куспидов, аспекты и орбисы, данные о расчётном движке и редакции. Величины округлены до пяти десятичных знаков. Недостающие численные значения обозначаются прочерком. Печать не запускает повторный расчёт.

По умолчанию момент рождения, зона и координаты скрыты. Человек может добавить их отдельно для воспроизведения карты. После завершения печати флажок сбрасывается. Имя, идентификаторы профиля и текст толкования в печать не входят. При передаче отчёта учитывайте, что сами положения планет могут помочь восстановить дату рождения. Выгрузка JSON по-прежнему содержит точные исходные параметры.
