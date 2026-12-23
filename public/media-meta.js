/** When and where a photo or video was taken, read from the file itself.
 *
 * Only the parts that hold this information are read (`Blob.slice`), so a video
 * of two gigabytes costs a few kilobytes. Nothing here throws for a damaged or
 * unknown file: whatever cannot be read is simply not known. */

const BLOCK = 65536;
/** Items and boxes looked at before a file counts as damaged. */
const MAX_ENTRIES = 4096;
/** An Exif block is at most 64 KiB in a JPEG; HEIC items can be larger. */
const MAX_EXIF = 1024 * 1024;

/** Reads small ranges of a blob, keeping the last few blocks. */
function slices(blob) {
  const blocks = new Map();
  return {
    size: blob.size,
    /** A view of `length` bytes at `offset`; throws beyond the end. */
    async view(offset, length) {
      if (
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        length < 0 ||
        offset + length > blob.size
      )
        throw new RangeError("Outside the file.");
      const index = Math.floor(offset / BLOCK),
        within = offset - index * BLOCK;
      if (within + length > BLOCK)
        return new DataView(
          await blob.slice(offset, offset + length).arrayBuffer(),
        );
      if (!blocks.has(index)) {
        if (blocks.size >= 8) blocks.delete(blocks.keys().next().value);
        blocks.set(
          index,
          await blob.slice(index * BLOCK, (index + 1) * BLOCK).arrayBuffer(),
        );
      }
      return new DataView(blocks.get(index), within, length);
    },
  };
}
const ascii = (view, offset, length) => {
  let text = "";
  for (let i = 0; i < length; i++)
    text += String.fromCharCode(view.getUint8(offset + i));
  return text;
};

// ---------------------------------------------------------------- date and time
const pad = (n, size = 2) => String(n).padStart(size, "0");
/** A calendar date and time as `2026-05-04T10:11:12`, or null when it does not
 * exist or cannot belong to a digital photo. */
