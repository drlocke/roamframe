import {
  createProject,
  defaults,
  parseTimeline,
  mergeDays,
  validateProject,
  isStopIncluded,
  filmDays,
  withPreferences,
  JOURNEY_SETTINGS,
  SETTING_RANGES,
} from "./model.js";
import {
  renderFrame,
  supportedVideo,
  exportVideo,
  chapterStart,
  dimensions,
  invalidateFilm,
  getFilmPlan,
  filmSeconds,
  retryRoadMap,
} from "./renderer.js";
import { disposeRoadMap } from "./road-map.js";
import { storyTime } from "./film-story.js";
import {
  DEFAULT_ROUTER,
  fillableGaps,
  fillRoadGaps,
  hasRoadFills,
  removeRoadFills,
  ROAD_FILL_NOTES,
  ROAD_FILL_CREDIT,
} from "./road-fill.js";
import {
  loadPlaceIndex,
  nameStops,
  PLACE_NAME_NOTES,
  PLACE_NAME_RADIUS_KM,
} from "./place-names.js";
import { dayCalendar, describeTotals, formatSpan } from "./day-calendar.js";
import { detectTrips, nameTrips, suggestedTrip, tripList } from "./trips.js";
import {
  clearCovered,
  decodeText,
  gpxNotes,
  isXml,
  mergeTracks,
  parseGpx,
} from "./gpx.js";
import { number, t, tn } from "./i18n.js";
import { drawVehicle } from "./vehicles.js";
import { garage } from "./garage.js";
import { mediaPanel } from "./media-panel.js";
import { transportPanel } from "./transport-panel.js";
import { exportPanel } from "./export-panel.js";
import {
  isSatelliteStyle,
  satelliteInfo,
  supportsCountryContext,
  mapCredits,
  exportCredits,
} from "./map-provider.js";
import {
  readSession,
  writeSession,
  clearSession,
  cleanupLegacy,
  takeShares,
  clearShares,
  readPreferences,
  writePreferences,
  clearPreferences,
} from "./storage.js";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
let project = null,
  dayIndex = 0,
  seconds = 0,
  playing = false,
  last = 0,
  undo = [],
  originalStops = new Map(),
  stopEditing = null,
  exportController = null,
  videoURL = null,
  videoCreditText = "",
  videoCreditName = "roamframe-source-notes.txt",
  installPrompt = null,
  dirty = false,
  zoomGestureSnapshot = false,
  zoomPreviewFrame = 0,
  sessionTimer = 0,
  memoryOnly = false,
  storageWarning = "";
const canvas = $("#preview");
canvas.addEventListener("mapstate", (event) => {
  const { state, message } = event.detail;
  $("#mapStatus").hidden = !project;
  $("#mapStatusText").textContent =
    state === "ready"
      ? isSatelliteStyle(project?.settings.style)
        ? `Satellite ready · ${satelliteInfo(project.settings.style).provider} · ${satelliteInfo(project.settings.style).year}`
        : project?.settings.style === "road-clean"
          ? "Clean road atlas ready · public-domain regional map"
          : "Road map ready · OpenFreeMap / OpenStreetMap"
      : message;
  $("#retryMap").hidden = state !== "error";
});
$("#reelPreset").onclick = () => {
  if (!project) {
    toast("Import a journey first.");
    return;
  }
  snapshot();
  Object.assign(project.settings, {
    aspect: "portrait",
    resolution: 1080,
    fps: 30,
    routeColor: "#dc3545",
    duration: 8,
    stopZoom: defaults.stopZoom,
    music: "none",
    volume: 0,
    showCaptions: false,
    showStats: true,
    intro: true,
    outro: true,
  });
  changed();
};
$("#retryMap").onclick = () => {
  retryRoadMap(canvas);
  paint();
};
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const clock = (t) =>
  `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
function toast(s) {
  $("#toast").textContent = s;
  $("#toast").hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($("#toast").hidden = true), 6000);
}
function error(e) {
  toast(e.message || "Something went wrong. Please try again.");
}
function modal(id) {
  $(id).showModal();
}
$$("[data-close]").forEach((b) =>
  b.addEventListener("click", () => b.closest("dialog").close()),
);
async function confirmAction(title, message) {
  $("#confirmTitle").textContent = title;
  $("#confirmText").textContent = message;
  modal("#confirmDialog");
  return new Promise((resolve) => {
    const d = $("#confirmDialog");
    $("#confirmYes").onclick = () => {
      d.returnValue = "yes";
      d.close();
    };
    $("#confirmNo").onclick = () => {
      d.returnValue = "no";
      d.close();
    };
    d.onclose = () => {
      resolve(d.returnValue === "yes");
      d.returnValue = "";
    };
  });
}
function saveTabSession() {
  clearTimeout(sessionTimer);
  sessionTimer = 0;
  try {
    if (project) writeSession(project);
    else clearSession();
    memoryOnly = false;
    storageWarning = "";
  } catch (e) {
    memoryOnly = true;
    storageWarning =
      e.message ||
      "Tab recovery is unavailable. Download a journey backup before leaving.";
  }
  updateSessionStatus();
}
function scheduleSessionSave() {
  clearTimeout(sessionTimer);
  sessionTimer = setTimeout(saveTabSession, 180);
}
function updateSessionStatus() {
  $("#sessionStatus").textContent =
    storageWarning ||
    "Kept in this tab only. Download a journey backup to keep it. Browser session restore may retain a tab; Clear session removes its draft.";
  $("#sessionStatus").classList.toggle("warning", memoryOnly);
}
function snapshot() {
  if (!project) return;
  // The trace is immutable in the editor. Share it across undo entries instead
  // of copying hundreds of thousands of samples for a caption or marker edit.
  undo.push({
    ...project,
    settings: { ...project.settings },
    days: project.days.map((day) => ({
      ...day,
      stops: day.stops.map((stop) => ({ ...stop })),
      ...(day.transport && {
        transport: day.transport.map((section) => ({ ...section })),
      }),
    })),
    ...(project.media && {
      media: project.media.map((item) => ({ ...item })),
    }),
  });
  if (undo.length > 5) undo.shift();
  dirty = true;
  $("#undoBtn").disabled = !undo.length;
}
/** A new journey starts from the film settings used last in this browser. */
function preferred(p) {
  return withPreferences(p, readPreferences());
}
function changed() {
  invalidateFilm(project);
  dirty = true;
  writePreferences(project.settings, JOURNEY_SETTINGS);
  seconds = Math.min(seconds, filmSeconds(project));
  scheduleSessionSave();
  render();
}
function textChanged() {
  invalidateFilm(project);
  dirty = true;
  $("#projectTag").textContent = project.title.startsWith("DEMO")
    ? "DEMO · FICTIONAL SAMPLE ROUTE"
    : "THIS TAB · DOWNLOAD TO KEEP";
  scheduleSessionSave();
  // Preserve the other controls during input blur so the next pointer click
  // reaches its target instead of a node removed by a full editor redraw.
  paint();
}
function setProject(p, recovered = false) {
  project = validateProject(p);
  dayIndex = 0;
  seconds = 0;
  playing = false;
  zoomGestureSnapshot = false;
  cancelAnimationFrame(zoomPreviewFrame);
  zoomPreviewFrame = 0;
  undo = [];
  dirty = !recovered;
  originalStops = new Map(
    project.days.flatMap((d) => d.stops.map((s) => [s.id, structuredClone(s)])),
  );
  $("#welcomeDialog").close();
  scheduleSessionSave();
  render();
}
function download(data, name, type = "application/json") {
  const url = URL.createObjectURL(
    data instanceof Blob
      ? data
      : new Blob([JSON.stringify(data, null, 2)], { type }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function backup() {
  if (project)
    download(
      { format: "roamframe-journey", version: 1, project },
      `${slug(project.title)}.roamframe.json`,
    );
  dirty = false;
}
function slug(s) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 70) || "journey"
  );
}
function selectedDay() {
  return project?.days[dayIndex];
}
function resizePreview() {
  const aspect = project?.settings.aspect || "landscape";
  $("#previewWrap").dataset.aspect = project ? aspect : "empty";
  const size =
    aspect === "portrait"
      ? [540, 960]
      : aspect === "square"
        ? [760, 760]
        : [960, 540];
  if (canvas.width !== size[0] || canvas.height !== size[1]) {
    canvas.width = size[0];
    canvas.height = size[1];
  }
}
function paint() {
  resizePreview();
  if (project) renderFrame(canvas, project, seconds);
  else drawWelcome();
  if (project) {
    const d = dimensions(project.settings);
    $("#formatDetails").textContent =
      `${d.width} × ${d.height} · ${project.settings.fps} fps · ${project.settings.aspect === "portrait" ? "9:16 vertical" : "custom frame"}`;
  }
  ownCar.paint(project?.settings ?? defaults);
  $("#currentTime").textContent = clock(seconds);
  $("#seek").value = seconds;
  $("#playBtn").innerHTML = icon(playing ? "pause" : "play");
  $("#playBtn").setAttribute(
    "aria-label",
    playing ? "Pause preview" : "Play preview",
  );
}
/** An inline icon from the page's sprite. */
function icon(name, cls = "icon") {
  return `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}
