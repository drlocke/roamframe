// The guide and the privacy page exist once per language. A visitor who changes
// the language here finds the editor in that language as well.
import { rememberLanguage } from "./i18n.js";
for (const link of document.querySelectorAll("a[data-language]"))
  link.addEventListener("click", () => rememberLanguage(link.dataset.language));
document
  .querySelector("#printGuide")
  ?.addEventListener("click", () => window.print());
const tabs = [...document.querySelectorAll("[data-guide]")];
tabs.forEach((b) =>
  b.addEventListener("click", () => {
    tabs.forEach((t) => t.setAttribute("aria-selected", t === b));
    document
      .querySelectorAll(".guide-section")
      .forEach((s) => (s.hidden = s.id !== b.dataset.guide));
  }),
);
document.querySelector("[role=tablist]")?.addEventListener("keydown", (e) => {
  if (["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) {
    e.preventDefault();
    const i = tabs.indexOf(document.activeElement),
      n =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? tabs.length - 1
            : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) %
              tabs.length;
    tabs[n].focus();
    tabs[n].click();
  }
});
