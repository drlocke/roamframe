import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createProject,
  defaults,
  MAX_FILM_SECONDS,
  validateProject,
} from "../public/model.js";
import { prepareFilm } from "../public/film-plan.js";
import { filmState, prepareStory } from "../public/film-story.js";
import { filmTimeline } from "../public/film-time.js";
import {
  chapterCues,
  cueFrame,
  dayCards,
  openingContent,
  sharedBlock,
  titleInserts,
} from "../public/film-titles.js";
import {
  countedFigure,
  countSeconds,
  overviewContent,
  travelledContent,
} from "../public/overview-card.js";
import { entrance, fitText, TEXT_STYLES } from "../public/film-type.js";
import { getTripStats, odometerReading } from "../public/trip-stats.js";

const saved = JSON.parse(
  await readFile(
    new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
  ),
).project;
const example = (settings = {}, change = () => {}) => {
  const project = structuredClone(saved);
  Object.assign(project.settings, settings);
  change(project);
  return validateProject(project);
};
/** A drive of `count` short days in the hills of the Scottish Borders. */
function manyDays(count, settings) {
  const days = Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.UTC(2026, 5, 1 + i)).toISOString().slice(0, 10),
      at = (hour, k) => ({
        lat: 55.5 + (i + k) * 0.05,
        lng: -2.8,
        time: `${date}T${String(hour).padStart(2, "0")}:00:00.000Z`,
      });
    return {
      date,
      included: true,
      title: `Chapter ${i + 1}`,
      caption: "",
      trace: [at(9, 0), at(12, 0.5), at(17, 1)],
      stops: [],
      activities: [],
    };
  });
  const project = createProject(days, "My new journey");
  project.settings = { ...defaults, ...settings };
  return validateProject(project);
}
/** Stands in for a canvas: every character is half as wide as it is high. */
const ruler = {
  font: "",
  measureText(text) {
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)[1]);
    return { width: [...text].length * size * 0.5 };
  },
};

test("The map waits for the opening title and for a longer recap, and only then", () => {
  assert.deepEqual(titleInserts(prepareFilm(example())), []);
  for (const intro of [true, false]) {
    const plan = prepareStory(
      example({ intro, showOpening: true, openingSeconds: 2, recapSeconds: 1 }),
    );
    assert.equal(plan.film.duration - plan.duration > 2.99, true);
    const start = filmState(plan, 0, 1080, 1920),
      waiting = filmState(plan, 1.9, 1080, 1920),
      later = filmState(plan, 3.2, 1080, 1920),
      end = filmState(plan, plan.film.duration - 0.99, 1080, 1920);
    assert.deepEqual(waiting.center, start.center);
    assert.equal(waiting.zoom, start.zoom);
    assert.notEqual(later.time, start.time);
    assert.equal(end.time, plan.duration);
  }
});

test("A film at the encoder's limit is not made longer by its titles", () => {
  const plan = prepareStory(
    example({ duration: 90, showOpening: true, recapSeconds: 5 }),
  );
  assert(plan.film.duration <= MAX_FILM_SECONDS);
});

test("The opening never names a place the journey has yet to reach", () => {
  const content = (settings, title) =>
    openingContent(
      prepareFilm(
        example(settings, (p) => {
          if (title) p.title = title;
        }),
      ),
    );
  assert.deepEqual(content(), {
    headline: "September 2026",
    dates: "01–04 SEPTEMBER",
  });
  assert.equal(content({}, "Barcelona at last").headline, "September 2026");
  assert.equal(content({}, "My new journey").headline, "September 2026");
  // The departure is no secret, and neither is part of another word.
  assert.equal(content({}, "Leaving Bordeaux").headline, "Leaving Bordeaux");
  assert.equal(content({}, "Valenciana").headline, "Valenciana");
  assert.deepEqual(content({ textStyle: "bold" }, "DEMO · South by car"), {
    headline: "South by car",
    dates: "1–4 September 2026",
  });
  // The user's own words are shown as written.
  assert.equal(
    content({ openingText: "  To   Valencia " }).headline,
    "To Valencia",
  );
  assert.deepEqual(content({ countryLanguage: "de" }), {
    headline: "September 2026",
    dates: "1.–4. SEPTEMBER",
  });
});

