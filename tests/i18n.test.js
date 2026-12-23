import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  language,
  locale,
  number,
  onLanguageChange,
  pageTexts,
  preferredLanguage,
  localPage,
  setLanguage,
  t,
  tn,
  translateMessage,
} from "../public/i18n.js";
import german from "../public/locales/de.js";
import { validateProject } from "../public/model.js";
import { collect, compare, parsePage } from "../scripts/check-translations.mjs";

const page = async (name) =>
  parsePage(await readFile(`public/${name}`, "utf8"));
const texts = (markup) => [...pageTexts(parsePage(markup))];
/** Leaves the shared module in English for the next test. */
const inGerman = async (run) => {
  await setLanguage("de");
  try {
    await run();
  } finally {
    await setLanguage("en");
  }
};

test("the browser decides on the language until someone chooses one", () => {
  const choose = (search, stored, ...languages) =>
    preferredLanguage({ search, stored, languages });
  assert.equal(choose("", null, "de-CH", "en"), "de");
  assert.equal(choose("", null, "en-GB", "de"), "en");
  assert.equal(choose("", null, "fr-FR"), "en");
  assert.equal(choose("", null), "en");
  assert.equal(choose("", "en", "de-DE"), "en");
  assert.equal(choose("?lang=de", "en", "en-US"), "de");
  assert.equal(choose("?lang=xx", "constructor", "de"), "de");
});

test("texts, numbers and counts follow the language", async () => {
  assert.equal(t("Add a stop"), "Add a stop");
  assert.equal(tn(1, "{n} day", "{n} days"), "1 day");
  const heard = [],
    stop = onLanguageChange((choice) => heard.push(choice));
  await inGerman(() => {
    assert.deepEqual([language(), locale()], ["de", "de-DE"]);
    assert.equal(t("Add a stop"), "Halt hinzufügen");
    assert.equal(t("Nobody translated this"), "Nobody translated this");
    assert.equal(t("constructor"), "constructor");
    assert.equal(tn(1, "{n} day", "{n} days"), "1 Tag");
    assert.equal(tn(1200, "{n} day", "{n} days"), "1.200 Tage");
    assert.equal(number(11.5), "11,5");
  });
  stop();
  await setLanguage("en");
  assert.deepEqual(heard, ["de", "en"]);
  assert.equal(number(1200.5), "1,200.5");
});

test("messages made in English are translated where they are shown", async () => {
  const problem = (project) => {
    try {
      validateProject(project);
    } catch (error) {
      return error.message;
    }
  };
  const message = problem({ schemaVersion: 1 });
  assert.equal(translateMessage(message), message);
  await inGerman(() => {
    // A message inside a message, both with values of their own.
    assert.equal(
      translateMessage(message),
      "Ungültige Sicherung: fehlende Pflichtfelder bei: Reise.",
    );
    assert.equal(translateMessage("3 days"), "3 Tage");
    assert.equal(translateMessage("1,200 days"), "1.200 Tage");
    assert.equal(translateMessage("Total failure 7"), "Total failure 7");
    // Not "{from} to {to}", which is made for places.
    assert.equal(translateMessage("Failed to fetch"), "Failed to fetch");
    assert.equal(translateMessage(""), "");
    assert.equal(translateMessage(undefined), undefined);
  });
});

test("a sentence with markup is one text, and marked text is left alone", () => {
  assert.deepEqual(
    texts(
      `<p>Tap <strong>Export</strong>,\n   then <a href="#">Next</a>.<br>Done.</p>
       <button aria-label="Close"><svg><title>x</title></svg></button>
       <p>Saved as <b id="name">file</b> today</p>
       <span translate="no">roamframe</span><a lang="de">Deutsch</a>
       <template><i title="Hint">12</i></template>`,
    ).map(({ attribute, text }) => [attribute, text]),
    [
      [undefined, "Tap <1>Export</1>, then <2>Next</2>.<3/>Done."],
      ["aria-label", "Close"],
      [undefined, "Saved as <1/> today"],
      [undefined, "file"],
      ["title", "Hint"],
    ],
  );
});

test("the interface is completely translated", async () => {
  const found = await collect(),
    { missing, differing } = compare(german, found),
    help = "see `node scripts/check-translations.mjs`";
  assert.ok(found.uses.length > 400);
  assert.deepEqual(missing, [], `missing translations, ${help}`);
  assert.deepEqual(differing, [], `placeholders or markup differ, ${help}`);
  assert.deepEqual(found.problems, [], help);
});

test("the check notices gaps and broken placeholders", () => {
  const uses = [
      { kind: "page", text: "Save", at: "a" },
      { kind: "t", text: "{n} days", at: "b" },
      { kind: "message", text: "Bad file: {}", at: "c" },
      { kind: "page", text: "Tap <1>here</1>", at: "d" },
    ],
    result = compare(
      {
        "{n} days": "{m} Tage",
        "Bad file: {name}": "Fehlerhafte Datei: {name}",
        "Tap <1>here</1>": "Tippe <1/>",
        Old: "Alt",
      },
      { uses },
    );
  assert.deepEqual(result.missing, [{ text: "Save", at: ["a"] }]);
  assert.deepEqual(result.differing, ["{n} days", "Tap <1>here</1>"]);
  assert.deepEqual(result.unused, ["Old"]);
});

