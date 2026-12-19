# Hosting

Roamframe 1.8 is a browser application with no accounts, Google login, upload API or server journey storage. **Ordinary HTTPS static hosting is sufficient.** A VPS, Docker, database and persistent Node process are unnecessary. The included Node/Passenger server is an optional alternative.

Confirm that your host can serve ordinary static HTML/JavaScript over HTTPS with the MIME types and headers below. A Node feature is only needed if you choose the optional Node method.

## GitHub Pages

The repository includes a GitHub Actions workflow (`.github/workflows/pages.yml`) that publishes `public/` to GitHub Pages on every push to `main`. In the repository settings, choose **Pages → Source → GitHub Actions** once. All application paths are relative, so the app also works below a project path such as `https://<user>.github.io/<repository>/`. GitHub Pages cannot set the security headers below; the editor page carries its own `<meta>` Content-Security-Policy, the other headers are then missing.

## Recommended: static hosting

1. Create a dedicated domain/subdomain, for example `roam.example.com`, and enable its valid HTTPS certificate. Redirect HTTP to HTTPS.
2. Upload **only the contents of `public/`** into that domain's document root. `index.html`, `sw.js` and `manifest.webmanifest` must be at the origin root. Preserve `vendor/`, `icons/`, `docs/`, `examples/`, `data/` and `fonts/` subdirectories, including the atlas data and font assets. Do not publish the repository root, package files, tests, scripts, `.env` or old private data.
3. Serve `.mjs` as JavaScript, `.webmanifest` as a web-app manifest and `.geojson` as `application/geo+json`. Standard MP4/JPEG/PNG/JSON types and byte-range video requests should work. Do not rewrite missing URLs to `index.html`; missing files should return 404.
4. The supplied `public/.htaccess` sets Apache MIME types, security headers and optional `mod_deflate` compression for public text assets; include that hidden file when uploading. Alternatively set the headers below through Plesk's web-server settings. Keep `sw.js` uncached/revalidated so updates activate. Apply the same headers if nginx serves assets ahead of Apache.
5. Replace the operator template in `privacy.html` with real contact/Impressum, hosting, map-provider disclosures and log-retention details. No Google OAuth application, consent screen, credentials or callback domain is required.
6. Test `/`, `/guide.html`, `/privacy.html`, `/manifest.webmanifest`, `/vendor/maplibre-gl.mjs` and a real map preview on the deployed domain. Import synthetic JSON, edit, reload in the same tab, download/restore a backup, clear the session and export a short video. Verify source/private paths are rejected (403/404) rather than served. Test PWA installation and sharing on an actual supported phone if you intend to use it.

Possible Apache configuration (the host must permit the relevant directives):

```apache
Options -Indexes
AddType text/javascript .mjs
AddType application/manifest+json .webmanifest
AddType application/geo+json .geojson
<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE application/geo+json application/json text/javascript application/javascript text/css text/html image/svg+xml
</IfModule>
<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "no-referrer"
  Header always set Permissions-Policy "geolocation=(), camera=(), microphone=()"
  Header always set Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tiles.openfreemap.org https://tiles.maps.eox.at https://gibs.earthdata.nasa.gov; font-src 'self'; connect-src 'self' blob: https://routing.openstreetmap.de https://tiles.openfreemap.org https://tiles.maps.eox.at https://gibs.earthdata.nasa.gov; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests"
  <Files "sw.js">
    Header always set Cache-Control "no-store"
  </Files>
  <FilesMatch "\.html$">
    Header always set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>
```

The worldwide atlas layers total approximately **39.6 MB uncompressed**, or approximately **9.5 MB with gzip**. HTTP compression materially reduces their first load on a phone; it does not change the map data. The supplied Apache configuration enables compression for GeoJSON, JSON, JavaScript, CSS, HTML and SVG when `mod_deflate` is available, and excludes MP4 from that filter so normal video byte-range serving is retained. If nginx serves files directly, configure equivalent public-text compression there. The optional Node server does not compress responses itself; enable compression at its hosting proxy. Check `Content-Encoding` and transferred bytes on the deployed domain. Apache compression on a live host was not exercised in the local Node checks.

