/** Reads what matters to Instagram and players out of an MP4 file's own boxes,
 * so that the tests depend on no decoder. */
const CONTAINERS = ["moov", "trak", "mdia", "minf", "stbl", "edts"];

/** `{ order, tracks }`: the boxes of the file in order, and per track its
 * handler, codec, profile, level, size, colour, samples, keyframes, frame
 * times and edit list. */
export function readMp4(data) {
  const order = [],
    tracks = [];
  const children = (start, end, track, depth) => {
    for (let offset = start; offset + 8 <= end;) {
      let size = data.readUInt32BE(offset),
        header = 8;
      const type = data.toString("latin1", offset + 4, offset + 8);
      if (size === 1) {
        size = Number(data.readBigUInt64BE(offset + 8));
        header = 16;
      }
      if (!size) size = end - offset;
      if (size < header || offset + size > end)
        throw new Error(`Broken ${type} box at ${offset}`);
      if (!depth) order.push(type);
      let current = track;
      if (type === "trak") tracks.push((current = {}));
      const at = offset + header,
        u32 = (n) => data.readUInt32BE(at + n);
      if (CONTAINERS.includes(type))
        children(at, offset + size, current, depth + 1);
      else if (current) {
        if (type === "elst") current.edits = u32(4);
        if (type === "hdlr")
          current.handler = data.toString("latin1", at + 8, at + 12);
        if (type === "mdhd") current.timescale = u32(data[at] ? 20 : 12);
        if (type === "stsz") current.samples = u32(8);
        if (type === "stss")
          current.keyframes = Array.from(
            { length: u32(4) },
            (_, i) => u32(8 + i * 4) - 1,
          );
        if (type === "stts")
          current.times = Array.from({ length: u32(4) }, (_, i) => ({
            samples: u32(8 + i * 8),
            ticks: u32(12 + i * 8),
          }));
        if (type === "ctts") current.reordered = true;
        if (type === "stsd") {
          current.codec = data.toString("latin1", at + 12, at + 16);
          if (current.codec === "avc1") {
            current.width = data.readUInt16BE(at + 40);
            current.height = data.readUInt16BE(at + 42);
            // The visual sample entry has 78 bytes before its own boxes.
            children(at + 16 + 78, offset + size, current, depth + 1);
          }
        }
        if (type === "avcC") {
          current.profile = data[at + 1];
          current.level = data[at + 3];
        }
        if (type === "colr")
          current.colour = {
            kind: data.toString("latin1", at, at + 4),
            primaries: data.readUInt16BE(at + 4),
            transfer: data.readUInt16BE(at + 6),
            matrix: data.readUInt16BE(at + 8),
            fullRange: data[at + 10] >> 7 === 1,
          };
        if (type === "pasp") current.pixel = [u32(0), u32(4)];
      }
      offset += size;
    }
  };
  children(0, data.length, null, 0);
  return { order, tracks };
}
