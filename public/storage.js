// Journey data is kept in this tab's sessionStorage only. A separate, temporary
// IndexedDB queue exists solely to receive operating-system Share Target files.
export const SESSION_KEY = "roamframe-tab-journey-v1";
export const MAX_SESSION_CHARS = 2_500_000;
export const SHARE_DB = "roamframe-share-queue";
export const SHARE_TTL = 60 * 60 * 1000;

export function readSession(storage = globalThis.sessionStorage) {
  const value = storage.getItem(SESSION_KEY);
  if (!value) return null;
  if (value.length > MAX_SESSION_CHARS) {
    storage.removeItem(SESSION_KEY);
    throw new Error(
      "The previous tab draft exceeded the session limit. Restore a downloaded journey backup.",
    );
  }
  try {
    return JSON.parse(value);
  } catch {
    storage.removeItem(SESSION_KEY);
    throw new Error(
      "The previous tab draft could not be read. Restore a downloaded journey backup.",
    );
  }
}
export function clearSession(storage = globalThis.sessionStorage) {
  storage.removeItem(SESSION_KEY);
}
export function writeSession(value, storage = globalThis.sessionStorage) {
  // Remove a stale smaller draft before reporting that a newer edit will only
  // live in memory. A reload must never silently restore outdated travel data.
  storage.removeItem(SESSION_KEY);
  const text = JSON.stringify(value);
  if (text.length > MAX_SESSION_CHARS)
    throw new Error(
      "This journey is too large for tab recovery. It stays in memory; download its journey backup before leaving.",
    );
  try {
    storage.setItem(SESSION_KEY, text);
  } catch {
    throw new Error(
      "Tab recovery is unavailable or full. This journey stays in memory; download its journey backup before leaving.",
    );
  }
}
export function cleanupLegacy() {
  // Earlier releases offered persistent device drafts and Google sign-in.
  // Their data is deliberately retired rather than copied into persistent storage.
  try {
    for (const key of ["roamframe-login-draft", "roamframe-welcome"])
      localStorage.removeItem(key);
  } catch {}
  try {
    const request = indexedDB.deleteDatabase("roamframe-local");
    request.onerror = () => {};
    request.onblocked = () => {};
  } catch {}
}
export function database() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB, 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("shares", { autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(
        new Error(
          "Shared-file staging is unavailable. Use the normal JSON file picker.",
        ),
      );
  });
}
export async function takeShares() {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("shares", "readwrite"),
      store = tx.objectStore("shares"),
      req = store.getAll();
    let values = [];
    req.onsuccess = () => {
      values = req.result;
      store.clear();
    };
    tx.oncomplete = () => {
      db.close();
      resolve(
        values.filter(
          (value) =>
            Number.isFinite(value.created) &&
            Date.now() - value.created >= 0 &&
            Date.now() - value.created < SHARE_TTL,
        ),
      );
    };
    tx.onerror = () => {
      db.close();
      reject(
        new Error("Could not read shared files. Please use the file picker."),
      );
    };
  });
}
export async function clearShares() {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("shares", "readwrite");
    tx.objectStore("shares").clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

// Film settings the user chose last become the defaults of the next journey
// on this device. They hold no journey data: no places, dates, routes or
// titles (see JOURNEY_SETTINGS), only choices such as style, length or pace.
export const PREFERENCES_KEY = "roamframe-film-preferences-v1";
export function readPreferences(storage = globalThis.localStorage) {
  try {
    const value = JSON.parse(storage.getItem(PREFERENCES_KEY) || "null");
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : null;
  } catch {
    return null;
  }
}
export function writePreferences(
  settings,
  excluded = [],
  storage = globalThis.localStorage,
) {
  try {
    const kept = Object.fromEntries(
      Object.entries(settings).filter(([key]) => !excluded.includes(key)),
    );
    storage.setItem(PREFERENCES_KEY, JSON.stringify(kept));
    return true;
  } catch {
    return false;
  }
}
export function clearPreferences(storage = globalThis.localStorage) {
  try {
    storage.removeItem(PREFERENCES_KEY);
  } catch {}
}
