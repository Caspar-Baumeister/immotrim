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

## 6. Update: Vergleich mit dem S&P 500 im Dashboard (19.12.2026)

### 6.1 Was neu ist
- Abschnitt „Dein Geld im Vergleich zum S&P 500“ in der Übersicht, nur Website: unterm Strich investiert, Immobilien heute, derselbe Geldfluss im S&P 500, dazu die Linien seit dem ersten Kauf.
- Abschnitt „Rendite nur aus der Miete“: EK-Rendite aus Miete heute, S&P 500 pro Jahr seit dem Einstieg, Brutto- und Netto-Mietrendite, darunter Balken pro Kalenderjahr gegen den S&P 500.
- Die Karten „Brutto-Mietrendite“ und „Eigenkapitalrendite“ sind aus dem Kennzahlen-Raster in diesen Abschnitt gewandert. Die EK-Rendite teilt jetzt durch Eigenkapital, Kaufnebenkosten und Tickets, vorher ohne Tickets.

### 6.2 Rechenweg (`src/features/benchmark/calculations.ts`)
- Monat für Monat ab Kreditbeginn bis heute, nur Vergangenheit. Geld rein: Eigenkapital und Kaufnebenkosten im ersten Monat, Zahlungen aus gebuchten Tickets, Monate, in denen die Miete Kosten und Rate nicht deckt. Geld raus: Überschüsse und einmalige Einnahmen. Pro Monat über alle Immobilien verrechnet.
- Immobilien stehen mit dem Kaufpreis (plus gebuchte Modernisierungen) minus Restschuld. Keine Wertsteigerung, kein geschätzter Marktwert (Caspars Vorgabe vom 19.12.). Kaufnebenkosten und Reparaturen sind damit weg, deshalb liegt die Linie unter den Einzahlungen.
- S&P 500: dieselben Beträge im selben Monat zum Monatsschlusskurs gekauft oder verkauft, Wert heute zum letzten Kurs. Kurs: iShares Core S&P 500 UCITS ETF (Acc) auf Xetra in Euro, thesaurierend, also mit Dividenden und Währung.
- Rendite aus Miete pro Jahr: Kaltmiete minus Leerstand, nicht umlagefähige Kosten, Rücklage und die Zinsen des Monats, geteilt durch das im Schnitt eingesetzte Geld (Eigenkapital, Kaufnebenkosten, Tickets). Angebrochene Jahre sind nicht hochgerechnet, der S&P 500 läuft über dieselben Monate.
- Restschuld wie in `currentLoanState`, ohne Sondertilgung stimmt sie mit der Karte „Restschuld“ überein. Eine gebuchte Sondertilgung senkt sie hier sofort, in den Zahlen „heute“ noch nicht.
- Alles vor Steuern.

### 6.3 Kursdaten
- `src/lib/data/benchmark.ts` holt die Monatskurse von Yahoo (`SXR8.DE`), sechs Stunden zwischengespeichert, nur für eingeloggte Nutzer über `sp500SeriesAction`. Schlägt das fehl, greift die Kopie im Repo (`src/features/benchmark/sp500-eur.json`, Stand 18.12.2026); die Fußnote zeigt dann „gespeicherter Stand“.
- Kurse gibt es ab Juni 2010. Für frühere Käufe fällt die S&P-Seite weg, mit Hinweis.

### 6.4 Geprüft
- Lokal gegen die Emulatoren mit einem Testkonto und einer Kopie von Caspars drei Immobilien und sechs Tickets: Teile der Einzahlungen ergeben die Summe, Kaufpreise minus Restschuld stimmen mit `currentLoanState` auf den Euro, EK-Rendite heute von Hand nachgerechnet. Desktop und Handybreite ohne waagerechtes Scrollen. `tsc`, `eslint` und `next build` sauber.
- Nicht geprüft: der Kursabruf von Vercel aus (Yahoo kann Rechenzentren abweisen, dann greift die Kopie), Käufe vor 2010, Sondertilgung im Browser.

### 6.5 Übersicht ohne Schätzwerte, mit Steuer (Caspars Vorgabe, 19.12.2026)
- Wertsteigerung, geschätzter Marktwert und Inflation sind aus der Übersicht raus: „Heutiger Gewinn“ und „Was dein Vermögen gerade bewegt“ zeigen Tilgung, Cashflow vor Steuern und die Steuer auf die Vermietung. Die Summe ist damit nach Steuern.
- Steuer (`forces.ts`): Miete nach Leerstand minus AfA, Zinsen der nächsten zwölf Raten und nicht umlagefähige Kosten, mal Grenzsteuersatz. Nur Objekte mit Steuerangaben. Einmalige Abzüge aus Tickets sind nicht enthalten, weil auch der Cashflow dort laufend gerechnet ist.
- Karten: „Kaufpreise gesamt“ statt „Portfolio-Wert“, „Eigenkapital im Bestand“ ist Kaufpreise minus Restschuld, „Restschuld zu Kaufpreis“ statt „Beleihungsauslauf“. Eigenkapitalhebel vor Steuern ohne Wertsteigerung, Nachbeleihung bis 80 % der Kaufpreise.
- Grafiken unten: Vermögensaufbau ohne Wertwachstum, „Kaufpreise und Schulden“ mit gleichbleibendem Kaufpreis. Die Cashflow-Grafik rechnet weiter mit der erwarteten Mietentwicklung.
- EK-Rendite aus Miete zeigt zusätzlich den Wert nach Steuern. Der Vergleich mit dem S&P 500 bleibt vor Steuern.
- Nicht angefasst: Immobilienseite, Immobilien-Analyse, Bankenübersicht und Landingpage rechnen und werben weiter mit Wertsteigerung, die iPhone-App ebenso.

