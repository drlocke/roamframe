import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  readdir,
  rm,
  symlink,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createApp } from "../server.js";

async function harness(options = {}) {
  const app = await createApp({ production: false, ...options });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    app,
    request: (route, options = {}) =>
      fetch(origin + route, { redirect: "manual", ...options }),
    rawRequest(route) {
      return new Promise((resolve, reject) => {
        const req = http.get(origin + "/", { path: route }, (res) => {
          const chunks = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks).toString(),
            }),
          );
        });
        req.on("error", reject);
      });
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("Static application, health and media are served without sessions or cookies", async () => {
  const h = await harness();
  try {
    const health = await h.request("/healthz");
    assert.deepEqual(await health.json(), { status: "ok" });
    assert.equal(health.headers.get("cache-control"), "no-store");
    assert.equal(health.headers.get("set-cookie"), null);
    const page = await h.request("/");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Roamframe/);
    assert.match(page.headers.get("content-type"), /text\/html/);
    assert.equal(page.headers.get("set-cookie"), null);
    assert.equal(page.headers.get("cache-control"), "no-cache");
    const sw = await h.request("/sw.js");
    assert.equal(sw.status, 200);
    assert.equal(sw.headers.get("cache-control"), "no-store");
    const head = await h.request("/icons/icon-192.png", { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal((await head.arrayBuffer()).byteLength, 0);
    const range = await h.request("/examples/bordeaux-valencia.mp4", {
      headers: { Range: "bytes=0-31" },
    });
    assert.equal(range.status, 206);
    assert.equal((await range.arrayBuffer()).byteLength, 32);
    assert.match(range.headers.get("content-type"), /video\/mp4/);
    assert.equal(h.app.locals.store, undefined);
  } finally {
    await h.close();
  }
});

test("Security headers constrain remote resources and production enables HTTPS protection", async () => {
  const h = await harness({ production: true });
  try {
    const r = await h.request("/");
    assert.equal(r.status, 200);
    const csp = r.headers.get("content-security-policy");
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /script-src 'self'/);
    assert.match(csp, /tiles\.openfreemap\.org/);
    assert.match(csp, /tiles\.maps\.eox\.at/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /upgrade-insecure-requests/);
    assert.doesNotMatch(csp, /accounts\.google|unsafe-eval|\*/);
    assert.match(
      r.headers.get("strict-transport-security"),
      /max-age=31536000/,
    );
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("referrer-policy"), "no-referrer");
    assert.equal(
      r.headers.get("permissions-policy"),
      "geolocation=(), camera=(), microphone=()",
    );
    assert.equal(r.headers.get("x-powered-by"), null);
  } finally {
    await h.close();
  }
  const development = await harness();
  try {
    const r = await development.request("/");
    assert.equal(r.headers.get("strict-transport-security"), null);
    assert.doesNotMatch(
      r.headers.get("content-security-policy"),
      /upgrade-insecure-requests/,
    );
  } finally {
    await development.close();
  }
});

test("Accounts and authentication endpoints no longer exist, including with old session cookies", async () => {
  const h = await harness();
  try {
    for (const route of [
      "/api/session",
      "/api/projects",
      "/api/projects/123",
      "/api/account/export",
      "/auth/google",
      "/auth/google/callback?code=example&state=example",
    ]) {
      const r = await h.request(route, {
        headers: {
          Cookie:
            "roamframe=old-session; __Host-roamframe=old-production-session",
        },
      });
      assert.equal(r.status, 404, route);
      assert.equal(r.headers.get("set-cookie"), null);
      assert.equal(r.headers.get("cache-control"), "no-store");
      assert.deepEqual(await r.json(), { error: "Not found." });
    }
  } finally {
    await h.close();
  }
});

test("Every mutation is rejected before reading or storing bodies, including oversized JSON", async () => {
  const h = await harness();
  try {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const r = await h.request("/api/projects", {
        method,
        headers: {
          "Content-Type": "application/json",
          Origin: "https://another.example",
        },
        body:
          method === "POST"
            ? "x".repeat(9 * 1024 * 1024)
            : '{"preciseLocation":"not stored"}',
      });
      assert.equal(r.status, 405, method);
      assert.equal(r.headers.get("allow"), "GET, HEAD");
      assert.equal(r.headers.get("set-cookie"), null);
      assert.deepEqual(await r.json(), {
        error: "This server does not accept uploads or changes.",
      });
    }
    for (const route of [
      "/",
      "/share-target",
      "/auth/logout",
      "/api/account",
    ]) {
      assert.equal(
        (await h.request(route, { method: "POST", body: "location data" }))
          .status,
        405,
        route,
      );
    }
  } finally {
    await h.close();
  }
});

test("Private source, dotfiles, malformed URLs and traversal paths are not served", async () => {
  const h = await harness();
  try {
    for (const route of [
      "/.env",
      "/.htaccess",
      "/.env.example",
      "/server.js",
      "/package.json",
      "/package-lock.json",
      "/lib/store.js",
      "/docs/GOOGLE-OAUTH.md",
      "/../server.js",
      "/%2e%2e/server.js",
      "/%2e%2e%2fserver.js",
      "/%2eenv",
      "/..%5cserver.js",
      "/%00",
      "/vendor/../../.env",
    ]) {
      const r = await h.rawRequest(route);
      assert.equal(r.status, 404, route);
      assert.doesNotMatch(
        r.body,
        /GOOGLE_CLIENT_SECRET|import express|openid-client/,
      );
      assert.equal(r.headers["set-cookie"], undefined);
    }
    assert.equal((await h.rawRequest("/%ZZ")).status, 400);
  } finally {
    await h.close();
  }
});

test("Public symlinks cannot expose private files and requests create no server storage", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "roamframe-static-test-"));
  const publicDir = path.join(dir, "public");
  await mkdir(publicDir);
  await writeFile(
    path.join(publicDir, "index.html"),
    "<!doctype html><title>Roamframe test</title>",
  );
  await writeFile(path.join(dir, "private.txt"), "private location data");
  await mkdir(path.join(dir, "private"));
  await writeFile(
    path.join(dir, "private", "journey.json"),
    '{"private":true}',
  );
  await symlink(
    path.join(dir, "private.txt"),
    path.join(publicDir, "leak.txt"),
  );
  await symlink(path.join(dir, "private"), path.join(publicDir, "leak-dir"));
  const before = await readdir(dir, { recursive: true });
  const h = await harness({ publicDir });
  try {
    assert.equal((await h.request("/")).status, 200);
    assert.equal((await h.request("/leak.txt")).status, 404);
    assert.equal((await h.request("/leak-dir/journey.json")).status, 404);
    assert.equal(
      (await h.request("/api/projects", { method: "POST", body: "private" }))
        .status,
      405,
    );
    assert.deepEqual(await readdir(dir, { recursive: true }), before);
    assert.equal(
      await readFile(path.join(dir, "private.txt"), "utf8"),
      "private location data",
    );
  } finally {
    await h.close();
    await rm(dir, { recursive: true, force: true });
  }
});
