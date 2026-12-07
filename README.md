# Fidoma PMS

Eigenständiges Property-Management-System für Zimmer, Reservierungen, Housekeeping,
Belegungsplan und Tourismusstatistik. Das PMS hat eine eigene Datenbank und Anmeldung.
Es greift ausschließlich über die versionierte REST-API auf Haben zu.

Die Anzahl einer Reservierungsposition wird zunächst aus Anreise und Abreise berechnet
und kann für Pauschalen vor dem Erstellen des Rechnungsentwurfs geändert werden.
Ein Zahlenfeld am Preis ermöglicht die schnelle, genaue Eingabe auf Touch-Geräten.
Zimmer besitzen beliebig viele Belegungspreise; die höchste Personenzahl bestimmt
automatisch die maximale Belegung. Bei der Reservierung schlägt das PMS den Preis für
die gewählte Personenzahl vor und speichert den tatsächlich vereinbarten Preis
dauerhaft an der Reservierungsposition.

## Verbindung zu Haben

In Haben unter **Einstellungen → KI-Assistenten und API** ein eigenes Token für das
PMS anlegen. Benötigt werden diese Rechte:

- `kontakte:lesen` und `kontakte:schreiben`
- `artikel:lesen`
- `rechnungen:lesen` und `rechnungen:entwuerfe`

Rechnungen werden mit `externalSource = pms` und der Reservierungs-ID als
`externalId` angelegt. Wiederholte Anfragen erzeugen dadurch keine zweite Rechnung.
Änderungen an einer Reservierung aktualisieren den verknüpften Rechnungsentwurf.
Nach dem Festschreiben der Rechnung kann die Reservierung nicht mehr geändert werden;
dafür ist eine Korrektur oder ein Storno in Haben nötig.
Entwurf und festgeschriebene Rechnung zeigt PMS aus den API-Daten mit Positionen,
Summen und Zahlungsstand an. Festschreiben, Original-PDF, Versand, Storno und
Zahlungsabgleich bleiben in Haben.

## Start mit Docker

```sh
cp .env.example .env
openssl rand -base64 32   # als BETTER_AUTH_SECRET in .env eintragen
docker compose up --build
```

Das PMS ist danach unter <http://localhost:3300> erreichbar. Beim ersten Aufruf wird
mit `PMS_SETUP_CODE` das unabhängige PMS-Konto angelegt.

Für Tests im lokalen Netzwerk kann `PMS_BIND_ADDRESS=0.0.0.0` gesetzt werden. Dann
ist die App über `http://<IP-DES-RECHNERS>:3300` erreichbar; `BETTER_AUTH_URL` muss
auf dieselbe Netzwerkadresse zeigen. Zusätzliche lokale Adressen werden kommasepariert
in `BETTER_AUTH_TRUSTED_ORIGINS` eingetragen, beispielsweise
`http://localhost:3300,http://192.168.2.73:3300`.

Beim lokalen Docker-Betrieb verbindet sich PMS über das interne
`haben-preview_default`-Netz mit der laufenden Haben-Vorschau. Ein abweichendes
gemeinsames Docker-Netz wird mit `HABEN_DOCKER_NETWORK` angegeben. Für eine extern
betriebene Haben-Instanz wird stattdessen deren HTTPS-Adresse in `HABEN_API_URL`
eingetragen und `HABEN_API_HOST` entfernt. Der abweichende Host-Header ist nur
für den Hostschutz des lokalen Vite-Entwicklungsservers nötig.

## KI-Rezeption testen

Die interne KI-Rezeption verwendet das OpenAI Agents SDK und die Realtime API.
Sie ist nur nach der PMS-Anmeldung sichtbar und kann ausschließlich Zimmerverfügbarkeit
und Preise lesen. Reservierungen, Kontakte und Rechnungen werden nicht verändert.

Diese Werte werden in `.env` konfiguriert:

```dotenv
OPENAI_API_KEY=sk-...
OPENAI_REALTIME_MODEL=gpt-realtime-2.1
OPENAI_REALTIME_VOICE=marin
AI_RECEPTION_WRITE_MODE=disabled
```

`OPENAI_API_KEY` bleibt im PMS-Backend. Der Browser erhält für jede Realtime-Sitzung
nur einen kurzlebigen Schlüssel. Modell und Stimme können ohne Codeänderung
gewechselt werden.

Schreibende Reservierungswerkzeuge sind standardmäßig deaktiviert. Sie dürfen nur
in einer nachweislich isolierten Umgebung aktiviert werden:

```dotenv
AI_RECEPTION_WRITE_MODE=test
```

Vor dem Aktivieren müssen `DATABASE_URL`, `HABEN_API_URL` und `HABEN_API_TOKEN`
auf nichtproduktive Testsysteme zeigen und es dürfen nur Testzimmer verwendet
werden. Neue KI-Testreservierungen akzeptieren ausschließlich synthetische Gäste
mit einer E-Mail-Adresse unter `@example.test`. Ist diese Trennung nicht sicher
nachgewiesen, bleibt der Wert `disabled`.

Nach einer Änderung der Variablen die Anwendung neu bauen und starten:

```sh
docker compose up --build -d
```

