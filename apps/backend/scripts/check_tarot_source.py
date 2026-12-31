"""Verify the heading and passage of each local extract in Gutenberg 43548."""
import argparse
import json
from pathlib import Path

DATA = Path(__file__).parents[1] / "app/data"
RANKS = "Ace Two Three Four Five Six Seven Eight Nine Ten Page Knight Queen King".split()


def passages():
    cards = {c['id']: c for c in json.loads((DATA / 'tarot_rituals.json').read_text(encoding="utf8"))['cards']}
    seen = set()
    for row in json.loads((DATA / 'tarot_1918.json').read_text(encoding="utf8")):
        key = row['card']
        card = cards[key]
        rank = RANKS[(key - 22) % 14]
        suit = card['suit'].title()
        if (key in seen or key < 22 or row['heading'] != f"{suit}. {rank}.".upper()
                or not all(row[k].strip() for k in ('motif', 'original', 'translation'))):
            raise ValueError(f"Invalid record for card {key}")
        seen.add(key)
        yield row, f"{rank} of {suit} · {card['name']}"
    if not seen:
        raise ValueError("Empty edition")


def check(source):
    text = " ".join(source.split())
    count = 0
    for row, name in passages():
        if row["heading"] + " " + row["original"] not in text:
            raise ValueError(f"Passage missing under {name}")
        count += 1
    return count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    print("Verified passages:", check(parser.parse_args().source.read_text(encoding="utf8")))
