"""Cross-check every calendar date in 1900–2025. No DB or personal inputs."""
from datetime import date, timedelta
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'apps/backend'))
from app.services.matrix_atlas import calculate_atlas

CHECK = """
const {compareMatrix} = require(process.argv[1]);
const positions = require('./apps/backend/app/services/matrix_positions.json');
const assert = require('node:assert/strict');
const lines = require('node:readline').createInterface({input:process.stdin});
let count = 0;
lines.on('line', line => {
  const [day, expected] = JSON.parse(line);
  const rows = compareMatrix(day,positions);
  assert.equal(rows.length,19);
  assert.deepEqual(rows.map(p=>[p.key,p.value,p.formula]),expected,day);
  count++;
});
lines.on('close',()=>assert.equal(count,Number(process.argv[2])));
"""


def main():
    start, stop = date(1900, 1, 1), date(2026, 1, 1)
    days = (stop - start).days
    with tempfile.TemporaryDirectory() as output:
        subprocess.run([ROOT/'node_modules/.bin/tsc', 'packages/shared-core/src/matrixPair.ts',
                        '--target', 'ES2020', '--module', 'commonjs', '--skipLibCheck',
                        '--outDir', output], cwd=ROOT, check=True)
        with subprocess.Popen(['node', '-e', CHECK, Path(output)/'matrixPair.js', str(days)],
                              cwd=ROOT, stdin=subprocess.PIPE, text=True, encoding='utf8') as proc:
            for offset in range(days):
                day = (start + timedelta(days=offset)).isoformat()
                points = calculate_atlas(day)['positions']
                expected = [[p['key'], p['value'], p['formula']] for p in points]
                print(json.dumps([day, expected], ensure_ascii=False), file=proc.stdin)
            proc.stdin.close()
            if proc.wait():
                raise SystemExit('Matrix parity failed')
    print(f'{days} dates, {days * 19} position values and formula traces matched')


if __name__ == '__main__':
    main()
