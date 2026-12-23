/** German interface texts. The key is the English source text; see i18n.js for
 * placeholders and inline markup, and run `node scripts/check-translations.mjs`
 * after every change.
 *
 * Tone: informal "du", warm and brief, no exclamation marks. Labels are nouns
 * or infinitives. Quotation marks „…“, a space before units and %, "…" as one
 * character. No em dashes: use a full stop, a comma or a colon.
 *
 * Glossary
 *   journey            Reise                 trip stats      Reisedaten
 *   stop               Halt, Halte           story stop      Halt im Film
 *   day                Tag                   chapter         Kapitel
 *   film, clip, Story  Film, Clip, Story     look            Look
 *   opening            Auftakt               ending          Schluss
 *   recap              Rückblick             close-up        Nahaufnahme
 *   preview            Vorschau              caption         Bildtext
 *   Garage             Garage                vehicle         Fahrzeug
 *   route, trace       Route, Aufzeichnung   trail           gefahrene Strecke
 *   recording gap      Aufzeichnungslücke    marker          Markierung
 *   pace, timing       Tempo, Timing         pause           Pause
 *   (map) credit       Quellenangabe         source notes    Quellenhinweise
 *   road atlas         Straßenatlas          satellite       Satellit
 *   backup             Sicherung             download        herunterladen
 *   Timeline           Zeitachse (Google's own German name)
 *   field guide        Anleitung             session         Sitzung
 *   default            Standard              setting         Einstellung
 *
 * Fixed texts stay as they are in every language: licence names (ODbL,
 * CC BY 4.0), credits that a provider prescribes, and product names. */
