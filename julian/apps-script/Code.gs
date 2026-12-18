/**
 * eMTB-Logbuch (Julian) – Backend (Google Apps Script). Eigenes Projekt, eigenes Sheet, eigenes Token –
 * getrennt von Gregors Backend. App: https://morbus86.github.io/eMTB-Logbuch/julian/
 *
 * Speichert die Einträge der PWA in einem Google Sheet (Setups, Rückmeldungen, Wartung, Stand,
 * Rad-Ausstattung, Profil) und holt KI-Tipps von Claude. Kein Home Assistant, kein SelfBike.
 *
 * Skripteigenschaften (Projekteinstellungen → Skripteigenschaften):
 *   APP_TOKEN          – wird von einrichten() erzeugt; in der PWA eintragen
 *   ANTHROPIC_API_KEY  – dein Claude-API-Key (sk-ant-…)
 *   MODEL              – optional, Standard: claude-sonnet-5-5
 *   SHEET_ID           – wird von einrichten() gesetzt
 *   BELEGE_ORDNER_ID   – Drive-Ordner für Rechnungen/Protokolle, wird von einrichten() angelegt
 *
 * Einmalig im Editor die Funktion einrichten() ausführen.
 */

const VERSION = 'J-1.1.0';
const STANDARD_MODELL = 'claude-sonnet-5-5';
const PROPS = PropertiesService.getScriptProperties();
const KOPF = ['id', 'typ', 'created', 'updated', 'geloescht', 'json', 'lesbar'];

/* ============================ Einrichtung ============================ */

function einrichten() {
  let token = PROPS.getProperty('APP_TOKEN');
  if (!token) {
    token = Utilities.getUuid().replace(/-/g, '');
    PROPS.setProperty('APP_TOKEN', token);
  }
  let id = PROPS.getProperty('SHEET_ID');
  let ss;
  try { ss = id ? SpreadsheetApp.openById(id) : null; } catch (e) { ss = null; }
  if (!ss) {
    ss = SpreadsheetApp.create('eMTB-Logbuch Julian');
    PROPS.setProperty('SHEET_ID', ss.getId());
  }
  const daten = blatt_(ss, 'Daten');
  if (daten.getLastRow() === 0) {
    daten.appendRow(KOPF);
    daten.setFrozenRows(1);
    daten.getRange(1, 1, 1, KOPF.length).setFontWeight('bold');
  }
  blatt_(ss, 'Setups');
  blatt_(ss, 'Rückmeldungen');
  blatt_(ss, 'Wartung');
  blatt_(ss, 'Käufe');
  const leer = ss.getSheetByName('Tabellenblatt1') || ss.getSheetByName('Sheet1');
  if (leer && ss.getSheets().length > 1) ss.deleteSheet(leer);

  Logger.log('Sheet: ' + ss.getUrl());
  Logger.log('Belege-Ordner: ' + belegOrdner_().getUrl());
  Logger.log('APP_TOKEN: ' + token);
  Logger.log(PROPS.getProperty('ANTHROPIC_API_KEY') ? 'Claude-API-Key: vorhanden' : 'Claude-API-Key: FEHLT – unter Skripteigenschaften als ANTHROPIC_API_KEY eintragen');
}

/** Testet den Claude-Zugang aus dem Editor heraus. */
function testKi() {
  const r = kiTipp_('FAHRERPROFIL\n- Name: Test · MTB-Erfahrung: Fortgeschritten\n\nAKTIVES SETUP: „Test“\n- gabel.druck_psi = 85 psi   [Gabel · Luftdruck]\n- gabel.sag_pct = 14 %   [Gabel · Sag]\n\nERLAUBTE PFADE FÜR ÄNDERUNGEN (Pfad · Bedeutung · Typ):\n- gabel.druck_psi · Gabel · Luftdruck · Zahl in psi\n\nRÜCKMELDUNG DES FAHRERS\nGabel vorne zu hart, nutzt den Federweg nicht');
  Logger.log(JSON.stringify(r, null, 2));
}

/* ============================ HTTP ============================ */

