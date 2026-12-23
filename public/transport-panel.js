/** Editor controls: which vehicle travels where, and how its line is drawn. See
 * `editor` in app.js for what a panel can use. */
import { t, number } from "./i18n.js";
import { CARS, MODE_VEHICLES, VEHICLES, SECTION_PATHS } from "./transport.js";
import { drawTransport, transportSize } from "./vehicles.js";
import { getFilmPlan } from "./renderer.js";
import { storyTime } from "./film-story.js";
import { localTime } from "./journey.js";
import {
  changeVehicleAt,
  dayLegs,
  momentInFilm,
  resetTransport,
  setLeg,
  timeWithin,
} from "./legs.js";

const MODE_LABELS = {
  walk: "Walks",
  cycle: "Bicycle rides",
  motorcycle: "Motorcycle rides",
  bus: "Bus rides",
  rail: "Train rides",
  tram: "Tram rides",
  boat: "Ferries & boats",
  flight: "Flights",
};
const PATH_LABELS = {
  auto: "Automatic",
  recorded: "As recorded",
  straight: "Straight line",
  arc: "Curved arc",
};
/** Every vehicle for a leg, by the way it travels. */
const groups = () => [
  [t("Cars"), ["car", ...CARS]],
  [t("Two wheels"), ["motorcycle", "bicycle"]],
  [t("Public transport"), ["coach", "train", "highspeed", "tram"]],
  [t("On the water"), ["ferry", "sailboat"]],
  [t("In the air"), ["airliner", "propeller"]],
  [t("On foot"), ["walker"]],
];
const nameOf = (id) => t(id === "car" ? "My car" : VEHICLES[id].name);

/** Create an element: `node("p", { className: "hint" }, "Text", child)`. */
function node(tag, properties = {}, ...children) {
  const element = document.createElement(tag),
    { data = {}, aria = {}, ...rest } = properties;
  Object.assign(element, rest);
  Object.assign(element.dataset, data);
  for (const [key, value] of Object.entries(aria))
    element.setAttribute(`aria-${key}`, value);
  element.append(...children.filter((child) => child !== null));
  return element;
}
const option = (value, text, selected = false) =>
  node("option", { value, selected, defaultSelected: selected }, text);
const vehicleGroups = (selected) =>
  groups().map(([label, ids]) =>
    node(
      "optgroup",
      { label },
      ...ids.map((id) => option(id, nameOf(id), id === selected)),
    ),
  );

/** A slider with its value beside the label, and a hint. */
function slider({ setting, label, min, max, step, unit, scale, hint, needs }) {
  const id = `transport-${setting}`,
    output = node("output", { htmlFor: id }),
    input = node("input", {
      id,
      type: "range",
      min,
      max,
      step,
      data: { setting, ...(needs ? { needs } : {}) },
      aria: { describedby: `${id}-hint` },
    }),
    show = () => {
      const text = unit(Number(input.value));
      output.textContent = text;
      input.setAttribute("aria-valuetext", text);
    };
  input.addEventListener("input", show);
  return {
    show,
    element: node(
      "div",
      { className: "zoom-control" },
      node(
        "label",
        { htmlFor: id, className: "zoom-label" },
        node("span", {}, label),
        output,
      ),
      input,
      node(
        "div",
        { className: "zoom-scale", aria: { hidden: "true" } },
        node("span", {}, scale[0]),
        node("span", {}, scale[1]),
      ),
      node("p", { className: "hint", id: `${id}-hint` }, hint),
    ),
  };
}
function toggle(setting, label, hint) {
  const id = `transport-${setting}-hint`;
  return [
    node(
      "label",
      { className: "switch-line" },
      node("input", {
        type: "checkbox",
        data: { setting },
        aria: { describedby: id },
      }),
      label,
    ),
    node("p", { className: "hint", id }, hint),
  ];
}
function choice(setting, label, options, needs = null) {
  return node(
    "label",
    {},
    label,
    node(
      "select",
      { data: { setting, ...(needs ? { needs } : {}) } },
      ...options.map(([value, text]) => option(value, text)),
    ),
  );
}

/** Draw a vehicle, nose to the right, as large as its canvas allows. */
function drawPicture(canvas, id, paint) {
  const density = Math.min(3, globalThis.devicePixelRatio || 1),
    width = 60,
    height = 36;
  canvas.width = width * density;
  canvas.height = height * density;
  const size = transportSize(id, 100, 0),
    length =
      100 *
      Math.min(
        (canvas.width * 0.92) / size.length,
        (canvas.height * 0.88) / size.width,
      );
  drawTransport(
    canvas.getContext("2d"),
    canvas.width / 2,
    canvas.height / 2,
    0,
    id,
    paint,
    length,
    { frame: 0 },
  );
}

