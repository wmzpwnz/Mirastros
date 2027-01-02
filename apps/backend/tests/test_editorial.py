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


@pytest.mark.asyncio
async def test_signed_translation_requires_an_unchanged_source(monkeypatch):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock
    from fastapi import HTTPException
    from app.api.documents import release_edition, rag_service
    from app.services.rag import citation

    item = candidates("iching", "hexagram", 0)["items"][0]
    ingest = AsyncMock(return_value=1)
    monkeypatch.setattr(rag_service, "ingest_document", ingest)
    fields = dict(title=item["title"], source=item["url"], author=item["author"], category="iching",
                  locator=item["id"], content=item["content"], edition="test", school="test",
                  rights="fixture only", confirmed=True, user=SimpleNamespace(id=1), file=None,
                  translation="Условный текст для теста.", translator="Редактор")
    for changes in ({"translator": ""}, {"translation": ""}, {"locator": ""}, {"content": "other"}):
        with pytest.raises(HTTPException):
            await release_edition(**{**fields, **changes})
    ingest.assert_not_awaited()
    assert await release_edition(**fields) == {"id": 1}
    meta = ingest.await_args.kwargs["provenance"]
    assert meta["original"]["text"] == item["content"]
    assert ingest.await_args.args[2] == fields["translation"]
    credit = citation(dict(provenance=meta, source=item["url"], title=item["title"],
                           page_number=None, chunk_index=0))
    assert "Редактор" in credit and str(item["first"]) in credit


@pytest.mark.asyncio
async def test_lenormand_offline_positions_and_stable_identity():
    from types import SimpleNamespace
    from app.services.lenormand import LenormandService
    from app.schemas.lenormand import LenormandReadingResponse

    service = LenormandService(SimpleNamespace(is_loaded=False), None)
    cards = service.get_all_cards()
    assert {card["number"] for card in cards} == set(range(1, 37))
    assert all(c["number"] == c["id"] and c["prompt"].endswith("?") for c in cards)
    assert len({c["prompt"] for c in cards}) == 36
    assert service.get_card_by_id(27)["name"] == "Письмо"
    assert service.get_card_by_id(3)["name"] == "Корабль"
    for spread, count in (("three-card", 3), ("five-card", 5), ("nine-card", 9)):
        result = LenormandReadingResponse(**await service.perform_reading(None, spread))
        assert len({card.number for card in result.cards}) == count
        for card in result.cards:
            assert card.position in result.interpretation and card.name in result.interpretation
            assert card.edition == "lenormand-ru-1"


def test_tarot_sources_cover_each_card_once_and_resolve_to_the_correct_entry():
    from scripts.public_library import entries, card_links
    rows = list(entries())
    links = card_links(rows)
    assert set(links) == set(range(78))
    assert len(set(links.values())) == 78
    assert links[0] == "chicago-0"
    assert links[21] == "chicago-21"
    assert links[40] == 'waite-cu05'
    assert links[49] == 'chicago-49'
    with pytest.raises(ValueError):
        card_links(rows + [next(r for r in rows if r["id"] == links[40])])


def test_library_checks_exact_heading_and_new_images():
    from scripts.check_search import matches_entry
    from app.services.motifs import shared_images
    assert matches_entry("Title · Rain", "Rain")
    assert not matches_entry("Title · Rainbow", "Rain")
    assert shared_images("Два лебедя у рояля", "Лебедь и пианино", None) == ["Лебедь", "Фортепиано"]
    assert shared_images("Пчелы", "Наблюдаю за пчёлами", None) == ["Пчёлы"]
    assert not shared_images("Увидел короля", "рояль", None)


def test_every_public_entry_has_a_positive_search_case_and_no_repeated_questions():
    from scripts.check_search import SUITES
    from scripts.public_library import entries
    cases = [row for suite in SUITES.values() for row in suite]
    questions = {(category, q.strip().casefold()) for category, q, _ in cases}
    assert len(questions) == len(cases)
    titles = {("dreams" if row["school"] == "miller" else "tarot", row["entry"].split(" · ")[0])
              for row in entries()}
    assert {(category, expected) for category, _, expected in cases if expected} == titles


def test_new_motifs_do_not_confuse_a_tarot_card_with_a_map():
    from app.services.motifs import shared_images
    assert "Географическая карта" not in shared_images("Географическая карта", "карта дня", None)
    assert "Географическая карта" in shared_images("Географическая карта", "с географической картой", None)
    assert "Дуб" in shared_images("Дубовая роща", "у дуба", None)
