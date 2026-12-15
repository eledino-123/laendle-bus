// „Was ist neu“: Neueste Version oben.
// REGEL: Jedes Update mit neuen/geänderten Funktionen bekommt einen NEUEN Eintrag mit höherer `version`.
// Die App zeigt beim nächsten Öffnen alle Einträge, die man noch nicht gesehen hat
// (und den obersten nochmals, falls sein Inhalt nachträglich geändert wurde).
// icon: route | train | seat | sofa | platform | clock | moon | search | calendar | sparkle | star

export const CHANGELOG = [
  {
    version: 14,
    date: '2026-12-15',
    title: 'Neue App: HelpCam',
    app: { name: 'HelpCam', url: 'https://eledino-123.github.io/helpcam/', icon: 'icons/helpcam.png', tagline: 'Die Kamera, die dein bestes Foto findet', button: 'HelpCam ausprobieren' },
    items: [
      ['sparkle', 'Findet dein bestes Foto', 'Tippe auf ✦, halte kurz still – HelpCam scannt die Szene und markiert den schönsten Bildausschnitt mit einem gelben Rahmen.'],
      ['route', 'Zeigt dir, wie du das Handy hältst', '„Bewege dein Handy nach rechts“ – bis das Motiv perfekt in der Mitte ist. Dann zoomt die App selbst rein und gibt dir einen Tipp zum Licht.'],
      ['star', 'Looks, Rahmen & Galerie', '10 Looks, Effekte und Polaroid-Rahmen. In der Galerie siehst du „Was ich sehe / was ich aufnehme“.'],
      ['home', 'Auf den Home-Bildschirm', 'Öffne HelpCam mit dem Knopf unten und füge sie wie Ländle Bus über Teilen → „Zum Home-Bildschirm“ hinzu.'],
    ],
  },
  {
    version: 13,
    date: '2026-12-04',
    title: 'Realistischere Gehzeiten',
    items: [
      ['walk', 'Gehzeiten wie im echten Leben', 'Fußwege rechnen jetzt mit Umwegen über Straßen und Kreuzungen statt mit der Luftlinie. Bei Zügen kommt der Weg vom Eingang zum Bahnsteig dazu, beim Umstieg auf einen Zug mind. 4 min.'],
      ['clock', 'Dein Tempo, dein Puffer', 'Unter Einstellungen → Routen: Gehtempo (gemütlich, normal, zügig) und wie viele Minuten Puffer du an der ersten Haltestelle haben willst.'],
      ['sparkle', 'Haptik am iPhone', 'Das haptische Feedback funktioniert jetzt auch am iPhone (ab iOS 18).'],
    ],
  },
  {
    version: 12,
    date: '2026-12-04',
    title: 'Losgehen & mehr Überblick',
    items: [
      ['walk', 'Wann muss ich los?', 'Startest du an einer Adresse oder deinem Standort, zeigt die App, wann du losgehen musst – mit Gehzeit und 2 Minuten Puffer an der Haltestelle.'],
      ['sparkle', 'Alles seit deinem letzten Besuch', 'Warst du länger nicht in der App, siehst du hier alle Updates seitdem – sauber nach Update gegliedert.'],
      ['platform', 'Gleis-Hinweis bei Zügen', 'Wo die Bahn-Daten kein Gleis enthalten (z. B. Bregenz Bahnhof), steht „Gleis: siehe Anzeige“.'],
    ],
  },
  {
    version: 11,
    date: '2026-12-04',
    title: 'Fenster scrollen richtig',
    items: [
      ['sparkle', 'Nur das Fenster scrollt', 'Bei „Was ist neu“, der Suche und der Zeitauswahl bleibt der Hintergrund jetzt stehen – du scrollst nur im offenen Fenster, bis du es schließt.'],
    ],
  },
  {
    version: 10,
    date: '2026-12-04',
    title: 'Großes Design-Update',
    items: [
      ['sparkle', 'Neuer Tab „Personalisierung“', '8 fertige Designs mit einem Tipp – von „Mitternacht“ über „Sonnig“ bis „Terminal“ – und eine Live-Vorschau, die beim Scrollen mitkommt.'],
      ['moon', 'Neue Stile & Hintergründe', 'Zusätzlich zu Liquid Glass und Matt gibt es OLED (echtes Schwarz) und 8 Hintergrund-Stimmungen wie Polarlicht, Abendrot oder Ozean.'],
      ['star', 'Viel mehr Feinschliff', 'Glas-Unschärfe und -Deckkraft, Eckenradius, 4 Schriftarten, Linienfarben, 12 Akzentfarben, Animations-Stufen und mehr.'],
      ['route', 'Zeitstrahl & Begrüßung', 'Jede Verbindung zeigt einen farbigen Zeitstrahl mit Fahrt- und Gehzeiten. Auf der Startseite begrüßt dich die App – gern mit deinem Namen.'],
      ['calendar', 'Neuer Tab „Einstellungen“', 'Startseite wählen, Haptik, Live-Daten, Updates suchen, Verlauf/Favoriten/Speicher löschen und Infos – alles an einem Ort.'],
    ],
  },
  {
    version: 9,
    date: '2026-12-04',
    title: 'Anschluss-Warnungen',
    items: [
      ['clock', 'Knappe Umstiege', 'Verbindungen mit wenig Umsteigezeit sind jetzt markiert („⏱ Knapper Umstieg“), in der Detailansicht steht, wie viel Zeit bleibt.'],
      ['platform', 'Bereit für Live-Daten', 'Sobald es Echtzeitdaten gibt, warnt die App automatisch: „Anschluss gefährdet“, wenn ein Bus Verspätung hat und der Umstieg nicht mehr reicht.'],
    ],
  },
  {
    version: 8,
    date: '2026-12-04',
    title: 'Mehr Luft',
    items: [
      ['route', 'Abstände bei Routen', 'Die Verbindungen haben jetzt mehr Abstand zueinander – und die Einstellung „Dichte“ wirkt auch auf die Routenliste und Favoriten.'],
      ['sparkle', 'Leiste unten', 'Die Navigationsleiste sitzt wieder wie vorher.'],
    ],
  },
  {
    version: 7,
    date: '2026-12-04',
    title: 'Fehler behoben',
    items: [
      ['seat', 'Direkt nach Bregenz – jetzt wirklich', 'Im Fahrplan 2026 fehlten die Daten für Weiterfahrten im selben Bus. Jetzt findet die App z. B. 186 → 181 → 131 von Mäder bis Bregenz Bahnhof ohne Umstieg.'],
      ['sparkle', 'Akzentfarben im Glas-Stil', 'Die Farbauswahl ist bei „Liquid Glass“ wieder sichtbar.'],
      ['route', 'Leiste unten beim Start', 'Die Navigationsleiste sitzt beim Öffnen der App gleich richtig – ohne erst wischen zu müssen.'],
    ],
  },
  {
    version: 6,
    date: '2026-12-04',
    title: 'Neues Icon & flüssiger',
    items: [
      ['sparkle', 'Neues App-Icon', 'Weißer Standort-Pin auf Schwarz. Tipp: App einmal vom Home-Bildschirm entfernen und neu hinzufügen, damit das iPhone das neue Icon zeigt.'],
      ['seat', 'Direktverbindungen zuverlässig', 'Fahrplandaten werden nach einem Update jetzt immer frisch geladen – so erscheinen z. B. die durchgehenden 186er nach Bregenz auch wirklich.'],
      ['moon', 'Flüssigere Animationen', 'Hintergrund, Glas-Effekt und Live-Anzeige laufen jetzt deutlich ruhiger, auch während der Routensuche.'],
    ],
  },
  {
    version: 5,
    date: '2026-12-04',
    title: 'Sitzen bleiben – jetzt richtig',
    items: [
      ['seat', 'Durchgehende Busse', 'Busse, die mehrmals die Nummer wechseln, werden jetzt erkannt – z. B. 186 → 181 → 131 von Mäder bis Bregenz Bahnhof ohne Umstieg.'],
      ['sofa', 'Bis zum Ziel sitzen', 'Die Suche lässt dich nicht mehr eine Station früher aussteigen, nur um 2 Minuten zu Fuß zu sparen.'],
    ],
  },
  {
    version: 4,
    date: '2026-12-04',
    title: 'Züge & bequemere Routen',
    items: [
      ['train', 'Züge sind da', 'S-Bahn, REX, Railjet & Co. in Vorarlberg fahren jetzt mit – in Abfahrten und Routen, mit Gleis.'],
      ['sofa', 'Nicht nur die schnellste', 'Die Suche zeigt jetzt auch Verbindungen ohne oder mit nur einem Umstieg – z. B. gemütlich mit dem 186er. Oben kannst du filtern.'],
      ['seat', 'Sitzen bleiben', 'Wechselt nur die Liniennummer (z. B. 186 → 181), zählt das nicht mehr als Umstieg.'],
      ['clock', '5-Minuten-Schritte', 'Bei der Zeitauswahl springt − / + jetzt um 5 Minuten, dazu gibt es Schnellknöpfe.'],
    ],
  },
  {
    version: 3,
    date: '2026-12-04',
    title: 'Steige, Details & mehr',
    items: [
      ['platform', 'Steig & Gleis', 'Tippe auf eine Verbindung: Du siehst jeden Schritt, Steig bzw. Gleis, Umstiegszeit und alle Halte.'],
      ['route', 'Route zuerst', 'Die Routensuche ist jetzt der erste Tab und öffnet beim Start.'],
      ['clock', 'Neue Zeitauswahl', 'Tag und Uhrzeit in Ruhe wählen, übernommen wird erst mit „Übernehmen“.'],
      ['moon', 'Auch spätabends', 'Fährt heute nichts mehr, siehst du sofort die ersten Verbindungen am nächsten Morgen.'],
    ],
  },
  {
    version: 2,
    date: '2026-12-03',
    title: 'Adressen & Fahrplan 2026',
    items: [
      ['search', 'Adresssuche', 'Tippe eine Adresse ein und plane die Route von oder bis zur Haustür.'],
      ['calendar', 'Fahrplan 2026 + 2027', 'Die App nimmt automatisch den gültigen Fahrplan – auch über den Fahrplanwechsel.'],
    ],
  },
];

export const WELCOME = {
  title: 'Willkommen bei Ländle Bus',
  items: [
    ['route', 'Route planen', 'Von Haltestelle, Adresse oder deinem Standort – mit Steig und Umstiegen.'],
    ['train', 'Bus & Bahn', 'Alle Busse und Züge in Vorarlberg, auch offline nutzbar.'],
    ['star', 'Deine Favoriten', 'Haltestellen, Linien und Wege mit dem Stern merken. Alles bleibt nur auf deinem Gerät.'],
    ['sparkle', 'Dein Stil', 'Unter „Stil“: Liquid Glass oder Matt, Farbe, Größe und Schrift einstellen.'],
  ],
};
