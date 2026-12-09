/* HWF Administración · Calce de caja (Modelo 1 «Calendario semanal», aprobado por Gerencia el 09-12-2026).
   Lo publica web/patch_calce.py como administracion/calce.js (se carga al abrir el menú «Calce de caja» y queda en el caché del
   service worker). Código portado de la muestra docs/muestras_calce/muestras_calce.html, con datos REALES del script:
     calceDatos (por cobrar, por pagar, IVA F29, historial, cuadratura, faltantes) · calceLeer / calceGuardar (estado compartido
     entre Administración y Gerencia: ajustes, movimientos, cheques, IVA, parámetros, reglas aprendidas y avisos). Contrato: docs/calce_contrato.md.
   Guardado por operaciones con opId (idempotente) y versión por objeto; cola local sin conexión; conflictos visibles.
   Sin URL del script, sin clave y sin datos embebidos: todo llega en tiempo de ejecución con la conexión de la app. */
(function () {
"use strict";
if (window.hwfCalce) return;
/* ================= utilidades (de la muestra) ================= */
const FER = new Set(["2026-01-01","2026-04-03","2026-04-04","2026-05-01","2026-05-21","2026-06-21","2026-06-29","2026-07-16","2026-08-15","2026-09-18","2026-09-19","2026-10-12","2026-10-31","2026-11-01","2026-12-08","2026-12-25","2027-01-01","2027-03-26","2027-03-27","2027-05-01","2027-05-21","2027-06-21","2027-06-28","2027-07-16","2027-08-15","2027-09-17","2027-09-18","2027-09-19","2027-10-11","2027-10-31","2027-11-01","2027-12-08","2027-12-25","2028-01-01","2028-04-14","2028-04-15","2028-05-01","2028-05-21","2028-06-20","2028-06-26","2028-07-16","2028-08-15","2028-09-18","2028-09-19","2028-10-09","2028-10-27","2028-11-01","2028-12-08","2028-12-25"]); /* lista única: web/feriados.py */
const T0 = s => { const p = s.split("-").map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); };
const iso = t => new Date(t).toISOString().slice(0, 10);
const add = (s, n) => iso(T0(s) + n * 864e5);
const dow = s => new Date(T0(s)).getUTCDay();
const dif = (a, b) => Math.round((T0(a) - T0(b)) / 864e5);
const habil = s => { const w = dow(s); return w !== 0 && w !== 6 && !FER.has(s); };
const sigH = s => { let k = 0; while (!habil(s) && k++ < 20) s = add(s, 1); return s; };
const antH = s => { let k = 0; while (!habil(s) && k++ < 20) s = add(s, -1); return s; };
const masH = (s, n) => { for (let i = 0; i < n; i++) s = sigH(add(s, 1)); return s; };
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"], DIASL = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"], MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const okF = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const dm = s => okF(s) ? s.slice(8, 10) + "-" + s.slice(5, 7) : "—";
const dmy = s => okF(s) ? dm(s) + "-" + s.slice(0, 4) : "—";
const dlarga = s => okF(s) ? DIASL[dow(s)] + " " + Number(s.slice(8, 10)) + "-" + s.slice(5, 7) : "—";
const fm = n => { n = Math.round(n || 0); const s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); return (n < 0 ? "−$" : "$") + s; };
const fmN = n => fm(n).replace("$", "");
const pct = x => (Math.round(x * 10) / 10).toString().replace(".", ",") + " %";
const num = v => { const s = String(v == null ? "" : v).replace(/−/g, "-"); return Number(s.replace(/[^\d-]/g, "")) || 0; };
const numD = v => Number(String(v == null ? "" : v).replace(/\./g, "").replace(",", ".")) || 0;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sum = (a, f) => a.reduce((x, y) => x + (f ? f(y) : y), 0);
const med = a => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : Math.round((b[m - 1] + b[m]) / 2); };
const lunes = s => add(s, -((dow(s) + 6) % 7));
const finde = s => okF(s) && (dow(s) === 0 || dow(s) === 6);
const rutK = x => String(x || "").replace(/[^0-9kK]/g, "").toUpperCase().replace(/^0+/, "");
const idOk = s => /^[cp]:[0-9A-Za-z|.\- ]{1,90}$/.test(s);   /* mismo patrón que valida el script para ajustes y cheques */
const sano = s => String(s).replace(/[^\w:.|\- ]/g, "-").slice(0, 110);
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const $ = id => document.getElementById(id);
const MEDIOS = ["transferencia", "cheque a fecha", "cheque al día", "efectivo", "cargo en cuenta", "otro"];
const EST_Q = { por_emitir: "por emitir", cartera: "en cartera", cobrado: "cobrado / depositado", protestado: "protestado" };
const DEF = { saldoIni: null, saldoIniFecha: "", saldoMin: 0, ppmTasa: 0.125, recPct: 60, recDias: 15, diasPago: [2, 5], chequeDisp: 1, f29Dia: 20, horizonte: 45,
  umbrales: { concCli: 40, concDia: 35, exced: 10000000, excedDias: 5, ivaSube: 25, ciclo: 5, antic: 7, descPP: 2, minCasos: 3, horas: 24, concChq: 40 } };
/* ================= almacenamiento local (el shim de la app le antepone su prefijo) ================= */
const LK = { datos: "calce-datos", leer: "calce-leer", cola: "calce-cola", confl: "calce-confl", por: "calce-por" };
const lsG = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
/* ================= conexión (la misma de la app: código HWF1) ================= */
function conn() { for (const f of ["SYC", "syCfg", "cfg"]) { try { const fn = (0, eval)(f); if (typeof fn === "function") { const c = fn(); if (c && c.url) return c; } } catch (e) {} } return null; }
async function api(d) {
  const c = conn(); if (!c) return { ok: false, sinConexion: true, error: "Esta app no está conectada al script de Google." };
  try { const r = await fetch(c.url, { method: "POST", body: JSON.stringify(Object.assign({ clave: c.clave, app: "admin" }, d)) }), t = await r.text();
    try { return JSON.parse(t); } catch (e) { return { ok: false, red: true, error: "El script de Google no respondió bien." }; } }
  catch (e) { return { ok: false, red: true, error: "Sin conexión." }; }
}
/* ================= estado ================= */
let DAT = (d => d && okF(d.hoy) && Array.isArray(d.porCobrar) ? d : null)(lsG(LK.datos, null)), LEER = lsG(LK.leer, null), COLA = lsG(LK.cola, []), CONFL = lsG(LK.confl, []), BOX = null, C = null, AV = [], REG = {}, ESTIM = null;
if (!Array.isArray(COLA)) COLA = []; if (!Array.isArray(CONFL)) CONFL = [];
const ST = { cargando: false, err: "", red: false, enviando: false, errGuardar: [], ultimaLectura: 0, bloqueo: "" };
const UI = { alta: null, altaF: "", altaDir: -1, mas: false, sem: 0, abierto: null, verTodos: false, modoSim: false, filasChq: 1, chqFiltro: "rec", chqCp: "", chqAbierto: false, split: { fid: "", prov: "", rows: [], abierto: false, banco: "" }, verReglas: false };
let HOY = "", H = 45, FIN = "", SIN_APR = false;
/* objetos guardados + lo pendiente en la cola (lo que ve la pantalla) */
function fusion(tipo, d0, dn) { const b = Object.assign({}, d0 || {}); Object.keys(dn || {}).forEach(k => { if (dn[k] === null && !(tipo === "parametros" && k === "saldoIni")) delete b[k]; else if (tipo === "parametros" && k === "umbrales") b.umbrales = Object.assign({}, b.umbrales || {}, dn.umbrales); else b[k] = dn[k]; }); return b; }
function OBJ(tipo) {
  const base = (LEER && LEER.objetos && LEER.objetos[tipo]) || {}, out = {};
  Object.keys(base).forEach(id => { out[id] = Object.assign({}, base[id], { pend: false }); });
  COLA.filter(e => e.tipo === tipo).forEach(e => { const o = out[e.id];
    if (e.op === "guardar") out[e.id] = { id: e.id, v: o ? o.v : 0, d: fusion(tipo, o && !o.eliminado ? o.d : (o ? o.d : {}), e.datos), pend: true, por: lsG(LK.por, "") };
    else if (e.op === "eliminar" && o) out[e.id] = Object.assign({}, o, { eliminado: true, pend: true });
    else if (e.op === "restaurar" && o) { const n = Object.assign({}, o, { pend: true }); delete n.eliminado; out[e.id] = n; } });
  return out;
}
const vivos = tipo => { const o = OBJ(tipo); return Object.keys(o).filter(id => !o[id].eliminado).map(id => Object.assign({ id }, o[id])); };
function P() { const def = (LEER && LEER.parametrosPorDefecto) || (DAT && DAT.supuestos) || DEF, o = OBJ("parametros").general, p = JSON.parse(JSON.stringify(def));
  p.umbrales = Object.assign({}, DEF.umbrales, p.umbrales || {}); if (o && !o.eliminado) Object.keys(o.d || {}).forEach(k => { if (k === "umbrales") Object.assign(p.umbrales, o.d.umbrales); else p[k] = o.d[k]; });
  ["saldoMin", "ppmTasa", "recPct", "recDias", "chequeDisp", "f29Dia", "horizonte"].forEach(k => { if (typeof p[k] !== "number") p[k] = DEF[k]; }); if (!Array.isArray(p.diasPago) || !p.diasPago.length) p.diasPago = DEF.diasPago.slice(); return p; }
const CFG_DEF = { protesto: 0, est: 0, ventaDia: 0, plazoCob: 30, compraDia: 0, plazoPag: 30 };
/* Proveedores que entran al calce (pedido de Gerencia 09-12-2026): lista compartida en el servidor (regla cfg:provs, nombres en «origen»
   separados por «|»); vacía o sin regla = por defecto. Coincidencia por nombre normalizado (sin tildes, mayúsculas, sin espacios ni signos, contenido). */
const PROV_DEF = ["Montaraz", "Planet Pet"];
const normP = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function provsCalce() { const r = OBJ("regla")["cfg:provs"], t = r && !r.eliminado && r.d && typeof r.d.origen === "string" ? r.d.origen.split("|").map(x => x.trim()).filter(Boolean) : []; return t.length ? t : PROV_DEF.slice(); }
/* Nombre corto para mostrar (Gerencia 09-12-2026): la entrada de la lista que coincidió, en MAYÚSCULAS y sin espacios («MONTARAZ», «PLANETPET»).
   Solo presentación: ids, claves y lo guardado no cambian; la razón social completa queda en el detalle y en el Excel. */
