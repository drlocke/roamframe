# Roamframe

Turn a Google Maps Timeline JSON export into a short, editable map film. A chosen car follows the recorded coordinates, the camera visits selected stops, and a red trail marks the journey already travelled. New films use a silent **8-second, 9:16, 1080 × 1920, 30 fps** Instagram Story preset; **Target frame rate** also offers 24 fps and a smoother 60 fps, which renders about twice as long and makes a larger file. The optional ending pairs a fully fitted route with a departure-to-destination heading, original local dates and a clear distance-led recap.

**No sign-in, account, database, or journey upload is required.** Import, editing, preview, backups and video encoding run in the browser. The server serves public application files only. Google still requires a **manual on-device Timeline export**; a website cannot fetch the current Timeline or decrypt Google's encrypted backup. Searches and requested directions are not recorded GPS history.

## Run locally

Use Node.js **22.9+ or 24 LTS**. The project was built with Node 24.22.1.

```sh
npm ci
npm start
```

Open `http://localhost:3000`. `.env` is optional; `.env.example` documents `NODE_ENV` and `PORT`. No credentials or writable data directory are needed. There is no frontend build step, native database or server FFmpeg dependency.

For deployment, a normal **HTTPS static web host is sufficient**: publish only the contents of `public/`, at the root or below a path. The included GitHub Actions workflow publishes it to **GitHub Pages** on every push to `main`. The supplied Node/Passenger server is optional. See [hosting guide](docs/HOSTING.md) for both methods, MIME types, security headers and verification. Never publish the entire source directory as a document root.

## Make a film

1. Follow the [Android / iPhone / computer field guide](docs/IMPORT-GUIDE.md), also available in the app at `/guide.html`. It includes original labelled menu illustrations, real application screenshots and Print / Save as PDF.
2. Select or drop exported JSON files. Roamframe detects dates, groups original local calendar days and removes duplicates when merging subsequent imports. A calendar then shows which days hold records and how busy each one was; choose the first and last day before anything is evaluated. Only the chosen days are kept.
3. Narrow the inclusive dates in the same calendar if needed, include or exclude days, edit titles/captions and review stops. Daily endpoints and visits of at least 30 minutes are selected by default; thresholds and individual overrides remain adjustable. Skipping or moving a story marker leaves the original trace unchanged.
4. Choose the vehicle, paint and map. The BMW M3 Touring in Isle of Man Green is the default; Porsche 911 and Land Rover Defender are also available. The car changes in both preview and export. **Close-up zoom** offers levels 9–16 in half-steps, default 11.5, with a live stop preview.
5. Play, pause and scrub. **Trip stats at the end** uses the closing zoom to frame the whole included route between a departure-to-destination heading and a distance-led recap. The calmer background, nearby pin labels and clear type are designed for a phone-sized Story. Distance is an estimate between recorded samples. Place and overnight counts reflect the available records; the app does not invent countries, hotel bookings or driving time.
6. Select **Make my film**, keep the tab visible and download the actual video. H.264 MP4 is preferred when browser WebCodecs encoding supports it; WebM is a clearly labelled fallback. MIME types and extensions match the encoder. Rendering may take longer than the film's selected duration. Progress, cancellation and unsupported-browser errors are real. Export is always silent, including when opening old backups with legacy music fields.
7. Download an editable JSON backup before leaving. Restore it through the import dialog to resume later. Use **Clear session** to remove the current tab's journey and local pending shares.

## Session lifetime and privacy

The current journey stays in memory, with best-effort recovery in **this tab's `sessionStorage`**. It survives a normal reload when browser quota allows. It is not a permanent journey library. Large projects, restricted storage or private browsing can prevent recovery; the editor reports this and the open in-memory edit can still be downloaded. Closing a tab normally ends its session, but browser session-restore features can preserve it. Use **Clear session** before leaving a shared device; clearing site data removes browser storage too. Downloaded JSON/videos remain wherever you saved them and must be removed separately.

