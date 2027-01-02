"""Small public fixture, not a relevance benchmark for an entire library."""
import asyncio
from time import perf_counter
from statistics import median
from app.services.dense import dense
from app.services.rag import rag_service
from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, engine

CASES = [
    ("tarot", "Где за фигурой виден мост?", "Five of Cups"),
    ("tarot", "На какой карте людей переправляют через реку?", "Six of Swords"),
    ("tarot", "Кто наблюдает за парусниками с высоты?", "Three of Wands"),
    ("dreams", "Что означает возводить жилище?", "House"),
    ("dreams", "Что означает чистая вода?", "Water"),
    ("dreams", "Что сулит удачный переход через мост?", "Bridge"),
    ("dreams", "К чему снятся корабли?", "Ship"),
    ("dreams", "Что значит сад с цветами?", "Garden"),
    ("dreams", "О чём говорит дорога, обсаженная деревьями?", "Road"),
    ("dreams", "Что означает лес с пышной листвой?", "Forest"),
    ("dreams", "К чему снится космическая станция?", None),
    ("tarot", "Где изображены два слона?", None),
]


HOLDOUT = [
    ("dreams", "Где Миллер упоминает вечнозелёные растения?", "Garden"),
    ("dreams", "Мне снился путь среди цветов, к чему это?", "Road"),
    ("dreams", "Снилась роща с величественными кронами", "Forest"),
    ("tarot", "Из какой масти карта с лодочником?", "Six of Swords"),
    ("tarot", "На какой карте видна небольшая усадьба?", "Five of Cups"),
    ("tarot", "Где человек смотрит на море со скалы?", "Three of Wands"),
    ("dreams", "Как Миллер объяснял сновидение о стройке дома?", "House"),
    ("dreams", "Что в соннике значит прозрачная жидкость?", "Water"),
    ("dreams", "Как во сне преодолеть препятствие по мосту?", "Bridge"),
    ("dreams", "Как Миллер трактовал морские суда?", "Ship"),
    ("dreams", "К чему во сне падает самолёт?", None),
    ("tarot", "Что написано про звёзды над пустыней?", None),
]


CHALLENGE = [
    ("tarot", "Где женщина держит птицу на запястье?", "Nine of Pentacles"),
    ("tarot", "На какой карте две женщины поднимают букеты?", "Four of Wands"),
    ("tarot", "Где встречаются виноградные лозы?", "Nine of Pentacles"),
    ("tarot", "На какой карте мост проложен через ров?", "Four of Wands"),
    ("dreams", "Что значит гулять в роще?", "Forest"),
    ("dreams", "Как объяснить сон про строительство жилища?", "House"),
    ("tarot", "Где найти железнодорожную станцию?", None),
    ("dreams", "К чему снится решение суда?", None),
    ("dreams", "К чему снится птица на запястье?", None),
    ("tarot", "На какой карте космонавт?", None),
]


# Written after calibration. Keep failures visible when changing the corpus.
REVIEW = [
    ("tarot", "За какой фигурой можно разглядеть крепость?", "Five of Cups"),
    ("tarot", "Кто доставляет пассажиров к другому берегу?", "Six of Swords"),
    ("tarot", "На какой карте наблюдатель повёрнут ко мне спиной?", "Three of Wands"),
    ("tarot", "Где изображена хозяйка среди виноградников?", "Nine of Pentacles"),
    ("tarot", "Уэйт описывает гирлянду на четырёх опорах. Где это?", "Four of Wands"),
    ("dreams", "Как Миллер объясняет благополучный переход через мост?", "Bridge"),
    ("dreams", "Снился целый флот кораблей", "Ship"),
    ("dreams", "Какой смысл у чистой воды во сне?", "Water"),
    ("dreams", "Во сне я строила себе дом", "House"),
    ("dreams", "Где говорится о душевном покое среди цветов?", "Garden"),
    ("dreams", "С обеих сторон дороги росли цветы", "Road"),
    ("dreams", "К чему видеть величественные деревья в листве?", "Forest"),
    ("dreams", "Видел во сне светофор", None),
    ("dreams", "Что Уэйт писал о чистой воде?", None),
    ("tarot", "На какой карте есть подводная лодка?", None),
    ("tarot", "На какой карте художник пишет портрет?", None),
]


