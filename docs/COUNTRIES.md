# Country context assets

Satellite country context is built from **Natural Earth 1:50 million Admin 0 countries**. Natural Earth's vector/raster data is in the public domain; its authors explicitly allow personal/commercial use and modification without an on-video credit. The satellite imagery provider's independent attribution rules still apply.

- Terms: <https://www.naturalearthdata.com/about/terms-of-use/>
- Source repository: <https://github.com/nvkelso/natural-earth-vector>
- Pinned source commit: `ca96624a56bd078437bca8184e78163e5039ad19`.
- Data: `public/data/countries.geojson`, a public global GeoJSON FeatureCollection with 242 countries/territories, names, source ISO codes, interior label anchors, ranking and atlas references.
- The 1:50m rings are simplified by at most a 0.018-degree planar tolerance and rounded to four decimal places for a compact regional context layer. Tiny island rings are retained. Twelve source label anchors lying outside their generalized land geometry are moved to a verified interior point. These are cartographic context boundaries, not survey, navigation, legal or current-border determinations. Natural Earth's treatment of disputed regions/territories is not a claim about recognition.

Flags are the **flag-icons 7.6.0** 4:3 SVG collection, licensed under MIT. The original MIT notice is retained in `public/data/flags-LICENSE.txt`. All 257 two-letter source SVGs are included under `scripts/country-flags/` for reproducibility; those source files are outside the deployed public directory. Unknown/unavailable country flags are represented by `flag: null`, never a guessed flag.

- Project and licence: <https://github.com/lipis/flag-icons>
- Pinned package: <https://registry.npmjs.org/flag-icons/-/flag-icons-7.6.0.tgz>
- Source SHA-512 and generated SHA-256 checksums: `public/data/countries-PROVENANCE.json`.

Runtime uses **one global 1280 × 637 PNG atlas**, `public/data/flags-atlas.png`. Its 257 rectangles are embedded in the GeoJSON metadata. Each source flag occupies 60 × 45 pixels, with padding inside 64 × 49 cells; this is sufficient for the small background country marks in a 1080p film. The complete country data and the same complete atlas are loaded for every client. No per-country image requests, flag CDNs, external fonts or reverse geocoding disclose the selected journey to Roamframe's host. Normal satellite map tile requests still disclose viewed geographic areas to that provider.

`public/country-data.js` exports:

- `getCountries()` → the validated normalized country array.
- `getCountryAssets()` → `{ countries, flagAtlas, flagRects }`; waits for the single atlas image to decode before export. `flagRects[country.flag]` is `[sourceX, sourceY, width, height]` for Canvas `drawImage`.
- `pointInCountry({lat,lng}, country)` → polygon/hole-aware containment with dateline handling.
- `countryRings(country, referenceLng)` → complete consistently unwrapped rings. Project these directly; wrapping every vertex separately can draw a false line across the world.
- `countryBounds(country, referenceLng)` → bounds in the same longitude branch.

The borders/names are context only. They must not be used to infer travel countries, booking evidence or extra trip statistics. Actual trace and story markers remain independent of this data.

## Rebuild

The supplied assets are ready to deploy. Rebuilding needs Node.js 22+, a `tar` executable, the development dependencies and installed Playwright Chromium:

```sh
npm ci
npx playwright install chromium
node scripts/vendor-countries.mjs
node --test tests/country-data.test.js
```

On Linux, Chromium may require the system packages listed by Playwright. The script downloads only the pinned public source files, verifies the flag tarball's SHA-512 before extraction, rejects external/active SVG content, builds the atlas in Chromium, and records provenance. No user journey is read. The runtime has no dependency on the source repositories or npm registry.
