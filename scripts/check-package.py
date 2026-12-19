#!/usr/bin/env python3
"""Check a Roamframe release archive against source and its public-data allowlist.

This is an inventory/integrity check, not a replacement for a secret scanner.
All included files must match the current workspace byte-for-byte.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import stat
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
ALLOWED_TOP = {
    "README.md", "LICENSE", ".gitignore", ".env.example", "package.json",
    "package-lock.json", "server.js", "app.cjs", "public", "examples",
    "tests", "docs", "scripts",
}
PUBLIC_DATA = {
    "countries.geojson", "flags-atlas.png", "flags-LICENSE.txt", "countries-PROVENANCE.json",
    "atlas-land.geojson", "atlas-roads.geojson", "atlas-urban.geojson", "atlas-rivers.geojson",
    "atlas-lakes.geojson", "atlas-places.geojson", "atlas-PROVENANCE.json",
    "geonames-places.tsv", "geonames-PROVENANCE.json",
}
FORBIDDEN_COMPONENTS = {
    "node_modules", ".git", "__pycache__", "artifacts", "delivery", "test-results",
    "playwright-report", "browser-profile", "profiles", "sessions", "uploads", "storage",
    ".ssh", ".aws", ".config",
}
REQUIRED = {
    "README.md", "LICENSE", ".env.example", "package.json", "package-lock.json", "server.js",
    "app.cjs", "docs/HOSTING.md", "docs/ATLAS.md", "public/index.html", "public/app.js",
    "public/map-provider.js", "public/atlas-style.js", "scripts/vendor-atlas.py",
    "public/fonts/atlas/Open Sans Semibold/0-255.pbf",
    "public/fonts/atlas/Open Sans Semibold/256-511.pbf",
    "public/fonts/atlas/APACHE-2.0.txt", "public/fonts/atlas/MAPLIBRE-DEMOTILES-LICENSE.txt",
    "public/fonts/atlas/NOTICE.txt",
} | {"public/data/"+name for name in PUBLIC_DATA}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def verify(archive, version):
    hashes, contents = {}, {}
    total_bytes = 0
    with ZipFile(archive) as z:
        assert len(z.infolist()) <= 2000, "Archive contains too many files"
        assert z.testzip() is None, "ZIP CRC failure"
        for item in z.infolist():
            name = item.filename
            full = PurePosixPath(name)
            assert not item.is_dir(), f"Unexpected directory-only entry: {name}"
            assert not full.is_absolute() and full.parts[0] == "Roamframe", f"Invalid archive root: {name}"
            assert name == full.as_posix() and "\\" not in name and ".." not in full.parts, f"Unsafe path: {name}"
            relative = PurePosixPath(*full.parts[1:])
            parts = relative.parts
            assert parts and parts[0] in ALLOWED_TOP, f"Unexpected root content: {name}"
            assert not set(parts).intersection(FORBIDDEN_COMPONENTS), f"Private/development path: {name}"
            assert not stat.S_ISLNK(item.external_attr >> 16), f"Symlink: {name}"
            assert not item.flag_bits & 1, f"Encrypted entry: {name}"
            public_data = parts[:2] == ("public", "data")
            assert "data" not in parts or public_data, f"Private data directory: {name}"
            if public_data:
                assert len(parts) == 3 and parts[-1] in PUBLIC_DATA, f"Unrecognized public-data asset: {name}"
            assert relative.name != ".env" and relative.name != ".DS_Store", f"Private/temp file: {name}"
            assert relative.suffix.lower() not in {".pyc", ".key", ".pem", ".zip", ".log"}, f"Private/temp extension: {name}"
            assert relative.as_posix() not in hashes, f"Duplicate ZIP entry: {name}"
            assert item.file_size <= 100_000_000, f"Oversized individual entry: {name}"
            total_bytes += item.file_size
            assert total_bytes <= 512_000_000, "Archive expands beyond the release size bound"
            data = z.read(item)
            source = ROOT.joinpath(*parts)
            assert source.is_file() and not source.is_symlink(), f"Missing/nonregular workspace source: {relative}"
            assert digest(data) == digest(source.read_bytes()), f"Workspace/archive mismatch: {relative}"
            hashes[relative.as_posix()] = digest(data)
            if relative.suffix in {".json", ".geojson"} and (relative.name in {"package.json", "package-lock.json"} or public_data):
                contents[relative.as_posix()] = json.loads(data)
        missing = REQUIRED-set(hashes)
        assert not missing, f"Missing required files: {sorted(missing)}"
        assert contents["package.json"]["version"] == version, "Package version mismatch"
        assert contents["package-lock.json"]["version"] == version, "Lockfile version mismatch"
        assert contents["package-lock.json"]["packages"][""]["version"] == version, "Lockfile root-package version mismatch"
        provenance = contents["public/data/atlas-PROVENANCE.json"]
        for record in provenance["layers"].values():
            path = "public/data/"+record["file"]
            assert hashes[path] == record["sha256"], f"Atlas provenance mismatch: {path}"
        for font, record in provenance["fonts"].items():
            path = "public/fonts/atlas/"+font
            assert hashes[path] == record["sha256"], f"Font/license provenance mismatch: {path}"
    return {"status": "pass", "version": version, "archive": archive.name,
            "bytes": archive.stat().st_size, "sha256": digest(archive.read_bytes()),
            "files": len(hashes), "expandedBytes": total_bytes, "crcVerified": True,
            "allEntriesMatchWorkspace": True, "privatePathsExcluded": True,
            "publicDataAllowlistVerified": True, "atlasAndFontProvenanceVerified": True,
            "fileHashes": hashes}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--version", default=json.loads((ROOT/"package.json").read_text())["version"])
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    result = verify(args.archive.resolve(), args.version)
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(result, indent=2)+"\n")
    print(json.dumps({key: value for key, value in result.items() if key != "fileHashes"}, indent=2))


if __name__ == "__main__":
    main()
