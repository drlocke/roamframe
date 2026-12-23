# Roamframe 1.9

- **Photos and videos.** Add your own pictures and clips; each finds its place on the route by the time and position in its file, and near-duplicates stay out by themselves. For the whole film or a single picture you decide whether, where and how long it appears, how it is framed (full screen, card or instant photo), how it moves, and which of nine transitions opens and closes it. Files stay in the browser and are not part of a backup.
- **Vehicles for every journey.** Twelve cars, from a small hatchback to a motorhome, plus bicycle, motorcycle, coach, trains, tram, ferry, sailing boat, airliner, propeller plane and a walker. The film uses the car unless the recording clearly says otherwise. **How you travelled** under each day changes the vehicle or the line of any leg, or changes the vehicle on the way.
- **Flights as an arc.** A flight takes the direct way as a curved arc, a straight line or the recorded positions. The camera frames the whole flight, and the aircraft lifts off and lands.
- **Trips found.** Importing a long history suggests the journeys in it, above the calendar. The suggestions are worked out in the browser and never stored.
- **GPX import.** Tracks from Komoot, Strava, Garmin, OsmAnd and others, on their own or together with Timeline files.
- **Share.** The finished film goes straight to Instagram or another app where the browser offers a share sheet. The screen stays on while a film is made.
- **Several clips.** A long film can be saved in parts of at most 15, 30 or 60 seconds that continue each other, or as one clip per day.
- **Save a picture.** The whole route, or the frame shown in the preview, as a still for a Story, a square post or a large print.
- **Ready for Instagram.** Exports use the High profile, declared BT.709 colours, a key frame every two seconds and a bit rate that leaves Instagram's own compression enough to work with. **Longest film** keeps titles and pictures within the 60 seconds of one Story.
- **A film survives a graphics failure.** When the browser loses its graphics while a film is made, as phones short of memory do, the map is built again and the film goes on, or starts once more when the video encoder was lost as well. The preview comes back by itself.
- **German interface.** The app, the guide and the privacy page are available in German; the language follows the browser and can be changed.
- **Tidier film settings.** The Film tab is divided into groups that open and close and say what they are set to.
- **Names on the map are larger** and come in four sizes.
- **Looks.** Six looks set the film's whole appearance in one undoable step: **Quick insert**, **Photo story**, **Cinematic**, **Day by day**, **Bold** and **Night drive**. They never touch dates, stops, pictures, units, language or the vehicle. **Quick insert** replaces the **Story insert** button and now also resets the text, picture and transition settings; it keeps the map style.
- **Opening title.** An optional title before the drive shows your own text, the journey's title, or the month or season. It never names a later stop on its own.
- **Day cards.** Each day can be announced with its date, number or title. On short days one card changes its text in place.
- **Text styles and animation.** The opening title, day cards, chapter text, counter and recap share one of three text styles. Text fades and rises softly, or stands still.
- **The map stays visible behind text.** Chapter text and the counter no longer sit in boxes; the map is only shaded softly around the words. The counter moved to the lower left.
- **One language for the whole film.** **Language in the film**, formerly **Country name language**, now also sets the dates, numbers and words of the titles, the counter and the recap.
- **Livelier recap.** The numbers count up and come to rest, the finished recap can stay longer, and journeys with flights, trains or boats show those distances. The counter now counts flights with their real distance and agrees with the recap.
- **Calmer camera.** The zoom no longer jumps where a journey begins with a flight or the film opens with a close-up, and a short film with many places drives through instead of closing in and widening several times a second. On busy days it halts at the longest stays and passes the rest, and near a halt the zoom moves only as fast as the eye can follow.
- **Days without a recorded route** no longer stop the film.
- Every browser suite runs on GitHub before the site is published.

# Roamframe 1.8

