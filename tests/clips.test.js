import test from "node:test";
import assert from "node:assert/strict";
import {
  coarseSeconds,
  dayClips,
  filmParts,
  plannedClips,
  progressMeter,
} from "../public/clips.js";
import { createProject, mediaItem, validateProject } from "../public/model.js";
import { chapterStart } from "../public/film-plan.js";
import { filmTimeline } from "../public/film-time.js";
import { prepareStory, storyTime } from "../public/film-story.js";
import { videoBitrate, MAX_FILE_BYTES } from "../public/video-format.js";

/** An invented drive along the Pyrenees, about 90 km a day. */
function journey(days, settings = {}) {
  const project = createProject(
    Array.from({ length: days }, (_, d) => {
      const date = `2026-06-${String(d + 1).padStart(2, "0")}`,
        trace = Array.from({ length: 41 }, (_, i) => ({
          lat: 42.8 + Math.sin((d * 40 + i) / 9) * 0.12,
          lng: -1.6 + (d + i / 40) * 1.1,
          time: `${date}T${String(8 + Math.floor(i / 5)).padStart(2, "0")}:${String((i % 5) * 12).padStart(2, "0")}:00+02:00`,
        }));
      return {
        date,
        included: true,
        title: `Chapter ${d + 1}`,
        caption: "",
        trace,
        activities: [],
        stops: [0, 20, 40].map((i) => ({
          id: `stop-${d}-${i}`,
          name: `Village ${d}-${i}`,
          lat: trace[i].lat,
          lng: trace[i].lng,
          arrival: trace[i].time,
          durationMinutes: 45,
          include: null,
        })),
      };
    }),
    "Along the Pyrenees",
  );
  Object.assign(project.settings, settings);
  return project;
}
const dayStarts = (plan) =>
  plan.days
    .slice(1)
    .map(({ date }) => storyTime(plan, chapterStart(plan, date)));
function assertSeamless(parts, plan, limit, fps) {
  assert.equal(parts[0].from, 0);
  assert.equal(parts.at(-1).to, plan.film.duration);
  let frames = 0;
  parts.forEach((part, i) => {
    if (i) assert.equal(part.from, parts[i - 1].to);
    assert.ok(part.to - part.from <= limit + 1 / fps, `part ${i} is too long`);
    // Cuts lie on frames, so no frame is missing or shown twice.
    const first = part.from * fps;
    assert.ok(Math.abs(first - Math.round(first)) < 1e-6);
    frames += Math.round((part.to - part.from) * fps);
  });
  assert.equal(frames, Math.round(plan.film.duration * fps));
}

test("a film within the limit stays in one piece", () => {
  const plan = prepareStory(journey(2, { duration: 15 }));
  assert.deepEqual(filmParts(plan, 15), [{ from: 0, to: 15 }]);
});

test("parts continue each other frame by frame and cut between days", () => {
  for (const [duration, limit, fps] of [
    [60, 15, 30],
    [90, 30, 24],
    [90, 60, 60],
  ]) {
    const plan = prepareStory(journey(6, { duration, fps })),
      parts = filmParts(plan, limit, fps),
      starts = dayStarts(plan);
    assertSeamless(parts, plan, limit, fps);
    for (const { from } of parts.slice(1))
      assert.ok(
        starts.some((start) => Math.abs(start - from) <= 1 / fps),
        `${duration}/${limit}: no day begins at ${from}`,
      );
  }
});

test("one long day is still cut, but not into its recap or a tiny rest", () => {
  const plan = prepareStory(journey(1, { duration: 60 })),
    parts = filmParts(plan, 15);
  assertSeamless(parts, plan, 15, 30);
  for (const { from, to } of parts) assert.ok(to - from >= 3);
  assert.ok(parts.at(-1).from <= 60 - plan.outro);
});

test("no cut falls into a photo or its transitions", () => {
  const plan = prepareStory(journey(3, { duration: 30 })),
    // Photos across every place where the film would otherwise be cut.
    inserts = [6, 13, 14.9, 20].map((at) => ({ at, hold: 5, ramp: 0.6 })),
    timeline = filmTimeline(plan.duration, inserts);
  plan.film = {
    duration: timeline.duration,
    timeline,
    // The transition reaches beyond the standstill on both sides.
    cues: inserts.map(({ start, end }) => ({
      start: start - 0.4,
      end: end + 0.4,
    })),
  };
  const parts = filmParts(plan, 15);
  assertSeamless(parts, plan, 15, 30);
  for (const { from } of parts.slice(1))
    for (const cue of plan.film.cues)
      assert.ok(
        from <= cue.start + 1 / 30 || from >= cue.end - 1 / 30,
        `cut at ${from} is inside ${cue.start}–${cue.end}`,
      );
});

