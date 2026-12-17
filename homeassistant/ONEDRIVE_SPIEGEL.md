# Belege nach OneDrive spiegeln (rclone in Home Assistant)

Ziel: Alles, was du in der App als Beleg hochlädst (Drive-Ordner „eMTB-Logbuch Belege“), landet jede Nacht zusätzlich in
`OneDrive\01_GREGOR\Carbon-Gurke\App-Belege`. Nur kopieren, nie löschen.

Einmalig, ca. 15 Minuten. Du brauchst den **Web-Terminal** in HA (App „Advanced SSH & Web Terminal“) und den **Surface**
(dort meldest du dich bei Google und Microsoft an).

## 1. rclone in HA installieren (Web-Terminal)

```sh
mkdir -p /config/rclone && cd /config/rclone
curl -fsSLO https://downloads.rclone.org/rclone-current-linux-amd64.zip
unzip -o -j rclone-current-linux-amd64.zip '*/rclone' && rm rclone-current-linux-amd64.zip
chmod +x rclone && ./rclone version
```

Falls `/config` nicht existiert: statt `/config` überall `/homeassistant` schreiben (gleicher Ordner).

## 2. rclone auf dem Surface (nur für die Anmeldung)

Von <https://rclone.org/downloads/> „Windows – Intel/AMD 64 Bit“ laden, ZIP entpacken (z. B. nach `C:\rclone`).
Nichts installieren – du brauchst nur `rclone.exe` für Schritt 3 und 4.

## 3. Google Drive verbinden – nur lesen, nur der Belege-Ordner

Im Web-Terminal:

```sh
cd /config/rclone && ./rclone config --config /config/rclone/rclone.conf
```

| Frage | Antwort |
|---|---|
| `n/s/q>` | `n` (neues Remote) |
| `name>` | `gdrive_belege` |
| `Storage>` | `drive` |
| `client_id>` / `client_secret>` | leer lassen (Enter) |
| `scope>` | `2` (**drive.readonly** – rclone kann in Drive nichts ändern) |
| `service_account_file>` | leer |
| `Edit advanced config?` | `y` – dann bei **`root_folder_id>`**: `1tFpje3gUy9slLhJXGkrc_BkB3NcjBPmo` (der Belege-Ordner), alles andere mit Enter übernehmen |
| `Use web browser to automatically authenticate?` | `n` |

rclone zeigt jetzt einen Befehl `rclone authorize "drive" "…"`. Den **genau so** auf dem Surface in der Eingabeaufforderung
im rclone-Ordner ausführen (`cd C:\rclone`, dann `rclone.exe authorize "drive" "…"`). Es öffnet sich der Browser →
mit `gregor325@gmail.com` anmelden → zulassen. Im Fenster erscheint ein Block `{"access_token": …}` –
den komplett kopieren und im Web-Terminal bei `config_token>` einfügen.
**Nicht in den Chat kopieren** – das ist dein Zugangsschlüssel.

`Configure this as a Shared Drive?` → `n` · `Keep this remote?` → `y`

## 4. OneDrive verbinden

Weiter im selben `rclone config`:

| Frage | Antwort |
|---|---|
| `n/s/q>` | `n` |
| `name>` | `onedrive` |
| `Storage>` | `onedrive` |
| `client_id>` / `client_secret>` | leer |
| `region>` | `1` (Microsoft Cloud Global) |
| `Edit advanced config?` | `n` |
| `Use web browser …?` | `n` → Befehl `rclone authorize "onedrive"` auf dem Surface ausführen, mit deinem Microsoft-Konto anmelden, Token einfügen |
| `config_type>` | `1` (OneDrive Personal or Business) → dein Laufwerk auswählen (`0`) → `y` |
| `Keep this remote?` | `y`, dann `q` |

## 5. Testen (Web-Terminal)

```sh
cd /config/rclone
./rclone lsf gdrive_belege: --config rclone.conf | head          # zeigt Dateien aus dem Belege-Ordner
./rclone lsf "onedrive:01_GREGOR/Carbon-Gurke" --config rclone.conf   # zeigt Rechnungen/, Bilder/ …
./rclone copy gdrive_belege: "onedrive:01_GREGOR/Carbon-Gurke/App-Belege" --config rclone.conf -P
```

Nach dem letzten Befehl liegt auf dem Surface `OneDrive\01_GREGOR\Carbon-Gurke\App-Belege` mit allen App-Belegen.

## 6. In Home Assistant einbinden

1. `emtb_belege_onedrive.yaml` nach `/config/packages/` kopieren.
2. Entwicklerwerkzeuge → Konfiguration prüfen → HA neu starten.
3. Bescheid geben – dann lege ich die Automation an (jede Nacht, bei Fehler eine Meldung im eMTB-Bot).

## Gut zu wissen

- `rclone.conf` enthält deine Zugangsschlüssel für Google und OneDrive. Nicht weitergeben. Sie steckt auch in HA-Backups.
- Zugriff wieder entziehen: Google-Konto → Sicherheit → Drittanbieter-Apps → „rclone“ entfernen; Microsoft-Konto → Datenschutz → App-Zugriff → „rclone“.
- Protokoll: `/config/rclone/belege.log`.
