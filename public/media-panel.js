/** Editor controls: photos and videos. See `editor` in app.js for what a panel
 * can use. The panel adds files, shows them where they appear in the film, and
 * edits how; which one belongs where is decided in media-match.js. */
import {
  longestFilm,
  SETTING_RANGES,
  filmDays,
  isStopIncluded,
  limits,
  projectMedia,
} from "./model.js";
import { mediaLibrary } from "./media-library.js";
import { journeyTime, placeMedia } from "./media-match.js";
import { setMediaSource } from "./media-source.js";
import { chapterStart, filmSeconds, getFilmPlan } from "./renderer.js";
import * as filmStory from "./film-story.js";
import { locale, number, t, tn, translateMessage } from "./i18n.js";

/** Instagram cuts a Story into parts of this length. */
const STORY_SECONDS = 60;
/** Places for thumbnails at a stop in the day editor; one row on a phone. The
 * last one says "+3" if there are more. */
const DAY_THUMBS = 5;
/** How long one item is shown, before the film fits them into its length. */
const shownSeconds = (item, settings) =>
  item.kind === "photo"
    ? (item.seconds ?? settings.photoSeconds)
    : Math.min(
        item.seconds ?? settings.videoSeconds,
        Math.max(0.5, (item.duration || Infinity) - item.trim),
      );
const seconds = (value) =>
  t("{n} s", { n: number(value, { maximumFractionDigits: 1 }) });
/** `1:05.2` for a position in a video. */
const clock = (value, digits = 1) => {
  const minutes = Math.floor(value / 60);
  return `${minutes}:${(value - minutes * 60).toFixed(digits).padStart(digits ? 3 + digits : 2, "0")}`;
};
/** The time on the traveller's clock, whatever the zone of this device. */
const localDate = (time, options) =>
  new Date(`${time.slice(0, 19).padEnd(19, ":00")}Z`).toLocaleString(locale(), {
    timeZone: "UTC",
    ...options,
  });