const corto = nom => { const n = normP(nom), e = n && provsCalce().find(p => { const q = normP(p); return q && n.includes(q); }); return e ? normP(e) : nom; };
const docC = d => String(d || "").replace(/^Factura /, "F ").replace(/^Nota de cr[ée]dito /i, "NC ");
const provIn = nom => { const n = normP(nom); return !!n && provsCalce().some(p => { const q = normP(p); return q && n.includes(q); }); };
function CFG(k) { const r = OBJ("regla")["cfg:" + k]; return r && !r.eliminado && r.d && typeof r.d.valor === "number" ? r.d.valor : CFG_DEF[k]; }
/* ================= cola de operaciones (sin conexión, idempotente) ================= */
function guardarCola() { lsS(LK.cola, COLA); lsS(LK.confl, CONFL); }
function existe(tipo, id) { const o = LEER && LEER.objetos && LEER.objetos[tipo] && LEER.objetos[tipo][id]; return o || null; }
function encolar(op, tipo, id, datos) {
  const srv = existe(tipo, id);
  const ult = COLA.filter(e => e.tipo === tipo && e.id === id).pop();
  if (op === "guardar" && ult && ult.op === "guardar" && !ult.env) { ult.datos = fusion(tipo, ult.datos, datos); Object.keys(datos).forEach(k => { if (datos[k] === null) ult.datos[k] = null; }); }
  else {
    const muerto = ult ? ult.op === "eliminar" : !!(srv && srv.eliminado);
    if (op === "guardar" && muerto && (srv || ult)) COLA.push({ opId: uid("o"), op: "restaurar", tipo, id, datos: null, v: null, env: false });
    if (op === "eliminar" && !srv && ult && !ult.env && ult.op === "guardar") { COLA = COLA.filter(e => e !== ult); guardarCola(); return; }   /* creado y borrado antes de enviar: nada que mandar */
    COLA.push({ opId: uid("o"), op, tipo, id, datos: datos || null, v: null, env: false });
  }
  guardarCola(); programar(300);
}
let TMR = null;
function programar(ms) { clearTimeout(TMR); TMR = setTimeout(enviar, ms); }
async function enviar() {
  if (ST.enviando || !COLA.length) return;
  const por = lsG(LK.por, ""); if (!por) { pintarEstado(); return; }
  const vistos = new Set(), lote = [];
  for (const e of COLA) { const k = e.tipo + "|" + e.id; if (vistos.has(k)) continue; vistos.add(k); if (lote.length >= 60) break;
    if (e.v == null) { const s = existe(e.tipo, e.id); e.v = s ? s.v : 0; } e.env = true; lote.push(e); }
  if (!lote.length) return;
  guardarCola(); ST.enviando = true; pintarEstado();
  const r = await api({ accion: "calceGuardar", por, ops: lote.map(e => { const o = { op: e.op, tipo: e.tipo, id: e.id, v: e.v, opId: e.opId }; if (e.op === "guardar") o.datos = e.datos; return o; }) });
  ST.enviando = false;
  if (!r || r.red || r.sinConexion) { ST.red = true; pintarEstado(); programar(30000); return; }
  ST.red = false;
  if (r.ocupado) { programar(5000); pintarEstado(); return; }
  if (r.clave === false || r.permiso === false) { ST.bloqueo = r.error || "Sin permiso."; pintarEstado(); return; }
  if (!r.ok) {
    if (r.i != null && lote[r.i]) { const e = lote[r.i]; ST.errGuardar.push("No se guardó un cambio (" + e.tipo + "): " + (r.error || "dato inválido") + ". Se quitó de la cola."); COLA = COLA.filter(x => x !== e); }
    else ST.errGuardar.push(r.error || "No se pudo guardar.");
    lote.forEach(e => { if (COLA.includes(e)) { e.env = false; e.v = null; } }); guardarCola(); render(); if (r.i != null) programar(800); return;
  }
  const O = LEER = LEER || { rev: 0, objetos: {} }; O.objetos = O.objetos || {};
  (r.resultados || []).forEach(x => { const e = lote[x.i]; if (!e) return; const T = O.objetos[e.tipo] = O.objetos[e.tipo] || {};
    if (x.ok) { const ant = T[x.id] || null, d = e.op === "guardar" ? fusion(e.tipo, ant ? ant.d : {}, e.datos) : (ant ? ant.d : {});
      const n = Object.assign({}, ant || { id: x.id, tipo: e.tipo, creadoPor: por }, { v: x.v, d, por, mod: "" }); if (e.op === "eliminar") n.eliminado = true; else delete n.eliminado; T[x.id] = n; }
    else if (x.conflicto) { if (x.actual) T[e.id] = x.actual; else delete T[e.id];
      if (x.actual && x.actual.eliminado && e.op === "guardar") { COLA.push({ opId: uid("o"), op: "restaurar", tipo: e.tipo, id: e.id, datos: null, v: null, env: false }); COLA.push({ opId: uid("o"), op: "guardar", tipo: e.tipo, id: e.id, datos: e.datos, v: null, env: false }); }
      else if (e.tipo === "regla" && /^proy:/.test(e.id)) { /* foto semanal ya tomada por otra persona: nada que hacer */ }
      else CONFL.push({ tipo: e.tipo, id: e.id, op: e.op, datos: e.datos, actual: x.actual || null, error: x.error || "Otra persona cambió este dato." }); }
    COLA = COLA.filter(z => z !== e); });
  if (r.rev != null) O.rev = r.rev;
  lsS(LK.leer, LEER); guardarCola(); render();
  if (COLA.length) programar(200); else leer(true);
}
/* ================= lectura ================= */
async function leer(silencioso) {
  const r = await api({ accion: "calceLeer", rev: LEER && LEER.rev != null ? LEER.rev : undefined, incluirEliminados: true });
  if (r && r.ok && !r.igual) { LEER = { rev: r.rev, mod: r.mod, objetos: r.objetos || {}, parametros: r.parametros, parametrosPorDefecto: r.parametrosPorDefecto, limites: r.limites }; lsS(LK.leer, LEER); if (!silencioso || !COLA.length) render(); }
  return r;
}
async function cargar() {
  if (ST.cargando) return; ST.cargando = true; ST.err = ""; pintarEstado();
  const [a, b] = await Promise.all([api({ accion: "calceDatos" }), api({ accion: "calceLeer", incluirEliminados: true })]);
  ST.cargando = false;
  const neg = [a, b].find(r => r && (r.clave === false || r.permiso === false || r.sinConexion));
  if (neg) { ST.bloqueo = neg.error || "Sin permiso."; if (neg.clave === false || neg.permiso === false) { DAT = null; LEER = null; try { localStorage.removeItem(LK.datos); localStorage.removeItem(LK.leer); } catch (e) {} } render(); return; }
  ST.bloqueo = "";
  if (a && a.ok && okF(a.hoy) && Array.isArray(a.porCobrar)) { DAT = a; lsS(LK.datos, DAT); } else if (a && a.ok) ST.err = "El script de Google respondió sin los datos del calce."; else ST.err = (a && /desconocid/i.test(String(a.error || ""))) ? "El script de Google aún no tiene el calce (se actualiza solo dentro de la hora)." : (a && a.error) || "No se pudieron leer los datos del calce.";
  if (b && b.ok && b.objetos && typeof b.objetos === "object") { LEER = { rev: b.rev, mod: b.mod, objetos: b.objetos || {}, parametros: b.parametros, parametrosPorDefecto: b.parametrosPorDefecto, limites: b.limites }; lsS(LK.leer, LEER); }
  ST.red = !!(a && a.red); ST.ultimaLectura = Date.now(); render(); enviar();
}
/* ================= documentos reales (calceDatos) ================= */
let CXC = [], CXP = [], CLI = {}, PROV = {}, NOMC = {}, NOMP = {}, FUERA = { n: 0, m: 0, provs: 0 }, SINP = [];
function prepararDocs() {
  CXC = []; CXP = []; CLI = {}; PROV = {}; NOMC = {}; NOMP = {}; FUERA = { n: 0, m: 0, provs: 0 }; SINP = []; const fp = new Set();
  if (!DAT) return;
  (DAT.porCobrar || []).forEach(d => { const k = rutK(String(d.id || "").slice(2).split("|")[0]) || rutK(d.rut);   /* misma clave que usa el script en el id y en «clientes» */ const x = { id: d.id, key: k, cli: d.cliente || ("RUT " + d.rut), tipo: d.tipo || "Factura", num: String(d.num || ""), emi: okF(d.emision) ? d.emision : "", ven: okF(d.vence) ? d.vence : "", monto: Math.round(Number(d.saldo) || 0), chq: !!d.cheque, nc: (Number(d.saldo) || 0) < 0, edit: idOk(d.id) };
    if (!x.monto) return; CXC.push(x); if (!NOMC[k]) NOMC[k] = x.cli; });
  (DAT.porPagar || []).forEach(p => { const k = String(p.rut || ""); const x = { id: p.id, key: k, prov: p.proveedor || ("RUT " + p.rut), tipo: p.tipo || "Factura", num: String(p.num || ""), int: String(p.interno || ""), emi: okF(p.emision) ? p.emision : "", ven: okF(p.vence) ? p.vence : "", monto: Math.round(Number(p.saldo) || 0), nc: (Number(p.saldo) || 0) < 0, edit: idOk(p.id) };
    if (!x.monto) return; if (!provIn(x.prov)) { FUERA.n++; FUERA.m += x.monto; fp.add(k); return; } x.rs = x.prov; x.prov = corto(x.prov); CXP.push(x); if (!NOMP[k]) NOMP[k] = x.prov; });
  FUERA.provs = fp.size; SINP = provsCalce().filter(p => !CXP.some(x => normP(x.rs).includes(normP(p))));
  Object.keys(DAT.clientes || {}).forEach(k => { CLI[rutK(k)] = DAT.clientes[k]; });
  Object.keys(DAT.proveedores || {}).forEach(k => { const v = DAT.proveedores[k]; if (!NOMP[k] && !provIn(v && v.nombre)) return; PROV[k] = v; if (!NOMP[k]) NOMP[k] = corto(v.nombre); });
  CXC.forEach(d => { if (!CLI[d.key]) CLI[d.key] = { n: 0, casos: [], calle: null, plazo: null, atraso: null }; });
  CXP.forEach(p => { if (!PROV[p.key]) PROV[p.key] = { nombre: p.prov, n: 0, casos: [], desfase: null, plazo: null }; });
}
const nomCli = k => NOMC[k] || ("RUT " + k), nomProv = k => NOMP[k] || ("RUT " + k);
/* ================= aprendizaje: reglas transparentes (de la muestra; estados guardados en el servidor como «regla») ================= */
function sinAtipicos(a) { const m = med(a); return a.filter(v => Math.abs(v - m) <= Math.max(20, Math.abs(m) * 0.5)); }
let ATR_DEF = 0;
function correcciones() { /* de los ajustes de fecha que hizo la gente (no los aplicados desde avisos) */
  const c = {}, p = {}, aj = OBJ("ajuste");
  Object.keys(aj).forEach(id => { const o = aj[id]; if (o.eliminado || !o.d || !o.d.fecha || /^Aviso/.test(o.d.nota || "") || o.d.sim) return;
    if (id[0] === "c") { const d = CXC.find(z => z.id === id); if (!d || d.nc || !d.ven) return; const docs = CXC.filter(z => z.key === d.key && !z.nc), mm = med(docs.map(z => z.monto)); if (d.monto > 3 * mm) return; (c[d.key] = c[d.key] || {})[id] = dif(o.d.fecha, d.ven); }
    else { const d = CXP.find(z => z.id === id); if (!d || d.nc) return; const v = d.ven || (d.emi ? add(d.emi, 30) : ""); if (!v) return; (p[d.key] = p[d.key] || {})[id] = dif(o.d.fecha, v); } });
  return { c, p };
}
function avisoCuentas() { const t = {}, av = OBJ("aviso"); Object.keys(av).forEach(id => { const o = av[id]; if (o.eliminado) return; const tp = id.split(":")[0], x = t[tp] = t[tp] || { d: 0, a: 0 }; if (/^descartado/.test((o.d || {}).motivo || "")) x.d++; else x.a++; }); return t; }
function aprender() {
  const out = {}, Pm = P(), mc = Pm.umbrales.minCasos || 3, RG = OBJ("regla");
  const put = r => { const e = RG[r.id], ed = e && !e.eliminado ? e.d : null; r.estado = ed ? ed.estado : "nueva"; r.valorEf = ed && typeof ed.valorEf === "number" ? ed.valorEf : r.valor; r.activa = r.auto ? r.estado !== "borrada" : (r.estado === "aceptada" || r.estado === "editada"); out[r.id] = r; };
  const atrs = [];
  Object.keys(CLI).forEach(k => { const c = CLI[k], a = sinAtipicos((c.casos || []).filter(v => typeof v === "number"));
    if (a.length >= mc) { const calle = med(a), plazo = typeof c.plazo === "number" ? c.plazo : null, atr = plazo != null ? calle - plazo : (typeof c.atraso === "number" ? c.atraso : null);
      if (atr != null) { const v = Math.max(-60, Math.min(150, atr)), ex = (c.casos || []).length - a.length; atrs.push(v);
        put({ id: "cli:" + k + ":hist", tipo: "Atraso de cliente", clave: k, auto: true, valor: v, antes: 0, casos: a.length, origen: "Historial real de pagos (" + a.length + " pagos" + (ex ? "; " + ex + " atípico" + (ex > 1 ? "s" : "") + " excluido" + (ex > 1 ? "s" : "") : "") + "; días calle " + calle + ", plazo " + (plazo == null ? "—" : plazo) + ")", texto: x => nomCli(k) + ": suele pagar " + Math.abs(x) + " día" + (Math.abs(x) === 1 ? "" : "s") + " " + (x < 0 ? "antes" : "después") + " del vencimiento" }); } } });
  ATR_DEF = atrs.length >= mc ? med(atrs) : 0;
  const CO = correcciones();
  Object.keys(CO.c).forEach(k => { const co = Object.values(CO.c[k]); if (co.length < mc) return; const h = out["cli:" + k + ":hist"], base = h && h.activa ? h.valorEf : ATR_DEF, b = sinAtipicos(co);
    if (b.length >= mc && (b.every(v => v > base) || b.every(v => v < base))) { const m = med(b); put({ id: "cli:" + k + ":corr", tipo: "Atraso de cliente", clave: k, auto: true, valor: m, antes: base, casos: b.length, origen: "Correcciones manuales (" + b.length + ")", texto: v => nomCli(k) + ": suele pagar " + v + " días después del vencimiento; antes se suponían " + base }); } });
  Object.keys(PROV).forEach(k => { const a = sinAtipicos((PROV[k].casos || []).filter(v => typeof v === "number"));
    if (a.length >= mc) { const m = med(a); if (Math.abs(m) >= 2) put({ id: "prov:" + k + ":hist", tipo: "Día de pago a proveedor", clave: k, auto: true, valor: m, antes: 0, casos: a.length, origen: "Pagos reales del Libro Mayor (" + a.length + ")", texto: v => nomProv(k) + ": se le paga en promedio " + Math.abs(v) + " día" + (Math.abs(v) === 1 ? "" : "s") + " " + (v > 0 ? "después" : "antes") + " del vencimiento (antes se suponía el día de pago anterior al vencimiento)" }); } });
  Object.keys(CO.p).forEach(k => { const co = Object.values(CO.p[k]); if (co.length < mc) return; const b = sinAtipicos(co), h = out["prov:" + k + ":hist"], base = h && h.activa ? h.valorEf : 0;
    if (b.length >= mc && (b.every(v => v > base) || b.every(v => v < base))) { const m = med(b); put({ id: "prov:" + k + ":corr", tipo: "Día de pago a proveedor", clave: k, auto: true, valor: m, antes: base, casos: b.length, origen: "Correcciones manuales (" + b.length + ")", texto: v => nomProv(k) + ": lo pagas " + Math.abs(v) + " días " + (v > 0 ? "después" : "antes") + " del vencimiento (antes " + base + ")" }); } });
  /* avisos descartados → subir el umbral (propuesta) */
  const TC = avisoCuentas();
  Object.keys(TC).forEach(t => { const x = TC[t], U = UMB[t]; if (!U) return; const prev = RG["umbral:" + t], ya = prev && !prev.eliminado ? prev.d.casos || 0 : 0; if (x.d - ya < mc || x.d <= x.a) return; const nv = U.sube(Pm.umbrales[U.k]);
    put({ id: "umbral:" + t, tipo: "Umbral de aviso", clave: t, auto: false, valor: nv, antes: Pm.umbrales[U.k], casos: x.d, origen: "Avisos descartados (" + x.d + " veces; aplicados " + x.a + ")", texto: v => "Has descartado " + x.d + " veces el aviso «" + U.n + "»; ¿subir el umbral a " + U.fmt(v) + "? (hoy " + U.fmt(Pm.umbrales[U.k]) + ")", aplicar: v => { setParam({ umbrales: { [U.k]: v } }); guardarRegla("umbral:" + t, { estado: "aceptada", valorEf: v, casos: x.d }); }, sticky: true });
    if (out["umbral:" + t] && prev && !prev.eliminado && prev.d.casos === x.d) delete out["umbral:" + t]; });
  /* movimientos puntuales repetidos → proponer recurrente */
  const G = {}; vivos("movimiento").forEach(m => { const d = m.d; if (d.rec !== "una" || !okF(d.fecha) || d.sim) return; const k = String(d.desc || "").toLowerCase().trim(); (G[k] = G[k] || []).push(d); });
  Object.keys(G).forEach(k => { const g = G[k], meses = new Set(g.map(m => m.fecha.slice(0, 7))); if (meses.size < mc) return; if (vivos("movimiento").some(m => m.d.rec !== "una" && String(m.d.desc || "").toLowerCase().trim() === k)) return;
    const dia = med(g.map(m => +m.fecha.slice(8))), mo = med(g.map(m => m.monto)), n0 = g[0].desc, idr = "rec:" + sano(k);
    put({ id: idr, tipo: "Movimiento recurrente", clave: n0, auto: false, valor: mo, antes: null, casos: meses.size, origen: "Movimientos que agregaste a mano (" + [...meses].sort().map(m => MESES[+m.slice(5) - 1]).join(", ") + ")", texto: v => "«" + n0 + "»: lo agregaste a mano " + meses.size + " meses; ¿dejarlo mensual el día " + dia + " por " + fm(v) + "?",
      aplicar: v => { vivos("movimiento").filter(m => m.d.rec === "una" && String(m.d.desc || "").toLowerCase().trim() === k && m.d.fecha >= HOY).forEach(m => encolar("eliminar", "movimiento", m.id));
        const g0 = g[g.length - 1]; encolar("guardar", "movimiento", uid("m"), { desc: n0, cat: g0.cat || "Otro egreso", benef: g0.benef || null, medio: g0.medio || null, dir: g0.dir || -1, monto: v, rec: "mensual", dia: Math.min(31, Math.max(1, dia)), fecha: HOY, regla: "sig" }); guardarRegla(idr, { estado: "aceptada", valorEf: v }); } }); });
  /* proyectado vs real: fotos semanales de la proyección de cobros vs cobros reales del Libro Mayor */
  const bt = acierto(); const conDatos = bt.filter(b => b.real > 0 && b.p1 > 0);
  if (conDatos.length >= mc) { const rr = conDatos.map(b => b.real / b.p1); if (rr.every(x => x < 0.9) || rr.every(x => x > 1.1)) { const v = Math.max(50, Math.min(150, Math.round(100 * med(rr.map(x => Math.round(x * 1000) / 1000)))));
    put({ id: "factor:cobros", tipo: "Proyectado vs real", clave: "cobros", auto: false, valor: v, antes: 100, casos: conDatos.length, origen: "Cobros reales vs proyectados de " + conDatos.length + " semanas (Libro Mayor)", texto: x => "Los cobros reales han sido el " + x + " % de lo proyectado; ¿contar los cobros por vencer al " + x + " %?", aplicar: x => guardarRegla("factor:cobros", { estado: "aceptada", valorEf: x }) }); } }
  REG = out;
}
const reg = id => !SIN_APR && REG[id] && REG[id].activa ? REG[id] : null;
function atrCli(k) { const r = reg("cli:" + k + ":corr") || reg("cli:" + k + ":hist"); return r ? { d: Math.round(r.valorEf), r: r.id } : { d: ATR_DEF, r: null }; }
function factorCob() { const r = reg("factor:cobros"); return r ? { v: r.valorEf, r: r.id } : null; }
/* ================= sugeridos ================= */
function sugCxc(d, resto) {
  const Pm = P(), monto = resto == null ? d.monto : resto;
  if (d.chq) { const f0 = d.ven || d.emi || HOY; return { f: masH(sigH(f0 < HOY ? HOY : f0), Pm.chequeDisp), m: monto, t: "cheque recibido (informe de cobranza): disponible " + Pm.chequeDisp + " día(s) hábil(es) después de su fecha", r: null }; }
  const a = atrCli(d.key), ven = d.ven || (d.emi ? add(d.emi, typeof CLI[d.key].plazo === "number" ? CLI[d.key].plazo : 30) : "");
  if (!ven) return { f: sigH(add(HOY, Pm.recDias)), m: Math.round(monto * Pm.recPct / 100), t: "sin fecha de emisión ni vencimiento: se supone " + Pm.recPct + " % de recuperación", r: null, fuera: true };
  const esp = add(ven, a.d), fc = factorCob();
  if (ven >= HOY) { const m = fc ? Math.round(monto * fc.v / 100) : monto; return { f: sigH(esp < HOY ? HOY : esp), m, fa: monto - m, t: "por vencer: vencimiento + " + a.d + " días de atraso habitual" + (a.r ? "" : " (promedio de la cartera)") + (fc ? "; cobros al " + fc.v + " % (aprendido)" : ""), r: a.r || (fc ? fc.r : null) }; }
  if (esp >= HOY) return { f: sigH(esp), m: monto, t: "vencido dentro de su atraso habitual (" + a.d + " días)", r: a.r };
  return { f: sigH(add(HOY, Pm.recDias)), m: Math.round(monto * Pm.recPct / 100), t: "vencido fuera de patrón: se supone " + Pm.recPct + " % de recuperación en " + Pm.recDias + " días", r: null, fuera: true };
}
function diaPago(lim) { const dp = P().diasPago; let f = lim; for (let k = 0; k < 10; k++) { if (habil(f) && dp.includes(dow(f))) return f; f = add(f, -1); } return antH(lim); }
function sigPago(desde) { const dp = P().diasPago; let f = desde; for (let k = 0; k < 14; k++) { if (habil(f) && dp.includes(dow(f))) return f; f = add(f, 1); } return sigH(desde); }
function sugCxp(p, resto) {
  const monto = resto == null ? p.monto : resto, pl = PROV[p.key] && typeof PROV[p.key].plazo === "number" ? PROV[p.key].plazo : 30;
  const ven = p.ven || (p.emi ? add(p.emi, pl) : HOY);
  const r = reg("prov:" + p.key + ":corr") || reg("prov:" + p.key + ":hist"), sh = r ? Math.round(r.valorEf) : 0;
  if (ven < HOY && sh <= 0) return { f: sigPago(HOY), m: monto, t: "vencida: próximo día de pago (" + P().diasPago.map(x => DIAS[x]).join(" y ") + ")", r: null, ven };
  let f = r ? (sh > 0 ? sigH(add(ven, sh)) : antH(add(ven, sh))) : diaPago(ven);
  if (f < HOY) f = r ? sigPago(HOY) : (antH(ven) >= HOY ? antH(ven) : sigH(HOY));
  return { f, m: monto, t: r ? "vencimiento " + (sh > 0 ? "+ " : "− ") + Math.abs(sh) + " días (cómo se le paga a este proveedor)" : p.ven ? "día de pago (" + P().diasPago.map(x => DIAS[x]).join(" y ") + ") antes del vencimiento" : "sin vencimiento en el documento: emisión + " + pl + " días", r: r ? r.id : null, ven };
}
/* ================= IVA F29 (débito y crédito del script; remanente, PPM y retenciones manuales) ================= */
const IVA_CAMPOS = [["fact", "IVA de facturas emitidas", 1], ["bol", "IVA de boletas (tienda)", 1], ["nc", "IVA de notas de crédito emitidas", -1], ["comp", "IVA de facturas de compra", 1], ["ncp", "IVA de notas de crédito de proveedores", -1], ["rem", "Remanente de crédito del mes anterior", 1], ["base", "Ventas netas del mes (base PPM)", 1], ["ret", "Retención de honorarios", 1], ["iun", "Impuesto único de trabajadores", 1]];
const ivaMeses = () => ((DAT && DAT.iva) || []).map(x => x.mes);
function habMes(mes, hasta) { let n = 0; for (let f = mes + "-01"; f.slice(0, 7) === mes && (!hasta || f <= hasta); f = add(f, 1)) if (habil(f)) n++; return n; }
function ivaSug(mes) {
  const I = ((DAT && DAT.iva) || []).find(x => x.mes === mes); if (!I) return null;
  const de = I.debito || {}, cr = I.credito || {}; let k = 1;
  if (I.parcial) { const tot = habMes(mes), van = habMes(mes, add(HOY, -1)); k = van > 0 ? tot / van : 1; }
  const s = { fact: Math.round((de.fact || 0) * k), bol: Math.round((de.bol || 0) * k), nc: Math.round((de.nc || 0) * k), comp: Math.round((cr.comp || 0) * k), ncp: Math.round((cr.ncp || 0) * k), rem: 0, base: Math.round((I.baseNeta || 0) * k), ret: 0, iun: 0 };
  const ix = ivaMeses().indexOf(mes); if (ix > 0) s.rem = ivaCalc(ivaMeses()[ix - 1]).remSig;
  return { s, I, k };
}
function ivaCalc(mes) {
  const S0 = ivaSug(mes); if (!S0) return null; const s = S0.s, O = OBJ("iva")[mes], o = O && !O.eliminado ? O.d || {} : {}, v = {};
  IVA_CAMPOS.forEach(([k]) => { v[k] = typeof o[k] === "number" ? o[k] : s[k]; });
  const tasa = typeof o.ppmTasa === "number" ? o.ppmTasa : P().ppmTasa;
  const deb = v.fact + v.bol - v.nc, cre = v.comp - v.ncp, neto = deb - cre - v.rem, ppm = Math.round(v.base * tasa / 100);
  const pagar = Math.max(neto, 0), total = pagar + ppm + v.ret + v.iun, paga = okF(o.fechaPago) ? o.fechaPago : S0.I.fechaPago;
  return { mes, s, v, o, tasa, deb, cre, neto, ppm, pagar, remSig: Math.max(-neto, 0), total, paga, venceOrig: S0.I.vence, I: S0.I, k: S0.k, creEst: !!(S0.I.credito && S0.I.credito.estimado), parcial: !!S0.I.parcial };
}
const mesTxt = mes => MESES[+mes.slice(5) - 1] + "-" + mes.slice(2, 4);
/* ================= motor del flujo (de la muestra) ================= */
function chequesVivos() { return vivos("cheque").map(o => Object.assign({ id: o.id, pend: o.pend, v: o.v, hist: o.hist || [] }, o.d, { abona: (o.d && o.d.abona) || [] })); }
function movsVivos() { return vivos("movimiento").map(o => Object.assign({ id: o.id, pend: o.pend }, o.d)); }
function ovDe() { const ov = {}, aj = OBJ("ajuste"); Object.keys(aj).forEach(id => { const o = aj[id]; if (o.eliminado || !o.d) return; const x = {}; if (okF(o.d.fecha)) x.f = o.d.fecha; if (typeof o.d.monto === "number") x.m = o.d.monto; if (o.d.medio) x.medio = o.d.medio; if (o.d.nota) x.nota = o.d.nota; x.pend = o.pend; ov[id] = x; }); return ov; }
function expandMan(m, hasta) {
  const out = [], sh = f => m.regla === "ant" ? antH(f) : m.regla === "igual" ? f : sigH(f), desde = okF(m.fecha) ? m.fecha : HOY, hs = okF(m.hasta) && m.hasta < hasta ? m.hasta : hasta;
  if (m.rec === "una") { if (okF(m.fecha)) { const f = sh(m.fecha); if (f >= HOY && f <= hasta) out.push({ f, base: m.fecha }); } return out; }
  if (m.rec === "semanal") { const wd = (m.dia || 1) % 7; for (let f = desde > HOY ? desde : HOY; f <= hs; f = add(f, 1)) if (dow(f) === wd) { const g = sh(f); if (g >= HOY) out.push({ f: g, base: f }); } return out; }
  const y0 = +HOY.slice(0, 4), m0 = +HOY.slice(5, 7) - 2;
  for (let i = 0; i < 8; i++) { let y = y0, mo = m0 + i; while (mo < 0) { mo += 12; y--; } while (mo > 11) { mo -= 12; y++; }
    const ult = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), dias = m.rec === "quincenal" ? [m.dia || 1, (m.dia || 1) + 15] : [m.dia || 1];
    dias.forEach(dd => { const base = y + "-" + String(mo + 1).padStart(2, "0") + "-" + String(Math.min(dd, ult)).padStart(2, "0"); if (base < desde || base > hs) return; const f = sh(base); if (f >= HOY && f <= hasta) out.push({ f, base }); }); }
  return out;
}
function mk(k, dir, id, s, o, x) { o = o || {}; return Object.assign({ k, dir, id, sf: s.f, sm: s.m, f: o.f || s.f, m: o.m != null ? o.m : s.m, mf: !!o.f, mm: o.m != null, r: s.r || null, t: s.t || "", fa: s.fa || 0, medio: o.medio || null, ovPend: !!o.pend }, x); }
function calc(ovIn, opc) {
  opc = opc || {}; const Pm = P(), ov = ovIn || ovDe(); SIN_APR = !!opc.sinAprender;
  try {
  const M = [], CQ = {}, AL = {}, chs = chequesVivos().filter(q => !(opc.sinSim && (q.sim || q.estado === "por_emitir")) && q.estado !== "protestado");
  const docMonto = id => { const d = CXC.find(z => z.id === id) || CXP.find(z => z.id === id); return d ? Math.max(0, d.monto) : 0; };
  chs.slice().sort((a, b) => a.fecha < b.fecha ? -1 : 1).forEach(q => { let r = q.monto; (q.abona || []).forEach(id => { const lib = docMonto(id) - (CQ[id] || 0), x = Math.min(lib, r); if (x > 0) { CQ[id] = (CQ[id] || 0) + x; r -= x; (AL[q.id] = AL[q.id] || []).push([id, x]); } }); });
  /* cobros: facturas (y cheques del informe); las NC van el día del primer cobro esperado del mismo cliente */
  const primC = {};
  CXC.filter(d => !d.nc).forEach(d => { const cq = CQ[d.id] || 0, s = sugCxc(d, d.monto - cq); if (opc.sinVencFuera && s.fuera) s.m = 0; const x = mk("cobro", 1, d.id, s, ov[d.id], { cp: d.cli, ck: d.key, doc: d.tipo + " " + d.num, ven: d.ven, emi: d.emi, orig: d.monto, cq, venc: !!d.ven && d.ven < HOY, fuera: !!s.fuera, ref: d, chqDoc: d.chq, edit: d.edit }); M.push(x); if (!primC[d.key] || x.f < primC[d.key]) primC[d.key] = x.f; });
  CXC.filter(d => d.nc).forEach(d => { const f = primC[d.key]; const s = f ? { f, m: d.monto, t: "nota de crédito: se descuenta del primer cobro esperado del cliente" } : { f: HOY, m: 0, t: "nota de crédito sin factura abierta que compensar: no entra al flujo" };
    M.push(mk("cobro", 1, d.id, s, ov[d.id], { cp: d.cli, ck: d.key, doc: d.tipo + " " + d.num, ven: d.ven, emi: d.emi, orig: d.monto, cq: 0, venc: false, ref: d, nc: true, edit: d.edit })); });
  const primP = {};
  CXP.filter(p => !p.nc).forEach(p => { const cq = CQ[p.id] || 0, s = sugCxp(p, p.monto - cq); const x = mk("pago", -1, p.id, s, ov[p.id], { cp: p.prov, rs: p.rs, ck: p.key, benef: p.prov, doc: p.tipo + " " + p.num, int: p.int, ven: p.ven, venEf: s.ven, emi: p.emi, orig: p.monto, cq, venc: (p.ven || s.ven) < HOY, ref: p, sinVen: !p.ven, edit: p.edit }); M.push(x); if (!primP[p.key] || x.f < primP[p.key]) primP[p.key] = x.f; });
  CXP.filter(p => p.nc).forEach(p => { const f = primP[p.key]; const s = f ? { f, m: p.monto, t: "nota de crédito del proveedor: se descuenta del primer pago esperado" } : { f: HOY, m: 0, t: "nota de crédito del proveedor sin factura abierta: no entra al flujo" };
    M.push(mk("pago", -1, p.id, s, ov[p.id], { cp: p.prov, rs: p.rs, ck: p.key, benef: p.prov, doc: p.tipo + " " + p.num, int: p.int, ven: p.ven, venEf: p.ven, emi: p.emi, orig: p.monto, cq: 0, venc: false, ref: p, nc: true, edit: p.edit })); });
  ivaMeses().forEach(mes => { const I = ivaCalc(mes); if (!I) return; M.push(mk("iva", -1, "iva:" + mes, { f: I.paga, m: I.total, t: "F29 de " + mesTxt(mes) + (I.parcial ? " (mes en curso, proyectado)" : "") + " · estimado" }, null, { cp: "SII · Formulario 29", benef: "SII (Tesorería)", doc: "IVA " + mesTxt(mes) + " + PPM + retenciones", ven: I.venceOrig, cat: "IVA F29", ivaEst: true, mesIva: mes })); });
  const prot = CFG("protesto");
  chs.filter(q => q.estado !== "cobrado").forEach(q => { const f0 = sigH(q.fecha < HOY ? HOY : q.fecha), f = q.dir > 0 ? masH(f0, Pm.chequeDisp) : f0, m = q.dir > 0 ? Math.round(q.monto * (1 - prot / 100)) : q.monto;
    M.push({ k: q.dir > 0 ? "cheque" : "chequep", dir: q.dir, id: "q:" + q.id, qid: q.id, f, m, sf: f, sm: m, mf: false, mm: false, cp: corto(q.cp), rs: q.cp, benef: corto(q.cp), medio: q.medio || "cheque a fecha", doc: "Cheque · " + corto(q.cp) + " · " + dm(q.fecha) + (q.num ? " · n.º " + q.num : "") + (q.banco ? " · " + q.banco : ""), fechaChq: q.fecha, sim: !!q.sim, pe: q.estado === "por_emitir", man: true, chq: true, abona: q.abona || [], alloc: AL[q.id] || [], pend: q.pend,
      t: (q.estado === "por_emitir" ? "POR EMITIR (planificado); " : "") + (q.dir > 0 ? "cheque recibido" + (Pm.chequeDisp ? "; fondos disponibles " + Pm.chequeDisp + " día(s) hábil(es) después" : "") + (prot ? "; protesto supuesto " + prot + " %" : "") : "cheque girado por HWF") }); });
  movsVivos().filter(m => !(opc.sinSim && m.sim)).forEach(m => expandMan(m, add(HOY, 130)).forEach(x => { const id = "m:" + m.id + ":" + x.base; M.push(mk(m.dir > 0 ? "ingreso" : "oblig", m.dir, id, { f: x.f, m: m.monto, t: m.rec === "una" ? "movimiento puntual" : "recurrente " + m.rec }, null, { cp: m.desc, benef: m.benef || m.desc, medio: m.medio || null, doc: m.cat || "", cat: m.cat, man: true, mid: m.id, sim: !!m.sim, pend: m.pend })); }));
  if (CFG("est")) { const vd = CFG("ventaDia"), cd = CFG("compraDia"), pc = CFG("plazoCob"), pp = CFG("plazoPag"); for (let e = HOY; e <= FIN; e = add(e, 1)) { if (!habil(e)) continue;
    const fc = sigH(add(e, pc)), fp = antH(add(e, pp));
    if (vd && fc <= FIN) M.push({ k: "estc", dir: 1, id: "e:c:" + e, f: fc, m: vd, sf: fc, sm: vd, cp: "Ventas por facturar (estimado)", doc: "venta del " + dm(e), estim: true });
    if (cd && fp <= FIN && fp >= HOY) M.push({ k: "estp", dir: -1, id: "e:p:" + e, f: fp, m: cd, sf: fp, sm: cd, cp: "Compras por recibir (estimado)", doc: "compra del " + dm(e), estim: true }); } }
  /* REGLA ÚNICA (semana laboral, 09-12-2026): lo que cae en sábado o domingo se cuenta y se muestra el día hábil siguiente (sigH: el lunes, o el
     martes si el lunes es feriado), con su fecha original a la vista; el dato guardado no cambia. Los feriados de lunes a viernes son columna propia. */
  M.forEach(x => { if (finde(x.f)) { x.fOrig = x.f; x.f = sigH(x.f); } });
  const byD = {}; M.forEach(x => { (byD[x.f] = byD[x.f] || []).push(x); });
  const days = []; let sal = typeof Pm.saldoIni === "number" ? Pm.saldoIni : 0;
  for (let f = HOY; f <= FIN; f = add(f, 1)) { if (finde(f)) continue; const L2 = byD[f] || [];
    const g = k => sum(L2.filter(x => k.includes(x.k)), x => x.m);
    const d = { f, fer: FER.has(f), ini: sal, cob: g(["cobro"]), pag: g(["pago"]), obl: g(["iva", "oblig"]), ing: g(["ingreso"]), estc: g(["estc"]), estp: g(["estp"]), chq: g(["cheque"]), chqp: g(["chequep"]), movs: L2 };
    d.fin = sal + d.cob + d.ing + d.estc + d.chq - d.pag - d.obl - d.estp - d.chqp; sal = d.fin; days.push(d); }
  let minD = days[0] || { f: HOY, fin: sal, ini: sal, movs: [] }; days.forEach(d => { if (d.fin < minD.fin) minD = d; });
  return { M, days, byD, minD, bajo: days.filter(d => d.fin < Pm.saldoMin).length, negs: days.filter(d => d.fin < 0).length };
  } finally { SIN_APR = false; }
}
const enH = x => x.f >= HOY && x.f <= FIN;
function tramos(K) { const mn = P().saldoMin, runs = []; let r = null;
  K.days.forEach(d => { if (d.fin < mn) { if (!r) r = { s: d.f, e: d.f, w: d, dias: [] }; r.e = d.f; r.dias.push(d); if (d.fin < r.w.fin) r.w = d; } else if (r) { runs.push(r); r = null; } });
  if (r) runs.push(r); runs.forEach(x => { x.need = mn - x.w.fin; x.dur = x.dias.length; }); return runs; }
