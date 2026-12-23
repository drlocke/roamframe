/** Finds what the interface still says in English.
 *
 *   node scripts/check-translations.mjs            report, exit code 1 on errors
 *   node scripts/check-translations.mjs --keys     print the untranslated keys as
 *                                                  lines for public/locales/de.js
 *
 * Collected are: the text of index.html and of markup in the scripts (read with
 * the same walk that translates the page), every `t()` and `tn()` call, and the
 * messages that modules make for the interface: errors, import notes, reasons
 * and map states. Errors are missing translations, placeholders or inline
 * markup that differ, `t()` calls whose text cannot be read from the source,
 * and `t()` calls that run while a module loads. Unused translations, German
 * texts with several English sources, and string literals that look like text
 * but never pass through `t()` are listed for a closer look. */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parsers as acorn } from "prettier/plugins/acorn";
import { parsers as html } from "prettier/plugins/html";
import { pageTexts } from "../public/i18n.js";

const PUBLIC = path.resolve(import.meta.dirname, "../public");
const load = (file) => import(pathToFileURL(path.join(PUBLIC, file)));

/** Texts that a call takes from data. `call` is its source code; `texts` lists
 * everything it can say. */
const COMPUTED = [
  {
    call: "t(satellite.hint)",
    texts: async () => {
      const { satelliteInfo } = await load("map-provider.js");
      return ["satellite", "satellite-clean"].map((s) => satelliteInfo(s).hint);
    },
  },
  {
    call: "t(vehicleInfo[settings.vehicle].description)",
    texts: async () =>
      Object.values((await load("vehicles.js")).vehicleInfo).map(
        ({ description }) => description,
      ),
  },
  {
    call: 't(id === "car" ? "My car" : VEHICLES[id].name)',
    texts: async () => [
      "My car",
      ...Object.values((await load("transport.js")).VEHICLES).map(
        ({ name }) => name,
      ),
    ],
  },
  ...["t(look.name)", "t(current.name)"].map((call) => ({
    call,
    texts: async () => (await load("looks.js")).LOOKS.map(({ name }) => name),
  })),
  {
    // The names and captions of the bundled journeys; places stay as they are.
    call: "translateMessage(stop.name)",
    texts: async () => {
      const read = async (file) =>
          JSON.parse(await readFile(path.join(PUBLIC, file), "utf8")),
        { parseTimeline } = await load("model.js"),
        days = [
          ...parseTimeline(await read("demo.json")).days,
          ...(await read("examples/bordeaux-valencia.json")).project.days,
        ],
        place =
          "(Bordeaux|Toulouse|Andorra la Vella|Barcelona|Valencia|Bad Tölz|Benediktbeuern)";
      return days
        .flatMap((d) => [d.title, d.caption, ...d.stops.map((s) => s.name)])
        .map((text) =>
          text.replace(new RegExp(place, "g"), "{}").replace(/\d+:\d+/, "{}"),
        )
        .filter(
          (text) => /\p{L}/u.test(text) && !/^Day (start|end)$/.test(text),
        );
    },
  },
  {
    // The importer's names for stops without a known place; see model.js.
    call: "translateMessage(name)",
    texts: async () => [
      "Day start",
      "Day end",
      "Stationary GPS cluster",
      "Stop · {}, {}",
    ],
  },
];
/** The service worker answers without a page, and i18n.js only quotes. */
const SILENT_FILES = new Set(["sw.js", "i18n.js"]);
/** String literals that look like text but are none, or none of the interface:
 * `[file, pattern]`. */
const ALLOWED = [
  // Map credits and source notes are quoted as their providers ask.
  ["map-provider.js", /./],
  // The film speaks the language chosen for it, not that of the interface.
  ["film-text.js", /./],
  ["film-titles.js", /./],
  ["film-type.js", /./],
  // Names of the importer that the film recognises; the editor translates them.
  ["model.js", /^(Day start|Day end|Stationary GPS cluster|Stop · )/],
  ["day-calendar.js", /^Day (start|end)$/],
  // Metadata of the generated map style, font names, geometry types.
  ["atlas-style.js", /./],
  ["*", /px Arial,sans-serif$|^Polygon$/],
  ["model.js", /^Preferences$/],
  // The app passes a translated title.
  ["model.js", /^My new journey$/],
  ["trips.js", /^quiet trips-toggle$/],
  ["video-frames.js", /^#version/],
  ["media-panel.js", /^icon flip$/],
  // Kept with the drawings, but not shown.
  ["vehicles.js", /^(Isle of Man Green metallic|Guards Red)$/],
  // Credits and source notes, as in map-provider.js.
  ["road-fill.js", /OpenStreetMap|FOSSGIS/],
  ["place-names.js", /GeoNames/],
  ["*", /^(Apple|Google|Roamframe|OpenStreetMap)$/],
];

/* ------------------------------------------------------------------ html */

const ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};
const decode = (text) =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (match, dec, hex, name) =>
    dec || hex
      ? String.fromCodePoint(dec ? +dec : parseInt(hex, 16))
      : (ENTITIES[name] ?? match),
  );
