import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createProject,
  defaults,
  JOURNEY_SETTINGS,
  validateProject,
} from "../public/model.js";
import { LOOKS, LOOK_SETTINGS, matchingLook } from "../public/looks.js";

test("Every look is a valid film and touches nothing but the look", () => {
  assert(LOOKS.length >= 5 && LOOKS.length <= 6);
  assert.equal(new Set(LOOKS.map(({ id }) => id)).size, LOOKS.length);
  for (const { id, settings } of LOOKS) {
    const project = createProject([], "Test");
    Object.assign(project.settings, settings);
    assert.deepEqual(validateProject(project).settings, project.settings, id);
    for (const key of Object.keys(settings))
      assert(LOOK_SETTINGS.includes(key), `${id} sets ${key}`);
  }
  for (const key of LOOK_SETTINGS) {
    assert(Object.hasOwn(defaults, key), key);
    assert(!JOURNEY_SETTINGS.includes(key), key);
    assert(
      !/vehicle|units|language|stop(s|Pause)|showPhotos|showVideos/i.test(key),
      key,
    );
  }
});

test("The film knows which look it wears until something is changed", () => {
  assert.equal(matchingLook(defaults)?.id, "quick");
  for (const { id, settings } of LOOKS) {
    const worn = { ...defaults, ...settings };
    assert.equal(matchingLook(worn)?.id, id);
    // The journey's own choices do not matter to the look.
    assert.equal(
      matchingLook({ ...worn, units: "mi", vehicle: "porsche" })?.id,
      id,
    );
    assert.equal(matchingLook({ ...worn, textStyle: "" }), null);
  }
});

test("Changing from one look to another leaves nothing of the first behind", () => {
  for (const from of LOOKS)
    for (const to of LOOKS)
      assert.equal(
        matchingLook({ ...defaults, ...from.settings, ...to.settings })?.id,
        to.id,
      );
});

test("The page offers exactly these looks, by their names", async () => {
  const html = await readFile(
      new URL("../public/index.html", import.meta.url),
      "utf8",
    ),
    buttons = [
      ...html.matchAll(
        /<button[^>]*data-look="(\w+)"[^>]*>[\s\S]*?<span>([^<]*)<\/span/g,
      ),
    ].map(([, id, name]) => ({ id, name: name.trim() }));
  assert.deepEqual(
    buttons,
    LOOKS.map(({ id, name }) => ({ id, name })),
  );
});