### 6.6 Live (19.12.2026)
- Nach Caspars OK auf main.

### 6.7 Offen
- Die Vergangenheit ist nur so gut wie die Daten: Die Fürbringerstraße zählt seit 11/2024 mit 1.390 € Miete, obwohl Caspar bis Mitte 2026 selbst dort wohnte. Dafür fehlt ein Ticket oder ein anderer Kreditbeginn.
- Frage an Caspar: Wertsteigerung auch aus Immobilienseite, Immobilien-Analyse und Landingpage nehmen?
- iPhone-App hat den Abschnitt nicht.

## Update: Fairer S&P-500-Vergleich (19.12.2026)

- Beide Seiten bekommen dasselbe Geld: Eigenkapital, Kaufnebenkosten, Tickets und Monate mit Zuzahlung, jeweils im echten Monat.
- Überschüsse aus der Miete zählen als Ertrag der Immobilien. Der ETF gibt nichts ab.
- Die Rücklage zählt nicht als Kosten, weil echte Reparaturen als Tickets drin sind. Für die Vergangenheit gibt es keinen pauschalen Leerstand.
- Selbst bewohnte Monate (Fürbringer, Feb. 2025 bis Juni 2026) zählen mit der eingetragenen Miete als gesparte Miete. So hat Caspar es entschieden.
- EK-Rendite aus Miete: echte letzte 12 Monate statt der Prognose.
- Jede Karte und jede Zeile erklärt sich beim Drüberfahren.
- Stand live: 195.039 € aus eigener Tasche, die Immobilien stehen bei 143.101 € (Kaufpreis minus Restschuld 110.204 € plus Überschüsse 32.897 €), der S&P 500 bei 227.952 €. Der Hauptgrund für den Abstand sind die Kaufnebenkosten von 72.735 €.
- Seit 19.12.2026 gibt es den Schalter „Mit Steuern (AfA)“, standardmäßig aus. Ist er an, zählt bei den Immobilien jeden Monat die Steuerwirkung: Miete minus AfA, Zinsen, nicht umlagefähige Kosten und absetzbare Tickets, mal Steuersatz. Der S&P 500 bleibt ohne Steuer, weil nichts verkauft ist. Die Vorabpauschale ist nicht gerechnet.
  Stand: insgesamt 3.189 € Steuer, bei 16.865 € AfA. Stockholmer zahlt 3.680 €, Münchener spart 6.929 € (Sanierung sofort abgesetzt), Fürbringer zahlt 6.438 €.
  Offen: Bei der Fürbringer wird die gesparte Miete aus der Zeit der Eigennutzung wie Mieteinnahme versteuert. Richtig wäre für diese Monate keine Steuer. Dafür fehlt eine Angabe „Eigennutzung von bis“.
- Seit 20.12.2026 gibt es einen Ausblick mit Auswahl Heute, 5, 10 oder 20 Jahre (Standard 10). Die Mieten bleiben wie heute, gebuchte Änderungen gelten. Es gibt keine Mieterhöhung, keine Wertsteigerung und kein neues Geld. Der Kredit wird planmäßig getilgt. Der S&P 500 wächst mit 10 % pro Jahr (`SP500_OUTLOOK_RETURN`).
  Überschüsse und Minus werden jetzt über das ganze Portfolio verrechnet. Das Minus der Münchener zählt also nicht mehr als neues Geld.
  Stand 2036 ohne Steuern: 194.906 € aus eigener Tasche, die Immobilien stehen bei 385.056 €, der S&P 500 bei 590.903 €. Mit Steuern stehen die Immobilien bei 336.195 €.
- Seit 20.12.2026 werden die Überschüsse auf der Immobilienseite sofort im selben S&P-500-ETF angelegt. Der Abstand ist derselbe, als würde man sie auf beiden Seiten entnehmen, die Endwerte sind aber realistisch.
  Im Ausblick gehen pauschaler Leerstand (117 € im Monat) und Rücklage (226 € im Monat) ab. Die Rücklage steht dort für Reparaturen ohne Ticket. Die AfA endet, wenn die Bemessungsgrundlage aufgebraucht ist (wichtig bei Certas 6,25 % und 7,69 %).
  Statt Fußnoten gibt es kurze Hinweise zum Drüberfahren.
  Stand 2036 vor Steuern: Immobilien 466.862 €, S&P 500 590.903 €. Nach Steuern stehen die Immobilien bei 617.952 €.
- Seit 20.12.2026 gibt es den Schalter Entnehmen/Anlegen, Standard ist Entnehmen. Beim Entnehmen bleiben die Überschüsse als Geld liegen. Der S&P 500 verkauft im selben Moment denselben Betrag. Darauf fällt Kapitalertragsteuer an: 26,375 % auf den Gewinn, 30 % Teilfreistellung, 2.000 € Freibetrag im Jahr (Caspar ist zusammen veranlagt), Durchschnittskosten als Kaufpreis.
  Die AfA läuft auf Caspars Wunsch ohne Ende weiter (Annahme: Verkauf oder Ehegattenschaukel).
  Stand 2036 mit Steuern (29 %) und Entnehmen: Immobilien 400.218 €, S&P 500 414.166 € (darin 5.769 € Kapitalertragsteuer).
