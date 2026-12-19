import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { validateProject } from "../public/model.js";
const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error(
    "Usage: node scripts/account-to-journeys.mjs ACCOUNT.json OUTPUT-DIRECTORY",
  );
  process.exit(1);
}
const text = await readFile(input, "utf8");
if (Buffer.byteLength(text) > 200 * 1024 * 1024)
  throw new Error("Account export exceeds 200 MiB recovery limit.");
const account = JSON.parse(text);
const entries = account.projects;
if (!Array.isArray(entries) || entries.length > 500)
  throw new Error(
    "Expected an account export containing a bounded projects array.",
  );
await mkdir(output, { recursive: true });
let n = 0;
for (const entry of entries) {
  const project = validateProject(entry.project);
  const name = `${String(++n).padStart(3, "0")}-${
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 60) || "journey"
  }.roamframe.json`;
  await writeFile(
    path.join(output, name),
    JSON.stringify(
      { format: "roamframe-journey", version: 1, project },
      null,
      2,
    ),
    { flag: "wx", mode: 0o600 },
  );
}
console.log(`Wrote ${n} individual editable journey backups.`);
