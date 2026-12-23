import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { mediaItem, defaults, validateProject } from "../public/model.js";
import { setMediaSource } from "../public/media-source.js";
import {
  filmState,
  mediaStart,
  prepareStory,
  storyTime,
} from "../public/film-story.js";
import { frameState, prepareFilm } from "../public/film-plan.js";
import {
  SHORTEST_SHOT,
  blockAt,
  mediaDate,
  wordsOpacity,
} from "../public/film-media.js";
import {
  changeAt,
  edgeAmount,
  layersCoverMap,
  pictureFit,
  pictureRect,
  cardRect,
  safeArea,
  markerPoint,
} from "../public/film-layers.js";

const close = (a, b, tolerance = 1e-6, message = "") =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b} ${message}`);
const example = JSON.parse(
  await readFile(
    new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
    "utf8",
  ),
).project;
/** The fictional example journey with photos at its places: Bordeaux (0),
 * Toulouse, Andorra la Vella, Barcelona and Valencia (4). */
function journey(places, settings = {}, fields = () => ({})) {
  const project = structuredClone(example),
    all = [0, 1, 4, 7, 10].map(
      (index) => project.days.flatMap((day) => day.stops)[index],
    );
  project.settings = { ...defaults, ...project.settings, ...settings };
  project.media = places.map((index, i) => {
    const stop = all[index];
    return mediaItem({
      id: `p${i}`,
      name: `p${i}.jpg`,
      width: 3000,
      height: 4000,
      takenAt: stop?.arrival ?? null,
      place: stop ? { kind: "stop", stop: stop.id } : { kind: "auto" },
      ...fields(i),
    });
  });
  setMediaSource({ has: () => true });
  return validateProject(project);
}
/** Lets the matching find the places: photos taken minutes apart, so that none
 * is a duplicate of another, and as many per stop as there are. */
const automatic = (project) => {
  project.settings.mediaPerStop = 12;
  const taken = new Map();
  for (const item of project.media) {
    const before = taken.get(item.takenAt) ?? 0;
    taken.set(item.takenAt, before + 1);
    item.place = { kind: "auto" };
    item.takenAt = later(item.takenAt, before);
  }
  return project;
};
/** The same timestamp some minutes later on the same clock. */
const later = (time, minutes) => {
  const zone = time.match(/(Z|[+-]\d{2}:\d{2})$/)[0],
    local = Date.parse(time.replace(zone, "Z")) + minutes * 60000;
  return new Date(local).toISOString().replace(".000Z", zone);
};

test("a film without photos is the map's film, unchanged", () => {
  const project = journey([]),
    story = prepareStory(project);
  assert.equal(story.film.duration, 8);
  assert.deepEqual(story.film.cues, []);
  for (const time of [0, 2.2, 7.9]) {
    const { filmTime, ...state } = filmState(story, time, 1080, 1920);
    close(filmTime, time);
    assert.deepEqual(state.center, frameState(story, time).center);
  }
});

test("a photo opens while the map comes to rest at its stop, and closes as it moves on", () => {
  const plan = prepareStory(journey([2])),
    [cue] = plan.film.cues,
    at = plan.film.timeline.stops[0].at,
    entry = plan.days
      .flatMap((day) => day.storyStops)
      .find(({ stop }) => stop.id === cue.item.place.stop);
  // The film pauses there: the photo comes in the middle of the pause.
  assert.equal(frameState(plan, at).phase, "stop");
  assert.ok(at >= entry.time);
  assert.ok(
    cue.start < cue.shown && cue.shown < cue.leave && cue.leave < cue.end,
  );
  close(cue.shown - cue.start, 0.5);
  // As long as it is fully visible the map stands still at the stop.
  close(plan.film.timeline.mapTime(cue.shown), at, 1e-6);
  close(plan.film.timeline.mapTime(cue.leave), at, 1e-6);
  // The car has all but arrived when its photo grows out of the marker, and
  // the map is moving again while it returns there.
  const early = at - plan.film.timeline.mapTime(cue.start);
  assert.ok(early > 0 && early < 0.1, `${early}`);
  assert.ok(plan.film.timeline.mapTime(cue.end) > at + 0.05);
  // Shot length counts between the middles of its two changes.
  close((cue.leave + cue.end) / 2 - (cue.start + cue.shown) / 2, 1.6);
  assert.equal(mediaStart(plan, "p0"), cue.shown);
  assert.equal(mediaStart(plan, "unknown"), null);
});

test("photos of one stop overlap in their changes and share one standstill", () => {
  const plan = prepareStory(journey([2, 2, 2], { photoSeconds: 1 })),
    { cues, blocks } = plan.film;
  assert.equal(blocks.length, 1);
  assert.equal(plan.film.timeline.stops.length, 1);
  for (let i = 1; i < 3; i++) {
    close(cues[i].start, cues[i - 1].leave);
    close(cues[i].shown, cues[i - 1].end);
    assert.equal(cues[i].enter.name, "fade");
  }
  assert.equal(cues[0].enter.name, "pin");
  assert.equal(cues[2].exit.name, "pin");
});

test("a photo's own transition replaces the film's, and a cut takes no time", () => {
  const plan = prepareStory(
      journey([2, 2], {}, (i) => ({ transition: i ? "cut" : "wipe" })),
    ),
    [a, b] = plan.film.cues;
  assert.equal(a.enter.name, "wipe");
  assert.equal(b.enter.name, "cut");
  close(b.start, b.shown);
  close(a.end, b.start);
  assert.equal(b.exit.name, "cut");
  close(b.leave, b.end);
  const none = prepareStory(journey([1, 3], { mediaTransitionSeconds: 0 }));
  for (const cue of none.film.cues) close(cue.start, cue.shown);
});

test("short shots have shorter changes, so each is fully visible for a while", () => {
  const plan = prepareStory(
    journey([2, 2, 2], { photoSeconds: 0.7, mediaTransitionSeconds: 1.5 }),
  );
  for (const cue of plan.film.cues)
    assert.ok(cue.leave - cue.shown > 0.4 * cue.seconds - 1e-6);
});

test("added photos make the film longer by their time and the map's braking", () => {
  const plan = prepareStory(journey([1, 4])),
    { timeline, media, duration } = plan.film;
  assert.equal(plan.duration, 8);
  close(duration, timeline.duration);
  assert.ok(duration > 8 + 2 * 1.6 && duration < 8 + 2 * 1.6 + 2);
  assert.deepEqual(
    { shown: media.shown, dropped: media.dropped, shortened: media.shortened },
    { shown: 2, dropped: 0, shortened: false },
  );
});

test("within the film length the map gives way and the total stays exact", () => {
  for (const duration of [8, 15, 30]) {
    const project = automatic(
        journey([0, 1, 2, 3, 4, 4], { duration, mediaTime: "within" }),
      ),
      plan = prepareStory(project);
    assert.equal(plan.film.duration, duration);
    assert.equal(plan.project, project);
    assert.ok(plan.duration >= duration * 0.35 - 0.01);
    assert.ok(plan.film.cues.length > 0);
    // Every cue lies inside the film, in order.
    let previous = 0;
    for (const cue of plan.film.cues) {
      assert.ok(cue.start >= previous - 1e-9 && cue.end <= duration + 1e-9);
      previous = cue.start;
    }
  }
});

test("what does not fit is shortened first, then left out evenly, never the user's picks", () => {
  const stops = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4],
    project = journey(stops, { duration: 10, mediaTime: "within" });
  automatic(project);
  project.media[4].use = true;
  project.media[7].use = true;
  const { media, cues } = prepareStory(project).film;
  assert.ok(media.shortened);
  assert.ok(media.dropped > 0);
  assert.equal(media.shown + media.dropped, stops.length);
  assert.equal(media.droppedIds.length, media.dropped);
  for (const id of ["p4", "p7"]) assert.ok(cues.some((cue) => cue.id === id));
  // Every stop keeps about as many as any other.
  const perStop = new Map();
  for (const { item } of cues) {
    const stop = stops[Number(item.id.slice(1))];
    perStop.set(stop, (perStop.get(stop) ?? 0) + 1);
  }
  assert.ok(Math.max(...perStop.values()) - Math.min(...perStop.values()) <= 1);
  assert.ok(perStop.size >= 4);
  // A little shortening alone suffices for fewer photos.
  const few = automatic(
    journey([0, 1, 2], { duration: 8, mediaTime: "within" }),
  );
  const fitted = prepareStory(few).film;
  assert.equal(fitted.media.dropped, 0);
  for (const cue of fitted.cues) assert.ok(cue.seconds >= SHORTEST_SHOT - 0.02);
});

test("a film never exceeds what the encoder takes, however many photos", () => {
  const stops = Array.from({ length: 120 }, (_, i) => i % 5),
    { film, duration } = prepareStory(
      automatic(journey(stops, { duration: 60, photoSeconds: 2 })),
    );
  assert.ok(film.duration <= 90, `${film.duration}`);
  assert.ok(film.media.shown > 20 && film.media.dropped > 0);
  assert.ok(duration >= 60 * 0.5);
  // At the limit already, photos take some of the map's time instead.
  const full = prepareStory(automatic(journey([1, 2, 3], { duration: 90 })));
  assert.equal(full.film.media.shown, 3);
  assert.equal(full.film.duration, 90);
});

test("the longest film is one Story unless the user or the journey asks for more", () => {
  const stops = Array.from({ length: 40 }, (_, i) => i % 5),
    length = (settings) =>
      prepareStory(automatic(journey(stops, { photoSeconds: 3, ...settings })))
        .film.duration;
  close(length({ duration: 30 }), 60, 1e-5);
  close(length({ duration: 30, showOpening: true }), 60, 1e-5);
  close(length({ duration: 30, longestFilm: 90 }), 90, 1e-5);
  close(length({ duration: 90 }), 90, 1e-5);
});

test("what stands on the map leaves with it and returns after the pictures", () => {
  const plan = prepareStory(journey([1, 1], { duration: 15 })),
    { blocks, duration } = plan.film,
    [{ start, end, cues }] = blocks,
    at = (time) => filmState(plan, time, 1080, 1920).media?.cover ?? 0;
  assert.equal(at(start - 0.1), 0);
  assert.equal(at(cues[0].shown), 1);
  // It stays away while one picture replaces the other.
  assert.equal(at((cues[1].start + cues[1].shown) / 2), 1);
  assert.equal(at(end + 0.1), 0);
  let before = 0;
  for (let time = 0; time <= duration; time += 1 / 60) {
    const cover = at(time);
    assert.ok(Math.abs(cover - before) < 0.2, `jump at ${time.toFixed(2)}`);
    before = cover;
  }
  const opening = prepareStory(
    journey([1], { showOpening: true }, () => ({ place: { kind: "opening" } })),
  );
  assert.equal(filmState(opening, 0.5, 1080, 1920).media.titled, true);
});

test("pictures of the opening and the finale frame the journey", () => {
  const plan = prepareStory(
      journey([1, 1, 1], {}, (i) => ({
        place: {
          kind: ["opening", "stop", "finale"][i],
          ...(i === 1 && {
            stop: example.days[0].stops[0].id,
          }),
        },
      })),
    ),
    cues = plan.film.cues;
  assert.deepEqual(
    cues.map((cue) => cue.id),
    ["p0", "p1", "p2"],
  );
  // The film begins on the picture itself.
  assert.equal(cues[0].start, 0);
  assert.equal(cues[0].shown, 0);
  assert.ok(layersCoverMap(plan, filmState(plan, 0, 1080, 1920)));
  // The finale comes when the drive is over, before the closing zoom.
  const state = filmState(plan, cues[2].shown, 1080, 1920);
  assert.notEqual(state.phase, "outro");
  close(state.time, plan.duration - plan.outro, 1e-3);
  assert.equal(filmState(plan, plan.film.duration, 1080, 1920).statsOpacity, 1);
});

test("without a recap the film may end on its last picture", () => {
  const plan = prepareStory(
      journey([1], { outro: false }, () => ({ place: { kind: "finale" } })),
    ),
    cue = plan.film.cues[0];
  close(cue.leave, plan.film.duration, 1e-6);
  close(cue.end, plan.film.duration, 1e-6);
});

test("a photo of a moment appears where the car is then", () => {
  const day = example.days[0],
    point = day.trace[Math.floor(day.trace.length / 2)],
    plan = prepareStory(
      journey([0], {}, () => ({
        takenAt: point.time,
        lat: point.lat,
        lng: point.lng,
        place: { kind: "moment", time: point.time },
      })),
    ),
    state = filmState(plan, plan.film.cues[0].shown, 1080, 1920);
  close(state.position.lat, point.lat, 0.03);
  close(state.position.lng, point.lng, 0.03);
  // It has no marker of its own: it grows out of the car.
  assert.equal(plan.film.cues[0].point, null);
});

test("stops passed within a moment share a standstill, at the later one", () => {
  // The evening in Toulouse and its departure the next morning.
  const project = journey([1, 1]),
    departure = project.days[1].stops.find((stop) => stop.include);
  project.media[1].place = { kind: "stop", stop: departure.id };
  const plan = prepareStory(project);
  assert.equal(plan.film.blocks.length, 1);
  const entry = plan.days[1].storyStops.find(
    ({ stop }) => stop.id === departure.id,
  );
  assert.ok(plan.film.timeline.stops[0].at >= entry.time);
  // Separate standstills never overlap, even with long changes.
  const wide = prepareStory(
    journey([0, 1, 2, 3, 4], { duration: 6, mediaTransitionSeconds: 1.5 }),
  );
  wide.film.blocks.forEach((block, i, all) => {
    if (i) assert.ok(block.start >= all[i - 1].end - 1e-6);
  });
});

test("a photo from the morning after a night carries the name of the place", () => {
  const project = journey([1]),
    night = project.days[1].stops.find((stop) => /hotel/.test(stop.name));
  assert.equal(night.include, false);
  project.media[0].place = { kind: "stop", stop: night.id };
  const [cue] = prepareStory(project).film.cues;
  assert.equal(cue.words.title, "Toulouse");
});

test("files missing in this browser are left out before anything is timed", () => {
  const project = journey([1, 3]);
  setMediaSource({ has: (id) => id === "p1" });
  const { film } = prepareStory(project);
  assert.deepEqual(
    film.cues.map((cue) => cue.id),
    ["p1"],
  );
  setMediaSource(null);
  assert.equal(prepareStory(project).film.duration, 8);
});

test("a video plays for its setting but never past its end", () => {
  const video = (duration, trim = 0, seconds = null) =>
    prepareStory(
      journey([2], {}, () => ({ kind: "video", duration, trim, seconds })),
    ).film.cues[0];
  close(video(20).seconds, 3);
  close(video(20, 0, 5).seconds, 5);
  const short = video(4, 1.8);
  assert.ok(1.8 + short.end - short.start <= 4 + 1e-6);
  assert.ok(video(0.4).seconds >= 0.5);
});

test("words name the place once and stay through a row of pictures", () => {
  const plan = prepareStory(journey([2, 2, 4], { mediaText: "place-date" })),
    [block] = plan.film.blocks,
    name = plan.film.cues[0].words;
  assert.ok(name.title && name.detail);
  assert.equal(block.words.length, 1);
  const [run] = block.words,
    middle = (plan.film.cues[0].leave + plan.film.cues[0].end) / 2;
  assert.equal(wordsOpacity(run, middle), 1);
  assert.equal(wordsOpacity(run, run.start), 0);
  assert.equal(wordsOpacity(run, run.leave), 0);
});

test("captions win over place and date; unnamed stops stay unnamed", () => {
  const project = journey([1, 3], { mediaText: "place" }, (i) => ({
    caption: i ? "" : "  First swim ",
  }));
  project.days
    .flatMap((day) => day.stops)
    .find((stop) => stop.id === project.media[1].place.stop).name =
    "Stop · 41.3, 2.1";
  const { cues } = prepareStory(project).film;
  assert.deepEqual(cues[0].words, { title: "First swim", detail: "" });
  assert.deepEqual(cues[1].words, { title: "", detail: "" });
  assert.equal(mediaDate("2026-09-03", "en"), "3 September");
  assert.equal(mediaDate("2026-09-03", "de"), "3. September");
  assert.equal(mediaDate("2026-09-03", "pt-BR"), "3 de setembro");
});

test("moving in on a place keeps the car where it is in the frame", () => {
  const settings = { duration: 20, stopTiming: "custom", stopPause: 0 },
    still = prepareStory(journey([2], settings)),
    closer = prepareStory(
      journey([2], { ...settings, mediaCamera: "closeup" }),
    ),
    cue = closer.film.cues[0],
    before = filmState(still, still.film.cues[0].shown, 1080, 1920),
    during = filmState(closer, cue.shown, 1080, 1920);
  assert.ok(during.zoom > before.zoom + 1);
  assert.ok(during.zoom <= 11.5 + 1e-9);
  const a = markerPoint(null, before, 1080, 1920),
    b = markerPoint(null, during, 1080, 1920);
  close(a.x, b.x, 0.5);
  close(a.y, b.y, 0.5);
  // The camera neither jumps in nor out.
  let zoom = null;
  for (let t = cue.start - 2; t < cue.end + 2; t += 1 / 60) {
    const next = filmState(closer, t, 1080, 1920).zoom;
    if (zoom !== null)
      assert.ok(Math.abs(next - zoom) < 0.12, `${next - zoom}`);
    zoom = next;
  }
});

test("landscape photos pan or are shown whole in a portrait film", () => {
  const cue = (fields = {}) => ({
      kind: "photo",
      motion: "gentle",
      fit: "cover",
      fitChosen: false,
      start: 0,
      end: 2.1,
      order: 0,
      item: { focusX: 0.5, focusY: 0.5 },
      ...fields,
    }),
    frame = 9 / 16;
  assert.equal(pictureFit(cue(), 3 / 4, frame), "cover");
  assert.equal(pictureFit(cue(), 4 / 3, frame), "pan");
  assert.equal(pictureFit(cue(), 3 / 2, frame), "pan");
  assert.equal(pictureFit(cue(), 16 / 9, frame), "contain");
  assert.equal(pictureFit(cue({ motion: "none" }), 4 / 3, frame), "contain");
  assert.equal(pictureFit(cue({ kind: "video" }), 16 / 9, frame), "contain");
  assert.equal(pictureFit(cue({ fit: "contain" }), 3 / 4, frame), "contain");
  assert.equal(pictureFit(cue({ fitChosen: true }), 16 / 9, frame), "pan");
  assert.equal(
    pictureFit(cue({ fitChosen: true, motion: "none" }), 16 / 9, frame),
    "cover",
  );
});

test("a moving picture always covers its frame and keeps its focus in view", () => {
  for (const motion of ["none", "gentle", "lively"])
    for (const order of [0, 1, 2, 3])
      for (const [width, height] of [
        [3000, 4000],
        [4000, 3000],
        [4000, 2250],
        [2000, 2000],
      ])
        for (const focus of [0, 0.3, 1]) {
          const cue = {
              kind: "photo",
              motion,
              fit: "cover",
              fitChosen: true,
              start: 1,
              end: 4,
              order,
              item: { focusX: focus, focusY: focus },
            },
            fit = pictureFit(cue, width / height, 9 / 16);
          let previous = null;
          for (let t = 1; t <= 4; t += 0.05) {
            const r = pictureRect(cue, t, { width, height }, 1080, 1920, fit);
            assert.ok(r.x <= 1e-6 && r.y <= 1e-6);
            assert.ok(r.x + r.width >= 1080 - 1e-6);
            assert.ok(r.y + r.height >= 1920 - 1e-6);
            const x = r.x + focus * r.width;
            assert.ok(x > -40 && x < 1120, `focus at ${x}`);
            if (previous)
              assert.ok(Math.hypot(r.x - previous.x, r.y - previous.y) < 14);
            previous = r;
          }
        }
});

test("cards and instant photos stay inside the free part of a Story", () => {
  for (const [width, height] of [
    [1080, 1920],
    [1920, 1080],
    [1080, 1080],
  ])
    for (const style of ["card", "polaroid"])
      for (const aspect of [0.45, 0.75, 1, 1.5, 2.6]) {
        const cue = {
            id: `x${aspect}`,
            style,
            order: 1,
            first: false,
            last: true,
            words: { title: "Pau", detail: "" },
          },
          card = cardRect(cue, aspect, width, height),
          area = safeArea(width, height),
          slack = 0.03 * Math.min(width, height);
        assert.ok(card.x >= area.x - slack && card.y >= area.y - slack);
        assert.ok(card.x + card.width <= area.x + area.width + slack);
        assert.ok(card.y + card.height <= area.y + area.height + slack);
        assert.ok(Math.abs(card.rotation) <= (3 * Math.PI) / 180);
        assert.deepEqual(card, cardRect(cue, aspect, width, height));
      }
});

test("every moment of a block is one change or one resting picture", () => {
  const plan = prepareStory(journey([2, 2, 4]));
  for (let t = 0; t < plan.film.duration; t += 1 / 60) {
    const block = blockAt(plan, t);
    if (!block) continue;
    const change = changeAt(block, t);
    assert.ok(change.progress >= 0 && change.progress <= 1);
    assert.ok(change.to || change.leaving);
    if (!change.name) assert.ok(change.to && !change.from);
  }
  const [cue, next] = plan.film.cues;
  assert.equal(changeAt(blockAt(plan, cue.start), cue.start).progress, 0);
  assert.equal(changeAt(blockAt(plan, next.start), next.start).from.id, cue.id);
  // Only full pictures at rest or between each other hide the map.
  const covers = (t) => layersCoverMap(plan, filmState(plan, t, 1080, 1920));
  assert.equal(covers((cue.start + cue.shown) / 2), false);
  assert.equal(covers(cue.shown + 0.01), true);
  assert.equal(covers((next.start + next.shown) / 2), true);
  assert.equal(covers(next.leave + 0.1), false);
});

test("the film's own fades cover its first and last frame completely", () => {
  const plan = prepareStory(
      journey([], { filmStart: "black", filmEnd: "white" }),
    ),
    last = plan.film.duration - 1 / 30;
  assert.deepEqual(edgeAmount(plan, 0), { kind: "black", amount: 1 });
  assert.equal(edgeAmount(plan, last).amount, 1);
  assert.equal(edgeAmount(plan, last).kind, "white");
  assert.equal(edgeAmount(plan, 4), null);
  assert.equal(edgeAmount(prepareStory(journey([])), 0), null);
});

test("planning is repeatable and leaves the project alone", () => {
  const project = automatic(
      journey([0, 1, 2, 3, 3, 4], { mediaTime: "within", duration: 10 }),
    ),
    copy = structuredClone(project),
    shape = (plan) =>
      plan.film.cues.map(({ id, start, shown, leave, end }) => [
        id,
        start,
        shown,
        leave,
        end,
      ]);
  assert.deepEqual(shape(prepareStory(project)), shape(prepareStory(project)));
  assert.deepEqual(project, copy);
  const plan = prepareStory(project),
    at = prepareFilm(project).intro + 1;
  close(plan.film.timeline.mapTime(storyTime(plan, at)), at, 1e-6);
});