test("German texts keep to the house style", () => {
  for (const [key, text] of Object.entries(german)) {
    if (key !== "{start} – {end}")
      assert.doesNotMatch(text, /—|["“](?=\p{L})|\s–\s|\.\.\./u, key);
    // "Sie" is only right for "they", at the start of a sentence.
    assert.doesNotMatch(text, /[^.!?:] (Sie|Ihnen|Ihre?[mnrs]?)\b/, key);
    assert.equal(
      (text.match(/„/g) ?? []).length,
      (text.match(/“/g) ?? []).length,
      key,
    );
  }
});

/** Tags, classes, ids and links of a page, without its words. */
function outline(node) {
  if (node.nodeType !== 1) return node.childNodes?.flatMap(outline) ?? [];
  const own = [...node.attributes]
    .filter(([name]) => !["alt", "aria-label", "lang"].includes(name))
    .map(([name, value]) => {
      if (name === "href" || name === "src")
        value = value.replace(/\.de\.html/, ".html").replace(/hl=\w+/, "hl=");
      if (/language/.test(node.attributes.get("class") ?? "")) value = "";
      return `${name}=${value}`;
    });
  return [
    [node.nodeName, ...own].join(" "),
    ...node.childNodes.flatMap(outline),
  ];
}
const elements = (node) =>
  (node.childNodes ?? []).flatMap((child) => [child, ...elements(child)]);

/** The final words of these German pages are still to be written: remove a
 * name once its text is there, and its tests count again. */
const DRAFTS = ["guide"];
const both = (name) =>
  Promise.all([page(`${name}.html`), page(`${name}.de.html`)]);
for (const name of ["guide", "privacy"]) {
  const todo = DRAFTS.includes(name) && "the German text follows";
  test(
    `the ${name} page says the same in both languages`,
    { todo },
    async () => {
      const [english, translated] = await both(name);
      assert.deepEqual(outline(translated), outline(english));
      const [before, after] = [english, translated].map((p) => [
        ...pageTexts(p),
      ]);
      assert.equal(after.length, before.length);
      // Nothing was left in English, except for names.
      const same = after.filter(({ text }, i) => text === before[i].text);
      assert.deepEqual(
        same
          .map(({ text }) => text)
          .filter((text) => /\p{L}+ \p{L}+ \p{L}+/u.test(text)),
        [],
      );
      for (const [i, { text }] of after.entries())
        assert.equal(
          (text.match(/<\d+>/g) ?? []).length,
          (before[i].text.match(/<\d+>/g) ?? []).length,
          text,
        );
    },
  );

  test(`the ${name} page links to its other language and to its own pages`, async () => {
    const [english, translated] = await both(name);
    for (const [lang, document, own, other] of [
      ["en", english, `${name}.html`, `${name}.de.html`],
      ["de", translated, `${name}.de.html`, `${name}.html`],
    ]) {
      const all = elements(document).filter((node) => node.nodeType === 1),
        links = all.filter((node) => node.hasAttribute("href")),
        html = all.find((node) => node.nodeName === "html");
      assert.equal(html.getAttribute("lang"), lang);
      const [toOther] = links.filter((a) => a.hasAttribute("data-language"));
      assert.equal(toOther.getAttribute("href"), other);
      assert.equal(
        toOther.getAttribute("hreflang"),
        toOther.getAttribute("lang"),
      );
      assert.notEqual(toOther.getAttribute("lang"), lang);
      for (const link of links) {
        const href = link.getAttribute("href");
        assert.doesNotMatch(href, /^\//, "links work below a sub-path");
        if (/^(guide|privacy)/.test(href) && !link.hasAttribute("hreflang"))
          assert.equal(/\.de\.html/.test(href), lang === "de", href);
      }
      assert.ok(links.some((a) => a.getAttribute("href") === own));
      // Links within a page and to its sections lead somewhere.
      const ids = new Set(all.map((node) => node.getAttribute("id")));
      for (const link of links) {
        const [file, id] = link.getAttribute("href").split("#");
        if (id && ["", own].includes(file)) assert.ok(ids.has(id), id);
      }
    }
  });

  test(
    `the German ${name} page quotes the interface as it is`,
    { todo },
    async () => {
      // Labels of the editor in the English page have to be its translations in
      // the German one, or readers look for a button that does not exist.
      const spoken = new Set(Object.values(german));
      // Buttons of the phone, which has words of its own for them.
      const phone = new Set(["Save"]);
      const [english, translated] = await Promise.all(
        [`${name}.html`, `${name}.de.html`].map(async (file) =>
          elements(await page(file))
            .filter((node) => /^(strong|b)$/.test(node.nodeName))
            .map((node) =>
              elements(node)
                .map((n) => n.data ?? "")
                .join(""),
            ),
        ),
      );
      english.forEach((label, i) => {
        const key = label.replace(/\s+/g, " ").trim();
        if (Object.hasOwn(german, key) && !phone.has(key))
          assert.ok(
            spoken.has(translated[i].replace(/\s+/g, " ").trim()),
            `${name}: ${key} → ${translated[i]}`,
          );
      });
    },
  );
}

test("links lead to the page in the language of the interface", async () => {
  assert.equal(localPage("guide.html#android"), "guide.html#android");
  await inGerman(() => {
    assert.equal(localPage("guide.html#android"), "guide.de.html#android");
    assert.equal(localPage("./privacy.html"), "./privacy.de.html");
    assert.equal(localPage("privacy.de.html"), "privacy.de.html");
    assert.equal(
      localPage("https://example.org/guide.html"),
      "https://example.org/guide.html",
    );
  });
});