function minEn(K, a, b) { let m = Infinity; K.days.forEach(d => { if (d.f >= a && d.f <= b && d.fin < m) m = d.fin; }); return m; }
function conOv(id, cambio) { const o = ovDe(); o[id] = Object.assign({}, o[id] || {}, cambio); return o; }
function sugerencias(K, run) {
  const out = [], tras = sigH(add(run.e, 1)), base = run.w.fin;
  K.M.filter(x => x.k === "pago" && x.edit && !x.nc && x.f >= HOY && x.f <= run.w.f).sort((a, b) => b.m - a.m).slice(0, 4).forEach(x => {
    const t = tras; if (t > FIN) return;
    const C2 = calc(conOv(x.id, { f: t })), gan = minEn(C2, run.s, run.e) - base, nuevos = tramos(C2).filter(q => q.s > run.e).length - tramos(K).filter(q => q.s > run.e).length;
    const atraso = dif(t, x.venEf || x.ven || t);
    out.push({ tipo: "mover", x, t, gan, nuevos, atraso, txt: "Mover el pago de " + x.cp + " " + x.doc.replace("Factura ", "fact. ") + " (" + fm(x.m) + ") del " + dm(x.f) + " al " + dlarga(t), nota: (atraso > 0 ? atraso + " días después de su vencimiento: negociar con el proveedor" : "dentro del plazo, sin atraso") + (nuevos > 0 ? "; ojo: crea un nuevo descalce más adelante" : ""), ov: { id: x.id, c: { f: t } } }); });
  const obj = run.s > HOY ? (antH(add(run.s, -1)) < HOY ? sigH(HOY) : antH(add(run.s, -1))) : sigH(HOY);
  K.M.filter(x => x.k === "cobro" && x.edit && !x.nc && x.f > run.w.f && x.f <= add(run.w.f, 25)).sort((a, b) => b.m - a.m).slice(0, 3).forEach(x => {
    const C2 = calc(conOv(x.id, { f: obj })), gan = minEn(C2, run.s, run.e) - base;
    out.push({ tipo: "cobro", x, t: obj, gan, nuevos: 0, atraso: 0, txt: "Gestionar con " + x.cp + " el pago de " + x.doc + " (" + fm(x.m) + ", vence " + dm(x.ven) + ", esperado " + dm(x.f) + ") para el " + dlarga(obj), nota: "suele pagar " + atrCli(x.ck).d + " días después del vencimiento", ov: { id: x.id, c: { f: obj } } }); });
  out.sort((a, b) => (a.nuevos > 0) - (b.nuevos > 0) || (b.gan >= run.need) - (a.gan >= run.need) || (a.atraso > 0) - (b.atraso > 0) || b.gan - a.gan);
  const monto = Math.ceil(run.need / 100000) * 100000, ini = run.s > HOY ? antH(add(run.s, -1)) : sigH(HOY), mn = P().saldoMin;
  let dev = sigH(add(run.e, 1)); while (dev < FIN) { if (minEn(K, dev, FIN) - monto >= mn) break; dev = sigH(add(dev, 1)); }
  out.push({ tipo: "fin", t: ini, gan: monto, nuevos: 0, txt: "Financiamiento de corto plazo (línea de crédito o factoring) por " + fm(monto) + " del " + dm(ini) + " al " + dm(dev), nota: "último recurso: tiene costo financiero", fin: { monto, ini, dev } });
  return out;
}
/* aplicar una sugerencia: queda como ajuste manual (o movimiento) guardado en el servidor */
function aplicarSug(sg, desde) {
  if (sg.fin) { const sim = UI.modoSim || undefined; encolar("guardar", "movimiento", uid("m"), { desc: "Financiamiento corto plazo", cat: "Crédito", dir: 1, monto: sg.fin.monto, rec: "una", fecha: sg.fin.ini, regla: "sig", nota: "Aviso: " + String(desde || "").slice(0, 80), sim });
    encolar("guardar", "movimiento", uid("m"), { desc: "Devolución financiamiento", benef: "Banco o factoring", medio: "transferencia", cat: "Crédito", dir: -1, monto: sg.fin.monto, rec: "una", fecha: sg.fin.dev, regla: "sig", nota: "Aviso: " + String(desde || "").slice(0, 80), sim }); }
  else guardarAjuste(sg.ov.id, sg.ov.c, "Aviso: " + String(desde || "sugerencia").slice(0, 80));
}
/* ================= riesgos y oportunidades (reglas explícitas, de la muestra) ================= */
const UMB = {
  conc_cli: { n: "concentración de cobros en un cliente", k: "concCli", sube: v => Math.min(90, v + 10), fmt: v => v + " %" },
  conc_dia: { n: "concentración de pagos en un día", k: "concDia", sube: v => Math.min(90, v + 10), fmt: v => v + " %" },
  conc_chq: { n: "concentración de cheques de un girador", k: "concChq", sube: v => Math.min(90, v + 10), fmt: v => v + " %" },
  exced: { n: "excedente de caja", k: "exced", sube: v => v + 5000000, fmt: v => fm(v) },
  iva_sube: { n: "IVA estimado sube", k: "ivaSube", sube: v => v + 15, fmt: v => v + " %" },
  ciclo: { n: "descalce de plazos (ciclo de caja)", k: "ciclo", sube: v => v + 5, fmt: v => v + " días" },
  antic: { n: "pago antes de tiempo", k: "antic", sube: v => v + 3, fmt: v => v + " días" }
};
const horasDesde = s => { const m = /(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s || "")) || /(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/.exec(String(s || "")); if (!m) return null;
  const t = m[1].length === 4 ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]);
  const g = /(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(String((DAT && DAT.actualizado && DAT.actualizado.generado) || "")); const ahora = g ? Date.UTC(+g[1], +g[2] - 1, +g[3], +g[4], +g[5]) : null; return ahora == null ? null : (ahora - t) / 36e5; };
function avisos(K) {
  const A = [], Pm = P(), U = Pm.umbrales, mn = Pm.saldoMin, runs = tramos(K);
  const accSug = run => { const sg = sugerencias(K, run).filter(s => s.tipo !== "fin" && s.gan > 0 && !s.nuevos); return sg[0] || null; };
  if (typeof Pm.saldoIni !== "number") A.push({ id: "datos:saldoini", tipo: "datos", clase: "d", q: "Falta el saldo inicial de caja y bancos: los saldos parten en $0", monto: 0, dia: HOY, por: "Regla: parámetro «saldo inicial» sin dato (el banco no viene en los datos).", acc: { txt: "Ingresar el saldo inicial arriba (saldo real de bancos al cierre de ayer)", tarea: true } });
  runs.forEach(run => { const s = accSug(run) || sugerencias(K, run).find(x => x.tipo === "fin");
    A.push({ id: "bajo:" + run.s, tipo: "bajo", clase: "r", q: (run.w.fin < 0 ? "Saldo negativo" : "Saldo bajo el mínimo") + " desde el " + dlarga(run.s) + " (" + run.dur + " día" + (run.dur > 1 ? "s" : "") + ")", monto: run.need, dia: run.w.f, por: "Regla: saldo proyectado < mínimo " + fm(mn) + ". Peor día " + dm(run.w.f) + " con " + fm(run.w.fin) + ".", acc: s ? { txt: s.txt, sg: s } : null }); });
  const sems = {}; K.M.filter(x => x.k === "cobro" && !x.nc && enH(x)).forEach(x => { const w = lunes(x.f); const o = sems[w] = sems[w] || { tot: 0, c: {} }; o.tot += x.m; o.c[x.ck] = (o.c[x.ck] || 0) + x.m; });
  Object.keys(sems).forEach(w => { const o = sems[w]; if (o.tot < 3000000) return; Object.keys(o.c).forEach(c => { const sh = 100 * o.c[c] / o.tot; if (sh <= U.concCli) return;
    const big = K.M.filter(x => x.k === "cobro" && x.ck === c && !x.nc && lunes(x.f) === w).sort((a, b) => b.m - a.m)[0]; if (!big) return; const t = sigH(add(big.f, 7)), C2 = calc(conOv(big.id, { f: t }));
    A.push({ id: "conc_cli:" + w + ":" + c, tipo: "conc_cli", clase: "r", q: big.cp + " explica el " + pct(sh) + " de los cobros de la semana del " + dm(w), monto: o.c[c], dia: big.f, por: "Regla: un cliente > " + U.concCli + " % de los cobros de la semana (" + fm(o.c[c]) + " de " + fm(o.tot) + "). Si se atrasa 7 días, el saldo mínimo queda en " + fm(C2.minD.fin) + ".", acc: big.edit ? { txt: "Proyectar prudente: correr 7 días el cobro de " + big.doc + " (al " + dm(t) + ")", sg: { ov: { id: big.id, c: { f: t } } } } : null }); }); });
  const mesP = {}; K.M.filter(x => x.k === "pago" && !x.nc && enH(x)).forEach(x => { const m = x.f.slice(0, 7); const o = mesP[m] = mesP[m] || { tot: 0, d: {} }; o.tot += x.m; o.d[x.f] = (o.d[x.f] || 0) + x.m; });
  Object.keys(mesP).forEach(m => { const o = mesP[m]; Object.keys(o.d).forEach(f => { const sh = 100 * o.d[f] / o.tot; if (sh <= U.concDia || o.tot < 5000000) return;
    const cand = K.M.filter(x => x.k === "pago" && x.edit && !x.nc && x.f === f).sort((a, b) => b.m - a.m).slice(0, 2); let acc = null;
    for (const x of cand) { for (let t = antH(add(f, -1)), n = 0; t >= HOY && dif(f, t) <= 7 && n < 3; t = antH(add(t, -1)), n++) { const C2 = calc(conOv(x.id, { f: t })); if (C2.bajo <= K.bajo && C2.minD.fin >= K.minD.fin - 1) { acc = { txt: "Adelantar " + x.cp + " " + x.doc + " (" + fm(x.m) + ") al " + dlarga(t) + ", día con holgura", sg: { ov: { id: x.id, c: { f: t } } } }; break; } } if (acc) break; }
    A.push({ id: "conc_dia:" + f, tipo: "conc_dia", clase: "r", q: "El " + dlarga(f) + " concentra el " + pct(sh) + " de los pagos a proveedores de " + MESES[+m.slice(5) - 1], monto: o.d[f], dia: f, por: "Regla: un día > " + U.concDia + " % de los pagos del mes (" + fm(o.d[f]) + " de " + fm(o.tot) + ").", acc }); }); });
  K.M.filter(x => x.k === "cobro" && x.venc && !x.fuera && !x.mm && !x.nc && enH(x)).forEach(x => { const vd = dif(HOY, x.ven); if (vd < 20) return; const rp = Pm.recPct;
    A.push({ id: "vencseg:" + x.id, tipo: "vencseg", clase: "r", q: x.cp + " " + x.doc + " vencida hace " + vd + " días se cuenta como cobro seguro el " + dm(x.f), monto: x.m, dia: x.f, por: "Regla: documento vencido hace ≥ 20 días contado al 100 % porque cae dentro del atraso habitual del cliente.", acc: x.edit ? { txt: "Contarlo con la recuperación supuesta (" + rp + " %: " + fm(x.m * rp / 100) + ")", sg: { ov: { id: x.id, c: { m: Math.round(x.m * rp / 100) } } } } : null }); });
  ivaMeses().forEach(mes => { const x = K.M.find(z => z.id === "iva:" + mes); if (!x || !enH(x)) return; const d = K.days.find(z => z.f === x.f);
    if (d && d.fin < mn) { const run = runs.find(r => r.s <= x.f && r.e >= x.f) || { s: x.f, e: x.f, w: d, need: mn - d.fin, dur: 1 }; const sg = accSug(run);
      A.push({ id: "iva_cub:" + mes, tipo: "iva_cub", clase: "r", q: "El F29 del " + dlarga(x.f) + " (" + fm(x.m) + ") no queda cubierto con el saldo mínimo", monto: Math.min(x.m, mn - d.fin), dia: x.f, por: "Regla: saldo después del F29 < mínimo (" + fm(d.fin) + "). El IVA no se puede atrasar sin multa e intereses.", acc: sg ? { txt: sg.txt, sg } : null }); } });
  const ms = ivaMeses(); if (ms.length >= 2) { const I1 = ivaCalc(ms[0]), I2 = ivaCalc(ms[1]);
    if (I1 && I2 && I1.total > 0 && 100 * (I2.total - I1.total) / I1.total > U.ivaSube) A.push({ id: "iva_sube:" + ms[1], tipo: "iva_sube", clase: "r", q: "El F29 estimado de " + mesTxt(ms[1]) + " sube " + pct(100 * (I2.total - I1.total) / I1.total) + " respecto de " + mesTxt(ms[0]), monto: I2.total - I1.total, dia: I2.paga, por: "Regla: F29 estimado sube > " + U.ivaSube + " % (" + fm(I1.total) + " → " + fm(I2.total) + "). Suele pasar si faltan facturas de compra por registrar.", acc: { txt: "Revisar con el contador las compras del mes aún sin registrar", tarea: true } }); }
  const cob = K.M.filter(x => x.k === "cobro" && !x.nc && x.emi), pag = K.M.filter(x => x.k === "pago" && !x.nc && x.emi);
  const dso = sum(cob, x => x.m * dif(x.f, x.emi)) / (sum(cob, x => x.m) || 1), dpo = sum(pag, x => x.m * dif(x.f, x.emi)) / (sum(pag, x => x.m) || 1);
  if (pag.length && cob.length && dso - dpo > U.ciclo) { const top = Object.entries(pag.reduce((o, x) => (o[x.cp] = (o[x.cp] || 0) + x.m, o), {})).sort((a, b) => b[1] - a[1])[0];
    A.push({ id: "ciclo", tipo: "ciclo", clase: "r", q: "Cobras en " + Math.round(dso) + " días y pagas en " + Math.round(dpo) + ": " + Math.round(dso - dpo) + " días de desfase que financia la caja", monto: Math.round(sum(pag, x => x.m) * (dso - dpo) / Math.max(1, dpo)), dia: HOY, por: "Regla: días promedio de cobro − días promedio de pago > " + U.ciclo + " (ponderado por monto, emisión → fecha esperada).", acc: { txt: "Pedir más plazo a " + top[0] + " (" + fm(top[1]) + " por pagar) o acortar el plazo de crédito a clientes", tarea: true } }); }
  const vrec = sum(K.M.filter(x => x.k === "cobro" && x.venc && enH(x)), x => x.m);
  if (vrec > 0) { const o = ovDe(); K.M.filter(x => x.k === "cobro" && x.venc).forEach(x => { o[x.id] = Object.assign({}, o[x.id] || {}, { m: 0 }); }); const sinV = calc(o);
    if (sinV.minD.fin < mn) A.push({ id: "depvenc", tipo: "depvenc", clase: "r", q: fm(vrec) + " del flujo depende de cobrar documentos ya vencidos", monto: vrec, dia: sinV.minD.f, por: "Regla: sin cobrar lo vencido, el saldo mínimo bajaría a " + fm(sinV.minD.fin) + " el " + dm(sinV.minD.f) + " (con recuperación supuesta: " + fm(K.minD.fin) + ").", acc: { txt: "Priorizar la cobranza de los vencidos más grandes esta semana", tarea: true } }); }
  /* datos */
  const act = (DAT && DAT.actualizado) || {}; [["cobrar", "por cobrar (cobranza)"], ["pagar", "por pagar (Libro Mayor)"]].forEach(([k, n]) => { const h = horasDesde(act[k]); if (h != null && h > U.horas) A.push({ id: "datos:viejo:" + k, tipo: "datos", clase: "d", q: "Los datos de " + n + " tienen " + Math.round(h) + " horas", monto: 0, dia: HOY, por: "Regla: datos con más de " + U.horas + " horas (" + act[k] + ").", acc: { txt: "Actualizar datos de Defontana (Gerencia → Datos)", tarea: true } }); });
  const sv = pag.filter(x => x.sinVen); if (sv.length) A.push({ id: "datos:sinven", tipo: "datos", clase: "d", q: sv.length + " factura(s) de proveedor sin fecha de vencimiento", monto: sum(sv, x => x.m), dia: sv[0].f, por: "Regla: documento sin vencimiento; se usó emisión + plazo habitual del proveedor.", acc: { txt: "Completar el vencimiento en Defontana", tarea: true } });
  const sinF = K.M.filter(x => x.k === "cobro" && !x.nc && !x.ven && !x.chqDoc); if (sinF.length) A.push({ id: "datos:cobsinfecha", tipo: "datos", clase: "d", q: sinF.length + " documento(s) por cobrar sin fecha de vencimiento", monto: sum(sinF, x => x.orig), dia: HOY, por: "Regla: el informe de cobranza no trae su vencimiento; se calculó con la emisión o se trató como vencido.", acc: { txt: "Revisar esos documentos en la cobranza", tarea: true } });
  if (DAT && DAT.porPagar && !DAT.porPagar.some(p => String(p.emision || "").slice(0, 7) === HOY.slice(0, 7))) A.push({ id: "datos:compras_mes", tipo: "datos", clase: "d", q: "Lo por pagar no trae ninguna factura de compra de este mes", monto: 0, dia: HOY, por: "Regla: el Libro Mayor registra las compras con atraso; los pagos de las próximas semanas pueden ser mayores.", acc: { txt: "Agregar a mano las facturas de compra que ya llegaron (movimiento o cheque por emitir)", tarea: true } });
  const Q = cuadratura(K); [["cxc", "por cobrar"], ["cxp", "por pagar"]].forEach(([k, n]) => { if (Math.abs(Q[k].dif) > 1) A.push({ id: "datos:cuad:" + k, tipo: "datos", clase: "d", q: "Diferencia de cuadratura en " + n + ": " + fm(Q[k].dif), monto: Math.abs(Q[k].dif), dia: HOY, por: "Regla: total de la pantalla ≠ total de documentos.", acc: null }); });
  /* cheques */
  const chR = K.M.filter(x => x.k === "cheque" && enH(x)), totCh = sum(chR, x => x.m), porG = {}; chR.forEach(x => { porG[x.cp] = (porG[x.cp] || 0) + x.m; });
  if (totCh >= 1000000) Object.keys(porG).forEach(g => { const sh = 100 * porG[g] / totCh; if (sh > U.concChq && (Object.keys(porG).length > 1 || totCh > 3000000))
    A.push({ id: "conc_chq:" + sano(g).slice(0, 60), tipo: "conc_chq", clase: "r", q: g + " gira el " + pct(sh) + " de los cheques recibidos del período", monto: porG[g], dia: chR.find(x => x.cp === g).f, por: "Regla: un girador > " + U.concChq + " % de los cheques recibidos del período (" + fm(porG[g]) + " de " + fm(totCh) + "). Si protesta uno, cae el calce.", acc: { txt: "Confirmar fondos con el cliente o pedir que reparta la deuda en otros medios de pago", tarea: true } }); });
  K.M.filter(x => x.k === "chequep").forEach(x => x.alloc.forEach(([id]) => { const p = CXP.find(z => z.id === id); if (!p) return; const v = p.ven || (p.emi ? add(p.emi, 30) : ""); if (!v) return; const dd = dif(x.fechaChq, v); if (dd <= 0) return;
    const nf = antH(v < HOY ? HOY : v); A.push({ id: "chq_tarde:" + x.qid + ":" + sano(id), tipo: "chq_tarde", clase: "r", q: "Cheque a " + x.cp + " fechado " + dd + " días después del vencimiento de la factura " + p.num, monto: x.m, dia: x.f, por: "Regla: fecha del cheque girado > vencimiento de la factura que paga (" + dm(v) + "). Atraso con el proveedor.", acc: { txt: "Fechar el cheque el " + dlarga(nf < HOY ? sigH(HOY) : nf), qset: { id: x.qid, fecha: nf < HOY ? sigH(HOY) : nf } } }); }));
  K.M.filter(x => x.k === "cheque").forEach(x => x.alloc.forEach(([id, am]) => { const d = CXC.find(z => z.id === id); if (!d) return; const esp = sugCxc(d).f, dd = dif(x.f, esp); if (dd < 7) return;
    A.push({ id: "chq_lento:" + x.qid + ":" + sano(id), tipo: "chq_lento", clase: "r", q: x.cp + " pagó la factura " + d.num + " con cheque a " + dm(x.fechaChq) + ": el cobro se corre " + dd + " días", monto: am, dia: x.f, por: "Regla: el cheque entra ≥ 7 días después de la fecha esperada del documento que abona (" + dm(esp) + ").", acc: { txt: "Revisar si el pago que ese cobro debía cubrir sigue calzando", tarea: true } }); }));
  chequesVivos().filter(q => q.estado === "protestado").forEach(q => A.push({ id: "protesto:" + q.id, tipo: "protesto", clase: "r", q: "Cheque protestado de " + q.cp + " n.º " + (q.num || "s/n"), monto: q.monto, dia: q.fecha, por: "Estado marcado a mano: sale del flujo y su factura vuelve a contarse por cobrar.", acc: { txt: "Gestionar reemplazo o cobranza del protesto", tarea: true } }));
  if (!CFG("protesto") && totCh > 3000000) A.push({ id: "prot0", tipo: "datos", clase: "d", q: "Protesto supuesto en 0 %: el flujo cuenta el 100 % de " + fm(totCh) + " en cheques recibidos", monto: 0, dia: HOY, por: "Supuesto editable en «Cheques».", acc: { txt: "Poner un % de protesto prudente (ej. 2 %) si hay giradores nuevos", tarea: true } });
  /* OPORTUNIDADES */
  let rr = null; const exc = []; K.days.forEach(d => { const h = d.fin - mn; if (h >= U.exced) { if (!rr) rr = { s: d.f, e: d.f, min: h, n: 0 }; rr.e = d.f; rr.n++; rr.min = Math.min(rr.min, h); } else if (rr) { exc.push(rr); rr = null; } }); if (rr) exc.push(rr);
  if (typeof Pm.saldoIni === "number") exc.filter(r => r.n >= U.excedDias).forEach(r => { const ini = sigH(r.s); const cand = K.M.filter(x => x.k === "pago" && x.edit && !x.nc && x.f > r.e && x.f <= add(r.e, 30) && x.m <= r.min).sort((a, b) => b.m - a.m); let acc = null;
    for (const x of cand.slice(0, 3)) { const C2 = calc(conOv(x.id, { f: ini })); if (C2.bajo <= K.bajo) { acc = { txt: "Adelantar " + x.cp + " " + x.doc + " (" + fm(x.m) + ") al " + dm(ini) + " si da " + U.descPP + " % por pronto pago: ahorro " + fm(x.m * U.descPP / 100), sg: { ov: { id: x.id, c: { f: ini } } } }; break; } }
    A.push({ id: "exced:" + r.s, tipo: "exced", clase: "o", q: "Excedente sobre el mínimo de al menos " + fm(r.min) + " del " + dm(r.s) + " al " + dm(r.e) + " (" + r.n + " días)", monto: r.min, dia: r.s, por: "Regla: saldo − mínimo ≥ " + fm(U.exced) + " durante ≥ " + U.excedDias + " días seguidos.", acc: acc || { txt: "Usarlo para una compra mayor al proveedor con mejor precio", tarea: true } }); });
  runs.forEach(run => { const sgs = sugerencias(K, run), s = sgs.find(z => z.tipo === "mover" && z.atraso <= 0 && !z.nuevos && z.gan >= run.need);
    if (s) A.push({ id: "mover:" + run.s + ":" + sano(s.x.id), tipo: "mover", clase: "o", q: "Mover un pago dentro de su plazo elimina el descalce del " + dm(run.s), monto: s.x.m, dia: s.t, por: "Regla: pago del período en descalce que puede pasar a después del descalce sin superar su vencimiento (" + dm(s.x.venEf || s.x.ven) + ").", acc: { txt: s.txt, sg: s } });
    const c = sgs.find(z => z.tipo === "cobro" && z.x.m >= run.need && atrCli(z.x.ck).d >= 7);
    if (c) A.push({ id: "gestion:" + run.s + ":" + sano(c.x.id), tipo: "gestion", clase: "o", q: "Un solo cobro cubre el faltante del " + dm(run.w.f) + ": " + c.x.cp + " " + c.x.doc, monto: c.x.m, dia: c.t, por: "Regla: cliente que suele pagar tarde (≥ 7 días) con documento ≥ faltante (" + fm(run.need) + ").", acc: { txt: c.txt, sg: c } }); });
  K.M.filter(x => x.k === "pago" && x.edit && !x.nc && enH(x) && (x.venEf || x.ven) && dif(x.venEf || x.ven, x.f) >= U.antic).slice(0, 12).forEach(x => { const t = antH(x.venEf || x.ven); if (t <= x.f) return; const C2 = calc(conOv(x.id, { f: t }));
    if (C2.bajo > K.bajo) return;
    A.push({ id: "antic:" + sano(x.id), tipo: "antic", clase: "o", q: x.cp + " " + x.doc + " se paga " + dif(x.venEf || x.ven, x.f) + " días antes de su vencimiento", monto: x.m, dia: x.f, por: "Regla: pago ≥ " + U.antic + " días antes del vencimiento (" + dm(x.venEf || x.ven) + ") sin descuento conocido. Pagar al vencimiento no crea descalces.", acc: { txt: "Pagarla el " + dlarga(t) + " y aprovechar todo el plazo", sg: { ov: { id: x.id, c: { f: t } } } } }); });
  const semH = {}; K.days.forEach(d => { const w = lunes(d.f); semH[w] = Math.min(semH[w] == null ? Infinity : semH[w], d.fin - mn); });
  if (typeof Pm.saldoIni === "number") { const ws = Object.keys(semH).filter(w => semH[w] > 0).sort((a, b) => semH[b] - semH[a]); if (ws[0] && semH[ws[0]] >= 5000000) A.push({ id: "holgura_sem:" + ws[0], tipo: "holgura", clase: "o", q: "Semana del " + dm(ws[0]) + " con holgura de " + fm(semH[ws[0]]) + " sobre el mínimo", monto: semH[ws[0]], dia: ws[0], por: "Regla: menor saldo de la semana − mínimo; la mayor holgura del período.", acc: { txt: "Buena semana para programar obligaciones manuales (sueldos, imposiciones, retiros)", tarea: true } }); }
  /* prioridad aprendida y descartes guardados en el servidor */
  const TC = avisoCuentas(), AVO = OBJ("aviso");
  A.forEach(a => { const t = TC[a.tipo] || { d: 0, a: 0 }; a.factor = (1 + t.a) / (1 + t.d); a.prio = (a.monto || 1) * a.factor; const o = AVO[sano(a.id)]; a.hecho = !!(o && !o.eliminado && !/^descartado/.test((o.d || {}).motivo || "")); a.desc = !!(o && !o.eliminado && /^descartado/.test((o.d || {}).motivo || "") && (!okF(o.d.hasta) || o.d.hasta >= HOY)); });
  return A.filter(a => !a.desc).sort((a, b) => (a.clase === "d") - (b.clase === "d") || b.prio - a.prio);
}
function cuadratura(K) {
  const q = (k, docs) => { const mv = K.M.filter(x => x.k === k), tot = sum(docs, d => k === "pago" ? d.monto : d.monto), en = sum(mv.filter(enH), x => x.m), fuera = sum(mv.filter(x => x.f > FIN), x => x.m), cq = sum(mv, x => x.cq || 0), fa = sum(mv, x => x.fa || 0), nr = sum(mv, x => x.orig - (x.cq || 0) - x.sm - (x.fa || 0)), aj = sum(mv, x => x.sm - x.m);
    return { tot, n: docs.length, en, fuera, nr, fa, aj, cq, dif: tot - (en + fuera + nr + fa + aj + cq) }; };
  return { cxc: q("cobro", CXC), cxp: q("pago", CXP) };
}
/* ================= proyectado vs real ================= */
function acierto() {
  const H0 = (DAT && DAT.historial) || {}, cob = H0.cobros || {}, desde = H0.desde || "", RG = OBJ("regla"), out = [];
  Object.keys(RG).filter(id => /^proy:\d{4}-\d{2}-\d{2}$/.test(id) && !RG[id].eliminado).sort().forEach(id => { const f0 = id.slice(5), fin = add(lunes(f0), 6); if (fin >= HOY || f0 < desde) return;
    let real = 0; for (let f = f0; f <= fin; f = add(f, 1)) real += Number(cob[f]) || 0; const d = RG[id].d || {}, p1 = Number(d.valor) || 0, p0 = typeof d.antes === "number" ? d.antes : p1;
    const ac = p => real ? Math.max(0, 100 * (1 - Math.abs(p - real) / real)) : 0; out.push({ w: lunes(f0), f0, real, p0, p1, a0: ac(p0), a1: ac(p1) }); });
  return out.slice(-10);
}
function fotoSemanal() { /* una foto por semana de la proyección de cobros (con y sin lo aprendido), para comparar después con lo cobrado de verdad */
  if (!DAT || !lsG(LK.por, "")) return; const RG = OBJ("regla"), w = lunes(HOY); if (Object.keys(RG).some(id => /^proy:/.test(id) && lunes(id.slice(5)) === w)) return;
  const fin = add(w, 6), K0 = calc(null, { sinAprender: true }), tot = K => sum(K.M.filter(x => (x.k === "cobro" || x.k === "cheque") && x.f >= HOY && x.f <= fin), x => x.m);
  encolar("guardar", "regla", "proy:" + HOY, { tipo: "Foto de proyección", clave: w, valor: Math.round(tot(C)), antes: Math.round(tot(K0)), estado: "aceptada", origen: "Cobros proyectados del " + dmy(HOY) + " al " + dmy(fin) });
}
/* ================= escritura (operaciones) ================= */
function guardarAjuste(id, c, nota) {
  const x = C && C.M.find(z => z.id === id); if (!x || !x.edit) { toast("Este documento no se puede corregir aquí (su identificador no es válido para el script)."); return; }
  const o = OBJ("ajuste")[id], ant = o && !o.eliminado ? o.d : {};
  const f = c.f !== undefined ? c.f : ant.fecha, m = c.m !== undefined ? c.m : ant.monto, medio = c.medio !== undefined ? c.medio : ant.medio;
  const d = { fecha: f && f !== x.sf ? f : null, monto: m != null && m !== x.sm ? Math.round(m) : null, medio: medio || null, sugFecha: x.sf, sugMonto: Math.round(x.sm), nota: nota !== undefined ? (nota || null) : (ant.nota || null) };
  if (d.fecha == null && d.monto == null && d.medio == null) { if (o && !o.eliminado) encolar("eliminar", "ajuste", id); return; }
  encolar("guardar", "ajuste", id, d);
}
function setParam(d) { encolar("guardar", "parametros", "general", d); }
function setProvs(L) { encolar("guardar", "regla", "cfg:provs", { tipo: "Configuración", clave: "provs", valor: L.length, origen: L.join("|").slice(0, 300), estado: "aceptada" }); }
function setCfg(k, v) { encolar("guardar", "regla", "cfg:" + k, { tipo: "Configuración", clave: k, valor: v, estado: "aceptada" }); }
function guardarRegla(id, cambio) { const r = REG[id], o = OBJ("regla")[id], b = o && !o.eliminado ? o.d : {};
  const d = Object.assign({ tipo: (r && r.tipo) || b.tipo || "Regla", clave: String((r && r.clave) || b.clave || id).slice(0, 120), valor: typeof (r && r.valor) === "number" ? r.valor : (typeof b.valor === "number" ? b.valor : 0), estado: "nueva" }, r ? { antes: typeof r.antes === "number" ? r.antes : null, casos: r.casos || 0, origen: String(r.origen || "").slice(0, 300) } : {}, cambio);
  encolar("guardar", "regla", id, d); }
