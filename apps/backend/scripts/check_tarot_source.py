"""Verify the heading and passage of each local extract in Gutenberg 43548."""
import argparse
import json
from pathlib import Path

DATA = Path(__file__).parents[1] / "app/data"
RANKS = "Ace Two Three Four Five Six Seven Eight Nine Ten Page Knight Queen King".split()


MAJOR = ['ZERO. THE FOOL',
    'ONE. THE MAGICIAN',
    'TWO. THE HIGH PRIESTESS',
    'THREE. THE EMPRESS',
    'FOUR. THE EMPEROR',
    'FIVE. THE HIEROPHANT',
    'SIX. THE LOVERS',
    'SEVEN. THE CHARIOT',
    'EIGHT. STRENGTH, OR FORTITUDE',
    'NINE. THE HERMIT',
    'TEN. WHEEL OF FORTUNE',
    'ELEVEN. JUSTICE',
    'TWELVE. THE HANGED MAN',
    'THIRTEEN. DEATH',
    'FOURTEEN. TEMPERANCE',
    'FIFTEEN. THE DEVIL',
    'SIXTEEN. THE TOWER',
    'SEVENTEEN. THE STAR',
    'EIGHTEEN. THE MOON',
    'NINETEEN. THE SUN',
    'TWENTY. THE LAST JUDGMENT',
    'TWENTY-ONE. THE WORLD']


def passages():
    cards = {c['id']: c for c in json.loads((DATA / 'tarot_rituals.json').read_text(encoding="utf8"))['cards']}
    seen = set()
    for row in json.loads((DATA / 'tarot_1918.json').read_text(encoding="utf8")):
        key = row['card']
        card = cards[key]
        if key < 22:
            expected = MAJOR[key]
            title = expected.split(". ", 1)[1].title().replace(" Of ", " of ")
        else:
            rank = RANKS[(key - 22) % 14]
            suit = card["suit"].title()
            title = f"{rank} of {suit}"
            expected = f"{suit}. {rank}.".upper()
        if (key in seen or row["heading"] != expected
                or not all(row[k].strip() for k in ('motif', 'original', 'translation'))):
            raise ValueError(f"Invalid record for card {key}")
        seen.add(key)
        yield row, f"{title} · {card['name']}"
    if not seen:
        raise ValueError("Empty edition")


def check(source):
    text = " ".join(source.split())
    count = 0
    for row, name in passages():
        if row["card"] < 22:
            # The Fool is printed after Judgment. Bound each excerpt by its own plate.
            _, heading, rest = text.partition(row["heading"] + " ")
            body, plate, _ = rest.partition("[Illustration")
            if not heading or not plate or row["original"] not in body:
                raise ValueError(f"Passage missing under {name}")
        elif row["heading"] + " " + row["original"] not in text:
            raise ValueError(f"Passage missing under {name}")
        count += 1
    return count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    print("Verified passages:", check(parser.parse_args().source.read_text(encoding="utf8")))
