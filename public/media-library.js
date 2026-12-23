/** The files of the photos and videos in this tab's journey.
 *
 * They stay in this browser: in a database of their own, tied to the tab, and
 * are deleted with the session, when the journey no longer needs them, or a day
 * after the tab was last seen. The journey itself holds only what is known
 * about them (see `mediaItem` in model.js).
 *
 * The library is also the film's source of pixels (see media-source.js). What
 * it hands out is upright, in the picture's own proportions, and for a video
 * the very frame shown at that time. */
import { limits, mediaItem } from "./model.js";
import { mediaKind, readMediaMeta } from "./media-meta.js";
import { takenAt } from "./media-match.js";
import { graphicsLosses, onGraphicsLoss } from "./graphics.js";
import { number, t } from "./i18n.js";

export const MEDIA_DB = "roamframe-media";
export const OWNER_KEY = "roamframe-media-owner";
/** Files of a tab that was not seen for this long are deleted. */
export const MEDIA_TTL = 24 * 60 * 60 * 1000;
export const MAX_PHOTO_BYTES = 60 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024;
/** Whether an item is this very file. */
const isFile = (item, file) =>
  item.name === file.name.slice(0, 200) && item.bytes === file.size;
/** Whether two names follow one scheme but count on, as those of a burst do:
 * then the same capture time does not make them the same picture. */
export function nextShot(a, b) {
  const stem = (name) => name.replace(/\.[^.]*$/, "").toLowerCase(),
    scheme = (name) => stem(name).replace(/\d+/g, "#");
  return stem(a) !== stem(b) && scheme(a) === scheme(b);
}
const HEARTBEAT = 5 * 60 * 1000;
const THUMB_SIDE = 480;
/** Phones refuse larger canvases. */
const MAX_CANVAS_AREA = 16e6;
/** Video frames are handed out no larger than a full-screen Story can use. */
const FRAME_SHORT_SIDE = 1920;
const FRAME_LONG_SIDE = 3840;
/** Decoders are scarce on phones: this many videos stay open at a time, and an
 * unused one is closed after a while. A closed video opens again by itself. */
const OPEN_VIDEOS = 3;
const VIDEO_IDLE = 15000;
/** Tolerance for rounded frame times; a frame lasts at least four times this. */
const FRAME_EPSILON = 0.0005;
/** Reading on is faster than searching again up to this many seconds. */
const READ_AHEAD = 1;

const randomId = () =>
  crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
const abortError = () => new DOMException("Cancelled", "AbortError");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const megabytes = (bytes) =>
  bytes >= 1024 ** 3
    ? `${number(bytes / 1024 ** 3, { maximumFractionDigits: 1 })} GB`
    : `${number(Math.max(1, Math.round(bytes / 1024 ** 2)))} MB`;