If a directive is disallowed and causes HTTP 500, configure the equivalent setting in your hosting control panel or ask your provider to apply it. Confirm actual response headers and MIME types after deployment. Enable HSTS when the chosen host and any affected subdomains are ready for permanent HTTPS. Do not add a wildcard to CSP to work around a blocked provider; permit only the selected provider's required origins.

## Optional: Node / Passenger

Use this if your host already supports persistent Node.js and you prefer the included server's tested containment and headers.

1. Upload the full project outside the public document root. Set **Application Root** to the project and **Document Root** to its `public` directory.
2. Select Node **22.9+ or 24 LTS**, production mode and **app.cjs** as the Passenger startup entry. The CommonJS entry imports the ESM `server.js`; do not select browser `public/app.js`.
3. Run `npm ci --omit=dev`. There is no frontend build step. Playwright/Chromium/FFmpeg are not installed on the host.
4. Set `NODE_ENV=production`; let the host supply `PORT`. Local `npm start` can read optional `.env`. There are no OAuth, `BASE_URL`, session-secret or `DATA_DIR` settings.
5. Enable HTTPS at the hosting proxy and restart the app. Check `/healthz` returns `{"status":"ok"}`. Check the app, guide, map, backup and video workflows above. Plesk may serve static files directly; preserve the MIME types and security headers for those responses too.

