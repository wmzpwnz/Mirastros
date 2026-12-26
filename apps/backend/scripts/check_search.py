"""Small public fixture, not a relevance benchmark for an entire library."""
import asyncio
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


async def main():
    import sys
    cases = HOLDOUT if "--holdout" in sys.argv else CASES
    await dense.load(get_settings())
    try:
        async with AsyncSessionLocal() as db:
            for mode in ("lexical", "dense", "hybrid"):
                if mode != "lexical" and not dense.encoder:
                    continue
                if mode == "hybrid" and not dense.ranker:
                    continue
                hits = abstentions = 0
                for category, question, target in cases:
                    result = await rag_service.retrieve(db, question, category=category, mode=mode)
                    title = result[0]["title"] if result else ""
                    print(mode, question, title or "—")
                    if target:
                        hits += target in title
                    else:
                        abstentions += not result
                print(mode, "top1", hits, f"/{sum(bool(c[2]) for c in cases)}, correct abstentions",
                      abstentions, f"/{sum(c[2] is None for c in cases)}")
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