/* ================= nombre de quien usa la app (para el registro) ================= */
const porNombre = () => lsG(LK.por, "");
/* ================= render ================= */
const toast = t => { const d = document.createElement("div"); d.className = "cc-toast"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2800); };
function estadoTxt() {
  const n = COLA.length, nc = CONFL.length;
  if (ST.bloqueo) return ["bad", ST.bloqueo];
  if (nc) return ["bad", nc + " conflicto" + (nc > 1 ? "s" : "") + ": otra persona cambió un dato"];
  if (n && !porNombre()) return ["warn", n + " cambio(s) pendiente(s): indica tu nombre para guardar"];
  if (n && ST.red) return ["warn", "Sin conexión: " + n + " cambio(s) pendiente(s) de enviar"];
  if (n) return ["warn", (ST.enviando ? "Guardando " : "Pendiente de enviar: ") + n + " cambio(s)"];
  if (ST.cargando) return ["", "Actualizando datos…"];
  return ["ok", "Guardado" + (LEER && LEER.rev != null ? " · versión " + LEER.rev : "")];
}
function pintarEstado() { const e = BOX && BOX.querySelector("#ccEstado"); if (!e) return; const [c, t] = estadoTxt(); e.className = "cc-est " + c; e.textContent = t; }
function estadoMv(x) { return x.sim ? "simulado" : x.pe ? "por emitir" : x.estim ? "estimado" : x.k === "iva" ? "estimado" : x.mf || x.mm || x.man ? "manual" : "real"; }
const simActiva = () => UI.modoSim || chequesVivos().some(q => q.sim) || movsVivos().some(m => m.sim);   /* la comparación va arriba solo con algo simulado */
function haySim() { return chequesVivos().some(q => q.sim || q.estado === "por_emitir") || movsVivos().some(m => m.sim); }
function ivaCob(K) { const m = ivaMeses()[0], x = m && K.M.find(z => z.id === "iva:" + m), d = x && K.days.find(z => z.f === x.f); return d ? d.fin - P().saldoMin : null; }
const tagFS = x => x.fOrig ? ` <span class="tag fs" title="cae en fin de semana: se cuenta el día hábil siguiente">fecha original ${DIAS[dow(x.fOrig)].toLowerCase()} ${+x.fOrig.slice(8)}</span>` : "";
function tagMv(x) { let t = tagFS(x); if (x.pend || x.ovPend) t += ` <span class="tag pend" title="aún no se envía al servidor">pendiente</span>`; if (x.sim) t += ` <span class="tag simt">simulado</span>`; if (x.pe) t += ` <span class="tag pe">por emitir</span>`; if (x.chq) t += ` <span class="tag chq" title="fecha del cheque ${dm(x.fechaChq)}">cheque</span>`; if (x.chqDoc) t += ` <span class="tag chq">cheque</span>`; if (x.cq) t += ` <span class="tag chq" title="${fm(x.cq)} abonado con cheque">abonado con cheque ${fm(x.cq)}</span>`; if (x.chq) {} else if (x.mf || x.mm) t += ` <span class="tag man" title="sugerido: ${dm(x.sf)} · ${fm(x.sm)}">manual</span>`; else if (x.r && REG[x.r]) t += ` <span class="tag apr" title="${esc(REG[x.r].texto(REG[x.r].valorEf))}">aprendido</span>`; if (x.estim || x.k === "iva") t += ` <span class="tag est">estimado</span>`; if (x.venc) t += ` <span class="tag ven">vencido</span>`; if (x.nc) t += ` <span class="tag est">NC</span>`; return t; }
function medioDe(x) { return x.chq ? (x.medio || "cheque a fecha") : x.medio || "transferencia"; }
function CSS() { if ($("ccCss")) return; const s = document.createElement("style"); s.id = "ccCss"; s.textContent = `
#calceApp{--man:#5B3FC4;--man-s:#EEE9FF;--apr:#0E6E8C;--apr-s:#DFF3F8;--rosa:#FAD4E2;--amar:#FFF2A8;--c-line:var(--line,#DAE1E7);--c-sur:var(--surface,#fff);--c-sunk:var(--sunk,#E9EEF2);--c-muted:var(--muted,#5B6874);--c-navy:var(--navy,#0B3146);--c-ok:var(--ok,#1C7A4E);--c-ok-s:var(--ok-s,#E3F4EA);--c-warn:var(--warn,#9A5B00);--c-warn-s:var(--warn-s,#FFF1DC);--c-bad:var(--bad,#B42318);--c-bad-s:var(--bad-s,#FDECEA);min-width:0;font-size:15px;line-height:1.45;color:var(--ink,#0F1E29)}
#calceApp *{box-sizing:border-box}
#calceApp h3,#calceApp h4{margin:0;letter-spacing:-.01em}
#calceApp .muted{color:var(--c-muted)} #calceApp .num,#calceApp .r{font-variant-numeric:tabular-nums} #calceApp .r{text-align:right}
#calceApp .card{background:var(--c-sur);border:1px solid var(--c-line);border-radius:14px;padding:14px 16px;min-width:0;margin:0}
#calceApp .card h3{font-size:1rem;margin-bottom:6px} #calceApp .card h3 small{font-weight:400;color:var(--c-muted);font-size:.8rem}
#calceApp .btn{border:1px solid var(--c-line);background:var(--c-sur);border-radius:10px;padding:6px 12px;min-height:38px;font:inherit;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:.85rem;color:inherit}
#calceApp .btn.pri{background:var(--c-navy);color:#fff;border-color:var(--c-navy)} #calceApp .btn.sm{min-height:30px;padding:3px 9px;font-size:.78rem;border-radius:8px}
#calceApp .btn.ok{background:var(--c-ok);color:#fff;border-color:var(--c-ok)} #calceApp .btn.lnk{border:0;background:none;color:var(--c-navy);text-decoration:underline;padding:0 4px;min-height:0}
#calceApp .btn[disabled]{opacity:.45;cursor:default}
#calceApp .params{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;align-items:end}
#calceApp .params label{display:flex;flex-direction:column;font-size:.78rem;color:var(--c-muted);gap:3px;min-width:0}
#calceApp .params input,#calceApp .params select,#calceApp .inp{border:1px solid var(--c-line);border-radius:8px;padding:6px 8px;background:#fff;min-height:36px;width:100%;color:var(--ink,#0F1E29);font:inherit;font-size:.9rem;min-width:0}
#calceApp .acciones{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#calceApp .params input[type=checkbox]{width:auto;min-height:0}
#calceApp .tabs{display:flex;gap:6px;overflow-x:auto;padding:6px 0 4px;scrollbar-width:thin;flex-wrap:wrap}
#calceApp .tabs button{flex:0 0 auto;border:1px solid var(--c-line);background:var(--c-sur);border-radius:999px;padding:7px 14px;font:inherit;font-weight:600;cursor:pointer;font-size:.85rem;white-space:nowrap;color:inherit}
#calceApp .tabs button[aria-selected=true]{background:var(--c-navy);color:#fff;border-color:var(--c-navy)}
#calceApp .para{font-size:.85rem;color:var(--c-muted);margin:2px 0 10px}
#calceApp .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0}
#calceApp .kpi{background:var(--c-sur);border:1px solid var(--c-line);border-radius:12px;padding:8px 12px;min-width:0}
#calceApp .kpi span{display:block;font-size:.74rem;color:var(--c-muted)} #calceApp .kpi b{font-size:1.05rem;font-variant-numeric:tabular-nums;overflow-wrap:anywhere} #calceApp .kpi small{display:block;font-size:.72rem;color:var(--c-muted)}
#calceApp .kpi.bad{border-color:#F1B8B3;background:var(--c-bad-s)} #calceApp .kpi.warn{border-color:#F2D29B;background:var(--c-warn-s)} #calceApp .kpi.ok{border-color:#B9E2C9;background:var(--c-ok-s)}
#calceApp .tw{overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%}
#calceApp table{border-collapse:collapse;width:100%;font-size:.83rem}
#calceApp th,#calceApp td{padding:5px 7px;border-bottom:1px solid var(--c-line);white-space:nowrap;text-align:left;vertical-align:top}
#calceApp th{background:var(--c-sunk);font-weight:600;font-size:.78rem}
#calceApp td.r,#calceApp th.r{text-align:right}
#calceApp .neg{color:var(--c-bad);font-weight:600} #calceApp .pos{color:var(--c-ok)}
#calceApp .tag{display:inline-block;border-radius:6px;padding:0 6px;font-size:.7rem;font-weight:700;line-height:1.5;vertical-align:middle;white-space:nowrap}
#calceApp .man{background:var(--man-s);color:var(--man);border:1px solid #CFC3FA} #calceApp .apr{background:var(--apr-s);color:var(--apr);border:1px solid #A9DCEA}
#calceApp .est{background:#F1F1F1;color:#555;border:1px dashed #AAA} #calceApp .ven{background:var(--c-bad-s);color:var(--c-bad)} #calceApp .okt{background:var(--c-ok-s);color:var(--c-ok)}
#calceApp .simt{background:#FFF4E5;color:#8A4B00;border:1px dashed #E39B3B} #calceApp .pe{background:#EAF0FF;color:#1D3F8F;border:1px dashed #7E9BE0} #calceApp .chq{background:#E6F4EA;color:#1C5E3A;border:1px solid #A8D5B8}
#calceApp .pend{background:#FFF1DC;color:#9A5B00;border:1px dashed #E3A548} #calceApp .real{background:#E3F4EA;color:#1C7A4E;border:1px solid #B9E2C9} #calceApp .falta{background:#FDECEA;color:#B42318;border:1px dashed #E8A29B}
#calceApp tr.simr td{background:#FFF8EE}
#calceApp .chrow{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px;border:1px solid var(--c-line);border-radius:10px;padding:8px;margin:6px 0;align-items:end}
#calceApp .chrow label{display:flex;flex-direction:column;font-size:.74rem;color:var(--c-muted);gap:2px;min-width:0}
#calceApp .chrow input,#calceApp .chrow select{border:1px solid var(--c-line);border-radius:8px;padding:5px 6px;min-height:34px;width:100%;background:#fff;font:inherit;font-size:.85rem;min-width:0;color:var(--ink,#0F1E29)}
#calceApp .ancho{grid-column:1/-1}
#calceApp .wt{background:var(--c-warn-s);color:var(--c-warn)}
#calceApp .edit{cursor:pointer;border:0;background:none;padding:0;text-align:left;color:inherit;font:inherit;width:100%;min-width:0}
#calceApp .edit:hover{text-decoration:underline dotted}
#calceApp .grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px;margin-top:12px}
#calceApp .semnav{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
#calceApp .crit .cr{margin:0 0 4px;padding:6px 10px;border-radius:8px;font-size:.86rem} #calceApp .crit .cr.r{background:#FDE7E5;color:#8A1C12;font-weight:600} #calceApp .crit .cr.d{background:#FFF1DC;color:#6A4500}
#calceApp .btn.warn{border-color:#E3A548;background:#FFF1DC;color:#6A4500} #calceApp .alta{border:2px solid var(--c-navy,#1F3A5F)} #calceApp details.opc summary,#calceApp details.mas>summary{cursor:pointer;padding:4px 0}
#calceApp details.mas>summary{font-size:1rem} #calceApp .fuera{font-size:.78rem;margin:8px 0 0} #calceApp .chrow details.opc{grid-column:1/-1}
#calceApp .cal{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
#calceApp .dia.fer .cab{background:#8A5A00} #calceApp .dia.fer{border-color:#E3B56B} #calceApp .ferx{background:#FFF1DC;color:#8A5A00;padding:3px 8px;font-size:.72rem;font-weight:700} #calceApp .fs{background:#FFF1DC;color:#8A5A00;border:1px dashed #E3A548}
#calceApp .dia{background:var(--c-sur);border:1px solid var(--c-line);border-radius:10px;overflow:hidden;display:flex;flex-direction:column;min-width:0;font-size:.78rem}
#calceApp .dia.fuera{opacity:.5}
#calceApp .dia .cab{background:var(--c-navy);color:#fff;padding:4px 8px;font-weight:700;display:flex;justify-content:space-between}
#calceApp .dia .vc{background:var(--rosa);padding:5px 8px;font-weight:700;border-bottom:1px solid #EBB5C8}
#calceApp .dia .vc .edit{display:flex;justify-content:space-between;gap:4px}
#calceApp .dia ul{list-style:none;margin:0;padding:0;flex:1}
#calceApp .dia li{padding:3px 8px;border-bottom:1px dashed var(--c-line);display:flex;justify-content:space-between;gap:6px;align-items:flex-start}
#calceApp .dia li .n{min-width:0;overflow:hidden;text-overflow:ellipsis;overflow-wrap:anywhere}
#calceApp .dia li .n small{display:block;color:var(--c-muted);font-size:.7rem}
#calceApp .dia li.obl{background:#F7F4FF}
#calceApp .dia .tot{background:var(--amar);padding:5px 8px;font-weight:700;display:flex;justify-content:space-between}
#calceApp .dia .sal{padding:5px 8px;display:flex;justify-content:space-between;font-weight:700}
#calceApp .dia .sal.bajo{background:var(--c-warn-s);color:var(--c-warn)} #calceApp .dia .sal.neg{background:var(--c-bad-s);color:var(--c-bad)}
#calceApp .dia .det{background:#FFF7FA;padding:4px 8px;border-bottom:1px solid #EBB5C8}
#calceApp .dia .det div,#calceApp .dia .ch div{display:flex;justify-content:space-between;gap:6px}
#calceApp .dia .ch{background:#E6F4EA;padding:4px 8px;border-bottom:1px solid #A8D5B8;font-weight:700}
#calceApp .dia .ch .chh,#calceApp .dia .ch .chi{display:flex;justify-content:space-between;align-items:flex-start;gap:6px} #calceApp .dia .ch .chi{font-weight:400;font-size:.8rem;padding-top:3px}
#calceApp .dia .ch .chi .edit{flex:1 1 auto;min-width:0;text-align:left;overflow-wrap:anywhere} #calceApp .dia .ch .num{flex:0 0 auto;white-space:nowrap;text-align:right}
#calceApp .dia .ch div{font-weight:400}
#calceApp .semtot{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:8px}
@media(max-width:900px){#calceApp .cal{grid-template-columns:minmax(0,1fr)}#calceApp .dia{font-size:.85rem}}
#calceApp .av{border:1px solid var(--c-line);border-left:5px solid var(--c-bad);border-radius:10px;padding:8px 10px;margin:6px 0;background:#fff}
#calceApp .av.op{border-left-color:var(--c-ok)} #calceApp .av.dato{border-left-color:var(--c-warn)}
#calceApp .av .t{display:flex;gap:8px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap}
#calceApp .av .q{font-weight:700;overflow-wrap:anywhere;min-width:0} #calceApp .av .m{font-weight:700;font-variant-numeric:tabular-nums}
#calceApp .av .y{font-size:.78rem;color:var(--c-muted);margin:2px 0;overflow-wrap:anywhere}
#calceApp .av .a{display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:.82rem;margin-top:4px;overflow-wrap:anywhere}
#calceApp .av.hecho{opacity:.7;border-left-color:var(--man)}
#calceApp .apr-r{border:1px solid var(--c-line);border-radius:10px;padding:8px 10px;margin:6px 0;overflow-wrap:anywhere}
#calceApp .apr-r .y{font-size:.78rem;color:var(--c-muted)}
#calceApp .barras{display:flex;gap:6px;align-items:flex-end;height:90px;margin:6px 0}
#calceApp .barras div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:2px;font-size:.65rem;color:var(--c-muted);min-width:0}
#calceApp .barras i{display:block;width:45%;border-radius:3px 3px 0 0}
#calceApp dialog{border:0;border-radius:14px;padding:0;max-width:440px;width:calc(100% - 32px);box-shadow:0 10px 40px rgba(0,0,0,.25);color:var(--ink,#0F1E29)}
#calceApp dialog::backdrop{background:rgba(11,49,70,.45)}
#calceApp dialog .in{padding:16px} #calceApp dialog h3{margin-bottom:8px}
#calceApp dialog .fila{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}
#calceApp dialog .fila label{font-size:.78rem;color:var(--c-muted);display:flex;flex-direction:column;gap:3px;min-width:0}
#calceApp .sug{font-size:.8rem;background:var(--c-sunk);border-radius:8px;padding:6px 8px;margin:6px 0}
#calceApp details>summary{cursor:pointer;font-weight:600}
#calceApp .nota{font-size:.78rem;color:var(--c-muted);background:var(--c-warn-s);border-radius:8px;padding:6px 8px;margin-top:6px}
#calceApp .cuad td.d0{color:var(--c-ok);font-weight:700} #calceApp .cuad td.d1{color:var(--c-bad);font-weight:700}
#calceApp .leyenda{display:flex;gap:10px;flex-wrap:wrap;font-size:.75rem;color:var(--c-muted);margin:4px 0}
#calceApp .cc-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between}
#calceApp .cc-top h2{margin:0;font-size:1.15rem}
#calceApp .cc-est{font-size:.78rem;font-weight:700;border-radius:999px;padding:3px 10px;background:var(--c-sunk);color:var(--c-muted)}
#calceApp .cc-est.ok{background:var(--c-ok-s);color:var(--c-ok)} #calceApp .cc-est.warn{background:var(--c-warn-s);color:var(--c-warn)} #calceApp .cc-est.bad{background:var(--c-bad-s);color:var(--c-bad)}
#calceApp .falt{margin:6px 0 0;padding-left:18px;font-size:.82rem} #calceApp .falt li{margin:2px 0;overflow-wrap:anywhere}
#calceApp .stack>*+*{margin-top:12px}
#calceApp .cc-carga{min-height:70vh;display:flex;align-items:flex-start;justify-content:center;padding-top:40px;color:var(--c-muted)}
.cc-toast{position:fixed;left:50%;bottom:96px;transform:translateX(-50%);background:#0B3146;color:#fff;padding:8px 14px;border-radius:10px;font-size:.85rem;z-index:9999;max-width:calc(100% - 32px)}
`; document.head.appendChild(s); }

let PEND_R = false;
function render() {
  if (!BOX || !document.body.contains(BOX)) return;
  { const d = document.getElementById("ccEd"); if (d && d.open) { PEND_R = true; return; } } PEND_R = false;
  CSS();
  if (!conn()) { BOX.innerHTML = `<div id="calceApp"><div class="card"><h3>Calce de caja</h3><p class="para">Esta app no está conectada al script de Google. Conéctala con el código HWF1 (te lo entrega Gerencia → Datos) para ver el calce.</p></div></div>`; return; }
  if (ST.bloqueo && !DAT) { BOX.innerHTML = `<div id="calceApp"><div class="card"><h3>Calce de caja</h3><p class="para neg">${esc(ST.bloqueo)}</p><p class="para">El calce solo se abre con la clave de Administración / Gerencia.</p></div></div>`; return; }
  if (!DAT) { BOX.innerHTML = `<div id="calceApp"><div class="card cc-carga"><div>${ST.err ? '<p class="neg">' + esc(ST.err) + '</p><button class="btn" data-cc="recargar">Reintentar</button>' : "Cargando el calce de caja…"}</div></div></div>`; return; }
  HOY = DAT.hoy; const Pm = P(); H = Math.max(7, Math.min(120, Pm.horizonte || 45)); FIN = add(HOY, H - 1); while (finde(FIN)) FIN = add(FIN, 1);   /* el período termina en día de semana: lo del último fin de semana entra */
  prepararDocs(); aprender(); C = calc(); AV = avisos(C);
  const y = window.scrollY, abiertos = [...BOX.querySelectorAll("details[id]")].filter(d => d.open).map(d => d.id), foco = document.activeElement && document.activeElement.id;
  BOX.innerHTML = `<div id="calceApp" class="stack">
    ${hTop()}${hNombre()}${hConflictos()}${hCriticos()}${hAlta()}${hParams()}${simActiva() ? hSim() : ""}
    <section id="ccVista">${hCalendario()}</section>
    <details id="ccMas" class="card mas" ${UI.mas ? "open" : ""}><summary><b>Más opciones</b> <small>riesgos y oportunidades, cartera de cheques, IVA F29, cuadratura, lo aprendido, supuestos, proveedores y datos</small></summary>
    <div class="stack" style="margin-top:10px">${hOpciones()}${simActiva() ? "" : hSim()}<div id="ccKpis" class="kpis">${hKpis()}</div>${hDatos()}
    <section class="card" id="ccRiesgos">${hRiesgos()}</section>
    <div class="grid2"><section class="card ancho" id="ccCheques">${hCheques()}</section><section class="card" id="ccIva">${hIva()}</section><section class="card" id="ccCuadra">${hCuadra()}</section>
      <section class="card" id="ccManuales">${hManuales()}</section><section class="card" id="ccAprendido">${hAprendido()}</section><section class="card" id="ccSupuestos">${hSupuestos()}</section></div></div></details>
    ${hDialogo()}</div>`; UI.mas = false;
  abiertos.forEach(id => { const d = $(id); if (d) d.open = true; }); if (foco && $(foco) && $(foco).focus) try { $(foco).focus({ preventScroll: true }); } catch (e) {}
  if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
  enganchar(); pintarEstado();
}
function hTop() { const a = DAT.actualizado || {}; return `<div class="card"><div class="cc-top"><h2>Calce de caja</h2><span id="ccEstado" class="cc-est"></span></div>
  <p class="muted" style="margin:2px 0 0;font-size:.8rem">Corte ${dmy(HOY)} · por cobrar al ${esc(a.cobrar || "—")} · por pagar al ${esc(a.pagar || "—")} · proveedores: ${esc(provsCalce().map(normP).join(", "))}</p>
  <div class="acciones"><button class="btn pri" data-cc="altaQ">+ Cheque</button><button class="btn pri" data-cc="altaP">+ Pago / movimiento</button><button class="btn" data-cc="xls">Exportar a Excel</button><button class="btn" data-cc="recargar">Actualizar datos</button></div>
  ${ST.err ? `<p class="nota neg">${esc(ST.err)} Se muestran los últimos datos guardados en este equipo.</p>` : ""}${ST.errGuardar.length ? `<div class="nota neg">${ST.errGuardar.slice(-3).map(esc).join("<br>")} <button class="btn lnk" data-cc="okErr">Entendido</button></div>` : ""}</div>`; }
