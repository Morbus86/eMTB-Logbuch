'use strict';
/* eMTB-Logbuch – Käufe & Rechnungen (seit 1.6.0)
   Ein Kauf = eine Rechnung mit Positionen (Artikel, Kategorie, Betrag, Listenpreis, „am Rad“).
   Belege liegen wie bei der Wartung im Drive-Ordner „eMTB-Logbuch Belege“ (Upload über das Apps Script).
   „Rechnungen zuordnen“ lädt mehrere PDFs auf einmal hoch und hängt jede an den Kauf, dessen
   Feld „datei“ genau dem Dateinamen entspricht (z. B. „Multicycle Radkauf.pdf“ aus dem OneDrive-Ordner).
   Seit 1.7.0: Dateien ohne passenden Kauf werden als neuer Kauf angelegt; die KI (Backend „rechnung_lesen“)
   liest Datum, Händler und Positionen – markiert mit „KI – bitte prüfen“, bis Gregor den Kauf einmal speichert.
   Nutzt die globalen Helfer aus app.js und wartung.js (belegVorbereiten, blobZuBase64, belegLinks, fmtEur …). */

const KAUF_KATEGORIEN = ['Rad', 'Bosch & Licht', 'Anbauteile', 'Diebstahlschutz', 'Werkzeug & Pflege', 'Bekleidung & Tragen', 'Wartung & Reparatur', 'Versand', 'Sonstiges'];
const GEWAEHRLEISTUNG_MONATE = 24;

const kaeufe = () => Object.values(store.records).filter(r => r.typ === 'kauf' && !r.geloescht)
  .sort((a, b) => String(b.data.datum || '').localeCompare(String(a.data.datum || '')) || b.created.localeCompare(a.created));
const kaufSumme = d => round2((d.positionen || []).reduce((s, p) => s + (Number(p.betrag) || 0), 0));
const kaufTitel = d => d.haendler || 'Kauf';
function gewaehrleistungBis(d) {
  if (d.gewaehrleistung_bis) return d.gewaehrleistung_bis;
  const g = d.datum ? plusMonate(d.datum, GEWAEHRLEISTUNG_MONATE) : null;
  return g ? `${g.getFullYear()}-${String(g.getMonth() + 1).padStart(2, '0')}-${String(g.getDate()).padStart(2, '0')}` : null;
}

function kaufAuswertung() {
  const liste = kaeufe();
  const kat = new Map(KAUF_KATEGORIEN.map(k => [k, 0]));
  let gesamt = 0, amRadKauf = 0, amRadListe = 0, ohneBeleg = 0;
  for (const r of liste) {
    const d = r.data;
    if (!(d.belege || []).length) ohneBeleg++;
    for (const p of d.positionen || []) {
      const b = Number(p.betrag) || 0;
      gesamt += b;
      const k = KAUF_KATEGORIEN.includes(p.kategorie) ? p.kategorie : 'Sonstiges';
      kat.set(k, kat.get(k) + b);
      if (p.am_rad) { amRadKauf += b; amRadListe += Number(p.uvp ?? b) || 0; }
    }
  }
  return { liste, gesamt: round2(gesamt), amRadKauf: round2(amRadKauf), amRadListe: round2(amRadListe), ohneBeleg,
    kategorien: [...kat.entries()].filter(([, v]) => v).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, round2(v)]) };
}