const day = (time) => localDate(time, { day: "numeric", month: "short" }),
  dayAndTime = (time) =>
    localDate(time, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

/** The choices of each setting, in plain words. */
const choices = () => ({
  mediaPlace: {
    stops: t("At the stop where they were taken"),
    moments: t("Where they were taken, also on the road"),
    finale: t("All together before the recap"),
  },
  mediaTime: {
    add: t("Make the film longer"),
    within: t("Keep the film's length"),
  },
  mediaStyle: {
    full: t("Full screen"),
    card: t("Card on the map"),
    polaroid: t("Instant photo"),
  },
  mediaFit: {
    cover: t("Fill the frame"),
    contain: t("Whole picture"),
  },
  mediaMotion: {
    none: t("Still"),
    gentle: t("Gentle drift"),
    lively: t("Livelier drift"),
  },
  mediaTransition: {
    pin: t("Grow out of the place"),
    fade: t("Fade"),
    blur: t("Blur"),
    circle: t("Opening circle"),
    slide: t("Slide up"),
    push: t("Push"),
    wipe: t("Wipe"),
    zoom: t("Zoom"),
    cut: t("Cut"),
  },
  mediaBetween: {
    fade: t("Fade"),
    blur: t("Blur"),
    slide: t("Slide up"),
    push: t("Push"),
    wipe: t("Wipe"),
    zoom: t("Zoom"),
    cut: t("Cut"),
  },
  mediaCamera: {
    hold: t("Stay as it is"),
    closeup: t("Move closer first"),
  },
  mediaText: {
    none: t("No text"),
    place: t("Place"),
    date: t("Date"),
    "place-date": t("Place and date"),
  },
});
/** Why an item is not in the film. */
const reasons = () => ({
  off: t("Left out by you"),
  limit: t("Left out: there are enough others at this place"),
  duplicate: t("Left out: nearly the same as another one"),
  missing: t("The file is not in this browser. Add it again."),
  outside: t("Not on the dates or the route of the film. Choose a place."),
  unknown: t("The file has no date and no place. Choose a place."),
});

export function mediaPanel(editor) {
  const { esc, icon } = editor,
    text = (source, values) => esc(t(source, values)),
    root = document.querySelector("#mediaPanel"),
    tabPanel = document.querySelector("#panel-media"),
    library = mediaLibrary({
      onChange: () => editor.refresh(),
      onFrame: () => editor.repaint(),
    }),
    names = choices(),
    options = (values, first = "") =>
      first +
      Object.entries(values)
        .map(
          ([value, name]) => `<option value="${value}">${esc(name)}</option>`,
        )
        .join(""),
    select = (key, label, more = "") =>
      `<label ${more}>${esc(label)}<select data-setting="${key}">${options(names[key])}</select></label>`,
    slider = (key, label, step, needs = "") => {
      const [low, high] = SETTING_RANGES[key];
      return `<div class="zoom-control"><label class="zoom-label" for="${key}"><span>${esc(label)}</span><output for="${key}"></output></label><input id="${key}" type="range" data-setting="${key}" min="${low}" max="${high}" step="${step}" ${needs && `data-needs="${needs}"`}></div>`;
    };
  setMediaSource(library);

  root.innerHTML = `
    <div class="media-add">
      <button type="button" class="primary full" data-add>${icon("plus")}${text("Add photos & videos")}</button>
      <input id="mediaFiles" type="file" accept="image/*,video/*" multiple hidden>
      <p class="hint" data-intro>${text("Each one finds its place on your route by the time and position in its file. Your files stay in this browser and are never uploaded.")}</p>
      <div class="media-progress" hidden>
        <progress max="1" value="0" aria-label="${text("Reading your files")}"></progress>
        <p><span data-progress></span><button type="button" class="quiet" data-stop>${text("Stop reading")}</button></p>
      </div>
      <div class="media-result" role="status"></div>
    </div>
    <div class="media-views" role="group" aria-label="${text("Photos and videos")}">
      <button type="button" data-view="items" aria-pressed="true">${text("Your pictures")}</button><button type="button" data-view="settings" aria-pressed="false">${text("Settings")}</button>
    </div>
    <p class="media-length" role="status"></p>
    <div data-show="items">
      <div class="media-groups"></div>
      <button type="button" class="quiet full" data-remove-all hidden>${text("Remove all photos and videos")}</button>
    </div>
    <div data-show="settings" hidden>
      <h3>${text("What is shown")}</h3>
      <div class="two-col">
        <label class="switch-line"><input type="checkbox" data-setting="showPhotos">${text("Photos")}</label>
        <label class="switch-line"><input type="checkbox" data-setting="showVideos">${text("Videos")}</label>
      </div>
      ${select("mediaPlace", t("Where they appear"))}
      ${slider("mediaPerStop", t("At most at each stop"), 1)}
      <p class="hint">${text("With more than that, the film picks a mix that covers the whole visit. Ones you choose yourself always stay.")}</p>
      <h3>${text("Length")}</h3>
      ${select("mediaTime", t("Photos and videos"))}
      ${slider("photoSeconds", t("Each photo"), 0.1, "showPhotos")}
      ${slider("videoSeconds", t("Each video, at most"), 0.5, "showVideos")}
      <h3>${text("Look")}</h3>
      <div class="media-look">
        <button type="button" class="look-sample" data-replay aria-label="${text("Play the transition again")}"><span class="look-map"></span><span class="look-picture"><img alt=""></span></button>
        <div>${select("mediaStyle", t("Style"))}${select("mediaFit", t("Picture"))}</div>
      </div>
      ${select("mediaMotion", t("Movement within a photo"))}
      <h3>${text("Transitions")}</h3>
      ${select("mediaTransition", t("Appear"))}
      ${select("mediaBetween", t("From one to the next"))}
      ${slider("mediaTransitionSeconds", t("Duration"), 0.1)}
      <h3>${text("Map and text")}</h3>
      <div class="two-col">${select("mediaCamera", t("Camera"))}${select("mediaText", t("Text"))}</div>
      <p class="hint">${text("A caption you write for a single photo or video replaces this text.")}</p>
    </div>`;
  const $ = (selector) => root.querySelector(selector),
    input = $("#mediaFiles"),
    groupsHost = $(".media-groups"),
    result = $(".media-result");

  // ------------------------------------------------------------ what is where
  let placed = null;
  /** Where everything belongs now; worked out once for all that asks in one go. */
  function placements() {
    if (!placed) {
      placed = placeMedia(editor.project());
      queueMicrotask(() => (placed = null));
    }
    return placed;
  }
  /** An edit that knows what it replaces is out of date. */
  const edit = (change) =>
    editor.edit((project) => {
      change(project);
      placed = null;
    });
  const media = () => (editor.project() ? projectMedia(editor.project()) : []);
  function editItem(id, change) {
    edit((project) => {
      project.media = projectMedia(project).map((item) =>
        item.id === id ? { ...item, ...change } : item,
      );
    });
  }
  const removeItems = (ids) =>
    edit((project) => {
      const gone = new Set(ids);
      project.media = project.media.filter((item) => !gone.has(item.id));
    });
  /** Where an item would be with other fields, before they are saved. */
  const tryItem = (item, change) => {
    const project = editor.project(),
      candidate = { ...item, ...change };
    return placeMedia({
      ...project,
      media: projectMedia(project).map((m) =>
        m.id === item.id ? candidate : m,
      ),
    }).find((entry) => entry.item === candidate);
  };
  const stopById = (id) => {
    for (const d of editor.project().days)
      for (const stop of d.stops) if (stop.id === id) return stop;
    return null;
  };
  function placeName(place) {
    if (place.kind === "opening") return t("At the opening");
    if (place.kind === "finale") return t("Before the recap");
    if (place.kind === "stop") return stopById(place.stop)?.name ?? t("Stop");
    return t("On the road");
  }
  const describe = (item) => {
    const values = {
      name: item.name,
      date: item.takenAt ? dayAndTime(item.takenAt) : "",
    };
    return item.kind === "photo"
      ? item.takenAt
        ? t("Photo of {date}, {name}", values)
        : t("Photo {name}", values)
      : item.takenAt
        ? t("Video of {date}, {name}", values)
        : t("Video {name}", values);
  };

  // ------------------------------------------------------------- adding files
  let reading = null;
  async function addFiles(files) {
    const project = editor.project();
    if (!files.length || reading) return;
    if (!project) {
      editor.toast(t("Import a journey first. Photos find their place on it."));
      return;
    }
    const controller = (reading = new AbortController());
    result.replaceChildren();
    showProgress({ done: 0, total: files.length, name: "" });
    try {
      const added = await library.add(files, {
        media: media(),
        days: project.days,
        signal: controller.signal,
        onProgress: showProgress,
      });
      // The session was cleared meanwhile: its files went with it.
      if (reading !== controller) {
        tidy();
        return;
      }
      const { items, reconnected } = added;
      if (items.length || reconnected.length) {
        const changes = new Map(
          reconnected.map(({ id, changes }) => [id, changes]),
        );
        edit((p) => {
          p.media = [
            ...projectMedia(p).map((item) => ({
              ...item,
              ...changes.get(item.id),
            })),
            ...items,
          ];
        });
        showView("items");
      }
      showResult(added);
    } catch (error) {
      editor.error(error);
    } finally {
      if (reading === controller) reading = null;
      showProgress(null);
    }
  }
  function showProgress(state) {
    $(".media-progress").hidden = !state;
    $("[data-add]").disabled = !!state || !editor.project();
    if (!state) return;
    $("progress").value = state.done / state.total;
    $("[data-progress]").textContent = t("Reading {n} of {total}…", {
      n: number(Math.min(state.done + 1, state.total)),
      total: number(state.total),
    });
  }
  function showResult({ items, reconnected, duplicates, failed, temporary }) {
    const ids = new Set(items.map((item) => item.id)),
      mine = placements().filter(({ item }) => ids.has(item.id)),
      photos = items.filter((item) => item.kind === "photo").length,
      videos = items.length - photos,
      count = (test) => mine.filter(test).length,
      where = new Set(
        mine
          .filter(({ place }) => place?.kind === "stop")
          .map(({ place }) => place.stop),
      ).size,
      line = (n, one, many) => n && tn(n, one, many),
      lines = [
        line(
          count(({ place }) => place),
          "{n} found its place",
          "{n} found their place",
        ),
        line(where, "They appear at {n} stop", "They appear at {n} stops"),
        line(
          count(({ reason }) => reason === "limit" || reason === "duplicate"),
          "{n} is left out for now: similar, or enough others there",
          "{n} are left out for now: similar, or enough others there",
        ),
        line(
          count(({ reason }) => reason === "outside"),
          "{n} is outside your dates or route",
          "{n} are outside your dates or route",
        ),
        line(
          count(({ reason }) => reason === "unknown"),
          "{n} has no date or place",
          "{n} have no date or place",
        ),
        line(
          reconnected.length,
          "{n} is back in its place",
          "{n} are back in their places",
        ),
        line(duplicates, "{n} was already here", "{n} were already here"),
        line(
          library.persistent() ? temporary : 0,
          "{n} is too large to keep: it works until you close or reload this tab",
          "{n} are too large to keep: they work until you close or reload this tab",
        ),
      ].filter(Boolean),
      heading = [
        photos && tn(photos, "{n} photo added", "{n} photos added"),
        videos && tn(videos, "{n} video added", "{n} videos added"),
      ].filter(Boolean);
    result.innerHTML = `<div class="${failed.length && !items.length && !reconnected.length ? "warning" : "success"}">
      <button type="button" class="icon-button" data-dismiss aria-label="${text("Close this message")}">${icon("close")}</button>
      ${heading.length ? `<strong>${esc(heading.join(" · "))}</strong>` : ""}
      ${library.persistent() ? "" : `<p>${text("This browser window cannot keep files, perhaps because it is private. Your pictures work until you close or reload this tab.")}</p>`}
      ${lines.length ? `<ul>${lines.map((said) => `<li>${esc(said)}</li>`).join("")}</ul>` : ""}
      ${failed.length ? `<details ${failed.length <= 3 || !items.length ? "open" : ""}><summary>${esc(tn(failed.length, "{n} file could not be added", "{n} files could not be added"))}</summary><ul>${failed.map(({ name, reason }) => `<li><b>${esc(name)}</b> ${esc(translateMessage(reason))}</li>`).join("")}</ul></details>` : ""}
    </div>`;
    result.querySelector("[data-dismiss]").onclick = () =>
      result.replaceChildren();
  }
  $("[data-add]").onclick = () => input.click();
  $("[data-stop]").onclick = () => reading?.abort();
  input.onchange = () => {
    const files = [...input.files];
    // The same files can be chosen again, for example after removing them.
    input.value = "";
    void addFiles(files);
  };
  let dragging = 0;
  const holdsFiles = (event) =>
    [...(event.dataTransfer?.types ?? [])].includes("Files");
  for (const [type, change] of [
    ["dragenter", 1],
    ["dragover", 0],
    ["dragleave", -1],
    ["drop", -Infinity],
  ])
    tabPanel.addEventListener(type, (event) => {
      if (!holdsFiles(event)) return;
      event.preventDefault();
      dragging = Math.max(0, dragging + change);
      tabPanel.classList.toggle("media-drop", dragging > 0);
      if (type === "drop") void addFiles([...event.dataTransfer.files]);
    });

  // ----------------------------------------------------------------- the list
  const tiles = new Map();
  let structure = "";
  function tile(id) {
    let element = tiles.get(id);
    if (!element) {
      element = document.createElement("li");
      element.className = "media-tile";
      element.innerHTML = `<button type="button" class="media-toggle"><img alt="" loading="lazy" decoding="async"><span class="media-mark" aria-hidden="true">${icon("check")}</span><span class="media-name" aria-hidden="true"></span><span class="media-badge" aria-hidden="true"></span></button><button type="button" class="media-edit">${icon("edit")}</button>`;
      element.querySelector(".media-toggle").onclick = () => toggle(id);
      element.querySelector(".media-edit").onclick = () => dialog.open(id);
      tiles.set(id, element);
    }
    return element;
  }
  function updateTile({ item, included, reason }) {
    const element = tile(item.id),
      [toggleButton, editButton] = element.children,
      image = toggleButton.firstElementChild,
      address = library.thumb(item.id),
      name = describe(item);
    if (image.getAttribute("src") !== address) {
      if (address) image.src = address;
      else image.removeAttribute("src");
    }
    element.classList.toggle("in-film", included);
    element.classList.toggle("no-file", !library.has(item.id));
    toggleButton.setAttribute("aria-pressed", included);
    toggleButton.setAttribute(
      "aria-label",
      item.kind === "video"
        ? `${name}, ${clock(item.duration, 0)}`
        : item.uncertain
          ? t("{name}, date uncertain", { name })
          : name,
    );
    toggleButton.title = included
      ? t("In the film")
      : (reasons()[reason] ?? t("Not in the film"));
    editButton.setAttribute("aria-label", t("Edit: {name}", { name }));
    toggleButton.querySelector(".media-name").textContent = address
      ? ""
      : item.name;
    const badge = toggleButton.querySelector(".media-badge");
    badge.textContent =
      item.kind === "video"
        ? clock(item.duration, 0)
        : item.uncertain
          ? "?"
          : "";
    badge.hidden = !badge.textContent;
  }
  /** One tap takes a picture out of the film or into it. Back in, the automatic
   * choice is used again where it agrees. */
  function toggle(id) {
    const entry = placements().find(({ item }) => item.id === id),
      { item } = entry;
    if (entry.reason === "missing") {
      input.click();
      return;
    }
    if (!entry.place) {
      dialog.open(id);
      return;
    }
    if (entry.reason === "kind-off") {
      editor.toast(
        item.kind === "photo"
          ? t("Photos are switched off in the settings.")
          : t("Videos are switched off in the settings."),
      );
      return;
    }
    editItem(id, {
      use: entry.included
        ? false
        : tryItem(item, { use: null }).included
          ? null
          : true,
    });
  }
  /** The items in film order, split where the place changes. */
  function grouped() {
    const groups = [],
      extra = new Map(
        ["missing", "outside", "unknown"].map((key) => [key, []]),
      );
    for (const entry of placements()) {
      const { place, item } = entry;
      if (!library.has(item.id)) extra.get("missing").push(entry);
      else if (!place)
        extra
          .get(
            (item.takenAt && !item.uncertain) ||
              item.lat !== null ||
              item.place.kind !== "auto"
              ? "outside"
              : "unknown",
          )
          .push(entry);
      else {
        const key = `${place.kind} ${place.stop ?? place.time ?? ""}`;
        if (groups.at(-1)?.key !== key)
          groups.push({ key, place, entries: [] });
        groups.at(-1).entries.push(entry);
      }
    }
    for (const [key, entries] of extra)
      if (entries.length) groups.push({ key, entries });
    return groups;
  }
  function groupText({ key, place, entries }) {
    if (key === "missing")
      return [
        t("Files not in this browser"),
        t("Add the same files again and they return to their places."),
        t("Find the files"),
      ];
    if (key === "outside")
      return [
        t("Outside the film"),
        t(
          "Taken on other dates or away from the route. Tap one to choose a place for it.",
        ),
        t("Remove these"),
      ];
    if (key === "unknown")
      return [
        t("Without date and place"),
        t("Tap one to choose where it appears."),
        t("Remove these"),
      ];
    const included = entries.filter((entry) => entry.included).length,
      when =
        place.kind === "stop"
          ? day(place.date)
          : place.kind === "moment"
            ? dayAndTime(place.time)
            : "",
      count = t("{n} of {total} in the film", {
        n: number(included),
        total: number(entries.length),
      });
    return [
      placeName(place),
      when ? `${when} · ${count}` : count,
      included === entries.length ? t("Use none") : t("Use all"),
    ];
  }
  function groupAction(group) {
    const ids = group.entries.map(({ item }) => item.id);
    if (group.key === "missing") input.click();
    else if (!group.place) {
      removeItems(ids);
      editor.toast(t("Removed. Undo brings them back."));
    } else {
      const all = group.entries.every((entry) => entry.included),
        chosen = new Set(ids);
      edit((project) => {
        project.media = project.media.map((item) =>
          chosen.has(item.id) ? { ...item, use: !all } : item,
        );
      });
    }
  }
  function renderList() {
    const groups = grouped(),
      next = groups
        .map(
          ({ key, entries }) =>
            `${key}:${entries.map(({ item }) => item.id).join()}`,
        )
        .join("|");
    for (const group of groups) group.entries.forEach(updateTile);
    if (next !== structure) {
      structure = next;
      const focused = root.contains(document.activeElement)
          ? document.activeElement
          : null,
        used = new Set(groups.flatMap((g) => g.entries.map((e) => e.item.id)));
      for (const id of tiles.keys()) if (!used.has(id)) tiles.delete(id);
      groupsHost.replaceChildren(
        ...groups.map((group) => {
          const section = document.createElement("section");
          section.className = "media-group";
          section.innerHTML = `<div class="media-group-top"><div><h4></h4><p class="hint"></p></div><button type="button" class="quiet"></button></div><ul></ul>`;
          section
            .querySelector("ul")
            .append(...group.entries.map(({ item }) => tile(item.id)));
          return section;
        }),
      );
      // Moving a button takes the focus away from it.
      if (focused?.isConnected) focused.focus({ preventScroll: true });
    }
    groups.forEach((group, i) => {
      const section = groupsHost.children[i],
        [title, hint, action] = groupText(group),
        button = section.querySelector(".media-group-top button");
      section.querySelector("h4").textContent = title;
      section.querySelector(".hint").textContent = hint;
      button.textContent = action;
      button.setAttribute("aria-label", `${action}: ${title}`);
      button.onclick = () => groupAction(group);
      section.classList.toggle("aside", !group.place);
    });
    $("[data-remove-all]").hidden = groups.length === 0;
    if (!groups.length)
      groupsHost.innerHTML = `<div class="blank-state">${icon("photo", "blank-icon")}<p>${text("Show what it was like.")}</p><small>${text("Your pictures appear here, sorted by the places of your trip.")}</small></div>`;
  }
  $("[data-remove-all]").onclick = async () => {
    if (
      await editor.confirm(
        t("Remove all photos and videos?"),
        t(
          "They disappear from this film and this browser. The originals on your device stay as they are.",
        ),
      )
    )
      removeItems(media().map((item) => item.id));
  };

  /** An honest word about the length of the film with these pictures. */
  function lengthHint() {
    const project = editor.project(),
      { settings } = project,
      shown = placements().filter((entry) => entry.included);
    if (!shown.length) return ["", false];
    const need = shown.reduce(
        (sum, { item }) => sum + shownSeconds(item, settings),
        0,
      ),
      length = filmSeconds(project);
    if (settings.mediaTime === "within" && need > settings.duration * 0.6)
      return [
        t(
          "Your pictures ask for about {need}, but the film has {length} in all, so each is shown more briefly. Let them make the film longer, or use fewer.",
          { need: seconds(Math.round(need)), length: seconds(length) },
        ),
        true,
      ];
    if (
      settings.mediaTime === "add" &&
      settings.duration + need > longestFilm(settings)
    )
      return [
        t(
          "With all these pictures the film would take about {need}. A film can have up to {limit}: use fewer at each stop, or show them more briefly.",
          {
            need: seconds(Math.round(settings.duration + need)),
            limit: seconds(longestFilm(settings)),
          },
        ),
        true,
      ];
    if (length > STORY_SECONDS)
      return [
        t(
          "The film is {length} long. Instagram splits Stories after {limit}.",
          {
            length: seconds(Math.round(length)),
            limit: seconds(STORY_SECONDS),
          },
        ),
        false,
      ];
    return [
      tn(
        shown.length,
        "The film is {length} long with {n} picture.",
        "The film is {length} long with {n} pictures.",
        { length: seconds(length) },
      ),
      false,
    ];
  }

  // ----------------------------------------------------------------- settings
  function showView(view) {
    for (const button of root.querySelectorAll("[data-view]"))
      button.setAttribute("aria-pressed", button.dataset.view === view);
    for (const part of root.querySelectorAll("[data-show]"))
      part.hidden = part.dataset.show !== view;
  }
  for (const button of root.querySelectorAll("[data-view]"))
    button.onclick = () => showView(button.dataset.view);
  const outputs = [...root.querySelectorAll("output")].map((output) => [
    output,
    $(`#${output.htmlFor}`),
  ]);
  function updateOutputs() {
    for (const [output, range] of outputs)
      output.textContent =
        range.id === "mediaPerStop"
          ? number(range.value)
          : seconds(Number(range.value));
  }
  for (const [, range] of outputs)
    range.addEventListener("input", updateOutputs);
  const sample = $(".look-sample");
  let sampled = "";
  function replay() {
    sample.classList.remove("play");
    // Reading the layout restarts the animation.
    void sample.offsetWidth;
    sample.classList.add("play");
  }
  sample.onclick = replay;
  function updateSample() {
    const settings = editor.settings(),
      first =
        placements().find((entry) => entry.included) ??
        placements().find(({ item }) => library.has(item.id)),
      address = first ? library.thumb(first.item.id) : "",
      image = sample.querySelector("img");
    if (address) image.src = address;
    else image.removeAttribute("src");
    Object.assign(sample.dataset, {
      style: settings.mediaStyle,
      fit: settings.mediaFit,
      transition: settings.mediaTransition,
      aspect: settings.aspect,
    });
    sample.style.setProperty(
      "--duration",
      `${settings.mediaTransition === "cut" ? 0 : settings.mediaTransitionSeconds}s`,
    );
    const key = `${settings.mediaTransition} ${settings.mediaTransitionSeconds}`;
    if (sampled && sampled !== key) replay();
    sampled = key;
  }

  const dialog = itemDialog({
    editor,
    library,
    names,
    options,
    placements,
    tryItem,
    placeName,
    describe,
    save: editItem,
    remove(id) {
      removeItems([id]);
      editor.toast(t("Removed. Undo brings it back."));
    },
  });

  // ------------------------------------------------------------------ keeping
  let sweeping = 0,
    asked = "";
  /** Deletes files that neither the journey nor an undo step needs. */
  function tidy() {
    const project = editor.project(),
      needed = project ? [project, ...editor.history()] : [];
    void library
      .keep(needed.flatMap(projectMedia).map((item) => item.id))
      .catch(() => {});
  }
  function sweep() {
    clearTimeout(sweeping);
    sweeping = setTimeout(() => {
      if (editor.project() && !reading) tidy();
    }, 1500);
  }
  library.ready.then(() => {
    if (media().length) editor.refresh();
  });

  return {
    render() {
      const project = editor.project();
      $("[data-add]").disabled = !project || !!reading;
      $(".media-views").hidden = !project;
      if (!project) {
        structure = "";
        tiles.clear();
        groupsHost.replaceChildren();
        $("[data-remove-all]").hidden = true;
        $(".media-length").hidden = true;
        showView("items");
        return;
      }
      $("[data-intro]").hidden = media().length > 0;
      renderList();
      const [hint, warning] = lengthHint();
      $(".media-length").textContent = hint;
      $(".media-length").hidden = !hint;
      $(".media-length").classList.toggle("warning", warning);
      $(".media-length").classList.toggle("hint", !warning);
      updateOutputs();
      updateSample();
      sweep();
      const missing = media()
        .filter((item) => !library.has(item.id))
        .map((item) => item.id);
      if (missing.length && missing.join() !== asked) {
        asked = missing.join();
        void library.adopt(missing).catch(() => {});
      }
    },
    renderDay(host, { date, stops }) {
      // The first of the two in every redraw.
      placed = null;
      const here = placements().filter(
          ({ place, item }) => place?.date === date && library.has(item.id),
        ),
        rows = host.querySelectorAll(".stop-row"),
        strip = (entries) => {
          const list = document.createElement("div"),
            fits =
              entries.length > DAY_THUMBS ? DAY_THUMBS - 1 : entries.length;
          list.className = "day-media";
          for (const { item, included } of entries.slice(0, fits)) {
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.media = item.id;
            button.className = included ? "" : "left-out";
            button.setAttribute(
              "aria-label",
              t("Edit: {name}", { name: describe(item) }),
            );
            button.innerHTML = `<img alt="" src="${library.thumb(item.id)}">`;
            button.onclick = () => dialog.open(item.id);
            list.append(button);
          }
          if (entries.length > fits) {
            const more = document.createElement("button");
            more.type = "button";
            more.className = "more";
            more.textContent = `+${number(entries.length - fits)}`;
            more.setAttribute("aria-label", t("Show all photos and videos"));
            more.onclick = () => {
              document.querySelector("#tab-media").click();
              showView("items");
              tiles
                .get(entries[fits].item.id)
                ?.scrollIntoView({ block: "center" });
            };
            list.append(more);
          }
          return list;
        };
      stops.forEach((stop, i) => {
        const entries = here.filter(({ place }) => place.stop === stop.id);
        if (entries.length) rows[i]?.append(strip(entries));
      });
      const onTheRoad = here.filter(({ place }) => place.kind === "moment");
      if (!onTheRoad.length) return;
      const part = document.createElement("div");
      part.className = "day-road";
      part.innerHTML = `<strong>${text("On the road")}</strong>`;
      part.append(strip(onTheRoad));
      host.querySelector(".stop-list")?.after(part);
    },
    clear() {
      reading?.abort();
      reading = null;
      showProgress(null);
      result.replaceChildren();
      dialog.close();
      asked = "";
      clearTimeout(sweeping);
      void library.clear().catch(() => {});
    },
  };
}

/** The editor of a single photo or video. Nothing changes before it is saved,
 * so everything done here is one step to undo. */
function itemDialog({
  editor,
  library,
  names,
  options,
  placements,
  tryItem,
  placeName,
  describe,
  save,
  remove,
}) {
  const { esc, icon } = editor,
    text = (source, values) => esc(t(source, values)),
    asFilm = (key) =>
      `<option value="">${text("Default")}</option>${options(names[key])}`,
    node = document.createElement("dialog");
  node.id = "mediaDialog";
  node.setAttribute("aria-labelledby", "mediaDialogTitle");
  node.innerHTML = `
    <form method="dialog">
      <div class="dialog-top">
        <h2 id="mediaDialogTitle" tabindex="-1"></h2>
        <div class="media-steps">
          <button type="button" class="icon-button" data-step="-1" aria-label="${text("Previous picture")}">${icon("chevron", "icon flip")}</button>
          <button type="button" class="icon-button" data-step="1" aria-label="${text("Next picture")}">${icon("chevron")}</button>
          <button type="button" class="icon-button" data-shut aria-label="${text("Close without saving")}">${icon("close")}</button>
        </div>
      </div>
      <p class="hint media-facts"></p>
      <div class="media-stage-row">
        <div class="media-stage">
          <canvas width="4" height="3" role="img"></canvas>
          <span class="media-crop" aria-hidden="true"></span>
          <button type="button" class="media-focus"></button>
        </div>
        <p class="media-stage-note" role="status" hidden></p>
      </div>
      <div class="media-trim">
        <button type="button" class="play" data-play>${icon("play")}</button>
        <div class="media-strip"><canvas width="720" height="80" aria-hidden="true"></canvas><div class="media-window" role="slider" tabindex="0" aria-label="${text("Shown part of the video")}"></div></div>
      </div>
      <p class="hint" data-stage-hint></p>
      <fieldset class="media-use">
        <legend>${text("In the film")}</legend>
        <div><label><input type="radio" name="use" value="auto">${text("Automatic")}</label><label><input type="radio" name="use" value="yes">${text("Always")}</label><label><input type="radio" name="use" value="no">${text("Never")}</label></div>
      </fieldset>
      <p class="hint media-verdict" role="status"></p>
      <label>${text("Where")}<select name="place"></select></label>
      <label data-moment>${text("Date and time on the journey")}<input name="moment" type="datetime-local" required></label>
      <div class="two-col">
        <label>${text("Seconds")}<input name="seconds" type="number" min="0.5" max="20" step="0.1" inputmode="decimal"></label>
        <label>${text("Picture")}<select name="fit">${asFilm("mediaFit")}</select></label>
        <label>${text("Style")}<select name="style">${asFilm("mediaStyle")}</select></label>
        <label>${text("Appear")}<select name="transition">${asFilm("mediaTransition")}</select></label>
      </div>
      <label>${text("Caption")}<input name="caption" maxlength="160" placeholder="${text("Optional")}"></label>
      <div class="dialog-actions">
        <div class="button-row">
          <button type="button" class="primary" data-save>${text("Save")}</button>
          <button type="button" class="soft" data-seek>${icon("play")}${text("Show in film")}</button>
          <button type="button" class="quiet media-remove" data-remove>${text("Remove")}</button>
        </div>
      </div>
    </form>`;
  document.body.append(node);
  const $ = (selector) => node.querySelector(selector),
    form = $("form"),
    field = (name) => form.elements[name],
    stage = $(".media-stage canvas"),
    note = $(".media-stage-note"),
    crop = $(".media-crop"),
    focus = $(".media-focus"),
    strip = $(".media-strip"),
    range = $(".media-window"),
    playButton = $("[data-play]");
  let item = null,
    draft = null,
    video = null,
    // Counts openings, so late results of an earlier one are dropped.
    run = 0,
    playing = false;

  const settings = () => editor.settings(),
    share = (value) => Math.max(0, Math.min(1, value)),
    limitTrim = (value) =>
      Math.max(0, Math.min(item.duration - shown(draft), value)),
    /** Seconds the film shows; a video cannot last longer than its file. */
    shown = (d) =>
      item.kind === "photo"
        ? (d.seconds ?? settings().photoSeconds)
        : Math.min(item.duration, d.seconds ?? settings().videoSeconds);

  // --------------------------------------------------------------- the picture
  const setShape = ({ width, height }) =>
    $(".media-stage").style.setProperty("--shape", width / height || 4 / 3);
  function put(picture) {
    if (stage.width !== picture.width || stage.height !== picture.height) {
      stage.width = picture.width;
      stage.height = picture.height;
      setShape(picture);
    }
    stage.getContext("2d").drawImage(picture, 0, 0);
  }
  function problem(error) {
    note.textContent = translateMessage(error?.message ?? "");
    note.hidden = !error;
    node.classList.toggle("no-picture", !!error);
  }
  async function load() {
    const opening = run;
    problem(null);
    stage.setAttribute("aria-label", describe(item));
    try {
      if (item.kind === "photo") {
        const picture = await library.photo(item.id, 1280);
        if (opening === run) put(picture);
        return;
      }
      const opened = await library.openVideo(item.id);
      if (opening !== run) {
        void opened.dispose();
        return;
      }
      video = opened;
      const frame = await video.frame(draft.trim, { exact: true });
      if (opening !== run) return;
      put(frame);
      await drawStrip(opening);
    } catch (error) {
      if (opening === run) problem(error);
    }
  }
  /** Small pictures of the whole video behind the shown part. */
  async function drawStrip(opening) {
    const canvas = strip.querySelector("canvas"),
      context = canvas.getContext("2d"),
      count = 9,
      width = canvas.width / count;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    for (let i = 0; i < count; i++) {
      // A second reader: the first one follows the finger.
      const frame = await video.frame(((i + 0.5) / count) * item.duration, {
        exact: true,
      });
      if (opening !== run) return;
      const scale = Math.max(width / frame.width, canvas.height / frame.height),
        w = width / scale,
        h = canvas.height / scale;
      context.drawImage(
        frame,
        (frame.width - w) / 2,
        (frame.height - h) / 2,
        w,
        h,
        i * width,
        0,
        width,
        canvas.height,
      );
    }
    if (!playing) void showFrame(draft.trim);
  }
  async function showFrame(time) {
    const opening = run;
    try {
      const frame = await video?.frame(time);
      if (frame && opening === run) put(frame);
    } catch (error) {
      if (opening === run && error.name !== "AbortError") problem(error);
    }
  }
  function setPlaying(on) {
    playing = on && !!video;
    playButton.innerHTML = icon(playing ? "pause" : "play");
    playButton.setAttribute(
      "aria-label",
      playing ? t("Pause") : t("Play the shown part"),
    );
    if (!playing) return;
    const opening = run,
      started = performance.now();
    const step = async (now) => {
      if (!playing || opening !== run) return;
      const passed = Math.max(0, now - started) / 1000;
      await showFrame(draft.trim + (passed % shown(draft)));
      if (playing && opening === run) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /** The part of the picture a full-screen film shows. The focus point is in
   * its middle, unless an edge of the picture is in the way. */
  function updateCrop() {
    const s = settings(),
      whole = (draft.fit ?? s.mediaFit) === "contain",
      full = (draft.style ?? s.mediaStyle) === "full",
      frame = { portrait: 9 / 16, landscape: 16 / 9, square: 1 }[s.aspect],
      picture = item.width / item.height || 1,
      width = Math.min(1, frame / picture),
      height = Math.min(1, picture / frame),
      left = Math.min(1 - width, Math.max(0, draft.focusX - width / 2)),
      top = Math.min(1 - height, Math.max(0, draft.focusY - height / 2));
    crop.hidden = whole || !full;
    Object.assign(crop.style, {
      left: `${left * 100}%`,
      top: `${top * 100}%`,
      width: `${width * 100}%`,
      height: `${height * 100}%`,
    });
    focus.hidden = whole;
    focus.style.left = `${draft.focusX * 100}%`;
    focus.style.top = `${draft.focusY * 100}%`;
    focus.setAttribute(
      "aria-label",
      t(
        "What stays visible: {x} % from the left, {y} % from the top. Move it with the arrow keys.",
        {
          x: number(Math.round(draft.focusX * 100)),
          y: number(Math.round(draft.focusY * 100)),
        },
      ),
    );
    $("[data-stage-hint]").textContent = whole
      ? t("The whole picture is shown.")
      : t("Tap what matters most in the picture: it stays visible.");
  }
  function moveFocus(x, y) {
    draft.focusX = Math.round(share(x) * 1000) / 1000;
    draft.focusY = Math.round(share(y) * 1000) / 1000;
    updateCrop();
  }
  const stageBox = $(".media-stage");
  stageBox.onpointerdown = (event) => {
    if (focus.hidden || event.button) return;
    event.preventDefault();
    stageBox.setPointerCapture(event.pointerId);
    const follow = (e) => {
      const r = stageBox.getBoundingClientRect();
      moveFocus((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    };
    follow(event);
    stageBox.onpointermove = follow;
    stageBox.onpointerup = stageBox.onpointercancel = () => {
      stageBox.onpointermove = null;
      focus.focus({ preventScroll: true });
    };
  };
  focus.onkeydown = (event) => {
    const step = {
      ArrowLeft: [-0.05, 0],
      ArrowRight: [0.05, 0],
      ArrowUp: [0, -0.05],
      ArrowDown: [0, 0.05],
    }[event.key];
    if (!step) return;
    event.preventDefault();
    moveFocus(draft.focusX + step[0], draft.focusY + step[1]);
  };

  // ------------------------------------------------------- the part of a video
  function updateTrim() {
    if (item.kind !== "video" || !item.duration) return;
    const length = shown(draft),
      end = draft.trim + length;
    range.style.left = `${(draft.trim / item.duration) * 100}%`;
    range.style.width = `${(length / item.duration) * 100}%`;
    range.setAttribute("aria-valuemin", 0);
    range.setAttribute(
      "aria-valuemax",
      Math.max(0, item.duration - length).toFixed(1),
    );
    range.setAttribute("aria-valuenow", draft.trim.toFixed(1));
    const words = t("Shows {from} to {to} of {all}", {
      from: clock(draft.trim),
      to: clock(end),
      all: clock(item.duration),
    });
    range.setAttribute("aria-valuetext", words);
    range.dataset.time = words;
    $("[data-stage-hint]").textContent =
      `${words}. ${$("[data-stage-hint]").textContent}`;
  }
  function moveTrim(value) {
    setPlaying(false);
    draft.trim = Math.round(limitTrim(value) * 1000) / 1000;
    updateCrop();
    updateTrim();
    void showFrame(draft.trim);
  }
  strip.onpointerdown = (event) => {
    if (event.button) return;
    event.preventDefault();
    strip.setPointerCapture(event.pointerId);
    const box = strip.getBoundingClientRect(),
      at = (e) => ((e.clientX - box.left) / box.width) * item.duration,
      length = shown(draft),
      start = at(event),
      // Grabbed, the part moves with the finger; elsewhere it jumps there.
      offset =
        start >= draft.trim && start <= draft.trim + length
          ? start - draft.trim
          : length / 2;
    moveTrim(start - offset);
    range.focus({ preventScroll: true });
    strip.onpointermove = (e) => moveTrim(at(e) - offset);
    strip.onpointerup = strip.onpointercancel = () =>
      (strip.onpointermove = null);
  };
  range.onkeydown = (event) => {
    const step = {
      ArrowLeft: draft.trim - 0.1,
      ArrowDown: draft.trim - 0.1,
      ArrowRight: draft.trim + 0.1,
      ArrowUp: draft.trim + 0.1,
      PageDown: draft.trim - 1,
      PageUp: draft.trim + 1,
      Home: 0,
      End: Infinity,
    }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    moveTrim(step);
  };
  playButton.onclick = () => setPlaying(!playing);

  // ------------------------------------------------------------------- fields
  function placeOptions() {
    const project = editor.project(),
      auto = tryItem(item, { place: { kind: "auto" }, use: null }),
      stops = filmDays(project).flatMap((d) =>
        d.stops
          .filter((stop, i) =>
            isStopIncluded(stop, i, d.stops, project.settings),
          )
          .map((stop) => ({ stop, date: d.date })),
      );
    field("place").innerHTML =
      `<option value="auto">${esc(
        auto.place
          ? t("Automatic: {place}", { place: placeName(auto.place) })
          : t("Automatic: no place found"),
      )}</option>` +
      `<option value="opening">${text("At the opening")}</option>` +
      (stops.length
        ? `<optgroup label="${text("At a stop")}">${stops.map(({ stop, date }) => `<option value="stop ${stop.id}">${esc(`${stop.name} · ${day(date)}`)}</option>`).join("")}</optgroup>`
        : "") +
      `<option value="moment">${text("At a moment of the journey")}</option>` +
      `<option value="finale">${text("Before the recap")}</option>`;
    const { place } = draft,
      value = place.kind === "stop" ? `stop ${place.stop}` : place.kind;
    field("place").value = value;
    // The chosen stop is not in the film any more.
    if (field("place").value !== value) {
      const option = new Option(placeName(place), value, true, true);
      field("place").prepend(option);
    }
    field("moment").min = `${project.startDate}T00:00`;
    field("moment").max = `${project.endDate}T23:59`;
  }
  function verdict() {
    const { place, included, reason } = tryItem(item, draft),
      line = $(".media-verdict"),
      why = {
        off: t("It stays out of the film."),
        limit: t(
          "Not in the film at the moment: there are enough others at this place.",
        ),
        duplicate: t(
          "Not in the film at the moment: it is nearly the same as another one.",
        ),
        missing: t("The file is not in this browser. Add it again."),
        outside: t(
          "Not on the dates or the route of the film. Choose a place below.",
        ),
        unknown: t("The file has no date and no place. Choose a place below."),
        "kind-off":
          item.kind === "photo"
            ? t("Photos are switched off in the settings.")
            : t("Videos are switched off in the settings."),
      }[reason];
    line.textContent = included
      ? place.kind === "stop"
        ? t("In the film at {place}.", { place: placeName(place) })
        : place.kind === "moment"
          ? t("In the film on the road, {date}.", {
              date: dayAndTime(place.time),
            })
          : place.kind === "opening"
            ? t("In the film at the opening.")
            : t("In the film before the recap.")
      : why;
    $("[data-seek]").disabled = !included;
  }
  function readFields() {
    const use = field("use").value,
      place = field("place").value,
      number_ = field("seconds").value.trim();
    draft.use = use === "auto" ? null : use === "yes";
    for (const key of ["fit", "style", "transition"])
      draft[key] = field(key).value || null;
    draft.caption = field("caption").value.trim().slice(0, 160);
    draft.seconds =
      number_ && Number.isFinite(Number(number_))
        ? Math.min(20, Math.max(0.5, Number(number_)))
        : null;
    if (item.kind === "video") draft.trim = limitTrim(draft.trim);
    $("[data-moment]").hidden = place !== "moment";
    if (place.startsWith("stop "))
      draft.place = { kind: "stop", stop: place.slice(5) };
    else if (place === "moment") {
      const time = field("moment").value;
      if (time)
        draft.place = {
          kind: "moment",
          time: journeyTime(
            time.length === 16 ? `${time}:00` : time,
            editor.project().days,
          ),
        };
    } else draft.place = { kind: place };
  }
  function fill() {
    const photo = item.kind === "photo",
      { place } = draft,
      project = editor.project();
    $("#mediaDialogTitle").textContent = photo ? t("Photo") : t("Video");
    $(".media-facts").textContent = [
      item.name,
      item.takenAt
        ? item.uncertain
          ? t("{date}, date uncertain", { date: dayAndTime(item.takenAt) })
          : dayAndTime(item.takenAt)
        : t("date unknown"),
      item.lat !== null ? t("with position") : "",
      `${item.width}\u00a0×\u00a0${item.height}`,
    ]
      .filter(Boolean)
      .join(" · ");
    field("use").value = draft.use === null ? "auto" : draft.use ? "yes" : "no";
    placeOptions();
    const start = item.takenAt?.slice(0, 10);
    field("moment").value = (
      place.kind === "moment"
        ? place.time
        : start >= project.startDate && start <= project.endDate
          ? item.takenAt
          : `${project.startDate}T12:00`
    ).slice(0, 16);
    $("[data-moment]").hidden = place.kind !== "moment";
    field("seconds").value = draft.seconds ?? "";
    field("seconds").placeholder = t("Automatic: {n}", {
      n: number(photo ? settings().photoSeconds : settings().videoSeconds),
    });
    for (const key of ["fit", "style", "transition"])
      field(key).value = draft[key] ?? "";
    field("caption").value = draft.caption;
    $(".media-trim").hidden = photo;
    updateCrop();
    updateTrim();
    verdict();
    const order = placements().map((entry) => entry.item.id),
      index = order.indexOf(item.id);
    $('[data-step="-1"]').disabled = index <= 0;
    $('[data-step="1"]').disabled = index >= order.length - 1;
  }
  form.oninput = (event) => {
    if (event.target === field("caption")) return;
    readFields();
    updateCrop();
    updateTrim();
    verdict();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    if (keep()) node.close();
  };

  // ------------------------------------------------------------ open and close
  /** Saves what was changed; false if a field is not filled in properly. */
  function keep() {
    readFields();
    if (!$("[data-moment]").hidden && !field("moment").reportValidity())
      return false;
    const changed = Object.keys(draft).filter(
      (key) => JSON.stringify(draft[key]) !== JSON.stringify(item[key]),
    );
    if (changed.length)
      save(item.id, Object.fromEntries(changed.map((k) => [k, draft[k]])));
    return true;
  }
  function release() {
    run++;
    setPlaying(false);
    void video?.dispose();
    video = null;
    stage.width = stage.height = 1;
    strip.querySelector("canvas").getContext("2d").clearRect(0, 0, 1e4, 1e4);
  }
  function show(id) {
    release();
    item = projectMedia(editor.project()).find((m) => m.id === id);
    if (!item) return;
    draft = structuredClone(item);
    setShape(item);
    fill();
    void load();
  }
  node.addEventListener("close", () => {
    release();
    // Saving redraws the day editor, and the thumbnail that opened this with it.
    if (item && document.activeElement === document.body)
      document
        .querySelector(`.day-media [data-media="${item.id}"]`)
        ?.focus({ preventScroll: true });
  });
  $("[data-shut]").onclick = () => node.close();
  $("[data-save]").onclick = () => form.requestSubmit();
  $("[data-remove]").onclick = () => {
    const { id } = item;
    node.close();
    remove(id);
  };
  for (const button of node.querySelectorAll("[data-step]"))
    button.onclick = () => {
      const order = placements().map((entry) => entry.item.id),
        next = order[order.indexOf(item.id) + Number(button.dataset.step)];
      if (next && keep()) {
        show(next);
        node.scrollTop = 0;
      }
    };
  $("[data-seek]").onclick = () => {
    const { id } = item;
    if (!keep()) return;
    node.close();
    const project = editor.project(),
      entry = placements().find((e) => e.item.id === id),
      start = filmStory.mediaStart?.(getFilmPlan(project), id);
    editor.seek(
      Number.isFinite(start)
        ? // Past the transition, where the picture is fully there.
          start + Math.min(0.8, shownSeconds(entry.item, project.settings) / 2)
        : entry.place?.date
          ? chapterStart(project, entry.place.date)
          : 0,
    );
    const preview = document.querySelector("#previewWrap"),
      box = preview.getBoundingClientRect();
    if (box.top < 60 || box.bottom > innerHeight)
      preview.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  return {
    open(id) {
      show(id);
      if (!item) return;
      editor.pause();
      if (!node.open) node.showModal();
      $("#mediaDialogTitle").focus();
      node.scrollTop = 0;
    },
    close: () => node.close(),
  };
}
