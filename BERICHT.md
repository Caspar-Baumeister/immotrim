# Immotrim Web: Bericht

## 1. Relaunch auf Firebase (06.11.2026)

### 1.1 Entscheidungen
- Immotrim macht nur noch drei Dinge: Unterlagen hochladen und auslesen, Portfolio mit Kennzahlen sehen, Bankenübersicht herunterladen. Entfernt: Selbstauskunft, Banken, Objekte/Wunschliste, Strategie, Haushalt, Stammdaten, Checkliste, Teilen, Mobile-API, Chat, YouTube-Video.
- Supabase durch Firebase ersetzt. Projekt `immo-2d39f` (umbenannt in „Immotrim“), weil das Google-Konto keine neuen Projekte mehr anlegen darf. Firestore in Frankfurt (`europe-west3`). Nur eine Live-Datenbank, kein Staging.
- Vercel bleibt das Hosting (www.immotrim.com).
- Preismodell: kostenlos 1 Immobilie mit allen Kennzahlen und 3 Dokumentauswertungen im Monat. Plus (Stripe, monatlich oder jährlich): unbegrenzt Immobilien, 300 Auswertungen, Bankenübersicht als PDF. Grundlage: Robins Feedback „erst testen, dann zahlen“.
- Altdaten werden umgezogen: 15 Nutzer (gleiche IDs, Passwörter als bcrypt-Hash, Google-Konten), 12 Objekte, 18 Objektdokumente, Abo-Status. Selbstauskunftsdaten (Ausweise, Kontoauszüge, IBAN, Geburtsdaten) bleiben bewusst zurück.
- iPhone-App folgt in einer eigenen Runde (hängt noch an Supabase).

### 1.2 Neu
- Dashboard: Kennzahlen plus Karte „Was dein Vermögen gerade bewegt“ (Tilgung, Cashflow, Wertsteigerung, Inflation auf die Schulden, Eigenkapitalhebel, Mieterhöhung, Nachbeleihung bis 80 %).
- Bankenübersicht `/bankuebersicht`: Kacheln (Marktwert, Restschuld, Eigenkapital, Beleihungsauslauf, Ø Zins, Jahreskaltmiete, Kapitaldienst, Kapitaldienstdeckung, Bruttomietrendite, Cashflow, Wohnfläche) und Objekttabelle, Stand heute, ohne Prognosen. PDF im A4-Querformat.
- Restschuld überall monatsgenau (vorher Jahresende, wich von der App ab).
- Konto: Name für die Bankenübersicht, Stripe-Kundenportal (Rechnungen, Kündigung), Konto selbst löschen (kündigt Stripe-Abo, löscht Daten, Dateien und Login).
- Neue Startseite („Mach deine Immobilien so übersichtlich wie Aktien“, sechs Kräfte, Diagramm-Karussell), neue Preisseite, Datenschutzerklärung für Firebase, Adresse Dernburgstraße 7.
- Google-Login läuft über immotrim.com (Rewrite `/__/auth`), OAuth-Client um beide Domains ergänzt. Firebase-Mails auf Deutsch, Absendername Immotrim.

### 1.3 Getestet (lokal gegen Firebase-Emulatoren)
Registrierung, Login per Session-Cookie, Immobilie anlegen, bearbeiten, löschen, Gratis-Grenze ab der zweiten Immobilie, Upload direkt in den Speicher, KI-Auslesen mit Gemini (Kaltmiete, Wohnfläche, Baujahr aus Test-PDF), Download, Bankenübersicht als HTML und PDF, Kontolöschung, Umzugsskript mit dem echten Export (15/15 Nutzer, 12 Objekte, 18/18 Dokumente). `tsc` sauber, `next build` läuft durch.
Nicht getestet: Stripe-Checkout (Klick vom Sicherheitsfilter blockiert, Code unverändert bis auf den Datenzugriff), bcrypt-Passwörter (der Emulator kann keine importierten Hashes prüfen; live ist das der offizielle Weg).

