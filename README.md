# eMTB-Logbuch

Logbuch für Setup, Wartung und Diagnose eines E-Mountainbikes: Fahrwerk, Reifen, Cockpit und Bosch-Fahrmodi, mit KI-Tipps von Claude. Vorgabe ist das Cube Stereo Hybrid ONE44 HPC Race 800 (2026) mit nachgerüstetem Kiox 400C; unter **Mehr → Mein Rad** lässt sich jedes Bauteil ändern.

**App:** https://morbus86.github.io/eMTB-Logbuch/
**Julians App** (eigene Kopie für Bosch System 2, eigenes Backend): https://morbus86.github.io/eMTB-Logbuch/julian/ – Einrichtung in [`julian/README.md`](julian/README.md)

## Funktionen

- **Mein Rad** (Tab „Mehr“): Modell und Bauteile – Federgabel, Dämpfer, Motor, Akku, Display, Bedienteil, Schaltung, Kassette, Kette, Bremse, Bremsscheiben, Laufräder, Reifen vorne/hinten, Sattelstütze.
  - Jedes Bauteil per Auswahlliste oder „Andere – selbst eintragen“. Die Listen enthalten die Ausstattung der Cube Stereo Hybrid ONE44 HPC-Modelle 2026 (Race, TM, SLX, SLX Evo, AT, SLT), soweit aus Händler-Datenblättern belegt.
  - „Ausstattung des Modells übernehmen“ setzt alle belegten Bauteile eines Modells auf einmal.
  - Grenzwerte für die Wartung (Bremsbelag, Bremsscheibe, Kettenlängung) werden bei bekannten Teilen automatisch gesetzt: Shimano-Bremse ≤ 0,5 mm Belagmaterial, Shimano-Scheibe ≤ 1,5 mm, SRAM-Belag ≤ 3 mm mit Trägerplatte, 11–13-fach-Kette 0,5 %, SRAM T-Type 0,8 %. Bei eigener Eingabe trägst du sie selbst ein.
  - Die Bauteile stehen in den Setup-Karten, im Bericht und gehen in jeden KI-Tipp ein. W13 (AXS-Pod) ist nur bei SRAM-AXS-Schaltung aktiv.
- **Setup als Versionen.** Jede Änderung wird als neue Version gespeichert. Der Verlauf zeigt pro Version, was sich geändert hat (z. B. „Gabel · Luftdruck 85 psi → 80 psi“). Alte Stände kannst du wieder aktivieren.
- **Felder:**
  - Gabel: Druck, Sag, Rebound, Hebel, Druckstufe, Token
  - Dämpfer: Druck, Sag, Rebound, Open/Firm, Spacer
  - Reifen: Druck vorne und hinten, System „Schlauch“, „Schlauch + Dichtmilch“ oder „Tubeless“
  - Cockpit
  - Bosch (Performance Line CX, ohne Race – der ist der CX-R vorbehalten): je Fahrmodus Unterstützung und Dynamik (Regler −5 … +5), Drehmoment (bis 120 Nm), Leistung, Abschaltgeschwindigkeit, Extended Boost (0 … 10), Traktionskontrolle (aus/niedrig/mittel/hoch), Drivetrain Tensioner (an/aus), bei Eco+ die Aktivierungsschwelle, dazu bis zu **4 Kiox-Favoriten** in Reihenfolge
  - Kontext: Gewicht, Strecke, Bedingungen
- **Sag-Rechner:** Den gemessenen Sag gibst du in mm ein, die App rechnet ihn in % um.
- **Warnungen:** Die App warnt, wenn ein Druck über dem Maximum liegt, der Sag weit vom Ziel entfernt ist, mehr als 120 Nm oder mehr als 25 km/h eingetragen sind oder ein Kiox-Platz doppelt vergeben ist.
- **KI-Tipp:** Du schreibst z. B. „Gabel zu hart“. Claude bekommt dein aktives Setup und den Verlauf und schlägt **eine** Änderung vor. Mit „Übernehmen & prüfen“ öffnet sich der Editor, das geänderte Feld ist markiert. Erst am Rad einstellen, dann speichern.
  - **Wirkung eintragen** (seit 1.5.0): Nach der Testfahrt bei der übernommenen Änderung „besser“, „kein Unterschied“ oder „schlechter“ antippen, optional mit Notiz. Die Abfrage steht oben auf der Startseite und im KI-Tipp, außerdem im Verlauf („ändern“ setzt sie zurück). Claude sieht die Wirkung, verfolgt Änderungen ohne Effekt nicht weiter und schlägt bei „schlechter“ zuerst die Rücknahme vor. Im Sheet steht sie in der Spalte „Wirkung“ der Rückmeldungen.
  - **Fahrmodi-Wissen** (seit 1.5.0): Claude kennt den Charakter von Tour, Tour+, eMTB, eMTB+ und Turbo und die Wirkung der Regler (Dynamik, Extended Boost, Unterstützung, Drehmoment-Limit, Abschaltgeschwindigkeit, Traktionskontrolle). Neue Schnellauswahl: „Motor schiebt zu lange nach“, „Hinterrad dreht bergauf durch“, „Will mehr selbst treten“. Im Editor steht unter jedem dieser Modi eine Kurzbeschreibung. Quelle: E-MOUNTAINBIKE, „Mehr als Einstellungen: Wie die Bosch-Modi euer Fahrverhalten verändern“ (ebike-mtb.com/bosch-fahrmodi).
  - Update 1.4.1 → 1.5.0 betrifft nur die App (`app.js`, `sw.js`, `README.md`). `Code.gs` ist unverändert, das Backend meldet weiter 1.4.0.