/** The few DOM properties that `pageTexts()` reads. */
function domNode(node) {
  if (node.type === "text" || node.kind === "text")
    return { nodeType: 3, nodeName: "#text", data: decode(node.value) };
  const childNodes = [];
  for (const child of (node.children ?? []).map(domNode)) {
    const last = childNodes.at(-1);
    if (child.nodeType === 3 && last?.nodeType === 3) last.data += child.data;
    else childNodes.push(child);
  }
  if (!node.name || node.type === "docType" || node.kind === "docType")
    return { nodeType: node.children ? 9 : 8, nodeName: "#other", childNodes };
  const attributes = new Map(
    (node.attrs ?? []).map((a) => [a.name, decode(a.value ?? "")]),
  );
  return {
    nodeType: 1,
    nodeName: node.name,
    childNodes,
    content: { nodeType: 11, nodeName: "#fragment", childNodes },
    getAttribute: (name) => attributes.get(name) ?? null,
    hasAttribute: (name) => attributes.has(name),
    attributes,
  };
}
export const parsePage = (text) =>
  domNode(html.html.parse(text, { filepath: "page.html", parser: "html" }));

/* ------------------------------------------------------------ javascript */

const isNode = (value) => value && typeof value.type === "string";
function* children(node) {
  for (const [key, value] of Object.entries(node))
    if (Array.isArray(value)) {
      for (const item of value) if (isNode(item)) yield [item, key];
    } else if (isNode(value)) yield [value, key];
}
const FUNCTIONS = /Function(Expression|Declaration)$|^MethodDefinition$/;
const calleeName = (node) =>
  node.callee?.type === "Identifier"
    ? node.callee.name
    : node.callee?.type === "MemberExpression" && !node.callee.computed
      ? node.callee.property.name
      : "";

class Module {
  constructor(file, source) {
    this.file = file;
    this.source = source;
    this.ast = acorn.acorn.parse(source, {});
    this.constants = new Map();
    this.parents = new Map();
    const visit = (node) => {
      if (node.type === "VariableDeclarator" && node.id.type === "Identifier")
        this.constants.set(node.id.name, [
          ...(this.constants.get(node.id.name) ?? []),
          node.init,
        ]);
      for (const [child, key] of children(node)) {
        this.parents.set(child, { parent: node, key });
        visit(child);
      }
    };
    visit(this.ast);
  }
  line(node) {
    return this.source.slice(0, node.start).split("\n").length;
  }
  code(node) {
    return this.source.slice(node.start, node.end).replace(/\s+/g, " ");
  }
  /** Every text an expression can be, or null when the source does not say.
   * With `gaps`, values inside a template become `{}`. */
  texts(node, gaps = false, depth = 0) {
    if (!node || depth > 8) return null;
    const each = (nodes) => {
        const all = nodes.map((n) => this.texts(n, gaps, depth + 1));
        return all.length && all.every(Boolean) ? all.flat() : null;
      },
      join = (parts) =>
        parts.reduce(
          (all, part) =>
            all && part && all.flatMap((a) => part.map((b) => a + b)),
          [""],
        );
    switch (node.type) {
      case "Literal":
        return typeof node.value === "string" ? [node.value] : null;
      case "TemplateLiteral":
        return join(
          node.quasis.flatMap((quasi, i) => [
            [quasi.value.cooked],
            ...(i < node.expressions.length
              ? [
                  this.texts(node.expressions[i], false, depth + 1) ??
                    (gaps ? ["{}"] : null),
                ]
              : []),
          ]),
        );
      case "BinaryExpression":
        return node.operator === "+"
          ? join(
              [node.left, node.right].map(
                (n) => this.texts(n, gaps, depth + 1) ?? (gaps ? ["{}"] : null),
              ),
            )
          : null;
      case "ConditionalExpression":
        return each([node.consequent, node.alternate]);
      case "LogicalExpression":
        return each(
          node.operator === "&&" ? [node.right] : [node.left, node.right],
        );
      case "Identifier":
      case "MemberExpression": {
        const values = this.values(node, depth);
        return values && each(values);
      }
      default:
        return null;
    }
  }
  /** The expressions behind a name or a table entry of this module. */
  values(node, depth = 0) {
    if (!node || depth > 8) return null;
    if (node.type === "Identifier") {
      const found = this.constants.get(node.name)?.filter(Boolean);
      return found?.length
        ? found.flatMap((n) => this.values(n, depth + 1) ?? [n])
        : null;
    }
    if (node.type === "CallExpression" && calleeName(node) === "freeze")
      return this.values(node.arguments[0], depth + 1);
    if (node.type !== "MemberExpression") return [node];
    const tables = this.values(node.object, depth + 1);
    if (!tables) return null;
    const result = [];
    for (const table of tables) {
      const entries =
        table.type === "ArrayExpression"
          ? table.elements
          : table.type === "ObjectExpression"
            ? table.properties
                .filter(
                  (p) =>
                    node.computed ||
                    (p.key?.name ?? p.key?.value) === node.property.name,
                )
                .map((p) => p.value)
            : null;
      if (!entries?.length || entries.some((e) => !e)) return null;
      result.push(...entries.flatMap((e) => this.values(e, depth + 1) ?? [e]));
    }
    return result;
  }
  *ancestors(node) {
    for (let at = this.parents.get(node); at; at = this.parents.get(at.parent))
      yield at;
  }
}

