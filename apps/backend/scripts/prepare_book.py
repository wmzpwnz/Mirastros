"""Convert a local editorial copy to reviewable UTF-8. Requires Pandoc 3."""
import argparse
from pathlib import Path
import subprocess


def convert(source: Path, output: Path):
    kind = source.suffix[1:].lower()
    if kind not in {"epub", "fb2", "docx"}:
        raise ValueError("Expected EPUB, FB2 or DOCX")
    result = subprocess.run(
        ["pandoc", "--sandbox", "--from", kind, "--to", "plain", "--wrap=none"],
        input=source.read_bytes(), stdout=subprocess.PIPE, timeout=90, check=True,
    )
    text = result.stdout.decode("utf-8").strip()
    if not text:
        raise ValueError("No readable text")
    with output.open("x", encoding="utf-8") as file:
        file.write(text + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    convert(args.source, args.output)
