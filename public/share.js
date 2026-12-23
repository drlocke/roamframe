/** Handing files to other apps on this device, and keeping the screen on while
 * they are made. Every function is silent where the browser cannot do it. */
const nav = () => globalThis.navigator;

/** Whether the device's own share sheet takes these files. */
export function canShareFiles(files) {
  try {
    return (
      files.length > 0 &&
      typeof nav()?.share === "function" &&
      nav().canShare?.({ files }) === true
    );
  } catch {
    return false;
  }
}
/** Opens the share sheet; call it from a click. Resolves to false when the
 * person closes the sheet, which is a decision and not an error. */
export async function shareFiles(files, { title } = {}) {
  // Only a title for the sheet: with a `text`, some apps share that instead of
  // the files.
  const data = { files, ...(title && { title }) };
  try {
    await nav().share(nav().canShare?.(data) === false ? { files } : data);
    return true;
  } catch (error) {
    if (error?.name === "AbortError") return false;
    throw error;
  }
}

/** Keeps the screen on until the returned function is called. The browser drops
 * its lock whenever the page is hidden, so it is asked for again afterwards. */
export function keepAwake() {
  let wanted = true,
    lock = null;
  const request = async () => {
    if (!wanted || lock || document.visibilityState !== "visible") return;
    try {
      const next = await nav().wakeLock?.request("screen");
      if (!next) return;
      if (!wanted || lock) {
        await next.release();
        return;
      }
      lock = next;
      next.addEventListener("release", () => {
        if (lock === next) lock = null;
      });
    } catch {
      // Low battery or no support: the film is made all the same.
    }
  };
  document.addEventListener("visibilitychange", request);
  void request();
  return () => {
    wanted = false;
    document.removeEventListener("visibilitychange", request);
    const held = lock;
    lock = null;
    void held?.release().catch(() => {});
  };
}
