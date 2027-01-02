"""Generate client types from the real API without a running HTTP server."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

from app.main import app


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[3]
    target = root / "packages/shared-core/src/api.generated.d.ts"
    with tempfile.TemporaryDirectory() as temp:
        schema = Path(temp) / "openapi.json"
        schema.write_text(json.dumps(app.openapi(), sort_keys=True))
        generated = Path(temp) / "types.d.ts"
        subprocess.run([root / "node_modules/.bin/openapi-typescript", schema, "-o", generated,
                        "--default-non-nullable", "false"], check=True, cwd=root)
        if args.check:
            if target.read_bytes() != generated.read_bytes():
                raise SystemExit("Run python -m scripts.client_contracts and commit the regenerated declarations")
        else:
            target.write_bytes(generated.read_bytes())


if __name__ == "__main__":
    main()
