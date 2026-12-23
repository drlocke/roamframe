/** Builds small photo and video files with chosen metadata, for the tests. All
 * times and places are invented. */
const bytes = (...parts) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === "string"
        ? [...part].map((c) => c.charCodeAt(0))
        : typeof part === "number"
          ? [part]
          : [...part],
    ),
  );
export const u16 = (n, little = false) =>
  little ? [n & 255, n >> 8] : [n >> 8, n & 255];
export const u32 = (n, little = false) => {
  const big = [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  return little ? big.reverse() : big;
};

/** An Exif block (a TIFF structure) in either byte order. `gps.time` is
 * `[hour, minute, second]`. */
export function exifBlock({
  little = true,
  taken,
  modified,
  offset,
  fraction,
  orientation,
  gps,
} = {}) {
  const text = (value) => ({ type: 2, data: bytes(value, 0) }),
    short = (value) => ({ type: 3, data: u16(value, little) }),
    rationals = (values) => ({
      type: 5,
      data: values.flatMap((n) => [
        ...u32(Math.round(n * 10000), little),
        ...u32(10000, little),
      ]),
    }),
    dms = (value) => {
      const n = Math.abs(value),
        minutes = (n % 1) * 60;
      return rationals([
        Math.floor(n),
        Math.floor(minutes),
        (minutes % 1) * 60,
      ]);
    };
  const unit = { 2: 1, 3: 2, 4: 4, 5: 8 };
  /** One directory at `start`, followed by the values that do not fit in it. */
  const directory = (tags, start) => {
    const entries = Object.entries(tags)
      .map(([tag, value]) => [Number(tag), value])
      .sort((a, b) => a[0] - b[0]);
    let cursor = start + 2 + entries.length * 12 + 4;
    const head = [...u16(entries.length, little)],
      tail = [];
    for (const [tag, { type, data }] of entries) {
      head.push(
        ...u16(tag, little),
        ...u16(type, little),
        ...u32(data.length / unit[type], little),
      );
      if (data.length <= 4)
        head.push(...data, ...new Array(4 - data.length).fill(0));
      else {
        head.push(...u32(cursor, little));
        tail.push(...data);
        cursor += data.length;
      }
    }
    return [...head, ...u32(0, little), ...tail];
  };
  const main = {},
    exif = {},
    place = {};
  if (orientation) main[0x0112] = short(orientation);
  if (modified) main[0x0132] = text(modified);
  if (taken) exif[0x9003] = text(taken);
  if (offset) exif[0x9011] = text(offset);
  if (fraction) exif[0x9291] = text(fraction);
  if (gps) {
    if (gps.lat !== undefined) {
      place[1] = text(gps.lat < 0 ? "S" : "N");
      place[2] = dms(gps.lat);
      place[3] = text(gps.lng < 0 ? "W" : "E");
      place[4] = dms(gps.lng);
    }
    if (gps.date) {
      place[7] = rationals(gps.time);
      place[29] = text(gps.date);
    }
  }
  const pointer = { type: 4, data: u32(0, little) },
    withPointers = {
      ...main,
      0x8769: pointer,
      ...(gps && { 0x8825: pointer }),
    },
    exifAt = 8 + directory(withPointers, 8).length,
    exifBytes = directory(exif, exifAt),
    gpsAt = exifAt + exifBytes.length;
  withPointers[0x8769] = { type: 4, data: u32(exifAt, little) };
  if (gps) withPointers[0x8825] = { type: 4, data: u32(gpsAt, little) };
  return bytes(
    little ? "II" : "MM",
    u16(42, little),
    u32(8, little),
    directory(withPointers, 8),
    exifBytes,
    gps ? directory(place, gpsAt) : [],
  );
}

/** Puts an Exif block into a JPEG. Without `jpeg`, a file that has a size but
 * no picture. */
export function jpegWithExif(
  exif,
  jpeg = bytes(
    [0xff, 0xd8, 0xff, 0xc0],
    u16(17),
    8,
    u16(3000),
    u16(4000),
    [3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xda],
  ),
) {
  const block = exif ? bytes("Exif", 0, 0, exif) : null;
  return bytes(
    [0xff, 0xd8],
    // An unrelated segment first, as many cameras write one.
    [0xff, 0xe0],
    u16(7),
    "JFIF",
    0,
    block ? [0xff, 0xe1, ...u16(block.length + 2), ...block] : [],
    jpeg.subarray(2),
  );
}
export const box = (type, ...parts) => {
  const body = bytes(...parts);
  return bytes(u32(body.length + 8), type, body);
};

/** A HEIC without a picture: its `meta` box and the Exif item behind it. */
export function heicWithExif(exif, { width = 4032, height = 3024, turns = 0 }) {
  const item = bytes(u32(6), "Exif", 0, 0, exif),
    build = (offset) =>
      bytes(
        box("ftyp", "heic", u32(0), "mif1heic"),
        box(
          "meta",
          u32(0),
          box("hdlr", u32(0), u32(0), "pict", new Array(13).fill(0)),
          box("pitm", u32(0), u16(1)),
          box(
            "iinf",
            u32(0),
            u16(2),
            box("infe", [2, 0, 0, 0], u16(1), u16(0), "hvc1", 0),
            box("infe", [2, 0, 0, 0], u16(2), u16(0), "Exif", 0),
          ),
          box(
            "iloc",
            [1, 0, 0, 0],
            [0x44, 0x00],
            u16(2),
            [...u16(1), ...u16(0), ...u16(0), ...u16(1), ...u32(0), ...u32(0)],
            [...u16(2), ...u16(0), ...u16(0), ...u16(1)],
            [...u32(offset), ...u32(item.length)],
          ),
          box(
            "iprp",
            box(
              "ipco",
              box("ispe", u32(0), u32(512), u32(512)),
              box("ispe", u32(0), u32(width), u32(height)),
              box("irot", turns),
            ),
            box("ipma", u32(0), u32(1), u16(1), 2, [2, 0x80 | 3]),
          ),
        ),
      );
  const head = build(0).length;
  return bytes(build(head + 8), box("mdat", item));
}

const MAC_EPOCH = 2082844800;
/** An MP4 or MOV without any frames; `late` puts its index behind the data, as
 * phones do. */
export function movieFile({
  created = null,
  duration = 12.5,
  width = 1920,
  height = 1080,
  turned = false,
  appleDate,
  applePlace,
  androidPlace,
  late = true,
  data = 4000,
} = {}) {
  const matrix = turned
      ? [0, 0x10000, 0, 0xffff0000, 0, 0, 0, 0, 0x40000000]
      : [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000],
    keys = [
      ["com.apple.quicktime.make", "Example"],
      ["com.apple.quicktime.creationdate", appleDate],
      ["com.apple.quicktime.location.ISO6709", applePlace],
    ].filter(([, value]) => value),
    moov = box(
      "moov",
      box(
        "mvhd",
        u32(0),
        u32(created === null ? 0 : created / 1000 + MAC_EPOCH),
        u32(0),
        u32(600),
        u32(duration * 600),
        new Array(80).fill(0),
      ),
      box(
        "trak",
        box(
          "tkhd",
          u32(0),
          new Array(36).fill(0),
          ...matrix.map((n) => u32(n)),
          u32(width * 65536),
          u32(height * 65536),
        ),
      ),
      androidPlace
        ? box(
            "udta",
            box("\xa9xyz", u16(androidPlace.length), u16(0x15c7), androidPlace),
          )
        : [],
      appleDate || applePlace
        ? box(
            "meta",
            box("hdlr", u32(0), u32(0), "mdta", new Array(13).fill(0)),
            box(
              "keys",
              u32(0),
              u32(keys.length),
              ...keys.map(([name]) => box("mdta", name)),
            ),
            box(
              "ilst",
              ...keys.map(([, value], i) =>
                box(
                  String.fromCharCode(0, 0, 0, i + 1),
                  box("data", u32(1), u32(0), value),
                ),
              ),
            ),
          )
        : [],
    ),
    mdat = box("mdat", new Uint8Array(data)),
    ftyp = box("ftyp", appleDate ? "qt  " : "isom", u32(0), "isommp42");
  return late ? bytes(ftyp, mdat, moov) : bytes(ftyp, moov, mdat);
}
