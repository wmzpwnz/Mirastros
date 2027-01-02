"""Private source review. No code path from this module writes to the RAG store."""
import json
from functools import lru_cache
from pathlib import Path
from hashlib import sha256
from collections import defaultdict

# Pin the exact queue, including book digests and line numbers. Rebuild with
# scripts.prepare_sources --check before changing this fingerprint.
ARCHIVE = "f134e137e500f62fcc3c9d5be63d7e72e54b9fab32914d684aaff8b05173cc83"
TARGETS = {"natal": 2000, "tarot": 1000, "dreams": 2000, "runes": 300,
           "iching": 800, "lenormand": 600, "numerology": 300, "destiny_matrix": 500}
# Editorial sampling quotas per edition, independent of publication.
QUOTAS = {926: 300, 43548: 150, 70850: 100, 46963: 75, 42889: 75,
          34816: 50, 0: 150, 35998: 100}



@lru_cache(maxsize=1)
def _queue():
    data = (Path(__file__).parents[1]/"data/review_queue.json").read_bytes()
    if sha256(data).hexdigest() != ARCHIVE:
        raise ValueError("Unexpected archive revision")
    raw = json.loads(data)
    pages = {}
    for item in raw["items"]:
        book = raw["books"][str(item["book"])]
        key = f"{item['book']}-{item['first']}-{item['last']}"
        pages[key] = dict(id=key, **item, **book)
    if len(pages) != len(raw["items"]):
        raise ValueError("Duplicate source locator")
    return pages


@lru_cache(maxsize=1)
def shortlist():
    # Sample across the whole edition, not just its first chapter.
    groups = defaultdict(list)
    seen = set()
    for item in _queue().values():
        key = (item["book"], item["topic"] or item["id"])
        if key in seen or "�" in item["content"]:
            continue
        seen.add(key)
        groups[item["book"]].append(item["id"])
    selected = set()
    for book, quota in QUOTAS.items():
        entries = groups[book]
        count = min(len(entries), quota)
        selected.update(entries[(2*i+1)*len(entries)//(2*count)] for i in range(count))
    return frozenset(selected)


def candidates(category, query, offset, priority=False, published=()):
    needle = query.casefold().strip()
    released = set(published)
    selected = shortlist()
    group = [v for v in _queue().values() if v["category"] == category]
    remaining = [v for v in group if v["id"] in selected and v["id"] not in released]
    hits = [v for v in (remaining if priority else group) if
            (not needle or needle in v["topic"].casefold() or needle in v["content"].casefold()
             or needle in v["author"].casefold() or needle in v["id"])]
    return {"total": len(hits), "items": hits[offset:offset+8],
            "archive": len(group), "remaining": len(remaining),
            "released_locators": sum(v["id"] in released for v in group),
            "target": TARGETS.get(category)}


def verify_excerpt(locator, category, source, author, content):
    entry = _queue().get(locator)
    if not entry or (category, source, author) != (entry["category"], entry["url"], entry["author"]):
        raise ValueError("Source mismatch")
    if content.strip() != entry["content"]:
        raise ValueError("Excerpt mismatch")
    return dict(locator=locator, sha256=entry["sha256"], first=entry["first"], last=entry["last"])
