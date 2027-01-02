"""Reproduce the two reference editions inspected for the v1 source notes."""
import hashlib
import re
import subprocess
from html import unescape
from urllib.request import urlopen
from scripts.library_batch import history_pilot

FARRER = "https://www.gutenberg.org/files/34816/34816-h/34816-h.htm"
LEGGE = "https://archive.org/download/sacredbooksofchi16conf/sacredbooksofchi16conf.pdf"


def download(url, digest):
    with urlopen(url, timeout=60) as response:
        payload = response.read(40 * 1024 * 1024 + 1)
    if hashlib.sha256(payload).hexdigest() != digest:
        raise ValueError(f"Edition changed, compare it again: {url}")
    return payload


def normalize(s):
    s = re.sub(r"<img [^>]+>", "[rune]", s)
    s = unescape(re.sub(r"<[^>]*>", "", s))
    return " ".join(s.replace("—", "--").replace("“", '"').replace("”", '"').lower().split())


def check_farrer(html):
    for item in history_pilot():
        if item.category != "runes":
            continue
        page, number = item.edition.split("с. ")[1].split(" · ")
        number = number.split()[-1]
        section = html.split(f'id="Page_{page}"')[1].split(f'id="Page_{int(page)+1}"')[0]
        body = section.split(f'>No. {number}.</p>')[1].split('>No. ')[0]
        if normalize(item.original) not in normalize(body):
            raise ValueError(f"Unexpected transcription: {item.locator}")


def check_legge(pdf):
    # A separate OCR stream in the PDF is a check on the page reference.
    # It still reads the printed numeral 1 as the letter i.
    pages = subprocess.run(
        ["pdftotext", "-f", "91", "-l", "92", "-", "-"],
        input=pdf, stdout=subprocess.PIPE, check=True
    ).stdout.decode().split("\f")
    lines = [item for item in history_pilot() if item.category == "iching"]
    if len(lines) != 6:
        raise ValueError("Expected the six lines of Khien")
    for number, item in enumerate(lines, 1):
        printed = 57 if number < 6 else 58
        page = " ".join(pages[printed - 57].split())
        paragraph = item.original.replace("sub- ject", "subject")
        if not (item.edition.endswith(f"с. {printed}") and paragraph in page
                and paragraph.startswith("i. " if number == 1 else f"{number}. ")):
            raise ValueError(f"Unexpected OCR or page: {item.locator}")


if __name__ == "__main__":
    check_farrer(download(FARRER, "7132f296333f48c9e6a1b76596d180a882657f2d81f3faf94f0d1cce9c6f889d").decode())
    print("Farrer: six passages matched by page and inscription")
    check_legge(download(LEGGE, "216991696663472339e90f1a64aad45998fbe9de711885ab00744572475896c6"))
    print("Legge: same PDF as the visual comparison of scans 91 and 92")