### 1.4 Stolpersteine
- Firebase-Emulatoren brauchen JDK 21 (`/opt/homebrew/opt/openjdk@21`) und laufen auf eigenen Ports (9299, 8288, 9399, UI 4100), weil auf den Standardports ein anderes Projekt läuft.
- `Firestore.settings()` darf nur einmal laufen; Flag auf `globalThis`.
- Eigene Aktions-URL für Passwort-Mails hat Firebase abgelehnt; nach dem Go-live erneut versuchen (`https://www.immotrim.com/__/auth/action`).

### 1.5 Go-live (06.11.2026, abends)
- Storage-Bucket `immo-2d39f.firebasestorage.app` in europe-west3 angelegt (Produktionsmodus, danach eigene Regeln deployt).
- `scripts/go-live.sh` lief komplett: Regeln, Export, Umzug (15 Konten, 12 Objekte, 18 von 18 Dokumenten), `FIREBASE_SERVICE_ACCOUNT` in Vercel (Production), Push auf main.
- Vercel-Projekt ist `immotrim-ypn7` im Team `caspar-baumeister-team`; lokal jetzt per `vercel link` verknüpft.
- Stolperstein: Nach dem ersten Deploy lieferten alle Seiten mit Auth 500. `firebase-admin` 14 zieht `jwks-rsa` 4, das die reine ESM-Bibliothek `jose` 6 per `require` lädt; die Vercel-Laufzeit kann das nicht (lokal mit Node 24 ging es). Fix: `overrides` auf `jwks-rsa@^3.2.0` (nutzt `jose` 4). Mit `node --no-experimental-require-module` lokal nachgestellt und geprüft.
- Live geprüft: Startseite, Login, Registrieren, Rechtstexte antworten 200, `/dashboard` leitet ohne Sitzung auf den Login.

### 1.6 Offen
1. Mit eigenem Konto (Passwort und Google) einloggen, Bankenübersicht-PDF und Checkout prüfen.
2. Eigene Aktions-URL für Passwort-Mails (`https://www.immotrim.com/__/auth/action`) noch einmal versuchen.
3. Supabase-Projekte erst löschen, wenn alles läuft; `.migration/` danach löschen. Service-Account-JSON aus Downloads an einen sicheren Ort verschieben.
4. Stripe: Robins Abo kündigen und erstatten, Kunden-E-Mails (Rechnungen, Verlängerungserinnerung) einschalten.
5. iPhone-App auf Firebase und den neuen Funktionsumfang umbauen.
6. Lint-Fehler (`any`) in alten Diagramm-Komponenten aufräumen.

## 2. Update: Landingpage im Pairspace-Stil, Kündigen und Widerrufen (07.11.2026)

### 2.1 Landingpage
- Dunkel wie joinpairspace.com, Tokens im Scope `.landing` (`globals.css`), damit Diagramme und Preiskarten ohne Änderung mitziehen. Gilt für `/`, `/pricing`, `/kuendigen`, `/widerrufen`. App und Rechtstexte bleiben hell.
- Aufbau: große linksbündige Headline, Dashboard-Fenster mit Demo-Portfolio (Kennzahlen zählen hoch, Kräfte füllen sich, Diagramm wächst), Erklärvideo, Bierdeckel gegen Kräfte-Balken, sechs Kräfte, Upload-Loop, Grafik-Karussell, Bank-Loop, drei Versprechen plus Karte mit echten Stripe-Preisen.
- Videos mit Remotion in `~/Code/immotrim-promo` (eigenes Repo, Vorlage pairspace-promo): `immotrim-promo.mp4` (31 s, 4,3 MB), `upload.mp4` und `bank.mp4` (je 9 s, nahtlose Loops). `npm run render` dort schreibt direkt nach `public/video`. Demo-Zahlen stehen in `src/components/landing/demo.ts` und im Video gleich.
- `HowItWorksSteps` und die alten Landing-Animationen (Selbstauskunft, Schritte) gelöscht.

