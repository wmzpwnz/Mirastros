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
