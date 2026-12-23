/** Suites work with many film settings, so they start with every group of the
 * film panel open. `target` is a Playwright page or browser context. */
import { readFile } from "node:fs/promises";
import { GROUPS_KEY } from "../public/setting-groups.js";

const page = await readFile(
  new URL("../public/index.html", import.meta.url),
  "utf8",
);
export const GROUPS = [
  ...page.matchAll(/<details class="setting-group" id="(\w+)"/g),
].map(([, id]) => id);

export const openSettingGroups = (target) =>
  target.addInitScript(
    ([key, groups]) => {
      try {
        localStorage.getItem(key) ??
          localStorage.setItem(key, JSON.stringify(groups));
      } catch {}
    },
    [GROUPS_KEY, GROUPS],
  );