test("a day series gives every day its own film, numbered, in one look", () => {
  const project = journey(5, {
      duration: 10,
      vehicle: "defender",
      paint: "#b74636",
      openingText: "Pyrenees",
      endingTitle: "Our summer",
      dayCards: "day",
    }),
    before = JSON.stringify(project);
  project.days[1].included = false;
  const clips = dayClips(project);
  assert.equal(clips.length, 4);
  assert.deepEqual(
    clips.map(({ day, days, date }) => [day, days, date]),
    [
      [1, 4, "2026-06-01"],
      [2, 4, "2026-06-03"],
      [3, 4, "2026-06-04"],
      [4, 4, "2026-06-05"],
    ],
  );
  for (const clip of clips) {
    validateProject(clip.project);
    const plan = prepareStory(clip.project),
      { settings } = clip.project;
    assert.equal(plan.film.duration, 10);
    assert.deepEqual(
      plan.days.map(({ date }) => date),
      [clip.date],
    );
    for (const key of ["vehicle", "paint", "style", "routeColor"])
      assert.equal(settings[key], project.settings[key]);
    assert.equal(settings.openingText, `Pyrenees · Day ${clip.day} of 4`);
    assert.equal(settings.endingTitle, "");
    // The day's own card says which day of the journey it is.
    assert.equal(settings.dayCards, "title");
    assert.equal(clip.project.days[0].title, `Day ${clip.day} of 4`);
  }
  assert.deepEqual(
    clips.map(({ ending }) => ending),
    [null, null, null, project],
  );
  project.days[1].included = true;
  assert.equal(JSON.stringify(project), before, "the journey is untouched");
});

test("a series follows the film's language and has no recap without a closing", () => {
  const clips = dayClips(
    journey(3, { countryLanguage: "de", outro: false, dayCards: "none" }),
  );
  assert.equal(clips[1].project.settings.openingText, "Tag 2 von 3");
  assert.equal(clips[1].project.settings.dayCards, "none");
  assert.equal(clips[1].project.days[0].title, "Chapter 2");
  assert.ok(clips.every(({ ending }) => ending === null));
});

test("days without a route are left out, and one day needs no series", () => {
  const project = journey(3, { clips: "days" });
  project.days[1].trace = [];
  assert.deepEqual(
    dayClips(project).map(({ date }) => date),
    ["2026-06-01", "2026-06-03"],
  );
  project.days.splice(1);
  project.endDate = project.startDate;
  const [clip, ...others] = plannedClips(project, prepareStory(project));
  assert.equal(others.length, 0);
  assert.equal(clip.kind, "film");
  assert.equal(clip.project, project);
});

test("photos and videos stay with their day", () => {
  const project = journey(3);
  project.media = [
    mediaItem({ id: "dated", takenAt: "2026-06-02T10:00:00+02:00" }),
    mediaItem({ id: "stopped", place: { kind: "stop", stop: "stop-2-20" } }),
    mediaItem({
      id: "moved",
      takenAt: "2026-06-01T10:00:00+02:00",
      place: { kind: "moment", time: "2026-06-03T09:00:00+02:00" },
    }),
    mediaItem({ id: "opening", place: { kind: "opening" } }),
    mediaItem({ id: "finale", place: { kind: "finale" } }),
    mediaItem({ id: "placed", lat: 42.8, lng: 0.1 }),
    mediaItem({ id: "elsewhen", takenAt: "2025-01-01T10:00:00+02:00" }),
  ];
  assert.deepEqual(
    dayClips(project).map((clip) => clip.project.media.map(({ id }) => id)),
    [["opening"], ["dated", "placed"], ["stopped", "moved", "finale"]],
  );
});

test("the planned files are numbered and carry their lengths", () => {
  const project = journey(4, { duration: 60, clips: "parts", clipSeconds: 30 }),
    plan = prepareStory(project),
    parts = plannedClips(project, plan);
  assert.ok(parts.length >= 2);
  assert.ok(parts.every((part) => part.project === project));
  assert.deepEqual(
    parts.map(({ kind, number }) => [kind, number]),
    parts.map((_, i) => ["part", i + 1]),
  );
  assert.ok(
    Math.abs(parts.reduce((sum, { seconds }) => sum + seconds, 0) - 60) < 1e-9,
  );
  project.settings.clips = "days";
  assert.deepEqual(
    plannedClips(project, plan).map(({ kind, number }) => [kind, number]),
    [1, 2, 3, 4].map((day) => ["day", day]),
  );
});

test("the time left appears only once the speed is known", () => {
  const meter = progressMeter([10, 30]);
  assert.equal(meter.update(0, 0, 0).left, null);
  assert.equal(meter.update(0, 0.5, 1000).left, null, "too early to tell");
  let state;
  for (let now = 1250; now <= 4000; now += 250)
    state = meter.update(0, now / 4000, now);
  // 10 of 40 seconds took 4 s, so the other 30 take 12 s.
  assert.ok(Math.abs(state.progress - 0.25) < 1e-9);
  assert.ok(Math.abs(state.left - 12) < 1.5, `${state.left}`);
  assert.equal(meter.update(1, 1, 16000).progress, 1);
});

test("the time left is told in steps that do not flicker", () => {
  assert.deepEqual(
    [3, 8, 12, 41, 57, 100, 240].map(coarseSeconds),
    [0, 10, 10, 40, 60, 120, 240],
  );
});

test("the longest film at every quality fits the file limit and Instagram", () => {
  for (const fps of [24, 30, 60])
    for (const quality of ["standard", "high"])
      for (const [width, height] of [
        [1080, 1920],
        [1920, 1080],
        [1080, 1080],
        [720, 1280],
      ]) {
        const bitrate = videoBitrate({ width, height, fps, quality });
        // A quarter more than asked for still fits.
        assert.ok((bitrate * 90 * 1.25) / 8 <= MAX_FILE_BYTES);
        assert.ok(bitrate <= 25e6, "Instagram's highest bit rate");
        if (fps <= 30)
          assert.ok((bitrate * 60) / 8 <= 100e6, "Instagram's file size");
      }
});
