/** The interface language.
 *
 * English source text is the key: a sentence without a translation simply stays
 * English. Placeholders are written `{name}`; inline markup inside a sentence
 * of the page is written `<1>…</1>`, or `<1/>` for an element without text.
 *
 * - Text made in JavaScript: `t("Hello {name}", { name })`, counted text `tn()`.
 *   Call them when the text is shown, never while a module loads: the
 *   dictionary arrives later, and the language can change at any time.
 * - Text in markup stays plain English. `translatePage()` finds and translates
 *   it, in the page itself and in any new element handed to it.
 * - Errors and notes made elsewhere stay English where they are made and go
 *   through `translateMessage()` where they are shown.
 *
 * `node scripts/check-translations.mjs` lists what is missing. */
export const LANGUAGES = Object.freeze({ en: "English", de: "Deutsch" });
export const LANGUAGE_KEY = "roamframe-language-v1";
/** Loaded only when needed; the service worker keeps them for offline use. */
const LOADERS = { de: () => import("./locales/de.js") };

let dictionary = null,
  current = "en",
  ready = null,
  changes = 0;
const listeners = new Set();

export const language = () => current;
/** Locale for dates and numbers in the interface. */
export const locale = () => (current === "de" ? "de-DE" : "en-GB");
const entry = (words, text) =>
  words && Object.hasOwn(words, text) ? words[text] : undefined;
export function t(text, values = null) {
  const translated = entry(dictionary, text) ?? text;
  return values
    ? translated.replace(/\{(\w+)\}/g, (match, key) =>
        Object.hasOwn(values, key) ? String(values[key]) : match,
      )
    : translated;
}
export const number = (value, options) =>
  Number(value).toLocaleString(locale(), options);
/** A counted phrase: `tn(3, "{n} photo", "{n} photos")`. English and German
 * both use the singular for exactly one. */
export const tn = (n, one, many, values = {}) =>
  t(n === 1 ? one : many, { n: number(n), ...values });

/* ------------------------------------------------------ finished sentences */

const escaped = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
const NUMERIC = /^\d[\d.,]*$/;
const PLACEHOLDER = /\{(\w+)\}/;
/** Finds the text with placeholders that a finished sentence was made from:
 * "{n} days" for "3 days", with its values. `{n}` stands for a number. Texts
 * with too few words of their own would match too much: `least` is the number
 * of letters that they need. */
function matcher(texts, least) {
  const patterns = texts
    .filter((text) => {
      const [, ...more] = text.split(PLACEHOLDER);
      if (!more.length) return false;
      const letters = text.replace(/\{\w+\}|\P{L}/gu, "").length;
      return letters >= (/^\{n\} \p{L}+$/u.test(text) ? 1 : least);
    })
    .map((text) => {
      const parts = text.split(PLACEHOLDER),
        literal = parts.filter((_, i) => i % 2 === 0);
      return {
        text,
        names: parts.filter((_, i) => i % 2),
        lead: literal[0].length,
        weight: literal.join("").length,
        pattern: new RegExp(
          `^${parts.map((part, i) => (i % 2 ? (part === "n" ? "(\\d[\\d.,]*)" : "([\\s\\S]+?)") : escaped(part))).join("")}$`,
        ),
      };
    })
    // The most specific sentence wins. One that starts with its own words goes
    // first: "Invalid backup: {problem}" holds another message at its end.
    .sort((a, b) => b.lead - a.lead || b.weight - a.weight);
  return (shown) => {
    for (const { text, names, pattern } of patterns) {
      const found = pattern.exec(shown);
      if (found)
        return { text, values: names.map((name, i) => [name, found[i + 1]]) };
    }
    return null;
  };
}
const lookups = new WeakMap();
/** Both directions of a dictionary, prepared on first use. */
function lookup(words) {
  if (!lookups.has(words)) {
    const reverse = new Map();
    for (const [key, value] of Object.entries(words))
      if (!reverse.has(value)) reverse.set(value, key);
    lookups.set(words, {
      reverse,
      // Any English error can come along here: "Failed to fetch" is not
      // "{from} to {to}".
      fromEnglish: matcher(Object.keys(words), 9),
      toEnglish: matcher([...reverse.keys()], 1),
    });
  }
  return lookups.get(words);
}
const fill = (text, values) =>
  text.replace(/\{(\w+)\}/g, (match, key) => values.get(key) ?? match);

/** Translates a finished English message: an error, a warning or a status made
 * by a module that does not know the interface. Messages with values match
 * their key with placeholders, and values that are messages themselves are
 * translated too. Unknown text is returned as it is. */