- **Choose the dates while importing.** After reading the files, the import dialog shows a calendar. Only days with records can be chosen as the first and last day; all others are visibly unavailable. Each day fills up according to the distance and visits recorded on it, so trips stand out, and its details name the distance, visits and travel modes. Stops are named and the journey is built only from the chosen days. Files with up to 31 recorded days start fully selected.
- **The same calendar in the editor.** **First day** and **Last day** in the Journey panel open it instead of plain date fields, so the film's range can no longer start or end on a day without records.
- **The import dialog no longer gets stuck.** It stayed open without a way forward whenever an import produced notes, which most real exports do. **Continue** now closes it and leads to the journey, and the close button and actions stay on screen on small phones. Import notes are available in the date step.
- **Merging** is offered only when there is a journey to merge with, and keeps the film's own dates while extending them to the added days.
- **Travel modes.** Google activity labels are imported and decide how each leg is drawn: drives solid, walks dotted with a walker badge, flights as a dashed arc with an aircraft that stays readable at continental zoom. Unlabelled legs of at least 100 km at 250 km/h or more count as flights. Backups store the activities; older backups without them remain valid.
- **No more jumps.** Isolated stale points that Google places far off the route are removed when they contradict both neighbours at an impossible speed. Recorded road points and flights are never removed this way.
- **Continuous journeys.** Consecutive days join into one line, so a drive across midnight no longer breaks the trace. Normal five-minute motorway sampling is no longer drawn as a dashed gap; only real recording gaps (at least 20 km, or 8 km with seven minutes between samples) are.
- **Opt-in road filling.** **Journey → Fill gaps along roads** sends the start and end coordinates of each driving gap, after a confirmation, to an OSRM router (default: the public FOSSGIS server `routing.openstreetmap.de`). Implausible routes are rejected. Filled roads are saved in the journey, can be removed again and add an OpenStreetMap credit to the closing recap and source notes. Operators can change or turn off the router with the `roamframe-routing` meta tag; the CSP allows the default origin.
- **Named stops.** Stops without a name are named after a town within 10 km from a bundled GeoNames list of 162,000 populated places (CC BY 4.0, credited in the source notes), without a network request. Names keep their own spelling, and a town or local seat can win over a closer hamlet. Neutral “Stop · lat, lng” names that find no town stay unlabelled.
- **Pacing and camera.** Films with too many stops for their length play as one continuous drive, with day lengths weighted by distance. Zoom is smoothed between pauses instead of following every change in speed, and the camera no longer jumps to a world view. Stop films keep their equal day split and close-up zoom.
- **Smooth opening and ending.** A continuous film no longer cuts from the opening close-up back to the wide drive. It opens on the departure city a few levels closer than the drive and widens while the car pulls away; before the ending the car slows to a halt and the camera holds its framing instead of zooming into the last short errand.
- **No route preview.** The grey line that drew each day's route ahead of the car is gone; only the driven red trail is shown.
- **Overnight places.** A new, default-on **Keep overnight places on the map** setting labels every town where the journey spent a recorded night from the car's arrival until the end of the film. Older backups gain the setting with its default.
- **Country names on the clean road atlas.** **Country borders, names & flags** now also works on the clean road atlas, adding dark country names and flags above its own borders. The closing overview leaves room for them.
- **Smooth camera.** The new default **Smooth glide** camera is precomputed for the whole film as the smoothest path near the car, meeting it at every stop and keeping it well inside the frame; road zigzags no longer shake the picture. **Close follow** keeps the previous camera.
- **Quieter place names that avoid the route.** Town and overnight names are smaller and lighter than country names. **Keep place names clear of the route** (default on) gives each name one fixed position around its marker, chosen before playback so that it covers as little of the red trail as possible in every frame it appears in, the ending included.
- **Country name language (now Language in the film).** Country names can be shown in English, German or Brazilian Portuguese.
- **Date & distance counter.** An optional pill shows the day's date and the distance driven so far.
- **Country names stay put.** Every country name now has one fixed place for the whole film, planned in advance, and fades out where it would touch the route or a city name instead of jumping elsewhere.
- **Flag-tinted countries.** An optional **Tint countries in their flag colours** setting lays each country's flag faintly over its territory and drops the small flag icons.
- **Town names above the route.** The clean atlas's town names are drawn above the red route and placed beside it where it passes, planned once per film so they never move. **Town names of the atlas → Drawn by the map** keeps the map's own labels.
- **Car steering.** The car now points at the route ahead instead of turning slowly after it, so it no longer drifts or faces backwards. **Steering** sets how closely it follows the road, from the direction of the next stop to every bend.
- **Distinct country names.** Country names are set in spaced, muted capitals by default, so they read differently from place names; **Country name style** keeps the former look. Over flag tints they keep a fuller halo.
- **Stops appear on arrival.** A stop's marker and name now appear when the car reaches it, so a drive's destination is not shown in advance. **Show stop names → Ahead of the car** restores the former behaviour.
- **No zoom in and out at the start.** The new default **Opening: Straight to the drive** zooms once from the overview to the drive's own framing. The former close-up of the departure city is available as an option.
- **Pace at stops.** Pauses can be set in seconds for every stop or per stop, with a slowdown in percent around stops the car drives through and a smooth, linear or abrupt speed ramp.
- **Ending title.** The closing recap's heading can be replaced with a title of your own.
- **Optional map credits.** Credits can be turned off after a confirmation that explains the licence consequences.
- **Remembered settings.** Film settings are kept in this browser and preselected for the next journey; they contain no journey data.
- **Flag tints on land.** The flag tint follows the detailed coastline and each flag is fitted to its country's shape.
- **60 fps.** Films can be exported at 60 frames per second for smoother motion, at a higher bitrate and roughly twice the rendering time.
- The recap distance uses the cleaned route, counts flights by great-circle distance and matches the editor.

