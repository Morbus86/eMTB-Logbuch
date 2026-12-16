'use strict';
/* eMTB-Logbuch (Julian) – „Mein Rad“: Modell und alle Bauteile frei eintragbar, Grenzwerte für Bremse und Kette.
   Vorgabe: Werksausstattung Cube Stereo Hybrid 140 HPC Race 625 29 (Modelljahr 2020, Art.-Nr. 336122) laut Cube-Archiv
   (archiv.cube.eu/en/2020/336122, abgerufen 16.12.2026). Getauschte Teile überschreibt Julian.
   Auswahllisten nur für den Bosch-Antrieb (System 2); alle anderen Bauteile sind Freitext. Grenzwerte werden aus dem Text erkannt (Shimano, SRAM, Kettentyp),
   sonst selbst eintragen.
   Wird vor wartung.js und app.js geladen und nutzt deren Helfer erst zur Laufzeit. */

const RAD_TEILE = [
  { k: 'gabel', l: 'Federgabel', ph: 'Hersteller, Modell, Federweg – z. B. Fox 36 · 150 mm' },
  { k: 'daempfer', l: 'Dämpfer', ph: 'Hersteller und Modell' },
  { k: 'motor', l: 'Motor', opt: [
    { v: 'Bosch Performance Line CX (Gen 4, System 2)' },
  ] },
  { k: 'akku', l: 'Akku', opt: [
    { v: 'Bosch PowerTube 625' },
    { v: 'Bosch PowerTube 500' },
  ] },
  { k: 'display', l: 'Display', opt: [
    { v: 'Bosch Kiox (BUI330)' },
    { v: 'Bosch Purion' },
    { v: 'Bosch Nyon (BUI350)' },
  ] },
  { k: 'bedienung', l: 'Bedienteil', ph: 'z. B. Bedieneinheit am Lenker' },
  { k: 'schaltung', l: 'Schaltung', ph: 'Hersteller, Modell, Gänge – z. B. … 12-fach' },
  { k: 'kassette', l: 'Kassette', ph: 'Modell und Abstufung' },
  { k: 'kette', l: 'Kette', ph: 'Hersteller, Modell, Gänge – z. B. … 12-fach' },
  { k: 'bremse', l: 'Bremse', ph: 'Hersteller und Modell, z. B. … 4-Kolben' },
  { k: 'scheiben', l: 'Bremsscheiben', ph: 'Hersteller, Durchmesser vorne/hinten' },
  { k: 'laufraeder', l: 'Laufräder', ph: 'Hersteller und Modell' },
  { k: 'reifen_vorne', l: 'Reifen vorne', ph: 'Modell und Breite' },
  { k: 'reifen_hinten', l: 'Reifen hinten', ph: 'Modell und Breite' },
  { k: 'sattelstuetze', l: 'Sattelstütze', ph: 'z. B. absenkbar, 31,6 mm' },
];
const RAD_TEIL_MAP = new Map(RAD_TEILE.map(t => [t.k, t]));

/* Werksausstattung laut Cube-Archiv. Die Bremsscheiben stehen dort nur mit Durchmesser, ohne Hersteller –
   deshalb kein automatischer Scheiben-Grenzwert. Ein Bedienteil ist nicht aufgeführt. */
const RAD_STANDARD = {
  modell: 'Cube Stereo Hybrid 140 HPC Race 625 29 (2020)',
  teile: {
    gabel: 'RockShox 35 Gold · 140 mm',
    daempfer: 'RockShox Deluxe Select · 185 × 55 mm',
    motor: 'Bosch Performance Line CX (Gen 4, System 2)',
    akku: 'Bosch PowerTube 625',
    display: 'Bosch Kiox (BUI330)',
    schaltung: 'SRAM NX Eagle Schaltwerk · SX Eagle Trigger, 12-fach',
    kassette: 'SRAM PG-1210 Eagle · 11–50',
    kette: 'SRAM SX Eagle, 12-fach',
    bremse: 'Shimano BR-MT420 · 4-Kolben',
    scheiben: '203 mm vorne / 180 mm hinten',
    laufraeder: 'Felgen CUBE EX30 · Naben Shimano MT400-B, Boost',
    reifen_vorne: 'Schwalbe Nobby Nic 2.6',
    reifen_hinten: 'Schwalbe Nobby Nic 2.6',
    sattelstuetze: 'CUBE Dropper · 31,6 mm, Hebel am Lenker',
  },
};