/** The arguments of a call, or the value of a property, that hold a message for
 * the interface. */
function messagesOf(node, file) {
  const name = calleeName(node),
    args = node.arguments ?? [];
  if (/^(New|Call)Expression$/.test(node.type)) {
    if (/^(\w*Error)$/.test(name) && node.callee.type === "Identifier")
      return args.slice(0, 1);
    if (name === "DOMException" && args[1]?.value !== "AbortError")
      return args.slice(0, 1);
    if (name === "push" && node.callee.object?.name === "warnings") return args;
    if (name === "status" || name === "placeholder") return args.slice(1, 2);
    if (file === "model.js" && name === "assert") return args.slice(1, 2);
    if (file === "model.js" && name === "keys") return args.slice(2, 3);
  }
  if (
    node.type === "Property" &&
    ["reason", "message", "warning"].includes(node.key.name ?? node.key.value)
  )
    return [node.value];
  return [];
}
/** Functions of a module that hand a parameter on to `t()` or `tn()`, such as
 * `const text = (source) => esc(t(source))`: their calls hold the texts.
 * `wrappers` maps a name to the positions of its texts, `inner` holds the
 * calls inside of these functions. */
function wrappersOf(module) {
  const wrappers = new Map(),
    inner = new Set(),
    visit = (node) => {
      const keys =
        node.type === "CallExpression" && TRANSLATORS.get(calleeName(node));
      if (keys)
        for (const { parent: outer } of module.ancestors(node)) {
          if (!FUNCTIONS.test(outer.type)) continue;
          const named = module.parents.get(outer)?.parent,
            name = outer.id?.name ?? (named?.init === outer && named.id.name),
            places = keys.map((i) =>
              outer.params.findIndex(
                (p) =>
                  p.type === "Identifier" && p.name === node.arguments[i]?.name,
              ),
            );
          if (name && places.every((i) => i >= 0)) {
            wrappers.set(name, places);
            inner.add(node);
          }
          break;
        }
      for (const [child] of children(node)) visit(child);
    };
  visit(module.ast);
  return { wrappers, inner };
}
/** Which arguments of a call are texts. */
const TRANSLATORS = new Map([
  ["t", [0]],
  ["tn", [1, 2]],
]);
const GAP = "\uFFFC";
const markup = (text) => /<\/?[a-z][\w-]*(\s|>|\/>)/i.test(text);
const looksLikeText = (text) =>
  /\p{L}{2,}[,;:]? \p{L}+/u.test(text) ||
  /^\p{Lu}\p{Ll}{2,}…?[.!?]?$/u.test(text);