- **Offline:** Ohne Netz wird lokal gespeichert und später synchronisiert. KI-Tipps brauchen Netz.
- **Weiteres Gerät verbinden** (seit 1.5.1): URL und Token liegen je Gerät und Browser. Zeigt ein Gerät „nur lokal“, fehlt dort die Verbindung. Auf einem verbundenen Gerät unter **Mehr → Backend → Weiteres Gerät verbinden** den QR-Code scannen oder den Link öffnen bzw. teilen – das neue Gerät trägt URL und Token selbst ein und gleicht ab. Läuft die App dort schon installiert, den Link ins Feld **Web-App-URL** einfügen und **Speichern & testen** tippen.
  - Liegen auf dem neuen Gerät schon Einträge, die nie hochgeladen wurden, fragt die App vorher. Bei „Mein Rad“, Profil und Stand gewinnt die zuletzt gespeicherte Fassung – im Zweifel vorher exportieren.
  - Der Link enthält das Token (base64-kodiert, nicht verschlüsselt). Nur auf eigenen Geräten nutzen.
  - **Namensumstellung 1.5.2:** Repo, Adresse, Speicher-Schlüssel, Cache, Export-Kennung, Sheet, Belege-Ordner und HA-Entitäten heißen jetzt „eMTB-Logbuch“. Beim ersten Start übernimmt die App die Daten aus dem alten Browser-Speicher (gleiche Domain) und meldet den Service Worker der alten Adresse ab. Sicherungen von vor 1.5.2 lassen sich weiter importieren. Die installierte App muss nach dem Umzug der Adresse einmal neu installiert werden.
  - Update 1.5.0 → 1.5.1 betrifft nur die App (`app.js`, `index.html`, `styles.css`, `sw.js`, neu `qrcode.js`). `Code.gs` bleibt 1.4.0. Der Service Worker räumt nur noch eigene Caches (`cgs-…`) auf und lässt `/julian/` in Ruhe.
- **Home Assistant:** Ein REST-Sensor holt das aktive Setup mit allen Werten.
- **Wartung** (Tab „Wartung“):
  - Aufgaben **W01–W18** aus dem Wartungsplan (W13 entfällt beim Race 800) mit Fälligkeit nach km, Motorstunden oder Zeit. Es gilt, was zuerst eintritt.
  - **W14 Dichtmilch nachfüllen** (seit 1.4.1): aktiv bei Reifen-System „Schlauch + Dichtmilch“ (alle 2.000 km oder 3 Monate) oder „Tubeless“ (alle 24 Wochen). Die Füllmenge je Reifen aus **Mehr → Profil** steht in der Aufgabe. Die Erstbefüllung als „Erledigt“ eintragen, ab da läuft das Intervall.
  - Einträge mit Datum, km, Motorstunden, Werkstatt, Kosten, „Serviceheft gestempelt“, „HUK-relevant“ und „Verschleißgrenze erreicht“.
  - Messwerte: Kettenlängung, Beläge, Scheiben. Die App warnt bei Grenzwerten: Kette ab 0,5 %, Belag (ohne Trägerplatte) ≤ 0,5 mm, Scheibe ≤ 1,5 mm.
  - **Belege** (Rechnung, Bosch-Diagnoseprotokoll, Fotos) landen im Google-Drive-Ordner „eMTB-Logbuch Belege“. Fotos werden vor dem Hochladen verkleinert.
  - **Bericht** mit Filter (Zeitraum, nur HUK, nur Werkstatt), zum Drucken oder als PDF.
  - **Stand** (km, Motorstunden) manuell, per SelfBike-Import oder später automatisch aus Home Assistant.
