# Roamframe field guide

No login is needed. Current Timeline is stored on your phone. Export it there and import the JSON; editing and video generation run in your browser session. Roamframe cannot initiate the export remotely or decrypt Google's backup. Maps searches, viewed areas, and directions are not recorded GPS travel history.

## Android

1. Open the phone's **Settings app**.
2. Choose **Location → Location services → Timeline**.
3. Select **Export Timeline data → Continue**.
4. Choose a storage folder.
5. Tap **Save**, then wait for export completion.
6. Open Roamframe, choose **Import Timeline**, and select the JSON.

[Official Android guide](https://support.google.com/maps/answer/6258979?co=GENIE.Platform%3DAndroid&hl=en).

## iPhone / iPad

1. Open **Google Maps**.
2. Select your **profile picture → Settings → Location & Privacy**.
3. Choose **Export Timeline data**.
4. Choose **Save to Files** in the share sheet.
5. Select a folder and tap **Save**.
6. Import **location-history.json** in Roamframe.

If your version or locale uses **Personal content**, check that section instead of Location & Privacy.

[Official iOS guide](https://support.google.com/maps/answer/6258979?co=GENIE.Platform%3DiOS&hl=en).

## Computer

Current Timeline cannot be exported from Google Maps on a computer. Export on the phone that recorded the trip. Transfer the JSON using USB, AirDrop, [Google Drive](https://drive.google.com/), or [iCloud Drive](https://www.icloud.com/iclouddrive/), then download it to the computer and import it in Roamframe. The chosen transfer provider receives the file.

[Official desktop explanation](https://support.google.com/maps/answer/6258979?co=GENIE.Platform%3DDesktop&hl=en).

## GPX files from Komoot, Strava, Garmin, OsmAnd and others

Roamframe also reads GPX, the common format for recorded tracks. Choose `.gpx` files in the same import dialog, on their own or together with Timeline JSON.

- **Komoot:** open the completed tour on the website and download it as GPX.
- **Strava:** open your activity on the website and choose **⋯ → Export GPX**.
- **Garmin Connect:** open the activity on the website and choose the gear symbol → **Export to GPX**.
- **OsmAnd:** **My Places → Tracks**, then share or export the track.

Menu names can change. FIT, TCX and KML files cannot be read: export the same recording as GPX.

How a GPX file becomes a journey:

- GPX stores times in UTC. Days and arrival times follow the **time zone of the device** you import on, with its summer time at that date. After a journey in another time zone, an evening can therefore fall on the next day; arrival times stay editable.
- The activity type or, where the speed agrees, the track's name decides how you travelled: on foot, by bicycle, by boat and so on. Without either, only walking and flying are recognised by speed. Everything else is drawn as your car.
- A pause of ten minutes or more within about 120 metres becomes a stop. Named waypoints become stops where the track passes within about 150 metres; up to eight a day are selected for the film. Waypoints elsewhere are left out.
- Dense recordings are thinned out. The track keeps its shape within five metres and a point at least every minute.
- Where a track and Timeline cover the same minutes, the more precise track replaces Timeline's samples.
- A **planned route** has no recording times. It is placed on one day, that of the file or today, with evenly spaced times from nine in the morning at a usual pace. The dialog says so. If a file holds both a recording and a plan, only the recording is used.

## Edit and make your film

Select one or several files, or drag them to the desktop import box. The import batch is limited to 50 MiB. Dates are detected automatically and duplicate records are removed. Stop names may be unavailable; neutral names can be edited.

The next step shows a calendar of the file. In a longer history, **Trips found** above it lists journeys with at least one night away from where you usually are, newest first, with their dates, length and distance, and a town they led to. Choose one to select its days in the calendar; **Show all** opens the whole list, with unusual day trips at its end. A trip that ended within the last two weeks of the file is selected to begin with. The list is worked out in the browser's memory each time and never stored. It is a suggestion: regular stays at a second place are left out, and a short or patchy file may show none.

Or choose the first and last day of your trip yourself, then **Continue**. Only days with records can be chosen; days without any are greyed out. The higher a day is filled, the more was recorded on it, by distance and visits compared with the busiest days; select or hover over a day to see its distance, visits and travel modes. The arrows and the month list skip months without records, and **Select this month** or **Select all days** set the range in one step. Only the chosen days become part of the journey. If a journey is already open, leave “Merge” enabled to add the chosen days to it, or turn it off to replace it.

In the editor, **First day** and **Last day** in the Journey panel open the same calendar, with its trips if the journey has several, to narrow the film’s range further; both days are included, and the other days stay in the journey. Review each day, include/exclude it, and change its chapter title/caption. Automatic selection keeps daily endpoints and visits lasting at least 30 minutes by default. Change the threshold or override individual stops. Skipping a stop only removes its marker; the route retains the exported trace. Arrival times and marker coordinates are editable. Undo reverses recent edits; resetting a stop to its import/open values is available during the current edit session.

Choose the vehicle, paint, map style, aspect ratio, total length, resolution, frame rate, labels, captions, units, and brief opening/closing camera moves. The default car is the BMW M3 Touring in Isle of Man Green, with a long estate roof and rear load compartment; Porsche 911 and Land Rover Defender are also available. The opening zoom keeps the departure centred for about 0.65 seconds. The camera now allows visible car movement across the frame while smoothed turning reduces street-by-street shaking. The car becomes smaller in wide views. Its coordinates and red travelled trail still follow the actual imported trace.

Use **Close-up zoom** in the Film panel to choose how close the opening and selected-stop views get. The slider offers levels **9–16**, in half-steps, and defaults to **City / 11.5**. Move it to pause at the first included day's last selected stop and see the result immediately in the main preview and small live detail view. **Preview at a stop** returns to that example without changing the zoom. Undo reverses the most recent slider gesture. Wider travel views still show the journey between stops. Included days share the available chapter time after opening/closing moves. Preview and export are silent; old music settings in backups never add audio.

For a clip between other Instagram Story photos or videos, use the default look **Quick insert: 8 seconds, portrait 9:16, 1080 × 1920, 30 fps, no audio**. The other looks at the top of the Film panel suit films that stand alone; each can be undone in one step. Use 6, 10, or 15 seconds if that fits the surrounding Story better; longer durations remain available. Keep place labels/captions concise or turn them off. The film omits technical status text such as “imported track”. The default Clean road atlas has no provider text, including in the overview; clean satellite also has no EOX/OSM footer. Other map sources retain their required credits. This is Roamframe’s full-HD vertical preset, not a promise about every Instagram upload path. Let the map load, press **Make my film**, and keep the tab in the foreground. MP4 rendering waits for map resources between frames and may take longer than the selected film duration; the finished video retains the selected timing. Cancellation remains available. MP4 uses H.264 without an audio track. The WebM compatibility export records in real time and its frame rate depends on the device. If the result is WebM, use an MP4-capable browser or convert it before uploading to Instagram. The file's real extension and MIME type are used; renaming a file does not convert it. Use 720p and shorter films if the device cannot sustain 1080p. Choose 60 fps under **Target frame rate** for smoother pans; it takes about twice as long to render and uses a higher bitrate.

In Instagram, look for **Media quality → Upload at highest quality** where available, and review the result before posting. Menu names can change, and Instagram may recompress an upload. Keep essential labels inside the film’s interior and inspect the actual Story preview for interface overlap or cropping; device and placement layouts vary. Check [Instagram’s official Reel size and aspect-ratio guide](https://help.instagram.com/1038071743007909) and [Meta’s Instagram Stories video guidance](https://www.facebook.com/business/ads-guide/video/instagram-story) for current platform guidance; those pages may require login.

Download an editable JSON backup before leaving and restore it through the import dialog to resume later. The open edit stays in memory with best-effort recovery in this tab's sessionStorage. Large journeys or restricted storage may remain only in memory; the editor reports this. Closing the tab usually ends its session, but browser restore may preserve it. Use **Clear session** before leaving a shared device. Downloaded files remain separate. There is no account, cloud save or journey upload.

### Titles and text

**Titles & text** in the Film panel sets everything written into the film in one of three text styles. **Opening title** shows a title before the drive and adds its seconds to the film; without a text of your own it uses the journey's title, or the month or season when that title is missing or would give a later stop away. **Day cards** announce each day with its date, number or title, **Chapter text** shows the titles and captions of your days, and **Date & distance counter** shows how far you have come. All of them are off by default, stay clear of Instagram's own controls, and only shade the map right behind the words.

### Closing recap

**Trip stats at the end** works with **Closing zoom & recap**. The camera fits the entire included route between a departure-to-destination heading and the trip statistics. Source calendar dates, a prominent estimated distance and smaller day/place/night counts create a clean closing frame for a phone-sized Story. Soft edge fades replace a large rectangular stats panel, and the map is quieter so the route is easier to read. The recap does not invent hotel bookings, country counts or driving time. Turn it off to keep a simple closing zoom. The original GPS trace is preserved, and so is the selected film length unless you add **Extra recap time**.

## The map and your route

The default **Clean road atlas** uses bundled public-domain Natural Earth data. No map-provider text is drawn into the video, including the final overview. The 1:10 million regional atlas includes primary roads, land, urban areas, waterways and place names, but omits many small streets; extra zoom cannot add source detail. It does not change your recorded GPS trace. The optional Classic/Soft/Night road styles use OpenFreeMap/OpenStreetMap with required visible credit. Existing backups retain their source; select **Clean road atlas** to make an older journey's background credit-free.

**Satellite · clean (2000 / 30 m)** uses public-domain NASA/USGS Landsat GWELD imagery from the 2000 epoch: older, less detailed imagery with no terrestrial coverage in Antarctica, but no EOX/OSM footer in the image. **Satellite · detailed (2016 / 10 m, credit required)** preserves EOX's 2016 Copernicus/Sentinel source and required visible attribution. Neither is current photography; extra zoom cannot add finer detail. See [asset notes](ASSETS.md) for official sources and terms.

Map preview and export need WebGL. The clean atlas loads fixed public worldwide data and fonts from this installation without external geographic tile requests. Other styles require network access to OpenFreeMap, NASA GIBS or EOX; requests reveal viewed areas and ordinary connection metadata to the selected provider. Roamframe does not upload your Timeline JSON, stop names or captions as a route file.

Custom stop names sit close beside their real geographical markers, with short connectors where useful. They are no longer raised far above a marker, which could make a city appear to be in a different country. Their backgrounds are transparent. A label leaves the frame instead of being dragged along an edge or switching sides. During the drive, road-view names fade as native city labels become available; satellite labels remain because the imagery has no city names.

The moving car follows imported samples independently of the chosen background. Walks appear dotted and flights as dashed arcs. Long driving stretches without GPS samples appear as dashed straight lines; the opt-in **Journey → Fill gaps along roads** action can replace them with a likely road route after a confirmation, sending only the start and end of each gap to the router named in the dialog. The result is a plausible road, not the road actually travelled. Skipping a story stop preserves the route. The synthetic demo is an invented itinerary.

The default **Clean road atlas** and clean satellite source need no on-video map-provider footer. Alternative OpenFreeMap road styles show required OpenMapTiles/OpenStreetMap attribution near the map during the readable closing recap, with an upper fallback if that ending is disabled or too short. Detailed EOX satellite retains its required footer. After generating a film, use **Download source acknowledgments (.txt)** for notes tied to that export. Selecting a clean source changes the map data rather than hiding another source's required notice. [Natural Earth public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/), [OpenFreeMap guidance](https://openfreemap.org/), [EOX FAQ](https://cloudless.eox.at/documentation/faq).

## Installation and file sharing

Chrome/Android: browser menu → Install app. Compatible installed Android/Chromium apps may receive JSON and GPX files via Share/Open with. A temporary local IndexedDB queue transfers the file to the editor and deletes it on consumption; files older than one hour are discarded on the next access. Expiry is not a background timer. Keep using the picker if the share target is unavailable.

iPhone/iPad: Safari → Share → Add to Home Screen. Receiving files via PWA share_target is not supported on iPhone. Select the file normally. Installation does not automate Google's export. Roamframe does not promise background GPS recording.

In the clean road atlas and satellite views, **Country borders, names & flags** adds subtle geographic context behind the journey (on the clean atlas, names and flags only, as it draws its own borders). **Keep overnight places on the map** leaves the towns where you spent a night labelled once the car has reached them. It fades at close zoom. Country labels/flags are omitted when they would collide with route lines, city names, the car or the recap, so a small or crowded country may have no label. These local Natural Earth outlines are generalized overview aids rather than authoritative legal/navigation borders. Flags are supplied by one bundled atlas; there are no per-country network requests. **Titles & text → Language in the film** switches the names, and all other words the app writes into the film, between English, German and Brazilian Portuguese.

## Troubleshooting

- Use the phone that recorded the trip and correct Google account. Timeline must have been enabled at that time. Enabling it afterward does not recreate missing trips.
- Update Google Maps if menus are missing. Follow the official device links above; menus can change.
- Import JSON or GPX, not a screenshot, PDF, or encrypted Google backup.
- Extract old Google Takeout ZIPs first. Legacy Semantic Location History monthly files and raw E7 history are supported. Takeout is a legacy alternative, not a dependable current on-device export path.
- Invalid records produce warnings; informational messages do not imply records were skipped.
- The route connects recorded samples and can bridge gaps. Distances are estimates; a visible road map does not prove which road was travelled when GPS points are missing.
- If the map is blank, check your connection and browser WebGL support, and allow resources from the selected provider to load. The app does not cache a private offline map area. Satellite imagery is historical and has limited source detail. The clean atlas is generalized; use a detailed, credited road style when you need small-street labels.
- If Instagram refuses a WebM export, generate MP4 in a browser that supports it or convert the file before uploading.
- Session recovery is not permanent storage. Download a JSON backup if you want to return later. Clear session removes the current tab's edit and pending local shares.

The in-app guide at `/guide.html` includes original labelled menu illustrations and real application screenshots. Use its **Print / Save as PDF** button for a printable document. Instructions verified against the linked official Google Android, iOS, and computer documentation on **30 October 2026**. The current official Android path starts in the phone's Settings app; the iOS path starts in Google Maps. Google's computer page confirms that current device-based Timeline is unavailable in computer Maps.