// --------------------------------------------------------------------- pictures
function canvasOf(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}
/** `width` × `height` fitted into `maxSide`, never enlarged. */
function fitted(width, height, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
/** Scales down in halves: some browsers only look at four pixels at a time, and
 * a single large step would leave jagged edges and shimmering textures. */
function scaledDown(source, from, to) {
  let current = source,
    { width, height } = from;
  for (;;) {
    let next =
      width > to.width * 2
        ? { width: Math.ceil(width / 2), height: Math.ceil(height / 2) }
        : to;
    const area = next.width * next.height;
    if (area > MAX_CANVAS_AREA)
      next = fitted(
        next.width,
        next.height,
        Math.max(next.width, next.height) * Math.sqrt(MAX_CANVAS_AREA / area),
      );
    const { canvas, context } = canvasOf(next.width, next.height);
    context.drawImage(current, 0, 0, next.width, next.height);
    // Safari counts canvases it has not collected yet; empty ones are free.
    if (current !== source) current.width = current.height = 0;
    if (next.width <= to.width) return canvas;
    current = canvas;
    ({ width, height } = next);
  }
}
async function loadImage(blob) {
  const image = new Image(),
    url = URL.createObjectURL(blob);
  try {
    image.src = url;
    await image.decode();
    if (!image.naturalWidth) throw new Error("Empty picture.");
    return image;
  } finally {
    // The decoded image does not need its address any more.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
/** Whether this browser turns and scales a photo correctly while decoding it in
 * the background, tried once with a small picture stored on its side. */
let backgroundDecoding = null;
function decodesInBackground() {
  backgroundDecoding ??= (async () => {
    if (typeof createImageBitmap !== "function") return false;
    try {
      const { canvas, context } = canvasOf(32, 16);
      context.fillStyle = "#f00";
      context.fillRect(0, 0, 16, 16);
      context.fillStyle = "#00f";
      context.fillRect(16, 0, 16, 16);
      const jpeg = await new Promise((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 1),
        ),
        // An Exif block that says "turn right to see it upright".
        exif = Uint8Array.from([
          0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8,
          0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0,
        ]),
        sideways = new Blob([jpeg.slice(0, 2), exif, jpeg.slice(2)], {
          type: "image/jpeg",
        }),
        bitmap = await createImageBitmap(sideways, {
          imageOrientation: "from-image",
          resizeWidth: 8,
          resizeHeight: 16,
          resizeQuality: "high",
        }),
        check = canvasOf(8, 16);
      check.context.drawImage(bitmap, 0, 0);
      const pixel = (y) => check.context.getImageData(4, y, 1, 1).data,
        [top, bottom] = [pixel(2), pixel(13)];
      return (
        bitmap.width === 8 &&
        bitmap.height === 16 &&
        top[0] > 180 &&
        top[2] < 80 &&
        bottom[2] > 180 &&
        bottom[0] < 80
      );
    } catch {
      return false;
    }
  })();
  return backgroundDecoding;
}
/** An upright picture of at most `maxSide`. `size` is its upright full size. */
async function decodePhoto(blob, size, maxSide) {
  const to = fitted(size.width, size.height, maxSide);
  if (await decodesInBackground())
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: "from-image",
        resizeWidth: to.width,
        resizeHeight: to.height,
        resizeQuality: "high",
      });
      if (bitmap.width === to.width && bitmap.height === to.height)
        return bitmap;
      bitmap.close();
    } catch {
      // Some formats only work as an image element.
    }
  const image = await loadImage(blob);
  return scaledDown(
    image,
    { width: image.naturalWidth, height: image.naturalHeight },
    to,
  );
}
/** Decoded pictures, the least recently used of which make room. */
function pictureCache(limit) {
  const pictures = new Map(),
    weight = ({ width, height }) => width * height * 4;
  let used = 0;
  return {
    get(key) {
      const found = pictures.get(key);
      if (found) {
        pictures.delete(key);
        pictures.set(key, found);
      }
      return found;
    },
    set(key, picture) {
      this.delete(key);
      pictures.set(key, picture);
      used += weight(picture);
      // The film may still hold what is dropped here, so it is not closed.
      for (const oldest of pictures.keys()) {
        if (used <= limit || oldest === key) break;
        this.delete(oldest);
      }
    },
    delete(key) {
      const picture = pictures.get(key);
      if (!picture) return;
      used -= weight(picture);
      pictures.delete(key);
    },
    keys: () => [...pictures.keys()],
    clear() {
      pictures.clear();
      used = 0;
    },
  };
}

// ----------------------------------------------------------------------- videos
let codecs = null;
/** The video reader is large; only films with videos load it. */
const loadCodecs = () => (codecs ??= import("./vendor/media-codecs.mjs"));

/** Reads frames with the browser's decoder, one after the other while time moves
 * forward. Null when it cannot decode this file. */
