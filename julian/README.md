# eMTB-Logbuch – Julian

Eigene Kopie des eMTB-Logbuchs für Julians Cube Stereo Hybrid 140 HPC Race 625 29 (Modelljahr 2020, Art.-Nr. 336122) mit **Bosch eBike-System 2** (Performance Line CX Gen 4, Kiox). Eigener Speicher im Browser, eigenes Backend, eigenes Token. Gregors Daten und Julians Daten berühren sich nicht.

**App:** https://morbus86.github.io/eMTB-Logbuch/julian/

## Was anders ist als in Gregors App

- **Mein Rad:** Vorgabe ist die Werksausstattung laut Cube-Archiv (RockShox 35 Gold 140 mm, Deluxe Select 185 × 55, PowerTube 625, Kiox, SRAM NX/SX Eagle 12-fach, Shimano MT420 mit 203/180 mm, Nobby Nic 2.6, CUBE Dropper). Getauschte Teile überschreibt Julian, alles ist frei eintragbar. Auswahllisten gibt es nur für den Bosch-Antrieb (Motor, Akku, Display). Im Profil sind Gabel-Federweg 140 mm und Dämpfer-Hub 55 mm vorbelegt. Grenzwerte für Bremse und Kette erkennt die App am Text (Shimano, SRAM, 11- bis 13-fach, Eagle, T-Type), sonst selbst eintragen.
- **Bosch System 2:** Die Fahrmodi Eco, Tour, eMTB und Turbo sind fest abgestimmt, es gibt keine Regler. Im Setup stehen je Modus „verfügbar“ und eine Notiz, dazu „Software-Update 85 Nm (2020) installiert“ und der Software-Stand. Keine Flow App, keine Kiox-Favoriten.
  - Unterstützung laut Bosch-Factsheet (Modelljahr 2021): Eco 60 %, Tour 140 %, eMTB 140–340 %, Turbo 340 %.
  - Max. Drehmoment 85 Nm mit dem kostenlosen Software-Update von 2020 (beim Bosch-Händler, für den CX ab Modelljahr 2020), ohne Update 75 Nm.
- **KI-Tipps:** Claude kennt Julians Rad, sein Profil (Name, Erfahrung, Einsatz, Pedale) und die Grenzen von System 2. Bei Motor-Themen empfiehlt Claude Modus und Fahrtechnik, ändert aber nur Fahrwerk, Reifen und Cockpit.
- **Wartung:** ohne Erstinspektion (W01), Flow+ (W11), AXS (W13) und HUK (W17). Weil das Rad nicht neu ist, zählen die Intervalle ab einem **Start der Wartungsplanung** mit **km-Stand beim Start**. Werkstätten trägt Julian unter **Mehr → Profil → Meine Werkstätten** ein.
- **Nicht dabei:** Home Assistant, Telegram, SelfBike-Import.

## Einrichtung

### A. Gregor: Backend anlegen (einmalig, ca. 10 Minuten)