## Previous versions

### Roamframe 1.7

- Added **Clean road atlas** (`road-clean`), now the default for new journeys and the road-trip example. No source/provider text appears in its video, including the final overview. It uses different public-domain map data rather than erasing required OpenMapTiles/OpenStreetMap attribution.
- Bundled worldwide Natural Earth primary roads, land, urban areas, lakes, rivers and places, with local font assets. The regional 1:10 million map is generalized and omits small streets; the settings and guide explain that extra zoom cannot add detail. The recorded trace, vehicle movement, stop markers and recap stay independent of this background.
- Retained existing Classic/Soft/Night road styles with their required visible credit, alongside the two satellite choices. Restored backups keep their original style; select the clean atlas to remove map credits from an older journey.
- Updated hosting, privacy and import guidance for local atlas assets and source-specific network requests. No account or server journey storage was added.

### Roamframe 1.6

- Added **Satellite · clean (2000 / 30 m)** using public-domain NASA/USGS Landsat GWELD imagery. It has no burned-in imagery credit; portable source acknowledgments can be downloaded alongside the film. This option is older and less detailed than the existing EOX layer, and excludes Antarctica.
- Kept **Satellite · detailed (2016 / 10 m, credit required)** as an explicit alternative. EOX's required attribution remains on that source's video; selecting a clean source changes the imagery rather than silently stripping its licence notice.
- Removed the persistent lower-edge attribution from road films. Required OpenMapTiles/OpenStreetMap acknowledgment now appears with the closing recap, including its copyright URL. With no suitable closing segment, a visible upper attribution is retained. Source notes can be downloaded separately.
- Added optional, subdued country borders, names and flags to regional satellite views. The context uses a local global Natural Earth dataset and a shared flag atlas; no individual flag/country request reveals the viewed location.
- Routes, cars, stop names, chapter captions and the Story header/recap take precedence. Border strokes have transparent gaps around these areas; a country name/flag is omitted when its measured box cannot clear protected content and keep its flag/name anchors inside the country. Context fades away at city close-ups rather than becoming a large overlay.
- The country-context setting remains selected when road maps disable it, and older strict journey backups gain its safe default. Corrected country-label anchors and flag mappings are validated locally. The kilometre/mile figure and unit in the recap remain consistent.

All source changes remain browser-only; no account or journey upload service was reintroduced.

### Roamframe 1.5

- Corrected the overview label offset: names now sit beside their actual route markers with short connectors. The previous vertical offset could visually place a stop in the neighbouring country. Labels no longer move north to clear the car or stick to the frame edge.
- Redesigned the closing frame for a vertical travel Story: a departure-to-destination heading and local date range, a quieter map with the complete red route, a large distance figure and a compact days/places/nights row. The large “THE JOURNEY” stats card is removed.
- The closing overview suppresses the basemap’s city/country/road symbols so they cannot compete with the correctly positioned stop names. Normal native labels return during driving and when seeking back from the ending. Preview and video use the same composition.
- Header, route and recap have separate areas inside the portrait Story; the final camera fits every included trace point and selected marker. Landscape and square remain supported. Instagram can change its interface, so review the real posting preview for overlays/cropping.
- Browser-session editing, JSON backups, Clear session, silent eight-second default, configurable vehicles/paint/zoom, manual Timeline import and required map attribution remain.

No Google login, account or server journey store is reintroduced.

### Roamframe 1.4