Roamframe does not send imported JSON, routes, stop names or generated videos to its own server. The only journey-derived request is the optional **Fill gaps along roads** action described below: after a confirmation it sends the start and end coordinates of each recording gap to the configured router. There are no Google login cookies, account APIs, analytics or cloud saves. The clean atlas uses fixed global public assets served by this installation; those requests do not identify a viewed map area. Other map styles fetch resources directly from the selected provider, revealing viewed geographic areas and connection metadata such as IP address. See [privacy](public/privacy.html) and [security boundaries](docs/SECURITY.md). The operator must replace the privacy/legal template with real contact, hosting and retention details before public launch.

The optional installed Android/Chromium Share Target receives JSON into a temporary **local IndexedDB** queue, deleted on consumption or when expired entries are next accessed after one hour. This is lazy expiry, not a reliable background deletion timer. It never uploads the shared file. The normal picker works everywhere. iPhone receiving through PWA `share_target` is not claimed. Installation simplifies import; it does not automate Google's export or provide background GPS recording.

## Supported imports and limits

- Android `semanticSegments`, degree-symbol coordinates, visits, activities, `timelinePath` and timestamped `rawSignals`.
- iPhone bare semantic arrays, `geo:` coordinates and minute offsets.
- Legacy semantic `timelineObjects`, E7 coordinates, waypoint and simplified raw paths.
- Raw `locations` with E7 coordinates and timestamp/timestampMs; local stationary-cluster detection.
- Activity labels (driving, walking, cycling, train, ferry, flight) from `semanticSegments` and legacy `activitySegment` records.
- Multiple monthly files, duplicate merging, timezone-aware local dates and long/overnight visits. Warnings describe invalid records accurately.

