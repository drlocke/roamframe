/** Looks: a few finished designs for the film, each a set of settings applied at
 * once. A look is only a starting point; everything it sets stays editable. */
import { t } from "./i18n.js";

/** What a look may set: how the film looks and moves. Never the journey itself,
 * nor what the user decided about it: dates, stops, photos and videos, units,
 * language, vehicles. */
export const LOOK_SETTINGS = Object.freeze([
  "style",
  "aspect",
  "resolution",
  "fps",
  "duration",
  "stopZoom",
  "music",
  "volume",
  "routeColor",
  "routeWidth",
  "labelSize",
  "showCaptions",
  "showOdometer",
  "showStats",
  "intro",
  "outro",
  "showOpening",
  "openingSeconds",
  "dayCards",
  "textStyle",
  "textMotion",
  "statsMotion",
  "recapSeconds",
  "filmStart",
  "filmEnd",
  "photoSeconds",
  "mediaStyle",
  "mediaMotion",
  "mediaTransition",
  "mediaBetween",
  "mediaTransitionSeconds",
  "mediaText",
]);
/** The short silent insert between photos and videos, which keeps the chosen
 * map. The other looks say only what they do differently. */
const quick = {
  aspect: "portrait",
  resolution: 1080,
  fps: 30,
  duration: 8,
  stopZoom: 11.5,
  music: "none",
  volume: 0,
  routeColor: "#dc3545",
  routeWidth: 100,
  labelSize: 125,
  showCaptions: false,
  showOdometer: false,
  showStats: true,
  intro: true,
  outro: true,
  showOpening: false,
  openingSeconds: 1.8,
  dayCards: "none",
  textStyle: "editorial",
  textMotion: "rise",
  statsMotion: "count",
  recapSeconds: 0,
  filmStart: "none",
  filmEnd: "none",
  photoSeconds: 1.6,
  mediaStyle: "full",
  mediaMotion: "gentle",
  mediaTransition: "pin",
  mediaBetween: "fade",
  mediaTransitionSeconds: 0.5,
  mediaText: "place",
};
const look = (id, name, settings) =>
  Object.freeze({
    id,
    name,
    settings: Object.freeze({ ...quick, ...settings }),
  });
/** `name` is the text on the look's button in index.html. */
export const LOOKS = Object.freeze([
  look("quick", "Quick insert", {}),
  look("photos", "Photo story", {
    style: "road-clean",
    duration: 15,
    showOpening: true,
    openingSeconds: 2,
    photoSeconds: 2,
    mediaTransitionSeconds: 0.6,
    recapSeconds: 0.5,
  }),
  look("cinematic", "Cinematic", {
    style: "satellite-clean",
    duration: 30,
    routeColor: "#ff5630",
    routeWidth: 130,
    labelSize: 150,
    showOpening: true,
    openingSeconds: 2.8,
    textStyle: "minimal",
    textMotion: "fade",
    statsMotion: "fade",
    recapSeconds: 1.5,
    filmStart: "black",
    filmEnd: "black",
    photoSeconds: 2.6,
    mediaTransition: "fade",
    mediaTransitionSeconds: 0.9,
    mediaText: "none",
  }),
  look("days", "Day by day", {
    style: "road-clean",
    duration: 30,
    showOdometer: true,
    showOpening: true,
    openingSeconds: 2,
    dayCards: "day",
    recapSeconds: 1,
    photoSeconds: 2,
    mediaStyle: "polaroid",
    mediaTransition: "fade",
    mediaText: "place-date",
  }),
  look("bold", "Bold", {
    style: "road-clean",
    duration: 10,
    routeColor: "#ff4326",
    routeWidth: 160,
    labelSize: 150,
    showOpening: true,
    openingSeconds: 1.6,
    dayCards: "day",
    textStyle: "bold",
    mediaTransition: "push",
    mediaBetween: "push",
    mediaTransitionSeconds: 0.4,
    photoSeconds: 1.4,
  }),
  look("night", "Night drive", {
    style: "night",
    duration: 15,
    routeColor: "#ffb03b",
    routeWidth: 120,
    showOpening: true,
    openingSeconds: 2.2,
    textStyle: "minimal",
    filmStart: "black",
    filmEnd: "black",
    recapSeconds: 0.5,
    photoSeconds: 2,
    mediaTransition: "blur",
    mediaBetween: "blur",
    mediaTransitionSeconds: 0.7,
  }),
]);
/** The look whose settings these are, untouched; null for a mix of one's own. */
export const matchingLook = (settings) =>
  LOOKS.find((look) =>
    Object.entries(look.settings).every(
      ([key, value]) => settings[key] === value,
    ),
  ) ?? null;

/** The row of looks in the film settings, one button each. */
export function looksPanel(editor) {
  const buttons = [...document.querySelectorAll("[data-look]")],
    status = document.querySelector("#lookStatus");
  for (const button of buttons)
    button.onclick = () => {
      const look = LOOKS.find(({ id }) => id === button.dataset.look);
      if (!editor.project()) {
        editor.toast(t("Import a journey first."));
        return;
      }
      editor.edit((project) => Object.assign(project.settings, look.settings));
      editor.toast(
        t("“{name}” applied. Undo brings your settings back.", {
          name: t(look.name),
        }),
      );
    };
  const show = () => {
    const current = editor.project() ? matchingLook(editor.settings()) : null;
    for (const button of buttons)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.look === current?.id),
      );
    status.textContent = !editor.project()
      ? t("A look sets many film settings at once. You can change all of them.")
      : current
        ? t("Your film uses “{name}”. Every setting can still be changed.", {
            name: t(current.name),
          })
        : t("Your film is a mix of your own. A look replaces these settings.");
  };
  return { render: show, renderDay() {}, clear: show };
}