Danach unter <http://localhost:3300> anmelden und unten rechts **KI-Rezeption** öffnen.
Text und Sprache verwenden dasselbe Chatfenster und denselben flüchtigen Verlauf.
Zum Sprechen das Mikrofonsymbol neben der Texteingabe aktivieren und den
Mikrofonzugriff erlauben. Das Mikrofon gilt jeweils für eine Spracheingabe und
wird danach automatisch ausgeschaltet. Es wird ebenfalls nach 30 Sekunden ohne
erkannte Sprache oder beim Wechsel in einen anderen Tab ausgeschaltet. Eine
Sitzung ohne Aktivität wird nach 10 Minuten vollständig beendet. Zum Beispiel:

- „Welche Zimmer sind vom 10. bis 12. Januar 2027 für zwei Personen frei?“
- „Was kosten drei Übernachtungen für zwei Personen?“

Im Sprachmodus zeigt das Fenster die erkannten Aussagen und gesprochenen Antworten
als flüchtigen Gesprächsverlauf an. Die KI antwortet bewusst kurz und führt interne
Preis- oder Verfügbarkeitsabfragen ohne zusätzliche Ansage aus.

Mikrofonzugriff funktioniert auf `localhost` oder über HTTPS. Bei einem Aufruf über
eine ungesicherte HTTP-Adresse im lokalen Netzwerk bleibt das Mikrofon deaktiviert,
der Textchat funktioniert weiterhin. Der Chat bleibt während der Sitzung nur im Arbeitsspeicher des Browsers und wird
beim Beenden verworfen. Das PMS speichert weder Audiodateien noch Gesprächsverläufe;
auch SDK-Tracing ist für diese Sitzungen deaktiviert.

### Reservierungen im isolierten Testmodus

Im Testmodus stehen zusätzlich diese KI-Funktionen zur Verfügung:

- `reservierung_vorbereiten` und `reservierung_bestaetigen`
- `reservierung_suchen`
- `aenderung_vorbereiten` und `aenderung_bestaetigen`
- `stornierung_vorbereiten` und `stornierung_bestaetigen`

Jede Änderung erzeugt zuerst einen unveränderlichen Vorschlag mit Action-ID,
SHA-256-Payload-Hash, Ablaufzeit und Bindung an den angemeldeten Mitarbeiter.
Der Vorschlag verfällt nach 15 Minuten. Unmittelbar vor einer bestätigten Aktion
prüft der Server Preis und Verfügbarkeit erneut. Wiederholte Bestätigungen derselben
Action-ID führen die Aktion nicht erneut aus.

Eine gesprochene Zustimmung allein führt niemals einen Schreibvorgang aus. Das
Agents SDK hält das Bestätigungswerkzeug an und das Widget zeigt die serverseitigen
Buchungsdaten in einer Karte. Erst **Bestätigen** in dieser Karte gibt die Aktion
frei; **Abbrechen** verwirft sie.

Beispiel für einen vollständigen Sprachtest mit ausschließlich synthetischen Daten:

1. „Reserviere Zimmer 1 vom 10. bis 12. Januar 2027 für zwei Personen. Der Testgast
   heißt Test Erika und hat die Adresse erika@example.test.“
2. Preis und Buchungsdetails in der Bestätigungskarte kontrollieren.
3. „Ja, ich bestätige diese Angaben.“ sagen und die weiterhin erforderliche
   Freigabe in der Karte anklicken.
4. Die zurückgegebene Buchungsnummer für Suche, Änderung und Stornierung verwenden.

Vor einer öffentlichen Freigabe fehlen weiterhin eine starke Gastidentitätsprüfung,
verbindlich modellierte Stornierungsbedingungen, Missbrauchs- und Ratenbegrenzung,
ein abgestimmtes Löschkonzept für Aktionsprotokolle sowie Ende-zu-Ende-Tests gegen
eine dedizierte nichtproduktive Haben-Instanz. Der öffentliche Gastmodus bleibt
deshalb nicht implementiert; eine Buchungsnummer allein genügt ausdrücklich nicht.

## Entwicklung

Voraussetzung ist Bun in der Version aus `packageManager`.

```sh
bun install
bun run db:migrate
bun run dev
```

Prüfungen:

```sh
bun run typecheck
bun run test
bun run build
```

## Vorhandene PMS-Daten übernehmen

Zuerst die neue Datenbank migrieren. Danach zeigt `HABEN_DATABASE_URL` einmalig auf
die bisherige Haben-Datenbank:

```sh
export DATABASE_URL=postgres://pms:pms@localhost:5544/pms
export HABEN_DATABASE_URL=postgres://haben:haben@localhost:5432/haben
bun run db:migrate
bun run import:haben
```

Der Import übernimmt nur Tabellen mit dem Präfix `pms_`. Kontakte, Artikel und
Rechnungen bleiben in Haben; ihre IDs werden als externe Referenzen erhalten.

## Architektur

- `src/server/pms`: Fachlogik und eigene PMS-Tabellen
- `src/server/haben-api.ts`: einzige fachliche Verbindung zu Haben
- `src/server/auth.ts`: unabhängige Anmeldung
- `drizzle`: Migrationen ausschließlich der PMS-Datenbank
- `scripts/import-from-haben.ts`: einmalige Übernahme aus der bisherigen Datenbank

Das PMS liest oder schreibt niemals direkt in der Haben-Datenbank. Die einzige
Ausnahme ist das ausdrücklich gestartete, einmalige Importscript.