/* ---------- Ansicht ---------- */
function kaufKarte(r) {
  const d = r.data;
  const gw = gewaehrleistungBis(d);
  const gwLaeuft = gw && gw >= heuteIso();
  const pos = d.positionen || [];
  return `<article class="tl-item kauf">
    <div class="tl-dot"></div>
    <div class="tl-body">
      <div class="tl-h"><span class="tl-date">${esc(fmtTag(d.datum))}</span>
        ${d.ki_pruefen ? '<span class="badge warn">KI – bitte prüfen</span>' : ''}
        ${(d.belege || []).length ? '' : '<span class="badge warn">Beleg fehlt</span>'}
        ${gwLaeuft ? `<span class="badge ok">Gewährleistung bis ${esc(fmtTag(gw))}</span>` : ''}</div>
      <h3>${esc(kaufTitel(d))} · ${esc(fmtEur(kaufSumme(d)))}</h3>
      <details class="kpos"><summary class="small">${pos.length} Position${pos.length === 1 ? '' : 'en'}${d.rechnung_nr ? ` · Rechnung ${esc(d.rechnung_nr)}` : ''}</summary>
        <table class="ktable"><tbody>${pos.map(p => `<tr>
          <td>${esc(p.artikel || '')}${p.am_rad ? ' <span class="badge">am Rad</span>' : ''}<div class="small muted">${esc(p.kategorie || '')}${p.uvp != null && p.uvp !== p.betrag ? ` · Listenpreis ${esc(fmtEur(p.uvp))}` : ''}</div></td>
          <td class="num">${esc(fmtEur(Number(p.betrag) || 0))}</td></tr>`).join('')}</tbody></table>
      </details>
      ${d.notiz ? `<p class="small">${esc(d.notiz)}</p>` : ''}
      ${belegLinks(d.belege)}
      <div class="actions sm"><button class="btn sm" data-kact="bearbeiten" data-id="${r.id}">Bearbeiten</button></div>
    </div>
  </article>`;
}