1. Auf [script.google.com](https://script.google.com) **Neues Projekt** anlegen und es „eMTB-Logbuch Julian“ nennen.
2. Den Inhalt von [`julian/apps-script/Code.gs`](apps-script/Code.gs) (auf GitHub: Datei öffnen → **Raw** → alles kopieren) in `Code.gs` einfügen und speichern.
3. **Claude-API-Key:** In der Claude Console einen **eigenen Key** anlegen, z. B. „eMTB Julian“. So kannst du ihn jederzeit einzeln sperren, ohne deine anderen Skripte anzufassen.
   - Im Apps Script unter **Projekteinstellungen → Skripteigenschaften** die Eigenschaft `ANTHROPIC_API_KEY` mit diesem Key anlegen.
   - Den Key nur dort eintragen, nie in einen Chat.
   - Optional `MODEL`. Standard ist `claude-sonnet-5-5`.
4. Im Editor die Funktion **`einrichten`** auswählen und ausführen. Die Berechtigungen bestätigen (Tabellen, Drive, externe Aufrufe).
   - Im Ausführungsprotokoll stehen danach die **Sheet-URL**, der **Belege-Ordner** und das **APP_TOKEN**.
5. Optional **`testKi`** ausführen. Im Protokoll muss ein Vorschlag stehen.
6. **Bereitstellen → Neue Bereitstellung → Typ: Web-App:**
   - Ausführen als: **Ich**
   - Zugriff: **Jeder**
   - Die **Web-App-URL** (endet auf `/exec`) kopieren.
7. Julians App am PC öffnen: https://morbus86.github.io/eMTB-Logbuch/julian/
   - **Mehr → Backend:** Web-App-URL und APP_TOKEN eintragen, **Speichern & testen**.
   - Erwartete Meldung: „Verbunden · Backend J-1.0.0 · KI bereit“.
8. Darunter **Weiteres Gerät verbinden** aufklappen und Julian den Link schicken (**Teilen** oder **Link kopieren**) oder ihn den QR-Code scannen lassen.
9. Danach am PC unter **Mehr → Backend** URL und Token wieder leeren und speichern, damit dein Browser nicht weiter mit Julians Daten verbunden ist.

### B. Julian: App einrichten

1. Den Link von Gregor öffnen oder den QR-Code mit der Handy-Kamera scannen. Die App öffnet sich und meldet „Verbunden“, oben rechts steht „synchron“.
2. App installieren:
   - Android/Chrome: Menü (⋮) → **App installieren** bzw. **Zum Startbildschirm hinzufügen**
   - iPhone/Safari: Teilen → **Zum Home-Bildschirm**
   - Steht in der installierten App oben „nur lokal“, den Link unter **Mehr → Web-App-URL** einfügen und **Speichern & testen** tippen.
3. **Mehr → Mein Rad:** Die Werksausstattung ist vorbelegt. Nur getauschte Teile überschreiben, nicht mehr vorhandene leeren. Die neuen Bezeichnungen stehen meist am Teil selbst oder auf der Rechnung. **Rad speichern.**
4. **Mehr → Profil:**
   - Name, MTB-Erfahrung, Einsatz, Pedale, Werkstätten, Größe und Gewicht
   - Gabel-Federweg, Dämpfer-Hub und die Maximaldrücke von den Aufklebern
   - **Wartung: Start und Termine:** Start der Wartungsplanung (z. B. heute), km-Stand beim Start, Kaufdatum
   - **Profil speichern**
5. **Setup → Basis-Setup anlegen:** die aktuellen Werte von Gabel, Dämpfer, Reifen und Cockpit eintragen. Bei Bosch die Modi abhaken, die der Kiox anzeigt. Ob das 85-Nm-Update drauf ist, weiß der Händler.
6. **KI-Tipp:** beschreiben, was auffällt, z. B. „Gabel zu hart“. Claude schlägt eine Änderung vor.

## Kosten und Daten

- KI-Tipps laufen über Gregors Claude-API-Key. Sie werden pro Anfrage über die API abgerechnet, nicht über ein claude.ai-Abo. Mit Sonnet 5.5 grob 1–2 Cent pro Tipp; das ist geschätzt, der genaue Wert hängt vom Verlauf ab. Ein Ausgabenlimit ist nicht gesetzt.
- Alle Einträge liegen im Google Sheet „eMTB-Logbuch Julian“ in Gregors Drive.
- Belege liegen im Drive-Ordner „eMTB-Logbuch Julian Belege“, ebenfalls in Gregors Drive. Damit Julian die Belege öffnen kann, gibt Gregor ihm diesen Ordner frei (Leserechte für sein Google-Konto).
- URL und Token stehen nur im Browser-Speicher von Julians Geräten. Der Einrichtungslink enthält das Token, deshalb nicht weitergeben.
- Sicherung als JSON: **Mehr → Daten → Exportieren**. Gregors App und Julians App lehnen die Sicherung der jeweils anderen ab.

## Updates

Julians App ist eine eigene Kopie. Änderungen an Gregors App wandern nicht automatisch mit. Basis ist eMTB-Logbuch 1.5.1, Julians App hat Version 1.0.0, das Backend meldet J-1.0.0.

## Käufe & Rechnungen (App 1.1.0, Backend J-1.1.0, 18.12.2026)

Aus Gregors App 1.7.0 übernommen: Wartung → „Käufe & Rechnungen“ mit Summen je Kategorie und Wert „am Rad“ (Versicherungssumme). Rechnung als PDF oder Foto wählen → die App legt einen Kauf an, die KI liest Datum, Händler und Positionen, dann nur noch prüfen und speichern. Update: `julian/apps-script/Code.gs` im Apps Script „eMTB-Logbuch Julian“ ersetzen, neue Version bereitstellen; Token bleibt.
