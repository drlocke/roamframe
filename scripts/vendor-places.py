"""Build the offline stop-naming gazetteer from a GeoNames cities1000 dump.

Usage:
    python3 scripts/vendor-places.py /path/to/cities1000.zip

Download cities1000.zip from https://download.geonames.org/export/dump/ first
(GeoNames, CC BY 4.0). The script writes public/data/geonames-places.tsv with
one populated place per line (name, latitude, longitude, importance) and
public/data/geonames-PROVENANCE.json with the source hash. Districts of larger
cities and historical or abandoned places are left out, so a hotel in a city
quarter is named after its town.
"""

import datetime
import hashlib
import io
import json
import math
import pathlib
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "public" / "data" / "geonames-places.tsv"
PROVENANCE = ROOT / "public" / "data" / "geonames-PROVENANCE.json"
SKIPPED_CODES = {"PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH"}
# Seats of government read as "the town" more than a neighbouring village.
CODE_BONUS = {
    "PPLC": 1.2,
    "PPLA": 0.9,
    "PPLA2": 0.5,
    "PPLA3": 0.25,
    "PPLA4": 0.1,
    "PPLL": -0.3,
}


def rows(source: pathlib.Path):
    if source.suffix == ".zip":
        with zipfile.ZipFile(source) as archive:
            with archive.open("cities1000.txt") as handle:
                yield from io.TextIOWrapper(handle, encoding="utf-8")
    else:
        with source.open(encoding="utf-8") as handle:
            yield from handle


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = pathlib.Path(sys.argv[1])
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    lines = []
    for line in rows(source):
        cells = line.rstrip("\n").split("\t")
        if len(cells) < 15 or cells[6] != "P" or cells[7] in SKIPPED_CODES:
            continue
        name = cells[1].strip().replace("\t", " ")
        if not name:
            continue
        population = int(cells[14] or 0)
        importance = math.log10(max(population, 1000)) + CODE_BONUS.get(cells[7], 0)
        lines.append(
            f"{name}\t{float(cells[4]):.4f}\t{float(cells[5]):.4f}\t{importance:.2f}"
        )
    lines.sort()
    data = ("\n".join(lines) + "\n").encode("utf-8")
    OUTPUT.write_bytes(data)
    PROVENANCE.write_text(
        json.dumps(
            {
                "format": "roamframe-geonames-places",
                "version": 1,
                "source": {
                    "project": "GeoNames",
                    "file": "cities1000.zip",
                    "url": "https://download.geonames.org/export/dump/cities1000.zip",
                    "sha256": digest,
                    "licence": "CC BY 4.0",
                    "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
                    "attribution": "GeoNames, https://www.geonames.org/",
                },
                "built": datetime.date.today().isoformat(),
                "output": {
                    "places": len(lines),
                    "bytes": len(data),
                    "sha256": hashlib.sha256(data).hexdigest(),
                    "skippedFeatureCodes": sorted(SKIPPED_CODES),
                },
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"wrote {OUTPUT.relative_to(ROOT)}: {len(lines)} places, {len(data)} bytes")


if __name__ == "__main__":
    main()
