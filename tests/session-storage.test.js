import test from "node:test";
import assert from "node:assert/strict";
import {
  readSession,
  writeSession,
  clearSession,
  SESSION_KEY,
  MAX_SESSION_CHARS,
} from "../public/storage.js";
const tabStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
};
test("a journey survives a same-tab reload and clear removes its recovery copy", () => {
  const tab = tabStorage(),
    journey = {
      title: "Private trip",
      days: [{ trace: [{ lat: 44, lng: 1 }] }],
    };
  writeSession(journey, tab);
  assert.deepEqual(readSession(tab), journey);
  assert.equal(readSession(tabStorage()), null);
  clearSession(tab);
  assert.equal(readSession(tab), null);
});
test("a full tab quota removes the outdated draft before memory fallback", () => {
  const tab = tabStorage();
  writeSession({ title: "Old edit" }, tab);
  tab.setItem = () => {
    throw new DOMException("Quota exceeded", "QuotaExceededError");
  };
  assert.throws(
    () => writeSession({ title: "Latest edit" }, tab),
    /stays in memory.*download/i,
  );
  assert.equal(readSession(tab), null);
});
test("oversized recovery drafts cannot silently restore stale or unbounded data", () => {
  const tab = tabStorage();
  writeSession({ title: "Old edit" }, tab);
  assert.throws(
    () => writeSession({ title: "x".repeat(MAX_SESSION_CHARS) }, tab),
    /too large.*memory.*backup/i,
  );
  assert.equal(readSession(tab), null);
  tab.setItem(SESSION_KEY, "x".repeat(MAX_SESSION_CHARS + 1));
  assert.throws(() => readSession(tab), /exceeded the session limit/i);
  assert.equal(tab.getItem(SESSION_KEY), null);
});
test("a damaged tab draft is removed and offers the downloadable recovery path", () => {
  const tab = tabStorage();
  tab.setItem(SESSION_KEY, "{unfinished");
  assert.throws(
    () => readSession(tab),
    /could not be read.*downloaded journey backup/i,
  );
  assert.equal(readSession(tab), null);
});