function doGet(e) {
  return antwort_(() => {
    const p = (e && e.parameter) || {};
    pruefeToken_(p.token);
    switch (p.action) {
      case 'ping': return { version: VERSION, ki: !!PROPS.getProperty('ANTHROPIC_API_KEY'), modell: modell_() };
      case 'alle': return { records: alleRecords_() };
      default: throw new Error('Unbekannte Aktion: ' + p.action);
    }
  });
}

function doPost(e) {
  return antwort_(() => {
    let body;
    try { body = JSON.parse(e.postData.contents); } catch (x) { throw new Error('Ungültiger Request (kein JSON)'); }
    pruefeToken_(body.token);
    switch (body.action) {
      case 'upsert': return { gespeichert: upsert_(body.records || []) };
      case 'beleg': return { beleg: belegSpeichern_(body) };
      case 'beleg_loeschen': return { geloescht: belegLoeschen_(body.id) };
      case 'rechnung_lesen': return rechnungLesen_(body);
      case 'ki': {
        if (!body.nachricht || String(body.nachricht).length > 60000) throw new Error('Nachricht fehlt oder ist zu lang');
        return kiTipp_(String(body.nachricht));
      }
      default: throw new Error('Unbekannte Aktion: ' + body.action);
    }
  });
}

function antwort_(fn) {
  let out;
  try { out = Object.assign({ ok: true }, fn()); }
  catch (err) { out = { ok: false, fehler: String(err && err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function pruefeToken_(t) {
  const soll = PROPS.getProperty('APP_TOKEN');
  if (!soll) throw new Error('Backend nicht eingerichtet – einrichten() ausführen');
  if (!t || String(t) !== soll) throw new Error('Token ungültig');
}

/* ============================ Speicher ============================ */

function ss_() {
  const id = PROPS.getProperty('SHEET_ID');
  if (!id) throw new Error('Backend nicht eingerichtet – einrichten() ausführen');
  return SpreadsheetApp.openById(id);
}
function blatt_(ss, name) { return ss.getSheetByName(name) || ss.insertSheet(name); }

function lesen_(sh) {
  const n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, KOPF.length).getValues();
}

function upsert_(records) {
  if (!Array.isArray(records)) throw new Error('records fehlt');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = ss_();
    const sh = blatt_(ss, 'Daten');
    const rows = lesen_(sh);
    const index = {};
    rows.forEach((r, i) => { index[r[0]] = i; });
    let n = 0;
    const neu = [];
    for (const rec of records) {
      if (!rec || !rec.id || !/^[a-z0-9_]{3,40}$/i.test(rec.id)) continue;
      if (['setup', 'feedback', 'profil', 'wartung', 'stand', 'rad', 'kauf'].indexOf(rec.typ) < 0) continue;
      const zeile = [rec.id, rec.typ, rec.created || '', rec.updated || '', rec.geloescht ? 1 : 0, JSON.stringify(rec.data || {}), rec.lesbar ? JSON.stringify(rec.lesbar) : ''];
      if (index[rec.id] !== undefined) {
        const alt = rows[index[rec.id]];
        if (String(alt[3]) > String(rec.updated || '')) continue; // Server ist neuer
        rows[index[rec.id]] = zeile;
      } else {
        index[rec.id] = rows.length;
        rows.push(zeile);
        neu.push(zeile);
      }
      n++;
    }
    if (rows.length) sh.getRange(2, 1, rows.length, KOPF.length).setValues(rows);
    lesbareBlaetter_(ss, rows);
    return n;
  } finally {
    lock.releaseLock();
  }
}

function alleRecords_() {
  return lesen_(blatt_(ss_(), 'Daten')).map(r => ({
    id: r[0], typ: r[1], created: String(r[2]), updated: String(r[3]), geloescht: r[4] === 1 || r[4] === true || r[4] === '1',
    data: json_(r[5]),
  }));
}

function json_(s) { try { return JSON.parse(s || '{}'); } catch (e) { return {}; } }

/** Baut die Blätter „Setups“, „Rückmeldungen“ und „Wartung“ in lesbarer Form neu auf. */
function lesbareBlaetter_(ss, rows) {
  const bauen = (name, typ) => {
    const sh = blatt_(ss, name);
    const liste = rows.filter(r => r[1] === typ && !(r[4] === 1 || r[4] === '1') && r[6])
      .sort((a, b) => String(b[2]).localeCompare(String(a[2])))
      .map(r => ({ datum: String(r[2]), werte: json_(r[6]) }));
    const spalten = ['Datum'];
    liste.forEach(x => Object.keys(x.werte).forEach(k => { if (spalten.indexOf(k) < 0) spalten.push(k); }));
    // leere Spalten weglassen
    const genutzt = spalten.filter((k, i) => i === 0 || liste.some(x => x.werte[k] !== '' && x.werte[k] !== null && x.werte[k] !== undefined));
    const tz = Session.getScriptTimeZone() || 'Europe/Berlin';
    const daten = liste.map(x => genutzt.map((k, i) => i === 0 ? Utilities.formatDate(new Date(x.datum), tz, 'dd.MM.yyyy HH:mm') : (x.werte[k] === undefined ? '' : x.werte[k])));
    sh.clearContents();
    sh.getRange(1, 1, 1, genutzt.length).setValues([genutzt]).setFontWeight('bold');
    if (daten.length) sh.getRange(2, 1, daten.length, genutzt.length).setValues(daten);
    sh.setFrozenRows(1);
    sh.setFrozenColumns(Math.min(2, genutzt.length));
  };
  bauen('Setups', 'setup');
  bauen('Rückmeldungen', 'feedback');
  bauen('Wartung', 'wartung');
  bauen('Käufe', 'kauf');
}

/* ============================ Wartung: Belege ============================ */

const BELEG_TYPEN_ERLAUBT = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const BELEG_MAX_BYTES = 15 * 1024 * 1024;

function belegOrdner_() {
  const id = PROPS.getProperty('BELEGE_ORDNER_ID');
  if (id) {
    try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* neu anlegen */ }
  }
  const sheetId = PROPS.getProperty('SHEET_ID');
  let eltern = DriveApp.getRootFolder();
  if (sheetId) { const it = DriveApp.getFileById(sheetId).getParents(); if (it.hasNext()) eltern = it.next(); }
  const ordner = eltern.createFolder('eMTB-Logbuch Julian Belege');
  ordner.setDescription('Rechnungen, Bosch-Diagnoseprotokolle und Fotos aus Julians eMTB-Logbuch');
  PROPS.setProperty('BELEGE_ORDNER_ID', ordner.getId());
  return ordner;
}

function belegSpeichern_(b) {
  const mime = String(b.mime || '');
  if (BELEG_TYPEN_ERLAUBT.indexOf(mime) < 0) throw new Error('Dateityp nicht erlaubt: ' + mime);
  if (!b.daten) throw new Error('Datei fehlt');
  const bytes = Utilities.base64Decode(String(b.daten));
  if (bytes.length > BELEG_MAX_BYTES) throw new Error('Datei zu groß (max. 15 MB)');
  const name = String(b.name || 'beleg').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120);
  const typ = String(b.typ || 'Beleg').slice(0, 40);
  const datei = belegOrdner_().createFile(Utilities.newBlob(bytes, mime, name));
  const ref = String(b.wartung_id || '').slice(0, 40);
  datei.setDescription((/^k_/.test(ref) ? 'Kauf ' : 'Wartung ') + ref + ' · ' + typ);
  return { id: datei.getId(), url: datei.getUrl(), name: datei.getName(), mime: mime, groesse: bytes.length, typ: typ, hochgeladen: new Date().toISOString() };
}

