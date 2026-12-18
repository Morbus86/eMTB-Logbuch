'use strict';
/* eMTB-Logbuch – Versicherung (ab 1.8.0): Vertragsdaten, Notruf, Versicherungsschein als Beleg,
   Wartezeit des Verschleißschutzes und Kündigungsfrist.
   Gespeichert als Datensatz id 'versicherung' mit typ 'rad' – den Typ kennt das Backend schon,
   deshalb braucht es dafür kein neues Code.gs. Nutzt Helfer aus wartung.js und app.js zur Laufzeit. */

const VERS_FELDER = [
  { k: 'versicherer', l: 'Versicherer', ph: 'z. B. HUK-COBURG' },
  { k: 'schein_nr', l: 'Versicherungsschein-Nr.', ph: 'steht oben auf dem Schein' },
  { k: 'summe_eur', l: 'Versicherungssumme (€)', art: 'eur' },
  { k: 'beitrag_eur', l: 'Beitrag Fahrrad pro Jahr (€)', art: 'eur' },
  { k: 'beginn', l: 'Versicherungsbeginn', art: 'date', hint: 'Ablauf und Verlängerung: jedes Jahr an diesem Tag' },
  { k: 'kuendigung_monate', l: 'Kündigungsfrist (Monate vor Ablauf)', art: 'int', hint: 'HUK: 1 Monat' },
  { k: 'verschleiss_ab', l: 'Verschleißschutz ab', art: 'date', hint: 'Ende der Wartezeit (HUK: 3 Monate ab Antrag) – leer = Beginn + 3 Monate' },
  { k: 'notruf', l: 'Notruf Schutzbrief (24 h)', art: 'tel', hint: 'bei Panne oder Unfall zuerst hier anrufen' },
  { k: 'schaden_tel', l: 'Schadenmeldung Telefon', art: 'tel' },
  { k: 'notiz', l: 'Notiz', ph: 'Bausteine, Besonderheiten' },
];

function versicherung() {
  const r = typeof store !== 'undefined' ? store.records.versicherung : null;
  return r && !r.geloescht ? (r.data || {}) : {};
}
const telHref = s => String(s || '').replace(/[^\d+]/g, '');

/* Abgeleitete Termine – alles als Date oder null */
function versicherungTermine(v = versicherung()) {
  const heute = heuteIso();
  const verschleissAb = parseTag(v.verschleiss_ab) || (v.beginn ? plusMonate(v.beginn, 3) : null);
  let ablauf = null;
  if (parseTag(v.beginn)) {
    for (let j = 1; j < 100; j++) { const d = plusMonate(v.beginn, 12 * j); if (tageBis(d) > 0) { ablauf = d; break; } }
  }
  const km = v.kuendigung_monate === null || v.kuendigung_monate === undefined || v.kuendigung_monate === '' || !Number.isFinite(Number(v.kuendigung_monate)) ? 1 : Number(v.kuendigung_monate);
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let kuendigenBis = ablauf ? plusMonate(iso(ablauf), -km) : null;
  let verpasst = false;
  // Frist fürs laufende Jahr schon vorbei: Vertrag verlängert sich sicher – nächste Frist zeigen
  if (kuendigenBis && tageBis(kuendigenBis) < 0) { verpasst = true; ablauf = plusMonate(iso(ablauf), 12); kuendigenBis = plusMonate(iso(ablauf), -km); }
  const p = typeof profil === 'function' ? profil() : {};
  const verschleissBis = p.rechnung_datum ? plusMonate(p.rechnung_datum, 36) : null;
  return { heute, verschleissAb, verschleissBis, ablauf, kuendigenBis, verpasst };
}