test("Each day gets its card at its start, gone before the next and the recap", () => {
  const plan = prepareStory(
      example({ duration: 30, dayCards: "date", showOpening: true }),
    ),
    cards = dayCards(plan);
  assert.deepEqual(
    cards.map(({ text }) => text),
    [
      "Tue 1 September",
      "Wed 2 September",
      "Thu 3 September",
      "Fri 4 September",
    ],
  );
  assert(cards[0].start >= plan.project.settings.openingSeconds);
  cards.forEach((card, i) => {
    const state = filmState(plan, card.start + 0.01, 1080, 1920);
    assert.equal(state.dayIndex, i);
    assert(card.end - card.start > 1.5 && card.end - card.start < 2);
    assert(!card.joins);
    if (cards[i + 1]) assert(card.end < cards[i + 1].start);
  });
  assert.notEqual(
    filmState(plan, cards.at(-1).end - 0.01, 1080, 1920).phase,
    "outro",
  );
});

test("Cards say the number, the chapter or the date of the day", () => {
  const texts = (settings, change) =>
    dayCards(prepareStory(example({ duration: 30, ...settings }, change))).map(
      ({ text }) => text,
    );
  assert.deepEqual(texts({ dayCards: "day", countryLanguage: "pt-BR" }), [
    "Dia 1",
    "Dia 2",
    "Dia 3",
    "Dia 4",
  ]);
  const untitled = (p) => {
    p.days[0].title = "Along the river";
    p.days[1].title = "";
  };
  assert.deepEqual(texts({ dayCards: "title" }, untitled).slice(0, 2), [
    "Along the river",
    "Wed 2 September",
  ]);
  // With the chapter text on screen the card does not repeat its title.
  assert.equal(
    texts({ dayCards: "title", showCaptions: true }, untitled)[0],
    "Tue 1 September",
  );
  assert.deepEqual(texts({ dayCards: "none" }), []);
});

test("Short days change one steady card, at a pace that can be read", () => {
  for (const count of [6, 45]) {
    const plan = prepareStory(
        manyDays(count, { duration: 8, dayCards: "day" }),
      ),
      cards = dayCards(plan);
    assert(cards.length > 3);
    for (let i = 1; i < cards.length; i++) {
      assert(cards[i].joined && cards[i - 1].joins);
      assert.equal(cards[i].start, cards[i - 1].end);
      assert(cards[i].start - cards[i - 1].start > 0.69);
    }
    // The background stands still while the text changes. The old text is gone
    // before the new one comes, so two of them never lie on top of each other.
    const step = 1 / 240;
    let before = null,
      empty = 0,
      longest = 0;
    for (let t = cards[0].start + 0.5; t < cards.at(-1).end - 0.4; t += step) {
      const { shown, presence, shift } = cueFrame(cards, t, "rise"),
        ink = shown[0]?.alpha ?? 0;
      assert(shown.length <= 1);
      assert.equal(presence, 1);
      assert.equal(shift, 0);
      if (before !== null) assert(Math.abs(ink - before) < 0.06, `${ink}`);
      before = ink;
      empty = ink < 0.3 ? empty + step : 0;
      longest = Math.max(longest, empty);
    }
    assert(longest < 0.2, `without text for ${longest} s`);
  }
});

test("The ground behind the text follows it from one size to the next", () => {
  const plan = prepareStory(manyDays(6, { duration: 8, dayCards: "day" })),
    cards = dayCards(plan);
  let last = null;
  for (let t = cards[0].start; t < cards.at(-1).end; t += 1 / 240) {
    const { from, to, turn } = cueFrame(cards, t, "rise"),
      place = from.index + (to.index - from.index) * turn;
    if (last !== null)
      assert(place >= last - 1e-9 && place - last < 0.05, `${last} ${place}`);
    last = place;
  }
  assert.equal(last, cards.at(-1).index);
});