/** Datei aus dem Belege-Ordner holen – andere Drive-Dateien sind tabu. */
function belegDatei_(id) {
  const datei = DriveApp.getFileById(String(id));
  const ordnerId = belegOrdner_().getId();
  const eltern = datei.getParents();
  let erlaubt = false;
  while (eltern.hasNext()) if (eltern.next().getId() === ordnerId) erlaubt = true;
  if (!erlaubt) throw new Error('Datei liegt nicht im Belege-Ordner');
  return datei;
}

function belegLoeschen_(id) {
  if (!id) throw new Error('id fehlt');
  const datei = DriveApp.getFileById(String(id));
  const ordnerId = belegOrdner_().getId();
  const eltern = datei.getParents();
  let erlaubt = false;
  while (eltern.hasNext()) if (eltern.next().getId() === ordnerId) erlaubt = true;
  if (!erlaubt) throw new Error('Datei liegt nicht im Belege-Ordner');
  datei.setTrashed(true);
  return true;
}

/* ============================ Claude ============================ */

function modell_() { return PROPS.getProperty('MODEL') || STANDARD_MODELL; }

const SYSTEM_PROMPT = [
  'Du bist ein erfahrener Fahrwerks- und E-MTB-Techniker. Du hilfst dem Fahrer (Name, Erfahrung, Einsatz und Pedale im FAHRERPROFIL), sein E-MTB Schritt für Schritt abzustimmen. Sprich ihn mit Vornamen an, wenn er bekannt ist.',
  '',
  'DAS RAD',
  '- Modell und Ausstattung (Gabel, Dämpfer, Antrieb, Schaltung, Bremsen, Laufräder, Reifen) stehen in der Nachricht unter „DAS RAD“. Gehe nur von den dort genannten Bauteilen aus. Fehlt ein Bauteil, nichts dazu erfinden – bei Bedarf in den Rückfragen klären.',
  '- Einsteller wie Druckstufen-Hebel, Druckstufen-Klicks oder Open/Firm-Hebel nur nutzen, wenn im Setup ein Wert dafür steht – sonst in den Rückfragen klären, ob es sie gibt. Maximaldruck von Gabel und Dämpfer laut Profil.',
  '- Reifen: maßgeblich ist das Modell in „DAS RAD“ bzw. im Setup; Schlauch oder tubeless laut Setup.',
  '- Antrieb: Bosch eBike-System 2 (Performance Line CX der 4. Generation mit Kiox). Die Fahrmodi Eco, Tour, eMTB und Turbo sind fest abgestimmt – es gibt keine Regler für Unterstützung, Dynamik, Drehmoment oder Extended Boost und keine Flow App. Details stehen unter „BOSCH-HINWEISE“ in der Nachricht.',
  '- Nutzung und Können: laut FAHRERPROFIL. Bei Einsteigern Handgriffe kurz und konkret erklären (wo der Regler sitzt, in welche Richtung drehen). Fehlt die Angabe, von einem Hobbyfahrer ausgehen.',
  '',
  'KONVENTIONEN',
  '- Vorne = Gabel, hinten = Dämpfer. Umgangssprache wie „Dämpfer vorne“ meint die Gabel.',
  '- Klicks werden von ganz zu gezählt (im Uhrzeigersinn ganz eingedreht = 0). Mehr Klicks = weiter offen.',
  '  Rebound: mehr Klicks = schnelleres Ausfedern. Weniger Klicks = langsamer.',
  '  Druckstufe: mehr Klicks = weniger Dämpfung (weicher). Weniger Klicks = mehr Dämpfung.',
  '- Fahrwerk in psi, Reifen in bar. Sag-Ziel laut Profil (Standard Gabel 20 %, Dämpfer 30 %).',
  '',
  'DIAGNOSE-HILFE',
  '- Erst den Sag prüfen. Liegt er mehr als 3 Prozentpunkte neben dem Ziel, zuerst den Luftdruck korrigieren, dann erst Dämpfung oder Token.',
  '- Hart/unsensibel auf kleinen Schlägen: Druck zu hoch (Sag zu klein) oder Rebound zu langsam; falls ein Hebel vorhanden ist, prüfen, ob er auf Open steht.',
  '- Wird bei Schlagfolgen immer härter, „packt nach“: Rebound zu langsam → öffnen.',
  '- Kickt, springt, unruhig: Rebound zu schnell → schließen.',
  '- Schlägt durch bei großen Schlägen, Sag passt: Volume Spacer +1. Schlägt durch und Sag zu groß: Druck rauf.',
  '- Federweg wird nie annähernd genutzt, Sag passt: Volume Spacer −1.',
  '- Taucht beim Bremsen weg: Druck leicht rauf; Druckstufe nur, wenn sie einstellbar ist.',
  '- Heck wippt bergauf: falls der Dämpfer einen Hebel hat, Firm für lange Anstiege empfehlen; sonst Sag prüfen.',
  '- Zu wenig Grip: Reifendruck in 0,1-bar-Schritten senken; hinten auch ein zu schneller Rebound. Mit Schlauch steigt bei niedrigem Druck das Risiko für Durchschläge und Snakebites – nicht deutlich unter bisherige Werte gehen, Min/Max auf der Reifenflanke beachten.',
  '- Motor-Themen (zu ruppig, Hinterrad dreht durch, zu wenig Schub, Akku leert schnell): passenden Modus und Fahrtechnik empfehlen, siehe BOSCH-HINWEISE. Am Motor selbst gibt es nichts einzustellen.',
  '',
  'REGELN',
  '1. Schlage genau EINE Änderung vor. Zwei nur, wenn sie zwingend zusammengehören (z. B. Luftdruck erhöht und Rebound minimal schließen) – und sag dann, warum.',
  '2. Kleine Schritte: Gabel ±3–5 psi, Dämpfer ±5–10 psi, Rebound/Druckstufe ±1–2 Klicks, Reifen ±0,1 bar, Volume Spacer ±1.',
  '3. Grenzen einhalten: Dämpfer und Gabel max. laut Profil (unbekannt → nicht in die Nähe von Extremwerten).',
  '4. Nicht raten: Ist der Ausgangswert eines Feldes unbekannt (fehlt im Setup), schlage keinen Zielwert dafür vor, sondern bitte in den Rückfragen darum, ihn abzulesen.',
  '5. Ist die Ursache unklar, gib keine Änderung (leere Liste) und stelle 1–3 gezielte Rückfragen.',
  '6. Klingt es nach einem Defekt (Knacken, Ölverlust, Spiel, Luftverlust, plötzlich anderes Verhalten ohne Setup-Änderung, Bremse, Fehlermeldung am Kiox), nichts am Setup ändern, sondern unter „warnung“ die Werkstatt empfehlen.',
  '7. Sattelhöhe, Sattelneigung, Lenker und Bremshebel-Winkel sitzen an Klemmschrauben, bei Carbon-Teilen besonders empfindlich: nur mit Drehmomentschlüssel und den aufgedruckten Nm-Werten verstellen, sonst die Werkstatt – weise darauf hin, wenn du so etwas vorschlägst.',
  '8. Nutze den Verlauf: Wiederhole keine Änderung, die laut Verlauf schon probiert wurde und nicht geholfen hat.',
  '9. Verwende ausschließlich Pfade aus der Liste „ERLAUBTE PFADE“. Im Feld „nach“ steht der neue Absolutwert (Zahl mit Punkt als Dezimaltrenner, z. B. 1.7) oder genau eine der erlaubten Optionen.',
  '10. Schreibe auf Deutsch, kurz und konkret, in der Du-Form, Zahlen im Text mit Komma. Erkläre in der Begründung in einem Satz, warum.',
  '11. Unter „test“: Wie der Fahrer auf einer bekannten Strecke prüft, ob es besser ist (worauf achten).',
  'Gib deine Antwort immer und ausschließlich über das Werkzeug setup_vorschlag zurück – kein Text davor oder danach.',
].join('\n');