/* Status des Verschleißschutzes an einem Tag (ISO), für Karte und Wartungs-Editor */
function verschleissStatus(tagIso) {
  const v = versicherung();
  if (!v.versicherer && !v.beginn) return null;
  const t = versicherungTermine(v);
  const tag = parseTag(tagIso || heuteIso());
  if (!tag) return null;
  if (t.verschleissAb && tag < t.verschleissAb) return { ok: false, kurz: 'Wartezeit', text: `Verschleiß ist erst ab ${fmtD(t.verschleissAb)} versichert` };
  if (t.verschleissBis && tag >= t.verschleissBis) return { ok: false, kurz: 'beendet', text: `Verschleißschutz endete am ${fmtD(t.verschleissBis)} (3 Jahre nach Rechnungsdatum)` };
  return { ok: true, kurz: 'aktiv', text: t.verschleissBis ? `Verschleiß versichert bis ${fmtD(t.verschleissBis)}` : 'Verschleiß versichert' };
}

function versicherungKurz(v = versicherung()) {
  const teile = [v.versicherer, v.summe_eur != null ? fmtEur(v.summe_eur) : null, v.schein_nr ? `Schein ${v.schein_nr}` : null].filter(Boolean);
  return teile.join(' · ');
}

function versFeld(f, v) {
  const val = v[f.k];
  const id = `v-${f.k}`;
  let input;
  if (f.art === 'date') input = `<input type="date" id="${id}" data-vpath="${f.k}" data-vkind="date" value="${esc(val || '')}">`;
  else if (f.art === 'eur') input = `<input type="text" id="${id}" inputmode="decimal" data-vpath="${f.k}" data-vkind="num" value="${esc(val == null ? '' : fmtInput(val))}" placeholder="€" autocomplete="off">`;
  else if (f.art === 'int') input = `<input type="text" inputmode="numeric" id="${id}" data-vpath="${f.k}" data-vkind="int" value="${esc(val == null ? '' : val)}">`;
  else if (f.art === 'tel') input = `<input type="text" inputmode="tel" id="${id}" data-vpath="${f.k}" data-vkind="text" value="${esc(val || '')}" autocomplete="off">`;
  else input = `<input type="text" id="${id}" data-vpath="${f.k}" data-vkind="text" value="${esc(val || '')}" placeholder="${esc(f.ph || '')}" autocomplete="off">`;
  return `<div class="frow${f.art ? '' : ' frow-wide'}"><div class="flabel"><label for="${id}">${esc(f.l)}</label></div>${input}${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}</div>`;
}

