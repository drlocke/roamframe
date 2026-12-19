/** Original Roamframe styling of public-domain Natural Earth geography.
 * All inputs and label glyphs are local. No OSM tiles are used by this style.
 * Generalized regional data cannot supply street-level navigation detail.
 * Source provenance and font licences accompany the distribution.
 */
import { normalisePlaceName } from "./label-layout.js";

/** Generalized atlas city centres must never replace imported stop positions.
 * Keep their names out of the background; the film draws the true story pins.
 */
export function atlasPlaceFilter(plan) {
  const names = [
    ...new Set(
      [
        ...plan.days.flatMap((day) => day.storyStops),
        ...(plan.project?.settings?.showStays !== false
          ? (plan.stays ?? [])
          : []),
      ]
        .map((item) => normalisePlaceName(item.stop.name))
        .filter(Boolean),
    ),
  ];
  return [
    "all",
    ["<=", ["get", "minzoom"], ["zoom"]],
    ["!", ["in", ["downcase", ["get", "name"]], ["literal", names]]],
  ];
}

export function atlasStyle() {
  const source = (name) => ({
    type: "geojson",
    data: new URL(`data/atlas-${name}.geojson`, import.meta.url).href,
    maxzoom: 12,
    tolerance: 0.4,
    buffer: 64,
  });
  const lineWidth = (a, b, c) => [
    "interpolate",
    ["linear"],
    ["zoom"],
    3,
    a,
    7,
    b,
    12,
    c,
  ];
  return {
    version: 8,
    name: "Roamframe · clean road atlas",
    metadata: {
      "roamframe:licence": "Public domain (Natural Earth data)",
      "roamframe:licence-url":
        "https://www.naturalearthdata.com/about/terms-of-use/",
      "roamframe:detail":
        "Generalized regional atlas, 1:10 million; not street-level navigation",
    },
    glyphs: `${new URL("fonts/atlas/", import.meta.url).href}{fontstack}/{range}.pbf`,
    sources: {
      land: source("land"),
      urban: source("urban"),
      lakes: source("lakes"),
      rivers: source("rivers"),
      roads: source("roads"),
      places: source("places"),
      countries: {
        type: "geojson",
        data: new URL("data/countries.geojson", import.meta.url).href,
        maxzoom: 8,
      },
    },
    layers: [
      {
        id: "atlas-water",
        type: "background",
        paint: { "background-color": "#c4dee3" },
      },
      {
        id: "atlas-land",
        type: "fill",
        source: "land",
        paint: { "fill-color": "#e7ecdd" },
      },
      {
        id: "atlas-urban",
        type: "fill",
        source: "urban",
        minzoom: 5,
        paint: { "fill-color": "#f5f1e9", "fill-opacity": 0.94 },
      },
      {
        id: "atlas-lakes",
        type: "fill",
        source: "lakes",
        paint: { "fill-color": "#c4dee3" },
      },
      {
        id: "atlas-rivers",
        type: "line",
        source: "rivers",
        minzoom: 5,
        paint: {
          "line-color": "#a9ccd4",
          "line-width": lineWidth(0.4, 0.8, 1.7),
          "line-opacity": 0.8,
        },
      },
      {
        id: "atlas-boundaries",
        type: "line",
        source: "countries",
        maxzoom: 10,
        paint: {
          "line-color": "#97a895",
          "line-width": 0.75,
          "line-dasharray": [3, 3],
          "line-opacity": 0.65,
        },
      },
      {
        id: "atlas-road-casing",
        type: "line",
        source: "roads",
        minzoom: 4,
        filter: ["!=", ["get", "kind"], "ferry"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#d4cbb7",
          "line-width": lineWidth(0.5, 2.2, 7),
          "line-opacity": 0.8,
        },
      },
      {
        id: "atlas-roads",
        type: "line",
        source: "roads",
        minzoom: 4,
        filter: ["!=", ["get", "kind"], "ferry"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#fffdf5",
          "line-width": lineWidth(0.3, 1.25, 4.8),
        },
      },
      {
        id: "atlas-motorways",
        type: "line",
        source: "roads",
        minzoom: 4,
        filter: ["==", ["get", "kind"], "motorway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#f0d295",
          "line-width": lineWidth(0.35, 1.4, 5.1),
        },
      },
      {
        id: "atlas-place-labels",
        type: "symbol",
        source: "places",
        minzoom: 3,
        filter: ["<=", ["get", "minzoom"], ["zoom"]],
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Semibold"],
          "text-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            3,
            10,
            7,
            12,
            12,
            16,
          ],
          "text-padding": 12,
          "text-max-width": 10,
          "symbol-sort-key": ["get", "rank"],
        },
        paint: {
          "text-color": "#607161",
          "text-halo-color": "#f5f6ee",
          "text-halo-width": 1.5,
          "text-opacity": 0.92,
        },
      },
    ],
  };
}