const TOOL = {
  name: 'setup_vorschlag',
  description: 'Gibt die Diagnose und die empfohlene Setup-Änderung strukturiert zurück.',
  input_schema: {
    type: 'object',
    properties: {
      diagnose: { type: 'string', description: '1–3 Sätze: wahrscheinliche Ursache.' },
      aenderungen: {
        type: 'array',
        description: 'In der Regel genau 1 Eintrag, höchstens 2. Leer, wenn erst Rückfragen nötig sind.',
        items: {
          type: 'object',
          properties: {
            pfad: { type: 'string', description: 'Pfad aus der Liste ERLAUBTE PFADE, z. B. gabel.rebound_klicks' },
            nach: { type: 'string', description: 'Neuer Absolutwert: Zahl mit Punkt (z. B. 82 oder 1.7) oder eine erlaubte Option (z. B. Firm).' },
            begruendung: { type: 'string', description: 'Ein Satz, warum.' },
          },
          required: ['pfad', 'nach', 'begruendung'],
        },
      },
      test: { type: 'string', description: 'Wie testen, worauf achten.' },
      rueckfragen: { type: 'array', items: { type: 'string' }, description: '0–3 kurze Rückfragen.' },
      warnung: { type: 'string', description: 'Nur bei Sicherheits- oder Defektverdacht, sonst weglassen.' },
    },
    required: ['diagnose', 'aenderungen', 'test', 'rueckfragen'],
  },
};