- **SelfBike-Import** (Tab „Wartung“ → „Aus SelfBike importieren“):
  - In [SelfBike](https://bike.selfcoder.de) das Rad per USB-Datenkabel verbinden und **„Backup jetzt speichern“** tippen. Das liest nur aus und ändert nichts am Rad. Die Datei `ebike-backup-….json` landet auf dem Handy im Download-Ordner.
  - In dieser App die Datei wählen. Sie wird nur im Browser gelesen. Vor dem Speichern zeigt die App, was sich ändert (Stand alt → neu) und welche Werte in den Diagnose-Verlauf kommen.
  - Übernommen werden nur ausgewählte Werte: km, Motorstunden, Betriebszeit, Akku (Gesundheit, Ladezyklen, Energie, Tiefentladungen, Temperaturen), Softwarestände, nächster Service, Tuning-Erkennung, Fahrmodi, Licht.
  - **Nicht** übernommen: Seriennummern, Bike-ID, Akku-Schlüsselnummer, Rahmennummer, Rohdaten. Von der Bike-ID bleibt nur eine Prüfsumme, damit die App ein anderes Rad erkennt.
  - Der Stand wird nur aktualisiert, wenn die Datei neuer ist als der gespeicherte Stand. Warnungen gibt es bei kleinerem Kilometerstand, anderem Rad und doppeltem Import.
  - Erkanntes Format: `ebike-backup/1` (SelfBike 1.9.77). Ändert SelfBike das Format, meldet die App das, statt falsche Werte zu übernehmen.

**Konvention:** Klicks werden immer von ganz zu gezählt. Im Uhrzeigersinn ganz eindrehen ergibt 0, ab da gegen den Uhrzeigersinn zählen.

## Einrichtung

### 1. Backend (Google Apps Script)

1. Auf [script.google.com](https://script.google.com) ein neues Projekt „eMTB-Logbuch“ anlegen.
2. Den Inhalt von `apps-script/Code.gs` in `Code.gs` einfügen und speichern.
3. Unter **Projekteinstellungen → Skripteigenschaften** die Eigenschaft `ANTHROPIC_API_KEY` mit deinem Claude-API-Key anlegen. Das kann derselbe Key wie beim Dienstplan sein.
   - Optional: `MODEL`. Standard ist `claude-sonnet-5-5`, günstiger ist `claude-haiku-5-5`.
4. Im Editor die Funktion **`einrichten`** auswählen, ausführen und die Berechtigungen bestätigen.
   - Im Ausführungsprotokoll stehen danach die **Sheet-URL** und das **APP_TOKEN**.
5. Optional die Funktion **`testKi`** ausführen. Im Protokoll muss dann ein Vorschlag stehen.
6. **Bereitstellen → Neue Bereitstellung → Web-App:**
   - Ausführen als: **Ich**
   - Zugriff: **Jeder**
   - Danach die **Web-App-URL** (endet auf `/exec`) kopieren.

**Wenn du `Code.gs` später änderst** (z. B. nach einem Update hier im Repo):
1. Den Code komplett ersetzen und speichern.
2. Die Funktion **`einrichten`** erneut ausführen. Ab Version 1.2 fragt Google dabei einmal nach Zugriff auf **Google Drive**, das ist für die Belege nötig. Vorhandene Daten bleiben erhalten. Ab 1.4.1 benennt `einrichten` Sheet und Belege-Ordner in „eMTB-Logbuch“ bzw. „eMTB-Logbuch Belege“ um (IDs und Beleg-Links bleiben).
3. **Bereitstellen → Bereitstellungen verwalten → Bearbeiten (Stift) → Version: Neue Version → Bereitstellen.** Die URL bleibt gleich.
4. Kontrolle: In der App unter **Mehr → Speichern & testen**. Die Meldung zeigt die neue Backend-Version.

**Neues Token (APP_TOKEN wechseln):**
1. **Projekteinstellungen** (Zahnrad links) → **Skripteigenschaften bearbeiten** → bei `APP_TOKEN` auf den Papierkorb → **Skripteigenschaften speichern**.
2. Im Editor die Funktion **`einrichten`** ausführen. Im Ausführungsprotokoll steht das neue APP_TOKEN. Eine neue Bereitstellung ist dafür nicht nötig.
3. Das neue Token überall eintragen, wo das alte stand:
   - App, auf jedem Gerät: **Mehr → Token** → **Speichern & testen**
   - Home Assistant: in `secrets.yaml` bei `emtb_logbuch_url` den Teil nach `token=` ersetzen, dann HA **komplett** neu starten

### 2. App

1. Die App öffnen und unter **Mehr** die Web-App-URL und das Token eintragen. Mit **Speichern & testen** prüfen. Weitere Geräte am einfachsten über **Weiteres Gerät verbinden** (QR-Code oder Link).
2. Unter **Mehr → Profil** den **Dämpfer-Hub** eintragen (für den Sag-Rechner) sowie den **max. Gabeldruck** vom Aufkleber am Gabelholm.
   - Unter **Termine** das Übergabedatum, das Rechnungsdatum und die Flow+-Aktivierung eintragen. Daraus berechnet die App die Zeit-Intervalle.
3. Auf dem Handy **Zum Startbildschirm hinzufügen**, dann läuft die App wie eine normale App.

### 3. Home Assistant

1. In `secrets.yaml` eintragen:
   ```yaml
   emtb_logbuch_url: "https://script.google.com/macros/s/DEINE_ID/exec?action=aktiv&token=DEIN_APP_TOKEN"
   ```
2. `homeassistant/emtb_logbuch.yaml` nach `/config/packages/` kopieren.
   - Voraussetzung: `homeassistant: packages: !include_dir_named packages` in `configuration.yaml`.
   - Ohne Packages den Block `rest:` direkt übernehmen.
3. Die Konfiguration prüfen und HA **komplett** neu starten (Schnelles Neuladen reicht beim ersten Mal nicht).
4. Ergebnis:
   - `sensor.emtb_logbuch_setup`: Name des aktiven Setups, alle Werte im Attribut `werte`
   - Einzelsensoren als Template-Helfer (UI, Einstellungen → Helfer): `sensor.emtb_gabel_luftdruck`, `…_gabel_rebound`, `…_dampfer_luftdruck`, `…_dampfer_rebound`, `…_reifen_vorne`, `…_reifen_hinten`, `…_kiox_favoriten`. Ohne gespeichertes Setup sind sie „nicht verfügbar“.

## Kosten

Ein KI-Tipp kostet mit Sonnet 5.5 grob 1–2 Cent. Das ist geschätzt bei etwa 4.000 Eingabe- und 600 Ausgabe-Tokens, der genaue Wert hängt vom Verlauf ab. Mit Haiku 5.5 deutlich weniger.

## Daten

- Das Repo enthält **keine** persönlichen Daten.
- Alle Einträge liegen im Google Sheet „eMTB-Logbuch“ in deinem Drive:
  - Blatt `Daten`: Rohdaten
  - Blatt `Setups`: lesbare Tabelle
  - Blatt `Rückmeldungen`: Rückmeldungen und KI-Tipps
  - Blatt `Wartung`: Wartungsprotokoll mit Links zu den Belegen
  - Blatt `Diagnose`: SelfBike-Auslesungen (ohne Seriennummern und IDs)
- Die Belege liegen im Drive-Ordner „eMTB-Logbuch Belege“. Sie sind nicht freigegeben, nur du kannst sie öffnen.
- URL und Token stehen nur im Browser-Speicher deines Geräts.
- Eine Sicherung als JSON gibt es unter **Mehr → Exportieren**.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html`, `app.js`, `styles.css` | App |
| `wartung.js` | Wartung: Aufgaben, Fälligkeit, Protokoll, Belege, Bericht |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline-Fähigkeit, Installation, Icons |
| `qrcode.js` | QR-Code für den Einrichtungslink – [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 von Kazuhiko Arase, MIT-Lizenz, unverändert |
| `julian/` | Julians eigene Kopie der App mit eigenem Backend (`julian/apps-script/Code.gs`) – siehe `julian/README.md` |
| `apps-script/Code.gs` | Backend: Sheet, Claude-API, Belege in Drive, Endpunkte für HA (`aktiv`, `wartung`, `stand`) |
| `homeassistant/emtb_logbuch.yaml` | HA-Package (REST-Sensor; Einzelsensoren sind UI-Helfer) |

## Schnittstellen für Home Assistant

| Aufruf | Zweck |
|---|---|
| `GET …/exec?action=aktiv&token=…` | aktives Setup (REST-Sensor) |
| `GET …/exec?action=wartung&token=…` | letzter Eintrag je Aufgabe W01–W18, Stand, Termine, letzte SelfBike-Auslesung (`diagnose`). Die Fälligkeit rechnet HA. |
| `POST …/exec` mit `{"action":"stand","token":"…","km":123.4,"motorstunden":7}` | Kilometerstand und Motorstunden, z. B. aus der Bosch-Integration |

Die Erinnerungen in HA (Telegram mit „Erledigt“) kommen, sobald die Bosch-Integration nach der Übergabe läuft.
