# Ländle Bus

Persönliche Bus-App für Vorarlberg als Web-App (PWA): Abfahrtstafeln, Verbindungssuche, Favoriten und viele Stil-Einstellungen. Sie wird auf GitHub Pages gehostet und auf dem iPhone über „Zum Home-Bildschirm“ installiert.

## Funktionen

- **Abfahrten**: Favoriten-Haltestellen mit den nächsten Abfahrten, Haltestellen in der Nähe (GPS), Abfahrtstafel mit Linienfilter, Countdown und Live-Verspätung.
- **Suche**: Haltestellensuche, die Umlaute in beiden Schreibweisen findet („horbranz“ und „hoerbranz“ finden Hörbranz).
- **Adressen**: In der Suche lassen sich auch Adressen und Orte eingeben, z. B. „Neue Landstraße Mäder“. Die App zeigt dann die Haltestellen rundherum oder plant die Route ab bzw. bis zur Haustür. Die Adresssuche läuft über [Photon](https://photon.komoot.io) mit Daten von OpenStreetMap. Dabei wird nur der eingetippte Suchtext an diesen Dienst geschickt, nicht dein Standort.
- **Route**: Verbindungssuche A → B mit Umstiegen (2 Min. Mindest-Umstiegszeit) und kurzen Fußwegen. Start und Ziel können Haltestellen, Adressen oder „Mein Standort“ sein. Abfahrt jetzt, in 30 Min., in 1 h oder zu einer frei wählbaren Zeit.
- **Fahrtverlauf**: alle Halte einer Fahrt, die aktuelle Position und Verspätungen je Halt.
- **Favoriten**: Haltestellen, Linien und Wege (A → B) mit dem Stern speichern.
- **Stil**: Liquid Glass oder Matt, Hell/Dunkel/Automatisch, 8 Akzentfarben oder eine eigene Farbe, Kartengröße, Dichte, Schriftgröße, Animationen ein/aus, Countdown oder Uhrzeit. Alles bleibt in `localStorage` auf dem Gerät.
- **Offline**: Die App-Hülle und die bereits geladenen Fahrpläne funktionieren ohne Netz.

## Datenquelle einrichten

Ohne Daten läuft die App im **Demo-Modus**: echte Orte, aber erfundene Linien und Zeiten. Ein Banner weist darauf hin.

1. Auf [data.mobilitaetsverbuende.at](https://data.mobilitaetsverbuende.at) registrieren und den GTFS-Datensatz des Verkehrsverbunds Vorarlberg (VMOBIL) beantragen bzw. herunterladen.
2. **Variante A (automatisch)**: Gibt es einen direkten Download-Link, im Repository unter *Settings → Secrets and variables → Actions* ein Secret `GTFS_URL` mit diesem Link anlegen. Der Workflow lädt die Daten dann täglich neu.
   **Variante B (manuell)**: Die ZIP-Datei(en) in den Ordner `gtfs/` im Repository legen. Es dürfen mehrere sein, z. B. der laufende und der kommende Jahresfahrplan. Für jeden Tag nimmt die App automatisch den gültigen. Abgelaufene ZIPs schaden nicht, können aber gelöscht werden. Dateien über 25 MB lassen sich im Browser nicht hochladen. Dann die ZIP ohne `shapes.txt` neu packen, denn diese Datei braucht die App nicht.
   **Züge**: Die VMOBIL-Daten enthalten keine ÖBB-Züge. Dafür „Fahrplandaten Eisenbahn (GTFS)“ vom selben Portal nehmen und, weil die Datei österreichweit über 150 MB groß ist, auf Vorarlberg zuschneiden: nur Halte im Bereich 46,80–47,70° N / 9,35–10,35° O behalten und `shapes.txt` weglassen. Das Ergebnis, z. B. `gtfs/gtfs_bahn_vorarlberg_2027.zip`, ist rund 0,2 MB groß. Bus- und Bahn-Feeds gelten gleichzeitig. Die App erkennt Bahn-Feeds automatisch am Verkehrsmittel.
3. Beim Build erzeugt `scripts/build-data.mjs` daraus kompakte JSON-Dateien für die nächsten 28 Tage (`data/`). Diese Dateien landen nicht im Git, sondern nur auf GitHub Pages.

Lokal testen: `node scripts/build-data.mjs pfad/zu/gtfs.zip` (Node ≥ 20 und `unzip` nötig).

Bitte die Lizenzbedingungen des Datenportals beachten. In der App wird die Quelle unter *Stil → Fahrplan* angezeigt.

### Live-Verspätungen (GTFS-Realtime)

Unter *Stil → Live-Verspätungen* lässt sich eine GTFS-Realtime-URL (TripUpdates, Protobuf) eintragen. Der Feed muss Browser-Zugriffe erlauben (CORS-Header). Andernfalls braucht es einen kleinen Proxy, zum Beispiel einen Cloudflare Worker. Für Vorarlberg ist derzeit kein frei zugänglicher GTFS-RT-Feed bekannt. Solange keiner eingetragen ist, zeigt die App Fahrplanzeiten. Im Demo-Modus werden Verspätungen simuliert.

## Veröffentlichen auf GitHub Pages

1. Neues Repository anlegen und diesen Ordner pushen (Branch `main`).
2. *Settings → Pages → Build and deployment → Source:* **GitHub Actions** wählen.
3. Jeder Push startet `.github/workflows/deploy.yml`: Daten bauen, Seite zusammenstellen, veröffentlichen. Zusätzlich läuft der Workflow täglich, damit das Fahrplanfenster aktuell bleibt.
4. Die Adresse ist dann `https://<benutzername>.github.io/<repo>/`.

**Updates aufs iPhone**: Der Workflow setzt bei jedem Deployment eine neue Service-Worker-Version. Die App lädt neue Dateien im Hintergrund und zeigt sie beim nächsten Öffnen an.

## Auf dem iPhone installieren

Seite in **Safari** öffnen → Teilen-Symbol → **Zum Home-Bildschirm**. Die App startet danach im Vollbild mit eigenem Icon.

## Aufbau

```
index.html              App-Hülle, iOS-Meta-Tags
manifest.webmanifest    PWA-Manifest
sw.js                   Service Worker (Offline, Caching)
css/app.css             Design: Glas/Matt, Themes, Größen, Animationen
js/app.js               Ansichten & Navigation (Hash-Router)
js/data.js              Fahrplan laden, Abfahrten, Fahrtverlauf, Suche
js/router.js            Verbindungssuche (Connection Scan Algorithm)
js/realtime.js          GTFS-Realtime-Decoder (ohne Bibliothek)
js/settings.js          Einstellungen & Favoriten (localStorage)
js/gtfs-build.js        GTFS → JSON (läuft in Node und im Browser)
js/demo.js              Demo-Netz
scripts/build-data.mjs  Build-Skript für GitHub Actions
```

Datenformat: `data/stations.json` enthält Stationen und Linien. Für jeden unterschiedlichen Betriebstag gibt es eine Datei `data/day/<hash>.json` mit allen Fahrten und Teilstrecken („Connections“). Daraus berechnet die App Abfahrtstafeln, den Fahrtverlauf und die Routen direkt auf dem Gerät, ohne Server.

Nach Änderungen an App-Dateien, die nicht über den Workflow ausgeliefert werden, `VERSION` in `sw.js` erhöhen.