function versicherungKarte() {
  const v = versicherung();
  const t = versicherungTermine(v);
  const st = verschleissStatus();
  const offen = typeof ui !== 'undefined' && ui.versOffen;
  const kurz = versicherungKurz(v);
  const zeilen = [];
  if (st) zeilen.push(`<li><span class="pill ${st.ok ? 'st-ok' : 'st-bald'}">${esc(st.kurz)}</span> ${esc(st.text)}${!st.ok && t.verschleissAb && tageBis(t.verschleissAb) > 0 ? ` <span class="muted">(noch ${tageBis(t.verschleissAb)} Tage)</span>` : ''}</li>`);
  if (t.ablauf) {
    const rest = tageBis(t.kuendigenBis);
    zeilen.push(`<li><span class="pill ${rest <= 61 ? 'st-bald' : ''}">Frist</span> ${t.verpasst ? 'Frist fürs laufende Jahr ist vorbei · nächster Ablauf' : 'Verlängert sich am'} ${esc(fmtD(t.ablauf))} · kündigen oder ändern bis <strong>${esc(fmtD(t.kuendigenBis))}</strong> <span class="muted">(noch ${rest} Tage)</span></li>`);
  }
  const belege = v.belege || [];
  return `<details class="card fsec" id="vers-form" ${offen ? 'open' : ''}>
    <summary><span><strong>Versicherung</strong><span class="sub">${esc(kurz || 'Vertrag, Notruf und Versicherungsschein')}</span></span></summary>
    <div class="radbox">
      ${v.notruf ? `<div class="actions sm"><a class="btn primary" href="tel:${esc(telHref(v.notruf))}">Notruf ${esc(v.notruf)}</a>${v.schaden_tel ? `<a class="btn" href="tel:${esc(telHref(v.schaden_tel))}">Schaden melden ${esc(v.schaden_tel)}</a>` : ''}</div>
      <p class="small muted">Bei Panne oder Unfall unterwegs zuerst den Notruf anrufen – der Versicherer organisiert die Hilfe selbst, sonst kann er die Leistung kürzen.</p>` : ''}
      ${zeilen.length ? `<ul class="plain-list vers-status">${zeilen.join('')}</ul>` : ''}
      <h3 class="subhead">Versicherungsschein</h3>
      <div id="vers-belege">${versBelegeHtml(belege)}</div>
      <div class="actions sm"><label class="btn sm">Datei wählen<input type="file" id="v-datei" accept="application/pdf,image/*" multiple hidden></label></div>
      <h3 class="subhead">Vertragsdaten</h3>
      <div class="form">${VERS_FELDER.map(f => versFeld(f, v)).join('')}</div>
      <p class="small muted">Der Verschleißschutz endet 3 Jahre nach dem Rechnungsdatum des Rads (Profil → Termine, Aufgabe W17). Im Wartungsbericht mit „nur HUK-relevant“ stehen die Vertragsdaten oben.</p>
      <div class="actions"><button type="button" class="btn primary" data-vact="speichern">Versicherung speichern</button></div>
    </div>
  </details>`;
}
function versBelegeHtml(belege) {
  const up = typeof ui !== 'undefined' && ui.versUploads ? `<p class="small"><span class="spin"></span> Datei wird hochgeladen …</p>` : '';
  if (!belege.length) return '<p class="small muted">Noch kein Versicherungsschein hinterlegt – PDF hier hochladen (liegt dann im Belege-Ordner in Google Drive).</p>' + up;
  return `<ul class="belege edit">${belege.map((x, i) => {
    const url = sichereUrl(x.url);
    return `<li><span class="b-typ">${esc(x.typ || 'Beleg')}</span>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(x.name || 'Datei')}</a>` : esc(x.name || 'Datei')}
      <button type="button" class="btn sm ghost danger" data-vact="beleg-weg" data-idx="${i}" aria-label="Beleg entfernen">Entfernen</button></li>`;
  }).join('')}</ul>` + up;
}

function versFormLesen() {
  const root = $('#vers-form');
  const d = {};
  root.querySelectorAll('[data-vpath]').forEach(el => {
    const k = el.dataset.vpath, kind = el.dataset.vkind;
    const s = el.value.trim();
    if (kind === 'num') d[k] = parseNum(s);
    else if (kind === 'int') d[k] = s === '' ? null : parseInt(s, 10);
    else d[k] = s === '' ? null : s.slice(0, 500);
  });
  return d;
}
function versSpeichern(daten) {
  const alt = store.records.versicherung;
  const rec = alt || { id: 'versicherung', typ: 'rad', created: nowIso(), data: {} };
  rec.data = { ...(alt ? alt.data : {}), ...daten };
  rec.geloescht = false;
  putRecord(rec);
}

async function versBelegeHochladen(files) {
  if (!backendOk() || !navigator.onLine) { toast('Hochladen geht nur mit Verbindung zum Backend.', 'err'); return; }
  const form = versFormLesen();
  for (const file of files) {
    ui.versUploads = (ui.versUploads || 0) + 1;
    $('#vers-belege').innerHTML = versBelegeHtml(versicherung().belege || []);
    try {
      const vorb = await belegVorbereiten(file);
      if (vorb.blob.size > BELEG_MAX_BYTES) throw new Error(`${file.name}: größer als 10 MB`);
      const basis = (file.name || 'versicherung').replace(/\.[^.]+$/, '');
      const name = `${form.beginn || heuteIso()}_Versicherung_${form.versicherer || ''}_${basis}`.replace(/[^\wäöüÄÖÜß.-]+/g, '-').slice(0, 90) + '.' + vorb.ext;
      const j = await apiPost({ action: 'beleg', wartung_id: 'versicherung', typ: 'Versicherungsschein', name, mime: vorb.mime, daten: await blobZuBase64(vorb.blob) }, 180000);
      versSpeichern({ ...versFormLesen(), belege: [...(versicherung().belege || []), j.beleg] });
      toast('Versicherungsschein gespeichert');
    } catch (e) {
      toast(`Upload fehlgeschlagen: ${e.message}`, 'err');
    } finally {
      ui.versUploads--;
      if ($('#vers-belege')) $('#vers-belege').innerHTML = versBelegeHtml(versicherung().belege || []);
    }
  }
}

/* Hinweis im Wartungs-Editor: HUK-relevant angehakt, aber Verschleiß am Datum (noch) nicht versichert */
function hukWartezeitHinweis() {
  const root = $('.weditor');
  const el = $('#w-huk-hinweis');
  if (!root || !el) return;
  const cb = root.querySelector('[data-path="huk"]');
  const datum = root.querySelector('[data-path="datum"]');
  const st = cb && cb.checked ? verschleissStatus(datum && datum.value) : null;
  el.textContent = st && !st.ok ? `Nicht versichert: ${st.text}` : '';
  el.hidden = !(st && !st.ok);
}

/* Kopfzeile im Wartungsbericht */
function versicherungBerichtZeile() {
  const v = versicherung();
  if (!v.versicherer && !v.schein_nr) return '';
  const t = versicherungTermine(v);
  const teile = [
    v.versicherer, v.schein_nr ? `Versicherungsschein ${v.schein_nr}` : null,
    v.summe_eur != null ? `Versicherungssumme ${fmtEur(v.summe_eur)}` : null,
    v.beginn ? `seit ${fmtTag(v.beginn)}` : null,
    t.verschleissAb ? `Verschleißschutz ab ${fmtD(t.verschleissAb)}${t.verschleissBis ? ` bis ${fmtD(t.verschleissBis)}` : ''}` : null,
  ].filter(Boolean);
  return `<p class="small">Versicherung: ${esc(teile.join(' · '))}</p>`;
}

document.addEventListener('toggle', ev => { if (ev.target.id === 'vers-form' && typeof ui !== 'undefined') ui.versOffen = ev.target.open; }, true);

document.addEventListener('change', async ev => {
  const el = ev.target;
  if (el.id === 'v-datei' && el.files && el.files.length) {
    const files = Array.from(el.files);
    el.value = '';
    await versBelegeHochladen(files);
    return;
  }
  if (el.closest && el.closest('.weditor') && (el.dataset.path === 'huk' || el.dataset.path === 'datum')) hukWartezeitHinweis();
});

document.addEventListener('click', async ev => {
  const btn = ev.target.closest('[data-vact]');
  if (!btn) return;
  const act = btn.dataset.vact;
  if (act === 'speichern') { versSpeichern(versFormLesen()); toast('Versicherung gespeichert'); render(); return; }
  if (act === 'beleg-weg') {
    const v = versicherung();
    const belege = [...(v.belege || [])];
    const b = belege[Number(btn.dataset.idx)];
    if (!b || !confirm(`„${b.name || 'Datei'}“ entfernen? Die Datei wird auch aus dem Belege-Ordner gelöscht.`)) return;
    belege.splice(Number(btn.dataset.idx), 1);
    versSpeichern({ belege });
    const weg = await belegLoeschenRemote(b.id);
    toast(weg ? 'Beleg entfernt' : 'Beleg entfernt – die Datei bleibt im Drive-Ordner (keine Verbindung)');
    $('#vers-belege').innerHTML = versBelegeHtml(belege);
  }
});
