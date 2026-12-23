import test from "node:test";
import assert from "node:assert/strict";
import {
  dateFromName,
  mediaKind,
  parseIso6709,
  readMediaMeta,
} from "../public/media-meta.js";
import {
  box,
  exifBlock,
  heicWithExif,
  jpegWithExif,
  movieFile,
  u16,
  u32,
} from "./media-fixtures.js";

const file = (data, name, options = {}) => new File([data], name, options);
const near = (a, b, tolerance = 1e-4) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
const photo = {
  taken: "2026:05:04 10:11:12",
  offset: "+02:00",
  fraction: "250",
  gps: { lat: 42.6953, lng: -0.8712 },
};

test("A JPEG tells its time, offset, position and upright size in both byte orders", async () => {
  for (const little of [true, false]) {
    const meta = await readMediaMeta(
      file(
        jpegWithExif(exifBlock({ ...photo, little, orientation: 6 })),
        "a.jpg",
        { type: "image/jpeg" },
      ),
    );
    assert.equal(meta.kind, "photo");
    assert.equal(meta.local, "2026-05-04T10:11:12.250");
    assert.equal(meta.offset, 120);
    near(meta.lat, 42.6953);
    near(meta.lng, -0.8712);
    assert.deepEqual([meta.width, meta.height], [3000, 4000]);
    assert.equal(meta.source, "camera");
    assert.equal(meta.uncertain, false);
  }
});

test("Satellite time reveals the offset a camera did not write", async () => {
  const offset = async (taken, date, time) =>
    (
      await readMediaMeta(
        file(jpegWithExif(exifBlock({ taken, gps: { date, time } })), "a.jpg"),
      )
    ).offset;
  // The fix is some minutes older than the photo.
  assert.equal(
    await offset("2026:05:04 10:11:12", "2026:05:04", [8, 7, 40]),
    120,
  );
  // Across midnight, and in a zone with a quarter of an hour.
  assert.equal(
    await offset("2026:05:05 01:10:00", "2026:05:04", [23, 10, 0]),
    120,
  );
  assert.equal(
    await offset("2026:05:04 13:45:00", "2026:05:04", [8, 0, 0]),
    345,
  );
  // A stale fix explains nothing.
  assert.equal(
    await offset("2026:05:04 10:20:00", "2026:05:01", [8, 0, 0]),
    null,
  );
  assert.equal(
    await offset("2026:05:04 10:20:00", "2026:05:04", [8, 0, 0]),
    null,
  );
});

test("A time without an offset stays without one, and an editing date is uncertain", async () => {
  const plain = await readMediaMeta(
    file(jpegWithExif(exifBlock({ taken: "2026:05:04 10:11:12" })), "a.jpg"),
  );
  assert.equal(plain.offset, null);
  assert.equal(plain.utc, null);
  const edited = await readMediaMeta(
    file(jpegWithExif(exifBlock({ modified: "2026:06:20 09:00:00" })), "a.jpg"),
  );
  assert.equal(edited.local, "2026-06-20T09:00:00");
  assert.equal(edited.uncertain, true);
  // The name of the file knows better than an editing date.
  const named = await readMediaMeta(
    file(
      jpegWithExif(exifBlock({ modified: "2026:06:20 09:00:00" })),
      "IMG_20260504_101112.jpg",
    ),
  );
  assert.equal(named.local, "2026-05-04T10:11:12");
  assert.equal(named.uncertain, false);
});

test("Empty camera fields are not mistaken for a date or a place", async () => {
  const meta = await readMediaMeta(
    file(
      jpegWithExif(
        exifBlock({
          taken: "0000:00:00 00:00:00",
          gps: { lat: 0, lng: 0 },
        }),
      ),
      "a.jpg",
      { lastModified: 0 },
    ),
  );
  assert.deepEqual(
    [meta.local, meta.utc, meta.lat, meta.lng, meta.source],
    [null, null, null, null, null],
  );
});

test("A HEIC gives its Exif item and its rotated size", async () => {
  const exif = exifBlock({ ...photo, little: false, orientation: 6 }),
    read = (turns) =>
      readMediaMeta(
        file(heicWithExif(exif, { turns }), "a.HEIC", { type: "" }),
      );
  const turned = await read(3);
  assert.equal(turned.kind, "photo");
  assert.equal(turned.heic, true);
  assert.equal(turned.local, "2026-05-04T10:11:12.250");
  assert.equal(turned.offset, 120);
  near(turned.lat, 42.6953);
  assert.deepEqual([turned.width, turned.height], [3024, 4032]);
  const level = await read(0);
  assert.deepEqual([level.width, level.height], [4032, 3024]);
});