### 2.2 Kündigen und Widerrufen (§ 312k, § 356a BGB)
- Fehlte bisher, ist für ein online verkauftes Abo an Verbraucher Pflicht. Portiert von Pairspace: `/kuendigen` und `/widerrufen` ohne Anmeldung, Links in jedem Footer und auf `/account`.
- `POST /api/vertrag`: prüft die Eingaben, höchstens 5 Versuche pro IP in 10 Minuten, speichert `contractRequests/{id}`, kündigt ein Stripe-Abo zum Periodenende, wenn die Mail zu einem Konto mit Abo gehört. Widerrufe erstattest du von Hand.
- Eingangsbestätigung per Mail über Resend (`src/lib/mail.ts`), Kopie an dich. **Ohne `RESEND_API_KEY` geht keine Mail raus**, die Erklärung steht dann nur auf der Seite und in Firestore (`mail.person = "not-configured"`). Das Gesetz verlangt die Bestätigung per Mail, siehe Offen.
- Datenschutz um Abschnitt 8a und Resend ergänzt.
- Lokal getestet: gültige Kündigung und gültiger Widerruf gespeichert, Name und Datum werden geprüft, Rate-Limit greift. Die automatische Kündigung bei Stripe ist nicht live getestet.

### 2.3 Stripe-Konto wird geteilt
- Pairspace, inredia und Immotrim hängen am selben Stripe-Konto, jeder Webhook bekommt alle Events. Der Immotrim-Webhook hätte für Käufe in Pairspace über `metadata.user_id` Dokumente in Firestore angelegt. Jetzt zählt nur noch eine uid, die in Immotrims Firebase Auth existiert (`isImmotrimUser`). Geprüft: Live-Firestore hat 15 Nutzer und 15 Dokumente, nichts Fremdes.
- Die Gegenrichtung (Pairspace bekommt Immotrim-Events) ist als eigene Aufgabe angelegt.

### 2.4 Live (07.11.2026)
- Auf Caspars OK auf main gebracht, Startseite, Preise, Kündigen, Widerrufen und Videos antworten live mit 200.
- Mails: Resend-Schlüssel von Pairspace (darf nur senden) als `RESEND_API_KEY`, Absender `MAIL_FROM = Immotrim <immotrim@joinpairspace.com>`, weil immotrim.com in Resend noch keine Domain ist. Live getestet mit einem Widerruf auf Caspars Adresse: beide Mails `sent`, Testeintrag danach gelöscht.
- Robin: Abo gekündigt und erstattet (von Caspar).

### 2.5 Offen
1. Mit eigenem Konto einloggen (Passwort und Google), PDF und Checkout prüfen.
2. Später: immotrim.com in Resend als Domain anlegen (braucht Caspars Resend-Login), dann `MAIL_FROM` auf `Immotrim <hallo@immotrim.com>` umstellen. DNS-Einträge setze ich per Vercel-CLI.
3. Stripe-Kundenmails (Rechnungen, Verlängerungserinnerung) einschalten.
4. Danach Supabase-Projekte und `.migration/` löschen, Service-Account-JSON aus Downloads wegräumen.
5. iPhone-App vor jeder neuen Einreichung auf Firebase umstellen.

## 3. Update: Hero mit 3D-Graph, App-Leiste statt Seitenleiste (08.11.2026)

### 3.1 Hero
- Nach dem Vorbild resend.com: Text links, rechts ein eigenes 3D-Objekt im Spotlight, Hero füllt den Bildschirm. Das Objekt ist ein gestapelter Balkengraph mit einer Linie über der vorderen Reihe (`src/components/landing/hero-graph-scene.ts`, three.js). Wächst einmal hoch, atmet danach wie ein Live-Chart, schwenkt langsam, folgt der Maus, lässt sich ziehen. Das Schild „Vermögenszuwachs +54.850 € im Jahr“ hängt am Ende der Linie.
- three.js lädt erst nach dem Seitenaufbau (`HeroGraph.tsx`, dynamischer Import), die Schlagzeile wartet nicht darauf. Außerhalb des Bilds und bei verstecktem Tab steht die Animation. Bei reduzierter Bewegung steht sofort das Endbild. Ohne WebGL bleibt die Fläche leer.
- Das Dashboard-Fenster steht jetzt als eigener Abschnitt direkt unter dem Hero, sonst ist die Seite unverändert.