/* Avisos críticos: siempre a la vista aunque «Más opciones» esté plegado. */
function hCriticos() {
  const Pm = P(), L = [], neg = C.days.find(d => d.fin < 0), ia = ivaCob(C), m0 = ivaMeses()[0], I0 = m0 ? ivaCalc(m0) : null;
  if (typeof Pm.saldoIni !== "number") L.push(["d", "Falta el saldo inicial de caja y bancos: los saldos parten en $0. Ingrésalo abajo."]);
  if (neg) L.push(["r", `Saldo negativo el ${dlarga(neg.f)}: ${fm(neg.fin)}${C.negs > 1 ? " (" + C.negs + " días negativos)" : ""}.`]);
  if (ia != null && ia < 0 && I0) L.push(["r", `El F29 de ${mesTxt(I0.mes)} (${fm(I0.total)}, ${dlarga(I0.paga)}) deja la caja ${fm(-ia)} bajo el mínimo.`]);
  if (ST.err) L.push(["d", "Datos desactualizados: no se pudo leer el script; se muestran los últimos guardados en este equipo."]);
  SINP.forEach(p => L.push(["d", `Sin facturas de ${p} en los datos por pagar (revisa el nombre en «Más opciones → Proveedores que entran al calce»).`]));
  const nr = AV.filter(a => a.clase === "r").length, no = AV.filter(a => a.clase === "o").length;
  return `<div class="card crit" id="ccAlertas">${L.map(([c, t]) => `<p class="cr ${c}">${esc(t)}</p>`).join("")}
    <div class="acciones" style="margin-top:${L.length ? 6 : 0}px"><button class="btn sm ${C.bajo ? "warn" : ""}" data-cc="verAlertas">${C.bajo ? C.bajo + " día(s) bajo el mínimo" : "Ningún día bajo el mínimo"} · ${nr} riesgo(s), ${no} oportunidad(es)</button>
    <span class="muted" style="font-size:.78rem">Faltan datos que no vienen de Defontana (cheques, sueldos, arriendo…): agrégalos con «+ Cheque» o «+ Pago / movimiento».</span></div></div>`;
}
/* Ingreso corto: un solo cuadro con lo mínimo; el resto plegado. */
function hAlta() {
  if (!UI.alta) return ""; const nP = [...new Set(CXP.map(x => x.prov).concat(provsCalce()))].sort(), nC = [...new Set(Object.values(NOMC))].sort();
  const dl = `<datalist id="ccDlP">${nP.map(n => `<option value="${esc(n)}">`).join("")}</datalist><datalist id="ccDlC">${nC.map(n => `<option value="${esc(n)}">`).join("")}</datalist>`;
  if (UI.alta === "cheque") { const dir = UI.altaDir > 0 ? 1 : -1; return `<div class="card alta" id="ccAlta"><h3>Nuevo cheque${UI.modoSim ? " (simulación)" : ""}</h3>
    <div class="chrow" id="altaQ"><label>Tipo<select class="cq-dir"><option value="-1" ${dir < 0 ? "selected" : ""}>Girado por HWF (pago)</option><option value="1" ${dir > 0 ? "selected" : ""}>Recibido de cliente</option></select></label>
      <label>Fecha<input type="date" class="cq-f" value="${UI.altaF || add(HOY, 7)}"></label>
      <label>Monto<input class="cq-m num" inputmode="numeric" placeholder="ej. 1.200.000"></label>
      <label>${dir < 0 ? "Proveedor o beneficiario" : "Cliente"} *<input class="cq-cp" list="${dir < 0 ? "ccDlP" : "ccDlC"}" maxlength="120" placeholder="${dir < 0 ? esc(provsCalce().join(", ")) + " u otro" : "nombre del cliente"}"></label>
      <label>Medio<select class="cq-med"><option>cheque a fecha</option><option>cheque al día</option></select></label>
      <details class="opc ancho"><summary>Más datos (opcional)</summary><div class="chrow">
        <label>Banco<input class="cq-b"></label><label>N.º cheque<input class="cq-n" inputmode="numeric"></label>
        <label>Estado<select class="cq-e"><option value="cartera">En cartera (ya recibido / emitido)</option><option value="por_emitir">Por emitir (planificado)</option></select></label>
        <label>Abona a<select class="cq-ab" multiple size="2"><option value="" disabled>elige el nombre primero</option></select></label>
        <label>Repetir cada 30 días ×<input class="cq-rep num" type="number" min="1" max="24" value="1"></label></div></details></div>${dl}
    <div class="acciones"><button class="btn pri" data-cc="altaOk">Guardar cheque</button><button class="btn" data-cc="altaOtro">Guardar y otro el mismo día</button><button class="btn lnk" data-cc="altaNo">Cancelar</button></div></div>`; }
  return `<div class="card alta" id="ccAlta"><h3>Nuevo pago o movimiento${UI.modoSim ? " (simulación)" : ""}</h3>
    <div class="params"><label>Tipo<select id="qaT"><option value="-1">Pago (egreso)</option><option value="1">Ingreso</option></select></label>
      <label>Fecha<input type="date" id="qaF" value="${UI.altaF || add(HOY, 1)}"></label>
      <label>Monto *<input id="qaM" class="num" inputmode="numeric"></label>
      <label>Proveedor o beneficiario *<input id="qaB" list="ccDlP" maxlength="120" placeholder="${esc(provsCalce().join(", "))}, SII, sueldos…"></label>
      <label>Medio de pago<select id="qaP">${MEDIOS.map(m => `<option>${m}</option>`).join("")}</select></label></div>
    <details class="opc"><summary>Más datos (opcional)</summary><div class="params" style="margin-top:6px">
      <label>Descripción<input id="qaD" maxlength="120" placeholder="ej. Honorarios contador"></label>
      <label>Categoría<select id="qaC">${["Otro egreso", "Sueldos", "Previred", "Arriendo", "Crédito", "Honorarios", "Importación", "Retiro", "Otro ingreso"].map(c => `<option>${c}</option>`).join("")}</select></label>
      <label>Repetición<select id="qaR"><option value="una">Una vez</option><option value="mensual">Mensual (mismo día)</option><option value="quincenal">Quincenal (día y día + 15)</option><option value="semanal">Semanal (mismo día de la semana)</option></select></label>
      <label>Hasta<input type="date" id="qaH"></label>
      <label>Si cae en día no hábil<select id="qaG"><option value="sig">día hábil siguiente</option><option value="ant">día hábil anterior</option><option value="igual">mismo día</option></select></label></div></details>${dl}
    <p class="muted" style="font-size:.78rem;margin:6px 0 0">Para mover o cambiar una factura de ${esc(provsCalce().join(" o "))}, tócala en el calendario (así no se cuenta dos veces).</p>
    <div class="acciones"><button class="btn pri" data-cc="qaOk">Guardar</button><button class="btn lnk" data-cc="altaNo">Cancelar</button></div></div>`;
}
/* Opciones generales (dentro de «Más opciones»). */
function hOpciones() { return `<div class="card" id="ccOpc"><h3>Opciones</h3>
  <div class="params"><label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" id="ccModoSim" ${UI.modoSim ? "checked" : ""}> Modo simulación (lo que ingreses queda como simulado)</label>
    <label>Ventas y compras aún sin documento<select id="ccEst"><option value="0" ${CFG("est") ? "" : "selected"}>No incluir</option><option value="1" ${CFG("est") ? "selected" : ""}>Incluir estimadas</option></select></label>
    <label>Proveedores que entran al calce <small class="muted">(separados por coma; igual para todos)</small><input id="ccProvs" maxlength="280" value="${esc(provsCalce().join(", "))}"></label></div>
  <div class="acciones"><button class="btn sm" data-cc="provsOk">Guardar proveedores</button><button class="btn sm lnk" data-cc="provsDef">Volver a ${esc(PROV_DEF.join(" y "))}</button><button class="btn sm" data-cc="restTodos">Restaurar todos los sugeridos</button></div>
  <div class="leyenda"><span><span class="tag real">real</span> documento de Defontana (la fecha de cobro o pago es sugerida)</span><span><span class="tag est">estimado</span> IVA F29 y ventas/compras sin documento</span><span><span class="tag man">manual</span> corregido o ingresado a mano</span><span><span class="tag apr">aprendido</span> ajustado por lo aprendido</span><span><span class="tag simt">simulado</span> no es real</span><span><span class="tag pe">por emitir</span> cheque planificado</span></div></div>`; }
function hNombre() { if (porNombre()) return ""; return `<div class="card" id="ccNombre"><h3>¿Quién usa este equipo?</h3><p class="para">El calce es compartido entre Administración y Gerencia: cada cambio queda registrado con tu nombre. Se pide una sola vez en este equipo.</p>
  <div class="acciones"><input id="ccPor" class="inp" style="max-width:260px" maxlength="60" placeholder="Tu nombre" autocomplete="name"><button class="btn pri" data-cc="por">Guardar nombre</button></div></div>`; }
function hConflictos() { if (!CONFL.length) return ""; return `<div class="card" style="border-color:#F1B8B3"><h3>Otra persona cambió estos datos <small>tu cambio no se aplicó</small></h3>
  ${CONFL.map((c, i) => `<div class="apr-r"><div><b>${esc(c.tipo)}</b> · ${esc(descObj(c.tipo, c.id, c.actual))}</div><div class="y">Tu cambio: ${esc(resumen(c.datos, c.op))}<br>Ahora (${esc((c.actual && c.actual.por) || "otra persona")}${c.actual && c.actual.mod ? " · " + esc(c.actual.mod) : ""}): ${c.actual ? esc(c.actual.eliminado ? "eliminado" : resumen(c.actual.d, "guardar")) : "ya no existe"}</div>
  <div class="acciones" style="margin-top:4px"><button class="btn sm ok" data-cfr="${i}">Repetir mi cambio</button><button class="btn sm" data-cfx="${i}">Dejar lo de la otra persona</button></div></div>`).join("")}</div>`; }
function descObj(tipo, id, a) { const d = (a && a.d) || {}; if (tipo === "ajuste") { const x = CXC.find(z => z.id === id) || CXP.find(z => z.id === id); return x ? (x.cli || x.prov) + " " + x.tipo + " " + x.num : id; } if (tipo === "cheque") return "Cheque " + (d.cp || "") + " " + dm(d.fecha); if (tipo === "movimiento") return d.desc || id; return id; }
function resumen(d, op) { if (op === "eliminar") return "eliminar"; if (op === "restaurar") return "restaurar"; if (!d) return "—"; return Object.keys(d).filter(k => d[k] != null && !/^sug/.test(k)).map(k => k + " " + (typeof d[k] === "number" && Math.abs(d[k]) > 999 ? fm(d[k]) : okF(d[k]) ? dmy(d[k]) : Array.isArray(d[k]) ? d[k].length + " doc." : typeof d[k] === "object" ? "…" : d[k])).join(", ").slice(0, 200) || "—"; }
function hDatos() {
  const a = DAT.actualizado || {}, f = DAT.faltantes || [], q = DAT.cuadratura || {};
  return `<div class="card" id="ccDatos" style="border-left:5px solid var(--c-warn)"><h3>Qué es dato real, qué es estimado y qué falta <small>${f.length} fuente(s) no vienen en los datos</small></h3>
  <p class="para"><b>El calce NO está completo:</b> lo por pagar viene del Libro Mayor (que registra las compras con atraso) y faltan cheques, honorarios, importaciones, remuneraciones y el saldo del banco. Agrégalos a mano antes de decidir.</p>
  <details id="ccDatosDet"><summary>Fuentes, fechas y lo que falta</summary>
  <div class="tw"><table><tbody>
   <tr><td><span class="tag real">real</span> Por cobrar (hoja Cobranza, todo el saldo)</td><td>${esc(a.cobrar || "—")}</td></tr>
   <tr><td><span class="tag real">real</span> Por pagar (Libro Mayor, Proveedores Nacionales)</td><td>${esc(a.pagar || "—")}${a.pagarFuente ? " · " + esc(a.pagarFuente) : ""}</td></tr>
   <tr><td><span class="tag est">estimado</span> IVA F29 (ventas e IVA crédito)</td><td>${esc(a.ventas || "—")} · contable ${esc(a.contable || "—")}</td></tr>
   <tr><td>Historial real (cobros y pagos por día)</td><td>desde ${dmy((DAT.historial || {}).desde)}${(DAT.historial || {}).pagosAproximado ? " · pagos aproximados" : ""}</td></tr>
   <tr><td>Cuadratura por cobrar (paquete vs fuente)</td><td class="${q.porCobrar && Math.abs(q.porCobrar.diferencia) > 1 ? "neg" : "pos"}">${q.porCobrar ? fm(q.porCobrar.paquete) + " vs " + fm(q.porCobrar.fuente) + " · dif. " + fm(q.porCobrar.diferencia) + " · " + q.porCobrar.documentos + " doc." : "—"}</td></tr>
   <tr><td>Cuadratura por pagar (paquete vs fuente)</td><td class="${q.porPagar && Math.abs(q.porPagar.diferencia) > 1 ? "neg" : "pos"}">${q.porPagar ? fm(q.porPagar.paquete) + " vs " + fm(q.porPagar.fuente) + " · dif. " + fm(q.porPagar.diferencia) + " · " + q.porPagar.documentos + " doc." + (q.porPagar.sobrepagados ? " · " + q.porPagar.sobrepagados + " sobrepagado(s) fuera" : "") : "—"}</td></tr>
   <tr><td>Contra los saldos contables</td><td>${q.contable && q.contable.conApertura ? "clientes " + (q.contable.difCobrar == null ? "—" : "dif. " + fm(q.contable.difCobrar)) + " · proveedores " + (q.contable.difPagar == null ? "—" : "dif. " + fm(q.contable.difPagar)) : "no se compara: el Libro Mayor cargado no trae saldos de apertura"}</td></tr>
  </tbody></table></div>
  <h4 style="margin-top:8px"><span class="tag falta">falta</span> No viene en los datos</h4><ul class="falt">${f.map(t => `<li>${esc(t)}</li>`).join("") || "<li>Nada informado.</li>"}</ul>
  ${q.contable && q.contable.nota ? `<p class="muted" style="font-size:.75rem">${esc(q.contable.nota)}</p>` : ""}</details></div>`;
}
function hParams() { const Pm = P(), si = typeof Pm.saldoIni === "number"; return `<div class="card"><div class="params">
  <label>Saldo inicial de caja y bancos <span>${si ? '<span class="tag man">manual</span>' : '<span class="tag falta">falta</span>'}${Pm.saldoIniFecha ? " al " + dmy(Pm.saldoIniFecha) : ""}</span><input id="ccSaldo" class="num" inputmode="numeric" value="${si ? fmN(Pm.saldoIni) : ""}" placeholder="Saldo real del banco"></label>
  <label>Fecha de ese saldo<input id="ccSaldoF" type="date" value="${esc(Pm.saldoIniFecha || "")}"></label>
  <label>Saldo mínimo deseado<input id="ccMin" class="num" inputmode="numeric" value="${fmN(Pm.saldoMin)}"></label>
  </div>${si ? "" : '<p class="nota">Ingresa el saldo inicial: sin él los saldos parten en $0 y los avisos de saldo bajo no sirven.</p>'}</div>`; }
function hKpis() { const Pm = P(), I = ivaMeses()[0] ? ivaCalc(ivaMeses()[0]) : null, cob = sum(C.M.filter(x => (x.k === "cobro" || x.k === "cheque") && enH(x)), x => x.m), pag = sum(C.M.filter(x => (x.k === "pago" || x.k === "chequep") && enH(x)), x => x.m);
  const k = (t, v, s, cl) => `<div class="kpi ${cl || ""}"><span>${t}</span><b>${v}</b>${s ? `<small>${s}</small>` : ""}</div>`;
  return k("Saldo inicial", typeof Pm.saldoIni === "number" ? fm(Pm.saldoIni) : "sin dato", typeof Pm.saldoIni === "number" ? "manual" + (Pm.saldoIniFecha ? " · " + dm(Pm.saldoIniFecha) : "") : "ingrésalo arriba", typeof Pm.saldoIni === "number" ? "" : "bad") + k("Saldo mínimo proyectado", fm(C.minD.fin), dlarga(C.minD.f), C.minD.fin < 0 ? "bad" : C.minD.fin < Pm.saldoMin ? "warn" : "ok")
    + k("Días bajo el mínimo", C.bajo + " de " + C.days.length + " (lun-vie)", C.negs ? C.negs + " con saldo negativo" : "ninguno negativo", C.negs ? "bad" : C.bajo ? "warn" : "ok") + k("Cobros en " + H + " días", fm(cob), "documentos y cheques, con IVA") + k("Pagos en " + H + " días", fm(pag), "proveedores registrados (incompleto)")
    + (I ? k("F29 " + mesTxt(I.mes), fm(I.total), "estimado · se paga el " + dlarga(I.paga)) : ""); }