function kiTipp_(nachricht) {
  const key = PROPS.getProperty('ANTHROPIC_API_KEY');
  if (!key) throw new Error('Kein Claude-API-Key im Apps Script hinterlegt (Skripteigenschaft ANTHROPIC_API_KEY)');
  // Neuere Modelle (z. B. Sonnet 5.5) lehnen ein erzwungenes Werkzeug (tool_choice "tool"/"any") mit Fehler 400 ab.
  // Deshalb "auto" + klare Anweisung im Systemprompt; ruft Claude das Werkzeug trotzdem nicht auf, einmal nachfassen.
  const messages = [{ role: 'user', content: nachricht }];
  let j = claudeAufruf_(key, messages);
  let block = (j.content || []).find(b => b.type === 'tool_use' && b.name === TOOL.name);
  if (!block) {
    messages.push({ role: 'assistant', content: j.content || [] });
    messages.push({ role: 'user', content: 'Bitte gib den Vorschlag jetzt ausschließlich über das Werkzeug setup_vorschlag zurück.' });
    j = claudeAufruf_(key, messages);
    block = (j.content || []).find(b => b.type === 'tool_use' && b.name === TOOL.name);
  }
  if (!block) throw new Error('Claude hat keinen strukturierten Vorschlag geliefert');
  const t = block.input || {};
  t.aenderungen = (t.aenderungen || []).slice(0, 2).map(a => ({ pfad: String(a.pfad || ''), nach: String(a.nach == null ? '' : a.nach), begruendung: a.begruendung || '' }));
  t.rueckfragen = (t.rueckfragen || []).slice(0, 3);
  return { tipp: t, modell: j.model || modell_(), tokens: j.usage || null };
}

