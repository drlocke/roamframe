/** Public, global country context assets. The same files are loaded for every
 * journey; requesting a flag never discloses which country a visitor viewed. */
const EARTH_LAT_LIMIT = 90;
const unwrap = (lng, reference) =>
  lng + 360 * Math.round((reference - lng) / 360);
const ringCache = new WeakMap();
function unwrappedRing(ring) {
  let cached = ringCache.get(ring);
  if (cached) return cached;
  let previous = ring[0][0],
    minLng = Infinity,
    maxLng = -Infinity;
  const points = ring.map(([lng, lat]) => {
    previous = unwrap(lng, previous);
    minLng = Math.min(minLng, previous);
    maxLng = Math.max(maxLng, previous);
    return [previous, lat];
  });
  cached = { points, minLng, maxLng, middle: (minLng + maxLng) / 2 };
  ringCache.set(ring, cached);
  return cached;
}

/** Unwrap whole rings instead of joining opposite sides of the world. */
export function countryRings(country, referenceLng = country.label?.lng || 0) {
  const geometry = country.geometry || country;
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.flatMap((polygon) =>
    polygon.map((ring) => {
      const { points, middle } = unwrappedRing(ring);
      const shift = 360 * Math.round((referenceLng - middle) / 360);
      return points.map(([lng, lat]) => [lng + shift, lat]);
    }),
  );
}
function inRing(point, ring) {
  const { points: unwrapped, middle, minLng, maxLng } = unwrappedRing(ring);
  let x = unwrap(point.lng, middle);
  const y = point.lat;
  if (x < minLng && x + 360 <= maxLng) x += 360;
  if (x > maxLng && x - 360 >= minLng) x -= 360;
  let inside = false;
  for (let i = 0, j = unwrapped.length - 1; i < unwrapped.length; j = i++) {
    const ax = unwrapped[i][0],
      ay = unwrapped[i][1],
      bx = unwrapped[j][0],
      by = unwrapped[j][1];
    const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
    if (
      Math.abs(cross) < 1e-10 &&
      x >= Math.min(ax, bx) - 1e-10 &&
      x <= Math.max(ax, bx) + 1e-10 &&
      y >= Math.min(ay, by) - 1e-10 &&
      y <= Math.max(ay, by) + 1e-10
    )
      return true;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
      inside = !inside;
  }
  return inside;
}
/** Polygon holes, island groups and dateline countries are handled locally. */
export function pointInCountry(point, country) {
  const geometry = country.geometry || country;
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some(
    (polygon) =>
      inRing(point, polygon[0]) &&
      !polygon.slice(1).some((hole) => inRing(point, hole)),
  );
}
export function countryBounds(country, referenceLng = country.label?.lng || 0) {
  const rings = countryRings(country, referenceLng);
  return rings.reduce(
    (bounds, ring) => {
      for (const [lng, lat] of ring) {
        bounds.minLng = Math.min(bounds.minLng, lng);
        bounds.maxLng = Math.max(bounds.maxLng, lng);
        bounds.minLat = Math.min(bounds.minLat, lat);
        bounds.maxLat = Math.max(bounds.maxLat, lat);
      }
      return bounds;
    },
    {
      minLng: Infinity,
      maxLng: -Infinity,
      minLat: Infinity,
      maxLat: -Infinity,
    },
  );
}

