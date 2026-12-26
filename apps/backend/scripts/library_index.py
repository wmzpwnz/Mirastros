"""Install source excerpts or reindex explicitly released materials."""
import argparse
import asyncio
import json
from pathlib import Path
from sqlalchemy import select
from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, engine
from app.models.document import Document
from app.services.dense import dense
from app.services.rag import rag_service


async def seed(db):
    data = Path(__file__).parents[1] / "app/data/editions.json"
    for category, motif, entry, code, original, translation in json.loads(data.read_text()):
        tarot = category == "tarot"
        source = (f"https://sacred-texts.com/tarot/pkt/pkt{code}.htm" if tarot
                  else "https://www.gutenberg.org/ebooks/926")
        title = ("The Pictorial Key to the Tarot" if tarot else "Ten Thousand Dreams Interpreted") + " · " + entry
        if await db.scalar(select(Document.id).where(Document.title == title, Document.source == source)):
            continue
        school = "Уэйт — Смит, описание изображения" if tarot else "Исторический сонник, символическая трактовка"
        edition = ("Internet Sacred Text Archive, Part III" if tarot else "Электронное издание №926, статья " + entry)
        meta = dict(status="released", author="А. Э. Уэйт" if tarot else "Г. Х. Миллер",
                    edition=edition + " · перевод Mirastros 1", school=school, editor="library_index/1",
                    rights="Английские оригиналы начала XX века, общественное достояние. Новый перевод.")
        body = f"{entry}. Образ — {motif}. {translation}\n{original}"
        key = await rag_service.ingest_document(db, title, body, source, category, provenance=meta)
        print("Indexed", key, title)


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", action="store_true")
    parser.add_argument("--reindex", action="store_true")
    args = parser.parse_args()
    if not (args.seed or args.reindex):
        parser.error("Specify --seed or --reindex")
    try:
        async with AsyncSessionLocal() as db:
            if args.seed:
                await seed(db)
            if args.reindex:
                await dense.load(get_settings())
                total = 0
                while count := await dense.index(db):
                    await db.commit()
                    total += count
                print("Updated BGE chunks", total)
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