test("PNG and WebP carry Exif in a chunk of their own", async () => {
  const exif = exifBlock(photo),
    chunk = (type, data) => [
      ...u32(data.length),
      ...[...type].map((c) => c.charCodeAt(0)),
      ...data,
      0,
      0,
      0,
      0,
    ],
    png = Uint8Array.from([
      0x89,
      0x50,
      0x4e,
      0x47,
      13,
      10,
      26,
      10,
      ...chunk("IHDR", [...u32(1200), ...u32(800), 8, 2, 0, 0, 0]),
      ...chunk("eXIf", exif),
      ...chunk("IEND", []),
    ]);
  const fromPng = await readMediaMeta(file(png, "a.png"));
  assert.deepEqual([fromPng.width, fromPng.height], [1200, 800]);
  assert.equal(fromPng.offset, 120);
  const text = (s) => [...s].map((c) => c.charCodeAt(0)),
    webp = Uint8Array.from([
      ...text("RIFF"),
      ...u32(0),
      ...text("WEBP"),
      ...text("VP8X"),
      ...u32(10, true),
      ...[8, 0, 0, 0],
      ...[...u16(1599, true), 0, ...u16(1199, true), 0],
      ...text("EXIF"),
      ...u32(exif.length, true),
      ...exif,
    ]);
  const fromWebp = await readMediaMeta(file(webp, "a.webp"));
  assert.deepEqual([fromWebp.width, fromWebp.height], [1600, 1200]);
  assert.equal(fromWebp.local, "2026-05-04T10:11:12.250");
});

test("An iPhone video tells its local time and place", async () => {
  const meta = await readMediaMeta(
    file(
      movieFile({
        created: Date.UTC(2026, 4, 4, 8, 30),
        appleDate: "2026-05-04T10:11:12+0200",
        applePlace: "+42.6953-000.8712+1500.000/",
        turned: true,
      }),
      "IMG_0001.MOV",
      { type: "video/quicktime" },
    ),
  );
  assert.equal(meta.kind, "video");
  assert.equal(meta.local, "2026-05-04T10:11:12");
  assert.equal(meta.offset, 120);
  assert.equal(meta.utc, null);
  near(meta.lng, -0.8712);
  assert.equal(meta.duration, 12.5);
  assert.deepEqual([meta.width, meta.height], [1080, 1920]);
});

test("An Android video knows the instant, not the local time", async () => {
  const created = Date.UTC(2026, 4, 4, 8, 11, 12);
  for (const late of [true, false]) {
    const meta = await readMediaMeta(
      file(
        movieFile({ created, androidPlace: "+42.6953-000.8712/", late }),
        "clip.mp4",
      ),
    );
    assert.equal(meta.local, null);
    assert.equal(meta.utc, created);
    near(meta.lat, 42.6953);
    assert.deepEqual([meta.width, meta.height], [1920, 1080]);
  }
  const unset = await readMediaMeta(
    file(movieFile(), "clip.mp4", { lastModified: 0 }),
  );
  assert.equal(unset.source, null);
  assert.equal(unset.duration, 12.5);
});

test("Only a few blocks of a large video are read", async () => {
  const data = new Blob([movieFile({ created: Date.UTC(2026, 4, 4) })]);
  let bytes = 0;
  // Two gigabytes of frames before the index, without having them.
  const gap = 2 * 1024 ** 3,
    head = box("ftyp", "isom", u32(0), "isom"),
    moov = new Uint8Array(await data.arrayBuffer()).subarray(-600),
    index = moov.subarray(
      Buffer.from(moov).indexOf("moov") - 4,
      moov.byteLength,
    ),
    large = {
      name: "long.mp4",
      type: "video/mp4",
      size: head.length + gap + index.length,
      slice(from, to) {
        const out = new Uint8Array(Math.min(to, this.size) - from);
        bytes += out.length;
        out.forEach((_, i) => {
          const at = from + i;
          out[i] =
            at < head.length
              ? head[at]
              : at >= head.length + gap
                ? index[at - head.length - gap]
                : at < head.length + 8
                  ? [...u32(gap), 109, 100, 97, 116][at - head.length]
                  : 0;
        });
        return new Blob([out]);
      },
    };
  const meta = await readMediaMeta(large);
  assert.equal(meta.utc, Date.UTC(2026, 4, 4));
  assert.ok(bytes < 400000, `${bytes} bytes read`);
});