function localTime(year, month, day, hour, minute, second, fraction = "") {
  const parts = [year, month, day, hour, minute, second].map(Number),
    ms = Date.UTC(parts[0], parts[1] - 1, ...parts.slice(2)),
    date = new Date(ms);
  if (
    parts.some((n) => !Number.isInteger(n)) ||
    parts[0] < 1990 ||
    parts[0] > 2100 ||
    date.getUTCMonth() !== parts[1] - 1 ||
    date.getUTCDate() !== parts[2] ||
    parts[3] > 23 ||
    parts[4] > 59 ||
    parts[5] > 59
  )
    return null;
  const digits = /^\d+/.exec(fraction)?.[0].slice(0, 3) ?? "";
  return (
    `${pad(parts[0], 4)}-${pad(parts[1])}-${pad(parts[2])}` +
    `T${pad(parts[3])}:${pad(parts[4])}:${pad(parts[5])}` +
    (digits ? `.${digits}` : "")
  );
}
/** Minutes east of UTC of `+02:00`, `+0200` or `Z`, or null. */
export function offsetMinutes(text) {
  if (typeof text !== "string") return null;
  const value = text.trim();
  if (/^z$/i.test(value)) return 0;
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(value);
  if (!m || Number(m[3]) > 59) return null;
  const minutes = (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
  return Math.abs(minutes) <= 14 * 60 ? minutes : null;
}
/** A date with time and, when given, its UTC offset. */
function parseDateTime(text) {
  const m =
    /^\s*(\d{4})[-:/](\d{2})[-:/](\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:[.,](\d+))?\s*(Z|[+-]\d{2}:?\d{2})?/i.exec(
      text ?? "",
    );
  if (!m) return null;
  const local = localTime(m[1], m[2], m[3], m[4], m[5], m[6], m[7]);
  return local && { local, offset: offsetMinutes(m[8] ?? "") };
}
/** The UTC offset that explains the difference between the camera's clock and
 * the satellites' time, whose last fix can be some minutes older. */
function offsetFromGps(local, gps) {
  const difference = (Date.parse(`${local}Z`) - gps) / 60000,
    // Full and half hours, then the few zones at a quarter to the hour.
    half = Math.floor((difference + 1) / 30) * 30,
    quarter = Math.floor((difference + 1) / 15) * 15,
    offset =
      difference - half <= 10
        ? half
        : difference - quarter <= 3 && ((quarter % 60) + 60) % 60 === 45
          ? quarter
          : NaN;
  return offset >= -12 * 60 && offset <= 14 * 60 ? offset : null;
}
const position = (lat, lng) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180 &&
  // Cameras without a fix often write zeros.
  (lat !== 0 || lng !== 0)
    ? { lat, lng }
    : null;

// ------------------------------------------------------------------------- Exif
const TYPE_BYTES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
/** The tags this module uses, of the TIFF structure inside an Exif block. */
export function parseExif(view) {
  const order = view.byteLength >= 8 ? ascii(view, 0, 2) : "",
    little = order === "II";
  if (!little && order !== "MM") return null;
  const u16 = (at) => view.getUint16(at, little),
    u32 = (at) => view.getUint32(at, little);
  if (u16(2) !== 42) return null;
  function directory(at) {
    const tags = new Map();
    try {
      const count = u16(at);
      for (let i = 0; i < Math.min(count, 512); i++) {
        const entry = at + 2 + i * 12,
          type = u16(entry + 2),
          length = u32(entry + 4),
          bytes = (TYPE_BYTES[type] ?? 0) * length;
        if (!bytes || bytes > view.byteLength) continue;
        const start = bytes > 4 ? u32(entry + 8) : entry + 8;
        if (start + bytes > view.byteLength) continue;
        tags.set(u16(entry), { type, length, start });
      }
    } catch {
      // A directory cut off in the middle keeps the entries before the cut.
    }
    return tags;
  }
  const text = (tag) =>
      tag && (tag.type === 2 || tag.type === 7)
        ? ascii(view, tag.start, tag.length).replace(/\0[^]*$/, "")
        : "",
    integer = (tag) =>
      tag?.type === 3
        ? u16(tag.start)
        : tag?.type === 4
          ? u32(tag.start)
          : null,
    rationals = (tag, count) =>
      tag?.type === 5 && tag.length >= count
        ? Array.from({ length: count }, (_, i) => {
            const at = tag.start + i * 8;
            return u32(at) / u32(at + 4);
          })
        : null;
  const main = directory(u32(4)),
    exif = main.has(0x8769)
      ? directory(integer(main.get(0x8769)) ?? 0)
      : new Map(),
    gps = main.has(0x8825)
      ? directory(integer(main.get(0x8825)) ?? 0)
      : new Map();
  const result = {
    orientation: integer(main.get(0x0112)),
    width: integer(exif.get(0xa002)),
    height: integer(exif.get(0xa003)),
    local: null,
    offset: null,
    utc: null,
    lat: null,
    lng: null,
    uncertain: false,
  };
  if (!(result.orientation >= 1 && result.orientation <= 8))
    result.orientation = 1;
  // The moment of exposure first. The plain DateTime tag is rewritten by
  // editing software, so on its own it says little.
  for (const [tags, time, offset, fraction, uncertain] of [
    [exif, 0x9003, 0x9011, 0x9291, false],
    [exif, 0x9004, 0x9012, 0x9292, false],
    [main, 0x0132, 0x9010, 0x9290, true],
  ]) {
    const found = parseDateTime(text(tags.get(time)));
    if (!found) continue;
    const digits = /^\d+/.exec(text(exif.get(fraction)).trim())?.[0];
    result.local = found.local + (digits ? `.${digits.slice(0, 3)}` : "");
    result.offset =
      offsetMinutes(text(exif.get(offset))) ??
      offsetMinutes(text(exif.get(0x9010)));
    result.uncertain = uncertain;
    break;
  }
  const angle = (tag, ref, negative) => {
    const parts = rationals(gps.get(tag), 3);
    if (!parts || !Number.isFinite(parts[0])) return NaN;
    const [degrees, minutes, seconds] = parts.map((n) =>
      Number.isFinite(n) ? n : 0,
    );
    return (
      (degrees + minutes / 60 + seconds / 3600) *
      (text(gps.get(ref)).trim().toUpperCase() === negative ? -1 : 1)
    );
  };
  Object.assign(result, position(angle(2, 1, "S"), angle(4, 3, "W")));
  const date = /^(\d{4})[:-](\d{2})[:-](\d{2})/.exec(text(gps.get(0x1d))),
    time = rationals(gps.get(7), 3);
  if (date && time?.every(Number.isFinite)) {
    const utc = localTime(
      date[1],
      date[2],
      date[3],
      Math.floor(time[0]),
      Math.floor(time[1]),
      Math.floor(time[2]),
    );
    if (utc && result.local)
      result.offset ??= offsetFromGps(result.local, Date.parse(`${utc}Z`));
    else if (utc) result.utc = Date.parse(`${utc}Z`);
  }
  return result;
}
/** The Exif block without the marker some containers put before it. */
function exifView(view) {
  const skip = view.byteLength > 6 && ascii(view, 0, 4) === "Exif" ? 6 : 0;
  return parseExif(
    new DataView(view.buffer, view.byteOffset + skip, view.byteLength - skip),
  );
}

// ---------------------------------------------------------------- still pictures
async function readJpeg(file, found) {
  let at = 2;
  for (let i = 0; i < MAX_ENTRIES; i++) {
    const head = await file.view(at, 4);
    if (head.getUint8(0) !== 0xff) break;
    const marker = head.getUint8(1);
    // Fill bytes before a marker.
    if (marker === 0xff) {
      at++;
      continue;
    }
    // The picture data itself: nothing about the photo follows.
    if (marker === 0xda || marker === 0xd9) break;
    const length = head.getUint16(2);
    if (length < 2) break;
    if (marker === 0xe1 && !found.exif && length > 8) {
      const block = await file.view(at + 4, length - 2);
      if (ascii(block, 0, 4) === "Exif") found.exif = exifView(block);
    }
    // Start of frame, in any of its codings.
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker)
    ) {
      const frame = await file.view(at + 5, 4);
      found.height = frame.getUint16(0);
      found.width = frame.getUint16(2);
    }
    at += 2 + length;
  }
}
async function readPng(file, found) {
  let at = 8;
  for (let i = 0; i < MAX_ENTRIES && at + 12 <= file.size; i++) {
    const head = await file.view(at, 8),
      length = head.getUint32(0),
      type = ascii(head, 4, 4);
    if (type === "IHDR") {
      const size = await file.view(at + 8, 8);
      found.width = size.getUint32(0);
      found.height = size.getUint32(4);
    } else if (type === "eXIf" && length <= MAX_EXIF)
      found.exif = exifView(await file.view(at + 8, length));
    else if (type === "IEND") break;
    at += 12 + length;
  }
}
async function readWebp(file, found) {
  let at = 12;
  for (let i = 0; i < MAX_ENTRIES && at + 8 <= file.size; i++) {
    const head = await file.view(at, 8),
      type = ascii(head, 0, 4),
      length = head.getUint32(4, true);
    if (type === "VP8X") {
      const size = await file.view(at + 12, 6),
        u24 = (o) => size.getUint16(o, true) + size.getUint8(o + 2) * 65536;
      found.width = u24(0) + 1;
      found.height = u24(3) + 1;
    } else if (type === "EXIF" && length <= MAX_EXIF)
      found.exif = exifView(await file.view(at + 8, length));
    at += 8 + length + (length % 2);
  }
}

