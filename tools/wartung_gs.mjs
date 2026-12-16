// Erzeugt apps-script/Wartung.gs aus den App-Dateien (app.js, rad.js, wartung.js).
// Das Backend rechnet die Fälligkeit damit 1:1 wie die App – keine zweite, abweichende Logik.
//
// Aufruf (im Repo-Ordner):  npm i --no-save acorn  &&  node tools/wartung_gs.mjs
// Nach jeder Änderung an Aufgaben oder Fälligkeit in der App neu erzeugen und Wartung.gs im Apps Script ersetzen.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let acorn;
try { acorn = require('acorn'); } catch { acorn = createRequire(process.cwd() + '/').call(null, 'acorn'); }

const QUELLEN = ['app.js', 'rad.js', 'wartung.js'];
// Einstiegspunkte: alles, was sie (transitiv) brauchen, wird übernommen
const WURZELN = ['baueAufgaben', 'faelligkeit', 'wartungCtx', 'aktuellerStand', 'STATUS_ORDNUNG', 'STATUS_TEXT', 'werStandard', 'intervallText', 'rad', 'WIRKUNGEN'];
// Im Backend ersetzt (Intl/Locale im Apps Script nicht verlässlich, Datum in der Zeitzone des Skripts)
const ERSATZ = new Set(['heuteIso', 'fmtNum', 'fmtD', 'fmtTag', 'store']);

const decl = new Map(); // Name -> { src, quelle, refs:Set }
for (const datei of QUELLEN) {
  const src = readFileSync(new URL(`../${datei}`, import.meta.url), 'utf8');
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script' });
  for (const node of ast.body) {
    const namen = [];
    if (node.type === 'FunctionDeclaration') namen.push(node.id.name);
    else if (node.type === 'VariableDeclaration') for (const d of node.declarations) if (d.id.type === 'Identifier') namen.push(d.id.name);
    if (!namen.length) continue;
    const refs = new Set();
    sammle(node, refs);
    for (const n of namen) decl.set(n, { src: src.slice(node.start, node.end), quelle: datei, refs, node, namen });
  }
}

function sammle(n, refs, parent, key) {
  if (!n || typeof n.type !== 'string') return;
  if (n.type === 'Identifier') {
    const istEigenschaft = parent && ((parent.type === 'MemberExpression' && key === 'property' && !parent.computed) ||
      (parent.type === 'Property' && key === 'key' && !parent.computed));
    if (!istEigenschaft) refs.add(n.name);
    return;
  }
  for (const [k, v] of Object.entries(n)) {
    if (k === 'start' || k === 'end') continue;
    if (Array.isArray(v)) v.forEach(x => sammle(x, refs, n, k));
    else if (v && typeof v === 'object') sammle(v, refs, n, k);
  }
}

const noetig = new Set();
const stapel = [...WURZELN];
while (stapel.length) {
  const n = stapel.pop();
  if (noetig.has(n) || ERSATZ.has(n) || !decl.has(n)) continue;
  noetig.add(n);
  for (const r of decl.get(n).refs) stapel.push(r);
}

// Kollisionen mit Code.gs verhindern (Apps Script: alle Dateien teilen einen globalen Namensraum)
const code = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
const codeAst = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
const codeNamen = new Set();
for (const node of codeAst.body) {
  if (node.type === 'FunctionDeclaration') codeNamen.add(node.id.name);
  else if (node.type === 'VariableDeclaration') node.declarations.forEach(d => d.id.type === 'Identifier' && codeNamen.add(d.id.name));
}
const kollision = [...noetig, ...ERSATZ].filter(n => codeNamen.has(n));
if (kollision.length) { console.error('Namenskollision mit Code.gs:', kollision.join(', ')); process.exit(1); }

// in Quelldatei-Reihenfolge ausgeben (Abhängigkeiten stehen in den Quellen schon vorher)
const knoten = new Set();
const teile = [];
for (const datei of QUELLEN) {
  const liste = [...decl.values()].filter(d => d.quelle === datei && d.namen.some(n => noetig.has(n)) && !knoten.has(d.node));
  liste.sort((a, b) => a.node.start - b.node.start);
  const blocks = [];
  for (const d of liste) { knoten.add(d.node); blocks.push(d.src); }
  if (blocks.length) teile.push(`/* ---------- aus ${datei} ---------- */\n${blocks.join('\n')}`);
}

const kopf = `/**
 * eMTB-Logbuch – Wartungslogik fürs Backend.
 * AUTOMATISCH ERZEUGT aus app.js, rad.js und wartung.js (tools/wartung_gs.mjs) – nicht von Hand ändern.
 * Rechnet die Fälligkeit genau wie die App. Wird von Code.gs (Aktion „faellig“, „erledigt“) benutzt.
 * Übernommen: ${[...noetig].sort().join(', ')}
 */

/* Datenspeicher wie in der App: wird vor jeder Berechnung aus dem Sheet gefüllt (wartungLaden_ in Code.gs) */
var store = { records: {} };

/* Ersatz für Anzeige-Helfer der App: Zahlen und Daten deutsch formatieren, „heute“ in der Zeitzone des Skripts */
function heuteIso() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Berlin', 'yyyy-MM-dd'); }
function fmtNum(n) {
  if (n === null || n === undefined || n === '') return '';
  const x = Math.round(Number(n) * 100) / 100;
  const [g, k] = String(Math.abs(x)).split('.');
  return (x < 0 ? '-' : '') + g.replace(/\\B(?=(\\d{3})+(?!\\d))/g, '.') + (k ? ',' + k : '');
}
function fmtD(d) { return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear(); }
function fmtTag(s) { const d = parseTag(s); return d ? fmtD(d) : '–'; }
`;
writeFileSync(new URL('../apps-script/Wartung.gs', import.meta.url), kopf + '\n' + teile.join('\n\n') + '\n');
console.log('Wartung.gs erzeugt:', noetig.size, 'Definitionen');