Stops without a place name are named on import after a town within 10 km, using the bundled [GeoNames](https://www.geonames.org/) list of 162,000 populated places with at least 1,000 inhabitants (CC BY 4.0), without a network request. Names keep their own spelling (_Cadaqués_, _Lleida_). Among nearby towns a larger town or a seat of local government can win over a closer hamlet, so a hotel in a city quarter takes the town's name. Every name stays editable. Stops with no town nearby remain neutral and are left unlabelled in the film. If the list cannot load, the coarser Natural Earth places of the clean atlas are used. The film's source notes credit GeoNames; rebuild the list with `python3 scripts/vendor-places.py cities1000.zip`.

Import batches are limited to 50 MiB; projects to 3,660 days, 300,000 trace samples and 20,000 stops. Browser memory and session-storage quota can impose lower practical limits. Restored project backups are strictly validated. Extract legacy Takeout ZIPs before importing JSON; ZIP import is not supported. Takeout is a legacy alternative, not a dependable current on-device export path.

## Travel modes, recording gaps and flights

The route connects actual imported samples, and consecutive days join into one continuous journey, including drives across midnight. Google's activity labels decide how each leg is drawn: drives as a solid line, walks dotted with a walker badge, and flights as a dashed arc with an aircraft. Legs without a label are classified by speed; a jump of at least 100 km at 250 km/h or more counts as a flight. Isolated stale points, which Google sometimes places hundreds of kilometres off the route, are removed when they contradict both neighbours at an impossible speed. Trains, cycling and ferries follow their recorded samples with the chosen car icon.

A drive with no samples over a long stretch (at least 20 km, or 8 km with seven minutes between samples) is a **recording gap** and appears as a dashed straight line. **Journey → Fill gaps along roads** is an opt-in action. After a confirmation it sends only the start and end coordinate of each gap to an [OSRM](https://project-osrm.org/) router, by default the public FOSSGIS server `routing.openstreetmap.de`. No times, names or other journey data are sent, and requests carry no cookies or referrer. Answers whose endpoints snap more than 1.5 km away, which detour far beyond the straight distance, or which would need more than 250 km/h are rejected; that gap stays dashed. Accepted roads are saved in the journey and its backup, marked as routed rather than recorded, and **Remove road fills** restores the original trace. Films with filled gaps credit _Route gaps © OpenStreetMap contributors_ beside the closing recap and in the source notes.

Operators choose the router with the `roamframe-routing` meta tag in `public/index.html`; `content="off"` disables the action. The router's origin must be allowed in the CSP `connect-src` (see [hosting guide](docs/HOSTING.md)). The public FOSSGIS service is meant for occasional requests without guarantees; a busy installation should run its own OSRM instance.

Distances are estimates rather than navigation distances; flights count their great-circle distance. A clearly marked demo is never presented as Google history.

## Film length and pacing

When the film has time for its selected stops, the car pauses at each one and every day gets the same share of time. When there are too many stops for the chosen length, the film plays as one continuous drive instead: each day gets a quarter of an even share plus a share of the distance travelled, so a 1,200 km day is no longer as brief as a 15 km walk. The camera's zoom is smoothed between pauses rather than following every speed change. Eight seconds suit a few days; for multi-week trips, 15 seconds or more keep the travel legs readable.

A continuous film opens on its departure city a few zoom levels closer than the drive, never closer than the selected close-up. The camera then widens while the car pulls away from a standstill, so its on-screen speed stays steady and there is no cut. Before the ending the car slows to a halt, the camera holds its framing and the closing overview widens from there. Only the red trail that has been driven is drawn; the route ahead is not previewed.

The default **Smooth glide** camera is computed once for the whole film: the smoothest path near the car's road that gives a little room ahead, meets the car exactly at every stop and before and after the drive, and bends early wherever the car would otherwise drift towards the frame edge. GPS zigzags, sharp bends and single samples never shake the frame, and the car always stays well inside it. **Close follow** keeps the earlier camera, which stays nearer the car and reacts to every turn.

## Maps, labels and Instagram

MapLibre GL JS draws the default **Clean road atlas** from bundled public-domain Natural Earth data. It has no provider name, watermark or attribution text in any video frame, including the final overview. Its worldwide primary roads, urban areas, waterways, coastlines and place labels form a regional atlas rather than a street-navigation map: the 1:10 million source is generalized, small streets are missing, and extra zoom cannot add detail. The red trace still uses the original imported coordinates independently of this background. The older Classic/Soft/Night OpenFreeMap/OpenStreetMap road styles remain explicit alternatives with required visible credit. Existing saved journeys retain their selected source; choose the clean atlas to make an older journey credit-free.

**Satellite · clean (2000 / 30 m)** uses public-domain NASA/USGS Landsat GWELD imagery and has no EOX/OpenStreetMap text burned into the image. It is older and less detailed, and terrestrial coverage excludes Antarctica. **Satellite · detailed (2016 / 10 m, credit required)** keeps the previous EOX/Copernicus source and its required visible credit. Neither satellite option is live photography. Extra zoom cannot create finer source detail. WebGL is needed. The clean atlas loads fixed public data from this installation; the other backgrounds need a connection to their selected map provider.

Stop names sit immediately beside their actual geographical markers, in a smaller, lighter type than the country names. With **Keep place names clear of the route** (on by default), each name's position around its marker (beside, above, below or diagonal) is chosen once before the film plays, from every frame in which it appears: the position that least covers the red trail as it is drawn up to each frame, including the ending, stays inside the frame and leaves room for names placed earlier. A name therefore never moves during the film. Without the option, names sit to the side facing the journey's centre. Labels have transparent backgrounds and leave the viewport instead of sticking to its edges or switching sides. During the drive, extra road-view labels fade as native map names become available at closer zoom. Satellite keeps its stop labels because that background has no city names. The moving car and red trail retain imported coordinates independently of labels.

**Town names of the atlas** (clean road atlas): by default Roamframe draws the atlas's town names itself, above the red route instead of beneath it. Each town name gets one place for the whole film, chosen before playback: on the town, or beside a small dot where the route passes through it. Where that place is not clear of the route, the stop names, the car or the film's text, the name fades out instead of moving, and at most a calm number of names shows at once. **Drawn by the map** returns to the map's own labels.

**Steering** (Garage) sets where the car points: at a point of the route ahead, measured on screen in car lengths so it looks the same at every zoom. At the right end the car follows every bend of the road; further left it keeps the general direction; at the far left it points towards the next stop. At every setting the car stays within 75° of its direction of travel, so it never drifts sideways or faces backwards, and it turns quickly enough for any bend.

**Show stop names** decides when a stop's marker and name appear: **When the car arrives** (the default) reveals each stop as the car reaches it, so the destination of a drive is not given away in advance; **Ahead of the car** shows the day's stops from the start of the day.

**Keep overnight places on the map** (on by default) leaves a marker and its name at every place where the journey spent a recorded night (a stay of at least four hours across midnight, as counted in the recap). Each appears when the car arrives and stays until the end, so the map collects the towns of the trip. A second night in the same town keeps one label, and an unnamed place keeps its marker until you name the stop in the editor. Where labels would overlap, the current day's stops come first.

The closing composition uses a quieter map with the complete route in view, a departure-to-destination heading and source calendar dates, a prominent estimated distance, and smaller day/place/night counts. Soft edge fades replace the previous large stats box. Essential content stays inside the portrait's interior; review the actual Instagram preview because interface overlays and cropping vary.

In the clean road atlas and either satellite view, **Country borders, names & flags** adds restrained geographic context behind the route. The clean atlas draws its own borders, so there the control adds dark names and flags only; the OpenFreeMap road styles name countries themselves. It fades at close zoom. Each country name gets one fixed place on the map for the whole film, chosen before playback from every frame: the place inside the country where the name stays clear of the whole route, city names, markers, the car and the overview typography for longest. A name therefore never jumps; where its place is not clear, it fades out and back in. A long name that finds no such place with its flag is shown without it. Not every visible country receives a label. The app uses generalized public-domain Natural Earth boundaries and a bundled global flag atlas, not live reverse geocoding or per-country image requests. These are overview aids rather than legal/navigation boundaries. **Country name style** sets country names apart from place names in spaced, muted capitals (the default), or keeps them in the place names' type (**Like place names**). The control preserves its value when disabled in road styles. **Titles & text → Language in the film** shows the names in English (Natural Earth), German or Brazilian Portuguese; the translations come from the browser's own Unicode CLDR data, so a browser without them falls back to English.

**Tint countries in their flag colours** (off by default) lays each country's own flag faintly over its territory, beneath the route, so the extent of every country reads at a glance. The tint follows the detailed coastline, and each flag is stretched towards its country's shape so every band of a tricolour shows. Country names stay on top with a fuller halo; the small flag beside each name is left out.

**Pace at stops.** With **Stop timing: Automatic** the film pauses briefly at its story stops when it has time and otherwise drives through them. **Same for every stop** sets a **Pause** in seconds, during which the car stands at the stop, and, for stops without a pause, how much the car **slows down around it** in percent of its speed. **Speed ramp** shapes the change: a smooth curve, a linear ramp, or an abrupt change. Pauses come out of the film length; together they take at most 60 % of the drive and shrink proportionally beyond that. In a stop's editor, **Pace at this stop → Own timing** gives one stop its own pause, slowdown and ramp.

**Opening** sets how the film starts after the overview: **Straight to the drive** (the default) zooms in once, straight to the framing the drive starts with, and never widens again before the car sets off; **Close-up of the departure first** dives to the departure city and widens as the car pulls away.

**Ending title** replaces the closing recap's departure → destination heading with a title of your own. Leave it empty for the automatic heading.

**Looks** at the top of the Film panel set the whole appearance in one step: **Quick insert** (the silent 8-second default), **Photo story**, **Cinematic**, **Day by day**, **Bold** and **Night drive**. A look changes the map style (**Quick insert** keeps yours), film length, colours, text, transitions and the way pictures appear, never the dates, stops, chosen pictures, units, language or vehicle. One undo brings the previous settings back.

**Titles & text** collects everything written into the film. **Text style** sets all of it in one of three designs. **Opening title** (off by default) shows a title before the drive and makes the film that much longer: your own **Opening text**, otherwise the journey's title, or the month or season when the journey has no title or its title would give a later stop away. **Day cards** (off by default) announce each day with its date, its number or its title. **Chapter text** shows each day's title and caption. **Language in the film** sets the language of all words, dates and numbers the app writes; your own titles and captions stay as you wrote them. Behind text the map is only shaded locally, so it stays visible.

**Date & distance counter** (off by default) shows the current day's date and the distance travelled so far at the lower left, in the film's language and the chosen distance unit. Flights count with their real distance, as in the recap. It fades out as the closing recap appears.

In the recap the numbers can count up or fade in (**Recap numbers**), **Extra recap time** keeps the finished recap on screen longer, and **Distance by plane, train and boat** adds a line when the journey has such legs.

The default **Clean road atlas** and clean Landsat satellite option use public-domain sources, so their video frames contain no map-provider credit, including in the closing overview. [Natural Earth's terms](https://www.naturalearthdata.com/about/terms-of-use/) explicitly make credit optional. The older OpenFreeMap road styles still show required **© OpenMapTiles · Data from OpenStreetMap** attribution and the copyright URL near the map in the readable closing recap; a compact upper credit remains if the closing sequence is disabled or too short. Detailed EOX satellite retains its required footer whenever the imagery appears. Selecting a clean source changes the map data rather than erasing a required notice. **Download source acknowledgments (.txt)** provides the actual film's source notes after export. See [asset/licence notes](docs/ASSETS.md).

**Map credits in the film** (on by default) can be turned off. A confirmation first explains what that means for the current film: the OpenStreetMap (ODbL) and EOX (CC BY 4.0) licences require their credit wherever the video is shown, so a video without it is for private use only, unless the sources are named where its viewers will see them, as far as each provider's attribution guidelines allow. The source-notes download is unaffected.

**Film settings are remembered.** Every film setting you change is kept in this browser's `localStorage` and preselected for the next journey you import or the demo. The stored preferences hold no places, dates, routes or titles (the opening text and the ending title are not stored). **Reset film settings to defaults** clears them. A restored journey backup keeps its own settings.

The Story preset is an application choice, not a claim that Instagram mandates eight seconds or a fixed safe zone. Check the real upload preview for cropping and interface overlays. MP4 is the simplest upload route; renaming WebM does not convert it. Instagram may recompress uploads. Where available, enable **Media quality → Upload at highest quality**. [Meta's Story video guidance](https://www.facebook.com/business/ads-guide/video/instagram-story) and [Instagram's size/aspect-ratio help](https://help.instagram.com/1038071743007909) may require login.

## Bordeaux to Valencia example

The [editable example](public/examples/bordeaux-valencia.json) follows four driving days with overnight hotel stops in **Toulouse, France; Andorra la Vella, Andorra; and Barcelona, Spain**, continuing the next morning. Open it with **Try Bordeaux → Valencia** or restore the backup. Watch the [silent Story MP4](public/examples/bordeaux-valencia.mp4) and [actual film frames](public/docs/example-contact-sheet.html). A separate [synthetic Timeline fixture](examples/bordeaux-valencia-timeline.json) exercises normal import.

This is fictional demo data. Road geometry comes from OpenStreetMap/OSRM; dates, times, stops and generic hotel labels are invented. It is not a recorded trip, hotel booking or measured driving schedule.

## Tests and maintenance

```sh
npm test
npx playwright install chromium
# On Linux, if required:
npx playwright install-deps chromium
npm run test:browser
npm run test:import
npm run test:media
npm run test:mp4
npm run test:example
```

Tests cover import/model logic, static-server boundaries, real editor controls, session isolation and cleanup, desktop/mobile layout, keyboard access, Share Target queue behavior and actual browser video export/playback. A local browser test does not verify every phone, codec, Instagram upload path or hosting setup. Production Node installation uses `npm ci --omit=dev`; static deployment requires no npm installation.

Back up user work through downloadable journey JSON files. The operator only needs to back up application files and its hosting configuration: this release has no server journey store. Upgrading from an account-based release requires exporting saved journeys before removal; follow the [migration instructions](docs/HOSTING.md#upgrading-from-an-account-based-release). The offline `scripts/account-to-journeys.mjs` utility converts a previous account export into individual strict journey backups.

## Project layout and licences

```text
server.js, app.cjs       optional static HTTP server / Passenger startup
public/                 complete deployable browser app
public/docs/            actual screenshots using fictional demo data
public/vendor/          mapping/media bundles, licences and media source
examples/               synthetic Timeline fixtures
tests/                  model, static-server and browser checks
docs/                   deployment, privacy/security and import guides
scripts/                asset, old-export recovery and ZIP utilities
.env.example            optional local Node configuration
```

Original project source/artwork uses [MIT](LICENSE). Dependencies and map resources retain their own licences. [ASSETS.md](docs/ASSETS.md) describes original vehicle artwork and MPL media code/source. No server graphics, FFmpeg, audio encoder or WebAssembly runtime is required. A VPS may be useful later for server-side rendering, FFmpeg queues or larger traffic; it is unnecessary for this browser-only release.
