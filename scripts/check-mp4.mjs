import { readFile } from "node:fs/promises";
import { Input, BufferSource, ALL_FORMATS } from "mediabunny";
const file = process.argv[2];
if (!file)
  throw new Error("Usage: node scripts/check-mp4.mjs path/to/video.mp4");
const input = new Input({
  source: new BufferSource(await readFile(file)),
  formats: ALL_FORMATS,
});
try {
  const video = await input.getPrimaryVideoTrack(),
    audio = await input.getPrimaryAudioTrack();
  if (!video) throw new Error("No video track");
  const stats = await video.computePacketStats();
  console.log(
    JSON.stringify(
      {
        duration: await input.computeDuration(),
        video: {
          codec: video.codec,
          width: video.displayWidth,
          height: video.displayHeight,
          ...stats,
        },
        audio: audio
          ? {
              codec: audio.codec,
              sampleRate: audio.sampleRate,
              channels: audio.numberOfChannels,
            }
          : null,
      },
      null,
      2,
    ),
  );
} finally {
  input.dispose();
}