/* Grenzwerte aus dem Bauteil-Text. Belege (wie in Gregors App):
   Shimano-Scheibenbremse: Belag ≤ 0,5 mm (nur Belagmaterial), Scheibe ≤ 1,5 mm (Shimano-Anleitungen)
   SRAM: Belag + Trägerplatte ≤ 3 mm; Kette T-Type/Transmission 0,8 % (SRAM)
   11–13-fach-Ketten: 0,5 % (Richtwert Park Tool / Unior). Andere Hersteller (z. B. Magura): selbst eintragen. */
const bremsSysVon = text => (/shimano/i.test(text || '') ? 'shimano' : /\bsram\b/i.test(text || '') ? 'sram' : null);
function kettenGrenzeVon(text) {
  const t = String(text || '');
  if (/t-?type|transmission/i.test(t)) return 0.8;
  if (/\b1[123][- ]?(fach|speed|s)\b|\beagle\b/i.test(t)) return 0.5;
  return null;
}
function radGrenzenAuto(teile) {
  const b = bremsSysVon(teile.bremse), sc = bremsSysVon(teile.scheiben);
  return {
    belag_mm: b === 'shimano' ? 0.5 : b === 'sram' ? 3 : null,
    belag_mit_traeger: b === 'sram',
    scheibe_mm: sc === 'shimano' ? 1.5 : null,
    kette_pct: kettenGrenzeVon(teile.kette),
  };
}
const RAD_SYS_NAME = { shimano: 'Shimano', sram: 'SRAM' };
/** Woher ein Grenzwert stammt: Hersteller (automatisch erkannt) oder eigene Angabe */
function radGrenzQuelle(r, art) {
  const g = r.grenzen, auto = radGrenzenAuto(r.teile);
  if (g[art] === null || g[art] === undefined) return null;
  if (g[art] !== auto[art]) return 'eigene Angabe';
  if (art === 'kette_pct') return g[art] === 0.8 ? 'SRAM T-Type' : 'Richtwert Park Tool/Unior für 11–13-fach';
  const sys = bremsSysVon(art === 'scheibe_mm' ? r.teile.scheiben : r.teile.bremse);
  return RAD_SYS_NAME[sys] || 'eigene Angabe';
}

/** Aktuelles Rad: gespeicherter Datensatz „rad“ über der Vorgabe */
function rad() {
  const rec = typeof store !== 'undefined' && store.records.rad && !store.records.rad.geloescht ? store.records.rad.data || {} : {};
  const teile = { ...RAD_STANDARD.teile, ...(rec.teile || {}) };
  for (const k of Object.keys(teile)) if (teile[k] === null || teile[k] === '') delete teile[k];
  const grenzen = rec.grenzen ? { ...radGrenzenAuto(teile), ...rec.grenzen } : radGrenzenAuto(teile);
  return {
    modell: rec.modell || RAD_STANDARD.modell,
    teile, grenzen,
    axs: /\bAXS\b/i.test(teile.schaltung || ''),
    bremsSys: bremsSysVon(teile.bremse),
  };
}

