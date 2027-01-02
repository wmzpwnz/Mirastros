"""Reacquire pinned public editions in temporary storage and reproduce the editorial queue."""
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from app.services.source_queue import ARCHIVE
from scripts.prepare_sources import OUT, prepare


# The newer Gutenberg wrapper adds ISBN + blank line above the book. Its
# donation text also changed after the indexed range. Preserve historic IDs.
KNOWN_WRAPPERS = {
    ("g926.txt", "45f3fc381981057d1b908a5be3327b26ea100295c3e8dd1ee9129b9eeab7b95c"): 2,
}


def download(book, folder):
    name = book["name"]
    with urlopen(book["url"], timeout=30) as response:
        payload = response.read(16 * 1024 * 1024 + 1)
    digest = hashlib.sha256(payload).hexdigest()
    offset = KNOWN_WRAPPERS.get((name, digest), 0)
    if len(payload) > 16 * 1024 * 1024 or (digest != book["sha256"] and not offset):
        raise ValueError(f"{name}: edition changed, review before import")
    (folder / name).write_bytes(payload)
    return digest, offset


def main():
    data = OUT.read_bytes()
    if hashlib.sha256(data).hexdigest() != ARCHIVE:
        raise ValueError("Unexpected local archive")
    queue = json.loads(data)
    failed = []
    with TemporaryDirectory() as temp:
        for book in queue["books"].values():
            try:
                digest, offset = download(book, Path(temp))
            except (OSError, ValueError) as exc:
                failed.append(book["name"])
                print(book["name"], exc, flush=True)
            else:
                print(book["name"], digest, "line shift", offset, flush=True)
                book["sha256"] = digest
                for row in queue["items"]:
                    if queue["books"][str(row["book"])] is book:
                        row["first"] += offset
                        row["last"] += offset
        if failed:
            raise SystemExit("Unverified editions: " + ", ".join(failed))
        rebuilt = prepare(Path(temp), offsets={int(key): KNOWN_WRAPPERS.get(
            (book["name"], book["sha256"]), 0) for key, book in queue["books"].items()})
        rebuilt["books"] = {str(code): row for code, row in rebuilt["books"].items()}
        if rebuilt != queue:
            raise SystemExit("Source ranges or attribution differ")
        from scripts import check_miller, check_tarot_source
        dreams = check_miller.check((Path(temp) / "g926.txt").read_text(encoding="utf8"),
                                    json.loads((OUT.parent / "editions.json").read_text(encoding="utf8")))
        tarot = check_tarot_source.check((Path(temp) / "g43548.txt").read_text(encoding="utf8"))
        print(dreams, "Miller and", tarot, "Tarot passages verified")
        print(len(queue["items"]), "locators reproduced")


if __name__ == "__main__":
    main()