WATER_AND_HOME = [
    ("dreams", "Что говорит Миллер о спокойном океане?", "Ocean"),
    ("dreams", "Что значит прозрачная река с плавным течением?", "River"),
    ("tarot", "Где мужчина держит в руке глобус?", "Two of Wands"),
    ("tarot", "Под какой аркой у дома стоят двое?", "Ten of Pentacles"),
    ("dreams", "К чему приснился глобус в правой руке?", None),
    ("tarot", "Кто летит на воздушном шаре?", None),
]


WEEK = [
    ("dreams", "Что значит подниматься по лестнице во сне?", "Stairs"),
    ("dreams", "К чему найти ключи от дома?", "Key"),
    ("dreams", "Как Миллер описывает сверкающий на солнце фонтан?", "Fountain"),
    ("dreams", "Виден маяк, море спокойное. Что это значит?", "Lighthouse"),
    ("tarot", "На какой карте горит маяк?", None),
    ("dreams", "К чему снится покупка ноутбука?", None),
]


DECK = [
    ("tarot", "Где супруги смотрят на радугу?", "Ten of Cups"),
    ("tarot", "Кто держит два меча на плечах?", "Two of Swords"),
    ("tarot", "Где над кубками видна львиная голова?", "Two of Cups"),
    ("tarot", "Кто оставляет кубки своего счастья?", "Eight of Cups"),
    ("tarot", "Где изображены шахматные часы?", None),
    ("tarot", "Кто поднимает якорь на пароходе?", None),
]


SYMBOLS = [
    ("dreams", "Что Миллер говорит про радугу?", "Rainbow"),
    ("dreams", "Какая сила движет человеком во сне о льве?", "Lion"),
    ("dreams", "Что значит носить меч во сне?", "Sword"),
    ("dreams", "К чему снятся моряки?", "Sailor"),
    ("dreams", "К чему снится космическая станция?", None),
    ("dreams", "Что означает футбольный стадион?", None),
]


IMAGES = [
    ("dreams", "Что означает ясный восход солнца?", "Sun"),
    ("dreams", "Что значит луна на обычном небосводе?", "Moon"),
    ("dreams", "К чему снится находиться в замке?", "Castle"),
    ("dreams", "Как Миллер трактует якорь в спокойном море?", "Anchor"),
    ("dreams", "К чему снится теннисная ракетка?", None),
    ("dreams", "Что означает микроскоп?", None),
]


OBJECTS = [
    ("dreams", "Как Миллер описывает птиц с красивым оперением?", "Birds"),
    ("dreams", "К чему изучать книги?", "Books"),
    ("dreams", "У свечи ровное пламя", "Candles"),
    ("dreams", "Что означает огонь?", "Fire"),
    ("dreams", "Попасть под дождь", "Rain"),
    ("dreams", "Что Миллер пишет о кольцах?", "Ring"),
    ("dreams", "Деревья со свежей листвой", "Trees"),
    ("dreams", "К чему снятся сияющие звёзды?", "Stars"),
    ("dreams", "Как Уэйт описывает птиц?", None),
    ("dreams", "К чему снятся наушники?", None),
]


ILLUSTRATIONS = [
    ("tarot", "Где человек несёт тяжёлую ношу из десяти жезлов?", "Ten of Wands"),
    ("tarot", "Где всадник в лавровом венке?", "Six of Wands"),
    ("tarot", "Какие кубки у детей в старом саду?", "Six of Cups"),
    ("tarot", "Кто предлагает юноше под деревом ещё один кубок?", "Four of Cups"),
    ("tarot", "Какая карта изображает сердце под дождём?", "Three of Swords"),
    ("tarot", "Где остриё меча окружено короной?", "Ace of Swords"),
    ("tarot", "Что в метель видно за освещённым окном?", "Five of Pentacles"),
    ("tarot", "На какой карте купец взвешивает деньги?", "Six of Pentacles"),
    ("tarot", "Как Миллер описывает туз мечей?", None),
    ("tarot", "На какой карте нарисован космодром?", None),
]