/* ---------- Anzeige unter „Mehr“ ---------- */
function radFeld(t, val) {
  if (!t.opt) return `<input type="text" data-radfrei="${t.k}" value="${esc(val || '')}" placeholder="${esc(t.ph || 'Bezeichnung eintragen')}" maxlength="120" autocomplete="off">`;
  const bekannt = !val || t.opt.some(o => o.v === val);
  return `<div class="radwahl">
    <select data-radsel="${t.k}" aria-label="Auswahl"><option value="">– nicht angegeben –</option>${t.opt.map(o => `<option value="${esc(o.v)}" ${o.v === val ? 'selected' : ''}>${esc(o.v)}</option>`).join('')}<option value="__frei" ${bekannt ? '' : 'selected'}>Andere – selbst eintragen</option></select>
    <input type="text" data-radfrei="${t.k}" value="${esc(bekannt ? '' : val)}" placeholder="Bezeichnung eintragen" maxlength="120" ${bekannt ? 'hidden' : ''}>
  </div>`;
}
function radKarte() {
  const r = rad();
  const g = r.grenzen;
  const q = art => { const s = radGrenzQuelle(r, art); return s ? ` · ${s}` : ''; };
  return `<details class="card fsec" id="rad-form" ${typeof ui !== 'undefined' && ui.radOffen ? 'open' : ''}>
    <summary><span><strong>Mein Rad</strong><span class="sub">${esc(r.modell)} · Ausstattung für Anzeige, KI-Tipps und Wartung</span></span></summary>
    <div class="radbox">
    <div class="form">
      <div class="frow frow-wide"><div class="flabel"><label>Modell</label></div>
        <input type="text" data-radfrei="modell" value="${esc(r.modell)}" placeholder="Modell, Variante, Modelljahr" maxlength="120" autocomplete="off">
        <span class="hint">Vorgabe ist die Werksausstattung laut Cube-Archiv (Art.-Nr. 336122). Getauschte Teile einfach überschreiben, nicht vorhandene leeren.</span>
      </div>
      ${RAD_TEILE.map(t => `<div class="frow frow-wide"><div class="flabel"><label>${esc(t.l)}</label></div>${radFeld(t, r.teile[t.k])}</div>`).join('')}
      <h3 class="subhead">Grenzwerte für die Wartung</h3>
      <div class="frow"><div class="flabel"><label>Bremsbelag – Tausch bei</label></div>${stepper('grenzen.belag_mm', g.belag_mm, { u: 'mm', btn: 0.1, min: 0 }, '')}<span class="hint">${g.belag_mm == null ? 'nicht bekannt – Wert aus der Anleitung der Bremse eintragen' : `≤ ${esc(fmtNum(g.belag_mm))} mm${esc(q('belag_mm'))}`}</span></div>
      <div class="frow"><div class="flabel"><label>Belag gemessen</label></div><select data-path="grenzen.belag_mit_traeger" data-kind="bool-select"><option value="0" ${g.belag_mit_traeger ? '' : 'selected'}>nur Belagmaterial</option><option value="1" ${g.belag_mit_traeger ? 'selected' : ''}>Belag + Trägerplatte</option></select></div>
      <div class="frow"><div class="flabel"><label>Bremsscheibe – Tausch bei</label></div>${stepper('grenzen.scheibe_mm', g.scheibe_mm, { u: 'mm', btn: 0.05, min: 0 }, '')}<span class="hint">${g.scheibe_mm == null ? 'nicht bekannt – Mindestdicke steht meist auf der Scheibe' : `≤ ${esc(fmtNum(g.scheibe_mm))} mm${esc(q('scheibe_mm'))}`}</span></div>
      <div class="frow"><div class="flabel"><label>Kettenlängung – Tausch ab</label></div>${stepper('grenzen.kette_pct', g.kette_pct, { u: '%', btn: 0.05, min: 0 }, '')}<span class="hint">${g.kette_pct == null ? 'nicht bekannt – Wert des Kettenherstellers eintragen' : `${esc(fmtNum(g.kette_pct))} %${esc(q('kette_pct'))}`}</span></div>
      <p class="small muted">Steht bei Bremse oder Scheiben „Shimano“ oder „SRAM“ bzw. bei der Kette die Gangzahl (11- bis 13-fach) oder „Eagle“, werden die Grenzwerte automatisch gesetzt. Sonst trägst du sie aus der Anleitung selbst ein.</p>
    </div>
    <div class="actions">
      <button type="button" class="btn primary" data-radact="speichern">Rad speichern</button>
      <button type="button" class="btn ghost" data-radact="standard">Werksausstattung wiederherstellen</button>
    </div>
    </div>
  </details>`;
}

