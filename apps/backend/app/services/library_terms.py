"""Russian retrieval vocabulary only. Never rewrite a saved entry or quotation."""
import re

# Keep ambiguous terms (e.g. суда) qualified. Scope each rule to its collection.
_RULES = {
    "dreams": [
        (r"морск(?:ие|их|ими)\s+суд(?:а|ов|ами|ах)", "корабли"),
        (r"рощ(?:а|и|у|е|ей|ами|ах)", "лес"),
        (r"жилищ(?:е|а|у|ем|ах)", "дом"),
        (r"путь|пути|путём", "дорога"),
        (r"возводить", "строить"),
    ],
    "tarot": [
        (r"переправляют|переправляет", "перевозчик"),
        (r"лодочник(?:а|у|ом|е|и|ов|ами|ах)?", "перевозчик"),
        (r"парусник(?:а|у|ом|е|и|ов|ами|ах)?", "корабль"),
    ],
}
_RULES = {category: [(re.compile(r"\b(?:" + pattern + r")\b", re.I), term)
                     for pattern, term in rules] for category, rules in _RULES.items()}


def normalize_query(query, category):
    for pattern, term in _RULES.get(category, ()):
        query = pattern.sub(term, query)
    return query

# Restrict attribution only for explicit author requests in the pilot.
_AUTHOR = re.compile(
    r"^(?:как\s+|что\s+)?(миллер|уэйт)\s+"
    r"(?:трактовал|трактует|описывал|описывает|объяснял|объясняет|писал о|пишет о)\s+",
    re.I,
)


def author_request(query):
    match = _AUTHOR.match(query.strip())
    if not match:
        return None, query
    return match.group(1).casefold(), query.strip()[match.end():]
