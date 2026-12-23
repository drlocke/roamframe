/** Editor controls: export. From "Make my film" to a file on Instagram: quality,
 * several clips, progress, the finished files, pictures of the route and the
 * safe area of the preview. See `editor` in app.js for what a panel can use. */
import {
  coarseSeconds,
  dayClips,
  drawnDays,
  plannedClips,
  progressMeter,
} from "./clips.js";
import { canShareFiles, keepAwake, shareFiles } from "./share.js";
import {
  dimensions,
  encodesMp4,
  exportClips,
  getFilmPlan,
  supportedRecording,
} from "./renderer.js";
import { STORY_SECONDS, videoBitrate } from "./video-format.js";
import { exportCredits } from "./map-provider.js";
import { ROAD_FILL_NOTES, hasRoadFills } from "./road-fill.js";
import { PLACE_NAME_NOTES } from "./place-names.js";
import { language, locale, number, t, tn } from "./i18n.js";

const $ = (selector) => document.querySelector(selector);
/** Browsers drop downloads that follow each other too closely. */
const DOWNLOAD_GAP = 600;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A number and its unit stay on one line. */
const glued = (text) => text.replaceAll(" ", "\u00a0");
const fileSize = (bytes) =>
  glued(
    bytes < 1e6
      ? t("{n} KB", { n: number(Math.max(1, Math.round(bytes / 1000))) })
      : t("{n} MB", {
          n: number(bytes / 1e6, {
            maximumFractionDigits: bytes < 1e7 ? 1 : 0,
          }),
        }),
  );
const length = (seconds) =>
  glued(t("{n} s", { n: number(seconds, { maximumFractionDigits: 1 }) }));
