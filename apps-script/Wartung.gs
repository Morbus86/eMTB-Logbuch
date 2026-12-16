/**
 * eMTB-Logbuch – Wartungslogik fürs Backend.
 * AUTOMATISCH ERZEUGT aus app.js, rad.js und wartung.js (tools/wartung_gs.mjs) – nicht von Hand ändern.
 * Rechnet die Fälligkeit genau wie die App. Wird von Code.gs (Aktion „faellig“, „erledigt“) benutzt.
 * Übernommen: MESS_ALLE, MESS_BREMSE, MESS_SCHEIBE, PROFIL_FELDER, RAD_MODELLE, RAD_STANDARD, RAD_SYS_NAME, RAD_TEILE, RAD_TEIL_MAP, REIFEN, REIFEN_SCHLAUCH_DICHT, STATUS_ORDNUNG, STATUS_TEXT, TERMIN_FELDER, TERMIN_LABEL, WER_PRIVAT, WIRKUNGEN, aktivesSetup, aktuellerStand, baueAufgaben, faelligkeit, fmtG, intervallText, letzterEintrag, parseNum, parseTag, plusMonate, plusTage, profil, rad, radGrenzQuelle, radGrenzenAuto, radOpt, radTeileVon, round2, setups, tageBis, wartungCtx, wartungen, werStandard
 */

/* Datenspeicher wie in der App: wird vor jeder Berechnung aus dem Sheet gefüllt (wartungLaden_ in Code.gs) */
var store = { records: {} };

/* Ersatz für Anzeige-Helfer der App: Zahlen und Daten deutsch formatieren, „heute“ in der Zeitzone des Skripts */
function heuteIso() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Berlin', 'yyyy-MM-dd'); }
function fmtNum(n) {
  if (n === null || n === undefined || n === '') return '';
  const x = Math.round(Number(n) * 100) / 100;
  const [g, k] = String(Math.abs(x)).split('.');
  return (x < 0 ? '-' : '') + g.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (k ? ',' + k : '');
}
function fmtD(d) { return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear(); }
function fmtTag(s) { const d = parseTag(s); return d ? fmtD(d) : '–'; }

/* ---------- aus app.js ---------- */
const WIRKUNGEN = ['besser', 'kein Unterschied', 'schlechter'];
const PROFIL_FELDER = [
  { k: 'groesse_cm', l: 'Körpergröße', u: 'cm', d: 186, btn: 1 },
  { k: 'gewicht_kg', l: 'Körpergewicht', u: 'kg', d: 95, btn: 1 },
  { k: 'gabel_federweg_mm', l: 'Gabel-Federweg', u: 'mm', d: 150, btn: 5 },
  { k: 'gabel_max_psi', l: 'Gabel max. Druck (Aufkleber)', u: 'psi', d: null, btn: 5 },
  { k: 'daempfer_hub_mm', l: 'Dämpfer-Hub (für Sag-Rechner)', u: 'mm', d: null, btn: 1 },
  { k: 'daempfer_max_psi', l: 'Dämpfer max. Druck (Aufkleber)', u: 'psi', d: null, btn: 5 },
  { k: 'sag_ziel_gabel', l: 'Sag-Ziel Gabel', u: '%', d: 20, btn: 1 },
  { k: 'sag_ziel_daempfer', l: 'Sag-Ziel Dämpfer', u: '%', d: 30, btn: 1 },
  { k: 'dichtmilch_ml', l: 'Dichtmilch je Reifen', u: 'ml', d: null, btn: 5 },
];
function parseNum(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).trim().replace(/\s/g, '').replace('−', '-').replace(',', '.').replace(/^\+/, '');
  if (s === '' || s === '-') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const round2 = n => Math.round(n * 100) / 100;
const setups = () => Object.values(store.records).filter(r => r.typ === 'setup' && !r.geloescht).sort((a, b) => b.created.localeCompare(a.created));
function aktivesSetup() {
  const s = setups();
  if (!s.length) return null;
  return [...s].sort((a, b) => (b.data.aktiviert_am || b.created).localeCompare(a.data.aktiviert_am || a.created))[0];
}
function profil() {
  const p = {};
  for (const f of PROFIL_FELDER) p[f.k] = f.d;
  const rec = store.records.profil;
  if (rec && rec.data) for (const [k, v] of Object.entries(rec.data)) if (v !== null && v !== undefined && v !== '') p[k] = v;
  return p;
}