const ult = K => K.days[K.days.length - 1] || { fin: 0, f: HOY };
function hSim() {
  const on = haySim() || UI.modoSim; if (!on) return "";
  const A = calc(null, { sinSim: true }), B = C, ia = ivaCob(A), ib = ivaCob(B), n = chequesVivos().filter(q => q.sim).length + movsVivos().filter(m => m.sim).length, npe = chequesVivos().filter(q => q.estado === "por_emitir").length;
  const f = (t, a, b, mejor) => `<tr><td style="white-space:normal">${t}</td><td class="r">${a}</td><td class="r"><b>${b}</b></td><td>${mejor == null ? "" : mejor ? '<span class="tag okt">mejora</span>' : '<span class="tag ven">empeora</span>'}</td></tr>`;
  const m0 = ivaMeses()[0], I0 = m0 ? ivaCalc(m0) : null;
  return `<section class="card" id="ccSim"><h3>Simulación <small>${n} movimiento(s) simulado(s) · ${npe} cheque(s) por emitir · modo simulación ${UI.modoSim ? "encendido: lo que ingreses queda como simulado" : "apagado"}</small></h3>
    <div class="tw"><table><thead><tr><th></th><th class="r">Actual (solo datos firmes)</th><th class="r">Con simulación y cheques por emitir</th><th></th></tr></thead><tbody>
    ${f("Saldo mínimo del período", fm(A.minD.fin) + " · " + dm(A.minD.f), fm(B.minD.fin) + " · " + dm(B.minD.f), B.minD.fin === A.minD.fin ? null : B.minD.fin > A.minD.fin)}
    ${f("Días bajo el mínimo (descalce)", A.bajo, B.bajo, B.bajo === A.bajo ? null : B.bajo < A.bajo)}
    ${f("Saldo al cierre del período", fm(ult(A).fin), fm(ult(B).fin), ult(B).fin === ult(A).fin ? null : ult(B).fin > ult(A).fin)}
    ${f("Cobertura del F29" + (I0 ? " del " + dm(I0.paga) : "") + " (saldo − mínimo después de pagarlo)", ia == null ? "—" : fm(ia), ib == null ? "—" : fm(ib), ia === ib || ia == null ? null : ib > ia)}
    </tbody></table></div>
    <div class="acciones" style="margin-top:8px">${n ? `<button class="btn ok" data-cc="simOk">Confirmar simulación</button><button class="btn" data-cc="simNo">Descartar simulación</button>` : ""}${npe ? `<span class="muted" style="font-size:.8rem">Los cheques por emitir se confirman uno a uno con «Marcar emitido» en la cartera.</span>` : ""}</div></section>`;
}
function hRiesgos() {
  const n = UI.verTodos ? AV.length : 6, r = AV.filter(a => a.clase === "r").length, o = AV.filter(a => a.clase === "o").length, d = AV.filter(a => a.clase === "d").length, nd = vivos("aviso").filter(x => /^descartado/.test((x.d || {}).motivo || "")).length;
  const it = a => `<div class="av ${a.clase === "o" ? "op" : a.clase === "d" ? "dato" : ""} ${a.hecho ? "hecho" : ""}" data-av="${esc(a.id)}">
    <div class="t"><span class="q">${a.clase === "o" ? "Oportunidad · " : a.clase === "d" ? "Datos · " : "Riesgo · "}${esc(a.q)}</span><span class="m">${a.monto ? fm(a.monto) : ""} · ${dm(a.dia)}</span></div>
    <div class="y">Por qué: ${esc(a.por)}${a.factor !== 1 ? " · prioridad ×" + a.factor.toFixed(2).replace(".", ",") + " por lo que se ha aplicado o descartado" : ""}</div>
    <div class="a">${a.acc ? `<span>Acción: ${esc(a.acc.txt)}</span>` : `<span class="muted">Sin acción automática.</span>`}
      ${a.hecho ? `<span class="tag man">aplicado</span>` : a.acc && !a.acc.tarea ? `<button class="btn sm ok" data-avap="${esc(a.id)}">Aplicar</button>` : a.acc ? `<button class="btn sm" data-avap="${esc(a.id)}">Lo tomo</button>` : ""}
      <button class="btn sm" data-avdes="${esc(a.id)}">Descartar</button></div></div>`;
  return `<h3>Riesgos y oportunidades <small>${r} riesgos · ${o} oportunidades · ${d} avisos de datos · recalculado con cada cambio</small></h3>
    <p class="para">Son reglas fijas sobre los datos de la pantalla (cada aviso dice qué regla usó). Umbrales en «Supuestos y umbrales». Lo que se aplica queda como ajuste manual; lo descartado se guarda para todos.</p>
    ${AV.slice(0, n).map(it).join("") || `<p class="muted">Sin avisos.</p>`}
    ${AV.length > 6 ? `<button class="btn sm" data-cc="avTodos">${UI.verTodos ? "Ver menos" : "Ver los " + AV.length + " avisos"}</button>` : ""}
    ${nd ? `<button class="btn lnk" data-cc="avRest">Volver a mostrar ${nd} descartado(s)</button>` : ""}`;
}
/* ---- Modelo 1: calendario semanal ---- */
function hCalendario() {
  const Pm = P(), l0 = lunes(HOY), maxS = Math.floor(dif(lunes(FIN), l0) / 7); UI.sem = Math.max(0, Math.min(UI.sem, maxS));
  const ini = add(l0, 7 * UI.sem), dias = [...Array(5)].map((_, i) => add(ini, i));   /* semana laboral: lunes a viernes */
  let tc = 0, tp = 0, to = 0, ingS = 0, salF = null, minS = Infinity;
  const cards = dias.map(f => { const d = C.days.find(z => z.f === f);
    if (!d) return `<div class="dia fuera${FER.has(f) ? " fer" : ""}"><div class="cab"><span>${DIAS[dow(f)]} ${+f.slice(8)}</span><span>${MESES[+f.slice(5, 7) - 1]}</span></div><div class="vc">VENTA CRÉDITO C/IVA <span class="r">—</span></div><ul><li class="muted">${f < HOY ? "antes del corte" : "fuera del período"}</li></ul></div>`;
    const cobs = d.movs.filter(x => x.k === "cobro").sort((a, b) => b.m - a.m), chs = d.movs.filter(x => x.k === "cheque"), pags = d.movs.filter(x => x.k === "pago" || x.k === "chequep").sort((a, b) => b.m - a.m), obls = d.movs.filter(x => ["iva", "oblig"].includes(x.k)), ings = d.movs.filter(x => x.k === "ingreso");
    const vc = d.cob + d.estc, tot = d.pag + d.obl + d.estp + d.chqp; tc += vc + d.chq; tp += d.pag + d.estp + d.chqp; to += d.obl; ingS += d.ing; salF = d.fin; minS = Math.min(minS, d.fin);
    const ab = UI.abierto === f;
    return `<div class="dia${d.fer ? " fer" : ""}" data-dia="${f}"><div class="cab"><span>${DIAS[dow(f)]} ${+f.slice(8)}</span><span>${d.fer ? "feriado" : MESES[+f.slice(5, 7) - 1]}</span></div>${d.fer ? '<div class="ferx">Feriado: sin movimiento bancario</div>' : ""}${d.movs.some(x => x.fOrig) ? `<div class="ferx">Incluye ${[...new Set(d.movs.filter(x => x.fOrig).map(x => "fecha original " + DIAS[dow(x.fOrig)].toLowerCase() + " " + +x.fOrig.slice(8)))].join(" y ")}</div>` : ""}
      <div class="vc"><button class="edit" data-abrir="${f}"><span>VENTA CRÉDITO C/IVA</span><span class="num">${fm(vc)}</span></button><small class="muted" style="font-weight:400">${cobs.length} doc.${cobs.some(x => x.mf || x.mm) ? ' <span class="tag man">manual</span>' : ""}${cobs.some(x => x.r && !x.mf) ? ' <span class="tag apr">aprendido</span>' : ""}${d.estc ? ' <span class="tag est">+ estimado</span>' : ""} · ${ab ? "ocultar" : "ver detalle"}</small></div>
      ${ab ? `<div class="det">${cobs.map(x => `<div><button class="edit" data-ed="${esc(x.id)}">${esc(x.cp)} ${esc(x.doc.replace("Factura ", "F "))}${tagMv(x)}</button><span class="num">${fm(x.m)}</span></div>`).join("") || '<span class="muted">sin documentos</span>'}${d.estc ? `<div><span>Ventas por facturar <span class="tag est">estimado</span></span><span class="num">${fm(d.estc)}</span></div>` : ""}</div>` : ""}
      ${chs.length ? `<div class="ch"><div class="chh"><span>CHEQUES RECIBIDOS</span><span class="num">${fm(d.chq)}</span></div>${chs.map(x => `<div class="chi"><button class="edit" data-ed="${esc(x.id)}">${esc(x.doc)}${x.pe ? ' <span class="tag pe">por emitir</span>' : ""}${x.sim ? ' <span class="tag simt">simulado</span>' : ""}${tagFS(x)}</button><span class="num">${fm(x.m)}</span></div>`).join("")}</div>` : ""}
      <ul>${pags.map(x => `<li><button class="edit n" data-ed="${esc(x.id)}">${esc(x.chq ? "CHEQUE · " + x.cp.toUpperCase() : x.cp.toUpperCase() + " · " + docC(x.doc))}${tagMv(x)}<small>${x.chq ? "cheque · " + EST_Q[(chequesVivos().find(q => q.id === x.qid) || {}).estado] : (x.int ? "n.º int. " + esc(x.int) + " · " : "") + "vence " + dm(x.venEf || x.ven) + " · " + medioDe(x)}</small></button><span class="num">${fm(x.m)}</span></li>`).join("")}
        ${d.estp ? `<li><span class="n">Compras por recibir <span class="tag est">estimado</span></span><span class="num">${fm(d.estp)}</span></li>` : ""}
        ${obls.map(x => `<li class="obl"><button class="edit n" data-ed="${esc(x.id)}">${esc(x.cp)}${tagMv(x)}<small>${esc(x.benef || "")}${x.k === "iva" ? "" : " · " + medioDe(x)}</small></button><span class="num">${fm(x.m)}</span></li>`).join("")}
        ${ings.map(x => `<li><button class="edit n" data-ed="${esc(x.id)}">+ ${esc(x.cp)}${tagMv(x)}</button><span class="num pos">${fm(x.m)}</span></li>`).join("")}
        ${!pags.length && !obls.length && !d.estp && !ings.length ? '<li class="muted">sin pagos</li>' : ""}</ul>
      <div class="tot"><span>TOTAL</span><span class="num">${fm(tot)}</span></div>
      <div class="sal ${d.fin < 0 ? "neg" : d.fin < Pm.saldoMin ? "bajo" : ""}"><span>Saldo</span><span class="num">${fm(d.fin)}</span></div></div>`; }).join("");
  return `<div class="card"><h3>Calendario semanal <small>lunes a viernes · toca un monto para corregirlo</small></h3>
    <div class="semnav"><button class="btn sm" data-cc="semA" ${UI.sem <= 0 ? "disabled" : ""}>‹ Semana anterior</button><b>Semana laboral del lunes ${dm(ini)} al viernes ${dm(add(ini, 4))}</b><button class="btn sm" data-cc="semS" ${UI.sem >= maxS ? "disabled" : ""}>Semana siguiente ›</button></div>
    <div class="cal">${cards}</div>
    <div class="semtot"><div class="kpi"><span>Cobros de la semana (incl. cheques)</span><b>${fm(tc)}</b></div><div class="kpi"><span>Pagos a proveedores</span><b>${fm(tp)}</b></div><div class="kpi"><span>IVA y otras obligaciones</span><b>${fm(to)}</b></div><div class="kpi"><span>Otros ingresos</span><b>${fm(ingS)}</b></div><div class="kpi ${tc + ingS - tp - to < 0 ? "warn" : ""}"><span>Neto de la semana</span><b>${fm(tc + ingS - tp - to)}</b></div><div class="kpi ${minS < Pm.saldoMin ? "warn" : "ok"}"><span>Saldo al cierre (viernes) / mínimo</span><b>${salF == null ? "—" : fm(salF)}</b><small>mínimo de la semana ${minS === Infinity ? "—" : fm(minS)}</small></div></div>
    <p class="muted fuera" id="ccFuera">Lo de sábado o domingo se cuenta el día hábil siguiente; el cierre de la semana es el saldo del viernes.</p></div>`;
}
function splitHtml(facts) {
  const SP = UI.split, p = CXP.find(z => z.id === SP.fid), ya = p ? sum(chequesVivos().filter(q => q.estado !== "protestado" && (q.abona || []).includes(p.id)), q => q.monto) : 0, obj = p ? p.monto - ya : null, tot = sum(SP.rows, r => r.m || 0), dfz = obj == null ? null : obj - tot;
  return `<div class="chrow"><label class="ancho">Factura que cubren<select id="spF"><option value="">(sin factura asociada)</option>${facts.map(z => `<option value="${esc(z.id)}" ${z.id === SP.fid ? "selected" : ""}>${esc(z.prov)} · F ${esc(z.num)} · ${fm(z.monto)} · vence ${dm(z.ven || z.emi)}</option>`).join("")}</select></label>
      ${p ? "" : `<label>Proveedor o beneficiario *<input id="spP" list="ccDl" value="${esc(SP.prov)}"></label>`}<label>Banco (opc.)<input id="spB" value="${esc(SP.banco || "")}"></label><label>Medio<select id="spMed"><option ${SP.medio !== "cheque al día" ? "selected" : ""}>cheque a fecha</option><option ${SP.medio === "cheque al día" ? "selected" : ""}>cheque al día</option></select></label></div>
    <div class="muted" style="font-size:.78rem;margin:4px 0">Atajo opcional para pre-llenar (después cada fila se edita libre):</div>
    <div class="chrow"><label>N.º de cheques<input id="spN" class="num" type="number" min="1" max="12" value="3"></label><label>Cada (días)<input id="spC" class="num" type="number" min="1" value="30"></label><label>Primer cheque<input id="spD" type="date" value="${add(HOY, 30)}" min="${HOY}"></label><label>&nbsp;<button class="btn" data-cc="spPre">Pre-llenar filas</button></label></div>
    <div class="tw"><table><thead><tr><th>#</th><th>Fecha del cheque</th><th class="r">Monto</th><th></th></tr></thead><tbody>
    ${SP.rows.map((r, i) => `<tr><td>${i + 1}</td><td><input type="date" class="inp sp-f" data-i="${i}" value="${r.f || ""}" min="${HOY}" style="width:150px"></td><td class="r"><input class="inp num sp-m" data-i="${i}" value="${r.m ? fmN(r.m) : ""}" inputmode="numeric" style="width:130px;text-align:right"></td><td><button class="btn sm" data-spdel="${i}">Quitar</button></td></tr>`).join("") || '<tr><td colspan="4" class="muted">Sin filas: usa el atajo o «+ fila».</td></tr>'}
    </tbody><tfoot><tr><th></th><th>Suma de cheques</th><th class="r">${fm(tot)}</th><th></th></tr>${obj != null ? `<tr><th></th><th>Factura${ya ? " (saldo sin cheques previos)" : ""}</th><th class="r">${fm(obj)}</th><th></th></tr><tr><th></th><th>Diferencia</th><th class="r ${Math.abs(dfz) > 0 ? "neg" : "pos"}" id="spDif">${Math.abs(dfz) > 0 ? fm(dfz) : "$0 · cuadra"}</th><th></th></tr>` : ""}</tfoot></table></div>
    <div class="acciones" style="margin-top:6px"><button class="btn" data-cc="spAdd">+ fila</button><button class="btn pri" data-cc="spOk">Crear ${SP.rows.length} cheque(s) por emitir</button></div>
    <span class="muted" style="font-size:.78rem">Cada cheque con su fecha y monto libres. La factura deja de contarse como pago solo por lo que cubren los cheques (sin duplicar); si suman de más, el exceso se trata como pago adicional.</span>`;
}
function docsDe(cp, dir) { const n = String(dir > 0 ? cp || "" : corto(String(cp || "").trim())).trim().toLowerCase(); if (!n) return []; return dir > 0 ? CXC.filter(d => !d.nc && d.cli.toLowerCase() === n && d.edit).map(d => [d.id, d.tipo + " " + d.num + " · " + fm(d.monto) + " · vence " + dm(d.ven)]) : CXP.filter(p => !p.nc && p.prov.toLowerCase() === n && p.edit).map(p => [p.id, "Factura " + p.num + " · " + fm(p.monto) + " · vence " + dm(p.ven || p.emi)]); }
function hCheques() {
  const FL = { rec: q => q.dir > 0 && q.estado !== "por_emitir", gir: q => q.dir < 0 && q.estado !== "por_emitir", pe: q => q.estado === "por_emitir" }, fl = FL[UI.chqFiltro];
  const QA = chequesVivos().sort((a, b) => a.fecha < b.fecha ? -1 : 1), Q = QA.filter(fl).filter(q => !UI.chqCp || corto(q.cp) === UI.chqCp), cps = [...new Set(QA.filter(fl).map(q => corto(q.cp)))].sort(), mv = id => C.M.find(z => z.id === "q:" + id);
  const nF = k => QA.filter(FL[k]).length, prot = CFG("protesto"), Pm = P();
  const sem = {}, gir = {}, med_ = {}; Q.filter(q => q.estado !== "protestado").forEach(q => { const w = lunes(sigH(q.fecha < HOY ? HOY : q.fecha)), o = sem[w] = sem[w] || 0; sem[w] = o + q.monto; const g = gir[corto(q.cp)] = gir[corto(q.cp)] || [0, 0]; g[0] += q.monto; g[1]++; const md = q.medio || "cheque a fecha"; med_[md] = (med_[md] || 0) + q.monto; });
  const QR = QA.filter(q => q.dir > 0 && ["cartera", "por_emitir"].includes(q.estado)), totR = sum(QR, q => q.monto), mvR = C.M.filter(x => x.k === "cheque"), enF = sum(mvR.filter(enH), x => x.m), desp = sum(mvR.filter(x => x.f > FIN), x => x.m), protM = totR - sum(mvR, x => x.m), dq = totR - enF - desp - protM;
  const filas = [...Array(UI.filasChq)].map((_, i) => `<div class="chrow" data-fila="${i}">
      <label>Tipo<select class="cq-dir"><option value="1">Recibido de cliente</option><option value="-1">Girado por HWF</option></select></label>
      <label>Fecha del cheque<input type="date" class="cq-f" value="${add(HOY, 7)}"></label>
      <label>Monto<input class="cq-m num" inputmode="numeric" placeholder="ej. 1.200.000"></label>
      <label>Proveedor/beneficiario (girado) o cliente (recibido) *<input class="cq-cp" list="ccDl" placeholder="elige de la lista o escribe uno nuevo"></label>
      <label>Banco (opc.)<input class="cq-b"></label><label>N.º cheque (opc.)<input class="cq-n" inputmode="numeric"></label>
      <label>Medio<select class="cq-med"><option>cheque a fecha</option><option>cheque al día</option></select></label>
      <label>Abona a (opc.)<select class="cq-ab" multiple size="2"><option value="" disabled>elige el nombre primero</option></select></label>
      <label>Estado<select class="cq-e"><option value="cartera">En cartera (ya recibido / emitido)</option><option value="por_emitir">Por emitir (planificado)</option></select></label>
      <label>Repetir cada 30 días ×<input class="cq-rep num" type="number" min="1" max="24" value="1"></label></div>`).join("");
  const facts = CXP.filter(p => !p.nc && p.edit).sort((a, b) => (a.ven || a.emi) < (b.ven || b.emi) ? -1 : 1);
  const nombres = [...new Set(Object.values(NOMC).concat(Object.values(NOMP)))].sort();
  return `<h3>Cheques y pagos programados <small>recibidos de clientes, girados por HWF y por emitir · varios por día</small></h3>
    <p class="para">Cada cheque entra el día de su fecha (sábado, domingo o feriado → día hábil siguiente; los recibidos, ${Pm.chequeDisp} día(s) hábil(es) después por el canje). Si abona a una factura, esa factura deja de contarse por ese monto (sin duplicar). <span class="tag falta">falta</span> Los cheques no vienen en los datos: ingrésalos aquí.</p>
    <div class="params" style="margin-bottom:6px"><label>Disponibilidad de fondos (recibidos, días hábiles)<input id="ccDisp" class="num" type="number" min="0" max="10" value="${Pm.chequeDisp}"></label><label>Riesgo de protesto supuesto (%)<input id="ccProt" class="num" value="${prot}" inputmode="decimal"></label><label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" id="ccModoSim2" ${UI.modoSim ? "checked" : ""}> Ingresar como simulación</label></div>
    <details ${UI.chqAbierto ? "open" : ""} id="chqDet"><summary>Ingresar cheques</summary>${filas}
      <datalist id="ccDl">${nombres.map(n => `<option value="${esc(n)}">`).join("")}</datalist>
      <div class="acciones"><button class="btn" data-cc="cqMas">+ otro cheque</button><button class="btn pri" data-cc="cqOk">Agregar ${UI.modoSim ? "como simulación" : "cheques"}</button></div></details>
    <details style="margin-top:6px" id="spDet" ${UI.split.abierto ? "open" : ""}><summary>Cheques por emitir: fechas y montos libres por cheque</summary>${splitHtml(facts)}</details>
    <h4 style="margin:10px 0 4px">Cartera de cheques</h4>
    <div class="tabs" style="padding-top:0">${[["rec", "Recibidos"], ["gir", "Girados"], ["pe", "Por emitir"]].map(([k, n]) => `<button data-cqf="${k}" aria-selected="${UI.chqFiltro === k}">${n} (${nF(k)})</button>`).join("")}<select id="cqCp" class="inp" style="width:auto;max-width:100%"><option value="">${UI.chqFiltro === "rec" ? "Todos los clientes" : "Todos los proveedores"}</option>${cps.map(c => `<option ${c === UI.chqCp ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
    <div class="tw"><table><thead><tr><th>Fecha</th><th>Entra al flujo</th><th>Tipo</th><th>Proveedor / cliente</th><th>Medio</th><th>Banco</th><th>N.º</th><th class="r">Monto</th><th>Abona a</th><th>Estado</th><th></th></tr></thead><tbody>
    ${Q.map(q => { const x = mv(q.id); return `<tr class="${q.sim ? "simr" : ""}" data-q="${esc(q.id)}"><td>${DIAS[dow(q.fecha)]} ${dmy(q.fecha)}</td><td>${x ? dm(x.f) : "—"}</td><td>${q.dir > 0 ? "recibido" : "girado"}</td><td>${esc(corto(q.cp))}</td><td>${esc(q.medio || "cheque a fecha")}</td><td>${esc(q.banco || "")}</td><td>${esc(q.num || "")}</td><td class="r ${q.dir < 0 ? "neg" : ""}">${fm(q.dir * q.monto)}</td><td style="white-space:normal">${(q.abona || []).map(id => { const d = CXC.find(z => z.id === id) || CXP.find(z => z.id === id); return d ? "F " + esc(d.num) : ""; }).join(", ") || "—"}</td><td>${q.estado === "por_emitir" ? '<span class="tag pe">por emitir</span> <button class="btn sm ok" data-qemit="' + esc(q.id) + '">Marcar emitido</button>' : `<select class="inp" style="width:auto;min-height:30px;padding:2px" data-qest="${esc(q.id)}">${["cartera", "cobrado", "protestado"].map(e => `<option value="${e}" ${q.estado === e ? "selected" : ""}>${EST_Q[e]}</option>`).join("")}</select>`}${q.sim ? ' <span class="tag simt">simulado</span>' : ""}${q.pend ? ' <span class="tag pend">pendiente</span>' : ""}</td><td><button class="btn sm" data-qed="${esc(q.id)}">Editar</button> <button class="btn sm" data-qdel="${esc(q.id)}">Borrar</button></td></tr>`; }).join("") || '<tr><td colspan="11" class="muted">Sin cheques en este grupo.</td></tr>'}
    </tbody></table></div>
    <div class="grid2" style="margin-top:6px"><div><h4>Por semana</h4><div class="tw"><table><thead><tr><th>Semana del</th><th class="r">Monto</th></tr></thead><tbody>${Object.keys(sem).sort().map(w => `<tr><td>${dm(w)}</td><td class="r">${fm(sem[w])}</td></tr>`).join("")}<tr><th>Total</th><th class="r">${fm(sum(Q.filter(q => q.estado !== "protestado"), q => q.monto))}</th></tr></tbody></table></div></div>
      <div><h4>Por ${UI.chqFiltro === "rec" ? "cliente girador" : "proveedor"}</h4><div class="tw"><table><thead><tr><th>Nombre</th><th class="r">Cheques</th><th class="r">Monto</th></tr></thead><tbody>${Object.keys(gir).sort((a, b) => gir[b][0] - gir[a][0]).map(g => `<tr><td>${esc(g)}</td><td class="r">${gir[g][1]}</td><td class="r">${fm(gir[g][0])}</td></tr>`).join("")}</tbody></table></div></div>
      <div><h4>Por medio de pago</h4><div class="tw"><table><thead><tr><th>Medio</th><th class="r">Monto</th></tr></thead><tbody>${Object.keys(med_).map(k => `<tr><td>${esc(k)}</td><td class="r">${fm(med_[k])}</td></tr>`).join("")}</tbody></table></div></div></div>
    <p class="muted" style="font-size:.78rem">Estados: por emitir → en cartera (emitido / recibido) → cobrado o depositado (sale del flujo: ya está en el banco); «protestado» se marca a mano y la factura vuelve a contarse por cobrar. Cuadratura de cheques recibidos (en cartera y por emitir): ${fm(totR)} = en el flujo ${fm(enF)} + después del período ${fm(desp)} + protesto supuesto ${fm(protM)} → diferencia <b class="${Math.abs(dq) > 1 ? "neg" : "pos"}">${Math.abs(dq) > 1 ? fm(dq) : "$0 · cuadra"}</b>.</p>`;
}
function hIva() {
  const I = ivaMeses().map(ivaCalc).filter(Boolean); if (!I.length) return `<h3>IVA del día 20 (F29)</h3><p class="muted">Sin datos de IVA.</p>`;
  const fila = (k, n) => `<tr><td>${n}</td>${I.map(x => `<td class="r"><input class="inp num iva-in" style="width:120px;text-align:right" data-mes="${x.mes}" data-k="${k}" value="${fmN(x.v[k])}">${typeof x.o[k] === "number" ? ` <span class="tag man" title="sugerido ${fm(x.s[k])}">manual</span> <button class="btn lnk" data-ivarest="${x.mes}|${k}">restaurar</button>` : ""}${(k === "comp" || k === "ncp") && x.creEst && typeof x.o[k] !== "number" ? ' <span class="tag est">estimado</span>' : ""}</td>`).join("")}</tr>`;
  const tot = (n, f, b) => `<tr><td>${b ? "<b>" + n + "</b>" : n}</td>${I.map(x => `<td class="r">${b ? "<b>" + fm(f(x)) + "</b>" : fm(f(x))}</td>`).join("")}</tr>`;
  return `<h3>IVA del día 20 (F29) <small>débito y crédito estimados por el script; lo demás a mano</small></h3>
    <div class="tw"><table><thead><tr><th></th>${I.map(x => `<th class="r">${mesTxt(x.mes)}${x.parcial ? " (en curso)" : ""} → paga ${dm(x.paga)}</th>`).join("")}</tr></thead><tbody>
    ${fila("fact", "IVA facturas emitidas")}${fila("bol", "IVA boletas (tienda)")}${fila("nc", "− IVA notas de crédito emitidas")}${tot("Débito fiscal", x => x.deb)}
    ${fila("comp", "IVA facturas de compra")}${fila("ncp", "− IVA NC de proveedores")}${tot("Crédito fiscal", x => x.cre)}
    ${fila("rem", "− Remanente mes anterior")}${tot("IVA a pagar (0 si queda remanente)", x => x.pagar)}${tot("Remanente para el mes siguiente", x => x.remSig)}
    ${fila("base", "Ventas netas (base PPM)")}<tr><td>PPM (tasa <input id="ppmT" class="inp num" style="width:70px;display:inline-block" value="${String(P().ppmTasa).replace(".", ",")}"> %)</td>${I.map(x => `<td class="r">${fm(x.ppm)}</td>`).join("")}</tr>
    ${fila("ret", "Retención de honorarios")}${fila("iun", "Impuesto único trabajadores")}${tot("Total F29 (egreso del día)", x => x.total, 1)}
    <tr><td>Fecha de pago</td>${I.map(x => `<td class="r"><input type="date" class="inp iva-f" data-mes="${x.mes}" value="${x.paga}" style="width:150px">${okF(x.o.fechaPago) ? ` <button class="btn lnk" data-ivarest="${x.mes}|fechaPago">restaurar</button>` : ""}</td>`).join("")}</tr>
    </tbody></table></div>
    <p class="muted" style="font-size:.78rem">Plazo: día ${P().f29Dia} del mes siguiente o el día hábil siguiente (lo calcula el script con la lista única de feriados)${I[0] ? "; " + dmy(I[0].venceOrig) + " → " + dlarga(I[0].paga) : ""}. Débito: ventas del mes × 19 % (${esc((I[0].I.debito || {}).fuente || "")}). Crédito: ${esc((I[0].I.credito || {}).fuente || "")}.${I.some(x => x.parcial) ? " El mes en curso se proyecta al mes completo por días hábiles (" + I.filter(x => x.parcial).map(x => "× " + x.k.toFixed(2).replace(".", ",")).join("") + ")." : ""} Remanente, PPM, retenciones e impuesto único: a mano (el remanente del mes en curso es el que deja el anterior).</p>
    <p class="nota">Confirmar con el contador: el plazo del 20 rige para contribuyentes con factura electrónica que declaran y pagan por internet, y las cifras son estimadas.</p>`;
}
function hCuadra() {
  const Q = cuadratura(C), f = (n, q) => `<tr><td colspan="2"><b>${n}</b></td></tr><tr><td>Total documentos (${q.n})</td><td class="r">${fm(q.tot)}</td></tr><tr><td>En el flujo (${dm(HOY)}–${dm(FIN)})</td><td class="r">${fm(q.en)}</td></tr><tr><td>Después del período</td><td class="r">${fm(q.fuera)}</td></tr><tr><td style="white-space:normal">Vencido no recuperable (supuesto) y NC sin compensar</td><td class="r">${fm(q.nr)}</td></tr>${q.fa ? `<tr><td>Ajuste aprendido (proyectado vs real)</td><td class="r">${fm(q.fa)}</td></tr>` : ""}<tr><td>Ajustes manuales de monto</td><td class="r">${fm(q.aj)}</td></tr><tr><td>Cubierto por cheques</td><td class="r">${fm(q.cq)}</td></tr><tr><td>Diferencia</td><td class="r ${Math.abs(q.dif) > 1 ? "d1" : "d0"}">${Math.abs(q.dif) > 1 ? fm(q.dif) : "$0 · cuadra"}</td></tr>`;
  const S = (DAT.cuadratura || {});
  return `<h3>Cuadratura <small>control de auditor</small></h3><div class="tw"><table class="cuad"><tbody>${f("Por cobrar (con IVA)", Q.cxc)}${f("Por pagar a " + esc(provsCalce().join(" y ")) + " (con IVA)", Q.cxp)}${FUERA.n ? `<tr><td colspan="2" class="muted" style="white-space:normal;font-size:.75rem">Nota: el calce solo considera ${esc(provsCalce().join(" y "))}; los demás proveedores no se consideran.</td></tr>` : ""}
    <tr><td colspan="2"><b>Script: paquete vs fuente</b></td></tr><tr><td>Por cobrar</td><td class="r ${S.porCobrar && Math.abs(S.porCobrar.diferencia) > 1 ? "d1" : "d0"}">${S.porCobrar ? "dif. " + fm(S.porCobrar.diferencia) : "—"}</td></tr><tr><td>Por pagar</td><td class="r ${S.porPagar && Math.abs(S.porPagar.diferencia) > 1 ? "d1" : "d0"}">${S.porPagar ? "dif. " + fm(S.porPagar.diferencia) : "—"}</td></tr></tbody></table></div>`;
}
const recTxt = m => m.rec === "una" ? dmy(m.fecha) : m.rec === "semanal" ? "cada " + DIASL[(m.dia || 1) % 7] : m.rec === "quincenal" ? "quincenal, días " + (m.dia || 1) + " y " + ((m.dia || 1) + 15) : "mensual, día " + m.dia + (m.regla === "ant" ? " (o hábil anterior)" : m.regla === "igual" ? "" : " (o hábil siguiente)");
function hManuales() {
  return `<h3>Movimientos manuales <small>sueldos, Previred, arriendo, créditos, honorarios, retiros</small></h3>
    <p class="para"><span class="tag falta">falta</span> Nada de esto viene en los datos: agrégalo aquí (puntual o recurrente).</p>
    <div class="tw"><table><thead><tr><th>Descripción</th><th>Beneficiario · medio</th><th>Tipo</th><th class="r">Monto</th><th>Cuándo</th><th></th></tr></thead><tbody>
    ${movsVivos().map(m => `<tr><td>${esc(m.desc)} ${m.sim ? '<span class="tag simt">simulado</span>' : '<span class="tag man">manual</span>'}${m.pend ? ' <span class="tag pend">pendiente</span>' : ""}</td><td>${m.dir < 0 ? esc(m.benef || "—") + " · " + esc(m.medio || "transferencia") : "—"}</td><td>${m.dir > 0 ? "ingreso" : "egreso"}</td><td class="r">${fm(m.monto)}</td><td>${recTxt(m)}${m.hasta ? " hasta " + dmy(m.hasta) : ""}</td><td><button class="btn sm" data-med="${esc(m.id)}">Editar</button> <button class="btn sm" data-mdel="${esc(m.id)}">Quitar</button></td></tr>`).join("") || '<tr><td colspan="6" class="muted">Sin movimientos manuales.</td></tr>'}
    </tbody></table></div>
    <details style="margin-top:8px" id="nmDet"><summary>Agregar movimiento</summary><div class="params" style="margin-top:8px">
      <label>Descripción *<input id="nmD" maxlength="120" placeholder="ej. Honorarios contador"></label>
      <label>Tipo<select id="nmT"><option value="-1">Egreso</option><option value="1">Ingreso</option></select></label>
      <label>Categoría<select id="nmC">${["Sueldos", "Previred", "Arriendo", "Crédito", "Honorarios", "Importación", "Retiro", "Otro egreso", "Otro ingreso"].map(c => `<option>${c}</option>`).join("")}</select></label>
      <label>Monto *<input id="nmM" inputmode="numeric"></label>
      <label>Proveedor o beneficiario * (egresos)<input id="nmB" list="ccDl" maxlength="120" placeholder="ej. Contador, SII, proveedor"></label>
      <label>Medio de pago<select id="nmP">${MEDIOS.map(m => `<option>${m}</option>`).join("")}</select></label>
      <label>Fecha (o desde)<input type="date" id="nmF" value="${add(HOY, 1)}" min="${HOY}"></label>
      <label>Repetición<select id="nmR"><option value="una">Una vez</option><option value="mensual">Mensual (mismo día)</option><option value="quincenal">Quincenal (día y día + 15)</option><option value="semanal">Semanal (mismo día de la semana)</option></select></label>
      <label>Hasta (opc.)<input type="date" id="nmH"></label>
      <label>Si cae en día no hábil<select id="nmG"><option value="sig">día hábil siguiente</option><option value="ant">día hábil anterior</option><option value="igual">mismo día</option></select></label>
    </div><button class="btn pri" style="margin-top:8px" data-cc="nmOk">Agregar${UI.modoSim ? " como simulación" : ""}</button></details>`;
}
function hAprendido() {
  const todas = Object.values(REG), ord = todas.sort((a, b) => (a.auto === b.auto ? 0 : a.auto ? 1 : -1) || (b.casos || 0) - (a.casos || 0)), rs = UI.verReglas ? ord : ord.slice(0, 12), bt = acierto();
  const est = e => ({ nueva: '<span class="tag apr">aprendido · sin revisar</span>', aceptada: '<span class="tag okt">aceptado</span>', editada: '<span class="tag man">corregido</span>', borrada: '<span class="tag ven">borrado</span>' }[e] || "");
  const mxv = Math.max(...bt.map(b => b.real), 1); void mxv;
  return `<h3>Lo que he aprendido <small>${todas.filter(r => r.estado !== "borrada").length} reglas · compartido</small></h3>
    <p class="para">Estadística simple: medianas del historial real (pagos de clientes y a proveedores del Libro Mayor), de las correcciones manuales, de los avisos descartados y de lo que se agrega a mano, con mínimo ${P().umbrales.minCasos} casos y sin casos atípicos. Solo cambia fechas y supuestos de la proyección, nunca datos contables.</p>
    ${rs.map(r => `<div class="apr-r" data-reg="${esc(r.id)}"><div>${esc(r.texto(r.valorEf))} ${r.auto ? est(r.estado) : r.activa ? '<span class="tag okt">aplicado</span>' : '<span class="tag wt">propuesta</span>'}</div><div class="y">${esc(r.tipo)} · origen: ${esc(r.origen)} · ${r.casos} casos</div>
      <div class="acciones" style="margin-top:4px">${r.auto ? (r.estado !== "aceptada" && r.estado !== "borrada" ? `<button class="btn sm ok" data-racc="${esc(r.id)}">Aceptar</button>` : "") + (r.estado !== "borrada" ? `<button class="btn sm" data-rcor="${esc(r.id)}">Corregir</button><button class="btn sm" data-rdel="${esc(r.id)}">Borrar</button>` : `<button class="btn sm" data-racc="${esc(r.id)}">Volver a usar</button>`) : r.activa ? `<button class="btn sm" data-rdel="${esc(r.id)}">Dejar de usar</button>` : `<button class="btn sm ok" data-rapl="${esc(r.id)}">Aplicar</button><button class="btn sm" data-rdel="${esc(r.id)}">No, gracias</button>`}</div></div>`).join("") || '<p class="muted">Aún nada (hacen falta al menos ' + P().umbrales.minCasos + ' casos).</p>'}
    ${ord.length > 12 ? `<button class="btn sm" data-cc="verReglas">${UI.verReglas ? "Ver menos" : "Ver las " + ord.length + " reglas"}</button>` : ""}
    <h4 style="margin-top:10px">Proyectado vs real (cobros por semana)</h4>
    ${bt.length ? `<div class="barras">${bt.map(b => `<div title="real ${fm(b.real)} · sin lo aprendido ${fm(b.p0)} · con lo aprendido ${fm(b.p1)}"><span style="display:flex;gap:2px;align-items:flex-end;height:64px;width:100%;justify-content:center"><i style="height:${64 * b.a0 / 100}px;background:#C7CED5"></i><i style="height:${64 * b.a1 / 100}px;background:var(--apr)"></i></span>${dm(b.w)}</div>`).join("")}</div>
    <div class="leyenda"><span><i style="display:inline-block;width:10px;height:10px;background:#C7CED5"></i> acierto sin lo aprendido: ${pct(sum(bt, b => b.a0) / bt.length)}</span><span><i style="display:inline-block;width:10px;height:10px;background:var(--apr)"></i> con lo aprendido: ${pct(sum(bt, b => b.a1) / bt.length)}</span></div>` : `<p class="muted" style="font-size:.8rem">Cada semana se guarda una foto de la proyección de cobros; al terminar la semana se compara con lo cobrado de verdad (Libro Mayor). Aparecerá desde la próxima semana.</p>`}
    <p class="muted" style="font-size:.75rem">Acierto = 1 − |proyectado − real| ÷ real, por semana.</p>`;
}
function hSupuestos() {
  const Pm = P(), U = Pm.umbrales, inp = (id, v, t) => `<label>${t}<input class="num sup-in" data-k="${id}" value="${v}" inputmode="decimal"></label>`;
  return `<h3>Supuestos y umbrales <small>todo editable · compartido · por confirmar con el contador</small></h3>
    <div class="params">${inp("recPct", Pm.recPct, "Recuperación de vencidos fuera de patrón (%)")}${inp("recDias", Pm.recDias, "…cobrados en (días)")}${inp("horizonte", H, "Horizonte (días)")}${inp("f29Dia", Pm.f29Dia, "Día del F29")}
      <label>Días de pago a proveedores<span style="display:flex;gap:6px;flex-wrap:wrap">${[1, 2, 3, 4, 5].map(d => `<label style="flex-direction:row;gap:3px;align-items:center"><input type="checkbox" class="dp-in" value="${d}" ${Pm.diasPago.includes(d) ? "checked" : ""}>${DIAS[d]}</label>`).join("")}</span></label></div>
    <h4 style="margin:10px 0 4px">Ventas y compras sin documento (si se incluyen)</h4>
    <div class="params">${inp("cfg.ventaDia", fmN(CFG("ventaDia")), "Venta diaria por facturar, con IVA")}${inp("cfg.plazoCob", CFG("plazoCob"), "…cobrada a (días)")}${inp("cfg.compraDia", fmN(CFG("compraDia")), "Compra diaria por recibir, con IVA")}${inp("cfg.plazoPag", CFG("plazoPag"), "…pagada a (días)")}</div>
    <h4 style="margin:10px 0 4px">Umbrales de avisos</h4>
    <div class="params">${inp("U.concCli", U.concCli, "Concentración cliente/semana (%)")}${inp("U.concDia", U.concDia, "Concentración pagos/día del mes (%)")}${inp("U.exced", fmN(U.exced), "Excedente sobre el mínimo ($)")}${inp("U.excedDias", U.excedDias, "…durante (días)")}${inp("U.ivaSube", U.ivaSube, "Alza del F29 (%)")}${inp("U.ciclo", U.ciclo, "Desfase cobro − pago (días)")}${inp("U.antic", U.antic, "Pago anticipado (días)")}${inp("U.descPP", U.descPP, "Descuento pronto pago (%)")}${inp("U.concChq", U.concChq, "Concentración cheques/girador (%)")}${inp("U.minCasos", U.minCasos, "Casos mínimos para aprender")}${inp("U.horas", U.horas, "Datos viejos (horas)")}</div>
    <p class="muted" style="font-size:.78rem">Cobro sugerido = vencimiento + atraso habitual del cliente (de sus pagos reales, sin atípicos; sin historial, la mediana de la cartera: ${ATR_DEF} días), al día hábil siguiente. Pago sugerido = último día de pago (${Pm.diasPago.map(x => DIASL[x]).join(" o ")}) antes del vencimiento, o el desfase habitual con ese proveedor; si ya venció, el próximo día de pago. Feriados de Chile según la lista única del proyecto. Quien usa este equipo: <b>${esc(porNombre() || "sin nombre")}</b> <button class="btn lnk" data-cc="cambiarPor">cambiar</button></p>`;
}
function hDialogo() { return `<dialog id="ccEd"><form method="dialog" class="in" id="ccEdForm">
  <h3 id="edT">Editar</h3><div id="edInfo" class="muted" style="font-size:.85rem;overflow-wrap:anywhere"></div><div class="sug" id="edSug"></div>
  <div class="fila"><label>Fecha<input type="date" id="edF" class="inp"></label><label>Monto (con IVA)<input id="edM" class="inp num" inputmode="numeric"></label></div>
  <div class="fila" id="edMedF"><label>Medio de pago<select id="edMed" class="inp">${MEDIOS.map(m => `<option>${m}</option>`).join("")}</select></label><label id="edCpL">Proveedor / beneficiario<input id="edCp" class="inp" maxlength="120"></label></div>
  <div class="acciones"><button class="btn pri" value="ok" id="edOk">Guardar</button><button class="btn" value="rest" id="edRest">Restaurar sugerido</button><button class="btn" value="x" id="edX">Cancelar</button></div>
</form></dialog>`; }
/* ================= eventos ================= */
let EDID = null;
function abrirEd(id) {
  const dlg = $("ccEd"); if (!dlg) return; $("edOk").disabled = false; $("edRest").disabled = false; $("edRest").hidden = false; $("edMedF").hidden = false; $("edCpL").hidden = true; $("edM").disabled = false; $("edF").disabled = false;
  if (id.startsWith("q:")) { const q = chequesVivos().find(z => z.id === id.slice(2)); if (!q) return; EDID = id;
    $("edT").textContent = "Cheque · " + (corto(q.cp) !== q.cp ? corto(q.cp) + " (" + q.cp + ")" : q.cp); $("edInfo").innerHTML = (q.dir > 0 ? "Recibido" : "Girado") + " · " + EST_Q[q.estado] + (q.banco ? " · " + esc(q.banco) : "") + (q.num ? " · n.º " + esc(q.num) : "");
    $("edSug").innerHTML = "Es un dato ingresado a mano: aquí se corrige la fecha, el monto, el medio o el beneficiario."; $("edRest").hidden = true; $("edCpL").hidden = false; $("edCp").value = q.cp;
    $("edMed").innerHTML = ["cheque a fecha", "cheque al día"].map(m => `<option ${m === (q.medio || "cheque a fecha") ? "selected" : ""}>${m}</option>`).join("");
    $("edF").value = q.fecha; $("edF").min = ""; $("edM").value = fmN(q.monto); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); return; }
  if (id.startsWith("m:")) { const mid = id.split(":")[1], m = movsVivos().find(z => z.id === mid); if (!m) return; EDID = "mov:" + mid;
    $("edT").textContent = "Movimiento · " + m.desc; $("edInfo").textContent = (m.dir > 0 ? "Ingreso" : "Egreso") + " · " + recTxt(m);
    $("edSug").innerHTML = m.rec === "una" ? "Movimiento puntual ingresado a mano." : "Es recurrente: el cambio de monto vale para todas sus repeticiones (la fecha se cambia en «Movimientos manuales»)."; $("edRest").hidden = true; $("edF").disabled = m.rec !== "una";
    $("edMedF").hidden = m.dir > 0; $("edCpL").hidden = m.dir > 0; $("edCp").value = m.benef || ""; $("edMed").innerHTML = MEDIOS.map(x => `<option ${x === (m.medio || "transferencia") ? "selected" : ""}>${x}</option>`).join("");
    $("edF").value = m.fecha || ""; $("edF").min = HOY; $("edM").value = fmN(m.monto); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); return; }
  const x = C.M.find(z => z.id === id); if (!x) return; EDID = id;
  if (x.k === "iva") { $("edT").textContent = "IVA F29 · " + mesTxt(x.mesIva); $("edInfo").textContent = x.t; $("edSug").innerHTML = "Fecha y montos del F29 se corrigen en el recuadro «IVA del día 20»."; $("edM").disabled = true; $("edMedF").hidden = true; $("edRest").hidden = true; $("edF").value = x.f; $("edF").min = HOY; $("edM").value = fmN(x.m); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); return; }
  $("edT").textContent = (x.dir > 0 ? "Cobro · " : "Pago · ") + x.cp + (x.rs && x.rs !== x.cp ? " (" + x.rs + ")" : "");
  $("edInfo").innerHTML = esc(x.doc) + (x.int ? " · n.º interno " + esc(x.int) : "") + (x.ven ? " · vence " + dmy(x.venEf || x.ven) : "") + (x.orig ? " · saldo del documento " + fm(x.orig) : "") + "<br>" + esc(x.t);
  $("edSug").innerHTML = (x.edit ? "" : '<b class="neg">Este documento no se puede corregir aquí (su identificador no lo acepta el script); avisa a Gerencia.</b><br>') + "Sugerido: <b>" + dlarga(x.sf) + "</b> · <b>" + fm(x.sm) + "</b>" + (x.r && REG[x.r] ? ' <span class="tag apr">aprendido</span> ' + esc(REG[x.r].texto(REG[x.r].valorEf)) : "") + (x.mf || x.mm ? ' · ahora <span class="tag man">manual</span>' : "");
  $("edMedF").hidden = x.dir > 0; $("edMed").innerHTML = MEDIOS.map(m => `<option ${m === medioDe(x) ? "selected" : ""}>${m}</option>`).join("");
  $("edF").value = x.f; $("edF").min = HOY; $("edM").value = fmN(x.m); $("edOk").disabled = !x.edit; $("edRest").disabled = !x.edit;
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
}
function cerrarEd(v) {
  if (!EDID) return; const id = EDID; EDID = null;
  if (id.startsWith("q:")) { const q = chequesVivos().find(z => z.id === id.slice(2)); if (q && v === "ok") { const cp = $("edCp").value.trim(); if (!cp) { toast("El proveedor o beneficiario es obligatorio"); return; } encolar("guardar", "cheque", q.id, { fecha: $("edF").value || q.fecha, monto: num($("edM").value) || q.monto, medio: $("edMed").value, cp }); render(); } return; }
  if (id.startsWith("mov:")) { const m = movsVivos().find(z => z.id === id.slice(4)); if (m && v === "ok") { const d = { monto: num($("edM").value) || m.monto }; if (m.rec === "una" && $("edF").value) d.fecha = $("edF").value < HOY ? HOY : $("edF").value; if (m.dir < 0) { const b = $("edCp").value.trim(); if (!b) { toast("El proveedor o beneficiario es obligatorio"); return; } d.benef = b; d.medio = $("edMed").value; } encolar("guardar", "movimiento", m.id, d); render(); } return; }
  const x = C.M.find(z => z.id === id); if (!x || x.k === "iva" || !x.edit) return;
  if (v === "ok") { let f = $("edF").value || x.sf; if (f < HOY) f = HOY; const m = num($("edM").value), md = x.dir < 0 ? $("edMed").value : null;
    guardarAjuste(x.id, { f, m, medio: md && md !== "transferencia" ? md : null }); render(); }
  else if (v === "rest") { const o = OBJ("ajuste")[x.id]; if (o && !o.eliminado) encolar("eliminar", "ajuste", x.id); render(); }
}
const porAviso = id => AV.find(a => a.id === id);
function guardarAviso(a, motivo) { const hasta = /^descartado/.test(motivo) ? add(HOY, 60) : add(HOY, 120); encolar("guardar", "aviso", sano(a.id), { hasta, motivo: (motivo + ": " + a.q).slice(0, 200) }); }
function nuevosCheques(filas) {
  const por = []; let err = 0, errCp = 0;
  filas.forEach(r => { const m = num(r.querySelector(".cq-m").value), f = r.querySelector(".cq-f").value, cp = r.querySelector(".cq-cp").value.trim(); if (!m && !cp) return; if (!cp) { errCp++; return; } if (!m || !f) { err++; return; }
    const n = Math.max(1, Math.min(24, +r.querySelector(".cq-rep").value || 1)), nu = r.querySelector(".cq-n").value.trim(), ab = [...r.querySelector(".cq-ab").selectedOptions].map(o => o.value).filter(Boolean), dir = +r.querySelector(".cq-dir").value;
    for (let k = 0; k < n; k++) por.push({ dir, estado: r.querySelector(".cq-e").value, fecha: add(f, 30 * k), monto: m, cp, banco: r.querySelector(".cq-b").value.trim() || null, num: nu ? (/^\d+$/.test(nu) ? String(+nu + k).padStart(nu.length, "0") : nu) : null, medio: r.querySelector(".cq-med").value, abona: ab.length ? ab : null, sim: UI.modoSim || null }); });
  return { por, err, errCp };
}
function clic(e) {
  if (!BOX || !e.target.closest || !e.target.closest("#calceApp")) return;
  const b = e.target.closest("button,[data-abrir]"); if (!b) return; const ds = b.dataset, cc = ds.cc;
  if (b.closest("dialog")) return;
  if (ds.ed) { abrirEd(ds.ed); return; }
  if (ds.qed) { abrirEd("q:" + ds.qed); return; }
  if (ds.med) { abrirEd("m:" + ds.med + ":x"); return; }
  if (ds.cqf) { UI.chqFiltro = ds.cqf; UI.chqCp = ""; render(); return; }
  if (ds.qdel) { if (confirm("¿Borrar este cheque del calce?")) { encolar("eliminar", "cheque", ds.qdel); render(); } return; }
  if (ds.qemit) { encolar("guardar", "cheque", ds.qemit, { estado: "cartera", fechaEmision: HOY, sim: null }); render(); toast("Cheque emitido: pasa a la cartera"); return; }
  if (ds.mdel) { encolar("eliminar", "movimiento", ds.mdel); render(); return; }
  if (ds.abrir) { UI.abierto = UI.abierto === ds.abrir ? null : ds.abrir; render(); return; }
  if (ds.spdel) { UI.split.rows.splice(+ds.spdel, 1); render(); return; }
  if (ds.ivarest) { const [m, k] = ds.ivarest.split("|"); encolar("guardar", "iva", m, { [k]: null }); render(); return; }
  if (ds.cfr) { const c = CONFL[+ds.cfr]; if (c) { CONFL.splice(+ds.cfr, 1); guardarCola(); if (c.op === "guardar" && c.tipo === "ajuste") { const x = C.M.find(z => z.id === c.id); if (x) encolar("guardar", "ajuste", c.id, Object.assign({}, c.datos, { sugFecha: x.sf, sugMonto: Math.round(x.sm) })); } else encolar(c.op, c.tipo, c.id, c.datos); render(); } return; }
  if (ds.cfx) { CONFL.splice(+ds.cfx, 1); guardarCola(); render(); return; }
  if (ds.avap) { const a = porAviso(ds.avap); if (!a || !a.acc) return; if (a.acc.sg) aplicarSug(a.acc.sg, a.tipo); if (a.acc.qset) encolar("guardar", "cheque", a.acc.qset.id, { fecha: a.acc.qset.fecha }); guardarAviso(a, a.acc.tarea ? "tomado" : "aplicado"); render(); toast(a.acc.tarea ? "Anotado" : "Aplicado: queda como ajuste manual"); return; }
  if (ds.avdes) { const a = porAviso(ds.avdes); if (a) { guardarAviso(a, "descartado"); render(); } return; }
  if (ds.racc) { guardarRegla(ds.racc, { estado: "aceptada", valorEf: REG[ds.racc] ? REG[ds.racc].valorEf : undefined }); render(); return; }
  if (ds.rdel) { guardarRegla(ds.rdel, { estado: "borrada" }); render(); return; }
  if (ds.rcor) { const r = REG[ds.rcor]; if (!r) return; const v = prompt("Nuevo valor para: " + r.texto(r.valorEf), r.valorEf); if (v == null || v === "" || isNaN(+String(v).replace(",", "."))) return; guardarRegla(ds.rcor, { estado: "editada", valorEf: Math.round(+String(v).replace(",", ".")) }); render(); return; }
  if (ds.rapl) { const r = REG[ds.rapl]; if (!r) return; if (r.aplicar) r.aplicar(r.valorEf); if (!r.sticky && r.id.indexOf("umbral:") !== 0) guardarRegla(ds.rapl, { estado: "aceptada", valorEf: r.valorEf }); render(); toast("Aplicado"); return; }
  if (!cc) return;
  if (cc === "recargar") { cargar(); return; }
  if (cc === "okErr") { ST.errGuardar = []; render(); return; }
  if (cc === "semA") { UI.sem--; UI.abierto = null; render(); return; }
  if (cc === "semS") { UI.sem++; UI.abierto = null; render(); return; }
  if (cc === "avTodos") { UI.verTodos = !UI.verTodos; render(); return; }
  if (cc === "verReglas") { UI.verReglas = !UI.verReglas; render(); return; }
  if (cc === "avRest") { vivos("aviso").filter(x => /^descartado/.test((x.d || {}).motivo || "")).forEach(x => encolar("eliminar", "aviso", x.id)); render(); return; }
  if (cc === "xls") { exportar(); return; }
  if (cc === "por" || cc === "cambiarPor") { if (cc === "cambiarPor") { const v = prompt("¿Quién usa este equipo? (queda en el registro de cambios)", porNombre()); if (v == null) return; const s = v.trim().slice(0, 60); if (s) lsS(LK.por, s); } else { const s = ($("ccPor").value || "").trim().slice(0, 60); if (!s) { toast("Escribe tu nombre"); return; } lsS(LK.por, s); } render(); enviar(); return; }
  if (cc === "restTodos") { if (!confirm("¿Volver todos los documentos a su fecha y monto sugeridos? (borra los ajustes manuales para todos)")) return; vivos("ajuste").forEach(o => encolar("eliminar", "ajuste", o.id)); vivos("iva").forEach(o => encolar("eliminar", "iva", o.id)); render(); return; }
  if (cc === "simOk") { chequesVivos().filter(q => q.sim).forEach(q => encolar("guardar", "cheque", q.id, { sim: null })); movsVivos().filter(m => m.sim).forEach(m => encolar("guardar", "movimiento", m.id, { sim: null })); UI.modoSim = false; render(); toast("Simulación confirmada: quedan como datos manuales"); return; }
  if (cc === "simNo") { chequesVivos().filter(q => q.sim).forEach(q => encolar("eliminar", "cheque", q.id)); movsVivos().filter(m => m.sim).forEach(m => encolar("eliminar", "movimiento", m.id)); UI.modoSim = false; render(); toast("Simulación descartada"); return; }
  if (cc === "altaQ" || cc === "altaP") { UI.alta = cc === "altaQ" ? "cheque" : "pago"; UI.altaF = ""; render(); const i = BOX.querySelector("#ccAlta input:not([type=date]), #ccAlta .cq-m"); if (i) { const a = $("ccAlta"); if (a && a.scrollIntoView) a.scrollIntoView({ block: "nearest" }); try { i.focus({ preventScroll: true }); } catch (e) {} } return; }
  if (cc === "altaNo") { UI.alta = null; UI.altaF = ""; render(); return; }
  if (cc === "altaOk" || cc === "altaOtro") { const r = $("altaQ"), { por, err, errCp } = nuevosCheques([r]);
    if (errCp || (!por.length && !err)) { toast("Falta el proveedor/beneficiario o cliente: es obligatorio"); return; } if (err) { toast("Falta la fecha o el monto"); return; }
    por.forEach(d => { Object.keys(d).forEach(k => { if (d[k] == null) delete d[k]; }); encolar("guardar", "cheque", uid("q"), d); });
    if (cc === "altaOtro") { UI.altaF = por[0].fecha; UI.altaDir = por[0].dir; } else { UI.alta = null; UI.altaF = ""; }
    render(); toast(por.length + " cheque(s) agregado(s)" + (UI.modoSim ? " como simulación" : "") + (cc === "altaOtro" ? ": ingresa el siguiente del " + dm(por[0].fecha) : "")); if (cc === "altaOtro") { const m = BOX.querySelector("#altaQ .cq-m"); if (m) try { m.focus({ preventScroll: true }); } catch (e) {} } return; }
  if (cc === "qaOk") { const dir = +$("qaT").value, m = num($("qaM").value), f = $("qaF").value, benef = $("qaB").value.trim(), rec = $("qaR").value, hasta = $("qaH").value;
    if (!m || !f) { toast("Falta la fecha o el monto"); return; } if (dir < 0 && !benef) { toast("Indica el proveedor o beneficiario del pago (obligatorio)"); return; }
    const d = $("qaD").value.trim() || (dir < 0 ? "Pago a " + benef : "Ingreso" + (benef ? " de " + benef : "")), cat = $("qaC").value;
    const o = { desc: d.slice(0, 120), cat: dir > 0 && cat === "Otro egreso" ? "Otro ingreso" : cat, dir, monto: m, rec, fecha: f, regla: $("qaG").value }; if (rec === "mensual" || rec === "quincenal") o.dia = Math.min(rec === "quincenal" ? 16 : 31, +f.slice(8)); if (rec === "semanal") o.dia = dow(f) || 7;
    if (dir < 0) { o.benef = benef; o.medio = $("qaP").value; } if (hasta) o.hasta = hasta; if (UI.modoSim) o.sim = true;
    encolar("guardar", "movimiento", uid("m"), o); UI.alta = null; render(); toast("Guardado" + (UI.modoSim ? " como simulación" : " (manual)")); return; }
  if (cc === "verAlertas") { UI.mas = true; render(); const r = $("ccRiesgos"); if (r && r.scrollIntoView) r.scrollIntoView({ block: "start" }); return; }
  if (cc === "provsOk" || cc === "provsDef") { const L = cc === "provsDef" ? [] : [...new Set(String($("ccProvs").value || "").split(/[,;|\n]/).map(x => x.trim().replace(/\s+/g, " ")).filter(x => normP(x).length >= 3))];
    if (cc === "provsOk" && !L.length) { toast("Escribe al menos un proveedor (3 letras o más)"); return; }
    setProvs(L.length && L.join("|") !== PROV_DEF.join("|") ? L : PROV_DEF.slice()); UI.mas = true; render(); toast("Proveedores del calce: " + provsCalce().join(", ")); return; }
  if (cc === "cqMas") { leerFilas(); UI.filasChq++; UI.chqAbierto = true; render(); restaurarFilas(); return; }
  if (cc === "cqOk") { const { por, err, errCp } = nuevosCheques([...BOX.querySelectorAll("#ccCheques .chrow[data-fila]")]);
    if (errCp) { toast("Falta el proveedor/beneficiario o cliente en " + errCp + " fila(s): es obligatorio"); return; } if (err) { toast("Falta fecha o monto en " + err + " fila(s)"); return; } if (!por.length) { toast("No hay cheques para agregar"); return; }
    por.forEach(d => { Object.keys(d).forEach(k => { if (d[k] == null) delete d[k]; }); encolar("guardar", "cheque", uid("q"), d); }); UI.filasChq = 1; UI.chqAbierto = false; FILAS = null; render(); toast(por.length + " cheque(s) agregados" + (UI.modoSim ? " como simulación" : "")); return; }
  if (cc === "spPre") { const SP = UI.split, p2 = CXP.find(z => z.id === SP.fid), n = Math.max(1, Math.min(12, +$("spN").value || 1)), cada = Math.max(1, +$("spC").value || 30), d0 = $("spD").value || HOY;
    const ya = p2 ? sum(chequesVivos().filter(q => q.estado !== "protestado" && (q.abona || []).includes(p2.id)), q => q.monto) : 0, tot = p2 ? p2.monto - ya : 0, cuota = Math.round(tot / n);
    SP.rows = [...Array(n)].map((_, k) => ({ f: add(d0, cada * k), m: p2 ? (k === n - 1 ? tot - cuota * (n - 1) : cuota) : 0 })); SP.abierto = true; render(); return; }
  if (cc === "spAdd") { UI.split.rows.push({ f: add(HOY, 30), m: 0 }); UI.split.abierto = true; render(); return; }
  if (cc === "spOk") { const SP = UI.split, p2 = CXP.find(z => z.id === SP.fid), prov = p2 ? p2.rs || p2.prov : (($("spP") || {}).value || SP.prov || "").trim(), rows = SP.rows.filter(r => r.f && r.m > 0);
    if (!rows.length) { toast("Agrega al menos un cheque con fecha y monto"); return; } if (!prov) { toast("Indica el proveedor o beneficiario (obligatorio)"); return; }
    const banco = ($("spB").value || "").trim(), medio = $("spMed").value;
    rows.forEach(r => { const d = { dir: -1, estado: "por_emitir", fecha: r.f, monto: r.m, cp: prov, medio }; if (banco) d.banco = banco; if (p2) d.abona = [p2.id]; if (UI.modoSim) d.sim = true; encolar("guardar", "cheque", uid("q"), d); });
    UI.chqFiltro = "pe"; UI.split = { fid: "", prov: "", rows: [], abierto: false, banco: "" }; render(); toast(rows.length + " cheque(s) por emitir creados" + (p2 ? " para la factura " + p2.num : " sin factura asociada")); return; }
  if (cc === "nmOk") { const d = $("nmD").value.trim(), m = num($("nmM").value), f = $("nmF").value, rec = $("nmR").value, dir = +$("nmT").value, benef = $("nmB").value.trim(), hasta = $("nmH").value;
    if (!d || !m || !f) { toast("Falta descripción, monto o fecha"); return; } if (dir < 0 && !benef) { toast("Indica el proveedor o beneficiario del pago (obligatorio)"); return; }
    const o = { desc: d, cat: $("nmC").value, dir, monto: m, rec, fecha: f, regla: $("nmG").value }; if (rec === "mensual" || rec === "quincenal") o.dia = Math.min(rec === "quincenal" ? 16 : 31, +f.slice(8)); if (rec === "semanal") o.dia = dow(f) || 7;
    if (dir < 0) { o.benef = benef; o.medio = $("nmP").value; } if (hasta) o.hasta = hasta; if (UI.modoSim) o.sim = true;
    encolar("guardar", "movimiento", uid("m"), o); render(); toast("Movimiento agregado" + (UI.modoSim ? " como simulación" : " (manual)")); return; }
}
let FILAS = null;
function leerFilas() { FILAS = [...BOX.querySelectorAll("#ccCheques .chrow[data-fila]")].map(r => [...r.querySelectorAll("input,select")].map(i => i.multiple ? [...i.selectedOptions].map(o => o.value) : i.value)); }
function restaurarFilas() { if (!FILAS) return; const rows = [...BOX.querySelectorAll("#ccCheques .chrow[data-fila]")]; FILAS.forEach((vals, i) => { const r = rows[i]; if (!r) return; const els = [...r.querySelectorAll("input,select")]; els.forEach((el, j) => { if (el.classList.contains("cq-ab")) return; el.value = vals[j]; }); actAbona(r); const ab = r.querySelector(".cq-ab"); [...ab.options].forEach(o => { o.selected = (vals[els.indexOf(ab)] || []).includes(o.value); }); });
  const last = rows[rows.length - 1], prev = rows[rows.length - 2]; if (last && prev && !FILAS[rows.length - 1]) { last.querySelector(".cq-dir").value = prev.querySelector(".cq-dir").value; last.querySelector(".cq-f").value = prev.querySelector(".cq-f").value; last.querySelector(".cq-e").value = prev.querySelector(".cq-e").value; last.querySelector(".cq-med").value = prev.querySelector(".cq-med").value; } }
function actAbona(r) { const cp = r.querySelector(".cq-cp").value, dir = +r.querySelector(".cq-dir").value, o = docsDe(cp, dir); if (r.id === "altaQ") r.querySelector(".cq-cp").setAttribute("list", dir > 0 ? "ccDlC" : "ccDlP"); r.querySelector(".cq-ab").innerHTML = o.length ? o.map(([id, t]) => `<option value="${esc(id)}">${esc(t)}</option>`).join("") : '<option value="" disabled>sin documentos de ese nombre</option>'; }
function cambio(e) {
  const t = e.target; if (!t.closest || !t.closest("#calceApp")) return; if (t.closest("dialog")) return;
  if (t.classList.contains("cq-cp") || t.classList.contains("cq-dir")) { actAbona(t.closest(".chrow")); return; }
  if (t.closest(".chrow[data-fila]")) return;
  if (t.id === "ccSaldo") { const v = String(t.value).trim(); setParam({ saldoIni: v === "" ? null : num(v), saldoIniFecha: P().saldoIniFecha || add(HOY, -1) }); render(); }
  else if (t.id === "ccSaldoF") { setParam({ saldoIniFecha: t.value || null }); render(); }
  else if (t.id === "ccMin") { setParam({ saldoMin: Math.max(0, num(t.value)) }); render(); }
  else if (t.id === "ccEst") { setCfg("est", +t.value); render(); }
  else if (t.id === "cqCp") { UI.chqCp = t.value; render(); }
  else if (t.id === "spF") { UI.split.fid = t.value; UI.split.abierto = true; render(); }
  else if (t.id === "spP") { UI.split.prov = t.value; }
  else if (t.id === "spB") { UI.split.banco = t.value; }
  else if (t.id === "spMed") { UI.split.medio = t.value; }
  else if (t.classList.contains("sp-f")) { UI.split.rows[+t.dataset.i].f = t.value; render(); }
  else if (t.classList.contains("sp-m")) { UI.split.rows[+t.dataset.i].m = num(t.value); render(); }
  else if (t.id === "ccModoSim" || t.id === "ccModoSim2") { UI.modoSim = t.checked; render(); }
  else if (t.id === "ccDisp") { setParam({ chequeDisp: Math.max(0, Math.min(10, Math.round(numD(t.value)))) }); render(); }
  else if (t.id === "ccProt") { setCfg("protesto", Math.max(0, Math.min(100, numD(t.value)))); render(); }
  else if (t.dataset.qest) { encolar("guardar", "cheque", t.dataset.qest, { estado: t.value }); render(); }
  else if (t.id === "ppmT") { setParam({ ppmTasa: Math.max(0, Math.min(10, numD(t.value))) }); render(); }
  else if (t.classList.contains("iva-in")) { const m = t.dataset.mes, k = t.dataset.k, v = Math.max(0, num(t.value)), s = ivaSug(m); encolar("guardar", "iva", m, { [k]: s && v === s.s[k] ? null : v }); render(); }
  else if (t.classList.contains("iva-f")) { const m = t.dataset.mes, I = ivaCalc(m); encolar("guardar", "iva", m, { fechaPago: t.value && I && t.value !== I.I.fechaPago ? t.value : null }); render(); }
  else if (t.classList.contains("dp-in")) { const ds = [...BOX.querySelectorAll(".dp-in")].filter(x => x.checked).map(x => +x.value); if (!ds.length) { toast("Elige al menos un día de pago"); render(); return; } setParam({ diasPago: ds }); render(); }
  else if (t.classList.contains("sup-in")) { const k = t.dataset.k, v = numD(t.value);
    if (k.startsWith("U.")) setParam({ umbrales: { [k.slice(2)]: Math.max(0, v) } });
    else if (k.startsWith("cfg.")) setCfg(k.slice(4), Math.max(0, v));
    else if (k === "recPct") setParam({ recPct: Math.max(0, Math.min(100, v)) });
    else if (k === "recDias") setParam({ recDias: Math.max(0, Math.min(365, Math.round(v))) });
    else if (k === "horizonte") setParam({ horizonte: Math.max(7, Math.min(120, Math.round(v))) });
    else if (k === "f29Dia") setParam({ f29Dia: Math.max(1, Math.min(28, Math.round(v))) });
    render(); }
}
function enganchar() { const d = $("ccEd"); if (d && !d.dataset.ok) { d.dataset.ok = "1"; d.addEventListener("close", () => { cerrarEd(d.returnValue); if (PEND_R) render(); }); } }
document.addEventListener("click", clic); document.addEventListener("change", cambio);
/* Aviso de fecha en fin de semana: no se impide; se ofrece el hábil siguiente o el anterior. */
function selDe(t) { if (t.id) return "#" + window.CSS.escape(t.id); const c = [...t.classList].map(k => "." + window.CSS.escape(k)).join(""), d = Object.keys(t.dataset).map(k => `[data-${k.replace(/[A-Z]/g, m => "-" + m.toLowerCase())}="${window.CSS.escape(t.dataset[k])}"]`).join(""); return 'input[type="date"]' + c + d; }
function avisoFinde(e) {
  const t = e.target; if (!t || t.type !== "date" || !t.closest || !t.closest("#calceApp, #ccEd")) return;
  const v = t.value, old = document.getElementById("ccFinde"); if (old) old.remove(); if (!finde(v)) return;
  const sg = sigH(v), an = antH(v), sel = selDe(t), w = document.createElement("div"); w.id = "ccFinde"; w.setAttribute("role", "alert");
  w.style.cssText = "position:fixed;left:8px;right:8px;bottom:12px;z-index:99999;max-width:520px;margin:0 auto;background:#FFF1DC;color:#5A3A00;border:1px solid #E3A548;border-radius:12px;padding:10px 12px;box-shadow:0 6px 20px rgba(0,0,0,.18);font-size:.86rem";
  w.innerHTML = `<b>${DIASL[dow(v)]} ${dmy(v)} no es día hábil.</b> Si la dejas, se contará el ${DIASL[dow(sg)]} ${dmy(sg)} con la marca «fecha original». <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px"><button type="button" class="btn" data-fs="${sg}">Usar ${DIAS[dow(sg)].toLowerCase()} ${dm(sg)}</button><button type="button" class="btn" data-fs="${an}">Usar ${DIAS[dow(an)].toLowerCase()} ${dm(an)}</button><button type="button" class="btn lnk" data-fs="">Dejarla así</button></div>`;
  w.addEventListener("click", ev => { const b = ev.target.closest("[data-fs]"); if (!b) return; ev.stopPropagation(); w.remove(); const f = b.dataset.fs; if (!f) return;
    const i = document.querySelector(sel); if (i) { i.value = f; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); } });
  (document.getElementById("ccEd") && document.getElementById("ccEd").open ? document.getElementById("ccEd") : document.body).appendChild(w);
}
document.addEventListener("change", avisoFinde);
window.addEventListener("online", () => { ST.red = false; enviar(); });
/* ================= Excel (.xlsx, librería que la app ya trae) ================= */
function hojaCalendario() {
  const A = [["Calendario semanal de LUNES A VIERNES (formato planilla de administración) · montos con IVA · Estado: real / manual / simulado / estimado / por emitir · lo de sábado o domingo va el día hábil siguiente con su fecha original"]];
  for (let w = lunes(HOY); w <= FIN; w = add(w, 7)) { const ds = [...Array(5)].map((_, i) => add(w, i)), D = ds.map(f => C.days.find(z => z.f === f));
    A.push([]); A.push(ds.flatMap(f => [DIAS[dow(f)] + " " + dmy(f) + (FER.has(f) ? " (FERIADO)" : ""), ""])); A.push(D.flatMap(d => ["VENTA CRÉDITO C/IVA", d ? d.cob + d.estc : ""])); A.push(D.flatMap(d => ["CHEQUES RECIBIDOS", d ? d.chq : ""]));
    const L2 = D.map(d => d ? d.movs.filter(x => x.dir < 0).sort((a, b) => b.m - a.m).map(x => [(x.k === "pago" ? x.cp.toUpperCase() + " " + x.doc.replace("Factura ", "") + (x.int ? " (" + x.int + ")" : "") : x.chq ? x.doc.toUpperCase() : x.cp) + " [" + estadoMv(x).toUpperCase() + "]" + (x.fOrig ? " (fecha original " + dmy(x.fOrig) + ")" : ""), x.m]) : []);
    const n = Math.max(0, ...L2.map(l => l.length)); for (let i = 0; i < n; i++) A.push(L2.flatMap(l => l[i] || ["", ""]));
    A.push(D.flatMap(d => ["TOTAL", d ? d.pag + d.obl + d.estp + d.chqp : ""])); A.push(D.flatMap(d => ["SALDO", d ? d.fin : ""])); }
  return A;
}
function exportar() {
  const X = window.XLSX; if (!X || !X.utils) { toast("No se pudo cargar el generador de Excel."); return; }
  const wb = X.utils.book_new(), Pm = P();
  const hoja = (A, n, w) => { const ws = X.utils.aoa_to_sheet(A); ws["!cols"] = (w || []).map(x => ({ wch: x })); X.utils.book_append_sheet(wb, ws, n.slice(0, 31)); };
  const cab = [["HWF · Calce de caja"], ["Corte " + dmy(HOY) + " · saldo inicial " + (typeof Pm.saldoIni === "number" ? fm(Pm.saldoIni) + " (manual)" : "SIN DATO") + " · mínimo " + fm(Pm.saldoMin) + " · exportado por " + (porNombre() || "—")], ["ATENCIÓN: el calce no está completo (ver hoja «Datos y faltantes»)."], []];
  hoja(cab.concat(hojaCalendario()), "Calendario semanal", Array(14).fill(18));
  const fl = [["Día", "Feriado", "Fecha", "Saldo inicial", "Cobros", "Cheques (neto)", "Otros ingresos", "Pagos proveedores", "IVA y obligaciones", "Estimado neto", "Saldo final", "Alerta"]];
  C.days.forEach(d => fl.push([DIAS[dow(d.f)], d.fer ? "feriado" : "", dmy(d.f), d.ini, d.cob, d.chq - d.chqp, d.ing, d.pag, d.obl, d.estc - d.estp, d.fin, d.fin < 0 ? "NEGATIVO" : d.fin < Pm.saldoMin ? "BAJO MÍNIMO" : ""]));
  hoja(fl, "Flujo diario", [6, 9, 11, 14, 14, 14, 14, 14, 14, 14, 14, 12]);
  const mv = [["Fecha", "Fecha original", "Tipo", "Contraparte", "Documento", "N.º interno", "Vencimiento", "Monto", "Entrada/Salida", "Origen fecha", "Fecha sugerida", "Origen monto", "Monto sugerido", "Supuesto", "Estado", "Proveedor / beneficiario", "Razón social", "Medio de pago"]];
  C.M.filter(x => x.f <= FIN).sort((a, b) => a.f < b.f ? -1 : 1).forEach(x => mv.push([dmy(x.f), dmy(x.fOrig || x.f), { cobro: "Cobro", pago: "Pago proveedor", cheque: "Cheque recibido", chequep: "Cheque girado", iva: "IVA F29", oblig: "Obligación", ingreso: "Ingreso", estc: "Cobro estimado", estp: "Pago estimado" }[x.k], x.cp, x.doc, x.int || "", x.ven ? dmy(x.venEf || x.ven) : "", x.m, x.dir > 0 ? "Entrada" : "Salida", x.estim ? "ESTIMADO" : x.mf ? "MANUAL" : x.r ? "APRENDIDO" : x.man ? "MANUAL (movimiento)" : "sugerido", dmy(x.sf), x.mm ? "MANUAL" : "sugerido", x.sm, x.t || "", estadoMv(x), x.dir < 0 ? x.benef || x.cp : x.cp, x.rs || "", x.dir < 0 ? medioDe(x) : x.chq ? "cheque" : ""]));
  hoja(mv, "Movimientos", [11, 11, 14, 26, 22, 10, 11, 13, 9, 18, 11, 10, 13, 40, 10, 24, 30, 14]);
  const cq = [["Fecha del cheque", "Entra al flujo", "Tipo", "Proveedor / beneficiario (girados) · cliente girador (recibidos)", "Medio", "Banco", "N.º", "Monto", "Abona a", "Estado", "Estado del dato"]];
  chequesVivos().sort((a, b) => a.fecha < b.fecha ? -1 : 1).forEach(q => { const x = C.M.find(z => z.id === "q:" + q.id); cq.push([dmy(q.fecha), x ? dmy(x.f) : "", q.dir > 0 ? "recibido" : "girado", q.cp, q.medio || "cheque a fecha", q.banco || "", q.num || "", q.dir * q.monto, (q.abona || []).map(id => { const d = CXC.find(z => z.id === id) || CXP.find(z => z.id === id); return d ? "F " + d.num : ""; }).join(", "), EST_Q[q.estado], q.sim ? "simulado" : q.estado === "por_emitir" ? "por emitir" : "manual"]); });
  cq.push([]); cq.push(["Disponibilidad de fondos (días hábiles)", Pm.chequeDisp]); cq.push(["Protesto supuesto %", CFG("protesto")]);
  hoja(cq, "Cheques", [14, 13, 10, 30, 14, 16, 10, 13, 20, 18, 12]);
  const ma = [["Descripción", "Tipo", "Categoría", "Beneficiario", "Medio", "Monto", "Repetición", "Desde", "Hasta", "Estado"]]; movsVivos().forEach(m => ma.push([m.desc, m.dir > 0 ? "ingreso" : "egreso", m.cat || "", m.benef || "", m.medio || "", m.monto, recTxt(m), m.fecha ? dmy(m.fecha) : "", m.hasta ? dmy(m.hasta) : "", m.sim ? "simulado" : "manual"]));
  hoja(ma, "Movimientos manuales", [30, 9, 14, 24, 14, 13, 30, 11, 11, 10]);
  const I = ivaMeses().map(ivaCalc).filter(Boolean), iv = [["Concepto"].concat(I.flatMap(x => [mesTxt(x.mes) + (x.parcial ? " (en curso)" : ""), "Origen"]))];
  IVA_CAMPOS.forEach(([k, n]) => iv.push([n].concat(I.flatMap(x => [x.v[k], typeof x.o[k] === "number" ? "MANUAL" : k === "rem" || k === "ret" || k === "iun" ? "a mano (0 si no se ingresa)" : "ESTIMADO (script)"]))));
  [["Débito fiscal", "deb"], ["Crédito fiscal", "cre"], ["IVA a pagar", "pagar"], ["Remanente siguiente", "remSig"], ["PPM", "ppm"], ["TOTAL F29", "total"]].forEach(([n, k]) => iv.push([n].concat(I.flatMap(x => [x[k], ""]))));
  iv.push(["Fecha de pago"].concat(I.flatMap(x => [dmy(x.paga), ""]))); iv.push([]); iv.push(["Confirmar con el contador: el plazo del 20 rige para contribuyentes con factura electrónica que declaran y pagan por internet; cifras estimadas."]);
  hoja(iv, "IVA F29", [42, 14, 22, 16, 22]);
  const Q = cuadratura(C), cu = [["Control", "Por cobrar", "Por pagar"], ["Total documentos", Q.cxc.tot, Q.cxp.tot], ["En el flujo", Q.cxc.en, Q.cxp.en], ["Después del período", Q.cxc.fuera, Q.cxp.fuera], ["Vencido no recuperable (supuesto) y NC sin compensar", Q.cxc.nr, Q.cxp.nr], ["Ajuste aprendido", Q.cxc.fa, Q.cxp.fa], ["Ajustes manuales de monto", Q.cxc.aj, Q.cxp.aj], ["Cubierto por cheques", Q.cxc.cq, Q.cxp.cq], ["Diferencia", Q.cxc.dif, Q.cxp.dif]];
  const S = DAT.cuadratura || {}; cu.push([]); cu.push(["Script: paquete", (S.porCobrar || {}).paquete, (S.porPagar || {}).paquete]); cu.push(["Script: fuente", (S.porCobrar || {}).fuente, (S.porPagar || {}).fuente]); cu.push(["Script: diferencia", (S.porCobrar || {}).diferencia, (S.porPagar || {}).diferencia]);
  cu.push([], ["Proveedores que entran al calce: " + provsCalce().join(", ")]);
  hoja(cu, "Cuadratura", [46, 16, 16]);
  const ro = [["Tipo", "Qué pasa", "Monto", "Día", "Por qué (regla y datos)", "Acción sugerida", "Estado"]]; AV.forEach(a => ro.push([a.clase === "o" ? "Oportunidad" : a.clase === "d" ? "Datos" : "Riesgo", a.q, a.monto, dmy(a.dia), a.por, a.acc ? a.acc.txt : "", a.hecho ? "aplicado" : "pendiente"]));
  vivos("aviso").filter(x => /^descartado/.test((x.d || {}).motivo || "")).forEach(x => ro.push(["(descartado)", x.d.motivo, "", x.d.hasta ? "hasta " + dmy(x.d.hasta) : "", "", "", "descartado"])); hoja(ro, "Riesgos y oportunidades", [12, 60, 13, 11, 70, 60, 10]);
  const ap = [["Regla aprendida", "Tipo", "Origen", "Casos", "Valor", "Antes", "Estado"]]; Object.values(REG).forEach(r => ap.push([r.texto(r.valorEf), r.tipo, r.origen, r.casos, r.valorEf, r.antes == null ? "" : r.antes, r.auto ? r.estado : r.activa ? "aplicada" : "propuesta"]));
  ap.push([]); ap.push(["Semana", "Cobrado real", "Proyección sin lo aprendido", "Acierto %", "Proyección con lo aprendido", "Acierto %"]); acierto().forEach(b => ap.push([dmy(b.w), b.real, b.p0, Math.round(b.a0), b.p1, Math.round(b.a1)]));
  hoja(ap, "Aprendizaje", [70, 22, 40, 8, 10, 10, 12]);
  const su = [["Supuesto", "Valor"], ["Saldo inicial (manual)", typeof Pm.saldoIni === "number" ? Pm.saldoIni : "SIN DATO"], ["Fecha del saldo inicial", Pm.saldoIniFecha ? dmy(Pm.saldoIniFecha) : ""], ["Saldo mínimo", Pm.saldoMin], ["Recuperación de vencidos fuera de patrón %", Pm.recPct], ["Días para cobrar lo recuperable", Pm.recDias], ["Atraso supuesto sin historial (días)", ATR_DEF], ["Incluye estimados sin documento", CFG("est") ? "sí" : "no"], ["Venta diaria por facturar con IVA", CFG("ventaDia")], ["Plazo de cobro estimado", CFG("plazoCob")], ["Compra diaria por recibir con IVA", CFG("compraDia")], ["Plazo de pago estimado", CFG("plazoPag")], ["PPM %", Pm.ppmTasa], ["Días de pago a proveedores", Pm.diasPago.map(x => DIASL[x]).join(", ")], ["Cheque recibido disponible (días hábiles)", Pm.chequeDisp], ["Día del F29", Pm.f29Dia], ["Horizonte (días)", H]];
  hoja(su, "Supuestos", [44, 18]);
  const a = DAT.actualizado || {}, df = [["Fuente", "Fecha / estado"], ["Por cobrar (hoja Cobranza) — REAL", a.cobrar || ""], ["Por pagar (Libro Mayor) — REAL, incompleto", (a.pagar || "") + (a.pagarFuente ? " · " + a.pagarFuente : "")], ["Ventas (IVA débito) — ESTIMADO", a.ventas || ""], ["Libro Mayor (IVA crédito) — ESTIMADO", a.contable || ""], ["Calculado", a.generado || ""], [], ["NO VIENE EN LOS DATOS (FALTA)"]];
  (DAT.faltantes || []).forEach(t => df.push([t])); hoja(df, "Datos y faltantes", [70, 40]);
  X.writeFile(wb, "calce_caja_" + HOY + ".xlsx");
}
/* ================= entrada pública ================= */
let RELOJ = null;
function pintar(box) {
  BOX = box; render();
  const viejo = !ST.ultimaLectura || Date.now() - ST.ultimaLectura > 5 * 60 * 1000; if (viejo) cargar(); else if (COLA.length) enviar();
  clearInterval(RELOJ); RELOJ = setInterval(() => { if (!BOX || !document.body.contains(BOX) || !BOX.querySelector("#calceApp")) { clearInterval(RELOJ); return; } if (!document.hidden && !$("ccEd")?.open) { if (COLA.length) enviar(); else leer(false); } }, 60000);
  setTimeout(() => { try { if (DAT && C) fotoSemanal(); } catch (e) {} }, 1500);
}
window.hwfCalce = { pintar, render, cargar, enviar, leer, calc: o => calc(null, o), exportar, abrirEd, cerrarEd,
  get estado() { return { DAT, LEER, COLA, CONFL, ST, UI, C, AV, REG, HOY, FIN, H, P: P() }; }, OBJ, P, ivaCalc, cuadratura: () => cuadratura(C), sugCxc, sugCxp, atrCli, fotoSemanal, acierto };
})();
