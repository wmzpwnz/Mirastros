"""Private, deterministic comparison of one voluntarily selected pair."""
import json
from pathlib import Path
import re

_vocab = json.loads((Path(__file__).parents[1] / "data/motifs.json").read_text(encoding="utf-8"))
MOTIFS = {r["label"]: re.compile(r["pattern"], re.I) for r in _vocab}
_questions = {r["label"]: r["question"] for r in _vocab}


def shared_images(dream, question, note):
    return [label for label, pattern in MOTIFS.items()
            if pattern.search(dream) and (pattern.search(question or "") or pattern.search(note or ""))]


def comparison(labels):
    return ("Общие образы сна и выбранного расклада · " + ", ".join(labels) +
            ". Эти слова или близкие образы встречаются в описании сна и в вашем вопросе "
            "или заметке к раскладу. Это повод для размышления. " + _questions[labels[0]])