### 3.2 App
- Seitenleiste und `MobileNav` gelöscht. `TopBar` ist jetzt die App-Leiste: Logo, Übersicht und Immobilien nebeneinander, dann Seitentitel (unter md eine eigene Zeile), Kennzahlen-Chips ab xl, Plus oder Upgrade, Nutzermenü. Klebt beim Scrollen oben.
- Bankenübersicht ist ein Button oben rechts in der Übersicht, die alte Karte unten ist weg. Auf `/bankuebersicht` bleibt „Übersicht“ markiert, auf `/property/*` „Immobilien“.
- Das Dashboard-Fenster der Landingpage zeigt dieselbe Leiste und denselben Button.
- Lokal gegen die Emulatoren geprüft: Übersicht, Objekt, Bankenübersicht, Handybreite ohne waagerechtes Scrollen.

### 3.3 Live (08.11.2026)
- Commit d1f6875 nach Caspars OK auf main, Vercel-Produktion Ready. Geprüft auf www.immotrim.com: Startseite ohne Login liefert den Hero und den Graph-Code aus, Seiten antworten mit 200, `/dashboard` leitet ohne Login um. Eingeloggt: App-Leiste ohne Seitenleiste, Button führt auf `/bankuebersicht`.
- Das Rendern des Graphen ist in der Vorschau desselben Commits geprüft. Auf der Live-Domain leitet die Startseite eingeloggte Nutzer aufs Dashboard um, deshalb dort nicht im Browser gesehen.
- Offen: Entscheidung, ob das Dashboard-Fenster unter dem Hero bleibt.

## 4. Update: Dunkle App, heutiger Gewinn, Abo-Seite, neues Logo (08.11.2026)

### 4.1 Design
- Die Farben der Landingpage sind jetzt das einzige Theme (`:root` in `globals.css`), damit auch Menüs und Dialoge dunkel sind. Das betrifft die ganze Website: App, Login, Registrierung, Rechtstexte, Ratgeber.
- Textstile wie auf der Landingpage: nur noch Geist (Sora entfernt), Überschriften in `--ink`, keine Großbuchstaben-Labels, helleres Violett `--violet` für Text. Abläufe und Layout unverändert.
- Bewusst hell geblieben: die Bankenübersicht selbst (Vorschau und PDF), weil sie für Banken gedruckt wird.

### 4.2 Heutiger Gewinn
- Abschnitt oben im Dashboard (`TodayGain.tsx`, `calculateDailyGain` in `forces.ts`): die vier Kräfte aus „Was dein Vermögen gerade bewegt“, geteilt durch die Tage des Jahres. Die Summe ist die Summe der gerundeten Zeilen, die Zeilen gehen also immer auf.
- Das ist ein rechnerischer Wert, keine Tagesbuchung. Der Text im Abschnitt sagt das: aufs Konto fließt nur der Cashflow, Wertsteigerung und Inflation beruhen auf Annahmen.

### 4.3 Abo-Seite
- Wer eingeloggt ist, sieht auf `/pricing` keinen 0-€-Plan mehr, sondern nur Plus monatlich und jährlich, dazu „Zurück zur App“ statt „Kostenlos starten“. Gilt für alle Wege dorthin (PDF, zweite Immobilie, Upgrade-Link). Ausgeloggt bleibt die Seite wie sie war.

### 4.4 Logo
- Neu: Dach über drei steigenden Balken, der letzte grün (Caspars Wahl, Entwurf D). Datei `public/immotrim-mark.svg`, bewusst neuer Name, weil `next/image` den alten Pfad cacht. Favicon `src/app/icon.png` auf dunkler Kachel.
- In `~/Code/immotrim-promo` ebenfalls getauscht, `immotrim-promo.mp4`, `bank.mp4` und `poster-bank.jpg` neu gerendert.
- Offen: Die iPhone-App hat ihr eigenes Icon, das ist nicht angefasst.

## 5. Update: Livegang, Supabase gelöscht, Tickets (02.12.2026)

### 5.1 Live und aufgeräumt
- Dunkles Design (Abschnitt 4) und die App-Schnittstellen `/api/mobile/*` samt Upload-Seite `/hochladen` sind seit 02.12. auf main und live (Merge von `relaunch-firebase` und `mobile-firebase`).
- Umzug geprüft (nur Anzahlen, nur lesend): Firebase hat 15 Konten, 12 Immobilien, 18 Dokumente mit Dateien, wie beim Umzug am 06.11. Stripe: zwei aktive Immotrim-Abos (9,99 € im Monat, 99 € im Jahr), beide mit Firebase-Konto verknüpft, zwei gekündigt.
- Supabase-Projekte „Immotrim“ und „Immotrim Staging“ nach Caspars OK gelöscht. Damit sind auch die 32 alten Selbstauskunft- und Wunschlisten-Dateien weg, die bewusst nicht umgezogen wurden. Das Supabase-Projekt „shipreels“ gehört zu einem anderen Vorhaben und bleibt.