test("Texts at one edge share a ground that grows and shrinks smoothly", () => {
  const counter = (alpha) => ({ top: 90, bottom: 110, right: 300, alpha }),
    card = (alpha) => ({ top: 10, bottom: 50, right: 500, alpha });
  assert.equal(sharedBlock([null, false, counter(0)]), null);
  assert.deepEqual(sharedBlock([counter(1), null]), counter(1));
  assert.deepEqual(sharedBlock([counter(1), card(1)]), {
    top: 10,
    bottom: 110,
    right: 500,
    alpha: 1,
  });
  // Whichever of the two leaves, the other's ground is what remains.
  for (const at of [
    (alpha) => sharedBlock([counter(alpha), card(1)]),
    (alpha) => sharedBlock([counter(1), card(alpha)]),
  ])
    for (let alpha = 0; alpha < 1; alpha += 0.01) {
      const [a, b] = [at(alpha), at(alpha + 0.01)];
      for (const key of ["top", "bottom", "right"])
        assert(Math.abs(a[key] - b[key]) < 6, `${key} at ${alpha}`);
    }
});

test("A card waits until the pictures of its day have left the map", () => {
  const plan = prepareStory(example({ duration: 30, dayCards: "day" })),
    second = dayCards(plan)[1].start,
    withPictures = {
      ...plan,
      film: {
        timeline: filmTimeline(plan.duration, [
          { kind: "photo", at: second + 0.2, hold: 3, ramp: 0.5 },
        ]),
      },
    };
  withPictures.film.duration = withPictures.film.timeline.duration;
  const [stop] = withPictures.film.timeline.stops,
    card = dayCards(withPictures)[1];
  assert(card.start >= stop.end);
  assert(card.end - card.start > 1.5);
});

test("Chapter text stays all day and changes without a gap", () => {
  const plan = prepareStory(
      example({ duration: 15, showCaptions: true }, (p) => {
        p.days[2].caption = "";
      }),
    ),
    titles = chapterCues(plan, "title"),
    captions = chapterCues(plan, "caption");
  assert.equal(titles.length, 4);
  assert.equal(titles[0].start, 0);
  for (let t = 1; t < titles.at(-1).end - 0.5; t += 0.05)
    assert.equal(cueFrame(titles, t, "fade").presence, 1);
  // A day without a caption shows none, not the previous day's.
  assert.deepEqual(
    captions.map(({ index }) => index),
    [0, 1, 3],
  );
  const silent = (titles[2].start + titles[2].end) / 2;
  assert.equal(cueFrame(captions, silent, "fade").shown.length, 0);
  assert.deepEqual(chapterCues(prepareStory(example()), "title"), []);
});

test("A long title shrinks, then breaks, and never leaves its column", () => {
  const face = TEXT_STYLES.editorial.headline,
    fit = (text, options) =>
      fitText(ruler, text, face, {
        width: 864,
        size: 112,
        min: 54,
        lines: 4,
        ...options,
      });
  assert.deepEqual(fit("Summer 2026").rows, ["Summer 2026"]);
  assert.equal(fit("Summer 2026").size, 112);
  for (const text of [
    "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichenverleihungsurkunde",
    "Unsere große Sommerferienrundreise durch Mittelgebirge und Küstenlandschaften",
    "🚗".repeat(40),
    "👨‍👩‍👧‍👦".repeat(10),
  ]) {
    const { rows, size, height } = fit(text, { height: 480 });
    assert(rows.length <= 4 && size >= 54 && height <= 480);
    for (const row of rows)
      assert(ruler.measureText.call({ font: `${size}px x` }, row).width <= 864);
    // No emoji is cut in half: no line starts or ends with a joiner.
    for (const row of rows) assert(!/^\u200d|\u200d-?$/.test(row));
  }
  const compound = fit(
    "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichenverleihungsurkunde",
  );
  assert(compound.rows.slice(0, -1).every((row) => row.endsWith("-")));
  assert.equal(
    compound.rows.map((row) => row.replace(/-$/, "")).join(""),
    "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichenverleihungsurkunde",
  );
  // Lines of two are balanced instead of leaving one word behind.
  const [first, second] = fit("The long road down to the sea", {
    size: 80,
    min: 80,
  }).rows;
  assert(second.length > first.length * 0.6);
  // What cannot fit is cut with an ellipsis.
  assert.match(fit("word ".repeat(60), { lines: 2 }).rows.at(-1), /…$/);
});