/* ---------- aus rad.js ---------- */
const RAD_MODELLE = [
  { id: 'race', l: 'Cube Stereo Hybrid ONE44 HPC Race 800 (2026)', kurz: 'Race 800' },
  { id: 'tm', l: 'Cube Stereo Hybrid ONE44 HPC TM 800 (2026)', kurz: 'TM 800' },
  { id: 'slx', l: 'Cube Stereo Hybrid ONE44 HPC SLX 800 (2026)', kurz: 'SLX 800' },
  { id: 'slxevo', l: 'Cube Stereo Hybrid ONE44 HPC SLX Evo 800 (2026)', kurz: 'SLX Evo 800' },
  { id: 'at', l: 'Cube Stereo Hybrid ONE44 HPC AT 800 (2026)', kurz: 'AT 800' },
  { id: 'slt', l: 'Cube Stereo Hybrid ONE44 HPC SLT 800 (2026)', kurz: 'SLT 800' },
];
const REIFEN = [
  { v: 'Schwalbe Nobby Nic Performance 2.6', m: ['race'] },
  { v: 'Schwalbe Hans Dampf 2.6' },
  { v: 'Continental Kryptotal Fr 2.4 Enduro Soft', mv: ['tm'] },
  { v: 'Continental Kryptotal Re 2.4 Downhill Soft', mh: ['tm'] },
  { v: 'Continental Kryptotal 2.4', m: ['slx', 'slxevo'] },
  { v: 'Schwalbe Albert 2.5', m: ['at'] },
  { v: 'Schwalbe Albert Trail Pro 2.5' },
  { v: 'Schwalbe Albert Gravity Pro 2.5' },
];
const RAD_TEILE = [
  { k: 'gabel', l: 'Federgabel', opt: [
    { v: 'Fox 36 Float AWL HD Sport RAIL 2.0 R · 150 mm', m: ['race'] },
    { v: 'Fox 36 Float Performance GRIP · 150 mm', m: ['tm'] },
    { v: 'Fox 36 Float Rhythm · 150 mm', m: ['slx'] },
    { v: 'Fox 36 Float Rhythm GRIP · 150 mm', m: ['slxevo'] },
    { v: 'Fox 36 Float Factory GRIPX · 150 mm', m: ['at'] },
    { v: 'Fox 36 Float Factory GRIPX2 · 150 mm', m: ['slt'] },
  ] },
  { k: 'daempfer', l: 'Dämpfer', opt: [
    { v: 'Fox Float Rhythm R · 230 × 60 mm', m: ['race'] },
    { v: 'Fox Float X Performance', m: ['tm'] },
    { v: 'Fox Float Performance · 230 × 60 mm', m: ['slx', 'slxevo'] },
    { v: 'Fox Float X Factory · 230 × 60 mm, 2-Stufen-Hebel', m: ['at', 'slt'] },
  ] },
  { k: 'motor', l: 'Motor', opt: [
    { v: 'Bosch Performance Line CX (Gen 5, BDU38)', m: ['race', 'tm', 'slxevo'] },
    { v: 'Bosch Performance Line CX-R', m: ['slt'] },
  ] },
  { k: 'akku', l: 'Akku', opt: [
    { v: 'Bosch PowerTube 800', m: ['race', 'tm', 'slx', 'slxevo', 'at', 'slt'] },
  ] },
  { k: 'display', l: 'Display', opt: [
    { v: 'Bosch Purion 400', m: ['race'] },
    { v: 'Bosch Kiox 400C', m: ['tm', 'slx', 'slxevo', 'at'] },
  ] },
  { k: 'bedienung', l: 'Bedienteil', opt: [
    { v: 'Bosch Mini Remote', m: ['race', 'slxevo', 'at'] },
  ] },
  { k: 'schaltung', l: 'Schaltung', opt: [
    { v: 'Shimano XT RD-M8100 · Deore SL-M6100, 12-fach mechanisch', m: ['race'] },
    { v: 'Shimano XT RD-M8100 · XT SL-M8100, 12-fach mechanisch', m: ['slx'] },
    { v: 'Shimano XT Di2 RD-M8260 · SW-M8250, 12-fach elektronisch', m: ['slxevo', 'at'] },
    { v: 'SRAM GX Eagle Transmission AXS, 12-fach elektronisch', m: ['tm'], axs: true },
    { v: 'SRAM XX Eagle AXS Transmission · AXS Pod Ultimate, 12-fach', m: ['slt'], axs: true },
  ] },
  { k: 'kassette', l: 'Kassette', opt: [
    { v: 'Shimano Deore CS-M6100 · 10–51', m: ['race', 'slx', 'slxevo'] },
    { v: 'Shimano XT CS-M8100 · 10–51', m: ['at'] },
    { v: 'SRAM XS-1275 · 10–52', m: ['tm'] },
    { v: 'SRAM XS-1297 · 10–52', m: ['slt'] },
  ] },
  { k: 'kette', l: 'Kette', opt: [
    { v: 'KMC e12', m: ['race', 'slx'], grenze: 0.5 },
    { v: 'Shimano CN-M6100', m: ['slxevo'], grenze: 0.5 },
    { v: 'Shimano CN-M8100', m: ['at'], grenze: 0.5 },
    { v: 'SRAM XX Eagle Transmission Flattop', m: ['slt'], grenze: 0.8 },
  ] },
  { k: 'bremse', l: 'Bremse', opt: [
    { v: 'Shimano BR-MT420 · 4-Kolben', m: ['race'], sys: 'shimano' },
    { v: 'Shimano XT · 4-Kolben', m: ['slx'], sys: 'shimano' },
    { v: 'Shimano XT BR-M8220 · 4-Kolben, ABS vorne', m: ['slxevo'], sys: 'shimano' },
    { v: 'Shimano XT · 4-Kolben, ABS Pro', m: ['at'], sys: 'shimano' },
    { v: 'SRAM Maven Bronze', m: ['tm'], sys: 'sram' },
    { v: 'Magura Gustav Pro', m: ['slt'] },
  ] },
  { k: 'scheiben', l: 'Bremsscheiben', opt: [
    { v: 'Shimano · 203/203 mm', m: ['race'], sys: 'shimano' },
    { v: '203/203 mm', m: ['slx', 'slxevo', 'slt'] },
  ] },
  { k: 'laufraeder', l: 'Laufräder', opt: [
    { v: 'ACID SLX 30 · tubeless ready', m: ['race'] },
    { v: 'Newmen Beskar 30', m: ['tm'] },
    { v: 'Newmen Performance 30', m: ['slx', 'slxevo'] },
    { v: 'Newmen Phase 30', m: ['slt'] },
  ] },
  { k: 'reifen_vorne', l: 'Reifen vorne', opt: REIFEN.map(r => ({ v: r.v, m: [...(r.m || []), ...(r.mv || [])] })) },
  { k: 'reifen_hinten', l: 'Reifen hinten', opt: REIFEN.map(r => ({ v: r.v, m: [...(r.m || []), ...(r.mh || [])] })) },
  { k: 'sattelstuetze', l: 'Sattelstütze', opt: [
    { v: 'CUBE Dropper · 31,6 mm, Hebel am Lenker', m: ['race'] },
    { v: 'CUBE Dropper', m: ['slxevo'] },
    { v: 'Fox Transfer Factory', m: ['slt'] },
  ] },
];
const RAD_TEIL_MAP = new Map(RAD_TEILE.map(t => [t.k, t]));
const radOpt = (k, v) => { const t = RAD_TEIL_MAP.get(k); return (t && v && t.opt.find(o => o.v === v)) || null; };
function radTeileVon(modellId) {
  const out = {};
  for (const t of RAD_TEILE) { const o = t.opt.find(x => (x.m || []).includes(modellId)); if (o) out[t.k] = o.v; }
  return out;
}
const RAD_STANDARD = { modell: RAD_MODELLE[0].l, teile: { ...radTeileVon('race'), display: 'Bosch Kiox 400C' } };
function radGrenzenAuto(teile) {
  const b = radOpt('bremse', teile.bremse), s = radOpt('scheiben', teile.scheiben), c = radOpt('kette', teile.kette);
  return {
    belag_mm: b && b.sys === 'shimano' ? 0.5 : b && b.sys === 'sram' ? 3 : null,
    belag_mit_traeger: !!(b && b.sys === 'sram'),
    scheibe_mm: s && s.sys === 'shimano' ? 1.5 : null,
    kette_pct: c && c.grenze ? c.grenze : null,
  };
}
const RAD_SYS_NAME = { shimano: 'Shimano', sram: 'SRAM' };
function radGrenzQuelle(r, art) {
  const g = r.grenzen, auto = radGrenzenAuto(r.teile);
  if (g[art] === null || g[art] === undefined) return null;
  if (g[art] !== auto[art]) return 'eigene Angabe';
  if (art === 'kette_pct') return g[art] === 0.8 ? 'SRAM T-Type' : 'Richtwert Park Tool/Unior für 11–13-fach';
  const sys = art === 'scheibe_mm' ? (radOpt('scheiben', r.teile.scheiben) || {}).sys : (radOpt('bremse', r.teile.bremse) || {}).sys;
  return RAD_SYS_NAME[sys] || 'eigene Angabe';
}
function rad() {
  const rec = typeof store !== 'undefined' && store.records.rad && !store.records.rad.geloescht ? store.records.rad.data || {} : {};
  const teile = { ...RAD_STANDARD.teile, ...(rec.teile || {}) };
  for (const k of Object.keys(teile)) if (teile[k] === null || teile[k] === '') delete teile[k];
  const grenzen = rec.grenzen ? { ...radGrenzenAuto(teile), ...rec.grenzen } : radGrenzenAuto(teile);
  const schaltung = radOpt('schaltung', teile.schaltung);
  return {
    modell: rec.modell || RAD_STANDARD.modell,
    teile, grenzen,
    axs: schaltung ? !!schaltung.axs : /\bAXS\b/i.test(teile.schaltung || ''),
    bremsSys: (radOpt('bremse', teile.bremse) || {}).sys || null,
  };
}

