import express from "express";
import helmet from "helmet";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { realpath, stat } from "node:fs/promises";

const root = path.dirname(fileURLToPath(import.meta.url));

/**
 * Roamframe's server serves public application files only. Imports, edits,
 * previews, backups and video encoding run in the browser. There are no upload,
 * authentication, account, session, or journey-storage endpoints.
 */
export async function createApp(options = {}) {
  const production =
    options.production ?? process.env.NODE_ENV === "production";
  const publicDir = await realpath(
    options.publicDir || path.join(root, "public"),
  );
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: [
            "'self'",
            "data:",
            "blob:",
            "https://tiles.openfreemap.org",
            "https://tiles.maps.eox.at",
            "https://gibs.earthdata.nasa.gov",
          ],
          fontSrc: ["'self'"],
          connectSrc: [
            "'self'",
            "blob:",
            // Opt-in road routing for recording gaps (see index.html).
            "https://routing.openstreetmap.de",
            "https://tiles.openfreemap.org",
            "https://tiles.maps.eox.at",
            "https://gibs.earthdata.nasa.gov",
          ],
          mediaSrc: ["'self'", "blob:"],
          workerSrc: ["'self'", "blob:"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: production ? [] : null,
        },
      },
      strictTransportSecurity: production
        ? { maxAge: 31536000, includeSubDomains: true }
        : false,
      referrerPolicy: { policy: "no-referrer" },
    }),
  );
  app.use((req, res, next) => {
    res.set("Permissions-Policy", "geolocation=(), camera=(), microphone=()");
    if (!["GET", "HEAD"].includes(req.method)) {
      res.set({ Allow: "GET, HEAD", "Cache-Control": "no-store" });
      return res
        .status(405)
        .json({ error: "This server does not accept uploads or changes." });
    }
    next();
  });
  app.get("/healthz", (req, res) => {
    res.set("Cache-Control", "no-store").json({ status: "ok" });
  });
  app.use(async (req, res, next) => {
    // Check the decoded pathname before Express resolves it. The real-path
    // containment check also prevents public symlinks from exposing private files.
    let decoded;
    try {
      decoded = decodeURIComponent(req.path);
    } catch {
      return res
        .status(400)
        .set("Cache-Control", "no-store")
        .json({ error: "Invalid URL." });
    }
    if (
      decoded.includes("\\") ||
      decoded.includes("\0") ||
      decoded.split("/").some((segment) => segment.startsWith(".")) ||
      /^\/(?:api|auth)(?:\/|$)/.test(decoded)
    )
      return res
        .status(404)
        .set("Cache-Control", "no-store")
        .json({ error: "Not found." });
    const requested = path.resolve(
      publicDir,
      "." + (decoded === "/" ? "/index.html" : decoded),
    );
    if (!requested.startsWith(publicDir + path.sep))
      return res
        .status(404)
        .set("Cache-Control", "no-store")
        .json({ error: "Not found." });
    try {
      const resolved = await realpath(requested);
      if (
        !resolved.startsWith(publicDir + path.sep) ||
        !(await stat(resolved)).isFile()
      )
        return res
          .status(404)
          .set("Cache-Control", "no-store")
          .json({ error: "Not found." });
      res.set(
        "Cache-Control",
        resolved.endsWith("sw.js")
          ? "no-store"
          : resolved.endsWith(".html")
            ? "no-cache"
            : "public, max-age=300",
      );
      res.sendFile(
        resolved,
        { dotfiles: "deny", cacheControl: false },
        (err) => {
          if (err) next(err);
        },
      );
    } catch (err) {
      if (
        ["ENOENT", "ENOTDIR", "EACCES", "ELOOP", "ENAMETOOLONG"].includes(
          err.code,
        )
      )
        return res
          .status(404)
          .set("Cache-Control", "no-store")
          .json({ error: "Not found." });
      next(err);
    }
  });
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = [400, 403, 404, 416].includes(err.status) ? err.status : 500;
    res
      .status(status)
      .set("Cache-Control", "no-store")
      .json({
        error:
          status === 500
            ? "The server could not serve this file."
            : "File unavailable.",
      });
  });
  return app;
}

export async function startServer() {
  const app = await createApp();
  const port = process.env.PORT || 3000;
  const server = app.listen(port, "0.0.0.0", () =>
    console.log("Roamframe server ready."),
  );
  const close = () => server.close(() => process.exit(0));
  process.once("SIGTERM", close);
  process.once("SIGINT", close);
  return server;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  startServer().catch(() => {
    console.error(
      "Roamframe startup failed. Check application files and configuration.",
    );
    process.exitCode = 1;
  });
}
