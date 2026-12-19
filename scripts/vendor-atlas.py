#!/usr/bin/env python3
"""Rebuild Roamframe's clean, generalized public-domain world atlas.

Python 3 standard library only. Network is used at build time to download pinned
Natural Earth GeoJSON and self-hostable Open Sans glyphs. No trip data is read.
Run from any directory: python3 scripts/vendor-atlas.py

This is an overview atlas at 1:10 million, not a street-navigation dataset.
"""

import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path
import tempfile
import unicodedata
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
NE_COMMIT = "ca96624a56bd078437bca8184e78163e5039ad19"
FONT_COMMIT = "601ae60796ceceda2cbd2ed3d2ea92d17a84be4b"
FONT_SOURCE_COMMIT = "d48c5fce2fc58b55c98d353558d807cac45e7262"
TOLERANCE = 0.0015
DATASETS = {
    "land": "ne_10m_land.geojson",
    "roads": "ne_10m_roads.geojson",
    "urban": "ne_10m_urban_areas.geojson",
    "rivers": "ne_10m_rivers_lake_centerlines.geojson",
    "lakes": "ne_10m_lakes.geojson",
    "places": "ne_10m_populated_places_simple.geojson",
}
FONTS = {
    "Open Sans Semibold/0-255.pbf": f"https://raw.githubusercontent.com/maplibre/demotiles/{FONT_COMMIT}/font/Open%20Sans%20Semibold/0-255.pbf",
    "Open Sans Semibold/256-511.pbf": f"https://raw.githubusercontent.com/maplibre/demotiles/{FONT_COMMIT}/font/Open%20Sans%20Semibold/256-511.pbf",
    "APACHE-2.0.txt": f"https://raw.githubusercontent.com/openmaptiles/fonts/{FONT_SOURCE_COMMIT}/open-sans/LICENSE.txt",
    "MAPLIBRE-DEMOTILES-LICENSE.txt": f"https://raw.githubusercontent.com/maplibre/demotiles/{FONT_COMMIT}/LICENSE",
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read_source(url, cache):
    file = cache / sha(url.encode())
    if file.exists():
        return file.read_bytes()
    request = urllib.request.Request(url, headers={"User-Agent": "Roamframe-atlas-vendor/1.0"})
    with urllib.request.urlopen(request, timeout=120) as response:
        data = response.read(100_000_001)
    if len(data) > 100_000_000:
        raise ValueError("Atlas source exceeds bounded source download")
    file.write_bytes(data)
    return data


def number(value, default=0):
    try:
        value = float(value)
        return value if math.isfinite(value) else default
    except (TypeError, ValueError):
        return default


def ascii_name(properties):
    name = (properties.get("nameascii") or properties.get("NAMEASCII")
            or properties.get("name_en") or properties.get("NAME_EN")
            or properties.get("name") or properties.get("NAME") or "")
    return unicodedata.normalize("NFKD", str(name)).encode("ascii", "ignore").decode().strip()


def segment_distance_squared(point, start, end):
    dx, dy = end[0] - start[0], end[1] - start[1]
    t = 0 if not (dx or dy) else max(0, min(1, ((point[0]-start[0])*dx+(point[1]-start[1])*dy)/(dx*dx+dy*dy)))
    return (point[0]-start[0]-t*dx)**2+(point[1]-start[1]-t*dy)**2


def simplify_line(points):
    if len(points) <= 2:
        return points
    keep = {0, len(points)-1}
    stack = [(0, len(points)-1)]
    while stack:
        start, end = stack.pop()
        best, index = TOLERANCE*TOLERANCE, None
        for i in range(start+1, end):
            distance = segment_distance_squared(points[i], points[start], points[end])
            if distance > best:
                best, index = distance, i
        if index is not None:
            keep.add(index)
            stack.extend(((start, index), (index, end)))
    return [points[i] for i in sorted(keep)]


def quantize(points):
    result = []
    for p in points:
        point = [round(p[0], 4), round(p[1], 4)]
        if not all(math.isfinite(v) for v in point) or abs(point[0]) > 180.0001 or abs(point[1]) > 90.0001:
            raise ValueError("Invalid source coordinate")
        if not result or result[-1] != point:
            result.append(point)
    return result


def ring(points):
    points = quantize(points)
    if not points:
        return None
    if points[0] != points[-1]:
        points.append(points[0])
    if len(points) < 4:
        return None
    # Splitting a closed ring at its furthest vertex prevents the open-line
    # simplifier from collapsing the entire polygon into its first/last point.
    far = max(range(1, len(points)-1), key=lambda i: (points[i][0]-points[0][0])**2+(points[i][1]-points[0][1])**2)
    result = simplify_line(points[:far+1])[:-1]+simplify_line(points[far:])
    return result if len(result) >= 4 else points


def polygon(rings):
    if not rings:
        return None
    outer = ring(rings[0])
    if not outer:
        return None
    return [outer]+[r for r in (ring(points) for points in rings[1:]) if r]


def geometry(source):
    kind, points = source["type"], source["coordinates"]
    if kind == "Point":
        coordinates = quantize([points])[0]
    elif kind == "LineString":
        coordinates = simplify_line(quantize(points))
        if len(coordinates) < 2:
            return None
    elif kind == "MultiLineString":
        coordinates = [p for p in (simplify_line(quantize(line)) for line in points) if len(p) >= 2]
    elif kind == "Polygon":
        coordinates = polygon(points)
    elif kind == "MultiPolygon":
        coordinates = [p for p in (polygon(rings) for rings in points) if p]
    else:
        raise ValueError(f"Unsupported source geometry {kind}")
    return {"type": kind, "coordinates": coordinates} if coordinates else None


def properties(layer, source):
    rank = number(source.get("scalerank"), 8)
    result = {"name": ascii_name(source), "rank": rank,
              "minzoom": max(0, min(10, number(source.get("min_zoom"), 0))), "kind": layer}
    if layer == "roads":
        value = str(source.get("type") or "").lower()
        result["kind"] = ("ferry" if "ferry" in value else
                          "motorway" if value in ("major highway", "beltway", "bypass") else
                          "secondary" if value == "secondary highway" else
                          "primary" if value == "road" else "other")
    if layer == "places":
        population = max(0, int(number(source.get("pop_max"))))
        result["population"] = population
        # Natural Earth's complete point catalog deliberately includes small
        # settlements for geographical coverage. Keep them for close zooms,
        # showing only capitals/major population centres on regional frames.
        inferred = (2 if population >= 10_000_000 else 3 if population >= 3_000_000 else
                    4 if population >= 1_000_000 else 5 if population >= 300_000 else
                    6 if population >= 80_000 else 7 if population >= 20_000 else 8)
        result["minzoom"] = max(0, min(10, number(source.get("min_zoom"), inferred)))
    return result


def compact(layer, source):
    features = []
    for f in source["features"]:
        g = geometry(f["geometry"])
        if not g:
            continue
        p = properties(layer, f["properties"])
        if layer == "places" and not p["name"]:
            continue
        features.append({"type": "Feature", "properties": p, "geometry": g})
    return {"type": "FeatureCollection", "features": features}


def json_bytes(value):
    return (json.dumps(value, separators=(",", ":"), ensure_ascii=False, allow_nan=False)+"\n").encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-cache", type=Path, default=Path(tempfile.gettempdir())/"roamframe-atlas-source-cache")
    args = parser.parse_args()
    args.source_cache.mkdir(parents=True, exist_ok=True)
    output = ROOT/"public/data"
    output.mkdir(parents=True, exist_ok=True)
    provenance = {"dataset": "Natural Earth generalized world atlas", "scale": "1:10,000,000",
                  "licence": "Public domain; attribution not required", "terms": "https://www.naturalearthdata.com/about/terms-of-use/",
                  "sourceCommit": NE_COMMIT, "toleranceDegrees": TOLERANCE, "decimalPlaces": 4,
                  "limitations": "Generalized and historical major roads, settlement footprints, hydrography and coastlines; not street-level mapping or navigation. Imported GPS traces are independent of this background.",
                  "layers": {}, "fonts": {}}
    for layer, filename in DATASETS.items():
        url = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/{NE_COMMIT}/geojson/{filename}"
        original = read_source(url, args.source_cache)
        source = json.loads(original)
        data = compact(layer, source)
        encoded = json_bytes(data)
        target = output/f"atlas-{layer}.geojson"
        target.write_bytes(encoded)
        provenance["layers"][layer] = {"source": url, "sourceSha256": sha(original), "file": target.name,
                                        "sha256": sha(encoded), "sourceFeatures": len(source["features"]),
                                        "features": len(data["features"]), "bytes": len(encoded)}
        print(f"{target.name}: {len(data['features']):,} features, {len(encoded):,} bytes, {len(gzip.compress(encoded)):,} gzip", flush=True)
    font_output = ROOT/"public/fonts/atlas"
    for filename, url in FONTS.items():
        data = read_source(url, args.source_cache)
        target = font_output/filename
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        provenance["fonts"][filename] = {"source": url, "sha256": sha(data), "bytes": len(data)}
    notice = """Open Sans Semibold font glyphs for Roamframe's local atlas.

Font: Open Sans Semibold.
Digitized data copyright \u00a9 2011, Google Corporation.
Open Sans is a trademark of Google and may be registered in certain jurisdictions.
Licensed under the Apache License, Version 2.0; see APACHE-2.0.txt.
These existing signed-distance-field PBF glyph ranges are redistributed
unchanged from maplibre/demotiles, which generated them from the Open Sans
fonts in openmaptiles/fonts. Repository license is retained separately.
Sources, immutable commits and SHA-256 checksums are in
public/data/atlas-PROVENANCE.json. No on-map font attribution is required.

Only Latin ranges 0-255 and 256-511 are bundled. Natural Earth basemap labels
use English/ASCII names. User stop titles are drawn with local system fonts
on the separate Canvas overlay, so this range does not restrict them.
"""
    (font_output/"NOTICE.txt").write_text(notice)
    (output/"atlas-PROVENANCE.json").write_bytes(json_bytes(provenance))
    print("Atlas source provenance and self-hosted font licenses written.")


if __name__ == "__main__":
    main()
