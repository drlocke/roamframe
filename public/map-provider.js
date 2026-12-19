import { atlasStyle } from "./atlas-style.js";

/** Public basemap definitions. No keys, private routes or tile prefetching.
 * Clean satellite uses public-domain Landsat data with source acknowledgments.
 * EOX's 2016 vintage is CC BY 4.0 and retains mandatory visible attribution.
 * Provenance/licensing: docs/ASSETS.md and cloudless.eox.at/documentation/faq.
 */
export const MAP_CREDITS = "© OpenMapTiles · Data from OpenStreetMap";
export const SATELLITE_CREDITS =
  "EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)";
export const SATELLITE_TILES =
  "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg";
export const CLEAN_SATELLITE_TILES =
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/GoogleMapsCompatible_Level12/{z}/{y}/{x}.jpeg";
export const CLEAN_SATELLITE_CREDITS =
  "Satellite imagery: NASA/USGS Landsat GWELD, 2000 epoch, 30 m. Imagery services: NASA Global Imagery Browse Services (GIBS), part of NASA ESDIS.";
const streets = { comic: "liberty", postcard: "positron", night: "dark" };

export function isSatelliteStyle(style) {
  return style === "satellite" || style === "satellite-clean";
}

/** Roamframe's own country names and flags. OpenFreeMap road styles name
 * countries themselves; the clean atlas and satellite imagery do not. */
export function supportsCountryContext(style) {
  return isSatelliteStyle(style) || style === "road-clean";
}

export function satelliteInfo(style) {
  if (style === "satellite-clean")
    return {
      year: 2000,
      resolutionMeters: 30,
      provider: "NASA / USGS Landsat",
      label: "Satellite · clean (2000 / 30 m)",
      hint: "Public-domain Landsat imagery from the 2000 epoch, about 30 m detail. Older and less detailed than the 2016 source; terrestrial coverage excludes Antarctica. No on-video imagery credit. Source acknowledgments are available with your download. Extra zoom cannot add detail.",
    };
  if (style === "satellite")
    return {
      year: 2016,
      resolutionMeters: 10,
      provider: "EOX / Copernicus",
      label: "Satellite · detailed (2016 / 10 m, credit required)",
      hint: "Historic EOX satellite imagery from 2016, about 10 m detail. This source requires its credit to remain visible in the video. Not live photography; extra zoom cannot add detail.",
    };
  return null;
}

export function mapCredits(style) {
  if (style === "satellite-clean" || style === "road-clean") return "";
  return style === "satellite" ? SATELLITE_CREDITS : MAP_CREDITS;
}

/** Portable source acknowledgments complement any attribution in the film. */
export function exportCredits(style) {
  if (style === "road-clean")
    return "Regional atlas: Natural Earth public-domain land, roads, urban areas, lakes, rivers and populated places (1:10 million); country boundaries (1:50 million).\nhttps://www.naturalearthdata.com/about/terms-of-use/\nOriginal Roamframe map design. Generalized historical regional geography; not a street-level or navigational map.\nOpen Sans label glyphs: Apache License 2.0. MapLibre demo glyph distribution: BSD 3-Clause. Licence and copyright notices included with the application.\nThe red journey trace comes from the imported project and is independent of this background. These generic source notes contain no journey data.";
  if (style === "satellite-clean")
    return `${CLEAN_SATELLITE_CREDITS}\nhttps://nasa-gibs.github.io/gibs-api-docs/#data-use-guidance-and-acknowledgements\nhttps://data.nasa.gov/dataset/nasa-global-web-enabled-landsat-data-annual-global-30-m-v031-37b9c\nLandsat data are public domain. Source acknowledgment is requested by NASA/USGS. No endorsement is implied.`;
  if (style === "satellite")
    return `${SATELLITE_CREDITS}\nhttps://creativecommons.org/licenses/by/4.0/\nThe source imagery is cropped/reprojected for a travel animation. The provider requires its visible in-video attribution; these source notes do not replace it.`;
  return `${MAP_CREDITS}\nhttps://www.openstreetmap.org/copyright\nhttps://openfreemap.org/\nMap data: OpenStreetMap contributors, Open Database License (ODbL).\nhttps://www.openmaptiles.org/`;
}

export function mapStyle(style) {
  if (style === "road-clean") return atlasStyle();
  if (!isSatelliteStyle(style))
    return `https://tiles.openfreemap.org/styles/${streets[style] || "liberty"}`;
  const clean = style === "satellite-clean";
  return {
    version: 8,
    name: clean
      ? "NASA / USGS Landsat GWELD · 2000 epoch"
      : "EOxCloudless · historical 2016 satellite imagery",
    metadata: {
      "roamframe:imagery-year": clean ? 2000 : 2016,
      "roamframe:resolution-metres": clean ? 30 : 10,
      "roamframe:licence": clean ? "Public domain (Landsat data)" : "CC BY 4.0",
      "roamframe:licence-url": clean
        ? "https://www.usa.gov/government-works"
        : "https://creativecommons.org/licenses/by/4.0/",
    },
    sources: {
      satellite: {
        type: "raster",
        tiles: [clean ? CLEAN_SATELLITE_TILES : SATELLITE_TILES],
        tileSize: 256,
        minzoom: 0,
        maxzoom: clean ? 12 : 14,
        attribution: clean ? CLEAN_SATELLITE_CREDITS : SATELLITE_CREDITS,
      },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": "#203d50" },
      },
      {
        id: "satellite",
        type: "raster",
        source: "satellite",
        paint: { "raster-fade-duration": 0, "raster-resampling": "linear" },
      },
    ],
  };
}

/** Wrap all required credit words, never truncate them to fit a single line. */
export function creditLines(text, measure, width) {
  const result = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > width) {
      result.push(line);
      line = word;
    } else line = next;
  }
  if (line) result.push(line);
  return result;
}
