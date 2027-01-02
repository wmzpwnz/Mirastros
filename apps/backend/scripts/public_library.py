"""Reproduce the v1 public collection from the designated editorial editions only."""
import argparse
import json
import re
from pathlib import Path
from scripts.check_tarot_source import DATA, passages

TARGET = DATA.parents[2] / "web/src/app/encyclopedia/v1/collection.json"


def entries():
    for category, label, title, code, original, translation in json.loads((DATA / "editions.json").read_text()):
        tarot = category == "tarot"
        yield dict(id=("waite-" + code if tarot else "miller-" + re.sub(r"[^a-z]+", "-", title.lower())),
                   school="waite" if tarot else "miller", label=label, entry=title,
                   source=(f"https://sacred-texts.com/tarot/pkt/pkt{code}.htm" if tarot
                           else "https://www.gutenberg.org/ebooks/926"),
                   original=original, translation=translation)
    for row, name in passages():
        yield dict(id="chicago-" + str(row["card"]), school="chicago", label=row["motif"],
                   entry=name + " · " + row["heading"], source="https://www.gutenberg.org/ebooks/43548",
                   original=row["original"], translation=row["translation"])


def card_links(rows):
    cards = json.loads((DATA / "tarot_rituals.json").read_text())["cards"]
    by_name = {c["name"]: c["id"] for c in cards}
    links = {}
    for row in rows:
        if row["school"] not in {"chicago", "waite"}:
            continue
        name = row["entry"].split(" · ")[1]
        card = by_name[name]
        if card in links or (row["school"] == "chicago" and row["id"] != f"chicago-{card}"):
            raise ValueError(f"Ambiguous source for {name}")
        links[card] = row["id"]
    if set(links) != set(range(78)):
        raise ValueError("Missing card sources")
    return links


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    rows = sorted(entries(), key=lambda row: (row["label"], row["id"]))
    if len({r["id"] for r in rows}) != len(rows) or not all(all(r.values()) for r in rows):
        raise ValueError("Incomplete publication or duplicate permanent link")
    if TARGET.exists():
        known = {row["id"]: row for row in rows}
        if any(known.get(old["id"]) != old for old in json.loads(TARGET.read_text())):
            raise ValueError("Preserve published entries and issue a new version")
    result = json.dumps(rows, indent=2, ensure_ascii=False) + "\n"
    mapping = TARGET.with_name("cards.json")
    links = json.dumps(card_links(rows), sort_keys=True, indent=2) + "\n"
    index = TARGET.with_name("motifs.json")
    topics = {}
    for row in rows:
        kind = "dreams" if row["school"] == "miller" else "tarot"
        name = row["entry"] if kind == "dreams" else row["entry"].split(" · ")[1]
        topics.setdefault(row["label"], []).append([kind, name, row["id"]])
    references = json.dumps(topics, ensure_ascii=False, sort_keys=True) + "\n"
    if args.check:
        if index.read_text() != references:
            raise SystemExit("Regenerate the motif index with python -m scripts.public_library")
        if mapping.read_text() != links:
            raise SystemExit("Regenerate the card links with python -m scripts.public_library")
        if TARGET.read_text() != result:
            raise SystemExit("Run python -m scripts.public_library")
    else:
        TARGET.write_text(result)
        mapping.write_text(links)
        index.write_text(references)
    print(len(rows), "entries")


if __name__ == "__main__":
    main()