// ----------------------------------------------------- ISO media files and HEIC
/** The boxes between `from` and `to`: type, start of the content and end. */
async function* boxes(file, from, to) {
  let at = from;
  for (let i = 0; i < MAX_ENTRIES && at + 8 <= to; i++) {
    const head = await file.view(at, 8);
    let size = head.getUint32(0),
      start = at + 8;
    if (size === 1) {
      const large = await file.view(at + 8, 8);
      size = large.getUint32(0) * 2 ** 32 + large.getUint32(4);
      start += 8;
    } else if (size === 0) size = to - at;
    if (size < start - at) return;
    // A damaged length ends the walk after this box.
    yield { type: ascii(head, 4, 4), start, end: Math.min(at + size, to) };
    at += size;
  }
}
const inside = async (file, box, type, skip = 0) => {
  if (box)
    for await (const child of boxes(file, box.start + skip, box.end))
      if (child.type === type) return child;
  return null;
};
/** A box's content, for boxes that are small by nature. */
const content = (file, box, limit = MAX_EXIF) =>
  file.view(box.start, Math.min(box.end - box.start, limit));

/** Exif, size and rotation of the main picture in a HEIC or AVIF file. */
async function readHeif(file, found) {
  const meta = await inside(file, { start: 0, end: file.size }, "meta");
  if (!meta) return;
  const parts = {};
  for await (const box of boxes(file, meta.start + 4, meta.end))
    parts[box.type] ??= box;
  let primary = 1;
  if (parts.pitm) {
    const view = await content(file, parts.pitm);
    primary = view.getUint8(0) ? view.getUint32(4) : view.getUint16(4);
  }
  try {
    const size = await heifSize(file, parts.iprp, primary);
    Object.assign(found, size);
  } catch {
    // Without its properties the picture's size comes from the decoder.
  }
  const id = await exifItem(file, parts.iinf),
    place = id === null ? null : await itemPlace(file, parts, id);
  if (place && place.length > 8 && place.length <= MAX_EXIF) {
    const view = await file.view(place.offset, place.length),
      skip = 4 + view.getUint32(0);
    // The rotation of a HEIC is a property of the picture; its Exif
    // orientation only repeats it and must not be applied again.
    if (skip < view.byteLength)
      found.exif = parseExif(
        new DataView(
          view.buffer,
          view.byteOffset + skip,
          view.byteLength - skip,
        ),
      );
    if (found.exif) found.exif.orientation = 1;
  }
}
async function exifItem(file, iinf) {
  if (!iinf) return null;
  const version = (await file.view(iinf.start, 1)).getUint8(0);
  for await (const box of boxes(
    file,
    iinf.start + (version ? 8 : 6),
    iinf.end,
  )) {
    if (box.type !== "infe") continue;
    const view = await content(file, box, 64),
      v = view.getUint8(0);
    if (v < 2) continue;
    const at = v === 2 ? 6 : 8;
    if (ascii(view, at + 2, 4) === "Exif")
      return v === 2 ? view.getUint16(4) : view.getUint32(4);
  }
  return null;
}
/** Where the first extent of an item lies in the file. */
async function itemPlace(file, { iloc, idat }, wanted) {
  if (!iloc) return null;
  const view = await content(file, iloc),
    version = view.getUint8(0),
    sizes = view.getUint16(4),
    [offsetSize, lengthSize, baseSize, indexSize] = [12, 8, 4, 0].map(
      (shift) => (sizes >> shift) & 15,
    );
  let at = 6;
  const read = (size) => {
    let value = 0;
    for (let i = 0; i < size; i++) value = value * 256 + view.getUint8(at++);
    return value;
  };
  const count = read(version < 2 ? 2 : 4);
  for (let i = 0; i < count; i++) {
    const id = read(version < 2 ? 2 : 4),
      method = version ? read(2) & 15 : 0;
    read(2);
    const base = read(baseSize),
      extents = read(2);
    for (let k = 0; k < extents; k++) {
      if (version) read(indexSize);
      const offset = base + read(offsetSize),
        length = read(lengthSize);
      if (id === wanted && k === 0)
        return method === 0
          ? { offset, length }
          : method === 1 && idat
            ? { offset: idat.start + offset, length }
            : null;
    }
  }
  return null;
}
async function heifSize(file, iprp, primary) {
  const ipco = await inside(file, iprp, "ipco"),
    ipma = await inside(file, iprp, "ipma");
  if (!ipco || !ipma) return {};
  const properties = [];
  for await (const box of boxes(file, ipco.start, ipco.end))
    properties.push(box);
  const view = await content(file, ipma),
    version = view.getUint8(0),
    wide = view.getUint8(3) & 1;
  let at = 8,
    width = 0,
    height = 0,
    turned = false;
  for (let i = view.getUint32(4); i > 0; i--) {
    const id = version ? view.getUint32(at) : view.getUint16(at);
    at += version ? 4 : 2;
    const links = view.getUint8(at++);
    for (let k = 0; k < links; k++) {
      const index = wide
          ? view.getUint16(at) & 0x7fff
          : view.getUint8(at) & 127,
        box = properties[index - 1];
      at += wide ? 2 : 1;
      if (id !== primary || !box) continue;
      if (box.type === "ispe") {
        const size = await file.view(box.start + 4, 8);
        width = size.getUint32(0);
        height = size.getUint32(4);
      } else if (box.type === "irot")
        turned = (await file.view(box.start, 1)).getUint8(0) % 2 === 1;
    }
  }
  return turned ? { width: height, height: width } : { width, height };
}

