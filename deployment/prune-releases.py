"""Called under the receiver lock. Only release directories are disposable."""
from pathlib import Path
import re
import subprocess
import sys


def prune(root, previous):
    folder = root / "releases"
    current = (root / "current").resolve(strict=True)
    pattern = re.compile(r"[a-f0-9]{40}\.[A-Za-z0-9]{6}")
    if folder.is_symlink() or not (root / "current").is_symlink():
        raise ValueError("Invalid release layout")
    entries = [p for p in folder.iterdir()
               if pattern.fullmatch(p.name) and not p.is_symlink() and p.is_dir()]
    if current not in entries or previous not in entries or previous == current:
        raise ValueError("Missing active or rollback release")
    for item in entries:
        if item not in (current, previous) and not item.is_mount():
            if (root / "current").resolve(strict=True) != current:
                raise RuntimeError("Active release changed")
            subprocess.run(["rm", "-rf", "--one-file-system", "--", str(item)], check=True)


if __name__ == "__main__":
    prune(Path(sys.argv[1]), Path(sys.argv[2]))
