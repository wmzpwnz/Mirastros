from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
import sys
import unittest


class Releases(unittest.TestCase):
    def test_retention(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            folder = root / 'releases'
            folder.mkdir()
            active, previous, old, link = [folder / (str(i)*40 + '.a12345') for i in range(4)]
            shared = folder / 'uploads'
            for path in (active, previous, old, shared):
                path.mkdir()
            link.symlink_to(shared)
            (root / 'current').symlink_to(active)
            cmd = [sys.executable, Path(__file__).with_name('prune-releases.py'), root]
            for bad in (active, link, shared, root / 'missing'):
                self.assertNotEqual(subprocess.run(cmd+[bad], capture_output=True).returncode, 0)
                self.assertTrue(old.exists())
            subprocess.run(cmd+[previous], check=True)
            self.assertEqual(set(folder.iterdir()), {active, previous, shared, link})


if __name__ == '__main__':
    unittest.main()