function viewKaeufe() {
  const a = kaufAuswertung();
  return `<h2 class="pagetitle">Käufe &amp; Rechnungen</h2>
  <section class="card">
    <header class="card-h"><h3>Übersicht</h3><span class="sub">${a.liste.length} Rechnung${a.liste.length === 1 ? '' : 'en'}${a.ohneBeleg ? ` · ${a.ohneBeleg} ohne Beleg` : ''}</span></header>
    <div class="tiles">
      <div class="tile"><div class="tile-l">Ausgegeben</div><div class="tile-v">${esc(fmtEur(a.gesamt))}</div></div>
      <div class="tile"><div class="tile-l">Am Rad – Kaufpreis</div><div class="tile-v">${esc(fmtEur(a.amRadKauf))}</div></div>
      <div class="tile"><div class="tile-l">Am Rad – Listenpreis</div><div class="tile-v">${esc(fmtEur(a.amRadListe))}</div></div>
    </div>
    <p class="small muted">„Am Rad“ = Rad und fest verbaute Teile – Grundlage für die Versicherungssumme. Helm, Kleidung, Werkzeug und Pflegemittel zählen nicht dazu.</p>
    ${a.kategorien.length ? `<table class="ktable sum"><tbody>${a.kategorien.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${esc(fmtEur(v))}</td></tr>`).join('')}
      <tr class="total"><td>Gesamt</td><td class="num">${esc(fmtEur(a.gesamt))}</td></tr></tbody></table>` : ''}
    <div class="actions sm">
      <button class="btn sm primary" data-kact="neu">+ Kauf</button>
      <label class="btn sm">Rechnungen zuordnen<input type="file" id="k-dateien" accept="application/pdf,image/*" multiple hidden></label>
      <button class="btn sm ghost" data-view-go="wartung">Zur Wartung</button>
    </div>
    <p class="small muted">„Rechnungen zuordnen“: eine oder mehrere PDFs oder Fotos wählen. Gibt es schon einen Kauf mit genau diesem Dateinamen, hängt die Datei dort. Sonst legt die App einen neuen Kauf an und die KI liest Datum, Händler und Positionen – du prüfst nur noch.</p>
    ${ui.kupload ? `<p class="small"><span class="spin"></span> ${esc(ui.kupload)}</p>` : ''}
  </section>
  ${a.liste.length ? `<div class="timeline">${a.liste.map(kaufKarte).join('')}</div>` : '<p class="muted small">Noch keine Käufe. Rechnungen per Import (Mehr → Importieren) oder mit „+ Kauf“ eintragen.</p>'}`;
}

/* ---------- Lesbare Form fürs Sheet (Blatt „Käufe“) ---------- */
function lesbarKauf(rec) {
  const d = rec.data || {};
  const pos = d.positionen || [];
  return {
    Rechnungsdatum: d.datum ? fmtTag(d.datum) : '',
    'Händler': d.haendler || '',
    Rechnungsnummer: d.rechnung_nr || '',
    'Betrag (€)': kaufSumme(d),
    'davon am Rad (€)': round2(pos.filter(p => p.am_rad).reduce((s, p) => s + (Number(p.betrag) || 0), 0)),
    Positionen: pos.map(p => `${p.artikel || ''} (${p.kategorie || ''}): ${fmtNum(p.betrag)} €${p.am_rad ? ' · am Rad' : ''}`).join('\n'),
    'Gewährleistung bis': gewaehrleistungBis(d) ? fmtTag(gewaehrleistungBis(d)) : '',
    Datei: d.datei || '',
    Belege: (d.belege || []).map(b => `${b.typ || 'Beleg'}: ${b.url || b.name || ''}`).join('\n'),
    Notiz: d.notiz || '',
  };
}

/* ---------- Editor ---------- */
function kaufDefaults() {
  return { datum: heuteIso(), haendler: '', rechnung_nr: '', datei: null, gewaehrleistung_bis: null, notiz: null, belege: [],
    positionen: [{ artikel: '', kategorie: 'Anbauteile', betrag: null, uvp: null, am_rad: false }] };
}
function openKaufEditor(id) {
  const rec = id ? store.records[id] : null;
  ui.kedit = { id: rec ? rec.id : uid('k'), neu: !rec, dirty: false, neueBelege: [], uploads: 0, data: rec ? clone(rec.data) : kaufDefaults() };
  ui.view = 'kauf-edit';
  render();
  zeichneKaufEditor();
  window.scrollTo(0, 0);
}
function posZeile(p, i) {
  return `<div class="kposrow" data-pos="${i}">
    <input type="text" class="k-artikel" value="${esc(p.artikel || '')}" placeholder="Artikel" aria-label="Artikel">
    <select class="k-kat" aria-label="Kategorie">${KAUF_KATEGORIEN.map(k => `<option ${k === p.kategorie ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
    <label class="kfeld"><span>Betrag €</span><input type="text" inputmode="decimal" class="k-betrag" value="${esc(fmtInput(p.betrag))}" placeholder="0,00"></label>
    <label class="kfeld"><span>Listenpreis €</span><input type="text" inputmode="decimal" class="k-uvp" value="${esc(fmtInput(p.uvp))}" placeholder="–"></label>
    <label class="check"><input type="checkbox" class="k-amrad" ${p.am_rad ? 'checked' : ''}> am Rad</label>
    <button type="button" class="btn sm ghost danger" data-kact="pos-weg" data-idx="${i}" aria-label="Position entfernen">Entfernen</button>
  </div>`;
}
function zeichneKaufEditor() {
  const e = ui.kedit, d = e.data;
  $('#view').innerHTML = `<div class="keditor">
    <h2 class="pagetitle">${e.neu ? 'Kauf eintragen' : 'Kauf bearbeiten'}</h2>
    <section class="card"><div class="form">
      <div class="frow"><div class="flabel"><label>Datum</label></div><input type="date" id="k-datum" value="${esc(d.datum || '')}"></div>
      <div class="frow frow-wide"><div class="flabel"><label>Händler</label></div><input type="text" id="k-haendler" value="${esc(d.haendler || '')}" placeholder="z. B. Multicycle Weiterstadt"></div>
      <div class="frow frow-wide"><div class="flabel"><label>Rechnungsnummer</label></div><input type="text" id="k-nr" value="${esc(d.rechnung_nr || '')}"></div>
      <div class="frow"><div class="flabel"><label>Gewährleistung bis</label></div><input type="date" id="k-gw" value="${esc(d.gewaehrleistung_bis || '')}"><span class="hint">leer = Rechnungsdatum + 2 Jahre</span></div>
      <div class="frow frow-wide"><div class="flabel"><label>Dateiname der Rechnung</label></div><input type="text" id="k-datei" value="${esc(d.datei || '')}" placeholder="z. B. Rechnung Kettenöl.pdf"><span class="hint">für „Rechnungen zuordnen“ – genau wie die Datei heißt</span></div>
    </div></section>
    <section class="card">
      <header class="card-h"><h3>Positionen</h3><span class="sub" id="k-summe">${esc(fmtEur(kaufSumme(d)))}</span></header>
      <div id="k-positionen">${(d.positionen || []).map(posZeile).join('')}</div>
      <div class="actions sm"><button type="button" class="btn sm" data-kact="pos-neu">+ Position</button>${(d.belege || []).length ? '<button type="button" class="btn sm" data-kact="ki-lesen">Positionen mit KI aus dem Beleg lesen</button>' : ''}</div>
      ${e.kiLaeuft ? '<p class="small"><span class="spin"></span> KI liest den Beleg …</p>' : ''}
      ${d.ki_pruefen ? '<p class="small warn-text">Von der KI gelesen – bitte Beträge, Kategorien und „am Rad“ prüfen, dann speichern.</p>' : ''}
      <p class="small muted">Betrag = was du bezahlt hast (nach Rabatt). Listenpreis nur, wenn er abweicht – zählt für die Versicherungssumme. Versand als eigene Position.</p>
    </section>
    <section class="card">
      <header class="card-h"><h3>Belege</h3><span class="sub">Rechnung, Fotos · Google Drive</span></header>
      <div id="k-belege"></div>
      <div class="upload-row"><label class="btn sm">Datei wählen / Foto<input type="file" id="k-datei-upload" accept="image/*,application/pdf" multiple hidden></label></div>
    </section>
    <section class="card"><div class="form"><div class="frow frow-wide"><div class="flabel"><label>Notiz</label></div><textarea id="k-notiz" rows="3">${esc(d.notiz || '')}</textarea></div></div></section>
    ${e.neu ? '' : '<div class="actions"><button class="btn ghost danger" data-kact="loeschen">Kauf löschen</button></div>'}
    <div class="savebar"><button class="btn ghost" data-kact="abbrechen">Abbrechen</button><button class="btn primary" data-kact="speichern">Speichern</button></div>
  </div>`;
  zeichneKaufBelege();
}
function zeichneKaufBelege() {
  const el = $('#k-belege');
  if (!el || !ui.kedit) return;
  const b = ui.kedit.data.belege || [];
  el.innerHTML = (b.length ? `<ul class="belege edit">${b.map((x, i) => {
    const url = sichereUrl(x.url);
    return `<li><span class="b-typ">${esc(x.typ || 'Beleg')}</span>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(x.name || 'Datei')}</a>` : esc(x.name || 'Datei')}
      <button class="btn sm ghost danger" data-kact="beleg-weg" data-idx="${i}" aria-label="Beleg entfernen">Entfernen</button></li>`;
  }).join('')}</ul>` : '<p class="small muted">Noch keine Belege.</p>')
    + (ui.kedit.uploads ? `<p class="small"><span class="spin"></span> ${ui.kedit.uploads} Datei${ui.kedit.uploads === 1 ? '' : 'en'} wird hochgeladen …</p>` : '');
}
function leseKaufForm() {
  const e = ui.kedit, alt = e.data;
  const val = id => { const v = ($(id) || {}).value; return v && String(v).trim() ? String(v).trim() : null; };
  const positionen = $$('#k-positionen .kposrow').map(row => ({
    artikel: row.querySelector('.k-artikel').value.trim(),
    kategorie: row.querySelector('.k-kat').value,
    betrag: parseNum(row.querySelector('.k-betrag').value),
    uvp: parseNum(row.querySelector('.k-uvp').value),
    am_rad: row.querySelector('.k-amrad').checked,
  }));
  return { ...alt, datum: val('#k-datum'), haendler: val('#k-haendler') || '', rechnung_nr: val('#k-nr') || '', gewaehrleistung_bis: val('#k-gw'),
    datei: val('#k-datei'), notiz: val('#k-notiz'), positionen, belege: alt.belege || [] };
}
function speichereKauf() {
  const e = ui.kedit;
  if (e.uploads) { toast('Bitte warten, bis der Upload fertig ist.', 'err'); return; }
  const d = leseKaufForm();
  d.positionen = d.positionen.filter(p => p.artikel || p.betrag !== null);
  if (!d.datum) { toast('Bitte ein Datum eintragen.', 'err'); return; }
  if (!d.haendler) { toast('Bitte den Händler eintragen.', 'err'); return; }
  if (!d.positionen.length) { toast('Bitte mindestens eine Position eintragen.', 'err'); return; }
  if (d.positionen.some(p => p.betrag === null)) { toast('Jede Position braucht einen Betrag (0 bei Gratis-Artikeln).', 'err'); return; }
  delete d.ki_pruefen;
  const rec = store.records[e.id] || { id: e.id, typ: 'kauf', created: nowIso(), data: {} };
  rec.data = d;
  rec.geloescht = false;
  putRecord(rec);
  ui.kedit = null;
  ui.view = 'kaeufe';
  render();
  window.scrollTo(0, 0);
  toast(`Gespeichert · ${fmtEur(kaufSumme(d))}`);
}
async function kaufAbbrechen(ziel) {
  const e = ui.kedit;
  if (e && e.dirty && !confirm('Eingaben verwerfen?')) return false;
  if (e && e.neueBelege.length) for (const id of e.neueBelege) await belegLoeschenRemote(id);
  ui.kedit = null;
  ui.view = ziel || 'kaeufe';
  render();
  window.scrollTo(0, 0);
  return true;
}

/* ---------- KI: Rechnung lesen (1.7.0) ---------- */
async function rechnungPerKi(dateiId) {
  const j = await apiPost({ action: 'rechnung_lesen', datei_id: dateiId }, 180000);
  return j.rechnung;
}
const keinePositionen = d => !(d.positionen || []).some(p => p.artikel || p.betrag !== null);
function kiInDaten(d, r) {
  return { ...d,
    datum: r.datum || d.datum || heuteIso(),
    haendler: d.haendler || r.haendler || '',
    rechnung_nr: d.rechnung_nr || r.rechnung_nr || '',
    positionen: r.positionen && r.positionen.length ? r.positionen : d.positionen,
    notiz: [d.notiz, r.hinweis ? `KI-Hinweis: ${r.hinweis}` : null].filter(Boolean).join(' · ') || null,
    ki_pruefen: true };
}
async function kaufEditorKi(dateiId) {
  const e = ui.kedit;
  if (!e || e.kiLaeuft) return;
  const d = leseKaufForm();
  if (!keinePositionen(d) && !confirm('Die vorhandenen Positionen durch die von der KI gelesenen ersetzen?')) return;
  e.data = d; e.kiLaeuft = true; zeichneKaufEditor();
  try {
    const r = await rechnungPerKi(dateiId);
    if (!ui.kedit) return;
    ui.kedit.data = kiInDaten({ ...ui.kedit.data, positionen: [] }, r);
    ui.kedit.dirty = true;
    toast(`KI hat ${r.positionen.length} Position${r.positionen.length === 1 ? '' : 'en'} gelesen – bitte prüfen`);
  } catch (x) {
    toast(`KI konnte den Beleg nicht lesen: ${x.message}`, 'err');
  } finally {
    if (ui.kedit) { ui.kedit.kiLaeuft = false; zeichneKaufEditor(); }
  }
}
/* Neuer Kauf aus einer Datei: hochladen, von der KI lesen lassen, anlegen. Gibt die Kauf-ID zurück. */
async function kaufAusDatei(file) {
  const id = uid('k');
  const basis = { datum: heuteIso(), haendler: '', rechnung_nr: '', datei: file.name, gewaehrleistung_bis: null, notiz: null, belege: [], positionen: [] };
  const b = await kaufBelegHochladen(file, id, basis);
  basis.belege = [b];
  let d = basis, kiFehler = null;
  try { d = kiInDaten(basis, await rechnungPerKi(b.id)); }
  catch (x) { kiFehler = x.message; d = { ...basis, ki_pruefen: true, notiz: `KI konnte den Beleg nicht lesen (${x.message}) – bitte Positionen eintragen.`, positionen: [{ artikel: '', kategorie: 'Anbauteile', betrag: null, uvp: null, am_rad: false }] }; }
  putRecord({ id, typ: 'kauf', created: nowIso(), data: d, geloescht: false });
  return { id, kiFehler };
}

/* ---------- Upload ---------- */
async function kaufBelegHochladen(file, kaufId, d) {
  const vorb = await belegVorbereiten(file);
  if (vorb.blob.size > BELEG_MAX_BYTES) throw new Error(`${file.name}: größer als 10 MB`);
  const basis = (file.name || 'rechnung').replace(/\.[^.]+$/, '');
  const name = `${d.datum || heuteIso()}_Kauf_${d.haendler || ''}_${basis}`.replace(/[^\wäöüÄÖÜß.-]+/g, '-').slice(0, 90) + '.' + vorb.ext;
  const j = await apiPost({ action: 'beleg', wartung_id: kaufId, typ: 'Rechnung', name, mime: vorb.mime, daten: await blobZuBase64(vorb.blob) }, 180000);
  return j.beleg;
}
async function kaufEditorHochladen(files) {
  if (!backendOk() || !navigator.onLine) { toast('Belege hochladen geht nur mit Verbindung zum Backend.', 'err'); return; }
  let autoKi = null;
  for (const file of files) {
    ui.kedit.uploads++; zeichneKaufBelege();
    try {
      const b = await kaufBelegHochladen(file, ui.kedit.id, leseKaufForm());
      if (!ui.kedit) return;
      ui.kedit.data = { ...leseKaufForm(), belege: [...(ui.kedit.data.belege || []), b] };
      const dIn = $('#k-datei');
      if (dIn && !dIn.value) { dIn.value = file.name; ui.kedit.data.datei = file.name; }
      ui.kedit.neueBelege.push(b.id);
      ui.kedit.dirty = true;
      autoKi = autoKi || (keinePositionen(ui.kedit.data) ? b.id : null);
    } catch (e) {
      toast(`Upload fehlgeschlagen: ${e.message}`, 'err');
    } finally {
      if (ui.kedit) { ui.kedit.uploads--; zeichneKaufBelege(); }
    }
  }
  // noch keine Positionen: KI liest den ersten neuen Beleg gleich mit
  if (autoKi && ui.kedit) await kaufEditorKi(autoKi);
}
/* Mehrere Rechnungen auf einmal: Zuordnung über den Dateinamen (Feld „datei“). Bereits angehängte Dateien werden übersprungen. */
async function rechnungenZuordnen(files) {
  if (!backendOk() || !navigator.onLine) { toast('Rechnungen hochladen geht nur mit Verbindung zum Backend.', 'err'); return; }
  const norm = s => String(s || '').normalize('NFC').trim().toLowerCase();
  const nachDatei = new Map();
  for (const r of kaeufe().filter(x => x.data.datei)) {
    const k = norm(r.data.datei);
    nachDatei.set(k, [...(nachDatei.get(k) || []), r]);
  }
  let ok = 0, schon = 0;
  const fehlt = [], fehler = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const ziele = (nachDatei.get(norm(f.name)) || []).filter(r => !(r.data.belege || []).some(b => b.typ === 'Rechnung'));
    if (!nachDatei.has(norm(f.name))) { fehlt.push(f); continue; }
    if (!ziele.length) { schon++; continue; }
    ui.kupload = `Lade ${i + 1} von ${files.length}: ${f.name}`; render();
    try {
      // eine Datei kann zu mehreren Käufen gehören (z. B. zwei Händler-Rechnungen in einer PDF) – einmal hochladen, überall anhängen
      const b = await kaufBelegHochladen(f, ziele[0].id, ziele[0].data);
      for (const r of ziele) {
        const akt = store.records[r.id];
        akt.data.belege = [...(akt.data.belege || []), b];
        putRecord(akt);
      }
      ok++;
    } catch (e) { fehler.push(`${f.name}: ${e.message}`); }
  }
  // Dateien ohne passenden Kauf: neuen Kauf anlegen, KI liest die Positionen
  const neu = [];
  for (let i = 0; i < fehlt.length; i++) {
    const f = fehlt[i];
    ui.kupload = `Neuer Kauf ${i + 1} von ${fehlt.length}: ${f.name} – KI liest die Rechnung …`; render();
    try { neu.push(await kaufAusDatei(f)); }
    catch (e) { fehler.push(`${f.name}: ${e.message}`); }
  }
  ui.kupload = null; render();
  const teile = [];
  if (ok) teile.push(`${ok} zugeordnet`);
  if (schon) teile.push(`${schon} hatten schon eine Rechnung`);
  if (neu.length) teile.push(`${neu.length} neue${neu.length === 1 ? 'r Kauf' : ' Käufe'} angelegt – bitte prüfen`);
  if (neu.some(n => n.kiFehler)) teile.push('KI konnte nicht alles lesen');
  if (fehler.length) teile.push(`Fehler: ${fehler.join('; ')}`);
  toast(teile.join(' · ') || 'Nichts zu tun', fehler.length ? 'err' : '');
  // genau ein neuer Kauf: direkt zum Prüfen öffnen
  if (neu.length === 1 && !ok) openKaufEditor(neu[0].id);
}

/* ---------- Events ---------- */
document.addEventListener('click', async ev => {
  const btn = ev.target.closest('[data-kact]');
  if (!btn) return;
  switch (btn.dataset.kact) {
    case 'neu': openKaufEditor(null); break;
    case 'bearbeiten': openKaufEditor(btn.dataset.id); break;
    case 'abbrechen': await kaufAbbrechen('kaeufe'); break;
    case 'speichern': speichereKauf(); break;
    case 'ki-lesen': {
      const b = (ui.kedit.data.belege || []).find(x => x.typ === 'Rechnung') || (ui.kedit.data.belege || [])[0];
      if (b) await kaufEditorKi(b.id);
      break;
    }
    case 'pos-neu': {
      ui.kedit.data = leseKaufForm();
      ui.kedit.data.positionen.push({ artikel: '', kategorie: 'Anbauteile', betrag: null, uvp: null, am_rad: false });
      ui.kedit.dirty = true;
      zeichneKaufEditor();
      break;
    }
    case 'pos-weg': {
      const d = leseKaufForm();
      d.positionen.splice(Number(btn.dataset.idx), 1);
      ui.kedit.data = d; ui.kedit.dirty = true;
      zeichneKaufEditor();
      break;
    }
    case 'loeschen': {
      if (!confirm('Diesen Kauf löschen? Die Belege bleiben im Drive-Ordner erhalten.')) return;
      const rec = store.records[ui.kedit.id];
      if (rec) { rec.geloescht = true; putRecord(rec); }
      ui.kedit = null; ui.view = 'kaeufe'; render();
      break;
    }
    case 'beleg-weg': {
      const i = Number(btn.dataset.idx);
      const b = ui.kedit.data.belege[i];
      if (!b || !confirm(`Beleg „${b.name}“ entfernen und aus Google Drive löschen?`)) return;
      const ok = await belegLoeschenRemote(b.id);
      ui.kedit.data = { ...leseKaufForm(), belege: ui.kedit.data.belege.filter((_, j) => j !== i) };
      ui.kedit.neueBelege = ui.kedit.neueBelege.filter(x => x !== b.id);
      ui.kedit.dirty = true;
      zeichneKaufBelege();
      if (!ok) toast('Verknüpfung entfernt – die Datei liegt noch im Drive-Ordner.', 'err');
      break;
    }
  }
});
document.addEventListener('input', ev => {
  if (!ui.kedit || !ev.target.closest('.keditor')) return;
  ui.kedit.dirty = true;
  if (ev.target.classList.contains('k-betrag')) {
    const s = $('#k-summe');
    if (s) s.textContent = fmtEur(kaufSumme(leseKaufForm()));
  }
});
document.addEventListener('change', async ev => {
  const el = ev.target;
  if (el.id === 'k-dateien' && el.files && el.files.length) {
    const files = Array.from(el.files);
    el.value = '';
    await rechnungenZuordnen(files);
    return;
  }
  if (el.id === 'k-datei-upload' && el.files && el.files.length && ui.kedit) {
    const files = Array.from(el.files);
    el.value = '';
    await kaufEditorHochladen(files);
    return;
  }
  if (ui.kedit && el.closest('.keditor')) ui.kedit.dirty = true;
});