async function decoderTrack(blob) {
  if (typeof VideoDecoder === "undefined") return null;
  const { BlobSource, Input, MATROSKA, MP4, QTFF, VideoSampleSink, WEBM } =
      await loadCodecs(),
    input = new Input({
      formats: [MP4, QTFF, WEBM, MATROSKA],
      source: new BlobSource(blob),
    });
  let samples = null,
    current = null,
    next = null;
  const pull = async () => (await samples.next()).value ?? null;
  async function stop() {
    const reading = samples;
    samples = null;
    current?.close();
    next?.close();
    current = next = null;
    await reading?.return();
  }
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) {
      input.dispose();
      return null;
    }
    const sink = new VideoSampleSink(track),
      first = Math.max(0, await track.getFirstTimestamp()),
      end =
        (await track.getDurationFromMetadata()) ??
        (await track.computeDuration());
    const reader = {
      width: await track.getDisplayWidth(),
      height: await track.getDisplayHeight(),
      first,
      duration: end,
      /** Whether the current frame is the one shown at `seconds`. */
      covers: (seconds) =>
        !!current &&
        current.timestamp <= seconds + FRAME_EPSILON &&
        (!next || next.timestamp > seconds + FRAME_EPSILON),
      async moveTo(seconds) {
        const target = seconds + FRAME_EPSILON;
        if (
          !current ||
          target < current.timestamp ||
          target > current.timestamp + READ_AHEAD
        ) {
          await stop();
          samples = sink.samples(target);
          current = await pull();
          next = current && (await pull());
          if (!current) throw new Error("No frame at this time.");
        }
        while (next && next.timestamp <= target) {
          current.close();
          current = next;
          next = null;
          try {
            next = await pull();
          } catch {
            // Damaged from here on: the last good frame stays.
          }
        }
      },
      draw: (context, width, height) =>
        current.draw(context, 0, 0, width, height),
      stop,
      async dispose() {
        await stop();
        input.dispose();
      },
    };
    // Some files only turn out to be unplayable when they are decoded.
    await reader.moveTo(first);
    return reader;
  } catch {
    await stop().catch(() => {});
    input.dispose();
    return null;
  }
}
/** The same with a video element, for what the decoder above cannot open. */
async function elementTrack(blob) {
  const video = document.createElement("video"),
    url = URL.createObjectURL(blob),
    event = (name, ms) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error("The video does not respond.")),
          ms,
        );
        video.addEventListener(
          name,
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true },
        );
        video.addEventListener(
          "error",
          () => {
            clearTimeout(timer);
            reject(new Error("The video cannot be played."));
          },
          { once: true },
        );
      });
  let position = null;
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const reader = {
    covers: (seconds) =>
      position !== null && Math.abs(position - seconds) < FRAME_EPSILON,
    async moveTo(seconds) {
      if (reader.covers(seconds)) return;
      const seeked = event("seeked", 10000);
      // `seeked` can come before the frame is ready to be drawn.
      const drawn = video.requestVideoFrameCallback
        ? new Promise((resolve) => video.requestVideoFrameCallback(resolve))
        : null;
      video.currentTime = Math.min(
        seconds + FRAME_EPSILON,
        Math.max(0, video.duration - 0.01),
      );
      await seeked;
      if (drawn) await Promise.race([drawn, wait(200)]);
      position = seconds;
    },
    draw: (context, width, height) =>
      context.drawImage(video, 0, 0, width, height),
    async stop() {},
    async dispose() {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    },
  };
  try {
    const loaded = event("loadedmetadata", 15000);
    video.src = url;
    await loaded;
    if (!video.videoWidth) throw new Error("There is no picture.");
    Object.assign(reader, {
      width: video.videoWidth,
      height: video.videoHeight,
      first: 0,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
    });
    // Phones only load frames once a video has played.
    if (video.readyState < 2)
      await Promise.race([video.play().catch(() => {}), wait(1500)]);
    video.pause();
    await reader.moveTo(0);
    return reader;
  } catch (error) {
    await reader.dispose();
    throw error;
  }
}
/** A video that hands out upright frames. Requests are answered one at a time;
 * for the preview only the latest counts. `onLate` is told when a frame arrived
 * after an older one was handed out in its place. */