test("Text arrives softly and comes to rest exactly", () => {
  let last = { alpha: 0, shift: Infinity };
  for (let t = 0; t <= 0.6; t += 1 / 60) {
    const frame = entrance("rise", t, 0.5);
    assert(frame.alpha >= last.alpha && frame.shift <= last.shift);
    last = frame;
  }
  assert.deepEqual(last, { alpha: 1, shift: 0 });
  assert.equal(entrance("fade", 0.1, 0.5).shift, 0);
  assert.deepEqual(entrance("none", 0, 0.5), { alpha: 1, shift: 0 });
});

test("Recap numbers count up at their final length and rest on the exact value", () => {
  for (const [text, language, length] of [
    ["1,234", "en", 5],
    ["12.480", "de", 6],
    ["971", "en", 3],
  ]) {
    let last = 0;
    for (let share = 0; share < 1; share += 0.02) {
      const shown = countedFigure(text, share, language),
        value = Number(shown.replace(/\D/g, ""));
      assert.equal(shown.length, length);
      assert(value >= last && value <= Number(text.replace(/\D/g, "")));
      last = value;
    }
    assert.equal(countedFigure(text, 1, language), text);
  }
  assert.equal(countedFigure("4", 0, "en"), "0");
  for (const settings of [{}, { duration: 30 }, { recapSeconds: 3 }]) {
    const plan = prepareStory(example(settings)),
      rest =
        plan.film.duration -
        (plan.duration - plan.outro + plan.endingZoomDuration) -
        countSeconds(plan);
    assert(rest > 1.19, `the numbers rest for ${rest} s`);
  }
});

test("The counter and the recap agree about a flight, and the recap names it", () => {
  const date = "2026-05-09",
    at = (lat, lng, time) => ({ lat, lng, time: `${date}T${time}:00.000Z` });
  const project = createProject(
    [
      {
        date,
        included: true,
        title: "",
        caption: "",
        trace: [
          at(43.63, 1.37, "08:00"),
          at(43.64, 1.36, "08:20"),
          at(55.95, -3.36, "10:30"),
          at(55.94, -3.3, "11:00"),
        ],
        stops: [],
        activities: [
          {
            start: at(0, 0, "08:20").time,
            end: at(0, 0, "10:30").time,
            mode: "flight",
          },
        ],
      },
    ],
    "Edinburgh",
  );
  const plan = prepareStory(project),
    stats = getTripStats(project, plan),
    distance = overviewContent(project, plan, stats).distance,
    end = filmState(plan, plan.film.duration, 1080, 1920);
  assert.equal(odometerReading(plan, end).distance, distance);
  assert.match(travelledContent(plan, "km"), /^1,4\d\d km by plane$/);
  project.settings.countryLanguage = "de";
  assert.match(travelledContent(plan, "km"), /^1\.4\d\d km mit dem Flugzeug$/);
  project.settings.showModes = false;
  assert.equal(travelledContent(plan, "km"), "");
  // A journey by car alone has nothing to add.
  assert.equal(travelledContent(prepareStory(example()), "km"), "");
});
