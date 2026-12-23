# Security and operational boundary

Roamframe processes Timeline and GPX imports, photos and videos, edits and video exports in the browser. It has **no login, account API, upload endpoint, database or server journey store**. The optional Node process serves intended public files and a basic health response; ordinary HTTPS static hosting can serve the same application.

## Public server

`server.js` accepts GET/HEAD only and rejects every mutation before reading a JSON body. GET requests to old `/auth/*` and `/api/*` routes return 404; old cookies are ignored and no session cookies are issued. There is no client secret, Google token, server session, CSRF token or writable `DATA_DIR`. Removed authentication/storage libraries are not runtime dependencies.

Decoded dot/traversal/backslash/NUL paths are rejected. Real-path containment prevents symlinks beneath `public/` from exposing files outside that directory. Only regular public files are served. Source, environment files, stored data and logs must also remain outside the front web server's document root. Static deployment must publish only `public/`, disable directory listings, use correct JavaScript MIME types and apply the headers in [HOSTING.md](HOSTING.md).

The included server sets a practical CSP, no-referrer policy, no-sniff, clickjacking restrictions and disabled camera/microphone/geolocation permissions. Production enables HSTS and HTTPS-only subresource upgrades; the hosting proxy must provide TLS. Generic errors do not include request bodies or travel coordinates. Roamframe creates no access logs; the host may create ordinary IP/request logs independently.

## Browser session and backups

The journey is held in memory and, when quota permits, recovered from this tab's `sessionStorage`. It is not encrypted by the application. Reload can recover it, and browser session restore may preserve it beyond closing a window. **Clear session** explicitly removes the current tab's project and local pending shares. Closing the tab alone is not a forensic erasure guarantee. Browser clearing/site-data controls and downloaded files have separate lifetimes.

Film settings (style, length, pace, labels and similar choices) are kept in `localStorage` as preferences for the next journey. They contain no places, dates, routes or titles; the journey-specific ending title is excluded. **Reset film settings to defaults** removes them, as does clearing site data.

Session storage is bounded by the browser. Large projects or restricted storage can leave the edit only in memory; the UI reports recovery failure and offers a JSON backup. Downloads remain the reliable way to keep a journey for later. The app does not silently upload a project when local storage fails. Each tab's edit is independent; there are no shared account revisions to overwrite. A duplicated tab can inherit an initial session copy according to browser behavior.

The Share Target uses a temporary **local IndexedDB** queue, consumed/deleted when the editor opens. Entries older than one hour are discarded on later access. This is lazy expiry, not a timer guaranteed to run while the app is closed. Sharing is a supported Android/Chromium progressive enhancement; actual chooser availability requires physical-device testing. iPhone PWA file receiving is not claimed. Normal file selection remains available.

The service worker caches only named public application assets. It does not cache private journeys, downloaded backups, old auth/API responses, remote provider tiles or journey-specific offline regions. Global country context is a named public shell asset; the larger clean-atlas map data and label glyphs use ordinary browser HTTP caching and are not precached by the service worker. Import validation bounds batch/project sizes and strictly validates restored backups. Story-marker edits are distinct from the retained GPS trace. Treat exported travel JSON and films as sensitive files when deciding where to save/share them.

Photos and videos a user adds are kept in the local IndexedDB `roamframe-media`, tied to the tab that added them. They are deleted with **Clear session**, once neither the journey nor its undo history needs them, or on the next visit a day after their tab was last seen. The journey and its backup hold the file name, size, time and position of each, never the file. Metadata readers treat the files as untrusted input: they read bounded ranges, never execute or fetch anything a file refers to, and a file that cannot be read is refused with a message.

GPX files are read by a small parser that does not expand entities a file defines itself. The finished film is handed to another app only when the user chooses it in the system's share sheet.

## External map requests and local encoding

The default clean road atlas uses fixed public worldwide Natural Earth data and local font assets served by this installation, without external geographic tile requests. Alternative road resources load from the specifically permitted `https://tiles.openfreemap.org` origin. Clean Landsat satellite tiles load from `https://gibs.earthdata.nasa.gov`; detailed EOX tiles use `https://tiles.maps.eox.at`. These provider tile/viewport requests reveal viewed areas and connection metadata, including IP, to that provider. Imported JSON, precise route arrays, stop names, captions and generated films are not uploaded as a route file. No geocoding or Google Maps API is used for user histories; unnamed stops are named from the bundled Natural Earth places file.

## Opt-in road routing

**Fill gaps along roads** is the only request derived from a journey. It runs only after the user selects it and confirms a dialog that names the router host. Each request carries the start and end coordinate of one recording gap, without times, names, cookies (`credentials: "omit"`) or referrer (`referrerPolicy: "no-referrer"`), and requests run one after another. The router still learns those coordinates and the client's IP address. The endpoint comes from the `roamframe-routing` meta tag in `index.html`; only `https:` URLs or `localhost` are accepted, `content="off"` disables the action, and the CSP `connect-src` must allow the origin. The default is the public FOSSGIS OSRM server `https://routing.openstreetmap.de`.

Router responses are untrusted input. A route is accepted only if both endpoints snap within 1.5 km, its length stays within three times the straight distance (or 30 km more), the implied average speed stays under 250 km/h and every interpolated point falls on a date that already has records. Accepted points are simplified, marked `source: "road"` and validated with the rest of the project; rejected or failed gaps remain dashed. Road points are saved in the journey backup and can be removed. A strict backup validator rejects any other `source` value. None of the included sources needs an API key. MapLibre's temporary memory cache and ordinary browser/provider caching can retain public map resources under their cache rules.

The default clean atlas is generalized public-domain regional data, not a navigation map. Satellite options are historical NASA/USGS Landsat 2000 imagery or EOxCloudless 2016 imagery, not photographs from the trip date. Clean sources need no on-video provider credit; alternative detailed road and EOX sources retain the required notices. [EOX's FAQ](https://cloudless.eox.at/documentation/faq) requires visible credit whenever its imagery is shown. Preserve the licences, font notices and source provenance in [ASSETS.md](ASSETS.md).

Mapping workers and media code are bundled locally. H.264 WebCodecs MP4 is the preferred export; the compatibility path uses MediaRecorder/WebM. Both are silent. Legacy music fields do not invoke audio code. There is no FFmpeg, audio worker, WebAssembly runtime, SharedArrayBuffer or general `unsafe-eval` requirement. Browser codec/GPU support, memory and map-provider availability still constrain export.

## Operator duties and old-release migration

Use HTTPS, maintain dependencies, restrict log access/retention and avoid third-party analytics/session replay on the editor. Replace the privacy/legal template with actual contact, host/processors and practices before launch. Do not claim that browser-local processing hides map viewport requests from providers.

Export account data from the **old running release before upgrading**. The supplied offline `account-to-journeys.mjs` converts previous account exports into individual validated backups. The new release does not read or automatically delete old server data. After verifying recovery, the operator must retire the old process, remove its private store/session files and obsolete secrets according to retention commitments, and revoke the old OAuth client if unused elsewhere. See [migration steps](HOSTING.md#upgrading-from-an-account-based-release).

Tests demonstrate implemented checks; they are not a security certification, a host audit or proof that every browser securely erases closed sessions. Each deployment's host and domain configuration still need their own checks.