function radFormLesen() {
  const root = $('#rad-form');
  const wert = k => {
    const sel = root.querySelector(`[data-radsel="${k}"]`);
    const frei = root.querySelector(`[data-radfrei="${k}"]`);
    if (sel && sel.value !== '__frei') return sel.value || null;
    const t = frei ? frei.value.trim() : '';
    return t ? t.slice(0, 120) : null;
  };
  const teile = {};
  for (const t of RAD_TEILE) teile[t.k] = wert(t.k);
  const num = p => parseNum(root.querySelector(`[data-path="${p}"]`).value);
  return {
    modell: wert('modell') || RAD_STANDARD.modell,
    teile,
    grenzen: {
      belag_mm: num('grenzen.belag_mm'),
      belag_mit_traeger: root.querySelector('[data-path="grenzen.belag_mit_traeger"]').value === '1',
      scheibe_mm: num('grenzen.scheibe_mm'),
      kette_pct: num('grenzen.kette_pct'),
    },
  };
}
function radSpeichern(daten) {
  const rec = store.records.rad || { id: 'rad', typ: 'rad', created: nowIso(), data: {} };
  rec.data = daten;
  rec.geloescht = false;
  putRecord(rec);
  render();
}
/* Grenzwert-Felder nachführen, wenn Bremse, Scheiben oder Kette geändert werden */
function radGrenzenNachfuehren(k, wert) {
  const root = $('#rad-form');
  const setz = (p, v) => { const el = root.querySelector(`[data-path="${p}"]`); if (el) el.value = fmtInput(v); };
  if (k === 'bremse') {
    const auto = radGrenzenAuto({ bremse: wert });
    setz('grenzen.belag_mm', auto.belag_mm);
    root.querySelector('[data-path="grenzen.belag_mit_traeger"]').value = auto.belag_mit_traeger ? '1' : '0';
  }
  if (k === 'scheiben') setz('grenzen.scheibe_mm', radGrenzenAuto({ scheiben: wert }).scheibe_mm);
  if (k === 'kette') setz('grenzen.kette_pct', kettenGrenzeVon(wert));
}

// Auf-/Zugeklappt merken, damit „Mein Rad“ nach dem Speichern offen bleibt
document.addEventListener('toggle', ev => { if (ev.target.id === 'rad-form' && typeof ui !== 'undefined') ui.radOffen = ev.target.open; }, true);

document.addEventListener('change', ev => {
  const sel = ev.target.closest('[data-radsel]');
  if (sel) {
    const frei = $(`[data-radfrei="${sel.dataset.radsel}"]`);
    if (frei) { frei.hidden = sel.value !== '__frei'; if (!frei.hidden) frei.focus(); }
    return;
  }
  const frei = ev.target.closest('[data-radfrei]');
  if (frei && ['bremse', 'scheiben', 'kette'].includes(frei.dataset.radfrei)) radGrenzenNachfuehren(frei.dataset.radfrei, frei.value.trim());
});

document.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-radact]');
  if (!btn) return;
  const act = btn.dataset.radact;
  if (act === 'speichern') { radSpeichern(radFormLesen()); toast('Rad gespeichert'); return; }
  if (act === 'standard') {
    if (!confirm('Modell, alle Bauteile und Grenzwerte auf die Werksausstattung Race 625 (2020) zurücksetzen?')) return;
    radSpeichern({ modell: RAD_STANDARD.modell, teile: { ...RAD_STANDARD.teile }, grenzen: radGrenzenAuto(RAD_STANDARD.teile) });
    toast('Werksausstattung wiederhergestellt');
  }
});