### 5.2 Tickets (Branch `tickets`, Vorschau, noch nicht live)
- Ein Ticket fasst Änderungen an einer oder mehreren Immobilien zusammen. Vorlagen: Handwerker, Mietänderung, Einmalzahlung (Einnahme oder Ausgabe), Sondertilgung, Modernisierung, Mietausfall, Kosten ändern. Steuerlich: sofort absetzen, auf 2 bis 5 Jahre verteilen (§ 82b EStDV), über die AfA, nicht absetzbar; Einnahmen steuerpflichtig oder nicht.
- Entwurf und Buchen (Caspars Wahl): Ein Entwurf ist nur Vorschau. Gebuchte Tickets zählen in Dashboard, Immobilien-Analyse, Immobilienseite und Bankenübersicht.
- Rechenweg (`src/features/tickets/engine.ts`): pro Kalenderjahr Änderungen an Cashflow, steuerlichem Ergebnis, Restschuld, Tilgung und Kaltmiete. Die Portfolio-Projektion addiert sie, so stecken gebuchte Tickets in allen Grafiken. Die Zahlen „heute“ nutzen Miet- und Kostenänderungen, die schon begonnen haben (`effectiveInputs`). Steuerwirkung mit dem Grenzsteuersatz der Immobilie, ohne Steuerangaben angenommen 35 %. Sondertilgung: Rate bleibt, die gesparten Zinsen tilgen zusätzlich. Warnung bei anschaffungsnahen Herstellungskosten (über 15 % des Gebäudewerts netto in den ersten drei Jahren).
- Editor `/tickets/[id]`: Vorlagen links, rechts vorher und nachher für jede betroffene Immobilie oder das Portfolio, Steuer im ersten Jahr und danach, Cashflow über 10 Jahre als Grafik.
- App-Schnittstelle: `/api/mobile/tickets` (GET, POST) und `/api/mobile/tickets/{id}` (PATCH, DELETE). Daten unter `users/{uid}/tickets/{id}`. Beim Löschen einer Immobilie verschwinden ihre Positionen aus allen Tickets.
- Geprüft: Rechenfälle mit festen Zahlen (zum Beispiel 6.000 € Handwerker sofort bei 42 %: 2.520 € Steuerersparnis; verteilt auf 3 Jahre: 840 € pro Jahr; 20.000 € Sondertilgung: Restschuld nach 10 Jahren 27.022 € niedriger), lokal im Browser gegen die Emulatoren Ticket angelegt, gebucht, im Dashboard und auf der Immobilienseite gesehen, Handybreite ohne waagerechtes Scrollen. `tsc` und `eslint` sauber.
- Grenzen: Die Grafiken der Immobilienseite rechnen ab Kauf und nehmen die heutigen Werte (also eine gebuchte Mietänderung) für alle Jahre. Eine Sondertilgung ändert die Restschuld in den Zahlen „heute“ noch nicht, nur in der Projektion.

## Update: Tickets live, echte Daten (19.12.2026)

- Branch `tickets` auf main, live auf www.immotrim.com. Live geprüft: `/api/mobile/tickets` liefert Caspars sechs gebuchte Tickets.
- Caspars Konto mit seinen Belegen abgeglichen: Hausgeld aus den Wirtschaftsplänen (Fürbringer 48/57, Münchener 108/150, Stockholmer 37/19), Stockholmer Kredit 158.900 € zu 3,52 %, Fürbringer Zins 3,96 %. Sicherung der alten Werte in `.backup/` (nicht im Repo).
- Fix: `/api/mobile/bank-overview` gab 502, weil Chromium für diese Route nicht mit ausgeliefert wurde. Route in `outputFileTracingIncludes` ergänzt.