async function openVideo(blob, onLate = () => {}) {
  const track = (await decoderTrack(blob)) ?? (await elementTrack(blob)),
    scale = Math.min(
      1,
      FRAME_SHORT_SIDE / Math.min(track.width, track.height),
      FRAME_LONG_SIDE / Math.max(track.width, track.height),
    ),
    width = Math.max(1, Math.round(track.width * scale)),
    height = Math.max(1, Math.round(track.height * scale)),
    // Some canvases take turns, so the frames handed out last stay intact.
    canvases = [];
  let turn = 0,
    shown = null,
    queue = Promise.resolve(),
    pending = null,
    wanted = null,
    late = false,
    idle = 0,
    disposed = false;
  const inTurn = (work) => {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };
  async function show(seconds) {
    if (disposed) throw abortError();
    if (!shown || shown.losses !== graphicsLosses() || !track.covers(seconds)) {
      await track.moveTo(seconds);
      const slot = (canvases[turn] ??= canvasOf(width, height));
      turn = (turn + 1) % 3;
      slot.context.clearRect(0, 0, width, height);
      track.draw(slot.context, width, height);
      shown = { canvas: slot.canvas, seconds, losses: graphicsLosses() };
    }
    clearTimeout(idle);
    idle = setTimeout(suspend, VIDEO_IDLE);
    return shown.canvas;
  }
  function suspend() {
    clearTimeout(idle);
    return inTurn(() => track.stop());
  }
  return {
    width,
    height,
    fullWidth: Math.round(track.width),
    fullHeight: Math.round(track.height),
    duration: track.duration,
    async frame(seconds, { exact = false, signal } = {}) {
      if (signal?.aborted) throw abortError();
      const time = Math.max(
        track.first,
        Math.min(track.duration || Infinity, Number(seconds) || 0),
      );
      if (exact)
        return inTurn(() => {
          if (signal?.aborted) throw abortError();
          return show(time);
        });
      if (shown && shown.losses !== graphicsLosses()) shown = null;
      if (shown && !pending && track.covers(time)) return shown.canvas;
      wanted = time;
      pending ??= inTurn(async () => {
        try {
          while (wanted !== null) {
            const target = wanted;
            wanted = null;
            await show(target);
          }
          return shown.canvas;
        } finally {
          pending = null;
          if (late) {
            late = false;
            onLate();
          }
        }
      });
      // While playing, a slightly older frame is better than a stutter. After a
      // jump it would be the wrong picture.
      if (shown && Math.abs(time - shown.seconds) < 0.5)
        return Promise.race([
          pending,
          wait(40).then(() => {
            if (pending) late = true;
            return shown.canvas;
          }),
        ]);
      return pending;
    },
    suspend,
    async dispose() {
      disposed = true;
      clearTimeout(idle);
      await inTurn(() => track.dispose());
      for (const { canvas } of canvases.filter(Boolean))
        canvas.width = canvas.height = 0;
    },
  };
}

// ---------------------------------------------------------------------- storage
const done = (transaction) =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = transaction.onabort = () =>
      reject(transaction.error ?? new Error("The database gave up."));
  });
const answer = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(MEDIA_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      // A file belongs to every tab that links to it: duplicating a tab, or
      // restoring a backup in another one, does not copy gigabytes.
      db.createObjectStore("files", { keyPath: "id" });
      db.createObjectStore("details", { keyPath: "id" });
      db.createObjectStore("owners", { keyPath: "id" });
      const links = db.createObjectStore("links", { keyPath: ["owner", "id"] });
      links.createIndex("owner", "owner");
      links.createIndex("id", "id");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("The database is in use."));
  });
}

/** Creates the library of this tab. `onChange` is called when files became
 * available after they were asked for, and `onFrame` when a better video frame
 * is ready than the one handed out. */
