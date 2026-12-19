"""Create a source-only distribution from explicit project paths; never include private runtime data."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import sys

root = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1] if len(sys.argv) > 1 else root / 'Roamframe.zip').resolve()
names = ['README.md', 'LICENSE', '.gitignore', '.env.example', 'package.json', 'package-lock.json', 'server.js', 'app.cjs', 'public', 'examples', 'tests', 'docs', 'scripts']
files = []
for name in names:
    p = root / name
    if not p.exists():
        raise SystemExit(f'Missing required delivery path: {name}')
    for f in ([p] if p.is_file() else sorted(p.rglob('*'))):
        if not f.is_file():
            continue
        rel = f.relative_to(root)
        public_data = rel.parts[:2] == ('public', 'data')
        if public_data and rel.name not in {'countries.geojson', 'flags-atlas.png', 'flags-LICENSE.txt', 'countries-PROVENANCE.json', 'atlas-land.geojson', 'atlas-roads.geojson', 'atlas-urban.geojson', 'atlas-rivers.geojson', 'atlas-lakes.geojson', 'atlas-places.geojson', 'atlas-PROVENANCE.json', 'geonames-places.tsv', 'geonames-PROVENANCE.json'}:
            raise SystemExit(f'Unexpected file in public country assets: {rel}')
        if any(part in {'node_modules', '.git', '__pycache__', 'artifacts', 'test-results'} or (part == 'data' and not public_data) for part in rel.parts):
            continue
        if f.name == '.env' or f.suffix in {'.pyc', '.key', '.pem', '.zip', '.log'}:
            raise SystemExit(f'Unexpected private or temporary delivery file: {rel}')
        files.append((f, rel))
output.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(output, 'w', ZIP_DEFLATED, compresslevel=9) as z:
    for f, rel in files:
        z.write(f, 'Roamframe/' + rel.as_posix())
with ZipFile(output) as z:
    assert z.testzip() is None
    assert len(z.namelist()) == len(files)
print(f'{output}: {len(files)} files, {output.stat().st_size:,} bytes; ZIP integrity verified')
