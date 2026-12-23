/** Film time and map time.
 *
 * The map's own film (film-plan.js) is planned as if nothing interrupted it.
 * Photos, videos and titles are inserted into it: around an insert the map's
 * clock slows to a standstill, waits, and picks up speed again. The camera, the
 * labels and the car stay exactly as planned, only later, so an insert can
 * never make the map jump.
 *
 * An insert is `{ at, hold, ramp }`: the map time at which the clock stands
 * still, for how long, and the film seconds it takes to slow down before and to
 * speed up after it. */

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
/** Integral of 1 − smoothstep over [0, u]: map time passed while slowing down,
 * in units of the ramp. It ends at one half. */
const slowed = (u) => u - u ** 3 + u ** 4 / 2;

/** The clock of a film of `length` map seconds with `inserts` in it. Inserts at
 * the same map time wait one after the other within a single standstill. */
export function filmTimeline(length, inserts = []) {
  const stops = [];
  for (const insert of [...inserts].sort((a, b) => a.at - b.at)) {
    const at = clamp(insert.at, 0, length),
      previous = stops.at(-1);
    if (previous && at - previous.at < 1e-6) {
      previous.hold += insert.hold;
      previous.ramp = Math.max(previous.ramp, insert.ramp ?? 0);
      previous.inserts.push(insert);
    } else
      stops.push({
        at,
        hold: insert.hold,
        ramp: insert.ramp ?? 0,
        inserts: [insert],
      });
  }
  // A ramp passes half its length in map time. Neighbours share what lies
  // between them, and nothing slows down before the film begins or after it.
  stops.forEach((stop, i) => {
    const before = stop.at - (stops[i - 1]?.at ?? 0),
      after = (stops[i + 1]?.at ?? length) - stop.at;
    stop.slow = Math.min(stop.ramp, i ? before : before * 2);
    stop.rise = Math.min(stop.ramp, i < stops.length - 1 ? after : after * 2);
  });
  const pieces = [];
  let film = 0,
    map = 0;
  const add = (kind, seconds, mapSeconds) => {
    if (seconds <= 1e-9) return;
    pieces.push({ kind, film, map, seconds, mapSeconds });
    film += seconds;
    map += mapSeconds;
  };
  for (const stop of stops) {
    add("run", stop.at - stop.slow / 2 - map, stop.at - stop.slow / 2 - map);
    add("slow", stop.slow, stop.slow / 2);
    map = stop.at;
    // Where each insert of this standstill begins and ends on the film's clock.
    stop.start = film;
    let cursor = film;
    for (const insert of stop.inserts) {
      insert.start = cursor;
      insert.end = cursor + insert.hold;
      cursor = insert.end;
    }
    add("hold", stop.hold, 0);
    stop.end = film;
    add("rise", stop.rise, stop.rise / 2);
  }
  add("run", length - map, length - map);
  const duration = film;
  const pieceAt = (value, key, size) => {
    let low = 0,
      high = pieces.length - 1;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (value >= pieces[middle][key] + pieces[middle][size]) low = middle + 1;
      else high = middle;
    }
    return pieces[low];
  };
  return {
    duration,
    stops,
    /** Map seconds shown at `seconds` of the film. */
    mapTime(seconds) {
      if (!pieces.length || seconds <= 0) return 0;
      if (seconds >= duration) return length;
      const piece = pieceAt(seconds, "film", "seconds"),
        u = (seconds - piece.film) / piece.seconds;
      if (piece.kind === "hold") return piece.map;
      if (piece.kind === "run") return piece.map + (seconds - piece.film);
      return piece.kind === "slow"
        ? piece.map + slowed(u) * piece.seconds
        : piece.map + (0.5 - slowed(1 - u)) * piece.seconds;
    },
    /** First film second that shows map time `at`; with `after`, the moment
     * the map moves on from it. */
    filmTime(at, after = false) {
      if (at <= 0 && !after) return 0;
      if (at >= length && after) return duration;
      let low = 0,
        high = duration;
      for (let i = 0; i < 48; i++) {
        const middle = (low + high) / 2,
          value = this.mapTime(middle);
        if (after ? value <= at + 1e-9 : value < at - 1e-9) low = middle;
        else high = middle;
      }
      return high;
    },
  };
}