export function mediaLibrary({
  session = globalThis.sessionStorage,
  onChange = () => {},
  onFrame = () => {},
} = {}) {
  /** What is known about each available file; `blob` only without a database. */
  const entries = new Map(),
    videos = new Map(),
    decoding = new Map(),
    small =
      (navigator.deviceMemory ?? 8) <= 4 ||
      matchMedia("(pointer: coarse)").matches,
    pictures = pictureCache((small ? 96 : 320) * 1024 * 1024);
  let db = null,
    loaded = false,
    owner = "",
    claimed = Promise.resolve();

  const remember = (id, details) =>
    entries.set(id, { ...entries.get(id), ...details });
  function readOwner() {
    try {
      owner = session.getItem(OWNER_KEY) ?? "";
      if (!owner) session.setItem(OWNER_KEY, (owner = randomId()));
    } catch {
      owner = randomId();
    }
  }
  /** Each open tab holds a lock named after its owner id. A duplicated tab
   * starts with the same id, finds the lock taken, and becomes an owner of its
   * own, so clearing one tab never empties the other. */
  async function claimOwner() {
    if (!navigator.locks) return;
    const hold = (name, options = {}) =>
      new Promise((resolve) => {
        navigator.locks
          .request(name, options, () => {
            resolve(true);
            // Held until the tab is closed.
            return new Promise(() => {});
          })
          .catch(() => resolve(false));
      });
    // A reloaded page can overlap with its predecessor for a moment.
    if (
      await hold(`${MEDIA_DB}:${owner}`, { signal: AbortSignal.timeout(1500) })
    )
      return;
    const original = owner;
    owner = randomId();
    void hold(`${MEDIA_DB}:${owner}`);
    try {
      session.setItem(OWNER_KEY, owner);
    } catch {}
    const tx = db.transaction(["links", "owners"], "readwrite"),
      links = tx.objectStore("links");
    tx.objectStore("owners").put({ id: owner, seen: Date.now() });
    for (const { id } of await answer(links.index("owner").getAll(original)))
      links.put({ owner, id });
    await done(tx);
  }
  async function heartbeat() {
    try {
      const tx = db.transaction("owners", "readwrite");
      tx.objectStore("owners").put({ id: owner, seen: Date.now() });
      await done(tx);
    } catch {}
  }
  /** Deletes what tabs left behind that are gone for a day. */
  async function purge(now = Date.now()) {
    const open = new Set(
        ((await navigator.locks?.query())?.held ?? []).map(({ name }) =>
          name.slice(MEDIA_DB.length + 1),
        ),
      ),
      tx = db.transaction(["links", "owners", "files", "details"], "readwrite"),
      [owners, links, files] = ["owners", "links", "files"].map((name) =>
        tx.objectStore(name),
      ),
      alive = new Set();
    for (const { id, seen } of await answer(owners.getAll())) {
      const age = now - seen;
      if (id === owner || open.has(id) || (age >= 0 && age < MEDIA_TTL))
        alive.add(id);
      else owners.delete(id);
    }
    const needed = new Set();
    for (const link of await answer(links.getAll()))
      if (alive.has(link.owner)) needed.add(link.id);
      else links.delete([link.owner, link.id]);
    for (const id of await answer(files.getAllKeys()))
      if (!needed.has(id)) {
        files.delete(id);
        tx.objectStore("details").delete(id);
      }
    await done(tx);
  }
  async function start() {
    readOwner();
    try {
      db = await openDatabase();
      db.onversionchange = () => db.close();
    } catch {
      // Private windows of some browsers have no database.
      db = null;
      loaded = true;
      return;
    }
    await heartbeat();
    const tx = db.transaction(["links", "details"]),
      details = tx.objectStore("details"),
      links = await answer(
        tx.objectStore("links").index("owner").getAll(owner),
      );
    for (const found of await Promise.all(
      links.map(({ id }) => answer(details.get(id))),
    ))
      if (found) remember(found.id, found);
    loaded = true;
    setInterval(heartbeat, HEARTBEAT);
    document.addEventListener("visibilitychange", () => void heartbeat());
    // Neither may hold up the film.
    claimed = claimOwner().catch(() => {});
    void claimed.then(() => purge()).catch(() => {});
  }
  const ready = start().catch(() => {
    loaded = true;
  });

  /** Keeps a file. Without room in the database it stays usable until the tab
   * is closed or reloaded; returns whether it will survive that. */
  async function store(id, blob, details) {
    let kept = false;
    await claimed;
    if (db)
      try {
        const room = await navigator.storage?.estimate?.();
        if (room?.quota && blob.size > room.quota - room.usage)
          throw new DOMException("No room", "QuotaExceededError");
        const tx = db.transaction(["files", "details", "links"], "readwrite");
        tx.objectStore("files").put({ id, blob });
        tx.objectStore("details").put({ id, ...details });
        tx.objectStore("links").put({ owner, id });
        await done(tx);
        kept = true;
      } catch {
        // Full, or refused: the chosen file itself still works.
      }
    forget(id);
    remember(id, { id, ...details, ...(!kept && { blob }) });
    return kept;
  }
  async function blobOf(id) {
    await ready;
    const entry = entries.get(id);
    if (!entry) throw new Error(t("The file is not in this browser."));
    if (entry.blob) return entry.blob;
    const found = await answer(
      db.transaction("files").objectStore("files").get(id),
    );
    if (!found) throw new Error(t("The file is not in this browser."));
    return found.blob;
  }
  /** Frees everything that was decoded or opened for an item. */
  function forget(id) {
    const entry = entries.get(id);
    if (entry?.url) URL.revokeObjectURL(entry.url);
    entries.delete(id);
    for (const key of pictures.keys())
      if (key.startsWith(`${id} `)) pictures.delete(key);
    const video = videos.get(id);
    videos.delete(id);
    video?.then((reader) => reader.dispose()).catch(() => {});
  }
  async function remove(ids) {
    for (const id of ids) forget(id);
    if (!db || !ids.length) return;
    await claimed;
    const tx = db.transaction(["links", "files", "details"], "readwrite"),
      links = tx.objectStore("links");
    for (const id of ids) {
      links.delete([owner, id]);
      // Another tab may still show it.
      if (!(await answer(links.index("id").count(id)))) {
        tx.objectStore("files").delete(id);
        tx.objectStore("details").delete(id);
      }
    }
    await done(tx);
  }

  /** Looks at a file once: whether it can be shown, its size and a thumbnail. */
  async function inspect(blob, kind) {
    let picture, details;
    if (kind === "photo") {
      const image = await loadImage(blob);
      details = {
        width: image.naturalWidth,
        height: image.naturalHeight,
        duration: 0,
      };
      picture = scaledDown(
        image,
        details,
        fitted(details.width, details.height, THUMB_SIDE),
      );
    } else {
      const video = await openVideo(blob);
      try {
        details = {
          width: video.fullWidth,
          height: video.fullHeight,
          duration: video.duration,
        };
        // The very first frame is often blurred or black.
        const frame = await video.frame(Math.min(0.5, video.duration / 2), {
          exact: true,
        });
        picture = scaledDown(
          frame,
          frame,
          fitted(frame.width, frame.height, THUMB_SIDE),
        );
      } finally {
        await video.dispose();
      }
    }
    const { canvas, context } = canvasOf(picture.width, picture.height);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0);
    const thumb = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    canvas.width = canvas.height = 0;
    return { ...details, thumb };
  }

  /** Reads one file into the journey. Returns `{ item }` for a new one,
   * `{ reconnected }` with the changes to an item whose file was missing, or
   * `{ duplicate: true }`; throws with a sentence for the user otherwise. */
  async function read(file, media, days, claimed) {
    const kind = mediaKind(file);
    if (!kind) throw new Error(t("Not a photo or a video."));
    const limit = kind === "photo" ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES;
    if (file.size > limit)
      throw new Error(
        kind === "photo"
          ? t("Photos can have up to {size}.", { size: megabytes(limit) })
          : t("Videos can have up to {size}.", { size: megabytes(limit) }),
      );
    const name = file.name.slice(0, 200),
      same = media.find((m) => isFile(m, file));
    if (same && entries.has(same.id)) return { duplicate: true };
    const meta = await readMediaMeta(file),
      taken = takenAt(meta, days),
      // Exported again, a file has another size and perhaps another name, but
      // the same capture time.
      known =
        same ??
        (taken && !meta.uncertain
          ? media.find(
              (m) =>
                m.kind === kind &&
                !entries.has(m.id) &&
                !claimed.has(m.id) &&
                !nextShot(m.name, name) &&
                m.takenAt &&
                Math.abs(Date.parse(m.takenAt) - Date.parse(taken)) < 1000,
            )
          : undefined);
    if (known) claimed.add(known.id);
    let shot;
    try {
      shot = await inspect(file, kind);
    } catch {
      throw new Error(
        kind === "video"
          ? t(
              "This browser cannot play the format of this video. Export it as MP4 (H.264) and add that file.",
            )
          : meta.heic
            ? t(
                "This browser cannot show HEIC photos. Export them as JPEG, or open this page in Safari.",
              )
            : t("This picture cannot be opened. The file may be damaged."),
      );
    }
    const { width, height, duration } = shot,
      id = known?.id ?? `media-${randomId()}`,
      kept = await store(id, file, shot);
    return known
      ? {
          reconnected: {
            id,
            changes: { name, bytes: file.size, width, height, duration },
          },
          kept,
        }
      : {
          item: mediaItem({
            id,
            kind,
            name,
            bytes: file.size,
            width,
            height,
            duration,
            takenAt: taken,
            uncertain: taken !== null && meta.uncertain,
            lat: meta.lat,
            lng: meta.lng,
          }),
          kept,
        };
  }

  onGraphicsLoss(() => pictures.clear());
  const library = {
    ready,
    /** Whether files survive a reload of this tab. */
    persistent: () => !loaded || !!db,
    has: (id) => !loaded || entries.has(id),
    /** Address of a small preview picture, or "" while there is none. */
    thumb(id) {
      const entry = entries.get(id);
      if (!entry?.thumb) return "";
      entry.url ??= URL.createObjectURL(entry.thumb);
      return entry.url;
    },
    async photo(id, maxSide = 1920) {
      const side = Math.max(1, Math.round(maxSide)),
        key = `${id} ${side}`,
        cached = pictures.get(key);
      if (cached) return cached;
      if (!decoding.has(key))
        decoding.set(
          key,
          (async () => {
            const blob = await blobOf(id),
              size = entries.get(id);
            let picture, before;
            do {
              before = graphicsLosses();
              picture = await decodePhoto(blob, size, side);
            } while (before !== graphicsLosses());
            if (entries.has(id)) pictures.set(key, picture);
            return picture;
          })().finally(() => decoding.delete(key)),
        );
      return decoding.get(key);
    },
    async video(id) {
      let video = videos.get(id);
      if (!video) {
        video = blobOf(id).then((blob) => openVideo(blob, onFrame));
        video.catch(() => videos.delete(id));
      }
      // The least recently used video gives its decoder back.
      videos.delete(id);
      videos.set(id, video);
      for (const other of [...videos.keys()].slice(0, -OPEN_VIDEOS))
        videos
          .get(other)
          .then((reader) => reader.suspend())
          .catch(() => {});
      return video;
    },
    /** A second reader of a video, for the editor; dispose of it after use. */
    openVideo: async (id) => openVideo(await blobOf(id)),
    /** Reads chosen files. Items in `media` whose files are missing get them
     * back. Resolves to `{ items, reconnected, duplicates, failed, temporary }`;
     * what was read before a cancellation is kept. */
    async add(files, { media, days, signal, onProgress = () => {} }) {
      await ready;
      const result = {
          items: [],
          reconnected: [],
          duplicates: 0,
          failed: [],
          temporary: 0,
        },
        slots = new Array(files.length),
        // Items whose own file is among these: no other file takes its place.
        claimed = new Set(
          media.filter((m) => files.some((f) => isFile(m, f))).map((m) => m.id),
        );
      let next = 0,
        finished = 0,
        accepted = media.length;
      const work = async () => {
        while (next < files.length && !signal?.aborted) {
          const index = next++,
            file = files[index];
          onProgress({ done: finished, total: files.length, name: file.name });
          try {
            const known = [
              ...media,
              ...slots.map((slot) => slot?.item).filter(Boolean),
            ];
            // Counted before reading, so files read side by side cannot pass
            // the limit together.
            const isNew = !media.some((m) => isFile(m, file));
            if (isNew && accepted >= limits.media)
              throw new Error(
                t("A journey can have up to {n} photos and videos.", {
                  n: number(limits.media),
                }),
              );
            if (isNew) accepted++;
            try {
              slots[index] = await read(file, known, days, claimed);
            } finally {
              if (isNew && !slots[index]?.item) accepted--;
            }
          } catch (error) {
            slots[index] = {
              failed: { name: file.name, reason: error.message },
            };
          }
          finished++;
          onProgress({ done: finished, total: files.length, name: file.name });
        }
      };
      await Promise.all(Array.from({ length: small ? 1 : 2 }, work));
      for (const slot of slots.filter(Boolean)) {
        if (slot.item) result.items.push(slot.item);
        if (slot.reconnected) result.reconnected.push(slot.reconnected);
        if (slot.duplicate) result.duplicates++;
        if (slot.failed) result.failed.push(slot.failed);
        if (slot.kept === false) result.temporary++;
      }
      return result;
    },
    /** Deletes the files of all items except these. */
    async keep(ids) {
      await ready;
      const needed = new Set(ids);
      await remove([...entries.keys()].filter((id) => !needed.has(id)));
    },
    /** Files of these items may still be here from another tab, for example
     * after a backup was restored. Resolves to whether any were found. */
    async adopt(ids) {
      await ready;
      const missing = ids.filter((id) => !entries.has(id));
      if (!db || !missing.length) return false;
      const tx = db.transaction(["links", "details"], "readwrite");
      let found = false;
      for (const id of missing) {
        const details = await answer(tx.objectStore("details").get(id));
        if (!details) continue;
        tx.objectStore("links").put({ owner, id });
        remember(id, details);
        found = true;
      }
      await done(tx);
      if (found) onChange();
      return found;
    },
    /** Deletes every file of this tab. */
    async clear() {
      await ready;
      await remove([...entries.keys()]);
      pictures.clear();
    },
    purge,
  };
  return library;
}
