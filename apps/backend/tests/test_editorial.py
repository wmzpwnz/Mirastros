import json
from pathlib import Path
import pytest
from app.services.source_queue import candidates, verify_excerpt

def test_review_does_not_accept_changed_sources():
    data = candidates("iching", "hexagram", 0)
    assert data["total"] > 8 and len(data["items"]) == 8
    item = data["items"][0]
    args = item["id"], "iching", item["url"], item["author"]
    assert verify_excerpt(*args, item["content"])["first"] == item["first"]
    with pytest.raises(ValueError):
        verify_excerpt(*args,item["content"]+"!")
    with pytest.raises(ValueError):
        verify_excerpt(item["id"], "tarot", item["url"], item["author"], item["content"])


def test_archive_cards_and_back():
    root = Path(__file__).resolve().parents[2]
    cards = json.loads((root/"backend/app/data/tarot_rituals.json").read_text())
    assert len({c["image"] for c in cards["cards"]}) == 78
    for card in cards["cards"]:
        assert (root/"web/public"/card["image"][1:]).read_bytes().startswith(b"\xff\xd8")
    assert (root/"web/public"/cards["deck"]["back"][1:]).exists()
