from collections import Counter

import pytest

from app.services.source_queue import QUOTAS, TARGETS, _queue, candidates, shortlist, verify_excerpt


def test_private_batch_has_distinct_evidence_and_no_implicit_release():
    indexed = _queue()
    batch = shortlist()
    assert len(batch) == 1000
    assert sum(TARGETS.values()) == 7500
    assert Counter(indexed[k]["book"] for k in batch) == QUOTAS
    for locator, row in indexed.items():
        args = locator, row["category"], row["url"], row["author"]
        assert verify_excerpt(*args, row["content"])["sha256"] == row["sha256"]
        with pytest.raises(ValueError):
            verify_excerpt(*args, row["content"] + "!")


def test_published_locators_are_counted_once_and_removed_from_priority_only():
    result = candidates("tarot", "", 0, True)
    item = result["items"][0]
    done = [item["id"], item["id"], "unknown"]
    after = candidates("tarot", "", 0, True, done)
    assert after["remaining"] == result["total"] - 1
    assert after["released_locators"] == 1
    assert item not in after["items"]
    assert item in candidates("tarot", item["id"], 0, False, done)["items"]
    assert candidates("lenormand", "", 0, True)["remaining"] == 0


def test_review_batch_requires_provenance_translation_credit_and_two_confirmations():
    from scripts.library_batch import export, prepare
    rows = list(export())
    assert len(rows) == 1000 and not prepare(rows)
    row = rows[0].model_copy(update=dict(school="Test", rights="Test", reviewer="Test",
                                         rights_confirmed=True, context_confirmed=True))
    assert prepare([row])[0]["provenance"]["original"]["locator"] == row.locator
    for change in (dict(source="wrong"), dict(original=row.original+"!"), dict(reviewer=""),
                   dict(rights_confirmed=False), dict(context_confirmed=False),
                   dict(translation="Неподписанный перевод"), dict(archive="wrong")):
        with pytest.raises(ValueError):
            prepare([row.model_copy(update=change)])
    with pytest.raises(ValueError):
        prepare([row, row])


def test_historical_notes_are_not_released_as_divination():
    from scripts.library_batch import history_pilot, prepare
    rows = list(history_pilot())
    assert len({r.locator for r in rows}) == 12
    assert Counter(r.category for r in rows) == {"runes": 6, "iching": 6}
    assert prepare(rows) == []
    for r in rows:
        assert not r.context_confirmed and not r.rights_confirmed
        assert r.translation and not r.translator and r.school
        assert verify_excerpt(r.locator, r.category, r.source, r.author, r.original)