[Official Plesk Node.js instructions](https://docs.plesk.com/en-US/obsidian/administrator-guide/website-management/nodejs-support.76652/) describe the provider-enabled Node.js feature. Its presence and installed runtime version must be confirmed for the actual tariff. The server listens on `process.env.PORT`, serves only realpath-contained public files, sets no cookies and rejects all non-GET/HEAD requests. It never writes journey/session files. `/api/*` and `/auth/*` no longer exist.

## Browser and provider requirements

Visitors need a current browser with WebGL, enough memory for the selected resolution and a supported video encoder. H.264 WebCodecs MP4 is preferred; WebM is a labelled fallback. Export is silent and local. Full-HD rendering can take longer than the finished clip; no host graphics driver or media job queue is involved.

The default **Clean road atlas** loads fixed worldwide Natural Earth and font assets from this installation, including `public/data/atlas-*` and `public/fonts/atlas/`. It makes no external geographic map-tile requests and needs no provider key or mandatory video credit. These are public regional 1:10 million data; small streets and fine street-level detail are not included. Upload the complete assets, not just the example route or HTML. The red GPS trace remains separate from the base map.

The alternative Classic/Soft/Night road styles request maps from `https://tiles.openfreemap.org`; clean historical Landsat uses `https://gibs.earthdata.nasa.gov`, and detailed historical satellite uses `https://tiles.maps.eox.at`. These providers receive viewed-area requests and ordinary connection metadata. None requires an API key, and the host needs no Google OAuth access. Clean Landsat uses the 2000 epoch at approximately 30 metres, with no terrestrial Antarctica coverage. Detailed EOX remains the 2016 approximately 10-metre source, with fair-use limits, no uptime guarantee and required visible credit. Existing saved source selections remain unchanged; choose **Clean road atlas** for a credit-free road background in an older project. Source notes can be downloaded after generation. See [ASSETS.md](ASSETS.md).

Country context is entirely local: one bundled Natural Earth country dataset and one global flag PNG atlas. No country-specific SVG request or remote geocoder is needed. These named public assets may be cached by the service worker; private journey data and remote map tiles must remain outside that cache. Test both satellite choices and toggle **Country borders, names & flags** after deployment.

The opt-in **Fill gaps along roads** action calls an OSRM-compatible router named by the `roamframe-routing` meta tag in `index.html`, by default `https://routing.openstreetmap.de/routed-car`. Allow exactly that origin in the CSP `connect-src`, as in the header above and in `server.js`. To use your own OSRM instance, change both the meta tag and the CSP origin; to turn the action off, set the tag's content to `off` and remove the origin. The public FOSSGIS service has fair-use limits and no uptime guarantee. Name the configured router in `privacy.html`. Filled films carry an OpenStreetMap credit beside the closing recap.

## Session data, backups and cleanup

Current edits stay in browser memory with best-effort tab-session recovery via `sessionStorage`. Browser quota can prevent recovery for large projects. Closing the tab usually ends the session, but browser restore may retain it; **Clear session** is the explicit removal control. Downloaded files are independent and are not deleted by clearing the session. The app's temporary local Share Target queue is consumed/deleted by the editor or lazily expires after one hour on access. No server-side temporary upload exists because no journey file is uploaded.

Users should download editable JSON backups before leaving and restore them through the import dialog. The operator backs up only the deployed application and its own configuration. Keep host logs access-restricted and apply the retention disclosed in the real privacy page. Do not add body logging, analytics or session replay to an editor containing travel history.

## Updating a browser-only installation

Download a journey backup before reloading any open editor. Replace the complete deployed `public/` tree, including `journey.js`, `place-names.js`, `place-labels.js`, `road-fill.js`, `country-data.js`, `country-context.js`, `country-layout.js`, `overview-card.js`, the public `data/` directory and the new service worker; copying only HTML or JavaScript leaves an incomplete update. Preserve `data/countries.geojson`, `data/flags-atlas.png`, all `data/atlas-*` and `data/geonames-*` files, the local `fonts/atlas/` directory, their provenance/license files and the hidden `.htaccess`. Reload the site and reopen installed app windows so the updated public shell can activate.

Journey backups retain the existing schema. Restore a backup to check its vehicle, timing and day selections, then inspect the closing frame: names should sit beside the correct pins, the full route should fit, and the departure-to-destination heading and distance-led recap should be visible when enabled. Generate a short film on the actual domain. No account migration, database update or Google setup is needed for this upgrade.

## Upgrading from an account-based release

1. **Before replacing the old app**, have users download individual journey backups or their complete account export from that running version. Preserve a private operator backup of old data until the migration is confirmed.
2. To recover individual backups from an account export offline, run:

   ```sh
   node scripts/account-to-journeys.mjs account.json recovered-journeys
   ```

   The utility validates each project and writes separate `*.roamframe.json` files without changing coordinates. Restore those files in the new browser-only editor. Complete account exports themselves are not the individual journey restore format.

3. Deploy into a **fresh** directory or replace the public document root cleanly. This avoids leaving old account/audio files publicly accessible. The new app does not read or migrate the old server store, and does not automatically delete real operator data.
4. After verifying the exported backups, stop/remove the old application. The operator should remove the old private `DATA_DIR`, session records and old server backups according to the agreed retention policy. Remove obsolete `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BASE_URL`, `SESSION_HOURS` and storage settings from the deployment. Revoke/delete the former Google OAuth client if no other application uses it. Do not delete shared credentials or unrelated directories.
5. Clear old site data or use the new app's cleanup controls on devices that used persistent drafts. Reopen installed PWA windows so the new worker can activate. Test same-tab recovery, backup restore, explicit clear and a video on the actual domain.

Legacy journey schema remains readable, including old music fields that no longer activate audio. Missing optional close-up/stat settings gain defaults while required backup fields stay strictly validated. The new release has no shared account writes or stale-account revision conflicts; different browser tabs edit independently.

## When a VPS becomes useful

A VPS may be useful for future server rendering, FFmpeg jobs, background queues, transactional multi-instance services or substantial traffic. Those are separate future features. This browser-rendered application does not require them, and static hosting removes the previous persistent-Node requirement.
