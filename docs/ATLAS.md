# Clean road atlas

Roamframe's clean road background is a locally rendered **Natural Earth world
atlas at 1:10 million**, with an original restrained color scheme. It uses
public-domain land, lakes, rivers, urban footprints, major roads and populated
places. It does not use OpenStreetMap, OpenMapTiles or OpenFreeMap imagery or
styles. A source-notes download remains available, without a map-provider
caption or watermark in the film.

Natural Earth's [official terms](https://www.naturalearthdata.com/about/terms-of-use/)
place all its raster and vector map datasets in the public domain and explicitly
state that crediting the authors is unnecessary. The original Roamframe style
does not inherit the separate attribution conditions of a detailed OSM map.
This changes the background source; it does not strip notices from an OSM map.

## Detail and location accuracy

This is a **generalized overview atlas**, with historic major-road geometry,
coastlines and settlement points. It is not a current street map, a routing
service or a street-level navigation product. It omits many local roads and
buildings; roads, coastlines and city label positions can be approximate at a
close zoom. Zooming in cannot create more source detail.

The user's original imported GPS trace and edited story-marker coordinates
remain separate and unchanged. They are never snapped to, rerouted along, or
inferred from the atlas background. On close views a detailed GPS trace can
differ from a generalized major-road line. Custom story names belong to their
actual marker coordinates, independently of approximate basemap city labels.

An independently rendered detailed OSM street source still has its own
attribution requirement. Choosing a credit-free atlas does not change the
rights attached to a different source or to earlier exported videos.

## Bundled assets

All geographic sources are pinned to Natural Earth's official repository
commit `ca96624a56bd078437bca8184e78163e5039ad19`. Sources are the
`ne_10m_land`, `ne_10m_roads`, `ne_10m_urban_areas`,
`ne_10m_rivers_lake_centerlines`, `ne_10m_lakes`, and
`ne_10m_populated_places_simple` GeoJSON layers. Native thematic releases
have different update dates; the common commit is a reproducibility pin,
not a claim that every source feature was recently surveyed.

| Public file                 | Features | Uncompressed bytes |
| --------------------------- | -------: | -----------------: |
| `data/atlas-land.geojson`   |       11 |          6,960,103 |
| `data/atlas-roads.geojson`  |   56,600 |         19,119,744 |
| `data/atlas-urban.geojson`  |   11,878 |          5,814,162 |
| `data/atlas-rivers.geojson` |    1,454 |          4,071,572 |
| `data/atlas-lakes.geojson`  |    1,355 |          2,330,062 |
| `data/atlas-places.geojson` |    7,342 |          1,259,822 |

The six layers total about 39.6 MB before HTTP compression, about 9.5 MB with
gzip. They contain worldwide public map data, never a user's travel history.
Deploy the entire `public/data/` directory. Enable normal static-text HTTP
compression on the host where available; the application does not need a GIS
server or a paid map API for the atlas. Browser loading can take longer than
an ordinary small map tile, especially on mobile connections.

Source and output SHA-256 checksums, source URLs, counts and processing settings
are recorded in `public/data/atlas-PROVENANCE.json`. The existing country-context
dataset and flag atlas have their separate provenance file and licenses.

## Local labels and font license

Basemap labels use English/ASCII Natural Earth names and self-hosted **Open Sans
Semibold** glyphs. Glyph ranges `0-255.pbf` and `256-511.pbf` are bundled under
`public/fonts/atlas/Open Sans Semibold/`; no external font service is queried.
User-provided story labels are drawn separately by Canvas with system fonts,
so these bundled glyph ranges do not restrict a user's own titles.

The Open Sans source font's copyright notice is **Digitized data copyright
© 2011, Google Corporation**. It is licensed under Apache 2.0; the original
license is retained at `public/fonts/atlas/APACHE-2.0.txt`. The unmodified PBFs
come from MapLibre's demo repository, pinned to
`601ae60796ceceda2cbd2ed3d2ea92d17a84be4b`; that repository's BSD license is
also retained. The upstream font license is pinned through openmaptiles/fonts
commit `d48c5fce2fc58b55c98d353558d807cac45e7262`. A software/font license
notice in the distributed application does not require an on-frame map credit.
No Google logo or endorsement is claimed.

## Rebuilding

Run with Python 3 and network access, using only its standard library:

```sh
python3 scripts/vendor-atlas.py
```

The script uses immutable upstream commits. Downloads are temporarily cached
outside the project under the system's temporary directory. It keeps only
needed properties, applies a 0.0015-degree line simplification, rounds
coordinates to four decimal places, normalizes road classes, and writes the
six public layers, glyphs, licenses and provenance. A single degenerate river
line collapses during validation and is omitted; 1,454 valid river features
remain. Small valid polygons are retained instead of being collapsed away.
No user file, account or recorded location is read by this build script.