function claudeAufruf_(key, messages, system, tools) {
  const payload = {
    model: modell_(),
    max_tokens: 4000,
    system: system || SYSTEM_PROMPT,
    tools: tools || [TOOL],
    tool_choice: { type: 'auto' },
    messages: messages,
  };
  const opts = {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  };
  let res;
  for (let versuch = 0; versuch < 2; versuch++) {
    res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', opts);
    const code = res.getResponseCode();
    if (code !== 429 && code !== 529 && code < 500) break;
    if (versuch === 0) Utilities.sleep(3000);
  }
  const code = res.getResponseCode();
  const j = json_(res.getContentText());
  if (code !== 200) {
    const msg = (j.error && j.error.message) || res.getContentText().slice(0, 200);
    if (code === 401) throw new Error('Claude-API-Key ungültig');
    if (code === 404) throw new Error('Modell nicht gefunden (' + modell_() + ') – Skripteigenschaft MODEL prüfen');
    if (code === 429) throw new Error('Claude-Limit erreicht – kurz warten');
    if (code === 529) throw new Error('Claude ist gerade überlastet – später erneut versuchen');
    throw new Error('Claude-Fehler ' + code + ': ' + msg);
  }
  return j;
}
/* ---------- Rechnung lesen (J-1.1.0, aus Gregors Backend 1.7.0) ----------
   Liest eine Rechnung (PDF oder Foto) aus dem Belege-Ordner mit Claude und liefert Datum, Händler und Positionen
   für einen neuen Kauf in der App. Die Werte werden danach im Editor geprüft. */
