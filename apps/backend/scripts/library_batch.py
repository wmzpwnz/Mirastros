"""Export a private review batch or index reviewed rows as a single transaction."""
import argparse
import asyncio
import json
from hashlib import sha256
from pathlib import Path
from collections import Counter

from pydantic import BaseModel, ConfigDict, Field, StrictBool

from app.services.source_queue import ARCHIVE, _queue, shortlist, verify_excerpt


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    locator: str
    archive: str
    source: str
    category: str
    author: str
    title: str = Field(max_length=255)
    original: str
    school: str = Field(max_length=160)
    edition: str = Field(max_length=160)
    rights: str = Field(max_length=300)
    reviewer: str = Field(max_length=120)
    translation: str = Field(max_length=5000)
    translator: str = Field(max_length=120)
    rights_confirmed: StrictBool
    context_confirmed: StrictBool


def export(keys=None):
    for key in sorted(shortlist() if keys is None else keys):
        row = _queue()[key]
        yield Review(locator=key, archive=ARCHIVE, source=row["url"], category=row["category"],
                     title=row["title"] + " · " + (row["topic"] or key), author=row["author"],
                     original=row["content"], edition=row["name"] + f" · {row['first']}–{row['last']}",
                     rights="", reviewer="", school="", translation="", translator="",
                     rights_confirmed=False, context_confirmed=False)


PILOT_LOCATIONS = {
    "34816-634-636": "с. 25 · I",
    "34816-693-695": "с. 26 · III",
    "34816-702-703": "с. 26 · III",
    "34816-711-712": "с. 26 · III",
    "34816-798-799": "с. 28 · VI и VII",
    "34816-890-891": "с. 30 · X",
    "0-4322-4324": "с. 57",
    "0-4326-4328": "с. 57",
    "0-4330-4334": "с. 57",
    "0-4336-4338": "с. 57",
    "0-4340-4342": "с. 57",
    "0-4351-4353": "с. 58",
}


def history_pilot():
    """Unapproved notes for the editor. The original, including OCR, stays intact."""
    path = Path(__file__).parents[1] / "app/data/history_pilot.json"
    for locator, subtitle, draft in json.loads(path.read_text(encoding="utf-8")):
        row, = export([locator])
        section = PILOT_LOCATIONS[locator]
        school = {"runes": "Мейсхау · историческая эпиграфика",
                  "iching": "Цянь · английский перевод Джеймса Легга, 1882"}[row.category]
        yield Review.model_validate({**row.model_dump(), "edition": f"{row.edition} · {section}", "school": school, "translation": draft,
                                     "title": _queue()[locator]["title"] + " · " + subtitle})


def prepare(records):
    seen, material, texts = set(), [], set()
    for item in records:
        if not (item.context_confirmed or item.rights_confirmed):
            continue
        if not all((item.context_confirmed, item.rights_confirmed, item.rights, item.school,
                    item.edition, item.title, item.reviewer, item.archive == ARCHIVE)):
            raise ValueError(f"{item.locator}: incomplete approval")
        if bool(item.translation) != bool(item.translator):
            raise ValueError("A translation requires a translator and rights covering the translation")
        original = verify_excerpt(item.locator, item.category, item.source, item.author, item.original)
        body = item.translation or item.original
        normalized = " ".join(body.casefold().split())
        if item.locator in seen or normalized in texts or len(normalized) < 20 or any("\x00" in v for v in item.model_dump().values() if isinstance(v, str)):
            raise ValueError(f"{item.locator}: duplicate or invalid material")
        seen.add(item.locator)
        texts.add(normalized)
        record = dict(status="released", school=item.school, edition=item.edition, author=item.author,
                      rights=item.rights, editor=item.reviewer, original=original,
                      review_digest=sha256(item.model_dump_json().encode()).hexdigest())
        if item.translation:
            original["text"] = item.original
            record["translator"] = item.translator
        material.append(dict(title=item.title, content=body, source=item.source,
                             category=item.category, provenance=record))
    return material


async def apply(db, items):
    from sqlalchemy import text
    from app.services.rag import rag_service
    inserted = 0
    async with db.begin():
        await db.execute(text("SELECT pg_advisory_xact_lock(78105023)"))
        existing = (await db.execute(text("""
            SELECT provenance->'original'->>'locator', provenance->>'review_digest'
            FROM documents WHERE provenance->>'status'='released'
            AND provenance->'original'->>'locator' IS NOT NULL
        """))).all()
        known = dict(existing)
        for item in items:
            meta = item["provenance"]
            locator = meta["original"]["locator"]
            if locator in known:
                if known[locator] != meta["review_digest"]:
                    raise ValueError(f"{locator}: existing edition differs")
                continue
            await rag_service.ingest_document(db, **item, commit=False)
            inserted += 1
    return inserted


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path)
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--export", action="store_true")
    action.add_argument("--history-pilot", action="store_true")
    action.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if args.export or args.history_pilot:
        with args.file.open("x", encoding="utf-8") as file:
            for row in (history_pilot() if args.history_pilot else export()):
                print(row.model_dump_json(), file=file)
        return
    with args.file.open(encoding="utf-8") as file:
        ready = prepare(Review.model_validate_json(line) for line in file if line.strip())
    print("Approved", len(ready), Counter(row["category"] for row in ready))
    if args.apply and ready:
        from app.core.database import AsyncSessionLocal, engine
        try:
            async with AsyncSessionLocal() as db:
                print("Inserted", await apply(db, ready))
        finally:
            await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
