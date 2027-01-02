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


COVERAGE = [
    ("tarot", "Кто настороженно ждёт врага, опираясь на посох?", "Nine of Wands"),
    ("tarot", "К кому снизу тянутся шесть посохов?", "Seven of Wands"),
    ("tarot", "Где юноши размахивают жезлами словно в игре?", "Five of Wands"),
    ("tarot", "На какой карте рука сжимает дубинку?", "Ace of Wands"),
    ("tarot", "Где девушки поднимают кубки за здоровье друг друга?", "Three of Cups"),
    ("tarot", "Кто держит меч вертикально обеими руками?", "Page of Swords"),
    ("tarot", "Чьи изделия выставлены как трофеи?", "Eight of Pentacles"),
    ("tarot", "Кто разглядывает семь пентаклей среди зелени?", "Seven of Pentacles"),
    ("dreams", "Что значит увидеть во сне банкомат?", None),
]


MINOR = [
    ("tarot", "Где жезлы летят над открытой местностью?", "Eight of Wands"),
    ("tarot", "Кто провозглашает странные вести?", "Page of Wands"),
    ("tarot", "Какой рыцарь проезжает мимо пирамид?", "Knight of Wands"),
    ("tarot", "Где говорится о притягательности королевы и листьях на жезлах?", "Queen of Wands"),
    ("tarot", "Кто поднимает цветущий жезл?", "King of Wands"),
    ("tarot", "На какой карте голубь несёт облатку?", "Ace of Cups"),
    ("tarot", "Где чаши видений связаны с игрой воображения?", "Seven of Cups"),
    ("tarot", "Кто сидит перед изогнутой стойкой с вином?", "Nine of Cups"),
    ("tarot", "Кто смотрит на рыбу в кубке?", "Page of Cups"),
    ("tarot", "У какого всадника крылатый шлем?", "Knight of Cups"),
    ("tarot", "Чьи поступки питают её мечту?", "Queen of Cups"),
    ("tarot", "У кого рядом с троном выпрыгивает дельфин?", "King of Cups"),
    ("tarot", "Где в молитве застыло изваяние рыцаря?", "Four of Swords"),
    ("tarot", "Кто несёт два меча на левом плече?", "Five of Swords"),
    ("tarot", "Кто уносит пять мечей из лагеря?", "Seven of Swords"),
    ("tarot", "Где женщина с повязкой окружена мечами?", "Eight of Swords"),
    ("tarot", "Кто горюет сидя на постели?", "Nine of Swords"),
    ("tarot", "Какую фигуру пронзают все мечи?", "Ten of Swords"),
    ("tarot", "Какой всадник мчится во весь опор?", "Knight of Swords"),
    ("tarot", "Где рукоять опирается на подлокотник трона?", "Queen of Swords"),
    ("tarot", "Кто вершит суд с обнажённым символом масти?", "King of Swords"),
    ("tarot", "Где из облака появляется рука с пентаклем?", "Ace of Pentacles"),
    ("tarot", "Где шнур напоминает лежащую восьмёрку?", "Two of Pentacles"),
    ("tarot", "Кто работает скульптором в монастыре?", "Three of Pentacles"),
    ("tarot", "У кого два пентакля под ногами?", "Four of Pentacles"),
    ("tarot", "Кто смотрит на парящий пентакль?", "Page of Pentacles"),
    ("tarot", "У какого рыцаря тяжёлая выносливая лошадь?", "Knight of Pentacles"),
    ("tarot", "Кто может видеть целые миры в символе своей масти?", "Queen of Pentacles"),
    ("tarot", "На чьём троне узор из бычьих голов?", "King of Pentacles"),
    ("dreams", "Мне снились пчёлы", "Bees"),
    ("dreams", "Что значит увидеть фортепиано во сне?", "Piano"),
    ("dreams", "Белые лебеди на спокойной воде", "Swan"),
    ("tarot", "У кого на троне установлен микрофон?", None),
    ("dreams", "Что значит увидеть во сне синтезатор?", None),
    ("tarot", "Где нарисован билет в метро?", None),
    ("dreams", "Снился зарядный кабель", None),
]


MAJOR = [
    ('tarot', 'Кто остановился у края пропасти?', 'The Fool'),
    ('tarot', 'У кого над головой шнур в форме горизонтальной восьмёрки?', 'The Magician'),
    ('tarot', 'У чьих ног лунный серп?', 'The High Priestess'),
    ('tarot', 'У кого диадема из двенадцати звёзд?', 'The Empress'),
    ('tarot', 'Чей трон украшают бараньи головы?', 'The Emperor'),
    ('tarot', 'Кто носит тройную корону?', 'The Hierophant'),
    ('tarot', 'Где крылатая фигура под солнцем в зените?', 'The Lovers'),
    ('tarot', 'Кого влекут два сфинкса?', 'The Chariot'),
    ('tarot', 'Кто смыкает пасть льва?', 'Strength, Or Fortitude'),
    ('tarot', 'На какой карте звезда сияет в фонаре?', 'The Hermit'),
    ('tarot', 'Где Тифон принял облик змея?', 'Wheel of Fortune'),
    ('tarot', 'Где говорится о воздаянии каждому по делам?', 'Justice'),
    ('tarot', 'У кого нимб вокруг головы мученика?', 'The Hanged Man'),
    ('tarot', 'У какого всадника на чёрном знамени роза?', 'Death'),
    ('tarot', 'Кто переливает жизненные сущности из чаши в чашу?', 'Temperance'),
    ('tarot', 'Где на алтаре стоит козёл с крыльями летучей мыши?', 'The Devil'),
    ('tarot', 'Какой аркан связан с крушением Дома Жизни?', 'The Tower'),
    ('tarot', 'Где большую звезду окружают семь маленьких?', 'The Star'),
    ('tarot', 'Где тропа между башнями ведёт в неизвестность?', 'The Moon'),
    ('tarot', 'На какой карте ребёнок едет на белой лошади?', 'The Sun'),
    ('tarot', 'Кто трубит в трубу со знаменем?', 'The Last Judgment'),
    ('tarot', 'Какой аркан означает завершение Космоса?', 'The World'),
    ('dreams', 'Слышать во сне музыку аккордеона', 'Accordion'),
    ('dreams', 'Приснился папоротник', 'Ferns'),
    ('dreams', 'Во сне я оказался в библиотеке', 'Library'),
    ('dreams', 'Изучать географическую карту', 'Map'),
    ('dreams', 'Мне снились луга', 'Meadow'),
    ('dreams', 'Что означает дубовая роща?', 'Oak'),
    ('dreams', 'Мне приснился микроскоп', None),
    ('dreams', 'Что означает увидеть скейтборд?', None),
    ('tarot', 'Кто держит в руках смартфон?', None),
    ('tarot', 'На какой карте изображена подводная обсерватория?', None),
]


SUITES = {"major": MAJOR, "coverage": COVERAGE, "minor": MINOR, "journeys": JOURNEYS, "base": CASES, "holdout": HOLDOUT, "challenge": CHALLENGE, "review": REVIEW, "water": WATER_AND_HOME, "week": WEEK, "deck": DECK, "symbols": SYMBOLS, "images": IMAGES, "objects": OBJECTS, "illustrations": ILLUSTRATIONS}


def matches_entry(title, target):
    # Compare the exact section, so Rain cannot pass with Rainbow.
    return title.split(" · ")[1:2] == [target]


async def main():
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    suites = SUITES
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
                        if (target and not matches_entry(title, target)) or (not target and result):
                            failed.append((name, mode, question, target, title))
                        if target:
                            hits += matches_entry(title, target)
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
