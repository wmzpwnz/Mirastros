"""Private source review. No code path from this module writes to the RAG store."""
import json
from functools import lru_cache
from pathlib import Path


@lru_cache(maxsize=1)
def _queue():
    raw = json.loads((Path(__file__).parents[1]/"data/review_queue.json").read_text())
    pages = {}
    for item in raw["items"]:
        book = raw["books"][str(item["book"])]
        key = f"{item['book']}-{item['first']}-{item['last']}"
        pages[key] = dict(id=key, **item, **book)
    if len(pages) != len(raw["items"]):
        raise ValueError("Duplicate source locator")
    return pages


def candidates(category, query, offset):
    needle = query.casefold().strip()
    hits = [v for v in _queue().values() if v["category"] == category and
            (not needle or needle in v["topic"].casefold() or needle in v["content"].casefold()
             or needle in v["author"].casefold())]
    return {"total": len(hits), "items": hits[offset:offset+8]}


def verify_excerpt(locator, category, source, author, content):
    entry = _queue().get(locator)
    if not entry or (category, source, author) != (entry["category"], entry["url"], entry["author"]):
        raise ValueError("Source mismatch")
    if content.strip() != entry["content"]:
        raise ValueError("Excerpt mismatch")
    return dict(locator=locator, sha256=entry["sha256"], first=entry["first"], last=entry["last"])
