/** The film panel's collapsible groups. A closed group says in its heading what
 * it is set to, and the browser remembers which groups were open. */
import { t } from "./i18n.js";

export const GROUPS_KEY = "roamframe-open-groups-v1";

/** What a control marked with `data-brief` says in its group's heading: a colour
 * as a dot, a menu's choice up to its first " · ", a ticked box's label.
 * `switch` says On or Off instead, `not none` leaves out the choice "none". */
function brief(control) {
  const kind = control.dataset.brief;
  if (control.type === "color") {
    const dot = document.createElement("i");
    dot.style.background = control.value;
    return dot;
  }
  if (control.type === "checkbox")
    return kind === "switch"
      ? t(control.checked ? "On" : "Off")
      : control.checked
        ? control.labels[0]?.textContent.trim().replace(/\s+/g, " ")
        : "";
  if (control instanceof HTMLOutputElement) return control.textContent.trim();
  if (kind === "not none" && control.value === "none") return "";
  return (control.selectedOptions?.[0]?.textContent ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .split(" · ")[0];
}

export function settingGroups() {
  const groups = [...document.querySelectorAll(".setting-group")];
  let remembered = null,
    storage = null;
  // A browser that keeps no site data just starts with the usual groups.
  try {
    storage = globalThis.localStorage;
    remembered = JSON.parse(storage.getItem(GROUPS_KEY) || "null");
  } catch {}
  for (const group of groups) {
    if (Array.isArray(remembered)) group.open = remembered.includes(group.id);
    group.addEventListener("toggle", () => {
      try {
        storage.setItem(
          GROUPS_KEY,
          JSON.stringify(groups.filter(({ open }) => open).map(({ id }) => id)),
        );
      } catch {}
    });
  }
  const show = () => {
    for (const group of groups) {
      const parts = [...group.querySelectorAll("[data-brief]")]
          .map(brief)
          .filter(Boolean),
        texts = parts.filter((part) => typeof part === "string");
      group
        .querySelector(".setting-brief")
        .replaceChildren(
          ...parts.filter((part) => typeof part !== "string"),
          texts.join(", "),
        );
    }
  };
  return { render: show, renderDay() {}, clear: show };
}
