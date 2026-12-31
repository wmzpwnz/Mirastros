"""Verify the English passages against a local copy of Gutenberg ebook 926."""
import argparse
import json
from pathlib import Path
import re


def check(text, editions):
    source = " ".join(text.split())
    headings = list(re.finditer(r"_(?P<name>[^_]{1,65})_\.", source))
    sections = {heading["name"]: source[heading.end():end]
                for heading, end in zip(headings, [h.start() for h in headings[1:]] + [len(source)])}
    verified = set()
    for category, motif, entry, _, original, translation in editions:
        if category != "dreams":
            continue
        if entry in verified or not motif or not translation.strip() or not original.strip():
            raise ValueError(f"Duplicate or incomplete entry: {entry}")
        if " ".join(original.split()) not in sections.get(entry, ""):
            raise ValueError(f"Passage not found under {entry}")
        verified.add(entry)
    if not verified:
        raise ValueError("No passages verified")
    return len(verified)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    path = Path(__file__).parents[1] / "app/data/editions.json"
    print("Verified passages:", check(args.source.read_text(encoding="utf-8"),
                                      json.loads(path.read_text(encoding="utf-8"))))
