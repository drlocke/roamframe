import { chromium } from "playwright";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const frames = [
  {
    n: 7,
    title: "The whole journey",
    caption: "971 km estimated · 4 days · 5 places · 3 nights",
  },
  {
    n: 2,
    title: "Toulouse · France",
    caption: "First hotel night · leave at 09:00",
  },
  {
    n: 4,
    title: "Andorra la Vella · Andorra",
    caption: "Second hotel night · leave at 08:30",
  },
  {
    n: 5,
    title: "Barcelona · Spain",
    caption: "Third hotel night · leave at 08:00",
  },
];
const cards = await Promise.all(
  frames.map(async (f) => ({
    ...f,
    data: (await readFile(`public/docs/example-frame-${f.n}.jpg`)).toString(
      "base64",
    ),
  })),
);
const style = `*{box-sizing:border-box}body{margin:0;padding:40px;background:#f6f4eb;color:#244439;font-family:Arial,sans-serif}h1{font:42px Georgia;margin:0 0 10px}.intro{color:#65716a;font-size:17px;margin:0 0 24px}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:22px}figure{margin:0;background:#fffef9;padding:10px;border:1px solid #dcded2;border-radius:16px;overflow:hidden}img{display:block;width:100%;aspect-ratio:9/16;border-radius:8px}h2{font-size:19px;margin:18px 4px 7px}figcaption p{font-size:13px;line-height:1.5;margin:0 4px 10px;color:#65716a}.foot{font-size:13px;color:#65716a;margin:22px 0 0}a{text-decoration:underline;color:#285443}@media(max-width:800px){body{padding:20px}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}h1{font-size:30px}}`;
const body = `<h1>Bordeaux → Valencia</h1><p class="intro">Four driving days. Three hotel nights. One little road movie.</p><div class="grid">${cards.map((f) => `<figure><img src="data:image/jpeg;base64,${f.data}" alt="Actual exported film frame: ${f.title}"><figcaption><h2>${f.title}</h2><p>${f.caption}</p></figcaption></figure>`).join("")}</div><p class="foot">FICTIONAL DEMO · Original BMW M3 Touring drawing in Isle of Man Green · Red travelled trail · 8 seconds · silent · 9:16 / 1080 × 1920 / 30 fps<br>These are frames decoded from the actual exported video. Clean regional atlas: Natural Earth public-domain geography. No map credits are burned into the video.</p>`;
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1472, height: 900 },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${style}</style></head><body>${body}</body></html>`,
  );
  await page
    .locator("img")
    .evaluateAll(async (images) => Promise.all(images.map((i) => i.decode())));
  await page.screenshot({
    path: "public/docs/example-contact-sheet.png",
    fullPage: true,
  });
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bordeaux to Valencia example — Roamframe</title><link rel="stylesheet" href="/docs/example-contact-sheet.css"></head><body>${body.replace(/data:image\/jpeg;base64,[^"]+/g, () => `/docs/example-frame-${frames.shift().n}.jpg`)}<p><a href="/examples/bordeaux-valencia.mp4?v=1.7.0">Watch or download the actual MP4 →</a> · <a href="/">Open Roamframe</a></p></body></html>`;
  await writeFile("public/docs/example-contact-sheet.html", html);
  await writeFile("public/docs/example-contact-sheet.css", style);
  console.log("Actual exported frame contact sheet created.");
  // Independently decode the first native frame, including before the opening
  // zoom. This proves that preparation/loading canvases are not the first I-frame.
  await mkdir("artifacts", { recursive: true });
  for (const [file, name] of [
    ["public/examples/bordeaux-valencia.mp4", "street"],
    ["artifacts/bordeaux-valencia-satellite.mp4", "satellite"],
  ]) {
    let bytes;
    try {
      bytes = await readFile(file);
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    const frame = await page.evaluate(async (base64) => {
      const binary = atob(base64),
        data = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([data], { type: "video/mp4" }));
      const video = document.createElement("video");
      video.muted = true;
      video.preload = "auto";
      video.src = url;
      document.body.append(video);
      await new Promise((resolve, reject) => {
        video.onloadeddata = resolve;
        video.onerror = () => reject(Error("First-frame decode failed"));
      });
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const c = canvas.getContext("2d");
      c.drawImage(video, 0, 0);
      const pixels = c.getImageData(0, 0, canvas.width, canvas.height).data,
        colours = new Set();
      let minimum = 255,
        maximum = 0;
      for (let y = 16; y < canvas.height; y += 31)
        for (let x = 16; x < canvas.width; x += 31) {
          const index = (y * canvas.width + x) * 4,
            red = pixels[index],
            green = pixels[index + 1],
            blue = pixels[index + 2],
            luminance = (red + green + blue) / 3;
          minimum = Math.min(minimum, luminance);
          maximum = Math.max(maximum, luminance);
          colours.add(`${red >> 3}:${green >> 3}:${blue >> 3}`);
        }
      const jpeg = canvas.toDataURL("image/jpeg", 0.92).split(",")[1];
      video.remove();
      URL.revokeObjectURL(url);
      return {
        jpeg,
        width: canvas.width,
        height: canvas.height,
        time: video.currentTime,
        colourCount: colours.size,
        luminanceRange: maximum - minimum,
      };
    }, bytes.toString("base64"));
    if (frame.width !== 1080 || frame.height !== 1920 || frame.time !== 0)
      throw Error("Unexpected first-frame dimensions/timestamp");
    if (frame.colourCount < 25 || frame.luminanceRange < 25)
      throw Error(
        "The first native video frame is blank or lacks actual map detail",
      );
    await writeFile(
      `artifacts/${name}-first-frame.jpg`,
      Buffer.from(frame.jpeg, "base64"),
    );
    console.log(`Decoded actual ${name} frame at 0 seconds, 1080x1920.`);
  }
} finally {
  await browser.close();
}
