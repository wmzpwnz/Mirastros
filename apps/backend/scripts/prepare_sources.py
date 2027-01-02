"""Build a private editorial queue from historical scans, never a published RAG index.
Run with a folder containing the UTF-8 files named by SOURCES. All locators are
one-based line ranges in those files. Refuse mismatched editions on reimport.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
from collections import Counter

SOURCES = [
    ("dreams",926,"G. H. Miller","Ten Thousand Dreams Interpreted",1544,24828),
    ("tarot",43548,"A. E. Waite, издание L. W. de Laurence","The Illustrated Key to the Tarot",380,4300),
    ("natal",70850,"Клавдий Птолемей, перевод J. M. Ashmand","Tetrabiblos",982,9300),
    ("natal",46963,"Sepharial","Astrology: How to Make and Read Your Own Horoscope",352,3900),
    ("natal",42889,"Rosa Baughan","The Influence of the Stars",307,5620),
    ("numerology",35998,"C. J. Coffman","Manual of the Enumeration",260,6950),
    ("runes",34816,"James Farrer","Runic Inscriptions, Maes-Howe",135,1430),
    ("iching",0,"Перевод и комментарии James Legge","The Yî King, Oxford 1882",4312,11561),
]
OUT = Path(__file__).resolve().parents[1]/"app/data/review_queue.json"


def prepare(folder, offsets=None):
    books, items, seen = {}, [], set()
    for category, code, author, title, first, last in SOURCES:
        name = f"g{code}.txt" if code else "leggesacredbooksofchi16conf_djvu.txt"
        url = (f"https://www.gutenberg.org/cache/epub/{code}/pg{code}.txt" if code else
               "https://archive.org/download/sacredbooksofchi16conf/sacredbooksofchi16conf_djvu.txt")
        raw = (folder/name).read_bytes()
        lines = raw.decode("utf-8-sig").splitlines()
        shift = (offsets or {}).get(code, 0)
        first, last = first + shift, last + shift
        if len(lines) < last:
            raise ValueError(f"{name}: truncated edition")
        books[code] = dict(category=category, author=author, title=title, url=url,
                           sha256=hashlib.sha256(raw).hexdigest(), name=name)
        topic = ""
        start = first
        for line in range(first, last+1):
            if lines[line-1].strip() and line < last:
                continue
            text = " ".join(" ".join(lines[start-1:line-1]).split())
            a, start = start, line+1
            if category=="dreams" and text.startswith("_") and "_." in text and len(text)<65:
                topic=text.split("_")[1]
            if not (85<=len(text)<=2000 and re.search("[a-z]{4}",text) and
                    re.search(r'[.!?][\]0-9”"’_)]*$', text) and text not in seen):
                continue
            if category=="dreams" and not topic:
                continue
            if "gutenberg" in text.lower() or "...." in text:
                continue
            seen.add(text)
            items.append(dict(book=code, first=a, last=line-1, topic=topic, content=text))
    return dict(books=books, items=items)


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--check", action="store_true")
    args=parser.parse_args()
    result=prepare(args.folder)
    payload=json.dumps(result,ensure_ascii=False,indent=1)+"\n"
    if args.check:
        if OUT.read_text() != payload:
            raise ValueError("Edition or fragment mismatch")
    else:
        OUT.write_text(payload)
    print(Counter(result["books"][i["book"]]["category"] for i in result["items"]))