const dayFormat = (date, options) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    ...options,
  });
/** The empty-state artwork: a quiet topographic map with a road trip on it —
 * start, two stops, the car under way and the destination pin. Beside the
 * welcome text on wide screens, centred under it on narrow ones. */
function drawWelcome() {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height,
    narrow = matchMedia("(max-width: 720px)").matches,
    // Art occupies the right side beside the text, or the full width.
    x0 = narrow ? w * 0.08 : w * 0.5,
    x1 = w * 0.94,
    at = (u, v) => [x0 + (x1 - x0) * u, h * v];
  c.save();
  c.fillStyle = "#eef0e4";
  c.fillRect(0, 0, w, h);
  // Sea in the lower right corner.
  c.fillStyle = "#d3e2de";
  c.beginPath();
  c.moveTo(w, h * 0.5);
  c.bezierCurveTo(w * 0.9, h * 0.58, w * 0.93, h * 0.78, w * 0.8, h * 0.86);
  c.bezierCurveTo(w * 0.72, h * 0.92, w * 0.72, h, w * 0.68, h);
  c.lineTo(w, h);
  c.closePath();
  c.fill();
  c.strokeStyle = "#c4d6d1";
  c.lineWidth = 1.5;
  c.stroke();
  // Contour lines: a few gentle hills.
  c.strokeStyle = "#dfe3d1";
  c.lineWidth = 1.2;
  for (const [cx, cy, r] of [
    [0.62, 0.3, 120],
    [0.86, 0.12, 90],
    [0.2, 0.82, 110],
    [0.38, 0.18, 70],
  ])
    for (let k = 1; k <= 5; k++) {
      c.beginPath();
      c.ellipse(
        w * cx,
        h * cy,
        r * k * 0.32,
        r * k * 0.2,
        -0.35,
        0,
        Math.PI * 2,
      );
      c.stroke();
    }
  // Minor roads.
  c.strokeStyle = "#e6dcc3";
  c.lineWidth = 3;
  c.lineCap = "round";
  for (const road of [
    [
      [0.0, 0.2],
      [0.4, 0.34],
      [0.7, 0.1],
      [1.05, 0.06],
    ],
    [
      [0.1, 1.05],
      [0.3, 0.6],
      [0.65, 0.66],
      [0.9, 0.4],
    ],
  ]) {
    c.beginPath();
    c.moveTo(...at(...road[0]));
    c.bezierCurveTo(...at(...road[1]), ...at(...road[2]), ...at(...road[3]));
    c.stroke();
  }
  // The journey: one smooth route through two stops.
  const segments = [
    [
      [0.06, 0.82],
      [0.2, 0.84],
      [0.22, 0.58],
      [0.36, 0.56],
    ],
    [
      [0.36, 0.56],
      [0.5, 0.54],
      [0.5, 0.36],
      [0.64, 0.38],
    ],
    [
      [0.64, 0.38],
      [0.78, 0.4],
      [0.76, 0.2],
      [0.9, 0.2],
    ],
  ];
  const points = [];
  for (const [p0, p1, p2, p3] of segments)
    for (let i = points.length ? 1 : 0; i <= 40; i++) {
      const t = i / 40,
        m = 1 - t,
        u =
          m ** 3 * p0[0] +
          3 * m * m * t * p1[0] +
          3 * m * t * t * p2[0] +
          t ** 3 * p3[0],
        v =
          m ** 3 * p0[1] +
          3 * m * m * t * p1[1] +
          3 * m * t * t * p2[1] +
          t ** 3 * p3[1];
      points.push(at(u, v));
    }
  const car = Math.round(points.length * 0.58),
    line = (from, to) => {
      c.beginPath();
      c.moveTo(...points[from]);
      for (let i = from + 1; i <= to; i++) c.lineTo(...points[i]);
      c.stroke();
    };
  c.lineJoin = "round";
  c.strokeStyle = "#fbfaf3";
  c.lineWidth = 11;
  line(0, points.length - 1);
  c.strokeStyle = "#a9b8a0";
  c.lineWidth = 3;
  c.setLineDash([2, 9]);
  line(car, points.length - 1);
  c.setLineDash([]);
  c.strokeStyle = "#d4483b";
  c.lineWidth = 4.5;
  line(0, car);
  // Stops: start, two stays, destination pin.
  const dot = ([x, y], fill) => {
    c.fillStyle = "#fffef9";
    c.beginPath();
    c.arc(x, y, 7, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = fill;
    c.beginPath();
    c.arc(x, y, 4, 0, Math.PI * 2);
    c.fill();
  };
  dot(points[0], "#d4483b");
  dot(points[40], "#d4483b");
  dot(points[80], "#285443");
  const [px, py] = points.at(-1);
  c.fillStyle = "#285443";
  c.beginPath();
  c.moveTo(px, py);
  c.bezierCurveTo(px - 4, py - 10, px - 13, py - 15, px - 13, py - 25);
  c.arc(px, py - 25, 13, Math.PI, 0);
  c.bezierCurveTo(px + 13, py - 15, px + 4, py - 10, px, py);
  c.fill();
  c.fillStyle = "#edbc98";
  c.beginPath();
  c.arc(px, py - 25, 5, 0, Math.PI * 2);
  c.fill();
  // The car, along the route.
  const [cx, cy] = points[car],
    [nx, ny] = points[car + 2];
  drawVehicle(c, cx, cy, Math.atan2(ny - cy, nx - cx), "bmw", "#165c45", 0.62);
  c.restore();
}
/** `data-needs="outro"` or `data-needs="clips=parts|days"`, several separated by
 * spaces: a control works only while the named settings have these values. */
function needsMet(needs) {
  return (needs ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .every((need) => {
      const [key, values] = need.split("="),
        value = project.settings[key];
      return values ? values.split("|").includes(String(value)) : !!value;
    });
}
/** What the editor's panels can use. `edit` runs one undoable change. */
const editor = {
  project: () => project,
  day: selectedDay,
  settings: () => project?.settings ?? defaults,
  edit(change) {
    if (!project) return;
    snapshot();
    change(project);
    changed();
  },
  seek(value) {
    if (!project) return;
    playing = false;
    seconds = Math.max(0, Math.min(filmSeconds(project), value));
    paint();
  },
  pause() {
    playing = false;
    paint();
  },
  /** Draws the current frame again, after a photo or video became available. */
  repaint: paint,
  /** Plans the film again after something outside the journey changed, such as
   * which files are in this browser. */
  refresh() {
    if (!project) return;
    invalidateFilm(project);
    render();
  },
  /** Earlier states of the journey that undo can still bring back. */
  history: () => undo,
  toast,
  error,
  confirm: confirmAction,
  modal,
  download,
  slug,
  esc,
  icon,
  dayFormat,
};
const ownCar = garage();
const panels = [
  mediaPanel(editor),
  transportPanel(editor),
  exportPanel(editor),
];
function render() {
  const has = !!project;
  $("#emptyPreview").hidden = has;
  $("#journeyTitle").disabled = !has;
  $("#journeyTitle").value = project?.title || "Your next great story";
  $("#projectTag").textContent = has
    ? project.title.startsWith("DEMO")
      ? "DEMO · FICTIONAL SAMPLE ROUTE"
      : "THIS TAB · DOWNLOAD TO KEEP"
    : "READY WHEN YOU ARE";
  for (const id of ["#backupBtn", "#clearSessionBtn", "#playBtn", "#seek"])
    $(id).disabled = !has;
  $("#exportBtn").disabled =
    !!exportController ||
    !has ||
    !supportedVideo() ||
    !filmDays(project).some((d) => d.trace.length);
  $("#undoBtn").disabled = !undo.length;
  $("#paintPreset").disabled = !has;
  $$("[data-setting]").forEach((input) => {
    input.disabled =
      !has ||
      (input.dataset.setting === "showStats" && !project.settings.outro) ||
      (["showCountries", "countryLanguage", "countryFill"].includes(
        input.dataset.setting,
      ) &&
        !supportsCountryContext(project.settings.style)) ||
      (["countryLanguage", "countryFill", "countryLabelStyle"].includes(
        input.dataset.setting,
      ) &&
        !project.settings.showCountries) ||
      (input.dataset.setting === "countryLabelStyle" &&
        !supportsCountryContext(project.settings.style)) ||
      (["stopPause", "stopSlowdown", "stopRamp"].includes(
        input.dataset.setting,
      ) &&
        project.settings.stopTiming !== "custom") ||
      (input.dataset.setting === "stopSlowdown" &&
        project.settings.stopPause > 0) ||
      (input.dataset.setting === "opening" && !project.settings.intro) ||
      (input.dataset.setting === "mapNames" &&
        project.settings.style !== "road-clean") ||
      !needsMet(input.dataset.needs);
    if (has) {
      const v = project.settings[input.dataset.setting];
      if (input.type === "checkbox") input.checked = v;
      else input.value = v;
    }
  });
  $("#tripStatsHint").textContent =
    has && !project.settings.outro
      ? "Enable Closing zoom for the trip recap."
      : "Shows estimated route distance, included days, story stops and overnight stays when recorded. The closing zoom keeps the full route in view.";
  $("#tripStatsControl").classList.toggle(
    "unavailable",
    !has || !project.settings.outro,
  );
  updateSessionStatus();
  updateZoomReadout();
  updateGapControls();
  const satellite = has ? satelliteInfo(project.settings.style) : null;
  $("#atlasHint").hidden = !has || project.settings.style !== "road-clean";
  $("#satelliteHint").hidden = !satellite;
  if (satellite) $("#satelliteHint").textContent = satellite.hint;
  $("#countryContextControl").classList.toggle(
    "unavailable",
    !has || !supportsCountryContext(project.settings.style),
  );
  $("#creditsBtn").hidden = !videoCreditText || $("#downloadVideo").hidden;
  $("#zoomExampleWrap").hidden = !has;
  $("#previewZoom").disabled =
    !has ||
    !filmDays(project).some(
      (d) =>
        d.trace.length &&
        d.stops.some((stop, i) =>
          isStopIncluded(stop, i, d.stops, project.settings),
        ),
    );
  for (const key of ["startDate", "endDate"]) {
    const date = project?.[key];
    $("#" + key).disabled = !project?.days.length;
    $("#" + key + " strong").textContent = date
      ? dayFormat(date, { day: "numeric", month: "short", year: "numeric" })
      : "–";
  }
  const length = has ? filmSeconds(project) : 8;
  $("#seek").max = length;
  $("#totalTime").textContent = clock(length);
  if (has) {
    const days = filmDays(project),
      stops = days.reduce(
        (n, d) =>
          n +
          d.stops.filter((s, i) =>
            isStopIncluded(s, i, d.stops, project.settings),
          ).length,
        0,
      ),
      km = getFilmPlan(project).distanceKm;
    $("#dayCount").textContent =
      `${days.length} ${days.length === 1 ? "day" : "days"}`;
    $("#stopCount").textContent = `${stops} story stops`;
    $("#distance").textContent =
      `${Math.round(project.settings.units === "mi" ? km * 0.621371 : km)} ${project.settings.units} · estimate`;
    $("#inclusionSummary").textContent =
      `${days.length} of ${project.days.length} days in film`;
    $("#dayNav").innerHTML = project.days
      .map(
        (d, i) =>
          `<button class="day-chip ${i === dayIndex ? "active" : ""} ${!d.included || d.date < project.startDate || d.date > project.endDate ? "excluded" : ""}" data-day="${i}" aria-pressed="${i === dayIndex}"><span>${esc(dayFormat(d.date, { weekday: "short" }))}</span>${esc(dayFormat(d.date, { day: "numeric", month: "short" }))}</button>`,
      )
      .join("");
    $$("[data-day]").forEach(
      (b) =>
        (b.onclick = () => {
          dayIndex = +b.dataset.day;
          if (
            filmDays(project).some((day) => day.date === selectedDay().date)
          ) {
            seconds = chapterStart(project, selectedDay().date);
            paint();
          }
          renderDay();
          $$("[data-day]").forEach((n) => {
            n.classList.toggle("active", n === b);
            n.setAttribute("aria-pressed", n === b);
          });
        }),
    );
    renderDay();
    const known = $("#paintPreset").querySelector(
      `option[value="${project.settings.paint}"]`,
    );
    $("#paintPreset").value = known ? project.settings.paint : "custom";
  } else {
    $("#dayCount").textContent = "0 days";
    $("#stopCount").textContent = "0 story stops";
    $("#distance").textContent = "0 km · estimate";
    $("#inclusionSummary").textContent = "Import a journey to begin";
    $("#dayNav").replaceChildren();
    $("#dayEditor").innerHTML =
      `<div class="blank-state">${icon("route", "blank-icon")}<p>Good stories start somewhere.</p><small>Your days and stops will appear here after import.</small></div>`;
    $("#mapStatus").hidden = true;
  }
  for (const panel of panels) panel.render();
  paint();
}
function renderDay() {
  const d = selectedDay();
  if (!d) return;
  const outside = d.date < project.startDate || d.date > project.endDate;
  $("#dayEditor").innerHTML =
    `<div class="day-heading"><div><strong>${esc(dayFormat(d.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</strong><p class="muted">${outside ? "Outside selected dates" : d.included ? "Included in your film" : "Excluded from your film"} · ${d.trace.length.toLocaleString("en-GB")} route points</p></div><label class="switch-line"><input id="includeDay" type="checkbox" ${d.included ? "checked" : ""}>Include day</label></div><div class="day-fields"><label>Chapter title<input id="chapterTitle" value="${esc(d.title)}" maxlength="160"></label><label>Chapter caption<input id="chapterCaption" value="${esc(d.caption)}" maxlength="500"></label></div><ul class="stop-list">${d.stops
      .map((s, i) => {
        const on = isStopIncluded(s, i, d.stops, project.settings);
        return `<li class="stop-row ${on ? "" : "skipped"}"><label><input type="checkbox" data-stop-toggle="${i}" ${on ? "checked" : ""} aria-label="Include ${esc(s.name)}"><span><strong>${esc(s.name)}</strong><small>${esc(s.arrival.slice(11, 16))} · ${Math.round(s.durationMinutes)} min · ${on ? "In film" : "Skipped"}</small></span></label>${s.include === null ? '<span class="badge" title="Chosen by the major-stop rule">Auto</span>' : '<span class="badge custom" title="You chose this stop">Custom</span>'}<button data-stop-edit="${i}" class="icon-button" aria-label="Edit ${esc(s.name)}" title="Edit stop">${icon("edit")}</button></li>`;
      })
      .join(
        "",
      )}</ul>${!d.stops.length ? '<p class="hint">No visits detected for this day. Your recorded trace still appears in the film.</p>' : ""}<div class="button-row"><button id="addStop" class="soft">${icon("plus")}Add a stop</button><button id="resetSelections" class="quiet">Reset stop selection</button></div>`;
  for (const panel of panels) panel.renderDay($("#dayEditor"), d);
  $("#includeDay").onchange = (e) => {
    snapshot();
    d.included = e.target.checked;
    changed();
  };
  $("#chapterTitle").onchange = (e) => {
    snapshot();
    d.title = e.target.value.trim();
    textChanged();
  };
  $("#chapterCaption").onchange = (e) => {
    snapshot();
    d.caption = e.target.value.trim();
    textChanged();
  };
  $$("[data-stop-toggle]").forEach(
    (b) =>
      (b.onchange = () => {
        snapshot();
        d.stops[+b.dataset.stopToggle].include = b.checked;
        changed();
      }),
  );
  $$("[data-stop-edit]").forEach(
    (b) => (b.onclick = () => editStop(+b.dataset.stopEdit)),
  );
  $("#addStop").onclick = () => editStop(null);
  $("#resetSelections").onclick = () => {
    snapshot();
    d.stops.forEach((s) => (s.include = null));
    changed();
  };
}
function editStop(index) {
  const d = selectedDay();
  stopEditing = index;
  const p = d.trace[0] || { lat: 0, lng: 0 };
  const s =
    index === null
      ? {
          name: "New stop",
          arrival: d.date + "T12:00:00+00:00",
          durationMinutes: 30,
          lat: p.lat,
          lng: p.lng,
          include: null,
        }
      : d.stops[index];
  $("#stopDialogTitle").textContent =
    index === null ? "Add a story stop" : "Edit a story stop";
  $("#stopName").value = s.name;
  $("#stopArrival").value = s.arrival.slice(0, 16);
  $("#stopDuration").value = Math.round(s.durationMinutes);
  $("#stopLat").value = s.lat;
  $("#stopLng").value = s.lng;
  $("#stopInclude").value =
    s.include === null ? "auto" : s.include ? "yes" : "no";
  const timing = s.timing ?? {
    pause: project.settings.stopPause,
    slowdown: project.settings.stopSlowdown,
    ramp: project.settings.stopRamp,
  };
  $("#stopTimingMode").value = s.timing ? "own" : "film";
  $("#stopPause").value = timing.pause;
  $("#stopSlowdown").value = timing.slowdown;
  $("#stopRamp").value = timing.ramp;
  updateStopTimingFields();
  $("#resetStop").disabled = index === null || !originalStops.has(s.id);
  modal("#stopDialog");
}
$("#stopForm").onsubmit = (e) => {
  e.preventDefault();
  try {
    const d = selectedDay(),
      old = stopEditing === null ? null : d.stops[stopEditing],
      arrival =
        $("#stopArrival").value +
        ":00" +
        (old?.arrival.match(/([+-]\d\d:\d\d|Z)$/)?.[1] || "+00:00");
    if (arrival.slice(0, 10) !== d.date)
      throw new Error("Arrival must be on this chapter’s local calendar date.");
    const s = {
      id: old?.id || crypto.randomUUID(),
      name: $("#stopName").value.trim(),
      arrival,
      durationMinutes: +$("#stopDuration").value,
      lat: +$("#stopLat").value,
      lng: +$("#stopLng").value,
      include:
        $("#stopInclude").value === "auto"
          ? null
          : $("#stopInclude").value === "yes",
    };
    if ($("#stopTimingMode").value === "own")
      s.timing = {
        pause: Math.min(10, Math.max(0, +$("#stopPause").value || 0)),
        slowdown: Math.min(90, Math.max(0, +$("#stopSlowdown").value || 0)),
        ramp: $("#stopRamp").value,
      };
    const proposed = {
      ...project,
      days: project.days.map((day, index) =>
        index === dayIndex ? { ...day, stops: [...day.stops] } : day,
      ),
    };
    const stops = proposed.days[dayIndex].stops;
    if (old) stops[stopEditing] = s;
    else stops.push(s);
    stops.sort((a, b) => Date.parse(a.arrival) - Date.parse(b.arrival));
    validateProject(proposed);
    snapshot();
    project = proposed;
    $("#stopDialog").close();
    changed();
  } catch (e) {
    error(e);
  }
};
/** Own timing fields show only for a stop with its own timing; a pause
 * brings the car to a halt, so the slowdown applies without one. */
function updateStopTimingFields() {
  $("#stopTimingFields").hidden = $("#stopTimingMode").value !== "own";
  $("#stopSlowdown").disabled = +$("#stopPause").value > 0;
}
$("#stopTimingMode").onchange = updateStopTimingFields;
$("#stopPause").oninput = updateStopTimingFields;
$("#resetStop").onclick = () => {
  const d = selectedDay(),
    s = d.stops[stopEditing];
  snapshot();
  d.stops[stopEditing] = structuredClone(originalStops.get(s.id));
  $("#stopDialog").close();
  changed();
};
/** What leaving out the map credits means for the current film. */
function creditWarning() {
  const plan = getFilmPlan(project),
    credit = [
      mapCredits(project.settings.style),
      plan.roadFilled ? ROAD_FILL_CREDIT : "",
    ]
      .filter(Boolean)
      .join(" · ");
  return [
    credit
      ? `This film credits: “${credit}”. The licences of these sources (OpenStreetMap data: ODbL; EOX imagery: CC BY 4.0) require the credit wherever the video is shown to others.`
      : "The current map needs no credit. Turning credits off also leaves out the credit for road-filled gaps and for other map styles you may choose later.",
    "Without the credit, keep the video for private use, for example on your own devices. Do not post it publicly (Instagram, TikTok, YouTube, websites) or use it commercially, unless you name the sources where its viewers will see them, such as in the post text, as far as each provider's attribution guidelines allow.",
    "This is a summary, not legal advice. You can turn credits back on at any time.",
  ].join("\n\n");
}
$$("[data-setting]").forEach((i) => {
  if (i.dataset.setting === "stopZoom") return;
  i.onchange = async () => {
    if (!project) return;
    const k = i.dataset.setting;
    if (k === "showCredits" && !i.checked) {
      const confirmed = await confirmAction(
        "Leave out the map credits?",
        creditWarning(),
      );
      if (!confirmed) {
        i.checked = true;
        return;
      }
    }
    snapshot();
    if (typeof defaults[k] === "number") {
      const [low, high] = SETTING_RANGES[k] ?? [-Infinity, Infinity],
        value = Number(i.value);
      if (i.value.trim() && Number.isFinite(value))
        project.settings[k] = Math.min(high, Math.max(low, value));
    } else if (JOURNEY_SETTINGS.includes(k))
      project.settings[k] = i.value.trim().slice(0, 80);
    else project.settings[k] = i.type === "checkbox" ? i.checked : i.value;
    changed();
  };
});
$("#resetPreferences").onclick = async () => {
  if (
    !(await confirmAction(
      "Reset film settings?",
      "Every film setting returns to its default, for this journey and for new ones. The journey's stops, days and ending title stay as they are.",
    ))
  )
    return;
  clearPreferences();
  if (!project) return;
  snapshot();
  const kept = Object.fromEntries(
    JOURNEY_SETTINGS.map((key) => [key, project.settings[key]]),
  );
  project.settings = { ...defaults, ...kept };
  changed();
};
function zoomDescription(value) {
  if (value > 12 && project?.settings.style === "road-clean")
    return "Magnified atlas";
  if (value > 12 && isSatelliteStyle(project?.settings.style))
    return "Magnified imagery";
  return value <= 10.5
    ? "Regional"
    : value <= 12
      ? "City"
      : value <= 14
        ? "Neighbourhood"
        : "Street detail";
}
function updateZoomReadout() {
  const value = project?.settings.stopZoom ?? defaults.stopZoom;
  const description = zoomDescription(value);
  $("#zoomMaxLabel").textContent =
    project?.settings.style === "road-clean"
      ? "Magnified atlas"
      : isSatelliteStyle(project?.settings.style)
        ? "Magnified imagery"
        : "Street detail";
  $("#zoomLevel").textContent = description;
  $("#stopZoom").setAttribute(
    "aria-valuetext",
    `${description} view, zoom ${value}`,
  );
}
function previewCloseUp() {
  if (!project) return false;
  const plan = getFilmPlan(project);
  const day = plan.days.find(
    (d) =>
      d.coordinates.length &&
      d.segments.some((segment) => segment.type === "stop"),
  );
  playing = false;
  if (!day) {
    // A continuous drive pauses nowhere along the way; its departure, right
    // after the opening, uses the selected close-up depth.
    if (!plan.days.some((d) => d.coordinates.length) || !plan.intro)
      return false;
    dayIndex = project.days.findIndex((d) => d.date === plan.days[0].date);
    seconds = storyTime(plan, plan.intro);
    render();
    return true;
  }
  const segment = day.segments.filter((part) => part.type === "stop").at(-1);
  dayIndex = project.days.findIndex((d) => d.date === day.date);
  seconds = storyTime(
    plan,
    plan.intro + day.start + segment.start + segment.duration / 2,
  );
  render();
  return true;
}
function updateCloseUpExample() {
  if (!project || $("#panel-film").hidden) return;
  const status = $("#zoomExampleStatus");
  if (canvas.dataset.mapState !== "ready") {
    status.textContent =
      canvas.dataset.mapState === "error"
        ? "Map unavailable. Retry the main preview."
        : "Loading live map detail…";
    return;
  }
  const example = $("#zoomExample"),
    c = example.getContext("2d");
  const aspect = example.width / example.height;
  const width = Math.min(canvas.width, canvas.height * aspect),
    height = width / aspect;
  c.drawImage(
    canvas,
    (canvas.width - width) / 2,
    (canvas.height - height) / 2,
    width,
    height,
    0,
    0,
    example.width,
    example.height,
  );
  status.textContent = "Live detail from your preview";
  const satellite = satelliteInfo(project.settings.style);
  $("#zoomExampleCredit").textContent =
    project.settings.style === "satellite-clean"
      ? `${satellite.provider} · ${satellite.year} epoch · ${satellite.resolutionMeters} m`
      : canvas.dataset.mapCredits || mapCredits(project.settings.style);
}
const stopZoom = $("#stopZoom");
stopZoom.onpointerdown = () => {
  zoomGestureSnapshot = false;
};
stopZoom.oninput = () => {
  if (!project) return;
  const value = Math.round(Math.max(9, Math.min(16, +stopZoom.value)) * 2) / 2;
  if (value === project.settings.stopZoom) return;
  if (!zoomGestureSnapshot) {
    snapshot();
    zoomGestureSnapshot = true;
  }
  project.settings.stopZoom = value;
  dirty = true;
  scheduleSessionSave();
  // The plan reads this camera-only setting from the same project object.
  // Reuse its route geometry and heading table while the slider is moving.
  updateZoomReadout();
  if (!zoomPreviewFrame)
    zoomPreviewFrame = requestAnimationFrame(() => {
      zoomPreviewFrame = 0;
      if (!previewCloseUp()) render();
    });
};
for (const event of ["change", "pointerup", "pointercancel", "blur"])
  stopZoom.addEventListener(event, () => {
    zoomGestureSnapshot = false;
  });
$("#previewZoom").onclick = () => {
  if (!previewCloseUp()) toast("Include a story stop to preview a close-up.");
};
new MutationObserver(updateCloseUpExample).observe(canvas, {
  attributes: true,
  attributeFilter: [
    "data-map-state",
    "data-film-zoom",
    "data-day-index",
    "data-route-progress",
    "data-map-credits",
  ],
});
$("#paintPreset").onchange = (e) => {
  if (project && e.target.value !== "custom") {
    snapshot();
    project.settings.paint = e.target.value;
    changed();
  }
};
$("#journeyTitle").onchange = (e) => {
  if (project) {
    snapshot();
    project.title = e.target.value.trim() || "Untitled journey";
    e.target.value = project.title;
    textChanged();
  }
};
// The film's dates use the same calendar as the import: only recorded days can
// be chosen, and nothing changes before the choice is confirmed.
const filmTrips = tripList($("#filmTrips"), {
  onChoose: (trip) => {
    filmCalendar.select(trip);
    showCalendar($("#filmCalendar"));
  },
});
const filmCalendar = dayCalendar($("#filmCalendar"), {
  onChange: (range, totals) => {
    filmTrips.mark(range);
    const excluded = project.days.filter(
      (d) => !d.included && d.date >= range.start && d.date <= range.end,
    ).length;
    $("#filmRange").textContent =
      `${formatSpan(range.start, range.end)}: ${describeTotals(totals, project.settings.units)}` +
      (excluded
        ? ` · ${tn(excluded, "{n} day excluded in the editor", "{n} days excluded in the editor")}`
        : "");
  },
});
for (const [key, active] of [
  ["startDate", "start"],
  ["endDate", "end"],
])
  $("#" + key).onclick = () => {
    filmCalendar.setDays(project.days, {
      units: project.settings.units,
      range: { start: project.startDate, end: project.endDate, active },
    });
    modal("#datesDialog");
    // One trip is the journey itself; several can be told apart here.
    const trips = findTrips(project.days),
      shown = project;
    showTrips(
      filmTrips,
      trips.length > 1 ? trips : [],
      project.settings.units,
      () => shown === project && $("#datesDialog").open,
    );
    filmTrips.mark(filmCalendar.range);
  };
$("#applyDates").onclick = () => {
  const { start, end } = filmCalendar.range;
  $("#datesDialog").close();
  if (start === project.startDate && end === project.endDate) return;
  snapshot();
  project.startDate = start;
  project.endDate = end;
  changed();
};
$("#datesDialog").addEventListener("close", () => {
  filmCalendar.clear();
  filmTrips.clear();
  $("#filmRange").textContent = "";
});
// Recording gaps: opt-in road routing. Only the two coordinates around each
// gap are sent, and only after the person confirms.
let gapCache = { project: null, key: "", gaps: [] },
  gapFilling = null;
function currentGaps() {
  const key = filmDays(project)
    .map((d) => d.date)
    .join();
  if (gapCache.project !== project || gapCache.key !== key)
    gapCache = { project, key, gaps: fillableGaps(project) };
  return gapCache.gaps;
}
/** Router from the `roamframe-routing` meta tag, else the public default. */
function router() {
  // A missing tag uses the default router; content "" or "off" disables
  // road filling for this installation.
  const meta = document.querySelector('meta[name="roamframe-routing"]'),
    candidate = meta
      ? meta.getAttribute("content")?.trim()
      : DEFAULT_ROUTER.endpoint;
  if (!candidate || candidate.toLowerCase() === "off") return null;
  try {
    const url = new URL(candidate);
    if (url.protocol === "https:" || url.hostname === "localhost")
      return { endpoint: url.href.replace(/\/+$/, ""), host: url.host };
  } catch {}
  return null;
}
function updateGapControls() {
  const has = !!project,
    gaps = has ? currentGaps() : [],
    fills = has && hasRoadFills(project),
    target = router();
  $("#fillGapsBtn").disabled = !has || !gaps.length || !!gapFilling || !target;
  $("#fillGapsBtn").textContent = gaps.length
    ? `Fill ${gaps.length} ${gaps.length === 1 ? "gap" : "gaps"} along roads`
    : "Fill gaps along roads";
  $("#removeFillsBtn").hidden = !fills;
  if (gapFilling) return;
  const longest = Math.round(Math.max(0, ...gaps.map((gap) => gap.km)));
  $("#gapSummary").textContent = !has
    ? "Import a journey to check its recording gaps."
    : gaps.length
      ? `${gaps.length} driving ${gaps.length === 1 ? "gap" : "gaps"} on included days would be drawn as dashed straight lines (longest ${longest} km). ${target ? `Filling asks ${target.host} for the roads between the two recorded points of each gap.` : "Road filling is turned off for this installation."}`
      : fills
        ? "Recording gaps follow roads. Route data © OpenStreetMap contributors; the film credits it with the closing recap."
        : "No driving gaps on included days. Walks, flights, trains and ferries are never routed by road.";
}
$("#fillGapsBtn").onclick = async () => {
  const gaps = project ? currentGaps() : [],
    target = router();
  if (!gaps.length || gapFilling || !target) return;
  if (
    !(await confirmAction(
      "Fill gaps along roads?",
      `Roamframe will send ${gaps.length} coordinate ${gaps.length === 1 ? "pair" : "pairs"}, only the start and end of each gap, to ${target.host}. No times, names or other journey data are sent. The road routes are saved in this journey and its backup, and can be removed again. Route data © OpenStreetMap contributors; the film shows this credit with its closing recap.`,
    ))
  )
    return;
  const source = project;
  gapFilling = new AbortController();
  render();
  try {
    const result = await fillRoadGaps(source, {
      endpoint: target.endpoint,
      signal: gapFilling.signal,
      onProgress: ({ done, total }) => {
        $("#gapSummary").textContent =
          `Routing gap ${Math.min(done + 1, total)} of ${total}…`;
      },
    });
    if (project !== source) return;
    if (result.filled) {
      snapshot();
      project = validateProject(result.project);
      changed();
    }
    const skipped = result.skipped.length
      ? ` ${result.skipped.length} stay dashed: ${result.skipped[0].reason}.`
      : "";
    toast(
      result.filled
        ? `${result.filled} ${result.filled === 1 ? "gap now follows" : "gaps now follow"} roads.${skipped}`
        : `No gap could be routed.${skipped}`,
    );
  } catch (e) {
    if (e?.name !== "AbortError") error(e);
  } finally {
    gapFilling = null;
    render();
  }
};
$("#removeFillsBtn").onclick = () => {
  if (!project || !hasRoadFills(project)) return;
  snapshot();
  project = removeRoadFills(project);
  changed();
  toast("Road fills removed. The recorded route is unchanged.");
};
$("#undoBtn").onclick = () => {
  if (undo.length) {
    project = undo.pop();
    changed();
  }
};
$("#playBtn").onclick = () => {
  if (!project) return;
  if (seconds >= filmSeconds(project)) seconds = 0;
  playing = !playing;
  last = performance.now();
  paint();
};
$("#seek").oninput = (e) => {
  seconds = +e.target.value;
  paint();
};
function tick(t) {
  if (playing && project) {
    const length = filmSeconds(project);
    seconds = Math.min(length, seconds + (t - last) / 1000);
    if (seconds >= length) playing = false;
    paint();
  }
  last = t;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
// The welcome artwork changes layout between narrow and wide screens.
matchMedia("(max-width: 720px)").addEventListener("change", () => {
  if (!project) paint();
});
function setExpanded(on) {
  $("#previewWrap").classList.toggle("expanded", on);
  const label = on ? "Close expanded preview" : "Expand preview";
  $("#expandBtn").setAttribute("aria-label", label);
  $("#expandBtn").title = label;
  $("#expandBtn").innerHTML = icon(on ? "collapse" : "expand");
}
$("#expandBtn").onclick = () =>
  setExpanded(!$("#previewWrap").classList.contains("expanded"));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") setExpanded(false);
});
$$("[data-tab]").forEach(
  (b) =>
    (b.onclick = () => {
      $$("[data-tab]").forEach((t) => t.setAttribute("aria-selected", t === b));
      $$("[role=tabpanel]").forEach(
        (p) => (p.hidden = p.id !== "panel-" + b.dataset.tab),
      );
      if (b.dataset.tab === "film") updateCloseUpExample();
    }),
);
$$("[role=tablist]").forEach((list) =>
  list.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      const tabs = [...list.querySelectorAll("[role=tab]")],
        i = tabs.indexOf(document.activeElement),
        next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? tabs.length - 1
              : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) %
                tabs.length;
      tabs[next].focus();
      tabs[next].click();
    }
  }),
);
$("#importBtn").onclick = () => modal("#importDialog");
$("#firstRunBtn").onclick = () => modal("#welcomeDialog");
// Import runs in two steps: read the files, then choose the dates. Stops are
// named and the journey is built only from the chosen days.
let pendingImport = null,
  // Closing the dialog starts a new run, so late results of an old one are
  // dropped instead of reappearing.
  importRun = 0;
