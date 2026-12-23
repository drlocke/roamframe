# Roamframe

Turn a Google Maps Timeline export or GPX tracks into a short, editable map film for an Instagram Story. A fitting vehicle follows the recorded coordinates, flights cross the map as an arc, your own photos and videos open at the places where they were taken, and a red trail marks the journey already travelled. New films use a silent **8-second, 9:16, 1080 × 1920, 30 fps** Instagram Story preset; **Target frame rate** also offers 24 fps and a smoother 60 fps, which renders about twice as long and makes a larger file. The optional ending pairs a fully fitted route with a departure-to-destination heading, original local dates and a clear distance-led recap. The interface is available in English and German.

**No sign-in, account, database, or journey upload is required.** Import, editing, photos and videos, preview, backups and video encoding run in the browser. The server serves public application files only. Google still requires a **manual on-device Timeline export**; a website cannot fetch the current Timeline or decrypt Google's encrypted backup. Searches and requested directions are not recorded GPS history.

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
2. Select or drop exported JSON or GPX files. Roamframe detects dates, groups original local calendar days and removes duplicates when merging subsequent imports. **Trips found** suggests journeys with nights away from where you usually are; one click chooses their dates. The calendar below shows which days hold records and how busy each one was; choose the first and last day before anything is evaluated. Only the chosen days are kept.
3. Narrow the inclusive dates in the same calendar if needed, include or exclude days, edit titles/captions and review stops. Daily endpoints and visits of at least 30 minutes are selected by default; thresholds and individual overrides remain adjustable. Skipping or moving a story marker leaves the original trace unchanged.
4. Pick a **Look** as a starting point, then change whatever you like. Choose the vehicle, paint and map: twelve cars from a small hatchback to a motorhome, with the BMW M3 Touring in Isle of Man Green as the default. Trains, ferries, flights, bicycles and walks get their own vehicle where the recording names them, and every leg can be changed by hand. **Close-up zoom** offers levels 9–16 in half-steps, default 11.5, with a live stop preview.
5. Add photos and videos in the **Photos** tab. Each finds its place on the route by itself; see [Photos and videos](#photos-and-videos).
6. Play, pause and scrub. **Trip stats at the end** uses the closing zoom to frame the whole included route between a departure-to-destination heading and a distance-led recap. The calmer background, nearby pin labels and clear type are designed for a phone-sized Story. Distance is an estimate between recorded samples. Place and overnight counts reflect the available records; the app does not invent countries, hotel bookings or driving time.
7. Select **Make my film** and keep the tab visible; the screen stays on meanwhile. Then **Share** the film straight to another app where the browser supports it, or download it. H.264 MP4 is preferred when browser WebCodecs encoding supports it; WebM is a clearly labelled fallback. MIME types and extensions match the encoder. Rendering may take longer than the film's selected duration. Progress, cancellation and unsupported-browser errors are real. Export is always silent, including when opening old backups with legacy music fields.
8. Download an editable JSON backup before leaving. Restore it through the import dialog to resume later. Use **Clear session** to remove the current tab's journey, its photos and videos and local pending shares.

## Session lifetime and privacy

The current journey stays in memory, with best-effort recovery in **this tab's `sessionStorage`**. It survives a normal reload when browser quota allows. It is not a permanent journey library. Large projects, restricted storage or private browsing can prevent recovery; the editor reports this and the open in-memory edit can still be downloaded. Photos and videos are kept in a local IndexedDB tied to the tab; they are deleted with the session, when the journey no longer needs them, or a day after the tab was last seen. Closing a tab normally ends its session, but browser session-restore features can preserve it. Use **Clear session** before leaving a shared device; clearing site data removes browser storage too. Downloaded JSON/videos remain wherever you saved them and must be removed separately.

Roamframe does not send imported files, routes, stop names, photos, videos or generated films to its own server. The only journey-derived request is the optional **Fill gaps along roads** action described below: after a confirmation it sends the start and end coordinates of each recording gap to the configured router. There are no Google login cookies, account APIs, analytics or cloud saves. The clean atlas uses fixed global public assets served by this installation; those requests do not identify a viewed map area. Other map styles fetch resources directly from the selected provider, revealing viewed geographic areas and connection metadata such as IP address. See [privacy](public/privacy.html) and [security boundaries](docs/SECURITY.md). The operator must replace the privacy/legal template with real contact, hosting and retention details before public launch.

The optional installed Android/Chromium Share Target receives JSON into a temporary **local IndexedDB** queue, deleted on consumption or when expired entries are next accessed after one hour. This is lazy expiry, not a reliable background deletion timer. It never uploads the shared file. The normal picker works everywhere. iPhone receiving through PWA `share_target` is not claimed. Installation simplifies import; it does not automate Google's export or provide background GPS recording.

## Supported imports and limits

- Android `semanticSegments`, degree-symbol coordinates, visits, activities, `timelinePath` and timestamped `rawSignals`.
- iPhone bare semantic arrays, `geo:` coordinates and minute offsets.
- Legacy semantic `timelineObjects`, E7 coordinates, waypoint and simplified raw paths.
- Raw `locations` with E7 coordinates and timestamp/timestampMs; local stationary-cluster detection.
- GPX 1.0 and 1.1 tracks, routes and waypoints from Komoot, Strava, Garmin, OsmAnd and others; see the [import guide](docs/IMPORT-GUIDE.md#gpx-files-from-komoot-strava-garmin-osmand-and-others).
- Activity labels (driving, walking, cycling, train, ferry, flight) from `semanticSegments` and legacy `activitySegment` records.
- Multiple monthly files, duplicate merging, timezone-aware local dates and long/overnight visits. Warnings describe invalid records accurately.

Stops without a place name are named on import after a town within 10 km, using the bundled [GeoNames](https://www.geonames.org/) list of 162,000 populated places with at least 1,000 inhabitants (CC BY 4.0), without a network request. Names keep their own spelling (_Cadaqués_, _Lleida_). Among nearby towns a larger town or a seat of local government can win over a closer hamlet, so a hotel in a city quarter takes the town's name. Every name stays editable. Stops with no town nearby remain neutral and are left unlabelled in the film. If the list cannot load, the coarser Natural Earth places of the clean atlas are used. The film's source notes credit GeoNames; rebuild the list with `python3 scripts/vendor-places.py cities1000.zip`.

Import batches are limited to 50 MiB; projects to 3,660 days, 300,000 trace samples and 20,000 stops. Browser memory and session-storage quota can impose lower practical limits. Restored project backups are strictly validated. Extract legacy Takeout ZIPs before importing JSON; ZIP import is not supported. Takeout is a legacy alternative, not a dependable current on-device export path.

## Vehicles, flights and recording gaps

The route connects actual imported samples, and consecutive days join into one continuous journey, including drives across midnight. Everything is a drive by car unless the recording says otherwise. With **Garage → Use what the recording says** (on by default), activity labels that fit the speed and distance choose the vehicle and the line: drives solid, walks dotted, railways with sleepers, ferries and flights dashed. Without a label, only a jump of at least 100 km at 250 km/h or more counts as a flight, or one of at least 1,000 km that still averages 60 km/h with all waiting and nights included. Isolated stale points, which Google sometimes places hundreds of kilometres off the route, are removed when they contradict both neighbours at an impossible speed.

**Other ways to travel** chooses the vehicle for each means of transport: walker, bicycle, motorcycle, coach, regional or high-speed train, tram, ferry or sailing boat, airliner or propeller plane; each can also be your car. **How you travelled**, under each day of the Journey tab, lists that day's legs; each can get another vehicle, another line, or a change of vehicle at any time on the way. **Changing vehicles** sets how one replaces the other, and **Vehicle size** scales them all.

A flight takes the direct way. **Flight path** draws it as a curved arc, a straight line or along the recorded positions, and **Curve of the arc** sets how far it bends. The camera frames the whole flight, and the aircraft lifts off the map and lands again.

A drive with no samples over a long stretch (at least 20 km, or 8 km with seven minutes between samples) is a **recording gap** and appears as a dashed straight line. **Journey → Fill gaps along roads** is an opt-in action. After a confirmation it sends only the start and end coordinate of each gap to an [OSRM](https://project-osrm.org/) router, by default the public FOSSGIS server `routing.openstreetmap.de`. No times, names or other journey data are sent, and requests carry no cookies or referrer. Answers whose endpoints snap more than 1.5 km away, which detour far beyond the straight distance, or which would need more than 250 km/h are rejected; that gap stays dashed. Accepted roads are saved in the journey and its backup, marked as routed rather than recorded, and **Remove road fills** restores the original trace. Films with filled gaps credit _Route gaps © OpenStreetMap contributors_ beside the closing recap and in the source notes.

Operators choose the router with the `roamframe-routing` meta tag in `public/index.html`; `content="off"` disables the action. The router's origin must be allowed in the CSP `connect-src` (see [hosting guide](docs/HOSTING.md)). The public FOSSGIS service is meant for occasional requests without guarantees; a busy installation should run its own OSRM instance.

Distances are estimates rather than navigation distances; flights count their great-circle distance. A clearly marked demo is never presented as Google history.

## Film length and pacing

**Time for the journey** is the time the map gets. An opening title, photos and videos come on top, up to the **Longest film**: 60 seconds by default, as much as one Instagram Story takes, or 90. Beyond that pictures are shown a little shorter, and the map gives way last. Longer journeys can be saved as [several clips](#export-and-sharing).

When the film has time for its selected stops, at least 1.2 seconds for each place, the car pauses at them and every day gets the same share of time. Where two places follow each other too quickly for that, it pauses at the longer stay and passes the other. When there are too many stops for the chosen length, the film plays as one continuous drive instead: each day gets a quarter of an even share plus a share of the distance travelled, so a 1,200 km day is no longer as brief as a 15 km walk. The camera's zoom is smoothed between pauses rather than following every speed change. Eight seconds suit a few days; for multi-week trips, 15 seconds or more keep the travel legs readable.

A continuous film opens on its departure city a few zoom levels closer than the drive, never closer than the selected close-up. The camera then widens while the car pulls away from a standstill, so its on-screen speed stays steady and there is no cut. Before the ending the car slows to a halt, the camera holds its framing and the closing overview widens from there. Only the red trail that has been driven is drawn; the route ahead is not previewed.

The default **Smooth glide** camera is computed once for the whole film: the smoothest path near the car's road that gives a little room ahead, meets the car exactly at every stop and before and after the drive, and bends early wherever the car would otherwise drift towards the frame edge. GPS zigzags, sharp bends and single samples never shake the frame, and the car always stays well inside it. **Close follow** keeps the earlier camera, which stays nearer the car and reacts to every turn.

## Photos and videos

The **Photos** tab takes JPEG, PNG, WebP, HEIC and similar photos and MP4, MOV or WebM videos, as far as the browser can decode them. Roamframe reads the time and position from the file and places each one at the matching stop; near-duplicates and surplus pictures are left out automatically. Tap one to see where it appears and why, to move it to another stop, a moment, the opening or the end, to choose the visible part of a picture or the shown part of a video, or to give it its own length, frame, transition and caption.

**Settings** decides for the whole film whether photos and videos are used, where they appear, how many at each stop, how long each is shown, whether they make the film longer or share its length, how they are framed (full screen, card on the map, instant photo), how they move, which transition opens and closes them, and which words stand on them. Videos play without sound.

Files never leave the browser and are not part of a journey backup, which only keeps their name, size, time and position. After restoring a backup, add the same files again and they return to their places.

## Export and sharing

**Quality and clips** beside **Make my film** sets the quality and how the film is saved: **One film**, **Several parts** of at most 15, 30 or 60 seconds that continue each other, or **Daily clips**, one for each day, the last of which ends with the recap of the whole journey. H.264 MP4 at 1080 × 1920 is preferred, with colours and key frames set for Instagram's own compression; WebM is a labelled fallback.

**Share** hands the finished file to another app through the system's share sheet, if the browser offers one. Instagram has to be installed for it to appear there. **Save a picture** exports the whole route as JPEG or PNG, with or without place names, in Story, square or large print size; **Save this frame** does the same with the moment shown in the preview.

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
npm run test:language
npm run test:mp4
npm run test:example
```

The GitHub workflow runs every suite before it publishes the site. Tests cover import/model logic, static-server boundaries, real editor controls, session isolation and cleanup, desktop/mobile layout, keyboard access, Share Target queue behavior and actual browser video export/playback. A local browser test does not verify every phone, codec, Instagram upload path or hosting setup. Production Node installation uses `npm ci --omit=dev`; static deployment requires no npm installation.

Back up user work through downloadable journey JSON files. The operator only needs to back up application files and its hosting configuration: this release has no server journey store. Upgrading from an account-based release requires exporting saved journeys before removal; follow the [migration instructions](docs/HOSTING.md#upgrading-from-an-account-based-release). The offline `scripts/account-to-journeys.mjs` utility converts a previous account export into individual strict journey backups.

## Project layout and licences

```text
server.js, app.cjs       optional static HTTP server / Passenger startup
public/                 complete deployable browser app
public/locales/         interface translations
public/docs/            actual screenshots using fictional demo data
public/vendor/          mapping/media bundles, licences and media source
examples/               synthetic Timeline fixtures
tests/                  model, static-server and browser checks
docs/                   deployment, privacy/security and import guides
scripts/                asset, old-export recovery and ZIP utilities
.env.example            optional local Node configuration
```

Original project source/artwork uses [MIT](LICENSE). Dependencies and map resources retain their own licences. [ASSETS.md](docs/ASSETS.md) describes original vehicle artwork and MPL media code/source. No server graphics, FFmpeg, audio encoder or WebAssembly runtime is required. A VPS may be useful later for server-side rendering, FFmpeg queues or larger traffic; it is unnecessary for this browser-only release.
