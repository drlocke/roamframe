# Bordeaux → Valencia example

This is a **fictional demonstration**, created for Roamframe. It is not a Google Timeline export, recorded GPS history, a hotel reservation or navigation advice. All dates, times, visits and hotel names are invented. The route follows real OpenStreetMap road geometry, generated once with OSRM from the five public city waypoints below. Roamframe does not send your imported Timeline to OSRM.

The editable journey is `public/examples/bordeaux-valencia.json`. It is a regular Roamframe journey backup: `{ "format": "roamframe-journey", "version": 1, "project": … }`. Open the example in the application, or use **Restore backup** to select this file. The Timeline-shaped source is `examples/bordeaux-valencia-timeline.json`; select it through **Import Timeline** to exercise the parser. Importing the source prepares the normal default settings; restoring the prepared journey also restores the chapter names, film settings and story selections.

## Four driving days, three hotel nights

| Local date       | Drive                                 | Departure → arrival | Overnight stop                                           |
| ---------------- | ------------------------------------- | ------------------- | -------------------------------------------------------- |
| 1 September 2026 | Bordeaux → Toulouse, France           | 08:00 → 12:30 CEST  | Generic Toulouse hotel, until 09:00 next morning         |
| 2 September 2026 | Toulouse → Andorra la Vella, Andorra  | 09:00 → 13:30 CEST  | Generic Andorra la Vella hotel, until 08:30 next morning |
| 3 September 2026 | Andorra la Vella → Barcelona, Spain   | 08:30 → 13:00 CEST  | Generic Barcelona hotel, until 08:00 next morning        |
| 4 September 2026 | Barcelona → Valencia, along the coast | 08:00 → 13:30 CEST  | Destination arrival                                      |

The road-sample distance estimate is approximately **971 km**. It is a geometric estimate between the example's coordinates, not an odometer reading or a route recommendation. The schedules are illustrative; no road conditions or border waits were checked.

Each hotel stay is one visit in the source that runs into the following morning. The importer splits it at local midnight and keeps the full duration. In the prepared film, each hotel arrival appears at the end of its driving day and an explicit morning departure at the start of the next. The midnight continuation of the same stay remains in the editor, excluded from the film so the check-in is not shown twice. These marker choices do not change the route.

## Film appearance

The prepared journey uses the public-domain **Clean road atlas** and a **silent 8-second Instagram Story insert** at **9:16 / 1080 × 1920 / 30 fps**. The closing overview settles on the complete route and holds a short recap: distance, days, places and nights. Change the vehicle, the film length, the stop pace or the marker selection and generate your own version.

The car is an original drawing of an estate car in Isle of Man Green; the travelled route stays red. The clean atlas needs no on-video attribution. It uses bundled public-domain Natural Earth data. The OpenFreeMap/OpenStreetMap styles remain available with their required attribution.

The [downloadable MP4](../public/examples/bordeaux-valencia.mp4) renders this prepared journey, and [the contact sheet](../public/docs/example-contact-sheet.html) holds frames decoded from that file.

## Source and reproduction

Road geometry: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. Routing: [OSRM route service](https://project-osrm.org/docs/v5.24.0/api/#route-service). Only the five public city coordinates were sent to the routing demo. Provenance URLs and per-leg routing metadata are in the source fixture. Long straight polyline edges are interpolated to at most 250 m **only while building this fixture**, so they are not mistaken for missing GPS. Timestamps are placed along road distance; they do not represent measured driving speed.

Run `node scripts/build-example.mjs` to rebuild the prepared backup from the committed source fixture without network access. `node scripts/build-example.mjs --refresh` requests the four public synthetic routes again if no cached response exists in the system temporary directory; use it sparingly, as the geometry changes with OpenStreetMap. The tests check strict backup validation, the four-day itinerary, overnight durations, duplicate merging, morning story markers, uninterrupted route geometry, and that skipped stops keep the route.
