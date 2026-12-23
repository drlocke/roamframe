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
 *   preview            Vorschau              caption         Beschreibung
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
  Auto: "Automatisch",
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
  "This removes the journey, undo history and generated film from this tab. Download a journey backup first if you want to keep your edits. Downloaded files are yours to keep or delete.":
    "Damit entfernst du die Reise, alle Schritte zum Rückgängigmachen und den erstellten Film aus diesem Tab. Sichere die Reise vorher, wenn du deine Änderungen behalten willst. Heruntergeladene Dateien bleiben bei dir, bis du sie selbst löschst.",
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
  Format: "Format",
  "Story insert": "Story-Clip",
  "8 s · 1080 × 1920 · silent": "8 s · 1080 × 1920 · ohne Ton",
  Frame: "Bildformat",
  "Landscape · 16:9": "Querformat · 16:9",
  "Instagram Story · 9:16": "Instagram-Story · 9:16",
  "Square · 1:1": "Quadrat · 1:1",
  "Total film length": "Länge des Films",
  "6 seconds · quick transition": "6 Sekunden · schneller Übergang",
  "8 seconds · Story insert": "8 Sekunden · Story-Clip",
  "10 seconds · a little longer": "10 Sekunden · etwas länger",
  "15 seconds · short chapter": "15 Sekunden · kurzes Kapitel",
  "30 seconds · full journey": "30 Sekunden · ganze Reise",
  "60 seconds · extended": "60 Sekunden · ausführlich",
  "90 seconds · extended": "90 Sekunden · ausführlich",
  "A short, silent insert between your photos and videos. Included days share the available time; the opening and closing zooms are brief.":
    "Ein kurzer Clip ohne Ton zwischen deinen Fotos und Videos. Die gewählten Tage teilen sich die Zeit; die Zooms am Anfang und am Schluss sind kurz.",
  "Import a journey first.": "Importiere zuerst eine Reise.",

  // Film tab: close-ups and output
  "Close-ups": "Nahaufnahmen",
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
  Output: "Ausgabe",
  Resolution: "Auflösung",
  "720p": "720p",
  "1080p · full HD": "1080p",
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
  "Country name language": "Sprache der Ländernamen",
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
  "Camera, opening & ending": "Kamera, Auftakt & Schluss",
  Camera: "Kamera",
  "Smooth glide": "Sanftes Gleiten",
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

  // Photos and garage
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
  "Make my film": "Film erstellen",
  "Checking video support…": "Videoformate werden geprüft…",
  "Video export progress": "Fortschritt des Videoexports",
  "Preparing…": "Wird vorbereitet…",
  "Cancel export": "Export abbrechen",
  "Download your film": "Film herunterladen",
  "Download source acknowledgments (.txt)":
    "Quellenhinweise herunterladen (.txt)",
  "Preparing your Story clip…": "Dein Story-Clip wird vorbereitet…",
  "Rendering map and encoding MP4…":
    "Karte wird gezeichnet, MP4 wird erstellt…",
  "Recording WebM compatibility video…":
    "Video wird im WebM-Format aufgenommen…",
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
  "Video exceeded the 160 MiB memory limit. Choose 720p or a shorter film.":
    "Das Video überschreitet die Speichergrenze von 160 MiB. Wähle 720p oder einen kürzeren Film.",
  "Video exceeded the 160 MiB memory limit. Choose a shorter film or 720p.":
    "Das Video überschreitet die Speichergrenze von 160 MiB. Wähle einen kürzeren Film oder 720p.",
  "The MP4 was empty or exceeded the memory limit. Try a shorter film.":
    "Das MP4 war leer oder zu groß für den Speicher. Versuch es mit einem kürzeren Film.",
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
  "Export Timeline manually from the phone that recorded your trip, then choose its JSON here. No Google sign-in is needed; your journey is never uploaded to this server.":
    "Exportiere die Zeitachse von Hand auf dem Handy, das deine Reise aufgezeichnet hat, und wähle hier die JSON-Datei. Du brauchst dafür keine Google-Anmeldung, und deine Reise wird nie auf diesen Server hochgeladen.",
  "Show me how to export": "So geht der Export",
  "Choose Timeline JSON files": "JSON-Dateien der Zeitachse wählen",
  "or drop them here · multiple monthly files welcome":
    "oder hier ablegen · auch mehrere Monatsdateien",
  "You choose the dates in the next step. Up to 50 MiB per import batch; very large histories may need to be split. Older Takeout ZIPs must be extracted first. Processing stays in your browser.":
    "Den Zeitraum wählst du im nächsten Schritt. Pro Import sind bis zu 50 MiB möglich, sehr große Verläufe musst du eventuell aufteilen. Entpacke ältere Takeout-ZIPs vorher. Alles wird in deinem Browser verarbeitet.",
  "Restore an editable Roamframe backup":
    "Bearbeitbare Roamframe-Sicherung wiederherstellen",
  "Merge with the current journey and remove duplicates":
    "Mit der aktuellen Reise zusammenführen und Doppeltes entfernen",
  Continue: "Weiter",
  Back: "Zurück",
  "The import batch exceeds 50 MiB. Select fewer files.":
    "Die Dateien sind zusammen größer als 50 MiB. Wähle weniger Dateien.",
  "Choose JSON files. Extract Takeout ZIPs first.":
    "Wähle JSON-Dateien. Entpacke Takeout-ZIPs vorher.",
  "No valid Timeline records were found. Check the device export and JSON format.":
    "Keine gültigen Aufzeichnungen der Zeitachse gefunden. Prüfe den Export vom Gerät und das JSON-Format.",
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

  // Backups and this tab's draft
  "Backup exceeds 50 MiB.": "Die Sicherung ist größer als 50 MiB.",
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
  settings: "Einstellungen",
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
  "Google’s encrypted backup and Maps searches/directions are not readable recorded travel history. Roamframe imports exported Timeline JSON only.":
    "Googles verschlüsselte Sicherung sowie Suchen und Routen in Google Maps sind kein lesbarer Reiseverlauf. Roamframe importiert nur die exportierte JSON-Datei der Zeitachse.",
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