const importTrips = tripList($("#importTrips"), {
  onChoose: (trip) => {
    calendar.select(trip);
    showCalendar($("#importCalendar"));
  },
});
const calendar = dayCalendar($("#importCalendar"), {
  onChange: (range, totals) => {
    importTrips.mark(range);
    $("#importContinue").disabled = !totals.days;
    $("#importContinue").textContent = totals.days
      ? tn(totals.days, "Continue with {n} day", "Continue with {n} days")
      : t("Continue");
    $("#rangeSummary").className = "";
    $("#rangeSummary").textContent = totals.days
      ? `${formatSpan(range.start, range.end)}: ${describeTotals(totals, importUnits())}`
      : t("Choose the first and last day of your trip.");
  },
});
const importUnits = () =>
  project?.settings.units ?? readPreferences()?.units ?? defaults.units;
/** The trips worth offering for these days. A problem in finding them must
 * never stand in the way of choosing the dates by hand. */
function findTrips(days) {
  try {
    const trips = detectTrips(days);
    return trips.length === 1 &&
      trips[0].start === days[0].date &&
      trips[0].end === days.at(-1).date
      ? []
      : trips;
  } catch {
    return [];
  }
}
/** Show `trips` in `list`, and their names once the bundled list of towns is
 * there. `current` tells whether the dialog still shows the same days. */