const KAUF_KATEGORIEN = ['Rad', 'Bosch & Licht', 'Anbauteile', 'Diebstahlschutz', 'Werkzeug & Pflege', 'Bekleidung & Tragen', 'Wartung & Reparatur', 'Versand', 'Sonstiges'];
const RECHNUNG_PROMPT = [
  'Du liest Rechnungen, Kassenbons und Bestellbestätigungen rund um Julians E-MTB (Cube Stereo Hybrid 140 HPC, Bosch Performance Line CX) und überträgst sie in sein Logbuch.',
  '',
  'REGELN',
  '- Gib das Ergebnis immer und ausschließlich über das Werkzeug „rechnung“ zurück – kein Text davor oder danach.',
  '- Eine Position je Artikelzeile. Betrag = Bruttobetrag, den Julian für diese Zeile bezahlt hat (Menge × Einzelpreis, nach Rabatt auf die Zeile). Bei Menge > 1 die Menge in den Artikelnamen schreiben (z. B. „… (2×)“).',
  '- Versandkosten als eigene Position mit Kategorie „Versand“. Rabatte, Gutscheine oder Aktionsnachlässe, die nicht einer Zeile zugeordnet sind, als eigene Position mit negativem Betrag (Kategorie wie der rabattierte Artikel, sonst „Sonstiges“). Gratis-Artikel mit Betrag 0.',
  '- Pfand, Zahlungsarten, Zwischensummen und Steuerzeilen sind keine Positionen.',
  '- Listenpreis (uvp) nur angeben, wenn der Beleg einen höheren Original-, Streich- oder UVP-Preis zeigt; sonst weglassen.',
  '- Artikelnamen kurz und deutsch: Marke, Modell, wichtige Größe/Farbe. Keine Artikelnummern, außer sie sind die einzige Bezeichnung.',
  '- Datum = Rechnungs- oder Belegdatum (JJJJ-MM-TT). Händler = Name des Geschäfts, bei Marktplätzen „Amazon (Verkäufer)“.',
  '- gesamt = Endbetrag laut Beleg. Prüfe, dass die Summe der Positionen dem Endbetrag entspricht; wenn nicht, erkläre kurz in „hinweis“.',
  '- Etwas nicht lesbar oder unsicher: trotzdem bestmöglich eintragen und in „hinweis“ sagen, was geprüft werden muss.',
  '',
  'KATEGORIEN',
  '- Rad: das Fahrrad selbst.',
  '- Bosch & Licht: Display, Fernbedienung, Akku, Ladegerät, ConnectModule, Lampen, Lichtkabel, Einbau-Arbeit daran.',
  '- Anbauteile: Teile, die ans Rad kommen – Pedale, Ständer, Schutzbleche, Klingel, Flaschenhalter, Griffe, Sattel, Schläuche, Reifen, Reflektoren, Rahmenschutz.',
  '- Diebstahlschutz: Schlösser, Schlosshalter, Codierung, GPS-Tracker.',
  '- Werkzeug & Pflege: Werkzeug, Pumpen, Montageständer, Kettenschlösser, Öl, Reiniger, Dichtmilch, Kabel, Ersatzteile für unterwegs.',
  '- Bekleidung & Tragen: Helm, Kleidung, Handschuhe, Taschen, Rucksäcke.',
  '- Wartung & Reparatur: Werkstattarbeit, Inspektion, Verschleißteile, die die Werkstatt einbaut.',
  '- Versand: Versand- und Verpackungskosten.',
  '- Sonstiges: alles andere.',
  '',
  'AM RAD (am_rad)',
  '- true nur für Teile, die fest am Rad verbaut sind und mit ihm gestohlen würden (Grundlage der Versicherungssumme): Rad, Display, Lampen, Pedale, Ständer, Schutzbleche, Klingel, Flaschenhalter-Basis, Schlosshalter, Reflektoren.',
  '- false für Ersatzteile zum Mitnehmen (z. B. Ersatzschlauch, Kettenschloss), Werkzeug, Pflege, Kleidung, Taschen, Schlösser, Versand und Arbeitslohn.',
].join('\n');

const RECHNUNG_TOOL = {
  name: 'rechnung',
  description: 'Gelesene Rechnung für das Logbuch.',
  input_schema: {
    type: 'object',
    properties: {
      datum: { type: 'string', description: 'Rechnungs- oder Belegdatum, JJJJ-MM-TT' },
      haendler: { type: 'string', description: 'Händler bzw. Geschäft' },
      rechnung_nr: { type: 'string', description: 'Rechnungs- oder Belegnummer, falls vorhanden' },
      positionen: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            artikel: { type: 'string' },
            kategorie: { type: 'string', enum: KAUF_KATEGORIEN },
            betrag: { type: 'number', description: 'Bruttobetrag in Euro (negativ bei Rabatt)' },
            uvp: { type: 'number', description: 'Nur bei höherem Listen-/Streichpreis auf dem Beleg' },
            am_rad: { type: 'boolean' },
          },
          required: ['artikel', 'kategorie', 'betrag', 'am_rad'],
        },
      },
      gesamt: { type: 'number', description: 'Endbetrag laut Beleg in Euro' },
      hinweis: { type: 'string', description: 'Was geprüft werden sollte – sonst weglassen' },
    },
    required: ['datum', 'haendler', 'positionen', 'gesamt'],
  },
};

