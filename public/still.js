/** Pictures instead of a film: the route as it looks at the end of the
 * journey, and any single frame of the film. */
import { roadMapView, disposeRoadMap } from "./road-map.js";
import { endingCamera, prepareFilm } from "./film-plan.js";
import { filmState, prepareStory } from "./film-story.js";
import { creditLines, isSatelliteStyle, mapCredits } from "./map-provider.js";
import { ROAD_FILL_CREDIT } from "./road-fill.js";
import { dimensions } from "./video-format.js";
import { t } from "./i18n.js";

/** Pixels of a picture. A print has the shape of photo paper (2:3) and enough
 * detail for about 34 × 23 cm at 300 dpi. */
export function pictureSize(size, aspect) {
  if (size === "story") return { width: 1080, height: 1920 };
  if (size === "square" || aspect === "square")
    return size === "print"
      ? { width: 3600, height: 3600 }
      : { width: 1080, height: 1080 };
  return aspect === "landscape"
    ? { width: 4000, height: 2664 }
    : { width: 2664, height: 4000 };
}
const frameOf = ({ width, height }) =>
  width === height ? "square" : width > height ? "landscape" : "portrait";

/** The journey with everything switched off that belongs to a moving picture.
 * `content` is "recap" (title and numbers), "names" (the route with its places)
 * or "route" (the route alone). */
export function pictureProject(project, size, content) {
  const settings = {
    ...project.settings,
    aspect: frameOf(size),
    // Long enough for the recap to be complete at the end.
    duration: 8,
    outro: true,
    showStats: true,
    intro: false,
    showOdometer: false,
    showCaptions: false,
    showOpening: false,
    dayCards: "none",
    filmStart: "none",
    filmEnd: "none",
    showPhotos: false,
    showVideos: false,
  };
  // Without a title the credit moves to the corner (see `drawCredit`).
  if (content !== "recap") settings.showCredits = false;
  if (content === "route")
    Object.assign(settings, {
      showLabels: false,
      showCountries: false,
      // The film then writes no town names itself, and the ending hides those
      // of the map.
      mapNames: "map",
    });
  return { ...project, settings };
}

/** The credit the map needs, in the corner. The film writes it below its title,
 * which without a title is the middle of the route. */
function drawCredit(canvas, { roadFilled, project: { settings } }) {
  const credit = [
    mapCredits(settings.style),
    roadFilled ? ROAD_FILL_CREDIT : "",
    roadFilled || /OpenStreetMap/.test(mapCredits(settings.style))
      ? "openstreetmap.org/copyright"
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (!credit) return;
  const c = canvas.getContext("2d"),
    { width, height } = canvas,
    unit = Math.min(width, height),
    size = unit * 0.017,
    margin = unit * 0.025,
    dark = settings.style === "night" || isSatelliteStyle(settings.style);
  c.save();
  c.font = `500 ${size}px Arial,sans-serif`;
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.lineJoin = "round";
  c.lineWidth = unit * 0.0025;
  c.strokeStyle = dark ? "rgba(0,0,0,.8)" : "rgba(248,247,239,.95)";
  c.fillStyle = dark ? "#fff" : "#4d6156";
  const rows = creditLines(
    credit,
    (text) => c.measureText(text).width,
    width - margin * 2,
  );
  rows.forEach((row, i) => {
    const y = height - margin - (rows.length - 1 - i) * size * 1.25;
    c.strokeText(row, margin, y);
    c.fillText(row, margin, y);
  });
  c.restore();
}

async function toFile(canvas, format) {
  const type = format === "png" ? "image/png" : "image/jpeg",
    blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.95));
  if (!blob)
    throw new Error(
      t("The picture could not be saved. Try a smaller size or JPEG."),
    );
  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    extension: format === "png" ? "png" : "jpg",
  };
}
/** Draws on a canvas of its own, then gives all of its memory back. */
async function picture({ width, height }, format, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  try {
    await draw(canvas);
    const map = roadMapView(canvas).map?.getCanvas();
    // A graphics card with small limits delivers a smaller map. Enlarging it
    // would look blurred: then the whole picture is made at that size.
    const share = map ? Math.min(map.width / width, map.height / height) : 1;
    if (share < 0.999)
      return picture(
        {
          width: Math.floor((width * share) / 8) * 8,
          height: Math.floor((height * share) / 8) * 8,
        },
        format,
        draw,
      );
    return await toFile(canvas, format);
  } finally {
    disposeRoadMap(canvas);
    canvas.width = canvas.height = 1;
  }
}

/** The whole route in one picture. */
export function routePicture(
  project,
  { size = "story", content = "recap", format = "jpeg", signal } = {},
) {
  const pixels = pictureSize(size, project.settings.aspect),
    still = pictureProject(project, pixels, content),
    plan = prepareStory(still),
    seconds = plan.film.duration;
  return picture(pixels, format, async (canvas) => {
    const { width, height } = canvas,
      state = filmState(plan, seconds, width, height);
    if (content !== "recap") {
      // Without title and numbers the route has the whole picture.
      const { center, zoom } = endingCamera(
        prepareFilm({
          ...still,
          settings: { ...still.settings, showStats: false },
        }),
        width,
        height,
      );
      Object.assign(state, {
        center,
        zoom,
        vehicleZoom: zoom - Math.log2(Math.min(width, height) / 1080),
        statsOpacity: 0,
      });
    }
    await roadMapView(canvas).draw(plan, seconds, {
      signal,
      timeout: 60000,
      stateOverride: state,
    });
    if (content !== "recap" && project.settings.showCredits !== false)
      drawCredit(canvas, plan);
  });
}
/** The film's frame at `seconds`, in full resolution. */
export function framePicture(
  project,
  seconds,
  { format = "jpeg", signal } = {},
) {
  const plan = prepareStory(project);
  return picture(
    dimensions({ ...project.settings, resolution: 1080 }),
    format,
    (canvas) =>
      roadMapView(canvas).draw(plan, seconds, { signal, timeout: 60000 }),
  );
}
