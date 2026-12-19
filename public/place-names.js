/** Offline names for unnamed stops from the bundled GeoNames populated places
 * (CC BY 4.0), with Natural Earth's coarser list as a fallback. A stop gets
 * the name of a listed town only when that town lies within `maxKm`; among
 * nearby towns a larger town or a seat of government may win over a closer
 * hamlet. Everything else keeps its neutral name. Nothing is looked up online,
 * and names stay editable. */
import { isNeutralStopName } from "./model.js";
import { haversineKm } from "./journey.js";

export const PLACE_NAME_RADIUS_KM = 10;
export const PLACE_NAME_NOTES =
  "Stops without a recorded name were named offline after nearby towns from GeoNames (https://www.geonames.org/), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).";
/** Importance a town loses per kilometre of distance from the stop. */
const DISTANCE_WEIGHT = 0.35;
const CELL = 0.25;
let placesRequest = null;

/** Index of [{ name, lat, lng, importance? }] for nearby-town lookups. */
export function placeIndex(places) {
  const cells = new Map();
  for (const place of places) {
    const key = `${Math.floor(place.lat / CELL)},${Math.floor(place.lng / CELL)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(place);
  }
  return {
    nearest(point, maxKm = PLACE_NAME_RADIUS_KM) {
      const row = Math.floor(point.lat / CELL),
        column = Math.floor(point.lng / CELL);
      let best = null,
        score = -Infinity;
      // 10 km stays within one neighbouring cell up to about 75° latitude.
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++)
          for (const place of cells.get(`${row + dr},${column + dc}`) ?? []) {
            const d = haversineKm(point, place);
            if (d > maxKm) continue;
            const value = (place.importance ?? 0) - DISTANCE_WEIGHT * d;
            if (value > score) {
              best = place;
              score = value;
            }
          }
      return best;
    },
  };
}
/** Return days whose neutral stop names are replaced by a nearby town name.
 * Days and stops that keep their name are returned unchanged. */
export function nameStops(days, index, maxKm = PLACE_NAME_RADIUS_KM) {
  let renamed = 0;
  const result = days.map((day) => {
    let changed = false;
    const stops = day.stops.map((stop) => {
      if (!isNeutralStopName(stop.name)) return stop;
      const place = index.nearest(stop, maxKm);
      if (!place) return stop;
      changed = true;
      renamed++;
      return { ...stop, name: place.name };
    });
    return changed ? { ...day, stops } : day;
  });
  return { days: result, renamed };
}

/** Parse the bundled GeoNames list: name, latitude, longitude, importance. */
export function parsePlaceList(text) {
  const places = [];
  for (const line of String(text).split("\n")) {
    const [name, lat, lng, importance] = line.split("\t");
    const place = {
      name: String(name ?? "")
        .trim()
        .slice(0, 160),
      lat: Number(lat),
      lng: Number(lng),
      importance: Number(importance),
    };
    if (
      place.name &&
      Math.abs(place.lat) <= 90 &&
      Math.abs(place.lng) <= 180 &&
      Number.isFinite(place.importance)
    )
      places.push(place);
  }
  return places;
}

async function atlasPlaces(fetchImpl) {
  const response = await fetchImpl(
    new URL("data/atlas-places.geojson", import.meta.url).href,
  );
  if (!response.ok) throw Error("Place names are unavailable.");
  const collection = await response.json();
  return (collection.features ?? []).flatMap((feature) => {
    const [lng, lat] = feature.geometry?.coordinates ?? [];
    const name = String(feature.properties?.name ?? "").trim();
    return name && Number.isFinite(lat) && Number.isFinite(lng)
      ? [{ name: name.slice(0, 160), lat, lng }]
      : [];
  });
}

/** Load the bundled GeoNames list once; fall back to the atlas places. */
export async function loadPlaceIndex(fetchImpl = fetch) {
  placesRequest ??= fetchImpl(
    new URL("data/geonames-places.tsv", import.meta.url).href,
  )
    .then(async (response) => {
      const places = response.ok ? parsePlaceList(await response.text()) : [];
      return placeIndex(places.length ? places : await atlasPlaces(fetchImpl));
    })
    .catch(async () => placeIndex(await atlasPlaces(fetchImpl)))
    .catch((error) => {
      placesRequest = null;
      throw error;
    });
  return placesRequest;
}
