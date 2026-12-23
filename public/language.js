/** Runs before the editor and its large modules, so that the page already
 * speaks the chosen language when it first shows. */
import {
  initLanguage,
  language,
  LANGUAGES,
  onLanguageChange,
  preferredLanguage,
  setLanguage,
} from "./i18n.js";

const root = document.documentElement;
// Hide the English text (see app.css) until the dictionary has arrived.
if (preferredLanguage() !== "en") root.classList.add("choosing-language");
await initLanguage();
root.classList.remove("choosing-language");

const button = document.querySelector("#languageBtn"),
  other = () => (language() === "de" ? "en" : "de");
/** The switch names the language it leads to, in that language. */
function label() {
  button.lang = other();
  button.textContent = LANGUAGES[other()];
}
label();
onLanguageChange(label);
button.onclick = async () => {
  button.disabled = true;
  try {
    await setLanguage(other());
    // `?lang=` would overrule this choice when the page is reloaded.
    const url = new URL(location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.delete("lang");
      history.replaceState(history.state, "", url);
    }
  } catch {
    // Offline before the dictionary was ever loaded: the language stays.
  } finally {
    button.disabled = false;
    button.focus();
  }
};