/** A position as `+42.6953+000.8712+1500/`, in degrees, or with minutes and
 * seconds run together. */
export function parseIso6709(text) {
  const m =
    /([+-])(\d{2,6})(\.\d+)?([+-])(\d{3,7})(\.\d+)?/.exec(text ?? "") ?? null;
  if (!m) return null;
  const angle = (sign, digits, fraction, degreeDigits) => {
    const extra = digits.length - degreeDigits,
      value = Number(digits + (fraction ?? "")),
      size = 10 ** extra;
    if (![0, 2, 4].includes(extra)) return NaN;
    const degrees = Math.floor(value / size),
      rest = value - degrees * size,
      minutes = extra === 4 ? Math.floor(rest / 100) : rest,
      total =
        extra === 0
          ? value
          : degrees +
            minutes / 60 +
            (extra === 4 ? (rest - minutes * 100) / 3600 : 0);
    return sign === "-" ? -total : total;
  };
  return position(angle(m[1], m[2], m[3], 2), angle(m[4], m[5], m[6], 3));
}
/** Seconds between 1904, where these files count from, and 1970. */
const MAC_EPOCH = 2082844800;
/** Entries of an iTunes-style or QuickTime `ilst`, by their key name. */
async function metadataValues(file, meta) {
  const values = new Map();
  if (!meta) return values;
  // In a QuickTime file `meta` is a plain box, in an MP4 it has a version.
  const plain = ascii(await file.view(meta.start + 4, 4), 0, 4) === "hdlr",
    names = [],
    keys = await inside(file, meta, "keys", plain ? 0 : 4),
    list = await inside(file, meta, "ilst", plain ? 0 : 4);
  if (keys) {
    const view = await content(file, keys);
    let at = 8;
    for (let i = Math.min(view.getUint32(4), MAX_ENTRIES); i > 0; i--) {
      const size = view.getUint32(at);
      if (size < 8) break;
      names.push(ascii(view, at + 8, size - 8));
      at += size;
    }
  }
  if (list)
    for await (const entry of boxes(file, list.start, list.end)) {
      const data = await inside(file, entry, "data");
      if (!data || data.end - data.start > 1024 + 8) continue;
      const index = [...entry.type].reduce(
          (sum, c) => sum * 256 + c.charCodeAt(0),
          0,
        ),
        view = await file.view(data.start, data.end - data.start);
      values.set(
        names[index - 1] ?? entry.type,
        ascii(view, 8, view.byteLength - 8),
      );
    }
  return values;
}
async function readMovie(file, found) {
  const moov = await inside(file, { start: 0, end: file.size }, "moov");
  if (!moov) return;
  let place = null,
    date = null;
  for await (const box of boxes(file, moov.start, moov.end)) {
    try {
      if (box.type === "mvhd") {
        const view = await content(file, box, 40),
          long = view.getUint8(0) === 1,
          u64 = (at) => view.getUint32(at) * 2 ** 32 + view.getUint32(at + 4),
          created = long ? u64(4) : view.getUint32(4),
          scale = view.getUint32(long ? 20 : 12),
          length = long ? u64(24) : view.getUint32(16),
          utc = created - MAC_EPOCH;
        if (scale && length < 0xffffffff) found.duration = length / scale;
        // Zero, or a clock that was never set, is no date.
        if (utc > Date.UTC(1995) / 1000 && utc < Date.UTC(2100) / 1000)
          found.utc = utc * 1000;
      } else if (box.type === "trak" && !found.width) {
        const tkhd = await inside(file, box, "tkhd");
        if (!tkhd) continue;
        const view = await content(file, tkhd, 104),
          at = view.getUint8(0) === 1 ? 52 : 40,
          width = view.getUint32(at + 36) / 65536,
          height = view.getUint32(at + 40) / 65536,
          // The matrix swaps the axes of a video recorded upright.
          turned = view.getInt32(at) === 0 && view.getInt32(at + 4) !== 0;
        if (width && height) {
          found.width = Math.round(turned ? height : width);
          found.height = Math.round(turned ? width : height);
        }
      } else if (box.type === "udta") {
        for await (const entry of boxes(file, box.start, box.end)) {
          if (entry.type === "meta") {
            const values = await metadataValues(file, entry);
            date ??= parseDateTime(values.get("©day"));
          }
          if (!["©xyz", "©day"].includes(entry.type)) continue;
          const view = await content(file, entry, 256),
            length = Math.min(view.getUint16(0), view.byteLength - 4),
            text = ascii(view, 4, length);
          if (entry.type === "©xyz") place ??= parseIso6709(text);
          else date ??= parseDateTime(text);
        }
      } else if (box.type === "meta") {
        const values = await metadataValues(file, box);
        // Apple's own fields carry the local time with its offset.
        date =
          parseDateTime(values.get("com.apple.quicktime.creationdate")) ?? date;
        place =
          parseIso6709(values.get("com.apple.quicktime.location.ISO6709")) ??
          place;
      }
    } catch {
      // One damaged box does not make the others unreadable.
    }
  }
  if (date) Object.assign(found, date);
  if (place) Object.assign(found, place);
}

