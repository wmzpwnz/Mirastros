import pytest
from app.services.matrix_atlas import calculate_atlas


@pytest.mark.parametrize("birth_date,expected", [
    ("1984-10-31", [4,10,22,9,9,14,5,4,13,9,18,19,8,9,18,18,9,18,9]),
    ("2000-01-01", [1,1,2,4,8,2,3,6,5,16,6,5,3,8,8,8,16,6,22]),
])
def test_published_vectors(birth_date, expected):
    result = calculate_atlas(birth_date)
    assert [p["value"] for p in result["positions"]] == expected
    assert all(p["formula"] for p in result["positions"])


@pytest.mark.parametrize("birth_date", ["1900-02-29", "2000-04-31", "2999-01-01", ""])
def test_invalid_date(birth_date):
    with pytest.raises(ValueError):
        calculate_atlas(birth_date)


def test_leap_day():
    assert calculate_atlas("2000-02-29")["birth_date"] == "2000-02-29"


@pytest.mark.asyncio
async def test_personal_comparison():
    import os
    from uuid import uuid4
    from fastapi import HTTPException
    from sqlalchemy.ext.asyncio import AsyncSession
    from app.api.destiny_matrix import AtlasComparison, compare_numerology, save_atlas
    from app.core.database import engine
    from app.models.numerology_calculation import NumerologyCalculation
    from app.models.user import User

    if os.getenv("MIRASTROS_TEST_POSTGRES") != "1":
        pytest.skip("needs disposable PostgreSQL")
    async with engine.connect() as conn:
        tx = await conn.begin()
        async with AsyncSession(conn, expire_on_commit=False, join_transaction_mode="create_savepoint") as db:
            owner, other = [User(full_name="test", email=f"{uuid4()}@example.org") for _ in range(2)]
            db.add_all([owner, other])
            await db.flush()
            query = AtlasComparison(consent=True, birth_date="1984-10-31")
            original = await save_atlas(query, db, owner)
            with pytest.raises(HTTPException) as denied:
                await compare_numerology(query.model_copy(update={"consent": False}), db, owner)
            assert denied.value.status_code == 403
            with pytest.raises(HTTPException) as stale:
                await compare_numerology(query.model_copy(update={"birth_date": "2000-01-01"}), db, owner)
            assert stale.value.status_code == 409
            def entry(person, date):
                return NumerologyCalculation(user_id=person.id, birth_date=date, full_name="private",
                    life_path_number=9, destiny_number=2, soul_urge_number=3, personality_number=4,
                    interpretation="private")
            db.add_all([entry(other,query.birth_date), entry(owner,"2000-01-01")])
            await db.flush()
            assert await compare_numerology(query, db, owner) is None
            mine = entry(owner,query.birth_date)
            db.add(mine)
            await db.flush()
            assert await compare_numerology(query, db, owner) == {"id":str(mine.id), "life_path":9}
            assert original["positions"] == calculate_atlas(query.birth_date)["positions"]
        await tx.rollback()
    await engine.dispose()


@pytest.mark.parametrize("name,expected", [
    ("Анна", (5, 2, 3)),  # 1+6+6+1, 1+1, 6+6
    ("Ёж", (6, 7, 8)),
    ("John", (2, 6, 5)),  # 1+6+8+5, 6, 1+8+5
    ("Юлия", (7, 3, 4)),  # 5+4+1+6
])
def test_name_alphabets(name, expected):
    from app.data.numerology import (calculate_destiny_number, calculate_soul_urge_number,
                                     calculate_personality_number)
    assert (calculate_destiny_number(name), calculate_soul_urge_number(name),
            calculate_personality_number(name)) == expected
