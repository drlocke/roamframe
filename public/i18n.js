/** The interface language. English source text is the key: a sentence without a
 * translation simply stays English. Placeholders are written `{name}`. */
let dictionary = null,
  current = "en";

export const language = () => current;
/** Locale for dates and numbers in the interface. */
export const locale = () => (current === "de" ? "de-DE" : "en-GB");
export function t(text, values = null) {
  const translated = dictionary?.[text] ?? text;
  return values
    ? translated.replace(/\{(\w+)\}/g, (match, key) =>
        Object.hasOwn(values, key) ? String(values[key]) : match,
      )
    : translated;
}
export const number = (value, options) =>
  Number(value).toLocaleString(locale(), options);
/** A counted phrase: `tn(3, "{n} photo", "{n} photos")`. */
export const tn = (n, one, many, values = {}) =>
  t(n === 1 ? one : many, { n: number(n), ...values });
