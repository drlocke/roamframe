import { build } from "esbuild";
import {
  mkdir,
  copyFile,
  writeFile,
  readFile,
  readdir,
  cp,
  mkdtemp,
  rm,
} from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const vendor = path.join(root, "public/vendor");
const sourceDir = path.join(root, "node_modules");
const version = JSON.parse(
  await readFile(path.join(sourceDir, "mediabunny/package.json"), "utf8"),
).version;
const shared = path.join(root, "scripts/media-shared");
const provenance = JSON.parse(
  await readFile(path.join(shared, "PROVENANCE.json"), "utf8"),
);
if (version !== provenance.version)
  throw new Error(
    "Mediabunny version changed. Update the pinned preferred shared sources before rebuilding.",
  );
for (const [name, digest] of Object.entries(provenance.sha256)) {
  const bytes = await readFile(path.join(shared, name));
  if (createHash("sha256").update(bytes).digest("hex") !== digest)
    throw new Error(
      `Preferred source changed without updated provenance: ${name}`,
    );
}
/** A tar archive of a folder in name order, without dates and owners, so the
 * same sources give the same archive on every system. */
async function tarball(folder) {
  const names = (
      await readdir(folder, { recursive: true, withFileTypes: true })
    )
      .filter((entry) => entry.isFile())
      .map((entry) =>
        path
          .relative(folder, path.join(entry.parentPath, entry.name))
          .replaceAll(path.sep, "/"),
      )
      .sort(),
    parts = [];
  for (const name of names) {
    if (Buffer.byteLength(name) > 100)
      throw new Error(`Name too long: ${name}`);
    const data = await readFile(path.join(folder, name)),
      header = Buffer.alloc(512),
      octal = (n, size) => `${n.toString(8).padStart(size - 1, "0")}\0`;
    header.write(name, 0);
    header.write(octal(0o644, 8), 100);
    header.write(octal(0, 8), 108);
    header.write(octal(0, 8), 116);
    header.write(octal(data.length, 12), 124);
    header.write(octal(0, 12), 136);
    header.write("        0", 148);
    header.write("ustar\x0000", 257);
    header.write(
      `${header
        .reduce((sum, byte) => sum + byte, 0)
        .toString(8)
        .padStart(6, "0")}\0 `,
      148,
    );
    parts.push(header, data, Buffer.alloc(-data.length & 511));
  }
  return Buffer.concat([...parts, Buffer.alloc(1024)]);
}
await mkdir(vendor, { recursive: true });
await build({
  entryPoints: [path.join(root, "scripts/media-codecs-entry.mjs")],
  outfile: path.join(vendor, "media-codecs.mjs"),
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2021",
  minify: true,
  legalComments: "eof",
  banner: {
    js: `/* Mediabunny ${version}; see MEDIA-LICENSES.md and media-sources.tar.gz. */`,
  },
});
await copyFile(
  path.join(sourceDir, "mediabunny/LICENSE"),
  path.join(vendor, "MEDIA-MPL-2.0.txt"),
);
const staging = await mkdtemp(
  path.join(os.tmpdir(), "roamframe-media-source-"),
);
try {
  for (const name of ["src", "LICENSE", "README.md", "package.json"])
    await cp(
      path.join(sourceDir, "mediabunny", name),
      path.join(staging, "mediabunny", name),
      { recursive: true },
    );
  await cp(shared, path.join(staging, "mediabunny/shared"), {
    recursive: true,
  });
  for (const name of ["media-codecs-entry.mjs", "vendor-media.mjs"])
    await cp(path.join(root, "scripts", name), path.join(staging, name));
  await writeFile(
    path.join(vendor, "media-sources.tar.gz"),
    gzipSync(await tarball(staging), { level: 9 }),
  );
} finally {
  await rm(staging, { recursive: true, force: true });
}
// The new application is video-only. Retire the complete previous AAC runtime,
// its corresponding FFmpeg source, and notices together, never partially.
for (const name of [
  "media-aac-runtime.mjs",
  "media-aac-worker.mjs",
  "ffmpeg-source.tar.gz",
  "MEDIA-AAC-BUILD.md",
  "MEDIA-AAC-PROVENANCE.json",
  "MEDIA-AAC-UPSTREAM.md",
  "MEDIA-EMSCRIPTEN-LICENSE.txt",
  "MEDIA-FFMPEG-LGPL-2.1.txt",
])
  await rm(path.join(vendor, name), { force: true });
await writeFile(
  path.join(vendor, "MEDIA-LICENSES.md"),
  `# Browser media dependencies

The browser video bundle contains **Mediabunny ${version}**, copyright Vanilagy and contributors, under Mozilla Public License 2.0. The complete MPL is supplied in **MEDIA-MPL-2.0.txt**. The application's original MIT source is separate.

Complete preferred TypeScript source, all pinned shared parser helpers missing from the npm source package, original metadata/licenses, and the Roamframe bundle entry/build script are supplied in **media-sources.tar.gz**. The shared sources' upstream version, URL and hashes are in **scripts/media-shared/PROVENANCE.json**. Core library source is unmodified; Roamframe exports only the interfaces it needs: the canvas H.264 encoder and MP4 muxer for the film, and the MP4, MOV, WebM and Matroska readers for videos people add to it. Preserve these source/license notices when redistributing.

Upstream source: https://github.com/Vanilagy/mediabunny/tree/v${version} . Install development dependencies and run **node scripts/vendor-media.mjs** to rebuild the local browser bundle and source archive. If updating Mediabunny, also update the pinned shared TypeScript sources and provenance; the build rejects a mismatched version/hash.

Roamframe 1.2 film export is silent and creates no audio track. No FFmpeg library, AAC extension, WebAssembly runtime, audio worker, or server encoder is shipped or needed. The earlier AAC/FFmpeg files and their notices were retired together. Generic codec-format parser TypeScript in Mediabunny's complete source is ordinary MPL source, not a bundled FFmpeg runtime.
`,
);
console.log(
  `Vendored video-only Mediabunny ${version}, complete preferred source, and MPL notices.`,
);
