/** Rebuild the global context dataset/atlas from pinned public-domain / MIT
 * sources. Needs Node22+, tar and the development Playwright Chromium. No
 * journey or location data is read. Run: node scripts/vendor-countries.mjs */
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pointInCountry, countryBounds } from "../public/country-data.js";
const root = fileURLToPath(new URL("..", import.meta.url)),
  commit = "ca96624a56bd078437bca8184e78163e5039ad19";
const geoUrl = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${commit}/geojson/ne_50m_admin_0_countries.geojson`;
const flagsUrl = "https://registry.npmjs.org/flag-icons/-/flag-icons-7.6.0.tgz";
const integrity =
  "hir/PsXwr0EESyizKrXJzmkzpLIMf+1vlNKLqAfvdh+bsU94a7LYWTiubkHKqptGoCPzOUGcm6c4PfC9/BaGSQ==";
const output = path.join(root, "public/data"),
  sources = path.join(root, "scripts/country-flags");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const round = (n) => Math.round(n * 10000) / 10000;
function distanceToSegment(p, a, b) {
  let x = a[0],
    y = a[1],
    dx = b[0] - x,
    dy = b[1] - y;
  const t =
    dx || dy
      ? Math.max(
          0,
          Math.min(
            1,
            ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy),
          ),
        )
      : 0;
  x += t * dx;
  y += t * dy;
  return (p[0] - x) ** 2 + (p[1] - y) ** 2;
}
function simplifyOpen(points, tolerance) {
  if (points.length <= 2) return points;
  const keep = new Set([0, points.length - 1]),
    stack = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop();
    let best = tolerance * tolerance,
      index = -1;
    for (let i = start + 1; i < end; i++) {
      const d = distanceToSegment(points[i], points[start], points[end]);
      if (d > best) {
        best = d;
        index = i;
      }
    }
    if (index >= 0) {
      keep.add(index);
      stack.push([start, index], [index, end]);
    }
  }
  return [...keep].sort((a, b) => a - b).map((i) => points[i]);
}
function simplifyRing(ring) {
  const points = ring.map(([x, y]) => [round(x), round(y)]);
  let far = 1,
    distance = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d =
      (points[i][0] - points[0][0]) ** 2 + (points[i][1] - points[0][1]) ** 2;
    if (d > distance) {
      distance = d;
      far = i;
    }
  }
  const simplified = [
    ...simplifyOpen(points.slice(0, far + 1), 0.018).slice(0, -1),
    ...simplifyOpen(points.slice(far), 0.018),
  ];
  return simplified.length >= 4 ? simplified : points;
}
function area(ring) {
  let total = 0;
  for (let i = 1; i < ring.length; i++)
    total += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
  return Math.abs(total / 2);
}
function interiorLabel(geometry, preferred) {
  const country = { geometry };
  if (pointInCountry(preferred, country)) return preferred;
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  let result = null,
    best = -Infinity;
  for (const polygon of polygons) {
    const g = { type: "Polygon", coordinates: polygon },
      b = countryBounds({ geometry: g, label: preferred });
    for (let y = 0; y < 41; y++)
      for (let x = 0; x < 41; x++) {
        const p = {
          lng: b.minLng + ((x + 0.5) / 41) * (b.maxLng - b.minLng),
          lat: b.minLat + ((y + 0.5) / 41) * (b.maxLat - b.minLat),
        };
        if (!pointInCountry(p, g)) continue;
        let edge = Infinity;
        for (const ring of polygon)
          for (let i = 1; i < ring.length; i++)
            edge = Math.min(
              edge,
              distanceToSegment([p.lng, p.lat], ring[i - 1], ring[i]),
            );
        const score = edge * Math.max(0.1, Math.cos((p.lat * Math.PI) / 180));
        if (score > best) {
          best = score;
          result = p;
        }
      }
    if (!result) {
      for (let i = 1; i < polygon[0].length - 1; i++) {
        const a = polygon[0][0],
          b = polygon[0][i],
          c = polygon[0][i + 1],
          p = { lng: (a[0] + b[0] + c[0]) / 3, lat: (a[1] + b[1] + c[1]) / 3 };
        if (pointInCountry(p, g)) {
          result = p;
          break;
        }
      }
    }
  }
  if (!result) throw Error("No country interior label found");
  result.lng = ((result.lng + 540) % 360) - 180;
  return { lat: round(result.lat), lng: round(result.lng) };
}
export function compactCountries(source, atlas) {
  const ids = new Set(),
    isoCounts = new Map();
  let repaired = 0;
  for (const f of source.features) {
    const p = f.properties,
      iso = [p.ISO_A2, p.ISO_A2_EH].find((x) => /^[A-Z]{2}$/.test(x));
    if (iso) isoCounts.set(iso, (isoCounts.get(iso) || 0) + 1);
  }
  const features = source.features
    .map((feature) => {
      const p = feature.properties;
      const iso = [p.ISO_A2, p.ISO_A2_EH].find((x) => /^[A-Z]{2}$/.test(x));
      const id = iso
        ? iso.toLowerCase() +
          (p.ISO_A2 === "-99" && isoCounts.get(iso) > 1
            ? "-" + p.ADM0_A3.toLowerCase()
            : "")
        : "ne-" + p.ADM0_A3.toLowerCase();
      if (ids.has(id)) throw Error("Duplicate country id " + id);
      ids.add(id);
      const sourceGeometry = feature.geometry,
        geometry = {
          type: sourceGeometry.type,
          coordinates:
            sourceGeometry.type === "Polygon"
              ? sourceGeometry.coordinates.map(simplifyRing)
              : sourceGeometry.coordinates.map((polygon) =>
                  polygon.map(simplifyRing),
                ),
        };
      let label = { lng: p.LABEL_X, lat: p.LABEL_Y };
      if (!pointInCountry(label, geometry)) {
        label = interiorLabel(geometry, label);
        repaired++;
      }
      const flag =
        iso && atlas.rects[iso.toLowerCase()] ? iso.toLowerCase() : null;
      return {
        type: "Feature",
        id,
        properties: {
          id,
          iso2: iso || null,
          name: p.NAME_EN || p.NAME,
          label,
          flag,
          minZoom: p.MIN_LABEL,
          labelRank: p.LABELRANK,
          bounds: countryBounds({ geometry, label }),
        },
        geometry,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  return {
    type: "FeatureCollection",
    meta: {
      format: "roamframe-country-context",
      version: 1,
      scale: "1:50m",
      simplificationDegrees: 0.018,
      repairedLabelAnchors: repaired,
      flags: { url: "/data/flags-atlas.png", ...atlas },
    },
    features,
  };
}
async function fetchBytes(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error(`Asset fetch failed (${r.status})`);
  return Buffer.from(await r.arrayBuffer());
}
async function main() {
  await fs.mkdir(output, { recursive: true });
  await fs.mkdir(sources, { recursive: true });
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "roamframe-countries-"));
  try {
    const geo = await fetchBytes(geoUrl),
      flags = await fetchBytes(flagsUrl);
    if (createHash("sha512").update(flags).digest("base64") !== integrity)
      throw Error("Flag source integrity mismatch");
    const archive = path.join(temp, "flags.tgz");
    await fs.writeFile(archive, flags);
    const names = execFileSync("tar", ["-tzf", archive], { encoding: "utf8" })
      .split("\n")
      .filter((n) => /^package\/flags\/4x3\/[a-z]{2}\.svg$/.test(n));
    execFileSync("tar", [
      "-xzf",
      archive,
      "-C",
      temp,
      ...names,
      "package/LICENSE",
    ]);
    for (const name of names) {
      const bytes = await fs.readFile(path.join(temp, name));
      if (
        /<script|<foreignObject|(?:href|src)=["'](?:https?:)?\/\//i.test(
          bytes.toString(),
        )
      )
        throw Error("External/active flag source");
      await fs.writeFile(path.join(sources, path.basename(name)), bytes);
    }
    await fs.copyFile(
      path.join(temp, "package/LICENSE"),
      path.join(output, "flags-LICENSE.txt"),
    );
    const { chromium } = await import("playwright"),
      browser = await chromium.launch({
        headless: true,
        args: ["--no-sandbox"],
      });
    let atlas;
    try {
      const page = await browser.newPage(),
        files = await Promise.all(
          names.map(async (name) => ({
            id: path.basename(name, ".svg"),
            svg: await fs.readFile(path.join(temp, name), "utf8"),
          })),
        );
      files.sort((a, b) => a.id.localeCompare(b.id));
      atlas = await page.evaluate(async (files) => {
        const width = 1280,
          height = Math.ceil(files.length / 20) * 49,
          c = document.createElement("canvas");
        c.width = width;
        c.height = height;
        const context = c.getContext("2d"),
          rects = {};
        for (let i = 0; i < files.length; i++) {
          const f = files[i],
            img = new Image();
          img.src =
            "data:image/svg+xml;base64," +
            btoa(unescape(encodeURIComponent(f.svg)));
          await img.decode();
          const x = (i % 20) * 64 + 2,
            y = Math.floor(i / 20) * 49 + 2;
          context.drawImage(img, x, y, 60, 45);
          rects[f.id] = [x, y, 60, 45];
        }
        return {
          width,
          height,
          rects,
          png: c.toDataURL("image/png").split(",")[1],
        };
      }, files);
    } finally {
      await browser.close();
    }
    await fs.writeFile(
      path.join(output, "flags-atlas.png"),
      Buffer.from(atlas.png, "base64"),
    );
    delete atlas.png;
    const data = compactCountries(JSON.parse(geo), atlas),
      text = JSON.stringify(data);
    await fs.writeFile(path.join(output, "countries.geojson"), text + "\n");
    const provenance = {
      format: "roamframe-country-assets",
      version: 1,
      naturalEarth: {
        commit,
        url: geoUrl,
        sha256: hash(geo),
        terms: "https://www.naturalearthdata.com/about/terms-of-use/",
        licence: "Public domain",
        scale: "1:50m",
      },
      flags: {
        project: "flag-icons",
        version: "7.6.0",
        source: flagsUrl,
        sha512: "sha512-" + integrity,
        licence: "MIT",
        licenceFile: "flags-LICENSE.txt",
        sourceFiles: names.length,
      },
      output: {
        countries: data.features.length,
        bytes: Buffer.byteLength(text) + 1,
        sha256: hash(Buffer.from(text + "\n")),
        atlasSha256: hash(
          await fs.readFile(path.join(output, "flags-atlas.png")),
        ),
        repairedLabelAnchors: data.meta.repairedLabelAnchors,
      },
    };
    await fs.writeFile(
      path.join(output, "countries-PROVENANCE.json"),
      JSON.stringify(provenance, null, 2) + "\n",
    );
    console.log(JSON.stringify(provenance.output, null, 2));
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await main();
