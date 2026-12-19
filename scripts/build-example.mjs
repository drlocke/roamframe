/** Build a clearly fictional road-trip fixture. Network routing is opt-in and uses only these public city waypoints. */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import os from "node:os";
import {
  createProject,
  parseTimeline,
  validateProject,
  distanceKm,
} from "../public/model.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const inputFile = path.join(
  root,
  "examples/bordeaux-valencia-timeline.json",
);
const outputFile = path.join(
  root,
  "public/examples/bordeaux-valencia.json",
);
const refresh = process.argv.includes("--refresh");
const places = [
  { name: "Bordeaux", lng: -0.5792, lat: 44.8378 },
  { name: "Toulouse", lng: 1.4442, lat: 43.6045 },
  { name: "Andorra la Vella", lng: 1.5218, lat: 42.5063 },
  { name: "Barcelona", lng: 2.1686, lat: 41.3874 },
  { name: "Valencia", lng: -0.3763, lat: 39.4699 },
];
const schedules = [
  ["2026-09-01T08:00:00+02:00", "2026-09-01T12:30:00+02:00"],
  ["2026-09-02T09:00:00+02:00", "2026-09-02T13:30:00+02:00"],
  ["2026-09-03T08:30:00+02:00", "2026-09-03T13:00:00+02:00"],
  ["2026-09-04T08:00:00+02:00", "2026-09-04T13:30:00+02:00"],
];
function haversine(a, b) {
  return distanceKm([
    { lng: a[0], lat: a[1] },
    { lng: b[0], lat: b[1] },
  ]);
}
function stamp(ms, offset) {
  return (
    new Date(ms + offset * 60000).toISOString().slice(0, 23) +
    `+${String(offset / 60).padStart(2, "0")}:00`
  );
}
function densifyRoad(points) {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      count = Math.max(1, Math.ceil(haversine(a, b) / 0.25));
    for (let k = 1; k <= count; k++)
      out.push([
        a[0] + ((b[0] - a[0]) * k) / count,
        a[1] + ((b[1] - a[1]) * k) / count,
      ]);
  }
  return out;
}
function location(p) {
  return { latLng: `${p[1]}°, ${p[0]}°` };
}
function visit(name, p, startTime, endTime) {
  return {
    startTime,
    endTime,
    visit: { topCandidate: { name, placeLocation: location(p) } },
  };
}
let timeline;
if (!refresh) {
  try {
    timeline = JSON.parse(await readFile(inputFile, "utf8"));
  } catch {
    throw Error(
      "The committed fixture is missing. Run with --refresh to request the four synthetic OSRM routes.",
    );
  }
} else {
  const routes = [];
  const cache = path.join(os.tmpdir(), "roamframe-example-routes");
  await mkdir(cache, { recursive: true });
  for (let i = 0; i < 4; i++) {
    const a = places[i],
      b = places[i + 1];
    const url = `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson&steps=false`;
    const cacheFile = path.join(cache, `leg-${i + 1}.json`);
    let data;
    try {
      data = JSON.parse(await readFile(cacheFile, "utf8"));
    } catch {
      const response = await fetch(url, {
        headers: { "User-Agent": "Roamframe-fictional-example-builder/1.1" },
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok)
        throw Error(`OSRM leg ${i + 1} returned HTTP ${response.status}`);
      data = await response.json();
      await writeFile(cacheFile, JSON.stringify(data));
    }
    if (data.code !== "Ok" || !data.routes?.[0]?.geometry?.coordinates?.length)
      throw Error(`OSRM could not route ${a.name} to ${b.name}`);
    const route = data.routes[0];
    routes.push({
      coordinates: densifyRoad(route.geometry.coordinates),
      distanceMetres: route.distance,
      routerDurationSeconds: route.duration,
      request: url,
    });
    console.log(
      `${a.name} → ${b.name}: ${(route.distance / 1000).toFixed(1)} km; ${route.geometry.coordinates.length} road points`,
    );
  }
  const semanticSegments = [];
  semanticSegments.push(
    visit(
      "Bordeaux · departure",
      routes[0].coordinates[0],
      "2026-09-01T07:30:00+02:00",
      schedules[0][0],
    ),
  );
  for (let i = 0; i < 4; i++) {
    const points = routes[i].coordinates;
    const cumulative = [0];
    for (let j = 1; j < points.length; j++)
      cumulative[j] = cumulative[j - 1] + haversine(points[j - 1], points[j]);
    const [startTime, endTime] = schedules[i],
      start = Date.parse(startTime),
      elapsed = Date.parse(endTime) - start;
    const timelinePath = points.map((p, j) => ({
      point: `geo:${p[1]},${p[0]}`,
      // Illustrative times evenly follow road distance, not a claim of observed speed.
      time: stamp(
        start + (elapsed * cumulative[j]) / cumulative.at(-1),
        120,
      ),
    }));
    semanticSegments.push({
      startTime,
      endTime,
      activity: {
        start: location(points[0]),
        end: location(points.at(-1)),
        topCandidate: { type: "IN_PASSENGER_VEHICLE" },
      },
      timelinePath,
    });
    const finish = i < 3 ? schedules[i + 1][0] : "2026-09-04T21:00:00+02:00";
    semanticSegments.push(
      visit(
        i < 3
          ? `${places[i + 1].name} · overnight hotel`
          : "Valencia · arrival",
        points.at(-1),
        endTime,
        finish,
      ),
    );
  }
  timeline = {
    _note:
      "FICTIONAL DEMO — Bordeaux to Valencia, 1–4 September 2026. Synthetic dates, timestamps, generic hotel stops and visits placed over OpenStreetMap roads routed by OSRM. Long straight road-polyline edges are interpolated to at most 250 metres for this fictional animation. This is not recorded GPS history or a real hotel booking. No user history was sent to the router. Overnight hotel visits continue until departure the following morning.",
    _provenance: {
      roadData: "© OpenStreetMap contributors; ODbL",
      roadDataUrl: "https://www.openstreetmap.org/copyright",
      routing: "OSRM public demo route service",
      routingDocumentation:
        "https://project-osrm.org/docs/v5.24.0/api/#route-service",
      generatedOn: new Date().toISOString().slice(0, 10),
      routes: routes.map(({ coordinates, ...metadata }) => metadata),
    },
    semanticSegments,
  };
  await writeFile(inputFile, JSON.stringify(timeline, null, 2) + "\n");
}
const imported = parseTimeline(timeline);
const project = createProject(imported.days, "DEMO · Bordeaux → Valencia");
project.settings = {
  ...project.settings,
  duration: 8,
  aspect: "portrait",
  resolution: 1080,
  fps: 30,
  vehicle: "bmw",
  paint: "#165c45",
  routeColor: "#dc3545",
  music: "none",
  volume: 0,
  showCaptions: false,
};
const chapters = [
  ["Bordeaux → Toulouse", "Overnight in Toulouse"],
  ["Toulouse → Andorra la Vella", "Overnight in Andorra la Vella"],
  ["Andorra la Vella → Barcelona", "Overnight in Barcelona"],
  ["Barcelona → Valencia", "Arrive in Valencia"],
];
project.days.forEach((day, i) => {
  [day.title, day.caption] = chapters[i];

  day.stops.forEach((stop) => {
    stop.include = true;
    if (
      i > 0 &&
      stop.name.includes("overnight hotel") &&
      stop.arrival.slice(11, 16) === "00:00"
    ) {
      // Keep the complete midnight-split hotel duration editable. Show a separate
      // story marker at the actual morning departure, without adding GPS points.
      stop.name = `${places[i].name} · hotel until ${schedules[i][0].slice(11, 16)}`;
      stop.include = false;
      day.stops.push({
        ...stop,
        id: `${stop.id}-departure`,
        name: `${places[i].name} · morning departure`,
        arrival: schedules[i][0],
        durationMinutes: 0,
        include: true,
      });
    }
    // Neutral endpoints are retained only if the imported overnight visit did not already cover them.
    if (stop.name === "Day start") stop.name = `${places[i].name} · departure`;
    if (stop.name === "Day end")
      stop.name =
        i < 3
          ? `${places[i + 1].name} · overnight hotel`
          : "Valencia · arrival";
  });
  for (const stop of day.stops) {
    if (stop.include === true) stop.name = stop.name.split(" · ")[0];
  }
  day.stops.sort((a, b) => Date.parse(a.arrival) - Date.parse(b.arrival));
});
validateProject(project);
await mkdir(path.dirname(outputFile), { recursive: true });
await writeFile(
  outputFile,
  JSON.stringify(
    { format: "roamframe-journey", version: 1, project },
    null,
    2,
  ) + "\n",
);
console.log(
  JSON.stringify(
    {
      output: outputFile,
      dates: [project.startDate, project.endDate],
      days: project.days.length,
      roadPoints: project.days.reduce((n, d) => n + d.trace.length, 0),
      stops: project.days.reduce((n, d) => n + d.stops.length, 0),
      estimatedKm: Math.round(
        project.days.reduce((n, d) => n + distanceKm(d.trace), 0),
      ),
      warnings: imported.warnings,
    },
    null,
    2,
  ),
);
