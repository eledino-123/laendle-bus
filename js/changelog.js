// „Was ist neu“: Neueste Version oben. Bei jedem Update einen Eintrag ergänzen –
// die App zeigt beim nächsten Öffnen automatisch alle Einträge, die man noch nicht gesehen hat.
// icon: route | train | platform | clock | moon | search | calendar | sparkle | star

export const CHANGELOG = [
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
    ['calendar', 'Alle Busse', 'Der komplette VMOBIL-Fahrplan, auch offline nutzbar.'],
    ['star', 'Deine Favoriten', 'Haltestellen, Linien und Wege mit dem Stern merken. Alles bleibt nur auf deinem Gerät.'],
    ['sparkle', 'Dein Stil', 'Unter „Stil“: Liquid Glass oder Matt, Farbe, Größe und Schrift einstellen.'],
  ],
};
