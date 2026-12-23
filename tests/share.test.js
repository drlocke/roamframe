import test from "node:test";
import assert from "node:assert/strict";
import { canShareFiles, keepAwake, shareFiles } from "../public/share.js";

const settle = () => new Promise((resolve) => setImmediate(resolve));
function withNavigator(value, run) {
  const own = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    value,
    configurable: true,
  });
  const restore = () => Object.defineProperty(globalThis, "navigator", own);
  return (async () => run())().finally(restore);
}
const files = [{ name: "film.mp4" }];

test("files can be shared only where the browser says so", async () => {
  const canShare = ({ files }) => files.length === 1;
  await withNavigator({}, () => assert.equal(canShareFiles(files), false));
  await withNavigator({ share() {} }, () =>
    assert.equal(canShareFiles(files), false),
  );
  await withNavigator({ share() {}, canShare }, () => {
    assert.equal(canShareFiles(files), true);
    assert.equal(canShareFiles([]), false);
    assert.equal(canShareFiles([...files, ...files]), false);
  });
  await withNavigator(
    {
      share() {},
      canShare() {
        throw new TypeError("no files here");
      },
    },
    () => assert.equal(canShareFiles(files), false),
  );
});

test("closing the share sheet is not an error, a failure is", async () => {
  const failing = (name) => ({
    share: () => Promise.reject(new DOMException("x", name)),
    canShare: () => true,
  });
  await withNavigator(failing("AbortError"), async () =>
    assert.equal(await shareFiles(files), false),
  );
  await withNavigator(failing("NotAllowedError"), () =>
    assert.rejects(shareFiles(files), { name: "NotAllowedError" }),
  );
});

test("the title is left out where files cannot carry one", async () => {
  let shared = null;
  await withNavigator(
    {
      share: async (data) => (shared = data),
      canShare: (data) => !("title" in data),
    },
    async () => assert.equal(await shareFiles(files, { title: "Trip" }), true),
  );
  assert.deepEqual(shared, { files });
});

test("the screen lock is asked for again and let go in the end", async () => {
  const page = new EventTarget();
  page.visibilityState = "visible";
  globalThis.document = page;
  const locks = [];
  const wakeLock = {
    async request() {
      const lock = new EventTarget();
      lock.release = async () => {
        lock.released = true;
        lock.dispatchEvent(new Event("release"));
      };
      locks.push(lock);
      return lock;
    },
  };
  try {
    await withNavigator({ wakeLock }, async () => {
      const release = keepAwake();
      await settle();
      assert.equal(locks.length, 1);
      // The browser lets go of it as soon as the page is hidden.
      page.visibilityState = "hidden";
      await locks[0].release();
      page.dispatchEvent(new Event("visibilitychange"));
      await settle();
      assert.equal(locks.length, 1);
      page.visibilityState = "visible";
      page.dispatchEvent(new Event("visibilitychange"));
      await settle();
      assert.equal(locks.length, 2);
      release();
      await settle();
      assert.ok(locks[1].released);
      page.dispatchEvent(new Event("visibilitychange"));
      await settle();
      assert.equal(locks.length, 2, "nothing holds the screen afterwards");
      // Let go before the browser has answered.
      keepAwake()();
      await settle();
      assert.ok(locks[2].released);
    });
    await withNavigator({}, async () => {
      keepAwake()();
      await settle();
    });
  } finally {
    delete globalThis.document;
  }
});