export function parseCountryDataset(data) {
  if (
    data?.type !== "FeatureCollection" ||
    data.meta?.format !== "roamframe-country-context" ||
    data.meta?.version !== 1 ||
    !Array.isArray(data.features) ||
    !data.features.length ||
    data.features.length > 300
  )
    throw new Error("The public country context data is invalid.");
  let total = 0;
  const seen = new Set(),
    countries = data.features.map((feature) => {
      const p = feature.properties,
        g = feature.geometry;
      if (
        feature.type !== "Feature" ||
        !p ||
        typeof p.id !== "string" ||
        !/^(?:[a-z]{2}(?:-[a-z0-9]{2,8})?|ne-[a-z0-9]{2,8})$/.test(p.id) ||
        seen.has(p.id) ||
        typeof p.name !== "string" ||
        !p.name.length ||
        p.name.length > 100 ||
        (p.iso2 !== null && !/^[A-Z]{2}$/.test(p.iso2)) ||
        !Number.isFinite(p.minZoom) ||
        p.minZoom < 0 ||
        p.minZoom > 22 ||
        !Number.isFinite(p.labelRank) ||
        p.labelRank < 0 ||
        p.labelRank > 10 ||
        !Number.isFinite(p.label?.lat) ||
        !Number.isFinite(p.label?.lng) ||
        Math.abs(p.label.lat) > EARTH_LAT_LIMIT ||
        Math.abs(p.label.lng) > 180 ||
        !["Polygon", "MultiPolygon"].includes(g?.type)
      )
        throw new Error("The public country context data is invalid.");
      seen.add(p.id);
      const polygons = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      if (!Array.isArray(polygons) || polygons.length > 1000)
        throw new Error("The public country context data is invalid.");
      for (const polygon of polygons) {
        if (!Array.isArray(polygon) || !polygon.length || polygon.length > 1000)
          throw new Error("The public country context data is invalid.");
        for (const ring of polygon) {
          if (!Array.isArray(ring) || ring.length < 4)
            throw new Error("The public country context data is invalid.");
          total += ring.length;
          if (total > 300000)
            throw new Error("The public country context data is too large.");
          for (const v of ring)
            if (
              !Array.isArray(v) ||
              v.length !== 2 ||
              !Number.isFinite(v[0]) ||
              !Number.isFinite(v[1]) ||
              Math.abs(v[0]) > 180 ||
              Math.abs(v[1]) > 90
            )
              throw new Error("The public country context data is invalid.");
          if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1])
            throw new Error("A public country ring is not closed.");
        }
      }
      const country = { ...p, geometry: g };
      if (!pointInCountry(country.label, country))
        throw new Error("A country label has no valid geographic anchor.");
      return country;
    });
  const atlas = data.meta.flags;
  if (
    atlas?.url !== "/data/flags-atlas.png" ||
    !Number.isInteger(atlas.width) ||
    !Number.isInteger(atlas.height) ||
    atlas.width <= 0 ||
    atlas.height <= 0 ||
    atlas.width > 2048 ||
    atlas.height > 2048 ||
    !atlas.rects ||
    typeof atlas.rects !== "object"
  )
    throw new Error("The public country flags are invalid.");
  for (const [id, rect] of Object.entries(atlas.rects)) {
    if (
      !/^[a-z]{2}$/.test(id) ||
      !Array.isArray(rect) ||
      rect.length !== 4 ||
      !rect.every(Number.isFinite) ||
      rect[0] < 0 ||
      rect[1] < 0 ||
      rect[2] <= 0 ||
      rect[3] <= 0 ||
      rect[0] + rect[2] > atlas.width ||
      rect[1] + rect[3] > atlas.height
    )
      throw new Error("The public country flags are invalid.");
  }
  for (const country of countries)
    if (
      country.flag !== null &&
      (typeof country.flag !== "string" ||
        !Object.hasOwn(atlas.rects, country.flag))
    )
      throw new Error("A country references an unavailable flag.");
  return { countries, flagRects: atlas.rects, atlas };
}
let datasetPromise, assetsPromise;
async function dataset() {
  if (!datasetPromise)
    datasetPromise = fetch(
      new URL("data/countries.geojson", import.meta.url).href,
    )
      .then(async (response) => {
        if (!response.ok)
          throw new Error("Country context could not load. Retry the map.");
        const text = await response.text();
        if (text.length > 3 * 1024 * 1024)
          throw new Error("Country context is too large.");
        return parseCountryDataset(JSON.parse(text));
      })
      .catch((error) => {
        datasetPromise = null;
        throw error;
      });
  return datasetPromise;
}
const displayNames = new Map();
/** A country's name in one of the film languages. English keeps the bundled
 * Natural Earth name; other languages come from the browser's own Unicode CLDR
 * data by ISO code, and fall back to English where a region has no code or
 * the browser has no name for it. */
export function countryName(country, language = "en") {
  const english = String(country?.name ?? "").replace(" and ", " & ");
  if (language === "en" || !country?.iso2) return english;
  if (!displayNames.has(language))
    try {
      displayNames.set(
        language,
        new Intl.DisplayNames([language], { type: "region", fallback: "none" }),
      );
    } catch {
      displayNames.set(language, null);
    }
  try {
    return displayNames.get(language)?.of(country.iso2) || english;
  } catch {
    return english;
  }
}

let landRequest = null;
/** The clean atlas's detailed land outline (Natural Earth 1:10 million) in
 * Mercator world units, for clipping effects to real coastlines; the country
 * outlines are generalised and bridge bays and straits. Loaded once. */
export async function getLandMask(fetchImpl = fetch) {
  landRequest ??= fetchImpl(
    new URL("data/atlas-land.geojson", import.meta.url).href,
  )
    .then((response) => {
      if (!response.ok) throw Error("The land outline is unavailable.");
      return response.json();
    })
    .then((collection) =>
      (collection.features ?? []).flatMap((feature) => {
        const g = feature.geometry,
          polygons =
            g?.type === "Polygon"
              ? [g.coordinates]
              : g?.type === "MultiPolygon"
                ? g.coordinates
                : [];
        return polygons.flatMap((polygon) =>
          polygon.map((ring) => {
            const x = new Float64Array(ring.length),
              y = new Float64Array(ring.length);
            let minX = Infinity,
              minY = Infinity,
              maxX = -Infinity,
              maxY = -Infinity;
            ring.forEach(([lng, lat], i) => {
              const latitude =
                (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180;
              x[i] = ((lng + 180) / 360) * 512;
              y[i] =
                ((1 -
                  Math.log(Math.tan(Math.PI / 4 + latitude / 2)) / Math.PI) /
                  2) *
                512;
              minX = Math.min(minX, x[i]);
              maxX = Math.max(maxX, x[i]);
              minY = Math.min(minY, y[i]);
              maxY = Math.max(maxY, y[i]);
            });
            return { x, y, bounds: { minX, minY, maxX, maxY } };
          }),
        );
      }),
    )
    .catch((error) => {
      landRequest = null;
      throw error;
    });
  return landRequest;
}

export async function getCountries() {
  return (await dataset()).countries;
}
/** Decode the single global atlas before drawing/exporting. No per-country
 * image requests, fonts, geocoding, account storage or location uploads. */
export async function getCountryAssets() {
  if (!assetsPromise)
    assetsPromise = dataset()
      .then(async (data) => {
        const flagAtlas = new Image();
        // The dataset names its atlas from the app root; load it beside this module.
        flagAtlas.src = new URL(`.${data.atlas.url}`, import.meta.url).href;
        await flagAtlas.decode();
        if (
          flagAtlas.naturalWidth !== data.atlas.width ||
          flagAtlas.naturalHeight !== data.atlas.height
        )
          throw new Error("Country flag atlas dimensions are invalid.");
        return {
          countries: data.countries,
          flagAtlas,
          flagRects: data.flagRects,
        };
      })
      .catch((error) => {
        assetsPromise = null;
        throw error;
      });
  return assetsPromise;
}