export function translateMessage(message) {
  if (!dictionary || !message) return message;
  const exact = entry(dictionary, message);
  if (exact !== undefined) return exact;
  const found = lookup(dictionary).fromEnglish(message);
  if (!found) return message;
  return fill(
    dictionary[found.text],
    new Map(
      found.values.map(([name, value]) => [
        name,
        NUMERIC.test(value) && Number.isFinite(+value.replaceAll(",", ""))
          ? // As precise as written: "1.50" is not rounded or shortened.
            number(value.replaceAll(",", ""), {
              minimumFractionDigits: value.split(".")[1]?.length ?? 0,
              maximumFractionDigits: value.split(".")[1]?.length ?? 0,
            })
          : translateMessage(value),
      ]),
    ),
  );
}
/** The English source of text shown in the language of `words`. */
function english(shown, words) {
  const { reverse, toEnglish } = lookup(words);
  if (reverse.has(shown)) return reverse.get(shown);
  const found = toEnglish(shown);
  if (!found) return shown;
  return fill(
    reverse.get(found.text),
    new Map(
      found.values.map(([name, value]) => [
        name,
        NUMERIC.test(value)
          ? value.replace(/[.,]/g, (mark) => (mark === "." ? "," : "."))
          : english(value, words),
      ]),
    ),
  );
}

/* ------------------------------------------------------------------ markup */

const ATTRIBUTES = ["aria-label", "aria-description", "title", "placeholder"];
const INLINE = new Set(
  "A ABBR B BR CODE EM I KBD MARK SMALL SPAN STRONG SUB SUP TIME".split(" "),
);
const SKIPPED = new Set(["SCRIPT", "STYLE", "SVG", "TEXTAREA"]);
const TEXT = 3,
  ELEMENT = 1;
const words = (text) => /\p{L}/u.test(text);
/** Line breaks of the markup are spaces; a no-break space is meant. */
const squash = (text) => text.replace(/[ \t\r\n]+/g, " ").trim();
const nameOf = (node) => node.nodeName.toUpperCase();
/** Text that must stay as it is: `translate="no"`, or marked with a language of
 * its own (other than the page's). */
const fixed = (element) =>
  element.getAttribute("translate") === "no" ||
  (element.hasAttribute("lang") && nameOf(element) !== "HTML");
const lettered = (node) =>
  node.nodeType === TEXT
    ? words(node.data)
    : node.nodeType === ELEMENT &&
      !SKIPPED.has(nameOf(node)) &&
      [...node.childNodes].some(lettered);
/** Inline markup whose text belongs to the sentence around it. An element with
 * an id is filled in by a script and keeps its own text. */
const transparent = (node) =>
  node.nodeType === ELEMENT &&
  INLINE.has(nameOf(node)) &&
  !fixed(node) &&
  !node.hasAttribute("id") &&
  lettered(node);
/** Text with markup inside is one sentence, never a set of fragments. */
function isSentence(element) {
  const children = [...element.childNodes],
    texts = children.filter(
      (node) => node.nodeType === TEXT && words(node.data),
    );
  return (
    texts.length > 1 ||
    (texts.length === 1 &&
      children.some((node) => transparent(node) || nameOf(node) === "BR"))
  );
}
/** The sentence of an element, and the elements inside it in order. */
function describe(element, slots = []) {
  let text = "";
  for (const child of element.childNodes) {
    if (child.nodeType === TEXT) text += child.data;
    if (child.nodeType !== ELEMENT) continue;
    const n = slots.push(child);
    text += transparent(child)
      ? `<${n}>${describe(child, slots).text}</${n}>`
      : `<${n}/>`;
  }
  return { text: squash(text), slots };
}
const tags = (text) => (text.match(/<\/?\d+\/?>/g) ?? []).sort().join();
/** Writes a sentence into its element and keeps the elements inside it. */
function arrange(element, sentence, slots) {
  const open = [{ element, nodes: [] }];
  for (const part of sentence.split(/(<\/?\d+\/?>)/)) {
    const tag = /^<(\/?)(\d+)(\/?)>$/.exec(part);
    if (!tag) {
      if (part) open.at(-1).nodes.push(document.createTextNode(part));
    } else if (tag[1]) {
      const done = open.pop();
      done.element.replaceChildren(...done.nodes);
    } else {
      const slot = slots[tag[2] - 1];
      open.at(-1).nodes.push(slot);
      if (!tag[3]) open.push({ element: slot, nodes: [] });
    }
  }
  element.replaceChildren(...open[0].nodes);
}

/** Every translatable piece below `node`: `{ node, text }` for a text node,
 * with `slots` for a sentence with markup, with `attribute` for an attribute. */
export function* pageTexts(node) {
  if (node.nodeType === TEXT) {
    if (words(node.data)) yield { node, text: squash(node.data) };
    return;
  }
  if (node.nodeType === ELEMENT) {
    if (SKIPPED.has(nameOf(node)) || fixed(node)) return;
    yield* attributeTexts(node);
    if (isSentence(node)) {
      const { text, slots } = describe(node);
      yield { node, text, slots };
      for (const slot of slots)
        if (transparent(slot)) yield* attributeTexts(slot);
        else yield* pageTexts(slot);
      return;
    }
  }
  const root = nameOf(node) === "TEMPLATE" ? node.content : node;
  for (const child of [...root.childNodes]) yield* pageTexts(child);
}
function* attributeTexts(node) {
  const name = nameOf(node),
    names = [...ATTRIBUTES];
  if (name === "IMG") names.push("alt");
  if (name === "OPTGROUP" || name === "TRACK") names.push("label");
  if (name === "META" && node.getAttribute("name") === "description")
    names.push("content");
  for (const attribute of names) {
    const value = node.getAttribute(attribute);
    if (value && words(value)) yield { node, attribute, text: squash(value) };
  }
}