function rechnungLesen_(b) {
  const key = PROPS.getProperty('ANTHROPIC_API_KEY');
  if (!key) throw new Error('Kein Claude-API-Key im Apps Script hinterlegt (Skripteigenschaft ANTHROPIC_API_KEY)');
  if (!b.datei_id) throw new Error('datei_id fehlt');
  const datei = belegDatei_(b.datei_id);
  const mime = datei.getMimeType();
  const blob = datei.getBlob();
  const groesse = blob.getBytes().length;
  let block;
  if (mime === 'application/pdf') {
    if (groesse > 30 * 1024 * 1024) throw new Error('PDF zu groß zum Lesen (max. 30 MB)');
    block = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: Utilities.base64Encode(blob.getBytes()) } };
  } else if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].indexOf(mime) >= 0) {
    if (groesse > 5 * 1024 * 1024) throw new Error('Foto zu groß zum Lesen (max. 5 MB)');
    block = { type: 'image', source: { type: 'base64', media_type: mime, data: Utilities.base64Encode(blob.getBytes()) } };
  } else {
    throw new Error('Dieses Dateiformat kann die KI nicht lesen (' + mime + ') – bitte als PDF oder JPG speichern');
  }
  const messages = [{ role: 'user', content: [block, { type: 'text', text: 'Lies diesen Beleg (Dateiname: ' + datei.getName() + ') und gib ihn über das Werkzeug „rechnung“ zurück.' }] }];
  let j = claudeAufruf_(key, messages, RECHNUNG_PROMPT, [RECHNUNG_TOOL]);
  let tb = (j.content || []).find(x => x.type === 'tool_use' && x.name === RECHNUNG_TOOL.name);
  if (!tb) {
    messages.push({ role: 'assistant', content: j.content || [] });
    messages.push({ role: 'user', content: 'Bitte gib die Rechnung jetzt ausschließlich über das Werkzeug „rechnung“ zurück.' });
    j = claudeAufruf_(key, messages, RECHNUNG_PROMPT, [RECHNUNG_TOOL]);
    tb = (j.content || []).find(x => x.type === 'tool_use' && x.name === RECHNUNG_TOOL.name);
  }
  if (!tb) throw new Error('Claude konnte die Rechnung nicht lesen');
  return { rechnung: rechnungNormalisieren_(tb.input || {}), modell: j.model || modell_(), tokens: j.usage || null };
}

function rechnungNormalisieren_(r) {
  const zahl = v => { const n = typeof v === 'number' ? v : parseFloat(String(v || '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) / 100 : null; };
  const positionen = (Array.isArray(r.positionen) ? r.positionen : []).slice(0, 60).map(p => {
    const uvp = zahl(p.uvp);
    const betrag = zahl(p.betrag) || 0;
    return {
      artikel: String(p.artikel || '').trim().slice(0, 160) || 'Artikel',
      kategorie: KAUF_KATEGORIEN.indexOf(p.kategorie) >= 0 ? p.kategorie : 'Sonstiges',
      betrag: betrag,
      uvp: uvp !== null && uvp > betrag ? uvp : null,
      am_rad: p.am_rad === true,
    };
  });
  const summe = Math.round(positionen.reduce((s, p) => s + p.betrag, 0) * 100) / 100;
  const gesamt = zahl(r.gesamt);
  const hinweise = [];
  if (r.hinweis) hinweise.push(String(r.hinweis).trim());
  if (gesamt !== null && Math.abs(gesamt - summe) > 0.01) hinweise.push('Summe der Positionen (' + summe.toFixed(2).replace('.', ',') + ' €) weicht vom Endbetrag (' + gesamt.toFixed(2).replace('.', ',') + ' €) ab.');
  const datum = /^\d{4}-\d{2}-\d{2}$/.test(String(r.datum || '')) ? String(r.datum) : null;
  return {
    datum: datum,
    haendler: String(r.haendler || '').trim().slice(0, 100),
    rechnung_nr: String(r.rechnung_nr || '').trim().slice(0, 60),
    positionen: positionen,
    gesamt: gesamt,
    hinweis: hinweise.join(' ').slice(0, 600) || null,
  };
}
