"""Build the offline, read-only guide from the public catalogue and local artwork."""
import argparse
from base64 import b64encode
import json
import runpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = (ROOT / 'apps/web/public').resolve()


def export(path):
    catalog = json.loads((ROOT / 'apps/backend/app/data/tarot_rituals.json').read_text(encoding='utf8'))
    rules = runpy.run_path(str(ROOT / 'apps/backend/app/services/tarot_pairs.py'))
    catalog['bridges'] = {left: dict(zip(rules['SUITS'], questions, strict=True))
                          for left, questions in rules['BRIDGES'].items()}
    catalog['examples'] = {f"{a}-{b}": text for (a, b), text in rules['EXAMPLES'].items()}
    catalog['directions'] = {f"{int(a)}-{int(b)}": text for (a, b), text in rules['ORIENTATION'].items()}
    catalog['excerpts'] = {row['card']: row for row in json.loads(
        (ROOT / 'apps/backend/app/data/tarot_1918.json').read_text(encoding="utf8"))}
    for card in catalog['cards']:
        image = (PUBLIC / card['image'].lstrip('/')).resolve()
        if not image.is_relative_to(PUBLIC) or image.suffix != '.jpg':
            raise ValueError('Expected a local JPEG for ' + card['name'])
        card['image'] = 'data:image/jpeg;base64,' + b64encode(image.read_bytes()).decode('ascii')
    template = Path(__file__).with_name('tarot-guide.html').read_text(encoding='utf8')
    data = json.dumps(catalog, ensure_ascii=False).replace('<', r'\u003c')
    path.write_text(template.replace('/*CATALOG*/', data), encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    export(parser.parse_args().output)