// ------------------------------------------------------------------- the file
/** The date and time many cameras and phones write into the file name: `local`
 * on the clock where it was taken, or `utc` in ms, and whether only the date is
 * known. */
export function dateFromName(name) {
  const m =
    /(?:^|\D)((?:19|20)\d{2})([-_.]?)(\d{2})\2(\d{2})(?:(?:[-_ T.]|\s*at\s*)*(\d{2})[-_.:h]?(\d{2})[-_.:m]?(\d{2})(\d{3})?)?(?=\D|$)/i.exec(
      name ?? "",
    );
  if (!m) return null;
  if (m[5]) {
    const local = localTime(m[1], m[3], m[4], m[5], m[6], m[7], m[8] ?? "");
    // Pixel phones name their files in UTC.
    if (local)
      return /^PXL_/i.test(name)
        ? { local: null, utc: Date.parse(`${local}Z`), dateOnly: false }
        : { local, utc: null, dateOnly: false };
  }
  const local = localTime(m[1], m[3], m[4], 12, 0, 0);
  return local && { local, utc: null, dateOnly: true };
}
const EXTENSIONS = {
  photo: /\.(jpe?g|jfif|png|webp|gif|avif|hei[cf]|bmp|tiff?)$/i,
  video: /\.(mp4|m4v|mov|qt|webm|mkv|3gp|avi|mts|m2ts)$/i,
};
/** `"photo"`, `"video"` or null. Some systems leave the type empty. */
export function mediaKind(file) {
  if (/^image\//i.test(file.type ?? "")) return "photo";
  if (/^video\//i.test(file.type ?? "")) return "video";
  for (const [kind, pattern] of Object.entries(EXTENSIONS))
    if (pattern.test(file.name ?? "")) return kind;
  return null;
}
/** Fills `found` step by step, so a file cut off in the middle still gives what
 * comes before the cut. */
async function readContent(file, found) {
  const head = await file.view(0, Math.min(16, file.size));
  if (head.byteLength < 12) return;
  if (head.getUint16(0) === 0xffd8) return readJpeg(file, found);
  if (head.getUint32(0) === 0x89504e47) return readPng(file, found);
  if (ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 4) === "WEBP")
    return readWebp(file, found);
  const type = ascii(head, 4, 4);
  if (type === "ftyp") {
    const brand = ascii(head, 8, 4);
    return /^(hei|hev|mif|msf|avi)/.test(brand)
      ? readHeif(file, found)
      : readMovie(file, found);
  }
  // Older QuickTime files begin without a file type.
  if (["moov", "mdat", "wide", "free", "skip"].includes(type))
    return readMovie(file, found);
}
/** What the file says about itself:
 * - `kind`, `heic` (many browsers cannot show those),
 * - `width` and `height` as seen upright, `duration` in seconds; 0 if unknown,
 * - `local`: the date and time on the clock where it was taken, and `offset`,
 *   that clock's minutes east of UTC, or null when the file does not say,
 * - `utc`: the instant in ms when only that is known,
 * - `lat`, `lng`,
 * - `source`: "camera", "name", "file" (the file's own date) or null,
 * - `uncertain`: the time is a guess: from a date without a time, a tag that
 *   editing software rewrites, or the date of the file. */
export async function readMediaMeta(file) {
  const found = {};
  try {
    await readContent(slices(file), found);
  } catch {
    // Truncated or damaged: use what other sources know.
  }
  const { exif } = found,
    turned = exif?.orientation >= 5,
    width = found.width || exif?.width || 0,
    height = found.height || exif?.height || 0,
    meta = {
      kind: mediaKind(file),
      heic:
        /hei[cf]/i.test(file.type ?? "") || /\.hei[cf]$/i.test(file.name ?? ""),
      width: turned ? height : width,
      height: turned ? width : height,
      duration: found.duration ?? 0,
      local: found.local ?? exif?.local ?? null,
      offset: found.offset ?? exif?.offset ?? null,
      utc: found.utc ?? exif?.utc ?? null,
      lat: found.lat ?? exif?.lat ?? null,
      lng: found.lng ?? exif?.lng ?? null,
      source: null,
      uncertain: !!exif?.uncertain && !found.local,
    };
  if (meta.local) meta.utc = null;
  if (meta.local || meta.utc !== null) meta.source = "camera";
  if (!meta.source || meta.uncertain) {
    const named = dateFromName(file.name),
      modified = Number(file.lastModified) || 0;
    if (named && !named.dateOnly)
      Object.assign(meta, {
        local: named.local,
        utc: named.utc,
        offset: null,
        source: "name",
        uncertain: false,
      });
    else if (!meta.source && modified > Date.UTC(1995)) {
      // Messengers keep only the date in the name. The file's own date gives
      // the time if it is from the same day (give or take the time zone).
      const sameDay =
        !named ||
        Math.abs(modified - Date.parse(`${named.local}Z`)) < 26 * 3600000;
      Object.assign(
        meta,
        sameDay
          ? { utc: modified, source: "file" }
          : { local: named.local, source: "name" },
        { uncertain: true },
      );
    } else if (!meta.source && named)
      Object.assign(meta, {
        local: named.local,
        source: "name",
        uncertain: true,
      });
  }
  return meta;
}