function readScript(module) {
  const found = { uses: [], problems: [], suspects: [], computed: [] },
    { file } = module,
    handled = new Set(),
    at = (node) => `${file}:${module.line(node)}`,
    use = (kind, node, text) =>
      found.uses.push({ kind, text, at: at(node), file }),
    done = (node) => {
      handled.add(node);
      for (const [child] of children(node)) done(child);
    };
  const computedCall = (node) => {
    const computed = COMPUTED.find((c) => c.call === module.code(node));
    if (computed) found.computed.push(computed);
    return computed;
  };
  const { wrappers, inner } = wrappersOf(module);
  const translatesMarkup = /\btranslatePage\(/.test(module.source);
  const visit = (node) => {
    if (node.type === "CallExpression" && node.callee.type === "Identifier") {
      const name = node.callee.name,
        keys = inner.has(node)
          ? null
          : (TRANSLATORS.get(name) ?? wrappers.get(name));
      if (name === "translateMessage") computedCall(node);
      if (keys && file !== "i18n.js") {
        const computed = computedCall(node);
        for (const i of computed ? [] : keys) {
          const texts = module.texts(node.arguments[i]);
          if (texts) for (const text of texts) use("key", node, text);
          else
            found.problems.push(
              `${at(node)} text cannot be read from the source: ${module.code(node)}`,
            );
          if (node.arguments[i]) done(node.arguments[i]);
        }
        if (
          ![...module.ancestors(node)].some(({ parent }) =>
            FUNCTIONS.test(parent.type),
          )
        ) {
          // app.js waits for the dictionary before its first own statement.
          if (file !== "app.js")
            found.problems.push(
              `${at(node)} runs while the module loads: ${module.code(node)}`,
            );
        }
      }
    }
    if (!SILENT_FILES.has(file))
      for (const message of messagesOf(node, file)) {
        for (const text of module.texts(message, true) ?? [])
          // `reason: "unknown"` is a code for the program, not a message.
          if (
            /\p{L}/u.test(text.replaceAll("{}", "")) &&
            !(node.type === "Property" && /^[a-z-]+$/.test(text))
          )
            use("message", message, text);
        done(message);
      }
    for (const [child] of children(node)) visit(child);
  };
  visit(module.ast);
  if (SILENT_FILES.has(file)) return found;

  const suspect = (node, text) => {
    if (
      !ALLOWED.some(
        ([where, pattern]) =>
          (where === file || where === "*") && pattern.test(text),
      )
    )
      found.suspects.push({ at: at(node), text });
  };
  const search = (node, parent, key) => {
    if (!handled.has(node)) {
      const isTemplate = node.type === "TemplateLiteral",
        text = isTemplate
          ? node.quasis.map((q) => q.value.cooked).join(GAP)
          : node.type === "Literal" && typeof node.value === "string"
            ? node.value
            : "";
      if (text && markup(text)) {
        for (const piece of pageTexts(parsePage(text)))
          if (!piece.text.includes(GAP) && translatesMarkup)
            use("markup", node, piece.text);
          else if (/\p{L}{2,}/u.test(piece.text.replaceAll(GAP, " ")))
            suspect(node, piece.text.replaceAll(GAP, "${…}"));
      } else if (
        text &&
        looksLikeText(text.replaceAll(GAP, "0")) &&
        !technical(module, node, parent, key)
      )
        suspect(node, text.replaceAll(GAP, "${…}"));
    }
    for (const [child, childKey] of children(node))
      search(child, node, childKey);
  };
  search(module.ast, null, "");
  return found;
}
const TECHNICAL_CALLS =
  /^(\$|\$\$|querySelector|querySelectorAll|closest|matches|matchMedia|addEventListener|getContext|createElement|createElementNS|includes|startsWith|endsWith|test|split|replace|replaceAll|join|add|remove|toggle|setProperty|import|isTypeSupported|getElementById|getAttribute|hasAttribute|removeAttribute|dispatchEvent|CustomEvent|DOMException|set|get|has|URL)$/;
/** Names, selectors, styles and comparisons are not text. */
function technical(module, node, parent, key) {
  if (!parent) return true;
  if (/^(Import|Export)/.test(parent.type) || key === "key") return true;
  if (parent.type === "BinaryExpression" && parent.operator !== "+")
    return true;
  if (parent.type === "SwitchCase" || parent.type === "MemberExpression")
    return true;
  // `["Home", "End"].includes(key)` compares as well.
  if (
    parent.type === "ArrayExpression" &&
    module.parents.get(parent)?.parent.property?.name === "includes"
  )
    return true;
  if (/^(New|Call)Expression$/.test(parent.type)) {
    const name = calleeName(parent);
    if (name === "setAttribute")
      return !/^(aria-label|aria-valuetext|aria-description|title|placeholder|alt)$/.test(
        parent.arguments[0]?.value,
      );
    if (TECHNICAL_CALLS.test(name)) return true;
  }
  for (const { parent: outer } of module.ancestors(node)) {
    if (
      outer.type === "AssignmentExpression" &&
      outer.left.type === "MemberExpression" &&
      /^(font|className|cssText|filter|id|type|href|src|innerHTML|fontFamily|fillStyle|strokeStyle|transform|background)$/.test(
        outer.left.property.name ?? "",
      )
    )
      return true;
    // What a call inside of `innerHTML = …` is given can be text again.
    if (/Statement$|Declaration$|Function|^CallExpression$/.test(outer.type))
      break;
  }
  return false;
}

/* --------------------------------------------------------------- result */

const shape = (text) => text.replace(/\{\w*\}/g, "{}");
const parts = (text, pattern) => (text.match(pattern) ?? []).sort().join(" ");

/** Everything the interface can say, from the sources in `public/`. */
export async function collect() {
  const uses = [],
    problems = [],
    suspects = [],
    computed = new Set();
  const page = await readFile(path.join(PUBLIC, "index.html"), "utf8");
  for (const { text } of pageTexts(parsePage(page)))
    uses.push({ kind: "page", text, at: "index.html", file: "index.html" });
  for (const file of (await readdir(PUBLIC)).filter((f) => f.endsWith(".js"))) {
    const module = new Module(
        file,
        await readFile(path.join(PUBLIC, file), "utf8"),
      ),
      found = readScript(module);
    uses.push(...found.uses);
    problems.push(...found.problems);
    suspects.push(...found.suspects);
    for (const entry of found.computed) computed.add(entry);
  }
  for (const { call, texts } of computed)
    for (const text of await texts())
      uses.push({ kind: "message", text, at: call, file: "" });
  // A text that is translated somewhere is known; it only passes through here.
  const texts = new Set(uses.map(({ text }) => text));
  return {
    uses,
    problems,
    suspects: suspects
      .filter(({ text }) => !texts.has(text))
      .map(({ at, text }) => `${at} ${JSON.stringify(text.slice(0, 110))}`),
  };
}

/** Compares a dictionary with what `collect()` found. */
export function compare(dictionary, { uses }) {
  const shapes = new Map(Object.keys(dictionary).map((k) => [shape(k), k])),
    used = new Set(),
    missing = new Map(),
    differing = [],
    sources = new Map();
  for (const { kind, text, at } of uses) {
    const key = Object.hasOwn(dictionary, text)
      ? text
      : kind === "message"
        ? shapes.get(shape(text))
        : undefined;
    if (key !== undefined) used.add(key);
    else missing.set(text, [...(missing.get(text) ?? []), at]);
  }
  for (const [key, value] of Object.entries(dictionary)) {
    if (
      !value ||
      parts(key, /\{\w+\}/g) !== parts(value, /\{\w+\}/g) ||
      parts(key, /<\/?\d+\/?>/g) !== parts(value, /<\/?\d+\/?>/g)
    )
      differing.push(key);
    sources.set(value, [...(sources.get(value) ?? []), key]);
  }
  return {
    missing: [...missing].map(([text, at]) => ({ text, at })),
    differing,
    unused: Object.keys(dictionary).filter((key) => !used.has(key)),
    shared: [...sources].filter(([, keys]) => keys.length > 1),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = await collect(),
    { default: dictionary } = await load("locales/de.js").catch(() => ({
      default: {},
    })),
    { missing, differing, unused, shared } = compare(dictionary, found);
  if (process.argv.includes("--keys")) {
    for (const { text, at } of missing)
      console.log(`  // ${at.join(", ")}\n  ${JSON.stringify(text)}:\n    "",`);
    process.exit();
  }
  const list = (title, items) => {
    if (items.length)
      console.log(`\n${title} (${items.length})\n  ${items.join("\n  ")}`);
  };
  list(
    "MISSING translations",
    missing.map(({ text, at }) => `${at[0]} ${JSON.stringify(text)}`),
  );
  list("DIFFERENT placeholders or markup", differing);
  list("PROBLEMS", found.problems);
  list("Unused translations", unused);
  list(
    "One German text for several English ones",
    shared.map(([text, keys]) => `${text} ← ${keys.join(" | ")}`),
  );
  list("Looks like text, but is never translated", found.suspects);
  const errors = missing.length + differing.length + found.problems.length;
  console.log(
    `\n${found.uses.length} texts, ${Object.keys(dictionary).length} translations, ${errors} errors.`,
  );
  process.exitCode = errors ? 1 : 0;
}
