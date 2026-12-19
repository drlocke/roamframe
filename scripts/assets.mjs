import { chromium } from "playwright";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  const svg = await readFile(
    new URL("../public/icons/icon.svg", import.meta.url),
    "utf8",
  );
  await mkdir(new URL("../public/icons/", import.meta.url), {
    recursive: true,
  });
  for (const [name, size] of [
    ["icon-192", 192],
    ["icon-512", 512],
    ["maskable-512", 512],
  ]) {
    const data = await page.evaluate(
      async ({ svg, size, mask }) => {
        const c = document.createElement("canvas");
        c.width = c.height = size;
        const ctx = c.getContext("2d");
        if (mask) {
          ctx.fillStyle = "#204b3b";
          ctx.fillRect(0, 0, size, size);
        }
        const i = new Image();
        i.src = "data:image/svg+xml;base64," + btoa(svg);
        await i.decode();
        const pad = mask ? size * 0.1 : 0;
        ctx.drawImage(i, pad, pad, size - pad * 2, size - pad * 2);
        return c.toDataURL("image/png").split(",")[1];
      },
      { svg, size, mask: name.startsWith("maskable") },
    );
    await writeFile(
      new URL(`../public/icons/${name}.png`, import.meta.url),
      Buffer.from(data, "base64"),
    );
  }
} finally {
  await browser.close();
}