JOURNEYS = [
    ("dreams", "Что значит бабочка среди цветов?", "Butterfly"),
    ("dreams", "Держала в руках золото", "Gold"),
    ("dreams", "Мимо проехал поезд", "Train"),
    ("dreams", "Снились душистые розы", "Roses"),
    ("dreams", "Попасть на остров посреди потока", "Island"),
    ("dreams", "Как Миллер описывает наступление весны?", "Spring"),
    ("dreams", "Мне снилась гармоничная музыка", "Music"),
    ("dreams", "Снился жемчуг", "Pearls"),
    ("dreams", "Ехать верхом на слоне", "Elephant"),
    ("dreams", "Ехать на белой лошади", "Horse"),
    ("dreams", "Светлые облака над головой", "Clouds"),
    ("dreams", "Сесть в лодку в весёлой компании", "Boat"),
    ("dreams", "Как Уэйт описывает лошадь?", None),
    ("dreams", "Снился электросамокат", None),
    ("dreams", "Что у Миллера про квадрокоптер?", None),
    ("tarot", "Как Миллер объяснял карту Солнце?", None),
]


async def main():
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    suites = {"journeys": JOURNEYS, "base": CASES, "holdout": HOLDOUT, "challenge": CHALLENGE, "review": REVIEW, "water": WATER_AND_HOME, "week": WEEK, "deck": DECK, "symbols": SYMBOLS, "images": IMAGES, "objects": OBJECTS, "illustrations": ILLUSTRATIONS}
    for name in [*suites, "all"]:
        group.add_argument("--" + name, action="store_const", const=name, dest="suite")
    parser.add_argument("--strict", action="store_true", help="Exit nonzero on any missed answer or refusal")
    parser.add_argument("--mode", choices=("lexical", "dense", "hybrid"))
    args = parser.parse_args()
    failed = []
    suite = args.suite or "base"
    selected = suites if suite == "all" else {suite: suites[suite]}
    await dense.load(get_settings())
    try:
        if args.mode in ("hybrid", "dense") and not dense.encoder:
            raise SystemExit("BGE encoder missing")
        if args.mode == "hybrid" and not dense.ranker:
            raise SystemExit("Reranker missing")
        async with AsyncSessionLocal() as db:
            for name, cases in selected.items():
                print("Series", name)
                for mode in ("lexical", "dense", "hybrid"):
                    if args.mode and mode != args.mode:
                        continue
                    if mode != "lexical" and not dense.encoder:
                        continue
                    if mode == "hybrid" and not dense.ranker:
                        continue
                    hits = abstentions = 0
                    times = []
                    for category, question, target in cases:
                        start = perf_counter()
                        result = await rag_service.retrieve(db, question, category=category, mode=mode)
                        times.append(1000 * (perf_counter() - start))
                        title = result[0]["title"] if result else ""
                        print(mode, question, title or "—", "fallback" if mode == "hybrid" and result and not result[0].get("reranked") else "")
                        if (target and target not in title) or (not target and result):
                            failed.append((name, mode, question, target, title))
                        if target:
                            hits += target in title
                        else:
                            abstentions += not result
                    print(mode, "median ms", round(median(times)), "top1", hits, f"/{sum(bool(c[2]) for c in cases)}, correct abstentions",
                          abstentions, f"/{sum(c[2] is None for c in cases)}")
    finally:
        await engine.dispose()
    if args.strict and failed:
        raise SystemExit(f"Search mismatches: {failed}")


if __name__ == "__main__":
    asyncio.run(main())