- Google login, account storage, cloud-save controls and backend identity dependencies are removed. Imports, edits and video generation remain in the browser; the server has no upload or account API.
- Current-tab recovery uses best-effort sessionStorage. **Clear session** removes the current edit and pending local shares. Downloadable JSON backups remain the portable way to keep a journey; a browser may restore a closed session and large projects may exceed its storage quota.
- Ordinary HTTPS static hosting can now deploy `public/` without Node. The optional Node/Passenger entry serves public files only, applies security headers, rejects uploads and prevents private-file/symlink traversal.
- Stop labels keep their geographical anchors, use transparent backgrounds and disappear at the video edge instead of being dragged along it. Extra road-view names fade as native city labels become available; satellite labels remain.
- **Trip stats at the end** adds a compact recap with estimated route distance, included days and useful available trip counts. The closing view fits the complete included trace above the overlay. Stats can be disabled; the selected total film duration is retained.
- The default remains a silent 8-second vertical 1080 × 1920 / 30 fps Story clip. Vehicles, paint, map styles, live close-up zoom, day/stop editing and manual Timeline import remain.
- EOX's required satellite credit remains small and unboxed at the very bottom. The current [provider FAQ](https://cloudless.eox.at/documentation/faq) requires attribution whenever imagery is displayed, so it is not silently removed.

Existing account-based installations must export saved journeys **before** upgrading and retire old private stores/secrets after verifying backups. The new app never automatically deletes prior operator data. See [HOSTING.md](HOSTING.md#upgrading-from-an-account-based-release).

### Roamframe 1.3

- The car moves visibly within the frame as a smooth camera lead follows route bends. Heading damping remains, with a more responsive 90-degree-per-second turn limit. Actual vehicle coordinates and red route geometry remain untouched.
- **Close-up zoom** selects opening and stop depth from level 9 to 16 in half-steps, with a closer 11.5 default. Dragging the slider pauses at a selected stop and updates the main preview plus a small live detail view. A slider gesture creates one undo entry.
- **Preview at a stop** lets users revisit the example without changing their zoom. The opening keeps the departure centred for about 0.65 seconds.
- Road-map credits move from the floating box to small unboxed text at the bottom edge. OpenFreeMap's optional branding is removed; required OpenMapTiles/OpenStreetMap data credits remain.
- **Satellite · 2016 imagery** adds EOX's historic EOxCloudless 2016 basemap at approximately 10-metre source detail, with its required attribution. This specific source uses CC BY 4.0 and needs no API key or paid account. Extra zoom does not create finer imagery detail. See [EOX's official FAQ](https://cloudless.eox.at/documentation/faq).
- Older schema-1 backups without a zoom field gain only the new 11.5 default; other required fields and unknown fields remain strictly validated. Saved durations and text settings are preserved.

The default remains a silent 8-second, 9:16 Story clip at 1080 × 1920 and 30 fps. Google sign-in, account saves and the manual on-device Timeline export workflow remain unchanged.

### Roamframe 1.2

This version is tuned for a short map clip between other Instagram Story photos and videos.

- Silent preview and video export. The music controls and audio runtime are removed; old backup music fields remain readable but never add sound.
- Default Story insert: 8 seconds, vertical 1080 × 1920, 30 fps, red travelled trail. Quick 6-, 10- and 15-second choices are also available. Included days share the available time.
- Car size follows map zoom. Wide regional views use a small marker; closer views reveal the vehicle detail.
- Broad route tangents and a deterministic turn-rate limit damp the car's heading. The camera removes small GPS wiggles while the vehicle and red trail retain the actual route coordinates.
- The first wide frame is centred on the departure. The opening zoom keeps that centre fixed.
- Short international clips use restrained regional views instead of rushing through detailed street views. Longer films can move closer at stops.
- Film overlays are reduced to optional place/chapter text and required map attribution. Chapter text is off by default. Technical status and estimated distances stay in the editor.
- Map markers, red trail and interior text placement are refined for a vertical Story. MP4 output retains native-resolution map rendering and exact frame timestamps.
- The BMW M3 Touring has a longer estate roof, full-length rails, rear cargo quarter windows and a short steep hatch window. Isle of Man Green remains the default paint.
- The road-trip example retains all four driving days and three overnight hotel stops, with a new silent 8-second film.

Existing saved journeys keep their selected duration and text settings. Use **Story insert** (now **Quick insert**) in the Film panel to apply the new preset; undo is available. New journeys use the short preset automatically. Map credits must remain visible when sharing a film.

The application still requires the user to export Google Timeline manually on the recording phone. Google sign-in provides account identity, not access to Timeline.