export function transportPanel(editor) {
  const host = document.querySelector("#transportSettings"),
    percent = (value) => t("{n} %", { n: number(value) }),
    modes = Object.entries(MODE_VEHICLES).map(
      ([mode, { setting, choices }]) => ({
        mode,
        element: choice(
          setting,
          t(MODE_LABELS[mode]),
          [...choices, "car"].map((id) => [id, nameOf(id)]),
          "autoTransport",
        ),
      }),
    ),
    recorded = node("div", { className: "travel-modes" }),
    others = node("div", { className: "travel-modes" }),
    otherModes = node(
      "details",
      { className: "travel-more" },
      node("summary", {}, t("Other ways to travel")),
      others,
    ),
    sliders = [
      slider({
        setting: "vehicleSize",
        label: t("Vehicle size"),
        min: 60,
        max: 180,
        step: 5,
        unit: percent,
        scale: [t("Smaller"), t("Larger")],
        hint: t(
          "Applies to every vehicle. Trains, ferries and aircraft stay larger than the car.",
        ),
      }),
      slider({
        setting: "flightCurve",
        label: t("Curve of the arc"),
        min: 0,
        max: 100,
        step: 5,
        unit: (value) => (value ? percent(value) : t("Straight")),
        scale: [t("Straight"), t("Wide arc")],
        hint: t("How far a flight bends away from the direct line."),
        needs: "flightPath=arc",
      }),
      slider({
        setting: "routeWidth",
        label: t("Line width"),
        min: 50,
        max: 250,
        step: 10,
        unit: percent,
        scale: [t("Fine"), t("Bold")],
        hint: t(
          "Roads are a solid line, walks are dotted, railways have sleepers, and ferries and flights are dashed.",
        ),
      }),
    ],
    [size, curve, width] = sliders.map(({ element }) => element);
  host.className = "travel-settings";
  host.append(
    node("h3", {}, t("Along the way")),
    ...toggle(
      "autoTransport",
      t("Use what the recording says"),
      t(
        "Trains, ferries, flights, walks and rides get their own vehicle. Without it, your car makes the whole journey. Single legs can be changed under each day.",
      ),
    ),
    recorded,
    otherModes,
    choice("vehicleChange", t("Changing vehicles"), [
      ["swap", t("One grows out of the other")],
      ["fade", t("Crossfade")],
      ["cut", t("Instantly")],
    ]),
    size,
    node("h3", {}, t("Flights")),
    choice("flightPath", t("Flight path"), [
      ["arc", t("Curved arc")],
      ["straight", t("Straight line")],
      ["recorded", t("As recorded")],
    ]),
    curve,
    ...toggle(
      "flightLift",
      t("Aircraft lifts off the map"),
      t("It grows a little in the air and casts a soft shadow."),
    ),
    node("h3", {}, t("Route line")),
    width,
  );

  /** The modes of this journey first, the others tucked away. */
  function sortModes(project) {
    const used = project ? getFilmPlan(project).recordedModes : [],
      order = used.join();
    if (host.dataset.modes === order) return;
    host.dataset.modes = order;
    const active = document.activeElement;
    recorded.replaceChildren(
      ...modes.filter(({ mode }) => used.includes(mode)).map((m) => m.element),
    );
    others.replaceChildren(
      ...modes.filter(({ mode }) => !used.includes(mode)).map((m) => m.element),
    );
    otherModes.hidden = !others.children.length;
    if (host.contains(active)) active.focus();
  }

  /** Legs whose details are open, by day and start. */
  const open = new Set(),
    key = (day, leg) => `${day.date}|${leg.start}`;

  function show(leg) {
    const project = editor.project(),
      plan = getFilmPlan(project),
      from = Date.parse(leg.start),
      // A little way into the leg, where its vehicle is on the road.
      moment = momentInFilm(
        plan,
        localTime(from + (Date.parse(leg.end) - from) * 0.35, leg.start),
      );
    if (moment !== null) editor.seek(storyTime(plan, moment));
  }

  function title(leg) {
    if (leg.around) return t("Around {place}", { place: leg.around });
    if (leg.from && leg.to)
      return t("{from} to {to}", { from: leg.from, to: leg.to });
    if (leg.from) return t("From {place}", { place: leg.from });
    if (leg.to) return t("To {place}", { place: leg.to });
    return leg.towards
      ? t("On the way to {place}", { place: leg.towards })
      : t("On the way");
  }
  function span(leg, day) {
    const point = (time) =>
      time.slice(0, 10) === day.date
        ? time.slice(11, 16)
        : t("{date}, {time}", {
            date: editor.dayFormat(time.slice(0, 10), {
              day: "numeric",
              month: "short",
            }),
            time: time.slice(11, 16),
          });
    return t("{start} – {end}", {
      start: point(leg.start),
      end: point(leg.end),
    });
  }

  function legRow(leg, day, index, act) {
    const { settings } = editor.project(),
      chosen = leg.vehicle === "auto" ? leg.automatic : leg.vehicle,
      shown = chosen === "car" ? settings.vehicle : chosen,
      heading = `leg-${index}-title`,
      canvas = node("canvas", { aria: { hidden: "true" } }),
      vehicle = node(
        "select",
        { data: { leg: "vehicle" }, aria: { describedby: heading } },
        option(
          "auto",
          t("Automatic ({vehicle})", { vehicle: nameOf(leg.automatic) }),
          leg.vehicle === "auto",
        ),
        ...vehicleGroups(leg.vehicle),
      ),
      path = node(
        "select",
        { data: { leg: "path" }, aria: { describedby: heading } },
        ...SECTION_PATHS.map((id) =>
          option(id, t(PATH_LABELS[id]), id === leg.path),
        ),
      ),
      from = Date.parse(leg.start),
      time = node("input", {
        type: "time",
        data: { leg: "time" },
        value: localTime((from + Date.parse(leg.end)) / 2, leg.start).slice(
          11,
          16,
        ),
      }),
      next = node(
        "select",
        { data: { leg: "next" } },
        ...vehicleGroups(chosen === "ferry" ? "car" : "ferry"),
      ),
      details = node(
        "details",
        { className: "leg-more", open: open.has(key(day, leg)) },
        node("summary", {}, t("Line, or a change on the way")),
        node("label", {}, t("Line on the map"), path),
        node(
          "fieldset",
          { className: "leg-split" },
          node("legend", {}, t("Change vehicle on the way")),
          node("label", {}, t("At"), time),
          node("label", {}, t("New vehicle"), next),
          node(
            "button",
            {
              type: "button",
              className: "soft",
              onclick: () => {
                const at = timeWithin(leg, time.value);
                if (!at)
                  return editor.toast(
                    t("Choose a time between {start} and {end}.", {
                      start: leg.start.slice(11, 16),
                      end: leg.end.slice(11, 16),
                    }),
                  );
                act(
                  (project) => changeVehicleAt(project, leg, at, next.value),
                  at,
                );
              },
            },
            t("Change here"),
          ),
        ),
        leg.edited
          ? node(
              "button",
              {
                type: "button",
                className: "quiet",
                onclick: () =>
                  act(
                    (project) =>
                      setLeg(project, leg, { vehicle: "auto", path: "auto" }),
                    leg.start,
                  ),
              },
              t("Use the recording for this leg"),
            )
          : null,
      );
    details.ontoggle = () =>
      open[details.open ? "add" : "delete"](key(day, leg));
    vehicle.onchange = () =>
      act(
        (project) => setLeg(project, leg, { vehicle: vehicle.value }),
        leg.start,
      );
    path.onchange = () =>
      act(
        (project) => setLeg(project, leg, { path: path.value }),
        leg.start,
        "path",
      );
    drawPicture(canvas, shown, settings.paint);
    return node(
      "li",
      { className: "leg-row", data: { start: leg.start } },
      node(
        "button",
        {
          type: "button",
          className: "leg-show",
          title: t("Show in the preview"),
          onclick: () => show(leg),
        },
        canvas,
        node(
          "span",
          { id: heading },
          node("strong", {}, title(leg)),
          node(
            "small",
            {},
            t("{span} · {km} km", {
              span: span(leg, day),
              km: number(leg.km, {
                maximumFractionDigits: leg.km < 10 ? 1 : 0,
              }),
            }),
          ),
        ),
      ),
      node("label", { className: "leg-vehicle" }, t("Vehicle"), vehicle),
      details,
    );
  }

  return {
    /** After every change of the journey, its settings or the selection. */
    render() {
      sortModes(editor.project());
      for (const { show: update } of sliders) update();
    },
    /** After the editor of the selected day was drawn into `host`. */
    renderDay(host, day) {
      const project = editor.project(),
        legs = dayLegs(project, day);
      if (!legs.length) return;
      /** Change the journey, then return to the leg that begins at `start`. */
      const act = (change, start, control = "vehicle") => {
        const at = Date.parse(start);
        if (open.has(`${day.date}|${start}`) || control === "path")
          open.add(`${day.date}|${start}`);
        editor.edit(change);
        const now = dayLegs(editor.project(), day),
          leg = now.find((other) => Date.parse(other.end) > at) ?? now.at(-1);
        if (!leg) return;
        show(leg);
        document
          .querySelector(
            `.leg-row[data-start="${CSS.escape(leg.start)}"] [data-leg="${control}"]`,
          )
          ?.focus({ preventScroll: false });
      };
      const heading = "travelled-title";
      host.append(
        node(
          "section",
          { className: "travelled", aria: { labelledby: heading } },
          node("h3", { id: heading }, t("How you travelled")),
          node(
            "p",
            { className: "hint" },
            project.settings.autoTransport
              ? t(
                  "Read from your recording. Correct a vehicle or its line where it is wrong; the recording itself stays as it is.",
                )
              : t(
                  "Your car makes the whole journey, because “Use what the recording says” is off in the garage. A vehicle chosen here still appears.",
                ),
          ),
          node(
            "ol",
            { className: "leg-list" },
            ...legs.map((leg, i) => legRow(leg, day, i, act)),
          ),
          legs.some(({ edited }) => edited) || day.transport?.length
            ? node(
                "button",
                {
                  type: "button",
                  className: "quiet",
                  onclick: () =>
                    act(
                      (changed) => resetTransport(changed, day),
                      legs[0].start,
                    ),
                },
                t("Use the recording for the whole day"),
              )
            : null,
        ),
      );
    },
    /** The journey is being removed from this tab. */
    clear() {
      open.clear();
    },
  };
}