export default {
  // Page, header and footer
  "Turn your travel history into a little road movie. Private, editable, and self-hosted.":
    "Mach aus deinem Reiseverlauf ein kleines Roadmovie. Privat, bearbeitbar und selbst gehostet.",
  "Roamframe — Every journey, a story": "Roamframe: Jede Reise eine Geschichte",
  "Roamframe home": "Roamframe-Startseite",
  "Main navigation": "Hauptnavigation",
  "Private browser session": "Private Browsersitzung",
  "Field guide": "Anleitung",
  Privacy: "Datenschutz",
  "Privacy & legal": "Datenschutz & Rechtliches",
  "Getting started": "Erste Schritte",
  "Source code": "Quellcode",
  "Install app": "App installieren",
  "Roamframe · open source, runs in your browser":
    "Roamframe · Open Source, läuft in deinem Browser",
  "Your miles · your memories": "Deine Kilometer · deine Erinnerungen",
  "A journey worth <1>replaying.</1>":
    "Eine Reise, die sich <1>noch einmal</1> lohnt.",
  "Turn a Google Maps Timeline export into a short road-map film for your Story. Everything happens in this browser tab.":
    "Mach aus deiner Google-Maps-Zeitachse einen kurzen Kartenfilm für deine Story. Alles passiert in diesem Browser-Tab.",
  "Watch the example": "Beispiel ansehen",
  "Import Timeline": "Zeitachse importieren",

  // Project bar, preview and playback
  "Journey film editor": "Editor für deinen Reisefilm",
  "READY WHEN YOU ARE": "BEREIT, WENN DU ES BIST",
  "DEMO · FICTIONAL SAMPLE ROUTE": "DEMO · ERFUNDENE BEISPIELROUTE",
  "THIS TAB · DOWNLOAD TO KEEP": "NUR IN DIESEM TAB · SICHERN LOHNT SICH",
  "Journey title": "Titel der Reise",
  "Your next great story": "Deine nächste große Geschichte",
  "Untitled journey": "Reise ohne Titel",
  "Undo latest edit": "Letzte Änderung rückgängig machen",
  "Download journey": "Reise sichern",
  "Animated map film preview": "Vorschau des animierten Kartenfilms",
  "Every route deserves<1/>a little film.":
    "Jede Route verdient<1/>einen kleinen Film.",
  "Import your Timeline to draw your own route, or try a short demo journey first.":
    "Importiere deine Zeitachse und sieh deine eigene Route, oder probiere erst eine kurze Demo-Reise aus.",
  "Explore a demo journey": "Demo-Reise ansehen",
  "Expand preview": "Vorschau vergrößern",
  "Close expanded preview": "Vergrößerte Vorschau schließen",
  "Loading map…": "Karte wird geladen…",
  "Retry map": "Karte neu laden",
  "Play preview": "Vorschau abspielen",
  "Pause preview": "Vorschau anhalten",
  "Seek film preview": "Stelle im Film wählen",
  "0 days": "0 Tage",
  "0 story stops": "0 Halte im Film",
  "0 km · estimate": "0 km · geschätzt",
  "{n} day": "{n} Tag",
  "{n} days": "{n} Tage",
  "{n} story stop": "{n} Halt im Film",
  "{n} story stops": "{n} Halte im Film",
  "{distance} {units} · estimate": "{distance} {units} · geschätzt",
  "Instagram Story": "Instagram-Story",
  "9:16 · 1080 × 1920 · 30 fps default": "9:16 · 1080 × 1920 · 30 fps Standard",
  "{width} × {height} · {fps} fps · 9:16 vertical":
    "{width} × {height} · {fps} fps · 9:16 Hochformat",
  "{width} × {height} · {fps} fps · custom frame":
    "{width} × {height} · {fps} fps · eigenes Format",

  // Map status
  "Satellite ready · {provider} · {year}":
    "Satellitenkarte bereit · {provider} · {year}",
  "Clean road atlas ready · public-domain regional map":
    "Klarer Straßenatlas bereit · gemeinfreie Regionalkarte",
  "Road map ready · OpenFreeMap / OpenStreetMap":
    "Straßenkarte bereit · OpenFreeMap / OpenStreetMap",
  "Loading the map…": "Karte wird geladen…",
  "Loading the selected map style…": "Gewählter Kartenstil wird geladen…",
  "Loading map detail…": "Kartendetails werden geladen…",
  "Loading country context…": "Länderdaten werden geladen…",
  "Getting the road ready…": "Die Straße wird vorbereitet…",
  "The map needs another try.": "Die Karte braucht noch einen Versuch.",
  "Include a day to preview.": "Nimm einen Tag in den Film auf.",
  "Maps need WebGL 2. Try a current Chrome, Edge, or Safari browser.":
    "Karten brauchen WebGL 2. Nutze einen aktuellen Browser wie Chrome, Edge oder Safari.",
  "The map service could not load. Check your connection, then retry the map.":
    "Der Kartendienst ist nicht erreichbar. Prüfe deine Verbindung und lade die Karte neu.",
  "The browser lost its map graphics context. Retry the map or use 720p.":
    "Der Browser hat die Grafik der Karte verloren. Lade die Karte neu oder nutze 720p.",
  "Map loading failed. Retry when your connection is available.":
    "Die Karte konnte nicht geladen werden. Versuch es noch einmal, sobald du wieder verbunden bist.",
  "Map loading timed out. Check your connection and retry; a complete map is required for export.":
    "Das Laden der Karte hat zu lange gedauert. Prüfe deine Verbindung und versuch es noch einmal. Für den Export muss die Karte vollständig sein.",
  "Enable export snapshots before loading the map.":
    "Export-Aufnahmen müssen vor dem Laden der Karte aktiviert werden.",
  "Country context could not load. Retry the map.":
    "Die Länderdaten konnten nicht geladen werden. Lade die Karte neu.",
  "Country context is too large.": "Die Länderdaten sind zu groß.",
  "The public country context data is invalid.":
    "Die öffentlichen Länderdaten sind ungültig.",
  "The public country context data is too large.":
    "Die öffentlichen Länderdaten sind zu groß.",
  "A public country ring is not closed.":
    "Eine Ländergrenze in den öffentlichen Daten ist nicht geschlossen.",
  "A country label has no valid geographic anchor.":
    "Ein Ländername hat keine gültige Position.",
  "The public country flags are invalid.":
    "Die öffentlichen Länderflaggen sind ungültig.",
  "A country references an unavailable flag.":
    "Für ein Land fehlt die passende Flagge.",
  "Country flag atlas dimensions are invalid.":
    "Die Bildgröße der Länderflaggen ist ungültig.",
  "The land outline is unavailable.": "Die Landumrisse sind nicht verfügbar.",
  "The atlas town names are unavailable.":
    "Die Ortsnamen des Atlas sind nicht verfügbar.",
  "Place names are unavailable.": "Ortsnamen sind nicht verfügbar.",
  "Route collision index needs finite viewport dimensions.":
    "Für die Beschriftung fehlt eine gültige Bildgröße.",
  "Route collision padding is invalid.":
    "Der Abstand zwischen Route und Beschriftung ist ungültig.",
  "Route collision cell size is invalid.":
    "Die Rastergröße der Beschriftung ist ungültig.",
  "Country collision rectangle is invalid.":
    "Die Fläche eines Ländernamens ist ungültig.",

  // Chapters and days
  "THE CHAPTERS": "DIE KAPITEL",
  "Your trip, day by day": "Deine Reise, Tag für Tag",
  "Import a journey to begin": "Importiere eine Reise, um loszulegen",
  "Choose a day": "Tag wählen",
  "Good stories start somewhere.": "Jede gute Geschichte fängt irgendwo an.",
  "Your days and stops will appear here after import.":
    "Nach dem Import siehst du hier deine Tage und Halte.",
  "{included} of {n} day in film": "{included} von {n} Tag im Film",
  "{included} of {n} days in film": "{included} von {n} Tagen im Film",
  "Outside selected dates": "Außerhalb des gewählten Zeitraums",
  "Included in your film": "Im Film enthalten",
  "Excluded from your film": "Nicht im Film",
  "{n} route point": "{n} Routenpunkt",
  "{n} route points": "{n} Routenpunkte",
  "Include day": "Tag zeigen",
  "Chapter title": "Kapiteltitel",
  "Chapter caption": "Kapitelbeschreibung",
  "Include {name}": "{name} zeigen",
  "{n} min": "{n} Min.",
  "In film": "Im Film",
  Skipped: "Ausgelassen",
  "Chosen by the major-stop rule": "Nach der Regel für wichtige Halte gewählt",
  Custom: "Eigene Wahl",
  "You chose this stop": "Von dir gewählt",
  "Edit {name}": "{name} bearbeiten",
  "Edit stop": "Halt bearbeiten",
  "No visits detected for this day. Your recorded trace still appears in the film.":
    "Für diesen Tag wurden keine Besuche erkannt. Deine aufgezeichnete Route ist trotzdem im Film.",
  "Add a stop": "Halt hinzufügen",
  "Reset stop selection": "Auswahl zurücksetzen",
  "<1>Your travels stay in this tab.</1> Import, editing and video rendering happen in your browser, with no account or journey uploads. Download a journey backup to keep your edits. Your map provider receives tile requests for the viewed area.":
    "<1>Deine Reisen bleiben in diesem Tab.</1> Import, Bearbeitung und Videoexport laufen in deinem Browser, ohne Konto und ohne Upload deiner Reise. Lade eine Sicherung herunter, um deine Änderungen zu behalten. Der Kartenanbieter erhält Anfragen für den angezeigten Kartenausschnitt.",

  // Names the importer gives to stops without a known place
  "Day start": "Tagesbeginn",
  "Day end": "Tagesende",
  "Stationary GPS cluster": "Längerer Aufenthalt",
  "Stop · {lat}, {lng}": "Halt · {lat}, {lng}",
  "New stop": "Neuer Halt",

  // Journey tab
  "Make it yours": "Dein Film, dein Stil",
  "The finishing touches": "Der letzte Schliff",
  "Editor settings": "Einstellungen des Editors",
  Journey: "Reise",
  Film: "Film",
  Photos: "Fotos",
  Garage: "Garage",
  "Set the scene": "Der Rahmen",
  "Dates in the film": "Zeitraum im Film",
  "First day": "Erster Tag",
  "Last day": "Letzter Tag",
  "Distance units": "Entfernungen",
  Kilometers: "Kilometer",
  Miles: "Meilen",
  "The meaningful moments": "Die Momente, die zählen",
  "Minimum stop duration": "Mindestdauer eines Halts",
  "Every visit": "Jeder Besuch",
  "15 minutes": "15 Minuten",
  "30 minutes": "30 Minuten",
  "1 hour": "1 Stunde",
  "2 hours": "2 Stunden",
  "Keep daily endpoints": "Start und Ende jedes Tages zeigen",
  "Include all stops": "Alle Halte zeigen",
  "Major stops are selected automatically. You can override each stop. Skipping a marker keeps your recorded route intact.":
    "Wichtige Halte werden automatisch gewählt, du kannst jeden einzeln ändern. Auch ohne Markierung bleibt deine aufgezeichnete Route vollständig.",
  "Recording gaps": "Aufzeichnungslücken",
  "Import a journey to check its recording gaps.":
    "Importiere eine Reise, um ihre Aufzeichnungslücken zu prüfen.",
  "Fill gaps along roads": "Lücken über Straßen schließen",
  "Fill {n} gap along roads": "{n} Lücke über Straßen schließen",
  "Fill {n} gaps along roads": "{n} Lücken über Straßen schließen",
  "Remove road fills": "Ergänzte Straßen entfernen",
  "{n} driving gap on included days would be drawn as a dashed straight line ({km} km).":
    "{n} Lücke in den Fahrten der gewählten Tage würde als gestrichelte Gerade gezeichnet ({km} km).",
  "{n} driving gaps on included days would be drawn as dashed straight lines (longest {km} km).":
    "{n} Lücken in den Fahrten der gewählten Tage würden als gestrichelte Geraden gezeichnet (längste: {km} km).",
  "Filling asks {host} for the roads between the two recorded points of each gap.":
    "Zum Schließen wird {host} nach den Straßen zwischen den beiden aufgezeichneten Punkten jeder Lücke gefragt.",
  "Road filling is turned off for this installation.":
    "Das Schließen von Lücken ist in dieser Installation ausgeschaltet.",
  "Recording gaps follow roads. Route data © OpenStreetMap contributors; the film credits it with the closing recap.":
    "Aufzeichnungslücken folgen Straßen. Routendaten © OpenStreetMap-Mitwirkende; der Film nennt die Quelle im Rückblick am Schluss.",
  "No driving gaps on included days. Walks, flights, trains and ferries are never routed by road.":
    "Keine Lücken in den Fahrten der gewählten Tage. Fußwege, Flüge, Züge und Fähren werden nie über Straßen geführt.",
  "Fill gaps along roads?": "Lücken über Straßen schließen?",
  "Roamframe will send {n} coordinate pair, only the start and end of the gap, to {host}.":
    "Roamframe sendet {n} Koordinatenpaar an {host}, nur Anfang und Ende der Lücke.",
  "Roamframe will send {n} coordinate pairs, only the start and end of each gap, to {host}.":
    "Roamframe sendet {n} Koordinatenpaare an {host}, nur Anfang und Ende jeder Lücke.",
  "No times, names or other journey data are sent. The road routes are saved in this journey and its backup, and can be removed again. Route data © OpenStreetMap contributors; the film shows this credit with its closing recap.":
    "Zeiten, Namen und andere Reisedaten werden nicht gesendet. Die Straßenrouten werden in dieser Reise und ihrer Sicherung gespeichert und lassen sich wieder entfernen. Routendaten © OpenStreetMap-Mitwirkende; der Film zeigt diese Quellenangabe im Rückblick am Schluss.",
  "Routing gap {gap} of {total}…": "Lücke {gap} von {total} wird berechnet…",
  "{n} gap now follows roads.": "{n} Lücke folgt jetzt Straßen.",
  "{n} gaps now follow roads.": "{n} Lücken folgen jetzt Straßen.",
  "No gap could be routed.": "Für keine Lücke wurde eine Route gefunden.",
  "{n} gap stays dashed: {reason}.": "{n} Lücke bleibt gestrichelt: {reason}.",
  "{n} gaps stay dashed: {reason}.":
    "{n} Lücken bleiben gestrichelt: {reason}.",
  "no road route found": "keine Straßenroute gefunden",
  "no road near the gap": "keine Straße in der Nähe der Lücke",
  "the road detour is implausible": "der Umweg über Straßen ist unplausibel",
  "the road route is too long for the recorded time":
    "die Straßenroute ist zu lang für die aufgezeichnete Zeit",
  "router answered {status}": "der Routendienst antwortete mit {status}",
  "router unreachable": "der Routendienst ist nicht erreichbar",
  "the gap spans a day without records":
    "in der Lücke liegt ein Tag ohne Aufzeichnung",
  "Road fills removed. The recorded route is unchanged.":
    "Ergänzte Straßen entfernt. Die aufgezeichnete Route ist unverändert.",
  "Clear this browser session": "Browsersitzung löschen",
  "Kept in this tab only. Download a journey backup to keep it.":
    "Nur in diesem Tab gespeichert. Sichere deine Reise, um sie zu behalten.",
  "Kept in this tab only. Download a journey backup to keep it. Browser session restore may retain a tab; Clear session removes its draft.":
    "Nur in diesem Tab gespeichert. Sichere deine Reise, um sie zu behalten. Manche Browser stellen geschlossene Tabs wieder her; „Browsersitzung löschen“ entfernt den Entwurf.",
  "Clear this browser session?": "Browsersitzung löschen?",
  "This removes the journey, its photos and videos, undo history and generated film from this tab. Your own files stay where they are. Download a journey backup first if you want to keep your edits. Downloaded files are yours to keep or delete.":
    "Damit entfernst du die Reise mit ihren Fotos und Videos, alle Schritte zum Rückgängigmachen und den erstellten Film aus diesem Tab. Deine eigenen Dateien bleiben, wo sie sind. Sichere die Reise vorher, wenn du deine Änderungen behalten willst. Heruntergeladene Dateien bleiben bei dir, bis du sie selbst löschst.",
  "This tab’s journey and temporary shared files were cleared.":
    "Die Reise und temporär geteilte Dateien wurden aus diesem Tab gelöscht.",

  // Film tab: map and format
  Map: "Karte",
  "Map style": "Kartenstil",
  "Clean road atlas · no video credit": "Klarer Atlas · ohne Quellenangabe",
  "Detailed road map · credit required": "Detailkarte · mit Quellenangabe",
  "Soft road map · credit required": "Sanfte Karte · mit Quellenangabe",
  "Night road map · credit required": "Nachtkarte · mit Quellenangabe",
  "Satellite · clean (2000 / 30 m)": "Satellit · klar (2000 / 30 m)",
  "Satellite · detailed (2016 / 10 m, credit required)":
    "Satellit · detailliert (2016 / 10 m, mit Quellenangabe)",
  "Satellite imagery is historical; extra zoom cannot add detail.":
    "Die Satellitenbilder sind älter; mehr Zoom bringt keine zusätzlichen Details.",
  "Historic EOX satellite imagery from 2016, about 10 m detail. This source requires its credit to remain visible in the video. Not live photography; extra zoom cannot add detail.":
    "Ältere EOX-Satellitenbilder von 2016 mit rund 10 m Auflösung. Diese Quelle verlangt, dass ihre Quellenangabe im Video sichtbar bleibt. Keine Live-Aufnahmen; mehr Zoom bringt keine zusätzlichen Details.",
  "Public-domain Landsat imagery from the 2000 epoch, about 30 m detail. Older and less detailed than the 2016 source; terrestrial coverage excludes Antarctica. No on-video imagery credit. Source acknowledgments are available with your download. Extra zoom cannot add detail.":
    "Gemeinfreie Landsat-Bilder aus der Zeit um 2000 mit rund 30 m Auflösung. Älter und weniger detailliert als die Quelle von 2016; die Antarktis fehlt. Im Video steht keine Bildquelle. Quellenhinweise bekommst du beim Herunterladen. Mehr Zoom bringt keine zusätzlichen Details.",
  "A public-domain regional atlas with no credits inside your video, including the overview. Fewer small roads and less close-up detail; your imported red GPS trace stays unchanged.":
    "Ein gemeinfreier Regionalatlas ohne Quellenangaben im Video, auch in der Übersicht. Er zeigt weniger kleine Straßen und weniger Details in der Nähe. Deine importierte rote GPS-Route bleibt unverändert.",
  Frame: "Bildformat",
  "Landscape · 16:9": "Querformat · 16:9",
  "Instagram Story · 9:16": "Instagram-Story · 9:16",
  "Square · 1:1": "Quadrat · 1:1",
  "6 seconds · quick transition": "6 Sekunden · schneller Übergang",
  "10 seconds · a little longer": "10 Sekunden · etwas länger",
  "15 seconds · short chapter": "15 Sekunden · kurzes Kapitel",
  "30 seconds · full journey": "30 Sekunden · ganze Reise",
  "60 seconds · extended": "60 Sekunden · ausführlich",
  "90 seconds · extended": "90 Sekunden · ausführlich",
  "Import a journey first.": "Importiere zuerst eine Reise.",

  // Film tab: close-ups and output
  "Close-up zoom": "Zoom der Nahaufnahmen",
  Regional: "Region",
  City: "Stadt",
  Neighbourhood: "Stadtviertel",
  "Street detail": "Straße",
  "Magnified atlas": "Vergrößerter Atlas",
  "Magnified imagery": "Vergrößertes Bild",
  "{view} view, zoom {value}": "Ansicht {view}, Zoomstufe {value}",
  "Move the slider to see a selected stop at this zoom. It sets the opening and stop close-ups.":
    "Bewege den Regler, um einen Halt in dieser Zoomstufe zu sehen. Sie gilt für die Nahaufnahmen am Anfang und an den Halten.",
  "In this film the car passes its places without stopping, so the camera stays further out. Choose a longer film, or a pause under “Pace at stops”, to get this close.":
    "In diesem Film fährt das Auto ohne Halt an den Orten vorbei, deshalb bleibt die Kamera weiter weg. Wähle einen längeren Film oder eine Pause unter „Tempo an den Halten“, um so nah heranzukommen.",
  "Preview at a stop": "An einem Halt ansehen",
  "Live detail from the journey preview": "Ausschnitt aus der Reisevorschau",
  "Live detail from your preview": "Ausschnitt aus deiner Vorschau",
  "Loading live map detail…": "Kartenausschnitt wird geladen…",
  "Map unavailable. Retry the main preview.":
    "Karte nicht verfügbar. Lade die Karte in der Vorschau neu.",
  "{provider} · {year} epoch · {metres} m":
    "{provider} · Stand {year} · {metres} m",
  "Include a story stop to preview a close-up.":
    "Nimm einen Halt in den Film auf, um eine Nahaufnahme zu sehen.",
  Resolution: "Auflösung",
  "720p": "720p",
  "Target frame rate": "Bildrate",
  "24 fps": "24 fps",
  "30 fps": "30 fps",
  "60 fps · smoother, larger file": "60 fps · flüssiger, größere Datei",

  // Film tab: route, labels and countries
  "Route & labels": "Route & Beschriftung",
  "Driven trail color": "Farbe der gefahrenen Strecke",
  "Stop labels": "Halte beschriften",
  "Keep overnight places on the map": "Übernachtungsorte stehen lassen",
  "Keep place names clear of the route": "Ortsnamen neben der Route platzieren",
  "Town names of the atlas": "Städtenamen des Atlas",
  "Above the route, beside it": "Über der Route, daneben gesetzt",
  "Drawn by the map": "Von der Karte gezeichnet",
  "Show stop names": "Namen der Halte zeigen",
  "When the car arrives": "Bei der Ankunft",
  "Ahead of the car": "Schon vorher",
  "Chapter text": "Kapiteltexte",
  "Date & distance counter": "Datum & Streckenzähler",
  Countries: "Länder",
  "Country borders, names & flags": "Ländergrenzen, Namen & Flaggen",
  "Tint countries in their flag colours": "Länder in ihren Flaggenfarben tönen",
  "Country name style": "Stil der Ländernamen",
  "Spaced capitals": "Gesperrte Großbuchstaben",
  "Like place names": "Wie Ortsnamen",
  "Country context fades at close zoom. Names or flags are omitted where they would touch the route or city labels. Available in the clean road atlas and satellite views; the other road maps name countries themselves.":
    "Aus der Nähe werden die Länder ausgeblendet. Namen oder Flaggen entfallen, wo sie die Route oder Städtenamen berühren würden. Verfügbar im klaren Straßenatlas und in den Satellitenansichten; die anderen Straßenkarten beschriften Länder selbst.",

  // Film tab: pace, camera, opening and ending
  "Pace at stops": "Tempo an den Halten",
  "Stop timing": "Timing der Halte",
  Automatic: "Automatisch",
  "Same for every stop": "Gleich für alle Halte",
  "Pause (seconds)": "Pause (Sekunden)",
  "Slow down around it (%)": "Abbremsen (%)",
  "Speed ramp": "Tempoverlauf",
  "Smooth curve": "Sanfte Kurve",
  Linear: "Gleichmäßig",
  Abrupt: "Abrupt",
  "Automatic pauses briefly where the film has time and otherwise drives through. With a pause the car comes to a halt; without one it slows down to the chosen share around the stop. Pauses come out of the film length. Each stop can have its own timing in its editor.":
    "„Automatisch“ macht eine kurze Pause, wo der Film Zeit hat, und fährt sonst durch. Mit Pause bleibt das Auto stehen; ohne Pause bremst es rund um den Halt um den gewählten Anteil ab. Pausen gehen von der Filmlänge ab. Jeder Halt kann beim Bearbeiten ein eigenes Timing bekommen.",
  Camera: "Kamera",
  "Smooth glide": "Gleitend",
  "Close follow": "Dicht dran",
  Opening: "Auftakt",
  "Opening zoom": "Zoom zum Auftakt",
  "Closing zoom & recap": "Schlusszoom & Rückblick",
  "Straight to the drive": "Direkt losfahren",
  "Close-up of the departure first": "Erst eine Nahaufnahme vom Start",
  "Trip stats at the end": "Reisedaten am Schluss",
  "Shows estimated route distance, included days, story stops and overnight stays when recorded. The closing zoom keeps the full route in view.":
    "Zeigt die geschätzte Strecke, die Tage und Halte im Film und, falls aufgezeichnet, die Übernachtungen. Der Schlusszoom behält die ganze Route im Bild.",
  "Enable Closing zoom for the trip recap.":
    "Schalte den Schlusszoom ein, um den Rückblick zu zeigen.",
  "Ending title": "Titel am Schluss",
  "Automatic: departure → destination": "Automatisch: Start → Ziel",
  "Credits & defaults": "Quellenangaben & Standardwerte",
  "Map credits in the film": "Quellenangaben zur Karte im Film",
  "Shown when the map or route data requires a credit. Turning it off limits how you may share the video.":
    "Erscheinen, wenn die Karte oder die Routendaten eine Quellenangabe verlangen. Ohne sie darfst du das Video nur eingeschränkt teilen.",
  "Leave out the map credits?": "Quellenangaben zur Karte weglassen?",
  "This film credits: “{credit}”. The licences of these sources (OpenStreetMap data: ODbL; EOX imagery: CC BY 4.0) require the credit wherever the video is shown to others.":
    "Dieser Film nennt als Quelle: „{credit}“. Die Lizenzen dieser Quellen (OpenStreetMap-Daten: ODbL; EOX-Bilder: CC BY 4.0) verlangen die Quellenangabe überall, wo das Video anderen gezeigt wird.",
  "The current map needs no credit. Turning credits off also leaves out the credit for road-filled gaps and for other map styles you may choose later.":
    "Die aktuelle Karte braucht keine Quellenangabe. Wenn du Quellenangaben ausschaltest, fehlen sie auch für über Straßen geschlossene Lücken und für andere Kartenstile, die du später wählst.",
  "Without the credit, keep the video for private use, for example on your own devices. Do not post it publicly (Instagram, TikTok, YouTube, websites) or use it commercially, unless you name the sources where its viewers will see them, such as in the post text, as far as each provider's attribution guidelines allow.":
    "Nutze das Video ohne Quellenangabe nur privat, zum Beispiel auf deinen eigenen Geräten. Veröffentliche es nicht (Instagram, TikTok, YouTube, Websites) und nutze es nicht kommerziell, es sei denn, du nennst die Quellen dort, wo die Zuschauer sie sehen, etwa im Text des Beitrags, soweit die Vorgaben des jeweiligen Anbieters das erlauben.",
  "This is a summary, not legal advice. You can turn credits back on at any time.":
    "Das ist eine Zusammenfassung, keine Rechtsberatung. Du kannst die Quellenangaben jederzeit wieder einschalten.",
  "Silent export. Add music or narration to your Story in Instagram.":
    "Der Export hat keinen Ton. Musik oder Kommentar fügst du deiner Story in Instagram hinzu.",
  "Reset film settings to defaults": "Filmeinstellungen zurücksetzen",
  "Reset film settings?": "Filmeinstellungen zurücksetzen?",
  "Every film setting returns to its default, for this journey and for new ones. The journey's stops, days and ending title stay as they are.":
    "Alle Filmeinstellungen gehen auf ihre Standardwerte zurück, für diese Reise und für neue. Halte, Tage und der Titel am Schluss bleiben, wie sie sind.",
  "Film settings are remembered in this browser as the defaults for your next journey. They contain no places, dates, routes or titles.":
    "Dieser Browser merkt sich die Filmeinstellungen als Standard für deine nächste Reise. Sie enthalten keine Orte, Daten, Routen oder Titel.",

  // Film tab: looks
  Look: "Look",
  "Look of the film": "Look des Films",
  "Quick insert": "Kurzclip",
  "8 s, silent": "8 s, ohne Ton",
  "Photo story": "Fotostory",
  "Title and pictures": "Mit Titel und Bildern",
  Cinematic: "Kino",
  "Satellite, slow fades": "Satellit, ruhig",
  "Day by day": "Tag für Tag",
  "Day cards, distance": "Tagestitel, Strecke",
  Bold: "Kräftig",
  "Loud type, thick line": "Dicke Schrift und Linie",
  "Night drive": "Nachtfahrt",
  "Dark, credit required": "Dunkel, mit Quelle",
  "A look sets many film settings at once. You can change all of them.":
    "Ein Look stellt viele Filmeinstellungen auf einmal ein. Du kannst sie alle ändern.",
  "“{name}” applied. Undo brings your settings back.":
    "„{name}“ ist eingestellt. Mit „Rückgängig“ bekommst du deine Einstellungen zurück.",
  "Your film uses “{name}”. Every setting can still be changed.":
    "Dein Film nutzt „{name}“. Alle Einstellungen lassen sich weiter ändern.",
  "Your film is a mix of your own. A look replaces these settings.":
    "Dein Film ist eine eigene Mischung. Ein Look ersetzt diese Einstellungen.",
  On: "An",
  Off: "Aus",

  // Film tab: length, titles, opening and ending
  "Format & length": "Format & Länge",
  "Time for the journey": "Zeit für die Reise",
  "8 seconds · quick insert": "8 Sekunden · Kurzclip",
  "Longest film": "Maximale Filmlänge",
  "60 seconds · one Story": "60 Sekunden · eine Story",
  "90 seconds": "90 Sekunden",
  "Included days share the time for the journey. A title, photos and videos add to it, up to the longest film. The time beside the preview counts everything.":
    "Alle Tage im Film teilen sich die Zeit für die Reise. Titel, Fotos und Videos kommen dazu, bis zur maximalen Filmlänge. Die Zeit neben der Vorschau zählt alles mit.",
  "Titles & text": "Titel & Text",
  "Text style": "Schriftstil",
  "Editorial · classic serif": "Magazin · klassisch mit Serifen",
  "Bold · large and heavy": "Plakat · groß und fett",
  "Minimal · small and light": "Schlicht · klein und leicht",
  "Text animation": "Textanimation",
  None: "Keine",
  "Fade in": "Einblenden",
  "Fade in and rise": "Aufsteigen",
  "Language in the film": "Sprache im Film",
  "Opening title": "Titel zum Auftakt",
  "Opening text": "Text zum Auftakt",
  "Automatic: journey title or month": "Automatisch: Reisetitel oder Monat",
  "Opening title stays (seconds)": "Titel bleibt stehen (Sekunden)",
  "The title comes before the drive and makes the film longer. Without a text of your own it shows the journey’s title, or the month when that title would give a destination away.":
    "Der Titel kommt vor der Fahrt und verlängert den Film. Ohne eigenen Text zeigt er den Titel der Reise, oder den Monat, falls der Titel ein Ziel verraten würde.",
  "Day cards": "Tagestitel",
  "Date · Tue 9 June": "Datum · Di., 9. Juni",
  "Number · Day 3": "Nummer · Tag 3",
  "Opening & ending": "Auftakt & Schluss",
  "The film starts": "Der Film beginnt",
  "Right away": "Sofort",
  "From black": "Aus Schwarz",
  "From white": "Aus Weiß",
  "Out of a blur": "Aus der Unschärfe",
  "The film ends": "Der Film endet",
  "Into black": "In Schwarz",
  "Into white": "In Weiß",
  "Into a blur": "In Unschärfe",
  "A soft start and end suit a film that stands alone. Between your own photos and videos, “Right away” cuts cleanly.":
    "Ein weicher Anfang und Schluss passen zu einem Film, der für sich steht. Zwischen eigenen Fotos und Videos gibt „Sofort“ einen sauberen Schnitt.",
  "Recap numbers": "Zahlen im Rückblick",
  "Count up": "Hochzählen",
  "Extra recap time (s)": "Rückblick länger (s)",
  "Distance by plane, train and boat in the recap":
    "Strecke mit Flugzeug, Bahn und Schiff im Rückblick",
  "Camera & close-ups": "Kamera & Nahaufnahmen",
  "Size of names on the map": "Größe der Namen auf der Karte",
  Small: "Klein",
  Medium: "Mittel",
  Large: "Groß",
  "Very large": "Sehr groß",
  "1080p": "1080p",

  // Photos and videos: the panel
  "Add photos & videos": "Fotos & Videos hinzufügen",
  "Each one finds its place on your route by the time and position in its file. Your files stay in this browser and are never uploaded.":
    "Zeit und Position in der Datei verraten, wohin jede Aufnahme auf deiner Route gehört. Deine Dateien bleiben in diesem Browser und werden nie hochgeladen.",
  "Reading your files": "Dateien lesen",
  "Reading {n} of {total}…": "{n} von {total} wird gelesen…",
  "Stop reading": "Lesen abbrechen",
  "Import a journey first. Photos find their place on it.":
    "Importiere zuerst eine Reise. Deine Fotos finden darauf ihren Platz.",
  "Photos and videos": "Fotos und Videos",
  "Your pictures": "Deine Bilder",
  Settings: "Einstellungen",
  "Show what it was like.": "Zeig, wie es war.",
  "Your pictures appear here, sorted by the places of your trip.":
    "Hier erscheinen deine Bilder, sortiert nach den Orten deiner Reise.",
  "Photo {name}": "Foto {name}",
  "Photo of {date}, {name}": "Foto vom {date}, {name}",
  "Video {name}": "Video {name}",
  "Video of {date}, {name}": "Video vom {date}, {name}",
  "{name}, date uncertain": "{name}, Datum unsicher",
  "In the film": "Im Film",
  "Not in the film": "Nicht im Film",
  "Edit: {name}": "Bearbeiten: {name}",
  "{n} of {total} in the film": "{n} von {total} im Film",
  "Use all": "Alle verwenden",
  "Use none": "Keine verwenden",
  "At the opening": "Beim Auftakt",
  "Before the recap": "Vor dem Rückblick",
  Stop: "Halt",
  "On the road": "Unterwegs",
  "Files not in this browser": "Dateien nicht in diesem Browser",
  "Add the same files again and they return to their places.":
    "Füge dieselben Dateien noch einmal hinzu, dann kehren sie an ihren Platz zurück.",
  "Find the files": "Dateien suchen",
  "Outside the film": "Außerhalb des Films",
  "Taken on other dates or away from the route. Tap one to choose a place for it.":
    "An anderen Tagen oder abseits der Route aufgenommen. Tippe auf ein Bild und wähle einen Platz dafür.",
  "Remove these": "Diese entfernen",
  "Without date and place": "Ohne Datum und Ort",
  "Tap one to choose where it appears.":
    "Tippe auf ein Bild und wähle, wo es erscheint.",
  "Show all photos and videos": "Alle Fotos und Videos zeigen",
  "Remove all photos and videos": "Alle Fotos und Videos entfernen",
  "Remove all photos and videos?": "Alle Fotos und Videos entfernen?",
  "They disappear from this film and this browser. The originals on your device stay as they are.":
    "Sie verschwinden aus diesem Film und diesem Browser. Die Originale auf deinem Gerät bleiben, wie sie sind.",
  "Removed. Undo brings it back.":
    "Entfernt. Mit „Rückgängig“ holst du es zurück.",
  "Removed. Undo brings them back.":
    "Entfernt. Mit „Rückgängig“ holst du sie zurück.",

  // Photos and videos: after adding some
  "{n} photo added": "{n} Foto hinzugefügt",
  "{n} photos added": "{n} Fotos hinzugefügt",
  "{n} video added": "{n} Video hinzugefügt",
  "{n} videos added": "{n} Videos hinzugefügt",
  "{n} found its place": "{n} hat seinen Platz gefunden",
  "{n} found their place": "{n} haben ihren Platz gefunden",
  "They appear at {n} stop": "Sie erscheinen an {n} Halt",
  "They appear at {n} stops": "Sie erscheinen an {n} Halten",
  "{n} is left out for now: similar, or enough others there":
    "{n} bleibt vorerst weg: zu ähnlich, oder dort gibt es schon genug",
  "{n} are left out for now: similar, or enough others there":
    "{n} bleiben vorerst weg: zu ähnlich, oder dort gibt es schon genug",
  "{n} is outside your dates or route":
    "{n} liegt außerhalb deines Zeitraums oder deiner Route",
  "{n} are outside your dates or route":
    "{n} liegen außerhalb deines Zeitraums oder deiner Route",
  "{n} has no date or place": "{n} hat weder Datum noch Ort",
  "{n} have no date or place": "{n} haben weder Datum noch Ort",
  "{n} is back in its place": "{n} ist wieder an seinem Platz",
  "{n} are back in their places": "{n} sind wieder an ihrem Platz",
  "{n} was already here": "{n} war schon da",
  "{n} were already here": "{n} waren schon da",
  "{n} is too large to keep: it works until you close or reload this tab":
    "{n} ist zu groß zum Aufbewahren und bleibt nur, bis du diesen Tab schließt oder neu lädst",
  "{n} are too large to keep: they work until you close or reload this tab":
    "{n} sind zu groß zum Aufbewahren und bleiben nur, bis du diesen Tab schließt oder neu lädst",
  "{n} file could not be added": "{n} Datei konnte nicht hinzugefügt werden",
  "{n} files could not be added":
    "{n} Dateien konnten nicht hinzugefügt werden",
  "This browser window cannot keep files, perhaps because it is private. Your pictures work until you close or reload this tab.":
    "Dieses Browserfenster kann keine Dateien aufbewahren, vielleicht weil es privat ist. Deine Bilder bleiben nur, bis du diesen Tab schließt oder neu lädst.",
  "Close this message": "Meldung schließen",

  // Photos and videos: settings
  "What is shown": "Was zu sehen ist",
  Videos: "Videos",
  "Where they appear": "Wo sie erscheinen",
  "At the stop where they were taken": "Am Halt, wo sie entstanden sind",
  "Where they were taken, also on the road":
    "Wo sie entstanden sind, auch unterwegs",
  "All together before the recap": "Alle zusammen vor dem Rückblick",
  "At most at each stop": "Höchstens je Halt",
  "Automatic: {n}": "Standard: {n}",
  "With more than that, the film picks a mix that covers the whole visit. Ones you choose yourself always stay.":
    "Gibt es mehr, wählt der Film eine Mischung aus dem ganzen Aufenthalt. Was du selbst auswählst, bleibt immer drin.",
  Length: "Länge",
  "Make the film longer": "Verlängern den Film",
  "Keep the film's length": "Filmlänge bleibt gleich",
  "Each photo": "Jedes Foto",
  "Each video, at most": "Jedes Video, höchstens",
  "Play the transition again": "Übergang noch einmal abspielen",
  Style: "Stil",
  "Full screen": "Vollbild",
  "Card on the map": "Kärtchen auf der Karte",
  "Instant photo": "Sofortbild",
  Picture: "Bild",
  "Fill the frame": "Formatfüllend",
  "Whole picture": "Ganzes Bild",
  "Movement within a photo": "Bewegung im Foto",
  Still: "Unbewegt",
  "Gentle drift": "Sanfte Bewegung",
  "Livelier drift": "Lebhaftere Bewegung",
  Transitions: "Übergänge",
  Appear: "Erscheinen",
  "From one to the next": "Von einem zum nächsten",
  "Grow out of the place": "Aus dem Ort herauswachsen",
  Fade: "Überblenden",
  Blur: "Unschärfe",
  "Opening circle": "Kreisblende",
  "Slide up": "Von unten einschieben",
  Push: "Schieben",
  Wipe: "Wischen",
  Zoom: "Zoom",
  Cut: "Schnitt",
  Duration: "Dauer",
  "Map and text": "Karte und Text",
  "Stay as it is": "Bleibt stehen",
  "Move closer first": "Fährt erst näher",
  Text: "Text",
  "No text": "Kein Text",
  Place: "Ort",
  Date: "Datum",
  "Place and date": "Ort und Datum",
  "A caption you write for a single photo or video replaces this text.":
    "Ein eigener Bildtext zu einem Foto oder Video ersetzt diesen Text.",
  "Photos are switched off in the settings.":
    "Fotos sind in den Einstellungen ausgeschaltet.",
  "Videos are switched off in the settings.":
    "Videos sind in den Einstellungen ausgeschaltet.",
  "Your pictures ask for about {need}, but the film has {length} in all, so each is shown more briefly. Let them make the film longer, or use fewer.":
    "Deine Bilder brauchen etwa {need}, der ganze Film dauert aber nur {length}. Deshalb ist jedes kürzer zu sehen. Lass sie den Film verlängern oder nimm weniger.",
  "With all these pictures the film would take about {need}. A film can have up to {limit}: use fewer at each stop, or show them more briefly.":
    "Mit all diesen Bildern würde der Film etwa {need} dauern. Möglich sind bis zu {limit}: Nimm weniger je Halt oder zeig sie kürzer.",
  "The film is {length} long. Instagram splits Stories after {limit}.":
    "Der Film dauert {length}. Instagram teilt Storys nach {limit}.",
  "The film is {length} long with {n} picture.":
    "Der Film dauert {length}, mit {n} Bild.",
  "The film is {length} long with {n} pictures.":
    "Der Film dauert {length}, mit {n} Bildern.",

  // Photos and videos: one of them
  Default: "Standard",
  "Previous picture": "Vorheriges Bild",
  "Next picture": "Nächstes Bild",
  "Close without saving": "Schließen, ohne zu speichern",
  "Shown part of the video": "Gezeigter Teil des Videos",
  "Shows {from} to {to} of {all}": "Zeigt {from} bis {to} von {all}",
  "Play the shown part": "Gezeigten Teil abspielen",
  Pause: "Anhalten",
  Photo: "Foto",
  Video: "Video",
  "{date}, date uncertain": "{date}, Datum unsicher",
  "date unknown": "Datum unbekannt",
  "with position": "mit Position",
  Always: "Immer",
  Never: "Nie",
  Where: "Wo",
  "Automatic: {place}": "Automatisch: {place}",
  "Automatic: no place found": "Automatisch: kein Ort gefunden",
  "At a stop": "An einem Halt",
  "At a moment of the journey": "Zu einem Zeitpunkt der Reise",
  "Date and time on the journey": "Datum und Uhrzeit auf der Reise",
  Seconds: "Sekunden",
  Caption: "Bildtext",
  Optional: "Optional",
  Save: "Speichern",
  "Show in film": "Im Film zeigen",
  Remove: "Entfernen",
  "Tap what matters most in the picture: it stays visible.":
    "Tippe auf das Wichtigste im Bild: Es bleibt sichtbar.",
  "The whole picture is shown.": "Das ganze Bild ist zu sehen.",
  "What stays visible: {x} % from the left, {y} % from the top. Move it with the arrow keys.":
    "Das bleibt sichtbar: {x} % von links, {y} % von oben. Mit den Pfeiltasten verschiebst du die Stelle.",
  "In the film at {place}.": "Im Film bei: {place}.",
  "In the film on the road, {date}.": "Im Film unterwegs, {date}.",
  "In the film at the opening.": "Im Film beim Auftakt.",
  "In the film before the recap.": "Im Film vor dem Rückblick.",
  "It stays out of the film.": "Bleibt aus dem Film draußen.",
  "Not in the film at the moment: there are enough others at this place.":
    "Zurzeit nicht im Film: An diesem Ort gibt es schon genug andere.",
  "Not in the film at the moment: it is nearly the same as another one.":
    "Zurzeit nicht im Film: Ein anderes Bild ist fast gleich.",
  "Not on the dates or the route of the film. Choose a place below.":
    "Passt nicht zu den Tagen oder der Route des Films. Wähle unten einen Platz.",
  "The file has no date and no place. Choose a place below.":
    "Die Datei enthält weder Datum noch Ort. Wähle unten einen Platz.",
  "Left out by you": "Von dir weggelassen",
  "Left out: there are enough others at this place":
    "Weggelassen: An diesem Ort gibt es schon genug andere",
  "Left out: nearly the same as another one":
    "Weggelassen: fast gleich wie ein anderes",
  "The file is not in this browser. Add it again.":
    "Die Datei ist nicht in diesem Browser. Füge sie noch einmal hinzu.",
  "Not on the dates or the route of the film. Choose a place.":
    "Passt nicht zu den Tagen oder der Route des Films. Wähle einen Platz.",
  "The file has no date and no place. Choose a place.":
    "Die Datei enthält weder Datum noch Ort. Wähle einen Platz.",

  // Photos and videos: files that do not work
  "A journey can have up to {n} photos and videos.":
    "Eine Reise kann bis zu {n} Fotos und Videos haben.",
  "Not a photo or a video.": "Weder Foto noch Video.",
  "Photos can have up to {size}.": "Fotos dürfen bis zu {size} groß sein.",
  "Videos can have up to {size}.": "Videos dürfen bis zu {size} groß sein.",
  "This browser cannot play the format of this video. Export it as MP4 (H.264) and add that file.":
    "Dieser Browser kann das Format dieses Videos nicht abspielen. Exportiere es als MP4 (H.264) und füge diese Datei hinzu.",
  "This browser cannot show HEIC photos. Export them as JPEG, or open this page in Safari.":
    "Dieser Browser kann keine HEIC-Fotos anzeigen. Exportiere sie als JPEG oder öffne diese Seite in Safari.",
  "This picture cannot be opened. The file may be damaged.":
    "Dieses Bild lässt sich nicht öffnen. Vielleicht ist die Datei beschädigt.",
  "The file is not in this browser.": "Die Datei ist nicht in diesem Browser.",
  "Empty picture.": "Das Bild ist leer.",
  "There is no picture.": "Es gibt kein Bild.",
  "No frame at this time.": "Kein Einzelbild an dieser Stelle.",
  "The video has no picture at this time.":
    "Das Video hat an dieser Stelle kein Bild.",
  "The video does not respond.": "Das Video reagiert nicht.",
  "The video cannot be played.": "Das Video lässt sich nicht abspielen.",
  "Outside the file.": "Stelle außerhalb der Datei.",
  "No room": "Kein Speicherplatz",
  "The database gave up.": "Die Datenbank hat abgebrochen.",
  "The database is in use.": "Die Datenbank wird gerade benutzt.",
  "WebGL 2 is unavailable.": "WebGL 2 ist nicht verfügbar.",
  "The colour conversion could not be prepared.":
    "Die Farbumwandlung konnte nicht vorbereitet werden.",
  "The browser lost its graphics context.":
    "Der Browser hat seinen Grafikkontext verloren.",
  "“{name}” could not be read, so the film was not finished. Leave it out of the film or add the file again.":
    "„{name}“ ließ sich nicht lesen, deshalb wurde der Film nicht fertig. Lass die Aufnahme weg oder füge die Datei noch einmal hinzu.",
  "A photo or video": "Ein Foto oder Video",

  // Garage: cars
  Everyday: "Alltag",
  "Small hatchback": "Kleinwagen",
  "Saloon car": "Limousine",
  "Family SUV": "Familien-SUV",
  "Electric crossover": "Elektro-Crossover",
  "Sporty & classic": "Sportlich & klassisch",
  Convertible: "Cabrio",
  "Classic car": "Oldtimer",
  Adventure: "Abenteuer",
  "Pick-up": "Pick-up",
  "Camper van": "Campingbus",
  Motorhome: "Wohnmobil",
  "Vehicle pictures": "Fahrzeugbilder",
  "Full-length estate roof and rails, rear cargo quarter windows, upright hatch, M twin-kidney nose and four exhaust outlets.":
    "Langes Kombidach mit Reling, Seitenfenster am Laderaum, steile Heckklappe, M-Doppelniere und vier Auspuffrohre.",
  "Rounded 911 nose, oval headlights, short coupé cabin and a wide rear engine deck.":
    "Runde 911-Front, ovale Scheinwerfer, kurze Coupé-Kabine und breites Heck mit Motordeckel.",
  "Upright squared body, contrast roof, round front lamps and rear-mounted spare wheel.":
    "Hohe, kantige Karosserie, Dach in Kontrastfarbe, runde Scheinwerfer und Ersatzrad am Heck.",
  "Short and round, with a contrasting roof and big friendly headlights.":
    "Kurz und rund, mit Dach in Kontrastfarbe und großen, freundlichen Scheinwerfern.",
  "Long bonnet, separate boot and slim chrome lines around the windows.":
    "Lange Motorhaube, abgesetzter Kofferraum und schmale Chromleisten um die Fenster.",
  "Tall family car with dark cladding, silver rails and a holiday roof box.":
    "Hohes Familienauto mit dunkler Verkleidung, silberner Reling und Dachbox für den Urlaub.",
  "One smooth shape with a full glass roof, closed wheels and light bars front and rear.":
    "Glatt aus einem Guss, mit Glasdach, geschlossenen Felgen und Lichtleisten vorn und hinten.",
  "Roof down, tan leather seats and the folded hood behind them.":
    "Offenes Dach, hellbraune Ledersitze und dahinter das gefaltete Verdeck.",
  "Sixties curves, chrome bumpers, whitewall tyres and a suitcase on the rack.":
    "Rundungen der Sechziger, Chromstoßstangen, Weißwandreifen und ein Koffer auf dem Gepäckträger.",
  "Double cab with roof lamps in front of a long open bed.":
    "Doppelkabine mit Dachlampen vor einer langen, offenen Ladefläche.",
  "Raised pop-top, surfboard, solar panel and a rolled-up awning.":
    "Aufgestelltes Dach, Surfbrett, Solarmodul und eine eingerollte Markise.",
  "Long white living box with skylights, solar panels and air conditioning.":
    "Langer weißer Wohnaufbau mit Dachfenstern, Solarmodulen und Klimaanlage.",

  // Garage: other vehicles
  "My car": "Mein Auto",
  Motorcycle: "Motorrad",
  Coach: "Reisebus",
  Bicycle: "Fahrrad",
  Walker: "Wanderer",
  "Regional train": "Regionalzug",
  "High-speed train": "Schnellzug",
  Tram: "Straßenbahn",
  Ferry: "Fähre",
  "Sailing boat": "Segelboot",
  Airliner: "Flugzeug",
  "Propeller plane": "Kleinflugzeug",
  "Motorcycle with its rider, seen from above.":
    "Motorrad mit Fahrer, von oben gesehen.",
  "Touring coach with a panoramic screen and forward mirrors.":
    "Reisebus mit Panoramascheibe und weit vorn sitzenden Spiegeln.",
  "A cyclist on a round badge that always stays upright.":
    "Ein Radfahrer auf einem runden Schild, das immer aufrecht bleibt.",
  "A hiker with backpack and pole on a round badge that always stays upright.":
    "Ein Wanderer mit Rucksack und Stock auf einem runden Schild, das immer aufrecht bleibt.",
  "Two short carriages with a driver's cab at both ends.":
    "Zwei kurze Wagen mit Führerstand an beiden Enden.",
  "Sleek carriages with bullet noses, a smooth pale roof and speed stripes.":
    "Schnittige Wagen mit spitzer Nase, glattem hellem Dach und Zierstreifen.",
  "Three short modules with panoramic glass at both ends.":
    "Drei kurze Wagenteile mit Panoramascheiben an beiden Enden.",
  "Car ferry with an open vehicle deck, lifeboats and a coloured funnel.":
    "Autofähre mit offenem Fahrzeugdeck, Rettungsbooten und farbigem Schornstein.",
  "Yacht heeling under full sail, with a coloured band in the mainsail.":
    "Yacht in Schräglage unter vollen Segeln, mit farbigem Streifen im Großsegel.",
  "Twin-engined airliner with broad coloured wings and a light body.":
    "Zweistrahliges Verkehrsflugzeug mit breiten, farbigen Flügeln und hellem Rumpf.",
  "Small high-winged touring aeroplane with a turning propeller.":
    "Kleines Reiseflugzeug mit hohen Flügeln und drehendem Propeller.",

  // Garage: along the way
  Cars: "Autos",
  "Two wheels": "Zweiräder",
  "Public transport": "Bus & Bahn",
  "On the water": "Auf dem Wasser",
  "In the air": "In der Luft",
  "On foot": "Zu Fuß",
  "Along the way": "Auf der Reise",
  "Use what the recording says": "Der Aufzeichnung folgen",
  "Trains, ferries, flights, walks and rides get their own vehicle. Without it, your car makes the whole journey. Single legs can be changed under each day.":
    "Züge, Fähren, Flüge, Fußwege und Radfahrten bekommen ihr eigenes Fahrzeug. Sonst fährt dein Auto die ganze Reise. Einzelne Abschnitte änderst du beim jeweiligen Tag.",
  "Other ways to travel": "Andere Verkehrsmittel",
  Walks: "Fußwege",
  "Bicycle rides": "Radfahrten",
  "Motorcycle rides": "Motorradfahrten",
  "Bus rides": "Busfahrten",
  "Train rides": "Zugfahrten",
  "Tram rides": "Tramfahrten",
  "Ferries & boats": "Fähren & Boote",
  Flights: "Flüge",
  "Vehicle size": "Fahrzeuggröße",
  Smaller: "Kleiner",
  Larger: "Größer",
  "{n} %": "{n} %",
  "Applies to every vehicle. Trains, ferries and aircraft stay larger than the car.":
    "Gilt für alle Fahrzeuge. Züge, Fähren und Flugzeuge bleiben größer als das Auto.",
  "Changing vehicles": "Fahrzeugwechsel",
  "One grows out of the other": "Eins wächst aus dem anderen",
  Crossfade: "Ineinander überblenden",
  Instantly: "Ohne Übergang",
  "Flight path": "Flugbahn",
  "Curved arc": "Bogen",
  "Straight line": "Gerade Linie",
  "As recorded": "Wie aufgezeichnet",
  "Curve of the arc": "Krümmung des Bogens",
  Straight: "Gerade",
  "Wide arc": "Weiter Bogen",
  "How far a flight bends away from the direct line.":
    "Wie weit ein Flug von der direkten Linie abweicht.",
  "Aircraft lifts off the map": "Flugzeug hebt von der Karte ab",
  "It grows a little in the air and casts a soft shadow.":
    "Es wird in der Luft etwas größer und wirft einen weichen Schatten.",
  "Route line": "Routenlinie",
  "Line width": "Linienstärke",
  Fine: "Fein",
  "Roads are a solid line, walks are dotted, railways have sleepers, and ferries and flights are dashed.":
    "Straßen sind durchgezogen, Fußwege gepunktet, Bahnstrecken haben Schwellen, Fähren und Flüge sind gestrichelt.",

  // Journey tab: the legs of a day
  "How you travelled": "So warst du unterwegs",
  "Read from your recording. Correct a vehicle or its line where it is wrong; the recording itself stays as it is.":
    "Aus deiner Aufzeichnung gelesen. Wenn ein Fahrzeug oder seine Linie nicht stimmt, korrigiere es hier. Die Aufzeichnung selbst bleibt unverändert.",
  "Your car makes the whole journey, because “Use what the recording says” is off in the garage. A vehicle chosen here still appears.":
    "Dein Auto fährt die ganze Reise, weil „Der Aufzeichnung folgen“ in der Garage aus ist. Ein hier gewähltes Fahrzeug erscheint trotzdem.",
  "Around {place}": "Rund um {place}",
  "{from} to {to}": "{from} bis {to}",
  "From {place}": "Ab {place}",
  "To {place}": "Bis {place}",
  "On the way to {place}": "Unterwegs nach {place}",
  "On the way": "Unterwegs",
  "{date}, {time}": "{date}, {time}",
  "{start} – {end}": "{start} – {end}",
  "{span} · {km} km": "{span} · {km} km",
  "Automatic ({vehicle})": "Automatisch ({vehicle})",
  "Show in the preview": "In der Vorschau zeigen",
  "Line, or a change on the way": "Linie oder Wechsel unterwegs",
  "Line on the map": "Linie auf der Karte",
  "Change vehicle on the way": "Unterwegs das Fahrzeug wechseln",
  At: "Um",
  "New vehicle": "Neues Fahrzeug",
  "Change here": "Hier wechseln",
  "Choose a time between {start} and {end}.":
    "Wähle eine Zeit zwischen {start} und {end}.",
  "Use the recording for this leg": "Abschnitt wie aufgezeichnet",
  "Use the recording for the whole day": "Ganzer Tag wie aufgezeichnet",

  // Garage
  "Photos & videos": "Fotos & Videos",
  "Your road companion": "Dein Reisegefährt",
  "Selected vehicle detail": "Gewähltes Fahrzeug im Detail",
  Vehicle: "Fahrzeug",
  "BMW M3 Touring": "BMW M3 Touring",
  "Porsche 911": "Porsche 911",
  "Land Rover Defender": "Land Rover Defender",
  "Original detailed vehicle illustrations. No affiliation with vehicle manufacturers.":
    "Eigene, detaillierte Fahrzeugzeichnungen. Keine Verbindung zu den Fahrzeugherstellern.",
  Steering: "Lenkung",
  "Towards the next stop": "Richtung nächster Halt",
  "Every bend": "Jede Kurve",
  "Where the car points: from the general direction of the next stop to every bend of the road. The car always faces forward along its route.":
    "Wohin das Auto zeigt: von der groben Richtung zum nächsten Halt bis zu jeder Kurve der Straße. Es fährt immer vorwärts auf seiner Route.",
  "Named paint": "Lackfarbe",
  "Isle of Man Green": "Isle of Man Grün",
  "Sage Green": "Salbeigrün",
  "Sahara Sand": "Saharasand",
  "Sunset Red": "Abendrot",
  "Glacier Blue": "Gletscherblau",
  "Alpine White": "Alpinweiß",
  "Custom paint": "Eigene Farbe",
  "Paint color": "Farbton",

  // Export
  "Make my clips": "Clips erstellen",
  "Quality and clips": "Qualität und Clips",
  "1080 × 1920 · 30 fps": "1080 × 1920 · 30 fps",
  Quality: "Qualität",
  High: "Hoch",
  "Smaller file": "Kleinere Datei",
  "Save as": "Speichern als",
  "One film": "Ein Film",
  "Several parts": "Mehrere Teile",
  "Daily clips": "Tagesclips",
  "Longest part": "Maximale Länge je Teil",
  "15 seconds": "15 Sekunden",
  "30 seconds": "30 Sekunden",
  "{n} KB": "{n} KB",
  "{n} MB": "{n} MB",
  "{n} s": "{n} s",
  "{n} fps": "{n} fps",
  "up to {size} each": "je bis zu {size}",
  "up to {size}": "bis zu {size}",
  "Only one day has a route, so this makes one film.":
    "Nur ein Tag hat eine Route, deshalb entsteht ein einzelner Film.",
  "{n} clips of about {length}. The last one closes with the whole journey.":
    "{n} Clips von etwa {length}. Der letzte endet mit der ganzen Reise.",
  "{n} clips of about {length}.": "{n} Clips von etwa {length}.",
  "Each one says which day it is, like “Day 1 of {n}”.":
    "In jedem steht, welcher Tag es ist, etwa „Tag 1 von {n}“.",
  "Turn on the opening title to number them in the film.":
    "Schalte den Titel zum Auftakt ein, damit sie im Film nummeriert sind.",
  "{n} files that continue each other: {lengths}. Cut between days where possible, never inside a photo.":
    "{n} Dateien, die direkt aufeinander folgen: {lengths}. Der Schnitt liegt möglichst zwischen zwei Tagen und nie mitten in einem Foto.",
  "The film is no longer than {length}, so this makes one file.":
    "Der Film dauert höchstens {length}, deshalb entsteht eine einzige Datei.",
  "Longer than 60 seconds: Instagram splits a Story there. “Several parts” cuts it at better places.":
    "Länger als 60 Sekunden: Dort teilt Instagram eine Story. „Mehrere Teile“ schneidet an besseren Stellen.",
  "MP4 for Instagram, without sound.": "MP4 für Instagram, ohne Ton.",
  "This browser saves WebM in real time. Instagram needs MP4: use a current Chrome, Edge or Safari for that.":
    "Dieser Browser speichert WebM in Echtzeit. Instagram braucht MP4: Nutze dafür eine aktuelle Version von Chrome, Edge oder Safari.",
  "Video export is unsupported here. Try a current Chrome, Edge, Firefox or Safari.":
    "Hier lassen sich keine Videos exportieren. Nutze eine aktuelle Version von Chrome, Edge, Firefox oder Safari.",

  // Export: while it runs
  "The browser is restarting its graphics. The film goes on…":
    "Der Browser startet seine Grafik neu. Der Film geht gleich weiter…",
  "Making your film · {percent}%": "Film wird erstellt · {percent} %",
  "File {n} of {count} · {percent}%": "Datei {n} von {count} · {percent} %",
  "about {n} min left": "noch etwa {n} Min.",
  "about {n} s left": "noch etwa {n} s",
  "a few seconds left": "noch ein paar Sekunden",
  "Keep this tab in the foreground until it is done.":
    "Lass diesen Tab im Vordergrund, bis alles fertig ist.",
  "Video export cancelled.": "Videoexport abgebrochen.",
  "The film grew beyond {size} MiB, more than a browser can reliably keep. Choose standard quality, 30 fps, 720p or a shorter film.":
    "Der Film ist größer als {size} MiB geworden, mehr als ein Browser zuverlässig halten kann. Wähle die Qualität „Standard“, 30 fps, 720p oder einen kürzeren Film.",
  "The browser’s encoder returned an empty film. Try 720p.":
    "Der Browser hat einen leeren Film geliefert. Versuch es mit 720p.",
  "The film's index does not fit its file.":
    "Das Inhaltsverzeichnis des Films passt nicht zu seiner Datei.",

  // Export: the finished film
  "Your film is ready": "Dein Film ist fertig",
  "Your film is ready below the film settings.":
    "Dein Film ist fertig. Du findest ihn unter den Filmeinstellungen.",
  "Your clips are ready below the film settings.":
    "Deine Clips sind fertig. Du findest sie unter den Filmeinstellungen.",
  "{n} clip is ready": "{n} Clip ist fertig",
  "{n} clips are ready": "{n} Clips sind fertig",
  "Finished film": "Fertiger Film",
  "Your film": "Dein Film",
  "Day {day} of {days} · {date}": "Tag {day} von {days} · {date}",
  "Part {part} of {parts}": "Teil {part} von {parts}",
  "Play {name}": "Abspielen: {name}",
  "Share {name}": "Teilen: {name}",
  "Download {name}": "Herunterladen: {name}",
  "Download {format}": "{format} herunterladen",
  Download: "Herunterladen",
  "Download all": "Alle herunterladen",
  "Share…": "Teilen…",
  "Share all…": "Alle teilen…",
  "Choose Instagram and then Story. If Instagram is not listed, download the film and pick it in the Instagram app.":
    "Wähle Instagram und dann Story. Fehlt Instagram in der Liste, lade den Film herunter und wähle ihn in der Instagram-App aus.",
  "Send the film to your phone this way or download it. There, add it to your Story in the Instagram app.":
    "Schick den Film so auf dein Handy oder lade ihn herunter. Dort fügst du ihn in der Instagram-App zu deiner Story hinzu.",
  "Download the film, then pick it in the Instagram app: new Story, then your gallery.":
    "Lade den Film herunter und wähle ihn in der Instagram-App aus: neue Story, dann deine Galerie.",
  "Download the film and send the file to your phone, not through a messenger that shrinks videos. There, add it to your Story in the Instagram app.":
    "Lade den Film herunter und schick die Datei auf dein Handy, aber nicht über einen Messenger, der Videos verkleinert. Dort fügst du sie in der Instagram-App zu deiner Story hinzu.",
  "Instagram does not take WebM files. Make the film in a current Chrome, Edge or Safari to get an MP4.":
    "Instagram nimmt keine WebM-Dateien an. Erstelle den Film in einer aktuellen Version von Chrome, Edge oder Safari, dann bekommst du ein MP4.",
  "Instagram splits a Story after 60 seconds, wherever that falls.":
    "Instagram teilt eine Story nach 60 Sekunden, egal an welcher Stelle.",
  "Cut it into parts instead": "Lieber selbst in Teile schneiden",
  "Set to several parts. Press “Make my film” again.":
    "Mehrere Teile sind eingestellt. Tippe noch einmal auf „Film erstellen“.",
  "You changed the journey since. Make the film again to include the changes.":
    "Du hast die Reise seitdem geändert. Erstelle den Film noch einmal, damit die Änderungen dabei sind.",
  "This device could not share the file. Download it instead.":
    "Dieses Gerät konnte die Datei nicht teilen. Lade sie stattdessen herunter.",
  "Show what Instagram covers": "Zeigen, was Instagram verdeckt",

  // Export: pictures and file names
  "Save a picture": "Bild speichern",
  Show: "Inhalt",
  "Route with title and numbers": "Route mit Titel und Zahlen",
  "Route with place names": "Route mit Ortsnamen",
  "Route only": "Nur die Route",
  Size: "Größe",
  Story: "Story",
  Square: "Quadrat",
  "Large print": "Für den Druck",
  "File type": "Dateityp",
  JPEG: "JPEG",
  PNG: "PNG",
  "Save a picture of the route": "Bild der Route speichern",
  "Save this frame": "Diesen Moment speichern",
  "“This frame” is where the preview stands now, in full resolution: a cover for your Story, for example.":
    "„Dieser Moment“ ist die Stelle, an der die Vorschau gerade steht, in voller Auflösung: zum Beispiel als Titelbild für deine Story.",
  "Drawing the picture…": "Bild wird gezeichnet…",
  "Saved picture": "Gespeichertes Bild",
  "The picture could not be saved. Try a smaller size or JPEG.":
    "Das Bild konnte nicht gespeichert werden. Versuch es kleiner oder als JPEG.",
  "Source notes (.txt)": "Quellenhinweise (.txt)",
  "{name}-day-{n}": "{name}-tag-{n}",
  "{name}-part-{n}": "{name}-teil-{n}",
  "{name}-route": "{name}-route",
  "{name}-frame": "{name}-bild",
  "{name}-sources.txt": "{name}-quellen.txt",
  "Make my film": "Film erstellen",
  "Checking video support…": "Videoformate werden geprüft…",
  "Video export progress": "Fortschritt des Videoexports",
  "Preparing…": "Wird vorbereitet…",
  "Cancel export": "Export abbrechen",
  "Download your film": "Film herunterladen",
  "Download source acknowledgments (.txt)":
    "Quellenhinweise herunterladen (.txt)",
  "Include a day with recorded route points.":
    "Nimm einen Tag mit aufgezeichneten Routenpunkten in den Film auf.",
  "Choose a film duration of up to 90 seconds.":
    "Wähle eine Filmlänge von höchstens 90 Sekunden.",
  "Audio export is unavailable: Roamframe films are silent.":
    "Ton lässt sich nicht exportieren: Filme aus Roamframe haben keinen Ton.",
  "This browser cannot encode H.264 MP4 at the selected size. Try current Chrome, Edge, or Safari, or use the WebM fallback.":
    "Dieser Browser kann in der gewählten Größe kein H.264-MP4 erstellen. Nutze eine aktuelle Version von Chrome, Edge oder Safari, oder weiche auf WebM aus.",
  "H.264 MP4 encoding is unavailable here. Use current Chrome, Edge, or Safari for the Instagram preset.":
    "H.264-MP4 ist hier nicht verfügbar. Nutze für die Instagram-Vorgabe eine aktuelle Version von Chrome, Edge oder Safari.",
  "The recorder returned an empty video.":
    "Die Aufnahme hat ein leeres Video ergeben.",
  "The video recorder failed. Try a current browser or 720p.":
    "Die Videoaufnahme ist fehlgeschlagen. Versuch es mit einem aktuellen Browser oder mit 720p.",
  "Something went wrong. Please try again.":
    "Etwas ist schiefgegangen. Bitte versuch es noch einmal.",

  // Calendar
  "Date range": "Zeitraum",
  From: "Von",
  To: "Bis",
  Month: "Monat",
  "Previous month with records": "Vorheriger Monat mit Aufzeichnungen",
  "Next month with records": "Nächster Monat mit Aufzeichnungen",
  Mon: "Mo",
  Tue: "Di",
  Wed: "Mi",
  Thu: "Do",
  Fri: "Fr",
  Sat: "Sa",
  Sun: "So",
  "Days with records": "Tage mit Aufzeichnungen",
  "No records": "Keine Aufzeichnung",
  "no records": "keine Aufzeichnung",
  "Tap a day to see what was recorded.":
    "Tippe auf einen Tag, um zu sehen, was aufgezeichnet wurde.",
  "{n} visit": "{n}\u00a0Besuch",
  "{n} visits": "{n}\u00a0Besuche",
  "under 1 {units}": "unter 1\u00a0{units}",
  "about {distance} {units}": "etwa {distance}\u00a0{units}",
  "{n} day without records skipped": "{n} Tag ohne Aufzeichnung ausgelassen",
  "{n} days without records skipped": "{n} Tage ohne Aufzeichnung ausgelassen",
  driving: "Auto",
  walking: "zu Fuß",
  cycling: "Fahrrad",
  train: "Zug",
  boat: "Schiff",
  flight: "Flug",
  bus: "Bus",
  motorcycle: "Motorrad",
  tram: "Straßenbahn",
  "Quiet to busy, by distance and visits":
    "Ruhig bis viel los, nach Strecke und Besuchen",
  "Select this month": "Diesen Monat wählen",
  "Select all days": "Alle Tage wählen",
  "Choose your dates.": "Wähle deinen Zeitraum.",
  "Close dates": "Zeitraum schließen",
  "Only days with records can be chosen. Days outside the range stay in your journey, but not in the film.":
    "Du kannst nur Tage mit Aufzeichnungen wählen. Tage außerhalb des Zeitraums bleiben in deiner Reise, aber nicht im Film.",
  "Use these dates": "Zeitraum übernehmen",
  "{n} day excluded in the editor": "{n} Tag im Editor ausgeschlossen",
  "{n} days excluded in the editor": "{n} Tage im Editor ausgeschlossen",
  Cancel: "Abbrechen",

  // Import
  "Bring your journey along.": "Nimm deine Reise mit.",
  "Close import": "Import schließen",
  "Restore an editable Roamframe backup":
    "Bearbeitbare Roamframe-Sicherung wiederherstellen",
  "Merge with the current journey and remove duplicates":
    "Mit der aktuellen Reise zusammenführen und Doppeltes entfernen",
  Continue: "Weiter",
  Back: "Zurück",
  "The import batch exceeds 50 MiB. Select fewer files.":
    "Die Dateien sind zusammen größer als 50 MiB. Wähle weniger Dateien.",
  "This JSON exceeds the 50 MiB import limit. Use a smaller export.":
    "Diese JSON-Datei überschreitet die Importgrenze von 50 MiB. Nutze einen kleineren Export.",
  "This file is not valid JSON. Select Timeline JSON, not a ZIP, screenshot, or PDF.":
    "Diese Datei ist kein gültiges JSON. Wähle die JSON-Datei der Zeitachse, kein ZIP, keinen Screenshot und kein PDF.",
  "Timeline JSON must contain records.":
    "Die JSON-Datei der Zeitachse muss Aufzeichnungen enthalten.",
  "Import contains too many days (maximum 3,660).":
    "Der Import enthält zu viele Tage (höchstens 3.660).",
  "Import exceeds 300,000 recorded points. Use smaller exports.":
    "Der Import enthält mehr als 300.000 aufgezeichnete Punkte. Nutze kleinere Exporte.",
  "Import exceeds 20,000 stops. Use a smaller date range.":
    "Der Import enthält mehr als 20.000 Halte. Nutze einen kleineren Zeitraum.",
  "Invalid visit interval.": "Ungültiger Zeitraum eines Besuchs.",
  "No supported Timeline records found. Maps searches and directions are not recorded travel history.":
    "Keine unterstützten Aufzeichnungen der Zeitachse gefunden. Suchanfragen und Routen aus Google Maps sind kein aufgezeichneter Reiseverlauf.",
  "This file contains no usable timestamped coordinates. Check that it is a Timeline export.":
    "Diese Datei enthält keine brauchbaren Koordinaten mit Zeitangabe. Prüfe, ob es ein Export der Zeitachse ist.",
  "{n} invalid coordinate or visit records could not be imported.":
    "Ungültige Koordinaten oder Besuche, die nicht importiert wurden: {n}.",
  "{n} coordinate records had no usable timestamp and could not be assigned to a day.":
    "Koordinaten ohne brauchbare Zeitangabe, die keinem Tag zugeordnet wurden: {n}.",
  "{n} duplicate records were merged.":
    "Zusammengeführte doppelte Einträge: {n}.",
  "Some numeric timestamps contain no timezone offset; those records are grouped by UTC calendar date.":
    "Einige Zeitangaben haben keine Zeitzone. Diese Einträge sind nach dem Kalendertag in UTC sortiert.",
  "Some legacy path point times were interpolated within their recorded activity interval; coordinates were preserved.":
    "Einige Zeiten älterer Wegpunkte wurden innerhalb ihrer aufgezeichneten Aktivität geschätzt. Die Koordinaten sind unverändert.",
  "{n} stationary GPS clusters became editable stops; their names are not known.":
    "Längere Aufenthalte, aus denen bearbeitbare Halte ohne Namen wurden: {n}.",
  "{n} neutral daily endpoint markers were prepared from recorded samples. No place names were inferred.":
    "Neutrale Markierungen für Beginn und Ende der Tage, aus der Aufzeichnung gesetzt: {n}. Ortsnamen wurden nicht abgeleitet.",
  "This export has route points but no named visits. Add story stops manually if desired.":
    "Dieser Export enthält Routenpunkte, aber keine benannten Besuche. Halte kannst du selbst hinzufügen.",

  "Choose the Timeline JSON you exported from your phone, GPX tracks from Komoot, Strava, Garmin or OsmAnd, or both together. No Google sign-in is needed; your journey is never uploaded to this server.":
    "Wähle die JSON-Datei der Zeitachse aus deinem Handy, GPX-Tracks aus Komoot, Strava, Garmin oder OsmAnd, oder beides zusammen. Du brauchst keine Google-Anmeldung, und deine Reise wird nie auf diesen Server hochgeladen.",
  "Show me how to export Timeline": "So exportierst du die Zeitachse",
  "Choose Timeline JSON or GPX files": "Zeitachse (JSON) oder GPX wählen",
  "or drop them here · several files at once are welcome":
    "oder hier ablegen · gern mehrere auf einmal",
  "You choose the dates in the next step. Up to 50 MiB per import batch; very large histories may need to be split. Older Takeout ZIPs must be extracted first; export FIT, TCX or KML recordings as GPX. Processing stays in your browser.":
    "Den Zeitraum wählst du im nächsten Schritt. Pro Import sind bis zu 50 MiB möglich, sehr große Verläufe musst du eventuell aufteilen. Entpacke ältere Takeout-ZIPs vorher und exportiere Aufzeichnungen in FIT, TCX oder KML als GPX. Alles wird in deinem Browser verarbeitet.",
  "Google’s encrypted backup and Maps searches/directions are not readable recorded travel history. Roamframe imports exported Timeline JSON and GPX files.":
    "Googles verschlüsselte Sicherung sowie Suchanfragen und Routen aus Maps enthalten keinen lesbaren Reiseverlauf. Roamframe liest die exportierte JSON-Datei der Zeitachse und GPX-Dateien.",
  "Reading your files…": "Dateien werden gelesen…",
  "Preparing your days…": "Tage werden vorbereitet…",
  "Extract the ZIP first, then choose the JSON or GPX files in it.":
    "Entpacke das ZIP und wähle dann die JSON- oder GPX-Dateien daraus.",
  "{format} files cannot be read. Choose Google Timeline JSON or GPX; Garmin Connect, Strava, Komoot and OsmAnd can export the same recording as GPX.":
    "{format}-Dateien lassen sich nicht lesen. Wähle die JSON-Datei der Google-Zeitachse oder GPX; Garmin Connect, Strava, Komoot und OsmAnd können dieselbe Aufzeichnung als GPX exportieren.",
  "Choose Google Timeline JSON or GPX files. “{name}” is neither.":
    "Wähle JSON-Dateien der Google-Zeitachse oder GPX-Dateien. „{name}“ ist keins von beiden.",
  "No recorded days were found. Check that the files are Timeline exports or GPX tracks.":
    "Keine aufgezeichneten Tage gefunden. Prüfe, ob die Dateien Exporte der Zeitachse oder GPX-Tracks sind.",
  "{name}: {problem}": "{name}: {problem}",

  // Import: days and trips
  "Your file has records on {n} day, {dates}.":
    "Deine Datei enthält Aufzeichnungen von {n} Tag, {dates}.",
  "Your file has records on {n} days, {dates}.":
    "Deine Datei enthält Aufzeichnungen von {n} Tagen, {dates}.",
  "Your {files} files have records on {n} day, {dates}.":
    "Deine {files} Dateien enthalten Aufzeichnungen von {n} Tag, {dates}.",
  "Your {files} files have records on {n} days, {dates}.":
    "Deine {files} Dateien enthalten Aufzeichnungen von {n} Tagen, {dates}.",
  "Choose a trip, or the first and last day yourself.":
    "Wähle eine Reise, oder den ersten und letzten Tag selbst.",
  "Choose the first and last day of your trip.":
    "Wähle den ersten und den letzten Tag deiner Reise.",
  "Only these days can be chosen.": "Nur diese Tage stehen zur Wahl.",
  "Trips found": "Gefundene Reisen",
  "Day trips found": "Gefundene Tagesausflüge",
  "Day trips": "Tagesausflüge",
  "{n} km": "{n} km",
  "{n} mi": "{n} mi",
  "Show all ({n})": "Alle zeigen ({n})",
  "Show fewer": "Weniger zeigen",
  "Continue with {n} day": "Weiter mit {n} Tag",
  "Continue with {n} days": "Weiter mit {n} Tagen",
  "Replace this edit?": "Diese Bearbeitung ersetzen?",
  "The current journey has unsaved changes. Download a backup before replacing it if you need to keep them.":
    "Die aktuelle Reise hat ungesicherte Änderungen. Sichere sie vorher, wenn du sie behalten willst.",
  "My new journey": "Meine neue Reise",
  "{n} day is ready to edit.": "{n} Tag ist bereit zum Bearbeiten.",
  "{n} days are ready to edit.": "{n} Tage sind bereit zum Bearbeiten.",
  "{n} day is merged into your journey.":
    "{n} Tag ist jetzt Teil deiner Reise.",
  "{n} days are merged into your journey.":
    "{n} Tage sind jetzt Teil deiner Reise.",
  "{n} import note": "{n} Hinweis zum Import",
  "{n} import notes": "{n} Hinweise zum Import",
  "{n} unnamed stop was named after a town within {km} km; edit any name in the stop list.":
    "{n} Halt ohne Namen heißt jetzt nach einem Ort im Umkreis von {km} km. Alle Namen lassen sich in der Liste der Halte ändern.",
  "{n} unnamed stops were named after a town within {km} km; edit any name in the stop list.":
    "{n} Halte ohne Namen heißen jetzt nach Orten im Umkreis von {km} km. Alle Namen lassen sich in der Liste der Halte ändern.",
  "This planned route has no recording times. It was placed on {date} with evenly spaced times.":
    "Diese geplante Route hat keine Aufzeichnungszeiten. Sie liegt jetzt auf dem {date}, mit gleichmäßig verteilten Zeiten.",
  "{n} planned routes have no recording times. Each was placed on a day of its own, from {date}, with evenly spaced times.":
    "{n} geplante Routen haben keine Aufzeichnungszeiten. Jede hat ab dem {date} einen eigenen Tag bekommen, mit gleichmäßig verteilten Zeiten.",

  // Import: GPX
  "This file is empty or not a GPX recording.":
    "Diese Datei ist leer oder keine GPX-Aufzeichnung.",
  "This GPX file exceeds the 50 MiB import limit. Use a smaller file.":
    "Diese GPX-Datei überschreitet die Importgrenze von 50 MiB. Nutze eine kleinere Datei.",
  "This GPX file has too many points. Split it into smaller files.":
    "Diese GPX-Datei hat zu viele Punkte. Teile sie in kleinere Dateien auf.",
  "This GPX file is nested too deeply to be a recording.":
    "Diese GPX-Datei ist zu tief verschachtelt für eine Aufzeichnung.",
  "This is a {format} file. Roamframe reads GPX and Google Timeline JSON; most apps can export the same recording as GPX.":
    "Das ist eine {format}-Datei. Roamframe liest GPX und die JSON-Datei der Google-Zeitachse; die meisten Apps können dieselbe Aufzeichnung als GPX exportieren.",
  "This XML file is not a GPX recording. Export the activity as GPX.":
    "Diese XML-Datei ist keine GPX-Aufzeichnung. Exportiere die Aktivität als GPX.",
  "This GPX file holds only places without times. Export a recorded track or a route.":
    "Diese GPX-Datei enthält nur Orte ohne Zeiten. Exportiere einen aufgezeichneten Track oder eine Route.",
  "This GPX file contains no track, route or waypoint.":
    "Diese GPX-Datei enthält weder Track noch Route oder Wegpunkt.",
  "GPX files store times in UTC. Days and arrival times follow the time zone of this device.":
    "GPX-Dateien speichern Zeiten in UTC. Tage und Ankunftszeiten richten sich nach der Zeitzone dieses Geräts.",
  "A GPX file ends early, probably because its recording was interrupted. Everything before that was read.":
    "Eine GPX-Datei bricht vorzeitig ab, wahrscheinlich weil die Aufzeichnung unterbrochen wurde. Alles davor wurde gelesen.",
  "Planned routes without times were left out, because the same file holds a recording.":
    "Geplante Routen ohne Zeiten wurden weggelassen, weil dieselbe Datei eine Aufzeichnung enthält.",
  "Closely spaced GPX points were thinned out; every track keeps its shape within {n} metres.":
    "Dicht liegende GPX-Punkte wurden ausgedünnt. Jeder Track behält seine Form auf {n} Meter genau.",
  "{n} pause of ten minutes or more became an editable stop.":
    "{n} Pause ab zehn Minuten ist jetzt ein bearbeitbarer Halt.",
  "{n} pauses of ten minutes or more became editable stops.":
    "{n} Pausen ab zehn Minuten sind jetzt bearbeitbare Halte.",
  "{n} waypoint away from the track was left out.":
    "{n} Wegpunkt abseits des Tracks wurde weggelassen.",
  "{n} waypoints away from the track were left out.":
    "{n} Wegpunkte abseits des Tracks wurden weggelassen.",
  "{n} GPX point without a valid position was left out.":
    "{n} GPX-Punkt ohne gültige Position wurde weggelassen.",
  "{n} GPX points without a valid position were left out.":
    "{n} GPX-Punkte ohne gültige Position wurden weggelassen.",
  "{n} GPX point without a time was left out.":
    "{n} GPX-Punkt ohne Zeit wurde weggelassen.",
  "{n} GPX points without a time were left out.":
    "{n} GPX-Punkte ohne Zeit wurden weggelassen.",

  // Backups and this tab's draft
  "Backup exceeds 50 MiB.": "Die Sicherung ist größer als 50 MiB.",
  "Restore this backup?": "Diese Sicherung wiederherstellen?",
  "This replaces the current tab edit. Download a journey backup first if you want to keep it.":
    "Sie ersetzt die Reise in diesem Tab. Sichere die Reise vorher, wenn du sie behalten willst.",
  "Journey restored in this tab. No data was uploaded.":
    "Deine Reise ist wieder da, nur in diesem Tab. Es wurden keine Daten hochgeladen.",
  "This is not a supported Roamframe journey backup.":
    "Das ist keine unterstützte Roamframe-Sicherung.",
  "Your journey is back in this tab. Download its backup to keep it.":
    "Deine Reise ist wieder in diesem Tab. Sichere sie, um sie zu behalten.",
  "The previous tab draft exceeded the session limit. Restore a downloaded journey backup.":
    "Der letzte Entwurf dieses Tabs war zu groß für die Sitzung. Stelle eine heruntergeladene Sicherung wieder her.",
  "The previous tab draft could not be read. Restore a downloaded journey backup.":
    "Der letzte Entwurf dieses Tabs ist nicht lesbar. Stelle eine heruntergeladene Sicherung wieder her.",
  "This journey is too large for tab recovery. It stays in memory; download its journey backup before leaving.":
    "Diese Reise ist zu groß, um sie nach dem Neuladen wiederherzustellen. Sie bleibt im Arbeitsspeicher; sichere sie, bevor du die Seite verlässt.",
  "Tab recovery is unavailable or full. This journey stays in memory; download its journey backup before leaving.":
    "Der Sitzungsspeicher ist voll oder nicht verfügbar. Diese Reise bleibt im Arbeitsspeicher; sichere sie, bevor du die Seite verlässt.",
  "Shared-file staging is unavailable. Use the normal JSON file picker.":
    "Geteilte Dateien können hier nicht empfangen werden. Wähle die JSON-Datei wie gewohnt aus.",
  "Could not read shared files. Please use the file picker.":
    "Die geteilten Dateien sind nicht lesbar. Bitte wähle die Datei selbst aus.",
  "Invalid journey backup: {problem}": "Ungültige Sicherung: {problem}",
  "{part} must be an object.": "Objekt erwartet bei: {part}.",
  "{part} has unexpected fields.": "unerwartete Felder bei: {part}.",
  "{part} is missing required fields.": "fehlende Pflichtfelder bei: {part}.",
  project: "Reise",
  day: "Tag",
  stop: "Halt",
  activity: "Aktivität",
  settings: "Filmeinstellungen",
  "route point": "Routenpunkt",
  "photo or video": "Foto oder Video",
  "transport section": "Abschnitt mit eigenem Fahrzeug",
  "unsupported schema version.": "diese Schema-Version wird nicht unterstützt.",
  "title must have 1–160 characters.":
    "der Titel muss 1 bis 160 Zeichen lang sein.",
  "too many days.": "zu viele Tage.",
  "too many photos and videos.": "zu viele Fotos und Videos.",
  "record limit exceeded.": "zu viele Einträge.",
  "date range is invalid.": "der Zeitraum ist ungültig.",
  "duplicate or invalid calendar date.":
    "doppelter oder ungültiger Kalendertag.",
  "days must be in calendar order.":
    "die Tage müssen nach Datum sortiert sein.",
  "day text or inclusion is invalid.":
    "Text oder Auswahl eines Tages ist ungültig.",
  "day route/stops must be arrays.":
    "Route und Halte eines Tages müssen Listen sein.",
  "day activities must be an array.":
    "die Aktivitäten eines Tages müssen eine Liste sein.",
  "day transport must be an array.":
    "die Fahrzeuge eines Tages müssen eine Liste sein.",
  "route coordinate, timestamp, or local date is invalid.":
    "Koordinate, Zeit oder Datum eines Routenpunkts ist ungültig.",
  "activity interval or travel mode is invalid.":
    "Zeitraum oder Verkehrsmittel einer Aktivität ist ungültig.",
  "transport section is invalid.":
    "ein Abschnitt mit eigenem Fahrzeug ist ungültig.",
  "duplicate or invalid stop ID.": "doppelte oder ungültige ID eines Halts.",
  "stop timing is invalid.": "das Timing eines Halts ist ungültig.",
  "stop name or coordinate is invalid.":
    "Name oder Koordinate eines Halts ist ungültig.",
  "stop arrival or duration is invalid.":
    "Ankunft oder Dauer eines Halts ist ungültig.",
  "stop inclusion is invalid.": "die Auswahl eines Halts ist ungültig.",
  "duplicate or invalid photo or video ID.":
    "doppelte oder ungültige ID eines Fotos oder Videos.",
  "photo or video details are invalid.":
    "die Angaben zu einem Foto oder Video sind ungültig.",
  "photo or video time or coordinate is invalid.":
    "Zeit oder Koordinate eines Fotos oder Videos ist ungültig.",
  "photo or video selection is invalid.":
    "die Auswahl eines Fotos oder Videos ist ungültig.",
  "minimum stop duration is invalid.":
    "die Mindestdauer eines Halts ist ungültig.",
  "ending title is too long.": "der Titel am Schluss ist zu lang.",
  "opening title is too long.": "der Titel zum Auftakt ist zu lang.",
  "close-up zoom must be 9–16 in half-step increments.":
    "der Zoom der Nahaufnahmen muss in halben Schritten zwischen 9 und 16 liegen.",
  "mediaPerStop must be whole.": "mediaPerStop muss eine ganze Zahl sein.",
  "{setting} must be boolean.": "{setting} muss wahr oder falsch sein.",
  "{setting} is unsupported.": "{setting} wird nicht unterstützt.",
  "{setting} must be a six-digit color.":
    "{setting} muss eine sechsstellige Farbe sein.",
  "{setting} must be {low}–{high}.":
    "{setting} muss zwischen {low} und {high} liegen.",

  // Welcome, demo and example
  "Welcome to Roamframe": "Willkommen bei Roamframe",
  "Close welcome": "Begrüßung schließen",
  "A road movie,<1/>already in your pocket.":
    "Ein Roadmovie,<1/>schon in deiner Tasche.",
  "<1>Start privately.</1> No sign-in or account. Your journey stays in this browser tab; download a backup to keep it.":
    "<1>Fang privat an.</1> Ohne Anmeldung, ohne Konto. Deine Reise bleibt in diesem Browser-Tab; lade eine Sicherung herunter, um sie zu behalten.",
  "<1>Export on your phone.</1> Google keeps Timeline on your device. A website cannot retrieve it or trigger an export.":
    "<1>Exportiere auf dem Handy.</1> Google speichert die Zeitachse auf deinem Gerät. Eine Website kann sie nicht abrufen und keinen Export starten.",
  "<1>Make it a story.</1> Import the JSON, choose your days, edit the stops, and download your film.":
    "<1>Mach eine Geschichte daraus.</1> Importiere die JSON-Datei, wähle deine Tage, bearbeite die Halte und lade deinen Film herunter.",
  "Let’s explore": "Los geht’s",
  "Read the field guide": "Anleitung lesen",
  "DEMO · The Alpine way": "DEMO · Der Weg durch die Alpen",
  "Into the mountains": "Hinein in die Berge",
  "The lake road": "Die Straße am See",
  "One more scenic detour": "Noch ein schöner Umweg",
  "A new horizon": "Ein neuer Horizont",
  "Slow roads. Fresh air. A little room to wander.":
    "Ruhige Straßen. Frische Luft. Ein wenig Zeit zum Treibenlassen.",
  "Coffee by the water, then the long way around.":
    "Kaffee am Wasser, dann der lange Weg außen herum.",
  "Some places stay with you long after you leave.":
    "Manche Orte bleiben, lange nachdem du weitergefahren bist.",
  "A slow start": "Ein ruhiger Anfang",
  "Garmisch morning": "Morgen in Garmisch",
  "Kochel coffee": "Kaffee in Kochel",
  "Lake house": "Haus am See",
  "Mittenwald pause": "Pause in Mittenwald",
  "Tegernsee evening": "Abend am Tegernsee",
  "Walchensee sunset": "Sonnenuntergang am Walchensee",
  "Overnight in {place}": "Übernachtung in {place}",
  "Arrive in {place}": "Ankunft in {place}",
  "{place} · hotel until {time}": "{place} · Hotel bis {time}",
  "Fictional demo loaded. This is not data retrieved from Google.":
    "Erfundene Demo geladen. Diese Daten stammen nicht von Google.",
  "From the Atlantic to the Mediterranean": "Vom Atlantik ans Mittelmeer",
  "Close example": "Beispiel schließen",
  "Bordeaux → Toulouse, France → Andorra la Vella, Andorra → Barcelona, Spain → Valencia. Three hotel nights, four driving days.":
    "Bordeaux → Toulouse, Frankreich → Andorra la Vella, Andorra → Barcelona, Spanien → Valencia. Drei Hotelnächte, vier Fahrtage.",
  "FICTIONAL DEMO. Road geometry is based on OpenStreetMap routing; dates, hotel stops, and travel times are synthetic. This is not recorded GPS history or a real hotel booking.":
    "ERFUNDENE DEMO. Der Straßenverlauf beruht auf OpenStreetMap-Routen; Daten, Hotels und Fahrzeiten sind ausgedacht. Es ist kein aufgezeichneter GPS-Verlauf und keine echte Hotelbuchung.",
  "Fictional Bordeaux to Valencia vertical example film":
    "Erfundener Beispielfilm im Hochformat von Bordeaux nach Valencia",
  "Your browser cannot play this video. Use the Download MP4 link below.":
    "Dein Browser kann dieses Video nicht abspielen. Lade es unten als MP4 herunter.",
  "8 seconds · silent · 1080 × 1920 · red travelled trail · Isle of Man Green BMW M3 Touring. Open the editable example to change the car, chapters, stops, or timing.":
    "8 Sekunden · ohne Ton · 1080 × 1920 · rote gefahrene Strecke · BMW M3 Touring in Isle of Man Grün. Öffne das bearbeitbare Beispiel, um Auto, Kapitel, Halte oder Timing zu ändern.",
  "Open editable example": "Beispiel bearbeiten",
  MP4: "MP4",
  "Journey JSON": "Reise als JSON",
  "Open the example journey?": "Beispielreise öffnen?",
  "The current edit has unsaved changes. Download its backup first if you want to keep it.":
    "Deine aktuelle Reise hat ungesicherte Änderungen. Sichere sie vorher, wenn du sie behalten willst.",
  "Loading the road trip…": "Die Reise wird geladen…",
  "The example could not be loaded. Please try again.":
    "Das Beispiel konnte nicht geladen werden. Bitte versuch es noch einmal.",
  "The example backup has an unsupported format.":
    "Die Sicherung des Beispiels hat ein nicht unterstütztes Format.",
  "Fictional Bordeaux–Valencia example loaded locally. No personal history was retrieved.":
    "Erfundenes Beispiel Bordeaux–Valencia lokal geladen. Es wurden keine persönlichen Daten abgerufen.",
  "Android/Chrome: browser menu → Install app. iPhone/iPad: Safari Share → Add to Home Screen. File receiving is supported only by compatible Android/Chromium installations.":
    "Android/Chrome: Browsermenü → App installieren. iPhone/iPad: in Safari Teilen → Zum Home-Bildschirm. Geteilte Dateien empfangen nur passende Installationen auf Android/Chromium.",

  // Stop editor
  "Edit a story stop": "Halt bearbeiten",
  "Add a story stop": "Halt hinzufügen",
  "Close stop editor": "Bearbeitung schließen",
  "Stop name": "Name des Halts",
  "Local arrival time": "Ankunft (Ortszeit)",
  "The original timezone offset is retained. Editing this time or marker does not change the GPS trace.":
    "Die ursprüngliche Zeitzone bleibt erhalten. Wenn du Zeit oder Markierung änderst, bleibt die GPS-Route unverändert.",
  "Visit duration (minutes)": "Dauer des Besuchs (Minuten)",
  Latitude: "Breitengrad",
  Longitude: "Längengrad",
  "Pace at this stop": "Tempo an diesem Halt",
  "The film's stop timing": "Wie im ganzen Film",
  "Own timing": "Eigenes Timing",
  "Film selection": "Auswahl für den Film",
  "Automatic major-stop rule": "Automatisch, wenn wichtig",
  "Include this stop": "Diesen Halt zeigen",
  "Skip this stop": "Diesen Halt auslassen",
  "Save stop": "Halt speichern",
  "Reset to starting values": "Auf Anfangswerte zurücksetzen",
  "Arrival must be on this chapter’s local calendar date.":
    "Die Ankunft muss am Kalendertag dieses Kapitels liegen.",

  // Confirmation
  "Please confirm": "Bitte bestätigen",
  Confirm: "Bestätigen",
};