/** What each piece of the page said in English, and what it was given instead.
 * A piece that shows something else by now was rewritten by a script. */
const known = new WeakMap();
/** `before` is the dictionary of the language that text without a record may
 * be written in, because `t()` made it. */
function translateBelow(root, before, switched = false) {
  for (const piece of [...pageTexts(root)]) {
    const { node, attribute } = piece,
      records = known.get(node) ?? new Map(),
      record = records.get(attribute);
    let source = record?.shown === piece.text ? record.key : piece.text,
      slots = record?.shown === piece.text ? record.slots : piece.slots;
    if (source === piece.text && before && record?.shown !== piece.text)
      // Markup is English unless its text was made by `t()`.
      if (switched || entry(before, source) === undefined)
        source = english(source, before);
    let shown =
      entry(dictionary, source) ??
      (switched ? translateMessage(source) : source);
    if (slots && tags(shown) !== tags(source)) shown = source;
    if (shown !== piece.text)
      if (attribute) node.setAttribute(attribute, shown);
      else if (slots) arrange(node, shown, slots);
      else {
        const [, lead, trail] = /^(\s*)[\s\S]*?(\s*)$/.exec(node.data);
        node.data = lead + shown + trail;
      }
    records.set(attribute, {
      key: source,
      slots,
      // Moved elements are numbered anew when the sentence is read again.
      shown: slots ? describe(node).text : shown,
    });
    known.set(node, records);
  }
  for (const link of linksBelow(root))
    link.setAttribute("href", localPage(link.getAttribute("href")));
}
/** Translates static markup: text, sentences with markup, and attributes. Call
 * it for elements created later, before names or notes of the journey are put
 * into them, or mark those with `translate="no"`. */
export function translatePage(root = document) {
  translateBelow(root, dictionary);
}

/** The guide and the privacy page exist once per language. */
const PAGE = /^((?:\.\/)?(?:guide|privacy))(?:\.de)?\.html(?=$|[?#])/;
export const localPage = (href) =>
  href.replace(PAGE, `$1${current === "de" ? ".de" : ""}.html`);
function* linksBelow(root) {
  const selector = 'a[href*="guide."], a[href*="privacy."]';
  for (const link of root.querySelectorAll?.(selector) ?? [])
    if (!fixed(link)) yield link;
  for (const template of root.querySelectorAll?.("template") ?? [])
    yield* linksBelow(template.content);
}

/* ------------------------------------------------------------------ choice */

function rememberedLanguage() {
  try {
    return localStorage.getItem(LANGUAGE_KEY);
  } catch {
    return null;
  }
}
export function rememberLanguage(choice) {
  try {
    localStorage.setItem(LANGUAGE_KEY, choice);
  } catch {
    // Without storage the choice lasts until the page closes.
  }
}
/** `?lang=de` decides for one visit, then the stored choice, then the first
 * language of the browser that Roamframe speaks. */
export function preferredLanguage({
  search = globalThis.location?.search ?? "",
  stored = rememberedLanguage(),
  languages = globalThis.navigator?.languages ?? [],
} = {}) {
  const spoken = (code) => Object.hasOwn(LANGUAGES, code ?? "");
  return (
    [
      new URLSearchParams(search).get("lang"),
      stored,
      ...languages.map((code) => code.toLowerCase().split("-")[0]),
    ].find(spoken) ?? "en"
  );
}
/** Shows the interface in `choice` and keeps that choice for the next visit.
 * Rejects, and changes nothing, when the dictionary cannot be loaded. */
export async function setLanguage(choice, { store = true } = {}) {
  const change = ++changes,
    next = choice === "en" ? null : (await LOADERS[choice]()).default;
  // A later choice was faster than this one's dictionary.
  if (change !== changes) return;
  const before = dictionary;
  dictionary = next;
  current = choice;
  if (store) rememberLanguage(choice);
  if (typeof document !== "undefined") {
    document.documentElement.lang = choice;
    translateBelow(document, before, true);
  }
  for (const listener of listeners) listener(choice);
}
/** Runs once per page, before anything is shown; later calls wait for it. A
 * slow connection never holds up the page: it starts in English and changes
 * when the dictionary arrives. */
export const initLanguage = () => (ready ??= firstLanguage());
async function firstLanguage() {
  const choice = preferredLanguage(),
    loaded = setLanguage(choice, { store: false }).catch(() => {
      // The page works in English when the dictionary is out of reach.
    });
  if (choice === "en") return loaded;
  let timer;
  await Promise.race([
    loaded,
    new Promise((resolve) => (timer = setTimeout(resolve, 1500))),
  ]);
  clearTimeout(timer);
}
/** `listener` runs after every change, to draw again what `t()` made. */
export function onLanguageChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