const pixels = (width, height) => glued(`${width} × ${height}`);
const dayName = (date) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(locale(), {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
/** Daily clips carry "Day 1 of 5" where the film has room for a text. */
const showsNumber = ({ showOpening, dayCards, showCaptions }) =>
  showOpening || (dayCards === "day" && !showCaptions);
/** What the finished file shows, without the recorded traces: they never change
 * in the editor and would make this slow. */
const fingerprint = (project) =>
  JSON.stringify(project, (key, value) =>
    key === "trace" || (typeof value === "string" && value.length > 5000)
      ? value.length
      : value,
  );
const creditsOf = (project) =>
  [
    exportCredits(project.settings.style),
    hasRoadFills(project) && ROAD_FILL_NOTES,
    PLACE_NAME_NOTES,
  ]
    .filter(Boolean)
    .join("\n\n") + "\n";
const onPhone = () => matchMedia("(pointer: coarse)").matches;

export function exportPanel(editor) {
  /** The running export, or null. */
  let controller = null,
    /** A picture is being made. */
    drawing = null,
    /** Finished films: `{ file, url, poster, seconds, width, height, clip }`. */
    films = [],
    /** What they were made from: `{ print, credits, name, title }`. */
    source = null,
    picture = null,
    /** "mp4", "webm", "none", or null while it is not known yet. */
    format = null,
    formatFor = "",
    spoken = language();
  const urls = new Set();
  const urlFor = (blob) => {
    const url = URL.createObjectURL(blob);
    urls.add(url);
    return url;
  };
  const free = (...list) => {
    for (const url of list)
      if (urls.delete(url ?? "")) URL.revokeObjectURL(url);
  };

  /* ------------------------------------------------------------- settings */
  function renderFormat(settings) {
    const { width, height } = dimensions(settings),
      { fps, quality, duration, clips } = settings,
      project = editor.project(),
      daily = clips === "days" && project && drawnDays(project).length > 1,
      seconds = daily
        ? duration
        : ((project && plan(project)?.film.duration) ?? duration),
      size = fileSize(
        (videoBitrate({ width, height, fps, quality }) * seconds) / 8,
      );
    $("#exportSummary").textContent = [
      pixels(width, height),
      t("{n} fps", { n: fps }),
      daily ? t("up to {size} each", { size }) : t("up to {size}", { size }),
    ].join(" · ");
  }
  function plan(project) {
    try {
      return drawnDays(project).length ? getFilmPlan(project) : null;
    } catch {
      // The preview reports what is wrong with the journey.
      return null;
    }
  }
  /** What the chosen way to save means for this journey. */
  function clipsHint(project) {
    const { clips, clipSeconds, duration, outro } = project.settings,
      film = plan(project);
    if (!film) return "";
    if (clips === "days") {
      const { length: days } = dayClips(project);
      if (days < 2)
        return t("Only one day has a route, so this makes one film.");
      const values = { n: number(days), length: length(duration) };
      return [
        outro
          ? t(
              "{n} clips of about {length}. The last one closes with the whole journey.",
              values,
            )
          : t("{n} clips of about {length}.", values),
        showsNumber(project.settings)
          ? t("Each one says which day it is, like “Day 1 of {n}”.", values)
          : t("Turn on the opening title to number them in the film.", values),
      ].join(" ");
    }
    if (clips === "parts") {
      const parts = plannedClips(project, film);
      return parts.length > 1
        ? t(
            "{n} files that continue each other: {lengths}. Cut between days where possible, never inside a photo.",
            {
              n: number(parts.length),
              lengths: parts.map(({ seconds }) => length(seconds)).join(" + "),
            },
          )
        : t("The film is no longer than {length}, so this makes one file.", {
            length: length(clipSeconds),
          });
    }
    return film.film.duration > STORY_SECONDS + 0.5
      ? t(
          "Longer than 60 seconds: Instagram splits a Story there. “Several parts” cuts it at better places.",
        )
      : "";
  }
  async function checkFormat(settings) {
    const { aspect, resolution, fps, quality } = settings,
      key = [aspect, resolution, fps, quality].join();
    if (key === formatFor) return;
    formatFor = key;
    const mp4 = await encodesMp4(settings).catch(() => false);
    // A later change of the settings has asked again.
    if (key !== formatFor) return;
    format = mp4 ? "mp4" : supportedRecording() ? "webm" : "none";
    $("#codecNote").textContent = {
      mp4: t("MP4 for Instagram, without sound."),
      webm: t(
        "This browser saves WebM in real time. Instagram needs MP4: use a current Chrome, Edge or Safari for that.",
      ),
      none: t(
        "Video export is unsupported here. Try a current Chrome, Edge, Firefox or Safari.",
      ),
    }[format];
    renderButtons();
  }
  function renderButtons() {
    const project = editor.project(),
      ready = !!project && drawnDays(project).length > 0,
      busy = !!controller || !!drawing;
    $("#exportBtn").disabled = busy || !ready || format === "none";
    $("#exportBtnLabel").textContent =
      project?.settings.clips === "days" && dayClips(project).length > 1
        ? t("Make my clips")
        : t("Make my film");
    for (const id of ["#saveRoute", "#saveFrame"])
      $(id).disabled = busy || !ready;
  }

  /* --------------------------------------------------------------- export */
  function clipTitle({ kind, number: index, count, date }) {
    if (kind === "day")
      return t("Day {day} of {days} · {date}", {
        day: index,
        days: count,
        date: dayName(date),
      });
    return kind === "part"
      ? t("Part {part} of {parts}", { part: index, parts: count })
      : t("Your film");
  }
  /** Tells the files of one export apart. */
  function fileName(name, { kind, number: n }) {
    if (kind === "day") return t("{name}-day-{n}", { name, n });
    return kind === "part" ? t("{name}-part-{n}", { name, n }) : name;
  }
  function timeLeft(seconds) {
    if (seconds === null) return "";
    const rest = coarseSeconds(seconds);
    if (!rest) return t("a few seconds left");
    return rest < 60
      ? t("about {n} s left", { n: rest })
      : t("about {n} min left", { n: rest / 60 });
  }
  async function make() {
    const current = editor.project();
    if (!current || controller || drawing) return;
    editor.pause();
    const own = new AbortController(),
      project = structuredClone(current),
      name = editor.slug(project.title),
      focused = document.activeElement === $("#exportBtn");
    controller = own;
    // The previous film may fill a large part of a phone's memory.
    dropFilms();
    source = {
      print: fingerprint(project),
      credits: creditsOf(project),
      name,
      title: project.title,
    };
    $("#exportProgress").hidden = false;
    $("#progress").value = 0;
    $("#progressLabel").textContent = t("Loading the map…");
    $("#progressTime").textContent = "";
    renderButtons();
    if (focused) $("#cancelExport").focus({ preventScroll: true });
    const letSleep = keepAwake();
    try {
      const film = getFilmPlan(project),
        clips = plannedClips(project, film),
        meter = progressMeter(clips.map(({ seconds }) => seconds));
      await exportClips(clips, {
        signal: own.signal,
        onProgress({ stage, progress, clip }) {
          if (own.signal.aborted) return;
          const { progress: total, left } = meter.update(
              clip,
              stage === "map" ? 0 : progress,
              performance.now(),
            ),
            percent = Math.round(total * 100);
          $("#progress").value = total;
          $("#progressLabel").textContent =
            stage === "graphics"
              ? t("The browser is restarting its graphics. The film goes on…")
              : stage === "map" && !clip
                ? t("Loading the map…")
                : clips.length > 1
                  ? t("File {n} of {count} · {percent}%", {
                      n: clip + 1,
                      count: clips.length,
                      percent,
                    })
                  : t("Making your film · {percent}%", { percent });
          $("#progressTime").textContent = timeLeft(left);
        },
        onClip({ blob, extension, poster, duration }, index) {
          const clip = clips[index],
            { width, height } = dimensions(project.settings);
          films.push({
            file: new File([blob], `${fileName(name, clip)}.${extension}`, {
              type: blob.type.split(";")[0],
            }),
            url: urlFor(blob),
            poster: poster && urlFor(poster),
            seconds: duration ?? clip.seconds,
            clip,
            width,
            height,
          });
        },
      });
      editor.toast(
        films.length > 1
          ? t("Your clips are ready below the film settings.")
          : t("Your film is ready below the film settings."),
      );
    } catch (error) {
      if (error.name === "AbortError") {
        dropFilms();
        editor.toast(t("Video export cancelled."));
      } else editor.error(error);
      // What was finished before a failure is worth keeping.
      if (!films.length) source = null;
    } finally {
      letSleep();
      const waiting =
        document.activeElement === $("#cancelExport") ||
        document.activeElement === document.body;
      controller = null;
      $("#exportProgress").hidden = true;
      renderButtons();
      renderFilms();
      if (films.length) showResult();
      if (waiting)
        (films.length ? $("#exportResultTitle") : $("#exportBtn")).focus({
          preventScroll: true,
        });
    }
  }

  /* --------------------------------------------------------------- result */
  /** Beside the preview the export area scrolls by itself; on a phone the page
   * stays where the person is, and the toast says where the film is. */
  function showResult() {
    const area = $(".export-area"),
      result = $("#exportResult");
    area.scrollTop +=
      result.getBoundingClientRect().top -
      area.getBoundingClientRect().top -
      12;
  }
  function dropFilms() {
    const video = $("#resultVideo");
    video.pause();
    video.removeAttribute("src");
    video.removeAttribute("poster");
    // Without this the browser keeps the old film in memory.
    video.load();
    for (const { url, poster } of films) free(url, poster);
    films = [];
    source = null;
    renderFilms();
  }
  const facts = ({ file, seconds, width, height }) =>
    [
      length(seconds),
      pixels(width, height),
      fileSize(file.size),
      file.name.split(".").pop().toUpperCase(),
    ].join(" · ");
  function play(film, start) {
    const video = $("#resultVideo");
    if (video.getAttribute("src") !== film.url) {
      if (film.poster) video.poster = film.poster;
      else video.removeAttribute("poster");
      video.src = film.url;
      video.style.setProperty("--shape", film.width / film.height);
    }
    video.setAttribute("aria-label", clipTitle(film.clip));
    $("#resultFacts").textContent = facts(film);
    for (const button of $("#resultList").querySelectorAll(".result-play"))
      button.setAttribute(
        "aria-current",
        String(button.dataset.url === film.url),
      );
    if (start) video.play().catch(() => {});
  }
  function shareHint(shareable) {
    if (films[0].file.name.endsWith(".webm"))
      return t(
        "Instagram does not take WebM files. Make the film in a current Chrome, Edge or Safari to get an MP4.",
      );
    if (shareable)
      return onPhone()
        ? t(
            "Choose Instagram and then Story. If Instagram is not listed, download the film and pick it in the Instagram app.",
          )
        : t(
            "Send the film to your phone this way or download it. There, add it to your Story in the Instagram app.",
          );
    return onPhone()
      ? t(
          "Download the film, then pick it in the Instagram app: new Story, then your gallery.",
        )
      : t(
          "Download the film and send the file to your phone, not through a messenger that shrinks videos. There, add it to your Story in the Instagram app.",
        );
  }
  function resultItem(film) {
    const item = document.createElement("li"),
      { esc, icon } = editor;
    item.innerHTML = `<button type="button" class="result-play" data-url="${film.url}" aria-label="${esc(t("Play {name}", { name: clipTitle(film.clip) }))}">${film.poster ? `<img src="${film.poster}" alt="" />` : ""}${icon("play")}</button><div><strong>${esc(clipTitle(film.clip))}</strong><span>${esc(`${length(film.seconds)} · ${fileSize(film.file.size)}`)}</span></div>${canShareFiles([film.file]) ? `<button type="button" class="soft square" data-share aria-label="${esc(t("Share {name}", { name: clipTitle(film.clip) }))}">${icon("share")}</button>` : ""}<a class="soft square" href="${film.url}" download="${esc(film.file.name)}" aria-label="${esc(t("Download {name}", { name: clipTitle(film.clip) }))}">${icon("download")}</a>`;
    item.querySelector(".result-play").onclick = () => play(film, true);
    const share = item.querySelector("[data-share]");
    if (share) share.onclick = () => send([film.file], clipTitle(film.clip));
    return item;
  }
  function renderFilms(shown = films[0]) {
    const several = films.length > 1,
      single = films.length === 1 ? films[0] : null,
      link = $("#downloadVideo"),
      all = $("#downloadAll"),
      shareable = films.length > 0 && canShareFiles(films.map((f) => f.file));
    $("#exportResult").hidden = !films.length;
    link.hidden = !single;
    all.hidden = !several;
    $("#shareVideo").hidden = !shareable;
    $("#creditsBtn").hidden = !films.length;
    $("#resultList").hidden = !several;
    $("#resultList").replaceChildren(...(several ? films.map(resultItem) : []));
    if (!films.length) {
      link.removeAttribute("href");
      link.removeAttribute("download");
      renderStale();
      return;
    }
    // One clear next step: sharing where the device can, else the download.
    for (const button of [link, all]) {
      button.classList.toggle("primary", !shareable);
      button.classList.toggle("soft", shareable);
    }
    $("#exportResultTitle").textContent = several
      ? tn(films.length, "{n} clip is ready", "{n} clips are ready")
      : t("Your film is ready");
    if (single) {
      link.href = single.url;
      link.download = single.file.name;
      $("#downloadVideoLabel").textContent = t("Download {format}", {
        format: single.file.name.split(".").pop().toUpperCase(),
      });
      $("#shareVideoLabel").textContent = t("Share…");
    } else {
      $("#shareVideoLabel").textContent = t("Share all…");
      $("#downloadAllLabel").textContent = t("Download all");
    }
    $("#shareHint").textContent = shareHint(shareable);
    $("#longFilmHint").hidden =
      !single || single.seconds <= STORY_SECONDS + 0.5;
    play(shown, false);
    renderStale();
  }
  function renderStale() {
    const project = editor.project();
    $("#staleHint").hidden =
      !films.length || !project || fingerprint(project) === source?.print;
  }
  async function send(files, title) {
    try {
      await shareFiles(files, { title });
    } catch {
      // The sheet may refuse a file for its size or type, or the click may lie
      // too far back. The file is still here.
      editor.toast(
        t("This device could not share the file. Download it instead."),
      );
    }
  }

  /* ------------------------------------------------------------- pictures */
  function dropPicture() {
    free(picture?.url);
    picture = null;
    $("#pictureResult").hidden = true;
    $("#pictureImage").removeAttribute("src");
    $("#downloadPicture").removeAttribute("href");
  }
  async function makePicture(button, fileName, draw) {
    const current = editor.project();
    if (!current || controller || drawing) return;
    editor.pause();
    const own = new AbortController(),
      project = structuredClone(current),
      type = $("#pictureFormat").value,
      label = button.querySelector("span"),
      text = label.textContent;
    drawing = own;
    dropPicture();
    renderButtons();
    button.setAttribute("aria-busy", "true");
    label.textContent = t("Drawing the picture…");
    try {
      const still = await import("./still.js"),
        result = await draw(still, project, {
          format: type,
          signal: own.signal,
        });
      if (own.signal.aborted) return;
      const { blob, width, height, extension } = result,
        name = `${fileName(editor.slug(project.title))}.${extension}`;
      picture = {
        file: new File([blob], name, { type: blob.type }),
        url: urlFor(blob),
        title: project.title,
        credits: creditsOf(project),
        name: editor.slug(project.title),
      };
      $("#pictureImage").src = picture.url;
      picture.facts = () =>
        [
          pixels(width, height),
          extension.toUpperCase(),
          fileSize(blob.size),
        ].join(" · ");
      $("#pictureFacts").textContent = picture.facts();
      const link = $("#downloadPicture"),
        shareable = canShareFiles([picture.file]);
      link.href = picture.url;
      link.download = name;
      $("#sharePicture").hidden = !shareable;
      link.classList.toggle("primary", !shareable);
      link.classList.toggle("soft", shareable);
      $("#pictureResult").hidden = false;
      $("#pictureResult").scrollIntoView({ block: "nearest" });
    } catch (error) {
      if (error.name !== "AbortError") editor.error(error);
    } finally {
      drawing = null;
      button.removeAttribute("aria-busy");
      label.textContent = text;
      renderButtons();
      if (document.activeElement === document.body)
        (picture ? $("#downloadPicture") : button).focus({
          preventScroll: true,
        });
    }
  }

  /* ------------------------------------------------------------ safe area */
  const preview = $("#preview"),
    safeArea = $("#safeArea");
  let safe = false;
  /** Lays the overlay over the picture inside the canvas element, which may be
   * letterboxed by `object-fit`. */
  function placeSafeArea() {
    const portrait = editor.project()?.settings.aspect === "portrait",
      button = $("#safeAreaBtn");
    button.hidden = !portrait;
    button.setAttribute("aria-pressed", String(safe));
    safeArea.hidden = !safe || !portrait;
    if (safeArea.hidden) return;
    const { offsetLeft, offsetTop, clientWidth, clientHeight } = preview,
      scale = Math.min(
        clientWidth / preview.width,
        clientHeight / preview.height,
      ),
      width = preview.width * scale,
      height = preview.height * scale;
    Object.assign(safeArea.style, {
      left: `${offsetLeft + (clientWidth - width) / 2}px`,
      top: `${offsetTop + (clientHeight - height) / 2}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
  }

  /* --------------------------------------------------------------- wiring */
  $("#exportBtn").onclick = make;
  $("#cancelExport").onclick = () => controller?.abort();
  $("#shareVideo").onclick = () =>
    send(
      films.map(({ file }) => file),
      source.title,
    );
  $("#downloadAll").onclick = async () => {
    const batch = [...films];
    $("#downloadAll").disabled = true;
    for (const [index, { url, file }] of batch.entries()) {
      if (index) await wait(DOWNLOAD_GAP);
      // Cleared or replaced meanwhile.
      if (!urls.has(url)) break;
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
    }
    $("#downloadAll").disabled = false;
  };
  $("#splitFilm").onclick = () => {
    editor.edit(({ settings }) => {
      settings.clips = "parts";
      settings.clipSeconds = STORY_SECONDS;
    });
    editor.toast(t("Set to several parts. Press “Make my film” again."));
    $("#exportBtn").focus();
  };
  $("#creditsBtn").onclick = () => {
    if (source)
      editor.download(
        new Blob([source.credits], { type: "text/plain;charset=utf-8" }),
        t("{name}-sources.txt", { name: source.name }),
      );
  };
  $("#saveRoute").onclick = ({ currentTarget }) =>
    makePicture(
      currentTarget,
      (name) => t("{name}-route", { name }),
      ({ routePicture }, project, options) =>
        routePicture(project, {
          ...options,
          content: $("#pictureContent").value,
          size: $("#pictureSize").value,
        }),
    );
  $("#saveFrame").onclick = ({ currentTarget }) => {
    const seconds = editor.time();
    return makePicture(
      currentTarget,
      (name) => t("{name}-frame", { name }),
      ({ framePicture }, project, options) =>
        framePicture(project, seconds, options),
    );
  };
  $("#sharePicture").onclick = () => send([picture.file], picture.title);
  $("#pictureCredits").onclick = () => {
    if (picture)
      editor.download(
        new Blob([picture.credits], { type: "text/plain;charset=utf-8" }),
        t("{name}-sources.txt", { name: picture.name }),
      );
  };
  $("#safeAreaBtn").onclick = () => {
    safe = !safe;
    placeSafeArea();
  };
  new ResizeObserver(placeSafeArea).observe(preview);
  addEventListener("beforeunload", (event) => {
    if (!controller) return;
    event.preventDefault();
    event.returnValue = "";
  });
  addEventListener("pagehide", (event) => {
    // A page kept for "back" still shows its film.
    if (event.persisted) return;
    controller?.abort();
    drawing?.abort();
    free(...urls);
  });

  return {
    /** After every change of the journey, its settings or the selection. */
    render() {
      const project = editor.project(),
        settings = editor.settings(),
        hint = project ? clipsHint(project) : "";
      $("#clipSecondsControl").hidden = settings.clips !== "parts";
      $("#clipsHint").textContent = hint;
      $("#clipsHint").hidden = !hint;
      renderFormat(settings);
      renderButtons();
      renderStale();
      placeSafeArea();
      // Names, dates and sizes of finished files, after a change of language.
      if (spoken !== language()) {
        spoken = language();
        const playing = $("#resultVideo").getAttribute("src");
        if (films.length) renderFilms(films.find(({ url }) => url === playing));
        if (picture) $("#pictureFacts").textContent = picture.facts();
      }
      void checkFormat(settings);
    },
    renderDay() {},
    /** The journey is being removed from this tab. */
    clear() {
      controller?.abort();
      drawing?.abort();
      dropFilms();
      dropPicture();
    },
  };
}