test("Truncated and damaged files never throw", async () => {
  const sources = [
    [jpegWithExif(exifBlock({ ...photo, little: false })), "a.jpg"],
    [heicWithExif(exifBlock(photo), {}), "a.heic"],
    [
      movieFile({
        created: Date.UTC(2026, 4, 4),
        appleDate: "2026-05-04T10:11:12+0200",
        applePlace: "+42.6953-000.8712/",
        late: false,
        data: 10,
      }),
      "a.mov",
    ],
  ];
  // A small generator with a fixed seed: the same damage in every run.
  let seed = 7;
  const random = (n) => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return (seed >>> 8) % n;
  };
  for (const [data, name] of sources) {
    for (let cut = 0; cut < data.length; cut += 7)
      await readMediaMeta(file(data.slice(0, cut), name));
    for (let i = 0; i < 300; i++) {
      const broken = data.slice();
      for (let k = 0; k < 6; k++) broken[random(broken.length)] = random(256);
      const meta = await readMediaMeta(file(broken, name));
      if (meta.lat !== null)
        assert.ok(Math.abs(meta.lat) <= 90 && Math.abs(meta.lng) <= 180);
      if (meta.local) assert.ok(!Number.isNaN(Date.parse(`${meta.local}Z`)));
    }
  }
});

test("File names give a time, a date or nothing", () => {
  const local = (name) => dateFromName(name)?.local;
  assert.equal(local("IMG_20260504_101112.jpg"), "2026-05-04T10:11:12");
  assert.equal(local("20260504_101112(1).jpg"), "2026-05-04T10:11:12");
  assert.equal(
    local("Photo 2026-05-04 at 10.11.12.jpeg"),
    "2026-05-04T10:11:12",
  );
  assert.equal(
    dateFromName("PXL_20260504_081112345.jpg").utc,
    Date.UTC(2026, 4, 4, 8, 11, 12, 345),
  );
  assert.equal(dateFromName("IMG-20260504-WA0003.jpg").dateOnly, true);
  for (const name of [
    "IMG_0001.JPG",
    "DSC20261345.jpg",
    "120260504999.jpg",
    "",
  ])
    assert.equal(dateFromName(name), null, name);
});

test("The date of the file is a last resort and marked as uncertain", async () => {
  const modified = Date.UTC(2026, 4, 4, 9, 30),
    read = (name, lastModified = modified) =>
      readMediaMeta(file("not a picture", name, { lastModified }));
  const plain = await read("holiday.jpg");
  assert.deepEqual(
    [plain.utc, plain.source, plain.uncertain],
    [modified, "file", true],
  );
  // A messenger's date and the file's own date agree: the time is likely.
  const sent = await read("IMG-20260504-WA0003.jpg");
  assert.deepEqual([sent.utc, sent.uncertain], [modified, true]);
  const later = await read("IMG-20260504-WA0003.jpg", Date.UTC(2026, 7, 1));
  assert.deepEqual(
    [later.local, later.utc, later.uncertain],
    ["2026-05-04T12:00:00", null, true],
  );
});

test("ISO 6709 positions in degrees, minutes and seconds", () => {
  assert.deepEqual(parseIso6709("+42.5-000.25/"), { lat: 42.5, lng: -0.25 });
  assert.deepEqual(parseIso6709("+4230-00015/"), { lat: 42.5, lng: -0.25 });
  near(parseIso6709("+423018-0001536.5/").lng, -(15 / 60 + 36.5 / 3600));
  assert.equal(parseIso6709("+99.0+000.0/"), null);
  assert.equal(parseIso6709("here"), null);
});

test("The kind comes from the type, or from the name without one", () => {
  assert.equal(mediaKind({ type: "image/heic", name: "" }), "photo");
  assert.equal(mediaKind({ type: "", name: "A.MOV" }), "video");
  assert.equal(mediaKind({ type: "application/pdf", name: "a.pdf" }), null);
});