async function showTrips(list, trips, units, current) {
  if (!trips.length) return list.clear();
  list.setTrips(trips, { units, naming: true });
  try {
    const named = nameTrips(trips, await loadPlaceIndex());
    if (current()) list.setTrips(named, { units });
  } catch {
    // Without the place list, the dates and distances say enough.
    if (current()) list.setTrips(trips, { units });
  }
}
/** Bring a calendar into view after a trip was chosen above it. */
function showCalendar(element) {
  element.scrollIntoView({
    block: "nearest",
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
}
function showImportStep(dates) {
  $("#importPick").hidden = dates;
  $("#importDates").hidden = !dates;
  $("#importTitle").textContent = dates
    ? t("Choose your dates.")
    : t("Bring your journey along.");
  $("#importDialog").scrollTop = 0;
}
function resetImport() {
  importRun++;
  pendingImport = null;
  calendar.clear();
  importTrips.clear();
  $("#importFound").textContent = "";
  $("#importPlanned").textContent = "";
  $("#importPlanned").hidden = true;
  $("#rangeSummary").textContent = "";
  $("#importNotes ul").replaceChildren();
  $("#importNotes").open = false;
  $("#importFeedback").className = "";
  $("#importFeedback").replaceChildren();
  $("#timelineFiles").disabled = false;
  $("#timelineFiles").value = "";
  showImportStep(false);
}
$("#importDialog").addEventListener("close", resetImport);
$("#importBack").onclick = () => {
  resetImport();
  $("#importTitle").focus();
};
async function importFiles(files) {
  if (!files.length) return;
  const run = ++importRun,
    feedback = $("#importFeedback");
  feedback.className = "";
  feedback.textContent = t("Reading your files…");
  $("#timelineFiles").disabled = true;
  // Trips and unnamed stops are named from it; loading it now saves the wait.
  loadPlaceIndex().catch(() => {});
  let reading = "";
  try {
    if (files.reduce((s, f) => s + f.size, 0) > 50 * 1024 * 1024)
      throw new Error(
        t("The import batch exceeds 50 MiB. Select fewer files."),
      );
    let days = [],
      tracks = [];
    const warnings = [],
      recordings = [],
      plans = [],
      planned = [];
    for (const f of files) {
      reading = f.name;
      const type = f.name.match(/\.(\w+)$/)?.[1].toLowerCase();
      if (type === "zip")
        throw new Error(
          t("Extract the ZIP first, then choose the JSON or GPX files in it."),
        );
      if (["fit", "tcx", "kml", "kmz"].includes(type))
        throw new Error(
          t(
            "{format} files cannot be read. Choose Google Timeline JSON or GPX; Garmin Connect, Strava, Komoot and OsmAnd can export the same recording as GPX.",
            { format: type.toUpperCase() },
          ),
        );
      const text = decodeText(await f.arrayBuffer());
      if (isXml(text)) {
        const parsed = parseGpx(text);
        // Planned routes have no days of their own. They take free ones once
        // all recorded days are known.
        if (parsed.stats.planned) plans.push(text);
        else {
          // Two devices may have recorded the same way: the first one counts.
          tracks = mergeTracks(parsed.days, tracks);
          recordings.push(parsed.stats);
        }
      } else if (type && type !== "json")
        throw new Error(
          t("Choose Google Timeline JSON or GPX files. “{name}” is neither.", {
            name: f.name,
          }),
        );
      else {
        const parsed = parseTimeline(text);
        days = mergeDays(days, parsed.days);
        warnings.push(...parsed.warnings);
      }
      await new Promise((r) => setTimeout(r, 0));
      if (run !== importRun) return;
    }
    reading = "";
    if (tracks.length) days = mergeTracks(days, tracks);
    for (const text of plans) {
      const taken = new Set(
          [...days, ...(project?.days ?? [])].map((d) => d.date),
        ),
        parsed = parseGpx(text, { taken });
      days = mergeDays(days, parsed.days);
      planned.push(parsed.stats.planned);
      recordings.push(parsed.stats);
    }
    if (recordings.length) warnings.push(...gpxNotes(recordings));
    if (!days.length)
      throw new Error(
        t(
          "No recorded days were found. Check that the files are Timeline exports or GPX tracks.",
        ),
      );
    chooseDates({
      days,
      tracks,
      planned,
      warnings: [...new Set(warnings)],
      fileCount: files.length,
    });
  } catch (e) {
    if (run !== importRun) return;
    feedback.className = "warning";
    // Among several files, say which one it was.
    feedback.textContent =
      files.length > 1 && reading && !e.message.includes(reading)
        ? t("{name}: {problem}", { name: reading, problem: e.message })
        : e.message;
  } finally {
    if (run === importRun) {
      $("#timelineFiles").disabled = false;
      $("#timelineFiles").value = "";
    }
  }
}
function chooseDates({ days, tracks, planned, warnings, fileCount }) {
  const run = importRun,
    trips = findTrips(days),
    dates = formatSpan(days[0].date, days.at(-1).date);
  pendingImport = { days, tracks };
  $("#importFeedback").replaceChildren();
  $("#importFound").textContent = [
    fileCount === 1
      ? tn(
          days.length,
          "Your file has records on {n} day, {dates}.",
          "Your file has records on {n} days, {dates}.",
          { dates },
        )
      : tn(
          days.length,
          "Your {files} files have records on {n} day, {dates}.",
          "Your {files} files have records on {n} days, {dates}.",
          { files: number(fileCount), dates },
        ),
    trips.length
      ? t("Choose a trip, or the first and last day yourself.")
      : t("Only these days can be chosen."),
  ].join(" ");
  $("#importPlanned").hidden = !planned.length;
  if (planned.length)
    $("#importPlanned").textContent = tn(
      planned.length,
      "This planned route has no recording times. It was placed on {date} with evenly spaced times.",
      "{n} planned routes have no recording times. Each was placed on a day of its own, from {date}, with evenly spaced times.",
      { date: formatSpan(planned[0], planned[0]) },
    );
  $("#mergeRow").hidden = !project;
  $("#importNotes").hidden = !warnings.length;
  $("#importNotes summary").textContent = tn(
    warnings.length,
    "{n} import note",
    "{n} import notes",
  );
  $("#importNotes ul").replaceChildren(
    ...warnings.map((warning) => {
      const item = document.createElement("li");
      item.textContent = warning;
      return item;
    }),
  );
  showImportStep(true);
  showTrips(importTrips, trips, importUnits(), () => run === importRun);
  // The latest trip is what most people come for; it is only a selection.
  const { start, end } = suggestedTrip(trips, days) ?? {};
  calendar.setDays(days, {
    units: importUnits(),
    ...(start && { range: { start, end } }),
  });
  $("#importTitle").focus();
}
$("#importContinue").onclick = async () => {
  const { start, end } = calendar.range,
    run = importRun,
    button = $("#importContinue"),
    label = button.textContent;
  if (!pendingImport || !start) return;
  button.disabled = true;
  button.textContent = t("Preparing your days…");
  try {
    const chosen = (d) => d.date >= start && d.date <= end,
      { tracks } = pendingImport;
    let days = pendingImport.days.filter(chosen),
      renamed = 0;
    try {
      // Offline: the bundled atlas place list, never an online geocoder.
      const named = nameStops(days, await loadPlaceIndex());
      days = named.days;
      renamed = named.renamed;
    } catch {
      // Without the place list, stops keep their neutral editable names.
    }
    if (run !== importRun) return;
    const merged = project && $("#mergeImport").checked;
    if (merged) {
      const proposed = {
        ...project,
        // A track replaces what Timeline recorded of the same walk.
        days: mergeDays(
          clearCovered(project.days, tracks.filter(chosen)),
          days,
        ),
        // Keep the film's own dates and extend them to the added days.
        startDate:
          project.startDate && project.startDate < days[0].date
            ? project.startDate
            : days[0].date,
        endDate:
          project.endDate > days.at(-1).date
            ? project.endDate
            : days.at(-1).date,
      };
      validateProject(proposed);
      snapshot();
      project = proposed;
      changed();
    } else {
      if (
        project &&
        dirty &&
        !(await confirmAction(
          t("Replace this edit?"),
          t(
            "The current journey has unsaved changes. Download a backup before replacing it if you need to keep them.",
          ),
        ))
      )
        return;
      setProject(preferred(createProject(days)));
    }
    $("#importDialog").close();
    // On narrow screens the journey starts below the introduction.
    if (matchMedia("(max-width: 980px)").matches)
      $(".project-bar").scrollIntoView();
    const ready = merged
        ? tn(
            days.length,
            "{n} day is merged into your journey.",
            "{n} days are merged into your journey.",
          )
        : tn(
            days.length,
            "{n} day is ready to edit.",
            "{n} days are ready to edit.",
          ),
      names = tn(
        renamed,
        "{n} unnamed stop was named after a town within {km} km; edit any name in the stop list.",
        "{n} unnamed stops were named after a town within {km} km; edit any name in the stop list.",
        { km: number(PLACE_NAME_RADIUS_KM) },
      );
    toast(renamed ? `${ready} ${names}` : ready);
  } catch (e) {
    $("#rangeSummary").className = "warning";
    $("#rangeSummary").textContent = e.message;
  } finally {
    if (run === importRun) {
      button.disabled = false;
      button.textContent = label;
    }
  }
};
$("#timelineFiles").onchange = (e) => importFiles([...e.target.files]);
const drop = $("#dropzone");
for (const type of ["dragenter", "dragover"])
  drop.addEventListener(type, (e) => {
    e.preventDefault();
    drop.classList.add("dragover");
  });
for (const type of ["dragleave", "drop"])
  drop.addEventListener(type, (e) => {
    e.preventDefault();
    drop.classList.remove("dragover");
  });
drop.addEventListener("drop", (e) => importFiles([...e.dataTransfer.files]));
$("#backupBtn").onclick = backup;
$("#backupFile").onchange = async (e) => {
  try {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) throw new Error("Backup exceeds 50 MiB.");
    const b = JSON.parse(await f.text());
    if (
      !b ||
      b.format !== "roamframe-journey" ||
      b.version !== 1 ||
      Object.keys(b).sort().join(",") !== "format,project,version"
    )
      throw new Error("This is not a supported Roamframe journey backup.");
    const restored = validateProject(b.project);
    if (
      project &&
      dirty &&
      !(await confirmAction(
        "Restore this backup?",
        "This replaces the current tab edit. Download a journey backup first if you want to keep it.",
      ))
    )
      return;
    setProject(restored);
    $("#importDialog").close();
    toast("Journey restored in this tab. No data was uploaded.");
  } catch (e) {
    error(e);
  } finally {
    e.target.value = "";
  }
};
$("#demoBtn").onclick = async () => {
  try {
    const r = await fetch(new URL("demo.json", import.meta.url));
    const result = parseTimeline(await r.json());
    setProject(
      preferred(createProject(result.days, "DEMO · The Alpine way")),
      true,
    );
    project.days.forEach((d, i) => {
      d.title =
        ["Into the mountains", "The lake road", "One more scenic detour"][i] ||
        "A new horizon";
      d.caption =
        [
          "Slow roads. Fresh air. A little room to wander.",
          "Coffee by the water, then the long way around.",
          "Some places stay with you long after you leave.",
        ][i] || "";
    });
    scheduleSessionSave();
    render();
    invalidateFilm(project);
    paint();
    toast("Fictional demo loaded. This is not data retrieved from Google.");
  } catch (e) {
    error(e);
  }
};
$("#examplesBtn").onclick = () => modal("#exampleDialog");
$("#exampleDialog").addEventListener("close", () => $("#exampleVideo").pause());
$("#loadExampleDemo").onclick = async () => {
  const button = $("#loadExampleDemo");
  try {
    if (
      dirty &&
      !(await confirmAction(
        "Open the example journey?",
        "The current edit has unsaved changes. Download its backup first if you want to keep it.",
      ))
    )
      return;
    button.disabled = true;
    button.textContent = "Loading the road trip…";
    const response = await fetch(
      new URL("examples/bordeaux-valencia.json", import.meta.url),
    );
    if (!response.ok)
      throw new Error("The example could not be loaded. Please try again.");
    const backup = await response.json();
    if (backup.format !== "roamframe-journey" || backup.version !== 1)
      throw new Error("The example backup has an unsupported format.");
    setProject(validateProject(backup.project), true);
    $("#exampleDialog").close();
    toast(
      "Fictional Bordeaux–Valencia example loaded locally. No personal history was retrieved.",
    );
  } catch (e) {
    error(e);
  } finally {
    button.disabled = false;
    button.textContent = "Open editable example";
  }
};
$("#clearSessionBtn").onclick = async () => {
  if (
    !(await confirmAction(
      "Clear this browser session?",
      "This removes the journey, undo history and generated film from this tab. Download a journey backup first if you want to keep your edits. Downloaded files are yours to keep or delete.",
    ))
  )
    return;
  exportController?.abort();
  if (project) invalidateFilm(project);
  disposeRoadMap(canvas);
  for (const key of Object.keys(canvas.dataset)) delete canvas.dataset[key];
  const detail = $("#zoomExample");
  detail.getContext("2d").clearRect(0, 0, detail.width, detail.height);
  $("#stopForm").reset();
  stopEditing = null;
  resetImport();
  for (const panel of panels) panel.clear();
  project = null;
  undo = [];
  originalStops.clear();
  playing = false;
  seconds = 0;
  dirty = false;
  if (videoURL) URL.revokeObjectURL(videoURL);
  videoURL = null;
  videoCreditText = "";
  videoCreditName = "roamframe-source-notes.txt";
  $("#downloadVideo").removeAttribute("href");
  $("#downloadVideo").hidden = true;
  $("#creditsBtn").hidden = true;
  saveTabSession();
  try {
    await clearShares();
  } catch {}
  render();
  toast("This tab’s journey and temporary shared files were cleared.");
};
$("#exportBtn").onclick = async () => {
  if (!project || exportController) return;
  playing = false;
  const p = structuredClone(project);
  const controller = new AbortController();
  exportController = controller;
  $("#exportProgress").hidden = false;
  $("#downloadVideo").hidden = true;
  $("#creditsBtn").hidden = true;
  $("#exportBtn").disabled = true;
  $("#progress").value = 0;
  $("#progressLabel").textContent =
    "Preparing the film… Keep this tab in the foreground.";
  try {
    const result = await exportVideo(p, {
      signal: controller.signal,
      onProgress: (value) => {
        const f = typeof value === "number" ? value : value.progress || 0;
        $("#progress").value = f;
        $("#progressLabel").textContent =
          `${value.message || "Rendering"} ${Math.round(f * 100)}% · keep this tab visible`;
      },
    });
    // Clearing the session may race with the last encoder/muxer promise.
    // Never recreate a discarded private film after cancellation.
    if (controller.signal.aborted)
      throw new DOMException("Export cancelled", "AbortError");
    if (!result.blob.size)
      throw new Error("The recorder returned an empty video.");
    if (videoURL) URL.revokeObjectURL(videoURL);
    videoURL = URL.createObjectURL(result.blob);
    const a = $("#downloadVideo");
    a.href = videoURL;
    a.download = `${slug(p.title)}.${result.extension}`;
    a.textContent = `Download ${result.extension.toUpperCase()} film ↓`;
    a.hidden = false;
    videoCreditText =
      exportCredits(p.settings.style) +
      (hasRoadFills(p) ? `\n\n${ROAD_FILL_NOTES}` : "") +
      `\n\n${PLACE_NAME_NOTES}`;
    videoCreditName = `${slug(p.title)}-sources.txt`;
    $("#creditsBtn").hidden = false;
    toast("Your film is ready. Download it below the film settings.");
  } catch (e) {
    if (e.name === "AbortError") toast("Video export cancelled.");
    else error(e);
  } finally {
    exportController = null;
    $("#exportProgress").hidden = true;
    render();
  }
};
$("#cancelExport").onclick = () => exportController?.abort();
$("#creditsBtn").onclick = () => {
  if (videoCreditText)
    download(
      new Blob([videoCreditText + "\n"], { type: "text/plain;charset=utf-8" }),
      videoCreditName,
    );
};
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
});
$("#installBtn").onclick = async () => {
  if (installPrompt) {
    await installPrompt.prompt();
    installPrompt = null;
  } else
    toast(
      "Android/Chrome: browser menu → Install app. iPhone/iPad: Safari Share → Add to Home Screen. File receiving is supported only by compatible Android/Chromium installations.",
    );
};
window.addEventListener("pagehide", (event) => {
  saveTabSession();
  if (!event.persisted && videoURL) {
    URL.revokeObjectURL(videoURL);
    videoURL = null;
  }
});
window.addEventListener("beforeunload", (e) => {
  saveTabSession();
  if (dirty || memoryOnly || exportController) {
    e.preventDefault();
    e.returnValue = "";
  }
});
const codec = supportedVideo();
$("#codecNote").textContent = codec
  ? `${codec.extension.toUpperCase()} preferred · 9:16 / 1080 × 1920 Instagram Story preset. Map loading and encoding may take longer than the film. Keep this tab visible.`
  : "Video export is unsupported here. Try a current Chrome, Edge, Firefox, or Safari with Canvas capture and MediaRecorder.";
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register(new URL("sw.js", import.meta.url))
    .catch(() => {});
async function sharedFiles() {
  try {
    const items = await takeShares();
    if (items.length) {
      modal("#importDialog");
      await importFiles(
        items.map((v) => new File([v.blob], v.name, { type: v.blob.type })),
      );
    }
  } catch (e) {
    if (location.search.includes("shared")) error(e);
  }
}
cleanupLegacy();
render();
try {
  const draft = readSession();
  if (draft) {
    setProject(draft, true);
    toast("Your journey is back in this tab. Download its backup to keep it.");
  }
} catch (e) {
  try {
    clearSession();
  } catch {}
  error(e);
}
await sharedFiles();
try {
  // A shared file may already be waiting in the import dialog.
  if (
    !sessionStorage.getItem("roamframe-welcome") &&
    !project &&
    !$("#importDialog").open
  ) {
    modal("#welcomeDialog");
    sessionStorage.setItem("roamframe-welcome", "seen");
  }
} catch {}