/* ---------- aus wartung.js ---------- */
const WER_PRIVAT = 'Privat (selbst)';
const werStandard = a => (a && !a.werkstatt ? WER_PRIVAT : 'Multicycle Weiterstadt');
const REIFEN_SCHLAUCH_DICHT = 'Schlauch + Dichtmilch';
const MESS_BREMSE = ['belag_vorn_mm', 'belag_hinten_mm'];
const MESS_SCHEIBE = ['scheibe_vorn_mm', 'scheibe_hinten_mm'];
const MESS_ALLE = ['kette_pct', ...MESS_BREMSE, ...MESS_SCHEIBE];
const fmtG = v => String(v).replace('.', ',');
function baueAufgaben(r) {
  const g = r.grenzen, t = r.teile;
  const bremsName = RAD_SYS_NAME[r.bremsSys] || 'Herstellerangabe der Bremse';
  const qKette = radGrenzQuelle(r, 'kette_pct');
  const fox = /^Fox/i.test(t.gabel || '') && /^Fox/i.test(t.daempfer || '');
  const reifen = `${t.reifen_vorne || ''} ${t.reifen_hinten || ''}`;
  // aktivesSetup() und profil() kommen aus app.js – beim ersten Laden von wartung.js gibt es sie noch nicht
  const akt = typeof aktivesSetup === 'function' ? aktivesSetup() : null;
  const imSchlauch = !!(akt && akt.data.reifen && akt.data.reifen.system === REIFEN_SCHLAUCH_DICHT);
  const ml = typeof profil === 'function' ? parseNum(profil().dichtmilch_ml) : null;
  const menge = ml ? `${fmtG(ml)} ml je Reifen` : 'Füllmenge je Reifen unter „Mehr → Profil“ eintragen';
  const dicht = imSchlauch
    ? { monate: 3, km: 2000,
        quelle: `${/schwalbe/i.test(reifen) ? 'Schwalbe: Doc Blue wirkt ca. 2.000 km oder 2–7 Monate' : 'Herstellerangabe der Dichtmilch'} · 3 Monate eigener Vorschlag`,
        hinweis: `${menge} · Ventil auf 12 Uhr, Ventileinsatz raus, einfüllen, Einsatz rein, aufpumpen, Rad drehen · Erstbefüllung als „Erledigt“ eintragen – ab da läuft das Intervall` }
    : { wochen: 24, ...(/schwalbe/i.test(reifen)
      ? { quelle: 'Schwalbe (Doc Blue wirkt bis zu 7 Monate) · Intervall eigener Vorschlag', hinweis: `${ml ? `${menge} · ` : ''}je nach Bedingungen früher prüfen` }
      : /continental/i.test(reifen)
        ? { quelle: 'Continental', hinweis: `${ml ? `${menge} · ` : ''}je nach Bedingungen alle 4–24 Wochen` }
        : { quelle: 'Herstellerangabe der Dichtmilch · Intervall eigener Vorschlag', hinweis: `${ml ? `${menge} · ` : ''}je nach Bedingungen früher prüfen` }) };
  return [
    { id: 'W01', t: 'Erstinspektion', km: 200, monate: 2, einmalig: true, wer: 'Werkstatt', quelle: 'Cube', mess: MESS_ALLE, werkstatt: true, hinweis: 'Pflicht für die Garantie · Serviceheft stempeln · Bosch-Diagnoseprotokoll anfordern' },
    { id: 'W02', t: 'Inspektion inkl. Bosch-System', km: 2000, monate: 12, basisAuch: ['W01'], wer: 'Werkstatt', quelle: 'Cube, Bosch', mess: MESS_ALLE, werkstatt: true, hinweis: 'Serviceheft stempeln · Bosch-Diagnoseprotokoll anfordern' },
    { id: 'W03', t: 'Kette reinigen und schmieren', km: 200, wer: 'Gregor', quelle: 'Cube', hinweis: 'zusätzlich nach jeder Fahrt im Nassen oder im Sand' },
    { id: 'W04', t: 'Bremsbeläge kontrollieren', km: 400, wer: 'Gregor', quelle: 'Cube', mess: MESS_BREMSE },
    { id: 'W05', t: 'Kettenverschleiß messen', km: 500, wer: 'Gregor (ab Kettenlehre), sonst Werkstatt', quelle: `${g.kette_pct == null ? 'Grenzwert fehlt' : `Grenzwert ${fmtG(g.kette_pct)} % (${qKette})`} · Intervall eigener Vorschlag`, mess: ['kette_pct'], hinweis: 'Tausch über die Werkstatt mit Rechnung und Messwert (HUK)' },
    { id: 'W06', t: 'Service Gabel und Dämpfer', std: 125, monate: 12, wer: 'Werkstatt', quelle: fox ? 'Fox (125 h oder jährlich)' : 'Intervall wie bei Fox (125 h oder jährlich) – Herstellerangabe prüfen', werkstatt: true, hinweis: 'Motorstunden als Näherung für Fahrstunden (eigene Annahme)' },
    { id: 'W07', t: `Bremsbeläge prüfen${g.belag_mm == null ? '' : ` (≤ ${fmtG(g.belag_mm)} mm)`}`, monate: 1, wer: 'Gregor prüft · Tausch Werkstatt (HUK)', quelle: radGrenzQuelle(r, 'belag_mm') || bremsName, mess: MESS_BREMSE, hinweis: `${g.belag_mit_traeger ? 'Belag + Trägerplatte messen' : 'nur das Belagmaterial messen'} · bei Nässe und Schlamm öfter` },
    { id: 'W08', t: 'Bremsscheiben-Dicke messen', mitInspektion: true, wer: 'Werkstatt', quelle: radGrenzQuelle(r, 'scheibe_mm') || 'Herstellerangabe der Scheibe', mess: MESS_SCHEIBE },
    { id: 'W09', t: 'Bremsen entlüften (Bremsflüssigkeit wechseln)', monate: 24, wer: 'Multicycle in Jahr 1–2, danach Gregor', quelle: `Intervall eigener Vorschlag${r.bremsSys === 'shimano' ? ' · Shimano-Angabe nicht gefunden' : ''}`, werkstatt: true, hinweis: r.bremsSys === 'shimano' ? 'nur original Shimano-Mineralöl verwenden (Shimano)' : 'Bremsflüssigkeit laut Herstelleranleitung' },
    { id: 'W10', t: 'Akku-Kontakte reinigen, leicht fetten', monate: 3, wer: 'Gregor', quelle: 'Bosch · Intervall eigener Vorschlag' },
    { id: 'W11', t: 'Flow+ läuft aus', fix: { feld: 'flowplus_datum', monate: 12 }, einmalig: true, vorlaufTage: 30, wer: 'Gregor', quelle: 'Bosch', hinweis: 'danach 39,99 €/Jahr oder 4,99 €/Monat, keine automatische Verlängerung' },
    { id: 'W12', t: 'Lenker und Vorbau tauschen', fix: { feld: 'uebergabe_datum', monate: 120 }, einmalig: true, vorlaufTage: 60, wer: 'Werkstatt', quelle: 'Cube', werkstatt: true, hinweis: 'sofort nach Sturz oder Unfall' },
    { id: 'W13', t: 'Batterie im AXS-Pod tauschen', ohneIntervall: true, nurAxs: true, wer: 'Gregor', quelle: 'SRAM', hinweis: 'wenn die AXS-App sie als schwach meldet' },
    { id: 'W14', t: `Dichtmilch nachfüllen${ml ? ` (${fmtG(ml)} ml je Reifen)` : ''}`, nurDichtmilch: true, wer: 'Gregor', ...dicht },
    { id: 'W15', t: 'Akku-Ladestand prüfen (Lagerung)', fix: { feld: 'eingelagert_seit', monate: 6 }, einmalig: true, nurEingelagert: true, wer: 'Gregor', quelle: 'Bosch', hinweis: 'Ziel 30–60 %, Lagerung ideal 10–20 °C' },
    { id: 'W16', t: 'Rad im Lager bewegen', wochen: 3, nurEingelagert: true, start: 'eingelagert_seit', wer: 'Gregor', quelle: 'Cube', hinweis: 'alle 2–3 Wochen anheben, Räder und Kurbel rückwärts drehen' },
    { id: 'W17', t: 'HUK-Verschleißschutz endet – prüfen, ggf. kündigen', fix: { feld: 'rechnung_datum', monate: 36 }, einmalig: true, vorlaufTage: 61, wer: 'Gregor', quelle: 'HUK VFS A.3.2.2, B.2', hinweis: 'Kündigung spätestens 1 Monat vor Ende des Versicherungsjahres' },
    { id: 'W18', t: 'Dropper-Sattelstütze ausbauen, Mechanik reinigen und schmieren', monate: 12, wer: 'Werkstatt (mit der Inspektion)', quelle: 'ENDURO (allgemein) · Intervall eigener Vorschlag, Herstellerangabe fehlt', werkstatt: true, hinweis: 'nach jeder Fahrt das Standrohr abwischen · Herstellerangabe in der Komponentenanleitung bei der Übergabe prüfen' },
  ];
}
const TERMIN_FELDER = [
  { k: 'uebergabe_datum', l: 'Übergabe des Rads', hint: 'Start für Erstinspektion und alle Zeit-Intervalle' },
  { k: 'rechnung_datum', l: 'Rechnungsdatum', hint: 'Ende des HUK-Verschleißschutzes = + 3 Jahre' },
  { k: 'flowplus_datum', l: 'Flow+ aktiviert am', hint: 'läuft nach 12 Monaten aus' },
  { k: 'eingelagert_seit', l: 'Eingelagert seit', hint: 'leer = Rad in Benutzung' },
];
const TERMIN_LABEL = Object.fromEntries(TERMIN_FELDER.map(f => [f.k, f.l]));
const STATUS_TEXT = { ueberfaellig: 'überfällig', bald: 'bald fällig', unbekannt: 'Daten fehlen', ok: 'ok', info: 'Info', erledigt: 'erledigt', inaktiv: 'inaktiv' };
const STATUS_ORDNUNG = ['ueberfaellig', 'bald', 'unbekannt', 'ok', 'info', 'erledigt', 'inaktiv'];
function parseTag(s) {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function plusMonate(s, n) {
  const d = parseTag(s);
  if (!d) return null;
  const tag = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(tag, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d;
}
function plusTage(s, n) {
  const d = parseTag(s);
  if (!d) return null;
  d.setDate(d.getDate() + n);
  return d;
}
const tageBis = d => Math.round((d - parseTag(heuteIso())) / 86400000);
const wartungen = () => Object.values(store.records)
  .filter(r => r.typ === 'wartung' && !r.geloescht)
  .sort((a, b) => String(b.data.datum || '').localeCompare(String(a.data.datum || '')) || b.created.localeCompare(a.created));
function aktuellerStand() {
  const s = (store.records.stand && store.records.stand.data) || {};
  let km = parseNum(s.km), h = parseNum(s.motorstunden);
  for (const w of wartungen()) {
    if (w.data.km != null && (km === null || w.data.km > km)) km = w.data.km;
    if (w.data.motorstunden != null && (h === null || w.data.motorstunden > h)) h = w.data.motorstunden;
  }
  return { km, h, zeit: s.zeit || null, quelle: s.quelle || null, gemeldetKm: parseNum(s.km) };
}
function letzterEintrag(ids, nach) {
  return wartungen().find(w => ids.includes(w.data.aufgabe) && (!nach || String(w.data.datum || '') >= nach)) || null;
}
function intervallText(a) {
  if (a.ohneIntervall) return 'ohne festes Intervall';
  if (a.mitInspektion) return 'bei jeder Inspektion';
  if (a.fix) return `${TERMIN_LABEL[a.fix.feld]} + ${a.fix.monate % 12 === 0 ? `${a.fix.monate / 12} ${a.fix.monate === 12 ? 'Jahr' : 'Jahre'}` : `${a.fix.monate} Monate`}`;
  if (a.monate === 1 && !a.km && !a.std) return 'jeden Monat';
  const t = [];
  if (a.km) t.push(`${fmtNum(a.km)} km`);
  if (a.std) t.push(`${fmtNum(a.std)} Fahrstunden`);
  if (a.monate) t.push(a.monate === 1 ? '1 Monat' : a.monate % 12 === 0 && a.monate > 12 ? `${a.monate / 12} Jahre` : `${a.monate} Monate`);
  if (a.wochen) t.push(`${a.wochen} Wochen`);
  return `${a.einmalig ? 'einmalig nach ' : 'alle '}${t.join(' oder ')}${t.length > 1 ? ' (was zuerst eintritt)' : ''}`;
}
function faelligkeit(a, ctx) {
  const t = ctx.termine;
  const res = { a, status: 'ok', text: '', zuletzt: null, rest: Infinity };
  if (a.nurDichtmilch && !ctx.dichtmilch) return { ...res, status: 'inaktiv', text: 'nur mit Dichtmilch – im aktiven Setup unter Reifen → System „Tubeless“ oder „Schlauch + Dichtmilch“ wählen' };
  if (a.nurAxs && !ctx.axs) return { ...res, status: 'inaktiv', text: 'nur bei SRAM-AXS-Schaltung (laut „Mein Rad“)' };
  if (a.nurEingelagert && !t.eingelagert_seit) return { ...res, status: 'inaktiv', text: 'nur während der Einlagerung' };
  const seit = a.nurEingelagert ? t.eingelagert_seit : null;
  const letzter = letzterEintrag([a.id, ...(a.basisAuch || [])], seit);
  res.zuletzt = letzterEintrag([a.id], seit);
  if (a.ohneIntervall) return { ...res, status: 'info', text: a.hinweis };
  if (a.mitInspektion) return { ...res, status: 'info', text: 'wird bei jeder Inspektion mitgemessen' };
  if (a.einmalig && res.zuletzt) return { ...res, status: 'erledigt', text: `erledigt am ${fmtTag(res.zuletzt.data.datum)}` };

  let restKm = null, restH = null, restTage = null, faelligAm = null;
  const fehlt = [];
  if (a.fix) {
    const basis = t[a.fix.feld];
    if (!basis) fehlt.push(TERMIN_LABEL[a.fix.feld]);
    else { faelligAm = plusMonate(basis, a.fix.monate); restTage = tageBis(faelligAm); }
  } else {
    const startDatum = letzter ? letzter.data.datum : t[a.start || 'uebergabe_datum'];
    if (a.km) {
      const startKm = letzter ? letzter.data.km : 0;
      if (startKm === null || startKm === undefined) fehlt.push('km im letzten Eintrag');
      else if (ctx.km === null) fehlt.push('aktueller km-Stand');
      else restKm = startKm + a.km - ctx.km;
    }
    if (a.std) {
      const startH = letzter ? letzter.data.motorstunden : 0;
      if (startH === null || startH === undefined) fehlt.push('Motorstunden im letzten Eintrag');
      else if (ctx.h === null) fehlt.push('Motorstunden');
      else restH = startH + a.std - ctx.h;
    }
    if (a.monate || a.wochen) {
      if (!startDatum) fehlt.push(TERMIN_LABEL[a.start || 'uebergabe_datum']);
      else { faelligAm = a.monate ? plusMonate(startDatum, a.monate) : plusTage(startDatum, a.wochen * 7); restTage = tageBis(faelligAm); }
    }
  }
  const intervallTage = (a.monate || 0) * 30 + (a.wochen || 0) * 7;
  const vorlauf = a.vorlaufTage ?? Math.min(14, Math.max(3, Math.round(intervallTage * 0.2)));
  const kmWarn = a.km ? Math.max(20, a.km * 0.1) : 0;
  const werte = [restKm, restH, restTage].filter(v => v !== null);
  const teile = [];
  if (restKm !== null) teile.push(restKm < 0 ? `${fmtNum(-restKm)} km drüber` : `in ${fmtNum(restKm)} km`);
  if (restH !== null) teile.push(restH < 0 ? `${fmtNum(round2(-restH))} h drüber` : `in ${fmtNum(round2(restH))} h`);
  if (restTage !== null) teile.push(restTage < 0 ? `seit ${-restTage} ${-restTage === 1 ? 'Tag' : 'Tagen'} (${fmtD(faelligAm)})` : restTage === 0 ? 'heute' : `in ${restTage} ${restTage === 1 ? 'Tag' : 'Tagen'} (${fmtD(faelligAm)})`);
  if (!werte.length) return { ...res, status: 'unbekannt', text: `fehlt: ${fehlt.join(', ')}` };
  const ueber = werte.some(v => v < 0);
  const bald = (restKm !== null && restKm <= kmWarn) || (restH !== null && restH <= 10) || (restTage !== null && restTage <= vorlauf);
  // Sortierschlüssel: kleinster relativer Rest
  const rel = [];
  if (restKm !== null) rel.push(restKm / a.km);
  if (restH !== null) rel.push(restH / a.std);
  if (restTage !== null) rel.push(restTage / Math.max(1, intervallTage || 365));
  return { ...res, status: ueber ? 'ueberfaellig' : bald ? 'bald' : 'ok', text: teile.join(' · ') + (fehlt.length ? ` · fehlt: ${fehlt.join(', ')}` : ''), rest: Math.min(...rel) };
}
function wartungCtx() {
  const s = aktuellerStand();
  const akt = aktivesSetup();
  const sys = akt && akt.data.reifen ? akt.data.reifen.system : null;
  return { km: s.km, h: s.h, termine: profil(), tubeless: sys === 'Tubeless', dichtmilch: sys === 'Tubeless' || sys === REIFEN_SCHLAUCH_DICHT, axs: rad().axs };
}
