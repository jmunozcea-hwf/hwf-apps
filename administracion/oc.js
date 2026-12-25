/* HWF · Órdenes de compra (OC), etapas 2 y 3: la pantalla (diseño aprobado por Gerencia 18-12-2026: docs/oc_diseno.md, muestra docs/muestras_oc/).
   Un solo código para HWF Gerencia, HWF Logística y HWF Administración: web/patch_oc.py lo publica como oc.js en admin/, logistica/ y administracion/
   (idéntico), se carga al abrir el menú «Órdenes de compra» y queda precacheado por el service worker de cada app. El estado vive en el servidor
   (ocLeer / ocGuardar, script 2026-12-18.1): lo que guarda una app lo ven las otras dos.
   Alcance de esta etapa: lista (abiertas arriba, filtro por proveedor y estado), crear y editar borrador (productos del proveedor con el sugerido
   de ocDatos, editable), fecha prometida, totales neto + IVA 19 %, marcar como enviada, cerrar con faltante, anular y reabrir con motivo, quién creó
   y quién cambió, historial y Excel.
   ETAPA 3 (19-12-2026): botón «Enviar por correo» (acción ocEnviar del script: PDF + Excel al proveedor, con confirmación previa, opId idempotente,
   cola local sin conexión que no duplica envíos y reconsulta del estado antes de reintentar) y botón WhatsApp (abre wa.me con el texto de la orden,
   solo si el proveedor tiene WhatsApp en su ficha). El cruce con el Mayor y los indicadores se ven en «Cruce con el Mayor» (etapa 4c, solo lectura).
   ETAPA 3b (19-12-2026): editor «Contactos del proveedor» (correo(s) y WhatsApp de TODOS los proveedores, ocGuardar tipo «proveedor»): lista con buscador, valida formato,
   varios correos, quién y cuándo los cambió; se abre desde la lista, el editor de la orden, el detalle de la orden y la confirmación de «Enviar» (atajo «Agregar correo del proveedor»).
   Misma cola con opId, versión por ficha y conflictos visibles que las órdenes. Los contactos viven solo en el servidor: nunca van en este código.
   ETAPA 3c (19-12-2026): filtro por MARCA en «Nueva orden», sección Productos: selector con las marcas del proveedor elegido (campo `marca` de ocDatos = la categoría Defontana sin el
   sufijo del proveedor, misma regla hProv_ de las otras pantallas), «Todas» por defecto; solo oculta filas (lo ya cargado se conserva y se guarda completo), cuenta «N productos»,
   y acota la búsqueda de productos y «Cargar lo sugerido». Igual en Gerencia y Logística.
   ETAPA 3d (19-12-2026): totalizado de lo comprado SIEMPRE visible arriba del editor (sticky al desplazar): líneas con cantidad, unidades, neto, IVA, total y cuántas líneas faltan de precio
   pactado; se actualiza en vivo y usa el mismo totales() del guardado; suma TODA la orden (el filtro de marca no lo cambia).
   Guardado por operaciones con opId (idempotente) y versión por objeto; cola local sin conexión; conflictos visibles.
   Sin URL del script, sin clave y sin datos embebidos: todo llega en tiempo de ejecución con la conexión de la app. */
(function () {
"use strict";
if (window.hwfOc) return;
/* ================= utilidades ================= */
const FER = new Set(["2026-01-01","2026-04-03","2026-04-04","2026-05-01","2026-05-21","2026-06-21","2026-06-29","2026-07-16","2026-08-15","2026-09-18","2026-09-19","2026-10-12","2026-10-31","2026-11-01","2026-12-08","2026-12-25","2027-01-01","2027-03-26","2027-03-27","2027-05-01","2027-05-21","2027-06-21","2027-06-28","2027-07-16","2027-08-15","2027-09-17","2027-09-18","2027-09-19","2027-10-11","2027-10-31","2027-11-01","2027-12-08","2027-12-25","2028-01-01","2028-04-14","2028-04-15","2028-05-01","2028-05-21","2028-06-20","2028-06-26","2028-07-16","2028-08-15","2028-09-18","2028-09-19","2028-10-09","2028-10-27","2028-11-01","2028-12-08","2028-12-25"]); /* lista única: web/feriados.py */
const T0 = s => { const p = s.split("-").map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); };
const iso = t => new Date(t).toISOString().slice(0, 10);
const add = (s, n) => iso(T0(s) + n * 864e5);
const dow = s => new Date(T0(s)).getUTCDay();
const dif = (a, b) => Math.round((T0(a) - T0(b)) / 864e5);
const habil = s => { const w = dow(s); return w !== 0 && w !== 6 && !FER.has(s); };
const sigH = s => { let k = 0; while (!habil(s) && k++ < 20) s = add(s, 1); return s; };
const masH = (s, n) => { for (let i = 0; i < n; i++) s = sigH(add(s, 1)); return s; };
const okF = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const dmy = s => okF(s) ? s.slice(8, 10) + "-" + s.slice(5, 7) + "-" + s.slice(0, 4) : "—";
const dmyh = s => /^\d{4}-\d{2}-\d{2}/.test(String(s || "")) ? dmy(String(s).slice(0, 10)) + String(s).slice(10, 16) : "—";
const fm = n => { n = Math.round(Number(n) || 0); const s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); return (n < 0 ? "−$" : "$") + s; };
const fn = n => (Math.round((Number(n) || 0) * 100) / 100).toString().replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const $ = id => document.getElementById(id);
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const hoyChile = () => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch (e) { return iso(Date.now()); } };
const lsG = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const LK = { datos: "oc-datos", leer: "oc-leer", cola: "oc-cola", confl: "oc-confl", por: "oc-por", ui: "oc-ui", env: "oc-env", rec: "oc-recep", rsp: "oc-rsp", amb: "oc-amb" };
const ESTADOS = { borrador: "Borrador", enviada: "Enviada", cerrada: "Cerrada", anulada: "Anulada" };
const MEDIOS = { correo: "Correo", whatsapp: "WhatsApp", otro: "Otro medio" };
/* ================= conexión (la misma de la app: código HWF1) ================= */
const APP = (/\/(logistica|administracion)\//.exec(location.pathname) || [])[1] || "admin";   /* el script solo acepta admin, administracion o logistica */
function conn() { for (const f of ["SYC", "syCfg", "cfg"]) { try { const fnc = (0, eval)(f); if (typeof fnc === "function") { const c = fnc(); if (c && c.url) return c; } } catch (e) {} } return null; }
async function api(d) {
  const c = conn(); if (!c) return { ok: false, sinConexion: true, error: "Esta app no está conectada al script de Google." };
  try { const r = await fetch(c.url, { method: "POST", body: JSON.stringify(Object.assign({ clave: c.clave, app: APP }, d)) }), t = await r.text();
    try { return JSON.parse(t); } catch (e) { return { ok: false, red: true, error: "El script de Google no respondió bien." }; } }
  catch (e) { return { ok: false, red: true, error: "Sin conexión." }; }
}
/* ================= estado ================= */
let DAT = (d => d && d.ok && Array.isArray(d.productos) ? d : null)(lsG(LK.datos, null)), LEER = lsG(LK.leer, null), COLA = lsG(LK.cola, []), CONFL = lsG(LK.confl, []);
let ENV = lsG(LK.env, []), ENVR = {}, TMRE = null;   /* envíos por correo pendientes (con su opId) y último resultado por orden */
let RECS = (r => r && typeof r === "object" && !Array.isArray(r) ? r : {})(lsG(LK.rec, {})), RECST = {}, RECTODAS = 0;
const ADM = APP !== "logistica";   /* facturas ambiguas: solo Gerencia y Administración (Logística ve el respaldo PDF pero no esta lista) */
let RSP = (r => r && typeof r === "object" && !Array.isArray(r) && Array.isArray(r.respaldos) ? r : null)(lsG(LK.rsp, null)), RSPST = { red: false, err: "", cargando: false, t: 0 };   /* respaldos PDF de «OC enviadas» (ocRespaldos, solo lectura): último dato guardado en este equipo */
let AMB = (r => r && typeof r === "object" && !Array.isArray(r) && r.r && Array.isArray(r.r.ambiguas) ? r : null)(lsG(LK.amb, null)), AMBST = { red: false, err: "", cargando: false, t: 0, sinSoporte: false };   /* facturas ambiguas del cruce (ocAmbiguas, solo lectura) */   /* recepciones contadas (solo lectura, recepcionLeer): último dato guardado por orden, estado de lectura por orden */
let BOX = null, HOY = "", PROD = {}, ED = null, PAN = null, TMR = null, CT = null, CTQ = "", CTSIN = false;   /* CT = ficha de contactos en edición */
if (!Array.isArray(COLA)) COLA = []; if (!Array.isArray(CONFL)) CONFL = []; if (!Array.isArray(ENV)) ENV = [];
const ST = { pidiendo: false, envBusy: false, cargando: false, err: "", red: false, enviando: false, errGuardar: [], ultimaLectura: 0, bloqueo: "", aviso: "", sinNombre: false };
const UI = Object.assign({ vista: "lista", id: null, fProv: "", fEst: "abiertas" }, (u => u && typeof u === "object" ? { fProv: String(u.fProv || ""), fEst: String(u.fEst || "abiertas") } : {})(lsG(LK.ui, null)));
const POR = () => String(lsG(LK.por, "") || lsG("calce-por", "") || "").trim();
const IVA = () => (LEER && typeof LEER.iva === "number" ? LEER.iva : 0.19);
function indexar() { PROD = {}; ((DAT && DAT.productos) || []).forEach(p => { PROD[p.cod] = p; }); }
indexar();
/* ---------- objetos guardados + lo pendiente en la cola (lo que ve la pantalla) ---------- */
function fusion(d0, dn) { const b = Object.assign({}, d0 || {}); Object.keys(dn || {}).forEach(k => { if (dn[k] === null) delete b[k]; else b[k] = dn[k]; }); return b; }
function OCS() {
  const base = (LEER && LEER.objetos && LEER.objetos.oc) || {}, out = {};
  Object.keys(base).forEach(id => { out[id] = Object.assign({}, base[id], { pend: false }); });
  COLA.forEach(e => { if ((e.tipo || "oc") !== "oc") return; const o = out[e.id];
    if (e.op === "guardar") out[e.id] = { id: e.id, tipo: "oc", v: o ? o.v : 0, d: fusion(o ? o.d : {}, e.datos), pend: true, nuevo: !o, creadoPor: o ? o.creadoPor : POR(), creado: o ? o.creado : "", por: POR(), mod: o ? o.mod : "", hist: o ? o.hist : [] };
    else if (e.op === "eliminar" && o) out[e.id] = Object.assign({}, o, { eliminado: true, pend: true }); });
  Object.keys(out).forEach(id => { if (out[id].eliminado) delete out[id]; });
  return out;
}
const lista = () => { const o = OCS(); return Object.keys(o).map(id => o[id]); };
const abierta = o => o.d.estado === "borrador" || o.d.estado === "enviada";
/* ---------- totales: neto = Σ unidades × precio pactado (si falta, el último costo de compra, «costo referencial»); IVA 19 %; nunca se guardan ---------- */
/* 19-12-2026 (Gerencia): el precio neto pactado es OBLIGATORIO para enviar la orden. El borrador sí puede guardarse incompleto (con aviso). */
const faltaPrecio = d => ((d && d.lineas) || []).filter(l => l.precio == null || l.precio === "").length;
function totales(d) {
  let neto = 0, ref = 0, sin = 0, unid = 0;
  ((d && d.lineas) || []).forEach(l => { const q = Number(l.q) || 0; unid += q;
    if (l.precio != null && l.precio !== "") neto += q * Number(l.precio);
    else { const p = PROD[l.cod]; if (p && p.costo > 0) { neto += q * p.costo; ref++; } else sin++; } });
  neto = Math.round(neto); const iva = Math.round(neto * IVA());
  return { neto, iva, total: neto + iva, ref, sin, unid: Math.round(unid * 100) / 100, lineas: ((d && d.lineas) || []).length };
}
const precioLinea = l => (l.precio != null && l.precio !== "") ? { p: Number(l.precio), ref: false } : (PROD[l.cod] && PROD[l.cod].costo > 0 ? { p: PROD[l.cod].costo, ref: true } : { p: null, ref: false });
/* ================= cola de operaciones (sin conexión, idempotente) ================= */
function guardarCola() { lsS(LK.cola, COLA); lsS(LK.confl, CONFL); }
const srv = (id, tipo) => (LEER && LEER.objetos && LEER.objetos[tipo || "oc"] && LEER.objetos[tipo || "oc"][id]) || null;
function encolar(op, id, datos, motivo, tipo) {
  tipo = tipo || "oc"; const s = srv(id, tipo), ult = COLA.filter(e => e.id === id && (e.tipo || "oc") === tipo).pop();
  if (op === "guardar" && ult && ult.op === "guardar" && !ult.env) { ult.datos = tipo === "proveedor" ? Object.assign({}, ult.datos, datos) : fusion(ult.datos, datos);   /* contactos: null = «borrar el campo» y debe llegar al servidor */ if (motivo) ult.motivo = motivo; }
  else if (op === "eliminar" && !s && ult && !ult.env && ult.op === "guardar") { COLA = COLA.filter(e => e !== ult); guardarCola(); return; }   /* creada y eliminada antes de enviar: nada que mandar */
  else COLA.push({ opId: uid("o"), op, tipo, id, datos: datos || null, motivo: motivo || "", v: null, env: false });
  guardarCola(); programar(300);
}
function programar(ms) { clearTimeout(TMR); TMR = setTimeout(enviar, ms); }
async function enviar() {
  if (ST.enviando || !COLA.length) return;
  if (!POR()) { ST.sinNombre = true; avisarEstado(); return; }
  const vistos = new Set(), lote = [];
  for (const e of COLA) { const kk = (e.tipo || "oc") + "|" + e.id; if (vistos.has(kk)) continue; vistos.add(kk); if (lote.length >= 30) break;
    if (e.v == null) { const s = srv(e.id, e.tipo); e.v = s ? s.v : 0; } e.env = true; lote.push(e); }
  if (!lote.length) return;
  guardarCola(); ST.enviando = true; avisarEstado();
  const r = await api({ accion: "ocGuardar", por: POR(), ops: lote.map(e => { const o = { op: e.op, tipo: e.tipo || "oc", id: e.id, v: e.v, opId: e.opId }; if (e.op === "guardar") o.datos = e.datos; if (e.motivo) o.motivo = e.motivo; return o; }) });
  ST.enviando = false;
  if (!r || r.red || r.sinConexion) { ST.red = true; avisarEstado(); programar(30000); return; }
  ST.red = false;
  if (r.ocupado) { programar(5000); avisarEstado(); return; }
  if (r.clave === false || r.permiso === false) { ST.bloqueo = r.error || "Sin permiso."; avisarEstado(); return; }
  if (!r.ok) {
    if (r.i != null && lote[r.i]) { const e = lote[r.i]; ST.errGuardar.push("No se guardó un cambio: " + (r.error || "dato inválido") + " Se quitó de la cola."); COLA = COLA.filter(x => x !== e); }
    else ST.errGuardar.push(r.error || "No se pudo guardar.");
    lote.forEach(e => { if (COLA.includes(e)) { e.env = false; e.v = null; } }); guardarCola(); refrescar(); if (r.i != null) programar(800); return;
  }
  const O = LEER = LEER || { rev: 0, objetos: {} }; O.objetos = O.objetos || {};
  (r.resultados || []).forEach(x => { const e = lote[x.i]; if (!e) return; const tp = e.tipo || "oc", T = O.objetos[tp] = O.objetos[tp] || {};
    if (x.ok) { const ant = T[e.id] || null;
      if (e.op === "eliminar") delete T[e.id];
      else { const d = fusion(ant ? ant.d : {}, e.datos); if (x.num) d.num = x.num; T[e.id] = Object.assign({}, ant || { id: e.id, tipo: tp, creadoPor: POR(), creado: "" }, { v: x.v, d, por: POR(), mod: "" }); } }
    else if (x.conflicto) { if (x.actual) T[e.id] = x.actual; else delete T[e.id];
      CONFL.push({ id: e.id, tipo: tp, op: e.op, datos: e.datos, motivo: e.motivo || "", actual: x.actual || null, error: x.error || (tp === "oc" ? "Otra persona cambió esta orden." : "Otra persona cambió los contactos de este proveedor.") }); }
    COLA = COLA.filter(z => z !== e); });
  O.rev = -1;   /* lo guardado local no trae historial ni fechas fijadas por el script: obliga a releer completo */
  lsS(LK.leer, LEER); guardarCola(); refrescar();
  if (COLA.length) programar(200); else leer(true);
}
/* ================= lectura ================= */
/* 25-12-2026: una sola forma de guardar lo leído; antes, al guardar una orden se perdía el cruce hasta volver a abrir */
const deLeer = b => ({ rev: b.rev, mod: b.mod, objetos: b.objetos || {}, parametros: b.parametros, limites: b.limites, iva: b.iva, copiaConfigurada: b.copiaConfigurada, envioModo: b.envioModo, cruce: b.cruce || null, indicadores: b.indicadores || null, recepAl: b.recepAl || "", baseV: b.baseV || "", cruceEstado: b.cruceEstado || "" });
async function leer(silencioso) {
  const r = await api({ accion: "ocLeer", rev: LEER && LEER.rev != null ? LEER.rev : undefined });
  if (r && r.ok && !r.igual) { LEER = deLeer(r); lsS(LK.leer, LEER); ST.ultimaLectura = Date.now(); if (!silencioso || !COLA.length) refrescar(); }
  else if (r && r.ok) ST.ultimaLectura = Date.now();
  return r;
}
async function cargar() {
  if (ST.cargando) return; ST.cargando = true; ST.err = ""; avisarEstado();
  const [a, b] = await Promise.all([api({ accion: "ocDatos" }), api({ accion: "ocLeer" })]);
  ST.cargando = false;
  const neg = [a, b].find(r => r && (r.clave === false || r.permiso === false));
  if (neg) { ST.bloqueo = neg.error || "Sin permiso."; DAT = null; LEER = null; indexar(); try { localStorage.removeItem(LK.datos); localStorage.removeItem(LK.leer); } catch (e) {} refrescar(); return; }
  ST.bloqueo = "";
  if (a && a.ok && Array.isArray(a.productos)) { DAT = a; lsS(LK.datos, DAT); indexar(); } else ST.err = (a && /desconocid/i.test(String(a.error || ""))) ? "El script de Google aún no tiene las órdenes de compra (se actualiza solo dentro de la hora)." : (a && a.error) || "No se pudieron leer los datos de productos.";
  if (b && b.ok && b.objetos && typeof b.objetos === "object") { LEER = deLeer(b); lsS(LK.leer, LEER); }
  ST.red = !!((a && a.red) || (b && b.red)); ST.ultimaLectura = Date.now(); refrescar(); enviar(); recepTodas(); respaldosCargar(false);
}
/* ================= vista ================= */
const CSS = `#ocApp{min-width:0;color:inherit}#ocApp *{box-sizing:border-box}
#ocApp .oc-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}#ocApp h2{margin:0;font-size:1.15rem}#ocApp h3{margin:0 0 6px;font-size:1rem}
#ocApp .oc-acc{display:flex;gap:6px;flex-wrap:wrap}
#ocApp .oc-b{border:1.5px solid var(--line,#D5DEE5);background:var(--surface,#fff);color:inherit;border-radius:10px;padding:8px 14px;font:inherit;font-size:.85rem;font-weight:700;cursor:pointer;min-height:44px;text-align:center}
#ocApp .oc-b.p{background:var(--navy,#0B3146);border-color:var(--navy,#0B3146);color:#fff}#ocApp .oc-b.r{border-color:#B42318;color:#B42318}#ocApp .oc-b:disabled{opacity:.55;cursor:default}
#ocApp .oc-b:focus-visible,#ocApp .oc-in:focus-visible{outline:3px solid #F0A818;outline-offset:2px}
#ocApp .oc-sub{font-size:.8rem;color:var(--muted,#5B6874);margin:4px 0 8px;overflow-wrap:anywhere}
#ocApp .oc-c{background:var(--surface,#fff);border:1px solid var(--line,#DAE1E7);border-radius:14px;padding:12px;margin:8px 0;min-width:0}
#ocApp .oc-av{font-size:.85rem;border-radius:10px;padding:10px 12px;margin:8px 0;background:#FFF7E6;color:#8A5300;overflow-wrap:anywhere}#ocApp .oc-av.e{background:#FDECEA;color:#B42318}#ocApp .oc-av.o{background:#EAF6EF;color:#1C7A4E}
#ocApp .oc-av .oc-b{margin:6px 6px 0 0;min-height:40px}
#ocApp .oc-fl{display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin:6px 0}#ocApp .oc-fl label{flex:1 1 150px;min-width:0}
#ocApp label{display:block;font-size:.78rem;color:var(--muted,#5B6874);margin:0}#ocApp label>span.oc-t{display:block;margin:6px 0 2px}
#ocApp .oc-in{width:100%;min-height:44px;font:inherit;border:1px solid var(--line,#D5DEE5);border-radius:12px;padding:8px 10px;background:var(--surface,#fff);color:inherit;min-width:0}
#ocApp textarea.oc-in{min-height:70px;resize:vertical}
#ocApp .oc-g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
#ocApp .oc-card{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:var(--surface,#fff);border:1px solid var(--line,#DAE1E7);border-left:5px solid var(--c,#9AA7B2);border-radius:14px;padding:10px 12px;margin:8px 0;cursor:pointer;min-width:0}
#ocApp .oc-card:focus-visible{outline:3px solid #F0A818;outline-offset:2px}
#ocApp .oc-card.bo{--c:#9AA7B2}#ocApp .oc-card.en{--c:#1F5673}#ocApp .oc-card.at{--c:#B07810}#ocApp .oc-card.ce{--c:#1C7A4E}#ocApp .oc-card.an{--c:#9AA7B2;opacity:.75}
#ocApp .oc-r1{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}#ocApp .oc-r1 b{overflow-wrap:anywhere;min-width:0}
#ocApp .oc-r2{font-size:.8rem;color:var(--muted,#5B6874);margin-top:3px;overflow-wrap:anywhere}
#ocApp .oc-est{font-size:.72rem;font-weight:800;padding:2px 8px;border-radius:999px;background:var(--sunk,#EEF2F5);white-space:nowrap;flex:0 0 auto}
#ocApp .oc-est.at{background:#FFF1DC;color:#8A5300}#ocApp .oc-est.pe{background:#E8F0F6;color:#1F5673}
#ocApp .oc-k{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 10px;font-size:.84rem;margin:6px 0}#ocApp .oc-k span{color:var(--muted,#5B6874);overflow-wrap:anywhere}#ocApp .oc-k em{font-style:normal;font-weight:700;text-align:right;overflow-wrap:anywhere}
#ocApp .oc-l{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px 8px;border-top:1px solid var(--line,#E3E9EE);padding:8px 0;align-items:end}
#ocApp .oc-l .oc-ln{grid-column:1/-1;min-width:0;overflow-wrap:anywhere}#ocApp .oc-l small{display:block;font-size:.72rem;color:var(--muted,#5B6874)}
#ocApp .oc-l .oc-nt{font-weight:700;font-variant-numeric:tabular-nums;text-align:right;overflow-wrap:anywhere}#ocApp .oc-l .oc-x{justify-self:end}
#ocApp .oc-tot{display:flex;justify-content:flex-end;gap:6px 16px;flex-wrap:wrap;font-size:.9rem;margin:8px 0}#ocApp .oc-tot b{font-variant-numeric:tabular-nums}
#ocApp .oc-tw{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:6px 0}#ocApp table{border-collapse:collapse;width:100%;font-size:.82rem;min-width:420px}
#ocApp th{text-align:left;font-size:.68rem;text-transform:uppercase;letter-spacing:.03em;color:var(--muted,#5B6874);padding:6px 6px;border-bottom:1.5px solid var(--line,#D5DEE5)}#ocApp td{padding:7px 6px;border-bottom:1px solid var(--line,#E3E9EE);vertical-align:top;font-variant-numeric:tabular-nums}
#ocApp td.n,#ocApp th.n{text-align:right}#ocApp td small{display:block;font-size:.7rem;color:var(--muted,#5B6874)}
#ocApp .oc-hi{font-size:.8rem;margin:0;padding:0;list-style:none}#ocApp .oc-hi li{padding:5px 0;border-top:1px solid var(--line,#E3E9EE);overflow-wrap:anywhere}
#ocApp .oc-pro{background:var(--sunk,#EEF2F5);border:1px dashed var(--line,#D5DEE5);border-radius:10px;padding:8px 10px;font-size:.8rem;color:var(--muted,#5B6874);margin:8px 0;overflow-wrap:anywhere}
#ocApp .oc-pan{border:1.5px solid var(--navy,#0B3146);border-radius:12px;padding:10px;margin:10px 0;background:var(--sunk,#F4F7F9)}
#ocApp .oc-msg{min-height:1.3em;font-size:.82rem;margin-top:6px;overflow-wrap:anywhere}#ocApp .oc-msg.e{color:#B42318}
#ocApp .oc-l[hidden]{display:none}
#ocApp .oc-stk{position:sticky;top:0;z-index:6;background:var(--surface,#fff);border:1.5px solid var(--navy,#0B3146);border-radius:12px;padding:6px 10px;margin:6px 0 8px;box-shadow:0 3px 8px rgba(0,0,0,.12);min-width:0}
#ocApp .oc-stk .r1{display:flex;justify-content:space-between;gap:2px 10px;flex-wrap:wrap;font-size:.76rem;color:var(--muted,#5B6874)}#ocApp .oc-stk .r1 .fa{color:#8A5300;font-weight:800}#ocApp .oc-stk .r1 .fo{color:#1C7A4E;font-weight:800}
#ocApp .oc-stk .r2{display:flex;justify-content:space-between;gap:2px 10px;flex-wrap:wrap;font-size:.84rem;margin-top:2px}#ocApp .oc-stk .r2 span{min-width:0;white-space:nowrap}#ocApp .oc-stk .r2 b{font-variant-numeric:tabular-nums}
#ocApp h4{margin:10px 0 4px;font-size:.88rem}#ocApp .oc-mal{color:#B42318}
#ocApp .oc-est.ok{background:#E3F4EA;color:#1C7A4E}#ocApp .oc-est.pa{background:#FFF1DC;color:#8A5300}#ocApp .oc-est.es{background:#EEEAF8;color:#4B3D8F}#ocApp .oc-est.en{background:#E8F0F6;color:#1F5673}#ocApp .oc-est.dm{background:#E0F2F2;color:#0F6E73}#ocApp .oc-est.ce{background:#E3F4EA;color:#1C7A4E}#ocApp .oc-est.cf{background:#FFF1DC;color:#8A5300}
#ocApp a.oc-b,#ocApp a.oc-lk{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;box-sizing:border-box}#ocApp a.oc-lk{min-height:44px;padding:0 4px;font-size:.82rem;font-weight:700;color:var(--navy,#0B3146);text-decoration:underline}#ocApp .oc-rl{margin:-4px 0 8px 6px}#ocApp .oc-nv{display:inline-block;font-size:.7rem;font-weight:800;padding:1px 7px;border-radius:999px;background:#E8F0F6;color:#1F5673}
#ocApp details.oc-cx{border:1px solid var(--line,#DAE1E7);border-left:5px solid var(--c,#9AA7B2);border-radius:14px;background:var(--surface,#fff);margin:7px 0;min-width:0}#ocApp details.oc-cx>summary{list-style:none;cursor:pointer;padding:10px 12px;min-height:44px}#ocApp details.oc-cx>summary::-webkit-details-marker{display:none}
#ocApp details.oc-cx>summary:focus-visible{outline:3px solid #F0A818;outline-offset:2px;border-radius:10px}#ocApp .oc-cxi,#ocApp .oc-cxd{padding:0 12px 12px;min-width:0}#ocApp .oc-cxd{border-top:1px solid var(--line,#E3E9EE);padding-top:6px}
#ocApp details.oc-cx.ok,#ocApp details.oc-cx.ce{--c:#1C7A4E}#ocApp details.oc-cx.pa,#ocApp details.oc-cx.cf{--c:#B07810}#ocApp details.oc-cx.at{--c:#B42318}#ocApp details.oc-cx.es{--c:#6B5CA5}#ocApp details.oc-cx.en{--c:#1F5673}#ocApp details.oc-cx.dm{--c:#0F6E73}
@media (max-width:420px){#ocApp .oc-acc .oc-b{flex:1 1 auto}}`;
function css() { if (document.getElementById("ocCss")) return; const s = document.createElement("style"); s.id = "ocCss"; s.textContent = CSS; document.head.appendChild(s); }
function textoEstado() {
  if (ST.cargando) return "Cargando las órdenes de compra…";
  const p = []; if (ST.red) p.push("Sin conexión: se muestran las últimas órdenes guardadas en este equipo.");
  if (ST.enviando) p.push("Enviando cambios…"); else if (COLA.length) p.push(COLA.length + " cambio(s) por enviar" + (POR() ? "." : ": escribe tu nombre para enviarlos."));
  if (ENV.length) p.push(ST.envBusy ? "Enviando el correo…" : ENV.length + " envío(s) de correo pendiente(s): se mandarán al volver la conexión (no se duplican).");
  if (ST.err) p.push(ST.err);
  if (!p.length) { const a = DAT && DAT.actualizado || {}; p.push("Todo guardado." + (a.ventas ? " Datos de productos al " + dmyh(a.ventas) + "." : "")); }
  return p.join(" ");
}
const hTop = () => PROVMODO ? hTopProv() : `<div class="oc-top"><h2>Órdenes de compra</h2><div class="oc-acc"><button type="button" class="oc-b p" data-oc="nueva">+ Nueva orden</button><button type="button" class="oc-b" data-oc="ct-lista">Contactos de proveedores</button><button type="button" class="oc-b" data-oc="cruce">Cruce con el Mayor</button><button type="button" class="oc-b" data-oc="act">↻ Actualizar</button><button type="button" class="oc-b" data-oc="xls-lista">⬇ Excel</button></div></div><p class="oc-sub" id="ocEst" role="status" aria-live="polite">${esc(textoEstado())}</p>`;
function hNombre() {
  if (POR()) return "";
  return `<div class="oc-av" id="ocNombre"><b>¿Quién usa este equipo?</b> ${PROVMODO ? "Cada cambio de contactos guarda quién lo hizo." : "Cada orden guarda quién la creó y quién la cambió."} Escribe tu nombre una sola vez.
    <div class="oc-fl"><label><span class="oc-t">Tu nombre</span><input class="oc-in" id="ocPor" maxlength="60" autocomplete="off"></label><button type="button" class="oc-b p" data-oc="por">Guardar nombre</button></div></div>`;
}
function hAvisos() {
  let h = "";
  if (ST.bloqueo) h += `<div class="oc-av e" role="alert">${esc(ST.bloqueo)} Esta pantalla solo se abre con la clave de Gerencia.</div>`;
  ST.errGuardar.forEach(m => { h += `<div class="oc-av e" role="alert">${esc(m)}</div>`; });
  if (ST.errGuardar.length) h += `<button type="button" class="oc-b" data-oc="oke">Entendido</button>`;
  /* resultado de los envíos por correo: se ve en cualquier pantalla (la persona pudo salir de la orden mientras viajaba el correo) */
  Object.keys(ENVR).forEach(id => { if (UI.vista === "detalle" && UI.id === id) return; const r = ENVR[id], pe = envPend(id);
    h += `<div class="oc-av ${r.c}" role="status"><b>${esc(r.num || r.prov || "Orden")}${r.prov && r.num ? " · " + esc(r.prov) : ""}:</b> ${esc(r.t)} ${r.sc ? btnAgregarCorreo(id) : ""}<button type="button" class="oc-b" data-oc="env-oke" data-id="${esc(id)}">Entendido</button></div>`; });
  ENV.forEach(e => { if (UI.vista === "detalle" && UI.id === e.id) return; h += `<div class="oc-av" role="status"><b>${esc(e.num || e.prov || "Orden")}:</b> ${ST.envBusy && ENV[0] === e ? "enviando el correo…" : "envío de correo pendiente (se manda al volver la conexión; no se duplica)."}</div>`; });
  CONFL.forEach((c, i) => { const prov = (c.tipo || "oc") === "proveedor", num = prov ? nomDeFicha(c.id) : (c.actual && c.actual.d && c.actual.d.num) || (srv(c.id) && srv(c.id).d.num) || "";
    h += `<div class="oc-av e" role="alert" data-confl="${i}"><b>${prov ? "Otra persona cambió los contactos de " : "Otra persona cambió la orden "}${esc(num)}.</b> ${esc(c.error)}${c.actual ? "" : prov ? " La ficha ya no existe." : " La orden ya no existe."}<br>
      <button type="button" class="oc-b" data-oc="confl-ver" data-i="${i}">Ver cómo quedó</button>${c.actual && c.op === "guardar" ? `<button type="button" class="oc-b" data-oc="confl-rep" data-i="${i}">Repetir mi cambio</button>` : ""}<button type="button" class="oc-b" data-oc="confl-des" data-i="${i}">Descartar mi cambio</button></div>`; });
  return h;
}
const PRO = (t) => `<div class="oc-pro">${t}</div>`;
/* ---------- lista ---------- */
function filtradas() {
  const L = lista().filter(o => { const e = o.d.estado;
    if (UI.fEst === "abiertas" && !abierta(o)) return false; if (UI.fEst !== "abiertas" && UI.fEst !== "todas" && e !== UI.fEst) return false;
    if (UI.fProv && o.d.prov !== UI.fProv) return false; return true; });
  const rank = o => abierta(o) ? 0 : 1;
  return L.sort((a, b) => rank(a) - rank(b) || (abierta(a) ? String(a.d.prometida).localeCompare(String(b.d.prometida)) : 0) || String(b.d.num || "~").localeCompare(String(a.d.num || "~")));
}
function chip(o) {
  const e = o.d.estado; let t = ESTADOS[e] || e, c = "";
  if (e === "cerrada" && o.d.motivo) t = "Cerrada con faltante"; if (o.nuevo || o.pend) c = "pe";
  return { t, c, venc: e === "enviada" && okF(o.d.prometida) && o.d.prometida < HOY };
}
function vLista() {
  const L = lista(), provs = [...new Set(L.map(o => o.d.prov))].sort((a, b) => a.localeCompare(b));
  if (UI.fProv && !provs.includes(UI.fProv)) provs.push(UI.fProv);
  const F = filtradas(), ab = L.filter(abierta).length, venc = L.filter(o => chip(o).venc).length;
  const est = [["abiertas", "Abiertas (borrador y enviada)"], ["todas", "Todas"], ["borrador", "Borrador"], ["enviada", "Enviada"], ["cerrada", "Cerrada"], ["anulada", "Anulada"]];
  let h = modoPrueba() ? `<div class="oc-av" id="ocModoPrueba" role="status"><b>Envío en modo Prueba:</b> el correo va solo a la casilla de prueba, la orden no queda como enviada.</div>` : "";   /* mejora 19-12-2026: aviso visible; el modo viene en ocLeer/ocDatos (oc_envio_modo, solo se cambia en «Ajustes») */
  h += `<div class="oc-fl"><label><span class="oc-t">Proveedor</span><select class="oc-in" id="ocFp"><option value="">Todos</option>${provs.map(p => `<option value="${esc(p)}"${p === UI.fProv ? " selected" : ""}>${esc(p)}</option>`).join("")}</select></label>
    <label><span class="oc-t">Estado</span><select class="oc-in" id="ocFe">${est.map(([k, t]) => `<option value="${k}"${k === UI.fEst ? " selected" : ""}>${t}</option>`).join("")}</select></label></div>
    <p class="oc-sub">${ab} abierta(s)${venc ? " · " + venc + " con la fecha prometida ya vencida" : ""} · ${L.length} en total</p>`;
  if (!L.length) h += `<div class="oc-c"><b>Aún no hay órdenes de compra.</b><p class="oc-sub">Toca «+ Nueva orden»: eliges el proveedor, la app carga lo que conviene pedir (lo puedes cambiar) y guardas el borrador.</p></div>`;
  else if (!F.length) h += `<div class="oc-c"><p class="oc-sub">Ninguna orden coincide con el filtro.</p></div>`;
  F.forEach(o => { const c = chip(o), t = totales(o.d), clase = o.d.estado === "borrador" ? "bo" : o.d.estado === "enviada" ? (c.venc ? "at" : "en") : o.d.estado === "cerrada" ? "ce" : "an";
    const lleg = o.d.estado === "enviada" ? (c.venc ? "la fecha prometida ya pasó hace " + dif(HOY, o.d.prometida) + " día(s)" : "prometida " + (dif(o.d.prometida, HOY) === 0 ? "para hoy" : "en " + dif(o.d.prometida, HOY) + " día(s)")) : "";
    h += `<button type="button" class="oc-card ${clase}" data-oc="ver" data-id="${esc(o.id)}"><div class="oc-r1"><b>${esc(o.d.num || "Sin número aún")} · ${esc(o.d.prov)}</b><span class="oc-est ${c.venc ? "at" : c.c}">${esc(c.t)}${o.pend ? " · sin enviar" : ""}${envPend(o.id) ? " · correo pendiente" : ""}</span></div>
      <div class="oc-r2">Orden ${dmy(o.d.fecha)} · prometida ${dmy(o.d.prometida)} · ${esc(o.d.destino === "tienda" ? "tienda" : "distribuidora")}${lleg ? " · " + esc(lleg) : ""}</div>
      <div class="oc-r2">${t.lineas} línea(s) · ${fn(t.unid)} u · neto ${fm(t.neto)}${t.ref ? " (con costo referencial)" : ""} · creada por ${esc(o.creadoPor || "—")}${o.por && o.por !== o.creadoPor ? " · cambió " + esc(o.por) : ""}${recepLinea(o)}</div></button>${(x => x ? `<div class="oc-rl">${rspEnlace(x, "oc-lk")}</div>` : "")(o.d.estado === "enviada" ? rspDe(o) : null)}`; });
  return h;
}
/* ---------- detalle ---------- */
function histHtml(o) {
  const H = (o.hist || []).slice().reverse(); if (!H.length) return "<p class=\"oc-sub\">Sin cambios registrados todavía.</p>";
  return `<ul class="oc-hi">${H.map(x => `<li><b>${esc(dmyh(x[0]))}</b> · ${esc(x[3] || "—")} · ${esc(x[1] === "estado" ? "estado" : x[1] === "eliminado" ? "orden" : x[1])}: ${esc(x[2])}${x[4] ? " · motivo: " + esc(x[4]) : ""}</li>`).join("")}</ul>`;
}
function panHtml(o) {
  if (!PAN || PAN.id !== o.id) return "";
  if (PAN.t === "correo") return panCorreo(o);
  const t = PAN.t, tit = { enviar: "Marcar como enviada", cerrar: "Cerrar con faltante", anular: "Anular la orden", reabrir: "Reabrir la orden", eliminar: "Eliminar el borrador" }[t];
  const txt = { enviar: "Deja la orden como enviada y empieza a contar el plazo del proveedor. Desde ahí, para cambiar las unidades o la fecha prometida hay que escribir un motivo. Úsalo solo si la mandaste por fuera de esta pantalla; para mandarla desde aquí usa «Enviar por correo».",
    cerrar: "Úsalo cuando el proveedor no enviará lo que falta. La orden queda cerrada y el motivo queda anotado.", anular: "Anula solo si no ha llegado nada de esta orden (se envió por error o se reemplazó). No cuenta para medir al proveedor.",
    reabrir: "La orden vuelve a «enviada» (por ejemplo, si llegó un rezago).", eliminar: "El borrador se marca como eliminado (no se borra de verdad) y sale de la lista." }[t];
  let campos = "";
  if (t === "enviar") campos = `<label><span class="oc-t">¿Por qué medio la enviaste?</span><select class="oc-in" id="ocPanMedio">${Object.keys(MEDIOS).map(k => `<option value="${k}"${(PAN.medio || "otro") === k ? " selected" : ""}>${MEDIOS[k]}</option>`).join("")}</select></label>`;
  else if (t !== "eliminar") campos = `<label><span class="oc-t">Motivo (obligatorio)</span><input class="oc-in" id="ocPanMot" maxlength="200" autocomplete="off" value="${esc(PAN.mot || "")}" placeholder="${t === "cerrar" ? "Ej.: el proveedor no enviará el resto" : t === "anular" ? "Ej.: enviada por error" : "Ej.: llegó un rezago"}"></label>`;
  return `<div class="oc-pan" id="ocPan"><b>${tit}</b><p class="oc-sub">${esc(txt)}</p>${campos}<div class="oc-acc" style="margin-top:8px"><button type="button" class="oc-b ${t === "enviar" || t === "reabrir" ? "p" : "r"}" data-oc="pan-ok">Confirmar</button><button type="button" class="oc-b" data-oc="pan-no">Cancelar</button></div></div>`;
}
function vDetalle() {
  const o = OCS()[UI.id]; if (!o) return `<div class="oc-c"><p>Esa orden ya no está en la lista.</p><button type="button" class="oc-b" data-oc="lista">← Volver a la lista</button></div>`;
  const d = o.d, e = d.estado, t = totales(d), c = chip(o), ocupado = !!envPend(o.id) || ST.envBusy, hacer = (a, tx, cl) => `<button type="button" class="oc-b ${cl || ""}" data-oc="${a}" data-id="${esc(o.id)}">${tx}</button>`;
  const filas = d.lineas.map(l => { const q = Number(l.q) || 0, pr = precioLinea(l), p = PROD[l.cod];
    return `<tr><td>${esc(l.nom || (p && p.nom) || l.cod)}<small>${esc(l.cod)}</small></td><td class="n">${fn(q)}</td><td class="n">${pr.p == null ? "—" : fm(pr.p)}${pr.ref ? "<small>costo referencial</small>" : ""}</td><td class="n">${pr.p == null ? "—" : fm(q * pr.p)}</td></tr>`; }).join("");
  const cartel = modoPrueba() && (e === "borrador" || e === "enviada") ? `<div class="oc-av" id="ocModoPruebaDet" role="status"><b>Envío en modo Prueba:</b> si envías esta orden, el correo va solo a la casilla de prueba y la orden no queda como enviada.</div>` : "";   /* mejora 20-12-2026: el mismo aviso de la lista, en el detalle */
  return cartel + `<div class="oc-c"><div class="oc-r1"><h3>${esc(d.num || "Sin número aún (se asigna al enviarse)")} · ${esc(d.prov)}</h3><span class="oc-est ${c.venc ? "at" : c.c}">${esc(c.t)}${o.pend ? " · sin enviar" : ""}</span></div>
    <div class="oc-k"><span>Destino</span><em>${d.destino === "tienda" ? "Tienda" : "Distribuidora"}</em><span>Fecha de la orden</span><em>${dmy(d.fecha)}</em>
      <span>Fecha prometida${d.prometida0 && d.prometida0 !== d.prometida ? " (la primera era " + dmy(d.prometida0) + ")" : ""}</span><em>${dmy(d.prometida)}${c.venc ? " · ya pasó" : ""}</em>
      ${d.enviada ? `<span>Enviada</span><em>${esc(dmyh(d.enviada))}${d.medio ? " · " + esc(MEDIOS[d.medio] || d.medio) : ""}</em>` : ""}
      ${d.refProv ? `<span>N.º de cotización o pedido del proveedor</span><em>${esc(d.refProv)}</em>` : ""}
      <span>Creada por</span><em>${esc(o.creadoPor || "—")}${o.creado ? " · " + esc(dmyh(o.creado)) : ""}</em><span>Último cambio</span><em>${esc(o.por || "—")}${o.mod ? " · " + esc(dmyh(o.mod)) : ""}</em></div>
    ${d.motivo ? `<div class="oc-av">Motivo (${e === "anulada" ? "anulada" : "cerrada con faltante"}): ${esc(d.motivo)}</div>` : ""}${d.nota ? `<p class="oc-sub">Nota: ${esc(d.nota)}</p>` : ""}
    <div class="oc-tw"><table><thead><tr><th>Producto</th><th class="n">Pedidas</th><th class="n">Precio neto</th><th class="n">Neto línea</th></tr></thead><tbody>${filas}</tbody></table></div>
    <div class="oc-tot"><span>Neto <b>${fm(t.neto)}</b></span><span>IVA ${Math.round(IVA() * 100)} % <b>${fm(t.iva)}</b></span><span>Total <b>${fm(t.total)}</b></span></div>
    ${faltaPrecio(d) ? `<div class="oc-av">Faltan precios pactados en ${faltaPrecio(d)} línea(s). Puedes guardar el borrador así, pero no se puede marcar como enviada hasta completarlos.</div>` : ""}${t.ref ? `<p class="oc-sub">${t.ref} línea(s) sin precio pactado usan el último costo de compra (costo referencial).</p>` : ""}${t.sin ? `<p class="oc-sub">${t.sin} línea(s) sin precio ni costo conocido no suman al total.</p>` : ""}
    ${crBloqueDetalle(o)}${recepHtml(o)}<div id="ocRsp" class="oc-rsp">${rspHtml(o)}</div>
    <div class="oc-acc">${e === "borrador" ? hacer("editar", "Editar") + hacer("enviada", "Marcar como enviada") + hacer("eliminar", "Eliminar borrador", "r") : ""}${e === "enviada" ? hacer("editar", "Editar (con motivo)") + hacer("cerrar", "Cerrar con faltante") + hacer("anular", "Anular", "r") : ""}${e === "cerrada" ? hacer("reabrir", "Reabrir") : ""}${hacer("xls-oc", "⬇ Excel")}${hacer("ct-oc", "Contactos del proveedor")}
      ${e === "borrador" || e === "enviada" ? `<button type="button" class="oc-b ${e === "borrador" ? "p" : ""}" data-oc="correo" data-id="${esc(o.id)}"${ocupado ? " disabled" : ""}>${e === "borrador" ? "Enviar por correo" : "Reenviar por correo"}</button>${waDe(d.prov) ? hacer("wa", "WhatsApp") : ""}` : ""}</div>
    ${envEstHtml(o)}${panHtml(o)}<div class="oc-msg" id="ocMsg" role="status"></div></div>
    <div class="oc-c"><h3>Historial</h3>${histHtml(o)}</div>
    <button type="button" class="oc-b" data-oc="lista">← Volver a la lista</button>`;
}
/* ---------- envío por correo y WhatsApp (etapa 3) ---------- */
const normD = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();   /* = hpNormD_ del script (id de la ficha del proveedor) */
const fichaProv = nom => { const T = (LEER && LEER.objetos && LEER.objetos.proveedor) || {}, f = T[normD(nom)]; return f && !f.eliminado && f.d ? f.d : null; };
const waDe = nom => { const f = fichaProv(nom); return f && /^\d{8,15}$/.test(String(f.wa || "")) ? String(f.wa) : ""; };
const envPend = id => ENV.find(e => e.id === id) || null;
const ultEnvio = o => { const h = ((o && o.hist) || []).filter(x => x[1] === "envío"); return h.length ? String(h[h.length - 1][0]) : ""; };
const modoPrueba = () => !!(LEER && LEER.envioModo === "Prueba");
function guardarEnv() { lsS(LK.env, ENV); }
function envEstHtml(o) {
  const p = envPend(o.id), r = ENVR[o.id]; if (!p && !r) return "";
  if (p) return `<div class="oc-av" id="ocEnvEst" role="status">${ST.envBusy ? "Enviando el correo…" : p.sosp ? "Envío pendiente: no hubo respuesta del servidor. Se revisará el estado de la orden y se reintentará al volver la conexión; no se duplica." : "Envío pendiente: se mandará al volver la conexión."}</div>`;
  return `<div class="oc-av ${r.c}" id="ocEnvEst" role="status">${esc(r.t)}${r.sc ? " " + btnAgregarCorreo(o.id) : ""}</div>`;
}
function panCorreo(o) {
  const d = o.d, t = totales(d), f = fichaProv(d.prov), co = f && f.correo ? String(f.correo).split(",").join(", ") : "", re = d.estado !== "borrador";
  const aviso = re ? "Es un reenvío: el estado de la orden y la fecha prometida no cambian."
    : "Al enviar, la orden pasa a «enviada» y empieza a correr el plazo del proveedor: la fecha prometida queda registrada como la primera y, desde ahí, para cambiar las unidades o la fecha hay que escribir un motivo.";
  return `<div class="oc-pan" id="ocPan"><b>${re ? "Reenviar por correo" : "Enviar por correo"}</b>
    <div class="oc-k"><span>Proveedor</span><em>${esc(d.prov)}</em>${co ? `<span>Se enviará a</span><em>${esc(co)}</em>` : ""}<span>Productos</span><em>${t.lineas} línea(s) · ${fn(t.unid)} u</em><span>Neto</span><em>${fm(t.neto)}</em><span>IVA ${Math.round(IVA() * 100)} %</span><em>${fm(t.iva)}</em><span>Total</span><em>${fm(t.total)}</em></div>
    <p class="oc-sub">Se manda el PDF y el Excel de la orden${LEER && LEER.copiaConfigurada ? ", con copia a la casilla de compras" : ""}. ${esc(aviso)}</p>
    ${co ? "" : `<div class="oc-av e" role="alert"><b>Este proveedor no tiene correo guardado.</b> Sin correo no se puede enviar. ${btnAgregarCorreo(o.id, true)}</div>`}
    ${modoPrueba() ? `<div class="oc-av"><b>Modo prueba:</b> el correo NO irá al proveedor sino a una casilla de prueba, y la orden seguirá como ${esc(ESTADOS[d.estado] || d.estado).toLowerCase()}. Nadie del proveedor lo recibe.</div>` : ""}
    <div class="oc-acc" style="margin-top:8px"><button type="button" class="oc-b p" data-oc="env-ok">Enviar ahora</button><button type="button" class="oc-b" data-oc="pan-no">Cancelar</button></div></div>`;
}
async function pedirCorreo(id) {
  if (ST.pidiendo) return;
  const chequeo = () => { const o = OCS()[id]; if (!o) return null;
    if (ST.envBusy || envPend(id)) { msg("Esta orden ya tiene un envío en curso.", true); return null; }
    if (!POR()) { msg("Primero escribe tu nombre (arriba).", true); ST.sinNombre = true; render(); return null; }
    if (o.pend || COLA.some(e => e.id === id)) { msg("Hay cambios de esta orden todavía sin guardar en el servidor: espera a que se guarden y vuelve a enviar.", true); return null; }
    if (o.d.estado !== "borrador" && o.d.estado !== "enviada") { msg("Una orden " + (ESTADOS[o.d.estado] || o.d.estado).toLowerCase() + " no se envía.", true); return null; }
    if (COLA.some(x => x.tipo === "proveedor" && x.id === normD(o.d.prov))) { msg("Los contactos del proveedor todavía no se guardan en el servidor: espera un momento y vuelve a enviar.", true); return null; }
    if (faltaPrecio(o.d)) { msg("No se puede enviar: faltan precios pactados en " + faltaPrecio(o.d) + " línea(s). Edita la orden y escribe el precio de cada producto.", true); return null; }
    return o; };
  if (!chequeo()) return;
  /* se relee ANTES de confirmar: el modo (Prueba o Activo) vive en «Ajustes» y no cambia la versión de las órdenes, y otra persona pudo cambiar la orden */
  ST.pidiendo = true; msg("Revisando el estado de la orden…", false);
  try { if (LEER) LEER.rev = -1; await leer(true); } catch (e) {} finally { ST.pidiendo = false; }
  if (UI.vista !== "detalle" || UI.id !== id || !chequeo()) return;
  PAN = { id, t: "correo" }; delete ENVR[id]; render();
}
function confirmarCorreo() {
  const id = UI.id, o = OCS()[id]; if (!o || !PAN || PAN.t !== "correo" || PAN.id !== id) return;
  if (ST.envBusy || envPend(id)) return;   /* doble clic: ya está en marcha */
  const s = srv(id); if (!s || o.pend) { msg("La orden todavía no se guarda en el servidor: espera un momento.", true); return; }
  ENV.push({ opId: uid("e"), id, v: s.v, num: o.d.num || "", prov: o.d.prov || "", por: POR(), estado0: s.d.estado, ult0: ultEnvio(s), sosp: false, n: 0 });
  guardarEnv(); PAN = null; delete ENVR[id]; render(); despachar();
}
function envProgramar(ms) { clearTimeout(TMRE); TMRE = setTimeout(despachar, ms); }
const ERR_ENV = [[/no tiene correo/i, "Este proveedor no tiene correo en su ficha, así que no se puede enviar por correo. Cuando la ficha tenga correo, vuelve a enviar; mientras, si la mandaste por otro medio usa «Marcar como enviada»."],
  [/desconocid/i, "El script de Google aún no tiene el envío de órdenes por correo (se actualiza solo dentro de la hora)."]];
function msgErrEnv(t) { t = String(t || "No se pudo enviar el correo."); const m = ERR_ENV.find(x => x[0].test(t)); return m ? m[1] : t; }
function cerrarEnv(e, t, c) { ENV = ENV.filter(x => x !== e); guardarEnv(); ENVR[e.id] = { t, c: c || "", num: e.num || "", prov: e.prov || "", sc: /no tiene correo/i.test(t) }; }
async function despachar() {
  clearTimeout(TMRE); TMRE = null; if (ST.envBusy || !ENV.length) return;
  const e = ENV[0]; ST.envBusy = true; e.n = (e.n || 0) + 1; guardarEnv(); refrescar();
  try {
    if (e.sosp) {   /* hubo duda de conexión: se reconsulta el estado ANTES de reintentar (si ya salió, no se vuelve a enviar) */
      const r0 = await leer(true);
      if (!r0 || !r0.ok) { ST.red = true; envProgramar(30000); return; }
      const s = srv(e.id);
      if (!s || s.eliminado) { cerrarEnv(e, "La orden ya no existe: no se envió.", "e"); return; }
      if (s.d.estado !== "borrador" && s.d.estado !== "enviada") { cerrarEnv(e, "La orden quedó " + (ESTADOS[s.d.estado] || s.d.estado).toLowerCase() + ": no se envió.", "e"); return; }
      if (ultEnvio(s) !== e.ult0 || (e.estado0 === "borrador" && s.d.estado === "enviada")) {
        const u = (s.hist || []).filter(x => x[1] === "envío").pop(), prueba = !!(u && /prueba/.test(String(u[2])));
        cerrarEnv(e, prueba ? "El correo de prueba ya había salido antes de que se cortara la conexión: no se repitió. La orden sigue como " + (ESTADOS[s.d.estado] || s.d.estado).toLowerCase() + "." : "El correo ya había salido antes de que se cortara la conexión: no se repitió. La orden está " + (ESTADOS[s.d.estado] || s.d.estado).toLowerCase() + ".", "o"); return; }
    }
    const r = await api({ accion: "ocEnviar", id: e.id, v: e.v, opId: e.opId, por: e.por });
    if (!r || r.red) { e.sosp = true; ST.red = true; guardarEnv(); envProgramar(30000); return; }
    if (r.sinConexion) { cerrarEnv(e, r.error || "Esta app no está conectada al script de Google.", "e"); return; }
    ST.red = false;
    if (r.ocupado) { envProgramar(5000); return; }
    if (r.clave === false || r.permiso === false) { ST.bloqueo = r.error || "Sin permiso."; cerrarEnv(e, "No tienes permiso para enviar órdenes de compra.", "e"); return; }
    if (r.ok && r.enviado) {
      const rep = r.repetida ? " (Este envío ya se había hecho: no se repitió.)" : "", est = ESTADOS[r.estado] || r.estado || "";
      if (r.prueba) cerrarEnv(e, "Se envió una PRUEBA: el correo fue a la casilla de prueba, no al proveedor. La orden sigue como " + est.toLowerCase() + "." + rep, "o");
      else if (r.marcada) cerrarEnv(e, "Enviada por correo" + (r.destinatarios ? " a " + r.destinatarios + " destinatario(s)" : "") + (r.copia ? " con copia" : "") + ". La orden quedó enviada y el plazo del proveedor ya corre." + rep, "o");
      else cerrarEnv(e, "Reenviada por correo" + (r.destinatarios ? " a " + r.destinatarios + " destinatario(s)" : "") + ". El estado de la orden no cambió." + rep, "o");
      if (LEER) LEER.rev = -1; leer(true); return; }
    if (r.enviado && !r.ok) { cerrarEnv(e, msgErrEnv(r.error), "a"); if (LEER) LEER.rev = -1; leer(true); return; }
    if (r.conflicto) { if (r.actual && LEER && LEER.objetos && LEER.objetos.oc) LEER.objetos.oc[e.id] = r.actual; cerrarEnv(e, msgErrEnv(r.error), "e"); if (LEER) { LEER.rev = -1; lsS(LK.leer, LEER); } return; }
    cerrarEnv(e, msgErrEnv(r.error), "e");
  } finally { ST.envBusy = false; refrescar(); if (ENV.length && !TMRE) envProgramar(300); }
}
function textoWa(o) {
  const d = o.d, t = totales(d), f = fichaProv(d.prov), L = d.lineas.slice(0, 25).map(l => "• " + (l.nom || (PROD[l.cod] && PROD[l.cod].nom) || l.cod) + " (" + l.cod + "): " + fn(l.q) + " u a " + fm(l.precio) + " c/u" + (l.bonif ? " + " + fn(l.bonif) + " bonificadas" : ""));
  if (d.lineas.length > 25) L.push("… y " + (d.lineas.length - 25) + " producto(s) más (van en el Excel).");
  return "Hola" + (f && f.contacto ? " " + String(f.contacto).split(" ")[0] : "") + ", te escribimos de HWF." + (d.num ? " Orden de compra " + d.num : " Orden de compra") + (d.refProv ? " (tu referencia " + d.refProv + ")" : "") + ":\n" + L.join("\n") +
    "\nNeto " + fm(t.neto) + " + IVA " + fm(t.iva) + " = Total " + fm(t.total) + ".\nEntrega a más tardar el " + dmy(d.prometida) + " en la bodega de " + (d.destino === "tienda" ? "la tienda" : "la distribuidora") +
    ". Por favor confirmar la recepción y la fecha de entrega" + (d.num ? ", e indicar el N° " + d.num + " en la factura y la guía." : ".");
}
function abrirWa(id) {
  const o = OCS()[id]; if (!o) return; const wa = waDe(o.d.prov); if (!wa) return;
  if (o.pend || COLA.some(e => e.id === id)) { msg("Hay cambios de esta orden todavía sin guardar: espera a que se guarden.", true); return; }
  if (faltaPrecio(o.d)) { msg("No se puede armar el mensaje: faltan precios pactados en " + faltaPrecio(o.d) + " línea(s).", true); return; }
  try { window.open("https://wa.me/" + wa + "?text=" + encodeURIComponent(textoWa(o)), "_blank", "noopener"); msg("Se abrió WhatsApp con el texto de la orden. Cuando la mandes, toca «Marcar como enviada» y elige WhatsApp (WhatsApp no la marca sola).", false); }
  catch (x) { msg("No se pudo abrir WhatsApp.", true); }
}
/* ---------- contactos del proveedor (etapa 3b): correo(s) y WhatsApp, ocGuardar tipo «proveedor»; el id es el nombre normalizado (= hpNormD_ del script) ---------- */
const RE_CORREO = /^[^\s@,;<>"']{1,64}@[A-Za-z0-9.-]{1,120}\.[A-Za-z]{2,}$/;   /* = ocCorreoOk_ del script */
let CTORIG = { vista: "lista" };
/* patch_proveedores_menu */ let PROVMODO = false, PROVPREV = null;   /* PROVMODO: pantalla propia «Proveedores» (menú aparte): solo contactos, sin órdenes */
function FICHAS() {   /* fichas guardadas + lo pendiente en la cola (lo que ve la pantalla) */
  const base = (LEER && LEER.objetos && LEER.objetos.proveedor) || {}, out = {};
  Object.keys(base).forEach(k => { const o = base[k]; if (o && !o.eliminado && o.d) out[k] = Object.assign({}, o, { pend: false }); });
  COLA.forEach(e => { if (e.tipo !== "proveedor" || e.op !== "guardar") return; const o = out[e.id];
    out[e.id] = { id: e.id, tipo: "proveedor", v: o ? o.v : 0, d: fusion(o ? o.d : {}, e.datos), pend: true, creadoPor: o ? o.creadoPor : POR(), creado: o ? o.creado : "", por: POR(), mod: o ? o.mod : "" }; });
  return out;
}
function provsCt() {
  const m = {}, F = FICHAS();
  ((DAT && DAT.proveedores) || []).forEach(g => { const k = normD(g.prov); if (k) m[k] = g.prov; });
  lista().forEach(o => { const k = normD(o.d.prov); if (k && !m[k]) m[k] = o.d.prov; });
  Object.keys(F).forEach(k => { if (!m[k]) m[k] = k; });
  return Object.keys(m).map(k => ({ k, nombre: m[k], f: F[k] || null })).sort((a, b) => a.nombre.localeCompare(b.nombre));
}
function nomDeFicha(k) { const p = provsCt().find(x => x.k === k); return p ? p.nombre : k; }
const listaCorreos = f => f && f.d && f.d.correo ? String(f.d.correo).split(",").join(", ") : "";
function resumenCt(nombre) {
  const k = normD(nombre); if (!k) return "Elige el proveedor para ver o cargar sus contactos.";
  const f = FICHAS()[k], c = listaCorreos(f), w = f && f.d && f.d.wa;
  if (!c && !w) return "Este proveedor aún no tiene correo ni WhatsApp guardados.";
  return (c ? "Correo: " + c : "Sin correo guardado") + " · " + (w ? "WhatsApp: " + w : "sin WhatsApp") + (f.pend ? " · cambio sin enviar" : "");
}
const btnAgregarCorreo = (id, pan) => `<button type="button" class="oc-b p" data-oc="ct-oc" data-id="${esc(id)}" data-pan="1">Agregar correo del proveedor</button>`;
function filaCt(p) {
  const c = listaCorreos(p.f), w = p.f && p.f.d && p.f.d.wa;
  return `<button type="button" class="oc-card ${c ? "en" : "at"}" data-oc="ct-ver" data-k="${esc(p.k)}"><div class="oc-r1"><b>${esc(p.nombre)}</b><span class="oc-est ${c ? "pe" : "at"}">${c ? "Con correo" : "Falta correo"}${p.f && p.f.pend ? " · sin enviar" : ""}</span></div>
    <div class="oc-r2">${c ? esc(c) : "Sin correo guardado"} · ${w ? "WhatsApp " + esc(w) : "sin WhatsApp"}</div></button>`;
}
function ctFiltrados() { const q = normD(CTQ); return provsCt().filter(p => (!q || normD(p.nombre).includes(q)) && (!CTSIN || !listaCorreos(p.f))); }
function ctFilas() { const F = ctFiltrados(); return F.length ? F.map(filaCt).join("") : `<div class="oc-c"><p class="oc-sub">Ningún proveedor coincide con la búsqueda.</p></div>`; }
function vCtLista() {
  const P = provsCt(), sinC = P.filter(p => !listaCorreos(p.f)).length, sinW = P.filter(p => !(p.f && p.f.d && p.f.d.wa)).length;
  return `<div class="oc-c"><h3>${PROVMODO ? "Proveedores" : "Contactos de proveedores"}</h3>
    <p class="oc-sub">Correo(s) y WhatsApp a los que se mandan las órdenes de compra. Se guardan en el servidor (no en esta app) y los ven las otras personas. ${P.length} proveedor(es) · ${sinC} sin correo · ${sinW} sin WhatsApp.</p>
    <div class="oc-fl"><label><span class="oc-t">Buscar proveedor</span><input class="oc-in" id="ctQ" value="${esc(CTQ)}" maxlength="60" autocomplete="off" placeholder="Nombre del proveedor"></label>
      <label style="flex:0 0 auto"><input type="checkbox" id="ctSin"${CTSIN ? " checked" : ""}> Solo los que no tienen correo</label></div>
    <div id="ctLista">${ctFilas()}</div></div>${PROVMODO ? "" : '<button type="button" class="oc-b" data-oc="ct-fin">← Volver a las órdenes</button>'}`;
}
function pintarCtLista() { const e = $("ctLista"); if (e) e.innerHTML = ctFilas(); }
function validarCt() {
  const er = [], L = [], vis = new Set(), mal = [];
  String(CT.correo || "").split(/[,;\s]+/).filter(Boolean).forEach(x => { if (!RE_CORREO.test(x)) mal.push(x); else if (!vis.has(x.toLowerCase())) { vis.add(x.toLowerCase()); L.push(x); } });
  if (mal.length) er.push("Correo no válido: «" + mal.slice(0, 2).join("», «") + "». Escríbelo completo (usuario, arroba y dominio); para varios, sepáralos con coma.");
  if (L.length > 3) er.push("Hasta 3 correos por proveedor (hay " + L.length + ").");
  let wa = "", nota = ""; const w0 = String(CT.wa || "").trim();
  if (w0) { if (/[^\d\s+()\-.]/.test(w0)) er.push("El WhatsApp solo lleva números (puede empezar con +): quita las letras.");
    else { let dg = w0.replace(/\D/g, ""); if (/^9\d{8}$/.test(dg)) { dg = "56" + dg; nota = " (se agregó el 56 de Chile)"; }
      if (!/^\d{8,15}$/.test(dg)) er.push("El WhatsApp debe tener entre 8 y 15 dígitos con el código de país (Chile: 56 9 XXXX XXXX)."); else wa = dg; } }
  const contacto = String(CT.contacto || "").replace(/\s+/g, " ").trim(); if (contacto.length > 80) er.push("El nombre de contacto admite hasta 80 letras.");
  return { er, correo: L.join(","), wa, contacto, nota, L };
}
function pintarCtPrev() {
  const e = $("ctPrev"); if (!e || !CT) return; const V = validarCt();
  e.textContent = V.er.length ? "Revisa: " + V.er[0] : (V.L.length ? V.L.length + " correo(s): " + V.L.join(", ") + ". " : "Sin correo. ") + (V.wa ? "WhatsApp " + V.wa + V.nota + "." : "Sin WhatsApp.");
}
function vCtEd() {
  const f = FICHAS()[CT.k];
  const info = f ? `<div class="oc-k"><span>Creados por</span><em>${esc(f.creadoPor || "—")}${f.creado ? " · " + esc(dmyh(f.creado)) : ""}</em><span>Último cambio</span><em>${esc(f.por || "—")}${f.mod ? " · " + esc(dmyh(f.mod)) : ""}${f.pend ? " · sin enviar" : ""}</em></div>`
    : `<p class="oc-sub">Aún no hay contactos guardados de este proveedor.</p>`;
  return `<div class="oc-c"><h3>Contactos · ${esc(CT.nombre)}</h3>
    <p class="oc-sub">Se guardan en el servidor (no en esta app). Con el correo cargado, «Enviar por correo» manda la orden en PDF y Excel; con WhatsApp aparece el botón de WhatsApp.</p>
    <label><span class="oc-t">Correo(s) para las órdenes (hasta 3, separados por coma)</span><input class="oc-in" id="ctCorreo" type="text" inputmode="email" autocomplete="off" maxlength="300" value="${esc(CT.correo)}" placeholder="Escribe el correo completo; varios, separados por coma"></label>
    <label><span class="oc-t">WhatsApp (con código de país, solo números)</span><input class="oc-in" id="ctWa" type="text" inputmode="tel" autocomplete="off" maxlength="25" value="${esc(CT.wa)}" placeholder="56 9 XXXX XXXX"></label>
    <label><span class="oc-t">Nombre de contacto (opcional)</span><input class="oc-in" id="ctNom" type="text" autocomplete="off" maxlength="80" value="${esc(CT.contacto)}"></label>
    <p class="oc-sub" id="ctPrev" role="status"></p>${info}
    <div class="oc-acc" style="margin-top:10px"><button type="button" class="oc-b p" data-oc="ct-ok">Guardar contactos</button><button type="button" class="oc-b" data-oc="ct-no">Cancelar</button></div>
    <div class="oc-msg${CT.err ? " e" : ""}" id="ocMsg" role="status">${esc(CT.msg)}</div></div>`;
}
function abrirCt(nombre, volver) {
  const k = normD(nombre); if (!k) return; const f = FICHAS()[k], d = f ? f.d : {}, P = provsCt().find(x => x.k === k);
  CT = { k, nombre: P ? P.nombre : String(nombre).trim(), correo: d.correo ? String(d.correo).split(",").join(", ") : "", wa: d.wa || "", contacto: d.contacto || "", base: { correo: d.correo || "", wa: d.wa || "", contacto: d.contacto || "" }, msg: "", err: false, volver: volver || { vista: "contactos" } };
  PAN = null; UI.vista = "contactos"; render(); pintarCtPrev(); try { window.scrollTo(0, 0); } catch (x) {}
  const i = $("ctCorreo"); if (i) { try { i.focus(); } catch (x) {} }
}
function salirCt(v, texto) {
  CT = null;
  if (v && v.vista === "detalle" && OCS()[v.id]) { UI.vista = "detalle"; UI.id = v.id; }
  else if (v && v.vista === "editor" && ED) UI.vista = "editor";
  else UI.vista = "contactos";
  render(); if (texto) msg(texto, false);
}
function guardarCt() {
  if (!CT) return;
  if (!POR()) { CT.msg = "Primero escribe tu nombre (arriba)."; CT.err = true; ST.sinNombre = true; render(); const i = $("ocPor"); if (i) i.focus(); return; }
  const V = validarCt(); if (V.er.length) { CT.msg = V.er[0]; CT.err = true; msg(V.er[0], true); return; }
  const b = CT.base, datos = {};
  [["correo", V.correo], ["wa", V.wa], ["contacto", V.contacto]].forEach(([k, v]) => { if ((b[k] || "") !== v) datos[k] = v === "" ? null : v; });
  if (!Object.keys(datos).length) { CT.msg = "No hay cambios que guardar."; CT.err = false; msg(CT.msg, false); return; }
  encolar("guardar", CT.k, datos, "", "proveedor");
  const v = CT.volver, nom = CT.nombre; salirCt(v, "Contactos de " + nom + " guardados" + (COLA.some(x => x.tipo === "proveedor") ? " (se envían al servidor en un momento)." : "."));
  if (v && v.pan && UI.vista === "detalle") reabrirCorreo(v.id);
}
async function reabrirCorreo(id) {   /* tras agregar el correo desde «Enviar»: espera a que se guarde y vuelve a abrir la confirmación */
  for (let i = 0; i < 40 && COLA.some(x => x.tipo === "proveedor"); i++) await new Promise(r => setTimeout(r, 300));
  if (UI.vista !== "detalle" || UI.id !== id) return;
  if (COLA.some(x => x.tipo === "proveedor")) { msg("Los contactos se guardarán al volver la conexión. Después toca «Enviar por correo».", false); return; }
  pedirCorreo(id);
}
/* ---------- editor ---------- */
const provInfo = nom => ((DAT && DAT.proveedores) || []).find(g => norm(g.prov) === norm(nom)) || null;
const provCanon = nom => { const g = provInfo(nom); return g ? g.prov : String(nom || "").trim(); };
function sugeridoDe(prov, dest, marca) {
  if (dest === "tienda") return [];
  return ((DAT && DAT.productos) || []).filter(p => p.prov === prov && p.sugerido > 0 && (!marca || (p.marca || "Sin marca") === marca)).sort((a, b) => b.sugerido * (b.costo || 0) - a.sugerido * (a.costo || 0) || a.nom.localeCompare(b.nom)).slice(0, 80).map(p => ({ cod: p.cod, nom: p.nom, q: p.sugerido }));
}
function nuevoED(o) {
  const d = o ? JSON.parse(JSON.stringify(o.d)) : {};
  ED = { id: o ? o.id : uid("oc"), nuevo: !o, estado: d.estado || "borrador", base: o ? JSON.parse(JSON.stringify(o.d)) : null, msg: "", err: false, autoProm: !o || !okF(d.prometida), autoLin: !o, marca: "",
    d: { prov: d.prov || "", fecha: d.fecha || HOY, prometida: d.prometida || "", destino: d.destino || "distribuidora", refProv: d.refProv || "", nota: d.nota || "", lineas: (d.lineas || []).map(l => Object.assign({}, l)) }, motivo: "", todos: false };
}
function plazoDe(prov) { const g = provInfo(prov); return g && g.plazo > 0 ? Number(g.plazo) : 7; }
function promSugerida() { return masH(ED.d.fecha && okF(ED.d.fecha) ? ED.d.fecha : HOY, plazoDe(ED.d.prov)); }
function vEditor() {
  const d = ED.d, g = provInfo(d.prov), env = !ED.nuevo && ED.estado !== "borrador", dl = ((DAT && DAT.proveedores) || []).map(p => `<option value="${esc(p.prov)}">`).join("");
  const dlp = optsProd();
  const sinDatos = !DAT ? `<div class="oc-av">Aún no se cargan los productos (sin conexión). Puedes revisar las órdenes, pero para armar una nueva hace falta conexión una vez.</div>` : "";
  return `<div class="oc-c"><h3>${ED.nuevo ? "Nueva orden de compra" : "Editar " + esc((ED.base && ED.base.num) || "la orden")}</h3>
    <div class="oc-stk" id="ocTotTop" role="status" aria-live="polite"></div>${sinDatos}
    ${env ? `<div class="oc-av">Esta orden ya fue enviada: para cambiar las unidades, el proveedor o las fechas escribe el motivo abajo. Quedará anotado en el historial.</div>` : ""}
    <div class="oc-g2"><label><span class="oc-t">Proveedor</span><input class="oc-in" id="ocProv" list="ocDlP" value="${esc(d.prov)}" maxlength="120" autocomplete="off" ${env ? "readonly" : ""} placeholder="Elige o escribe el proveedor"><datalist id="ocDlP">${dl}</datalist></label>
      <label><span class="oc-t">Destino</span><select class="oc-in" id="ocDest"><option value="distribuidora"${d.destino === "distribuidora" ? " selected" : ""}>Distribuidora</option><option value="tienda"${d.destino === "tienda" ? " selected" : ""}>Tienda</option></select></label>
      <label><span class="oc-t">Fecha de la orden</span><input class="oc-in" id="ocFecha" type="date" value="${esc(d.fecha)}"></label>
      <label><span class="oc-t">Fecha prometida de llegada</span><input class="oc-in" id="ocProm" type="date" value="${esc(d.prometida)}"></label></div>
    <p class="oc-sub" id="ocProvInfo">${esc(provNota())}</p>
    <div class="oc-fl" id="ocCtFila"><span class="oc-sub" style="flex:1 1 200px;margin:0">${esc(resumenCt(d.prov))}</span><button type="button" class="oc-b" data-oc="ct-ed"${String(d.prov).trim() ? "" : " disabled"}>Contactos del proveedor</button></div>
    <h3 style="margin-top:10px">Productos</h3>
    <div class="oc-fl"><label><span class="oc-t">Marca</span><select class="oc-in" id="ocMarca"${marcasProv().length ? "" : " disabled"}>${optsMarca()}</select></label><p class="oc-sub" id="ocMarcaN" role="status" style="flex:1 1 140px;margin:0 0 10px">${esc(textoMarca())}</p></div>
    <div id="ocLineas">${d.lineas.map(lineaHtml).join("") || `<p class="oc-sub">Aún no hay productos. ${g && g.conSugerido && d.destino !== "tienda" ? "Usa «Cargar lo sugerido» o agrega uno." : "Agrega los productos de la orden."}</p>`}</div>
    <div class="oc-fl"><label><span class="oc-t">Agregar producto (escribe el código o el nombre)</span><input class="oc-in" id="ocAdd" list="ocDlProd" autocomplete="off" placeholder="Código o nombre"><datalist id="ocDlProd">${dlp}</datalist></label>
      <button type="button" class="oc-b" data-oc="sug"${g && d.destino !== "tienda" ? "" : " disabled"}>Cargar lo sugerido${ED.marca ? " de " + esc(ED.marca) : ""}</button></div>
    <label style="margin:2px 0 6px"><input type="checkbox" id="ocTodos"${ED.todos ? " checked" : ""}> Buscar también productos de otros proveedores</label>
    <div class="oc-tot" id="ocTot"></div><p class="oc-sub" id="ocTotNota"></p>
    <div class="oc-g2"><label><span class="oc-t">N.º de cotización o pedido del proveedor (opcional)</span><input class="oc-in" id="ocRef" maxlength="40" value="${esc(d.refProv)}"></label>
      ${env ? `<label><span class="oc-t">Motivo del cambio (obligatorio)</span><input class="oc-in" id="ocMot" maxlength="200" value="${esc(ED.motivo)}" autocomplete="off"></label>` : ""}</div>
    <label><span class="oc-t">Nota (opcional)</span><textarea class="oc-in" id="ocNota" maxlength="500">${esc(d.nota)}</textarea></label>
    <div class="oc-acc" style="margin-top:10px"><button type="button" class="oc-b p" data-oc="ed-ok">${ED.nuevo ? "Guardar borrador" : "Guardar cambios"}</button><button type="button" class="oc-b" data-oc="ed-no">Cancelar</button></div>
    <div class="oc-msg${ED.err ? " e" : ""}" id="ocMsg" role="status">${esc(ED.msg)}</div></div>`;
}
/* ---------- filtro por marca (etapa 3c) ---------- */
const marcaDeP = p => (p && p.marca) || "Sin marca";
const marcaDeL = l => marcaDeP(PROD[l.cod]);
function marcasProv() { const g = provInfo(ED.d.prov); if (!g) return []; return [...new Set(((DAT && DAT.productos) || []).filter(p => p.prov === g.prov).map(marcaDeP))].sort((a, b) => a.localeCompare(b)); }
function optsMarca() { const M = marcasProv(); if (ED.marca && !M.includes(ED.marca)) ED.marca = "";
  return `<option value="">Todas</option>` + M.map(m => `<option value="${esc(m)}"${m === ED.marca ? " selected" : ""}>${esc(m)}</option>`).join(""); }
const lineaOculta = l => !!ED.marca && marcaDeL(l) !== ED.marca;
function textoMarca() { const t = ED.d.lineas.length, v = ED.d.lineas.filter(l => !lineaOculta(l)).length;
  return v + (v === 1 ? " producto" : " productos") + (v < t ? " (hay " + (t - v) + " más de otras marcas, ocultos pero dentro de la orden)" : ""); }
function optsProd() { const g = provInfo(ED.d.prov);
  return (((ED.todos || !g ? ((DAT && DAT.productos) || []) : ((DAT && DAT.productos) || []).filter(p => p.prov === g.prov))).filter(p => !ED.d.lineas.some(l => l.cod === p.cod) && (!ED.marca || marcaDeP(p) === ED.marca)).slice(0, 4000))
    .map(p => `<option value="${esc(p.cod + " · " + p.nom)}">`).join(""); }
function aplicarMarca() {   /* solo oculta o muestra filas: no toca las unidades ni los precios escritos */
  document.querySelectorAll("#ocLineas .oc-l").forEach(e => { const l = ED.d.lineas[Number(e.dataset.i)]; if (l) e.hidden = lineaOculta(l); });
  const n = $("ocMarcaN"); if (n) n.textContent = textoMarca(); const d = $("ocDlProd"); if (d) d.innerHTML = optsProd(); }
function provNota() {
  const g = provInfo(ED.d.prov), d = ED.d; if (!ED.d.prov) return "Elige el proveedor: la app carga lo que conviene pedir y sugiere la fecha prometida.";
  if (!g) return "Este proveedor no está en los datos de productos: agrega los productos a mano.";
  return "Plazo habitual: " + plazoDe(d.prov) + " días hábiles" + (ED.autoProm && d.prometida ? " (fecha prometida sugerida, puedes cambiarla)" : "") + ". " + g.productos + " producto(s) con datos, " + g.conSugerido + " con sugerido." + (d.destino === "tienda" ? " Para la tienda no hay sugerido: escribe las unidades." : "");
}
function lineaHtml(l, i) {
  const p = PROD[l.cod], tienda = ED.d.destino === "tienda", st = p ? (tienda ? p.stockT : p.stock) : null, v4 = p ? (tienda ? p.venta4mT : p.venta4m) : null;
  const pr = precioLinea(l), q = Number(l.q) || 0;
  return `<div class="oc-l" data-i="${i}"${lineaOculta(l) ? " hidden" : ""}><div class="oc-ln"><b>${esc(l.nom || (p && p.nom) || l.cod)}</b><small>${esc(l.cod)}${p ? " · stock " + fn(st) + " · venta 4 meses " + fn(v4) + (tienda ? "" : " · sugerido " + fn(p.sugerido)) : ""}</small></div>
    <label><span class="oc-t">Unidades</span><input class="oc-in" data-q="${i}" type="number" min="0" step="any" inputmode="decimal" value="${l.q == null ? "" : esc(l.q)}"></label>
    <label><span class="oc-t">Precio neto pactado (obligatorio para enviar)</span><input class="oc-in" data-p="${i}" type="number" min="0" step="any" inputmode="decimal" value="${l.precio == null || l.precio === "" ? "" : esc(l.precio)}" placeholder="${p && p.costo > 0 ? "costo ref. " + fm(p.costo) : "sin costo"}"></label>
    <div class="oc-nt" data-nt="${i}">${pr.p == null ? "—" : fm(q * pr.p)}${pr.ref ? " · ref." : ""}</div><button type="button" class="oc-b oc-x" data-oc="quitar" data-i="${i}" aria-label="Quitar ${esc(l.nom || l.cod)}">Quitar</button></div>`;
}
function pintarTot() {
  const t = totales(ED.d), a = $("ocTot"), n = $("ocTotNota"), top = $("ocTotTop"); if (!a) return;
  if (top) { const Lq = ED.d.lineas.filter(l => Number(l.q) > 0), fp = Lq.filter(l => l.precio == null || l.precio === "").length;   /* mismo totales() que el guardado: suma TODA la orden, filtrada o no */
    top.innerHTML = `<div class="r1"><span>${Lq.length} ${Lq.length === 1 ? "línea" : "líneas"} con cantidad · ${fn(t.unid)} u</span><span class="${fp ? "fa" : "fo"}">${fp ? "Faltan precios: " + fp + (fp === 1 ? " línea" : " líneas") : "Precios completos"}</span></div>
      <div class="r2"><span>Neto <b>${fm(t.neto)}</b></span><span>IVA ${Math.round(IVA() * 100)} % <b>${fm(t.iva)}</b></span><span>Total <b>${fm(t.total)}</b></span></div>`; }
  a.innerHTML = `<span>${t.lineas} línea(s) · ${fn(t.unid)} u</span><span>Neto <b>${fm(t.neto)}</b></span><span>IVA ${Math.round(IVA() * 100)} % <b>${fm(t.iva)}</b></span><span>Total <b>${fm(t.total)}</b></span>`;
  if (n) n.textContent = (faltaPrecio(ED.d) ? "El precio pactado es obligatorio para enviar: faltan " + faltaPrecio(ED.d) + " línea(s). El borrador se puede guardar incompleto. " : "") + (t.ref ? t.ref + " línea(s) sin precio pactado usan el último costo (costo referencial) solo para estimar. " : "") + (t.sin ? t.sin + " línea(s) sin precio ni costo no suman al total." : "");
  ED.d.lineas.forEach((l, i) => { const e = document.querySelector('#ocLineas [data-nt="' + i + '"]'); if (e) { const pr = precioLinea(l); e.textContent = pr.p == null ? "—" : fm((Number(l.q) || 0) * pr.p) + (pr.ref ? " · ref." : ""); } });
}
function validarED() {
  const d = ED.d, L = [], er = []; const dup = new Set();
  if (!String(d.prov).trim()) er.push("Escribe el proveedor.");
  if (!okF(d.fecha)) er.push("Revisa la fecha de la orden."); if (!okF(d.prometida)) er.push("Escribe la fecha prometida de llegada."); else if (okF(d.fecha) && d.prometida < d.fecha) er.push("La fecha prometida no puede ser anterior a la fecha de la orden.");
  d.lineas.forEach((l, i) => { const q = Number(l.q); if (!(q > 0)) return;   /* sin unidades: la línea no se guarda */
    if (Math.abs(q * 100 - Math.round(q * 100)) > 1e-6) er.push("Línea " + (i + 1) + ": usa hasta 2 decimales en las unidades.");
    if (l.precio != null && l.precio !== "") { const p = Number(l.precio); if (!(p >= 0) || Math.abs(p * 1e4 - Math.round(p * 1e4)) > 1e-6) er.push("Línea " + (i + 1) + ": el precio no es válido."); }
    if (dup.has(l.cod)) er.push("El producto " + l.cod + " está repetido."); dup.add(l.cod);
    const x = { cod: String(l.cod) }; if (l.nom) x.nom = String(l.nom).slice(0, 120); x.q = q; if (l.precio != null && l.precio !== "") x.precio = Number(l.precio); if (l.bonif != null && l.bonif !== "") x.bonif = Number(l.bonif); L.push(x); });
  if (!L.length) er.push("Agrega al menos un producto con unidades."); if (L.length > 80) er.push("Máximo 80 productos por orden.");
  return { er, L };
}
function guardarED() {
  if (!POR()) { ED.msg = "Primero escribe tu nombre (arriba)."; ED.err = true; ST.sinNombre = true; render(); const i = $("ocPor"); if (i) i.focus(); return; }
  const V = validarED(), d = ED.d; ED.motivo = ($("ocMot") || {}).value != null ? $("ocMot").value : ED.motivo;
  const env = !ED.nuevo && ED.estado !== "borrador", prov = provCanon(d.prov);
  const cambiaFondo = !ED.nuevo && ED.base && (ED.base.prov !== prov || ED.base.fecha !== d.fecha || ED.base.prometida !== d.prometida || ED.base.destino !== d.destino || JSON.stringify(ED.base.lineas) !== JSON.stringify(V.L));
  if (env && cambiaFondo && String(ED.motivo).trim().length < 3) V.er.push("Escribe el motivo del cambio (mínimo 3 letras).");
  if (env && V.L.some(x => x.precio == null)) V.er.push("Una orden enviada necesita el precio pactado en todas las líneas.");
  if (V.er.length) { ED.msg = V.er[0] + (V.er.length > 1 ? " (y " + (V.er.length - 1) + " cosa(s) más)" : ""); ED.err = true; const m = $("ocMsg"); if (m) { m.textContent = ED.msg; m.className = "oc-msg e"; } return; }
  const datos = { prov, fecha: d.fecha, prometida: d.prometida, destino: d.destino, lineas: V.L, refProv: String(d.refProv).trim() || null, nota: String(d.nota).trim() || null };
  if (ED.nuevo) datos.estado = "borrador";
  let datosEnv = datos;   /* orden existente: se envía SOLO lo que cambió, para no pisar lo que otra persona haya cambiado en otros campos */
  if (!ED.nuevo && ED.base) { const bs = ED.base, nz = v => (v == null || v === "") ? null : v; datosEnv = {}; Object.keys(datos).forEach(k => { if (JSON.stringify(nz(datos[k])) !== JSON.stringify(nz(bs[k]))) datosEnv[k] = datos[k]; }); }
  encolar("guardar", ED.id, datosEnv, env && cambiaFondo ? String(ED.motivo).trim() : "");
  UI.vista = "detalle"; UI.id = ED.id; ED = null; render();
}
/* ---------- render ---------- */
function vista() { return PROVMODO || UI.vista === "contactos" ? (CT ? vCtEd() : vCtLista()) : UI.vista === "cruce" ? vCruce() : UI.vista === "editor" && ED ? vEditor() : UI.vista === "detalle" ? vDetalle() : vLista(); }
function render() {
  if (!BOX) return; css(); HOY = (DAT && okF(DAT.hoy) && DAT.hoy) || hoyChile();
  const y = window.scrollY;
  BOX.innerHTML = `<div id="ocApp">${hTop()}${hNombre()}${hAvisos()}${vista()}</div>`;
  if (UI.vista === "editor" && ED) pintarTot();
  try { window.scrollTo(0, y); } catch (e) {}
}
const avisarEstado = () => { const e = $("ocEst"); if (e) e.textContent = textoEstado(); };
function refrescar() { if (UI.vista === "cruce" && document.activeElement && document.activeElement.id === "crQ") { avisarEstado(); pintarCr(); return; }
  if (UI.vista === "editor" || (UI.vista === "contactos" && CT)) { avisarEstado(); return; }
  if (UI.vista === "contactos" && document.activeElement && document.activeElement.id === "ctQ") { avisarEstado(); pintarCtLista(); return; }   /* no quitar el foco del buscador */
  render(); }
function pintar(box) {
  if (BOX && BOX !== box) BOX.innerHTML = "";   /* Logística: cada pantalla tiene su sección; sin ids repetidos de la otra */
  BOX = box; css(); montar();
  if (PROVMODO) { PROVMODO = false; CT = null; if (PROVPREV) { UI.vista = PROVPREV.vista; UI.id = PROVPREV.id; } PROVPREV = null; }   /* vuelve de «Proveedores» a donde estaba en las órdenes */
  if (UI.vista === "editor" && !ED) UI.vista = "lista";
  if (UI.vista === "contactos" && !CT) CTQ = CTQ || "";
  render(); if (UI.vista === "cruce") ambCargar(false);
  const viejo = !ST.ultimaLectura || Date.now() - ST.ultimaLectura > 60 * 1000;
  if (!DAT || !LEER || viejo) cargar(); else if (COLA.length) enviar();
  if (ENV.length) envProgramar(400);
}
/* ---------- Cruce con el Mayor (etapa 4c, 19-12-2026): SOLO LECTURA. Usa lo que ocLeer ya trae (cruce, indicadores, recepAl, cruceEstado); no escribe nada al servidor ---------- */
let CRQ = "", CRP = "", CRE = "", CRM = "", CRO = "est";   /* CRO: orden de la lista (est = por estado; alza = mayor alza de precio recibido vs pactado primero; baja = mayor baja primero) */
const CR = () => (LEER && LEER.cruce) || null, IND = () => (LEER && LEER.indicadores) || null;
const ESTCR = { "recibida": ["ok", "Recibida"], "recibida parcial": ["pa", "Recibida parcial"], "atrasada": ["at", "Atrasada"], "en espera de datos": ["es", "En espera de datos"], "enviada": ["en", "Enviada, sin recepción"], "de más": ["dm", "Recibida de más"], "cerrada": ["ce", "Cerrada"], "cerrada con faltante": ["cf", "Cerrada con faltante"] };
const ORDEN_EST = ["atrasada", "en espera de datos", "recibida parcial", "enviada", "de más", "cerrada con faltante", "recibida", "cerrada"];
const tolQ = q => Math.max(1, q * 0.02);   /* = ocTolQ_ del script: línea completa con 98 % o a 1 unidad */
const crPar = () => { const P = (LEER && LEER.parametros) || {}; return { aviso: Number(P.avisoPrecioPct) || 2, grac: Number(P.tolerancia) || 0, aT: Number(P.aTiempo) || 1 }; };
const pc = n => n == null ? "—" : String(Math.round(n * 10) / 10).replace(".", ",") + " %";
const nParte = pk => String(pk || "").split("|")[0] || "—";
const nomP = c => (PROD[c] && PROD[c].nom) || c;
function crFilas() {
  const C = CR(); if (!C) return []; const q = normD(CRQ), out = [];
  Object.keys(C.porOc || {}).forEach(id => { const x = C.porOc[id]; if (!(x.estadoG === "enviada" || x.estadoG === "cerrada")) return;
    const marcas = [...new Set(x.lineas.map(l => marcaDeP(PROD[l.cod])))];
    if (CRP && x.prov !== CRP) return; if (CRE && x.estado !== CRE) return; if (CRM && !marcas.includes(CRM)) return;
    if (q && !normD([x.num, x.prov, marcas.join(" "), x.entregas.map(z => nParte(z[6]) + " " + z[2]).join(" "), x.facturas.map(f => f[0]).join(" "), x.lineas.map(l => l.cod + " " + nomP(l.cod)).join(" ")].join(" ")).includes(q)) return;
    out.push({ id, x, marcas }); });
  const dPr = f => { const d = f.x.lineas.map(l => l.difPrecioPct).filter(v => v != null); return d.length ? (CRO === "baja" ? Math.min.apply(null, d) : Math.max.apply(null, d)) : null; };
  if (CRO === "alza" || CRO === "baja") { const sg = CRO === "baja" ? 1 : -1; out.forEach(f => { f.dp = dPr(f); }); out.sort((a, b) => a.dp == null ? (b.dp == null ? 0 : 1) : b.dp == null ? -1 : sg * (a.dp - b.dp) || String(a.x.num).localeCompare(String(b.x.num))); return out; }
  return out.sort((a, b) => (ORDEN_EST.indexOf(a.x.estado) + 1 || 99) - (ORDEN_EST.indexOf(b.x.estado) + 1 || 99) || String(a.x.p0).localeCompare(String(b.x.p0)) || String(a.x.num).localeCompare(String(b.x.num)));
}
function atrasoTxt(x) {
  if (!x.vence || x.vence >= HOY || ["recibida", "cerrada", "de más", "cerrada con faltante"].includes(x.estado)) return "";
  const n = dif(HOY, x.vence); return x.atrasada ? n + " día(s) de atraso (venció el " + dmy(x.vence) + ")" : x.enEspera ? "venció el " + dmy(x.vence) + " (el Mayor aún no lo cubre)" : "pasó la fecha prometida hace " + n + " día(s)";
}
const pactadoDe = (id, l) => { const o = id && srv(id), ln = o && o.d && (o.d.lineas || []).find(z => String(z.cod) === String(l.cod) && z.precio != null && z.precio !== ""); return ln ? Number(ln.precio) : (l.costoRec != null && l.difPrecioPct != null ? Math.round(l.costoRec / (1 + l.difPrecioPct / 100)) : null); };
function crDetalleHtml(x, id) {
  const par = crPar();
  const dpL = l => l.difPrecioPct == null ? null : Number(l.difPrecioPct);   /* 21-12-2026: con «Ordenar por» alza/baja las líneas del detalle siguen el mismo orden de precio (sin diferencia al final); por estado se conserva el orden de la orden */
  const lin = (CRO === "alza" || CRO === "baja") ? x.lineas.map((l, i) => ({ l, i })).sort((a, b) => { const p = dpL(a.l), q = dpL(b.l); return p == null ? (q == null ? a.i - b.i : 1) : q == null ? -1 : (CRO === "baja" ? p - q : q - p) || a.i - b.i; }).map(z => z.l) : x.lineas;
  const filas = lin.map(l => { const tq = tolQ(l.q);
    const pend = l.pend > tq ? `<b class="oc-mal">${fn(l.pend)}</b><small class="oc-mal">fuera de la tolerancia</small>` : l.pend > 0 ? `${fn(l.pend)}<small>dentro de la tolerancia (${fn(tq)} u)</small>` : "0";
    const mas = l.deMas > tq ? `<b class="oc-mal">${fn(l.deMas)}</b><small class="oc-mal">fuera de la tolerancia</small>` : l.deMas > 0 ? `${fn(l.deMas)}<small>dentro de la tolerancia</small>` : "0";
    const pr = l.costoRec == null ? "—" : fm(l.costoRec) + (l.difPrecioPct == null ? "" : `<small${l.avisoPrecio ? ' class="oc-mal"' : ""}>${l.difPrecioPct > 0 ? "+" : ""}${String(l.difPrecioPct).replace(".", ",")} % vs pactado${l.avisoPrecio ? " · sobre el " + par.aviso + " %" : ""}</small>`);
    return `<tr><td>${esc(nomP(l.cod))}<small>${esc(l.cod)}</small></td><td class="n">${fn(l.q)}</td><td class="n">${fn(l.rec)}</td><td class="n">${pend}</td><td class="n">${mas}</td><td class="n">${pr}</td><td class="n">${(pa => pa == null ? "—" : fm(pa))(pactadoDe(id, l))}</td></tr>`; }).join("");
  const ent = x.entregas.length ? `<ul class="oc-hi">${x.entregas.map(z => `<li><b>${dmy(z[1])}</b> · parte N° ${esc(nParte(z[6]))} · ${esc(nomP(z[2]))} · ${fn(z[3])} u · calce <span class="oc-nv">${esc(z[4] === "manual" ? "Manual" : z[4])}</span>${z[5] ? " · bonificada" : ""}</li>`).join("")}</ul>` : `<p class="oc-sub">Aún no hay partes de entrada calzadas con esta orden.</p>`;
  const fac = x.facturas.length ? `<ul class="oc-hi">${x.facturas.map(f => `<li>Factura N° ${esc(f[0])} · ${dmy(f[1])} · total ${fm(f[2])} con IVA · calce parte ↔ factura (nivel B): <span class="oc-nv">${esc(f[3] || "—")}</span></li>`).join("")}</ul>` : `<p class="oc-sub">Sin factura calzada todavía (nivel B).</p>`;
  return `<div class="oc-tw"><table><thead><tr><th>Producto</th><th class="n">Pedidas</th><th class="n">Recibidas</th><th class="n">Pendientes</th><th class="n">De más</th><th class="n">Costo recibido</th><th class="n">Pactado</th></tr></thead><tbody>${filas}</tbody></table></div>
    ${x.noPedido > 0 ? `<p class="oc-sub oc-mal">Llegaron ${fn(x.noPedido)} u de productos que no estaban en la orden.</p>` : ""}${x.bonifSinPedir > 0 ? `<p class="oc-sub">Bonificadas sin pedir: ${fn(x.bonifSinPedir)} u (no cuentan como «de más»).</p>` : ""}
    <h4>Partes de entrada</h4>${ent}<h4>Facturas</h4>${fac}
    <p class="oc-sub">Plazo: ${x.plazoDias == null ? "sin primera recepción" : x.plazoDias + " día(s) hábil(es) del envío a la primera recepción"}${x.aTiempo == null ? "" : x.aTiempo ? " · llegó a tiempo" : " · fuera de plazo"}. Tolerancias: línea completa con 98 % o a 1 unidad de lo pedido; aviso de precio sobre ${par.aviso} %; atraso ${par.grac ? "con " + par.grac + " día(s) hábil(es) de gracia" : "sin días de gracia"}, y solo si el Mayor cubre la fecha.</p>`;
}
function difMax(x) {   /* línea con la mayor diferencia de precio (valor absoluto) de una orden del cruce, o null (Excel del cruce, 21-12-2026) */
  const L = (x.lineas || []).filter(l => l.difPrecioPct != null); if (!L.length) return null;
  return L.reduce((a, l) => Math.abs(l.difPrecioPct) > Math.abs(a.difPrecioPct) ? l : a, L[0]);
}
function prLinea(x) {   /* costo recibido contra pactado, a nivel de orden: la línea con la mayor diferencia (en valor absoluto) */
  const L = x.lineas.filter(l => l.difPrecioPct != null); if (!L.length) return "";
  const m = L.reduce((a, l) => Math.abs(l.difPrecioPct) > Math.abs(a.difPrecioPct) ? l : a, L[0]), sg = m.difPrecioPct > 0 ? "+" : "";
  return `<div class="oc-r2 oc-pr">Costo recibido vs pactado: <b${m.avisoPrecio ? ' class="oc-mal"' : ""}>${sg}${String(m.difPrecioPct).replace(".", ",")} %</b> (${esc(nomP(m.cod))})</div>`;
}
function crCard(f) {
  const x = f.x, k = (ESTCR[x.estado] || ["bo"])[0], et = (ESTCR[x.estado] || [0, x.estado])[1], niv = [...new Set(x.entregas.filter(z => !z[5]).map(z => z[4] === "manual" ? "Manual" : z[4]))], at = atrasoTxt(x);
  const fa = x.facturas.map(q => "N° " + q[0]).join(", "), pk = [...new Set(x.entregas.map(z => nParte(z[6])))].filter(v => v !== "—").join(", ");
  return `<details class="oc-cx ${k}" data-cr="${esc(f.id)}"><summary><div class="oc-r1"><b>${esc(x.num || "Sin número")} · ${esc(x.prov)}</b><span class="oc-est ${k}">${esc(et)}</span></div>
    <div class="oc-r2">Enviada ${dmy(x.env)} · prometida ${dmy(x.p0)}${x.vence && x.vence !== x.p0 ? " (con gracia hasta " + dmy(x.vence) + ")" : ""} · ${esc(x.destino)}</div>
    <div class="oc-r2">Pedidas ${fn(x.pedidas)} u · recibidas ${fn(x.recibidas)} u (${pc(x.pct)})${x.deMas > 0 ? " · de más " + fn(x.deMas) + " u" : ""}${at ? ' · <span class="oc-mal">' + esc(at) + "</span>" : ""}${x.origen === "contada" ? ' · <span class="oc-nv" title="Defontana todavía no tenía recepción de esta orden">dato: contado en bodega</span>' : ""}</div>
    ${prLinea(x)}<div class="oc-r2">Calce: ${niv.length ? niv.map(n => `<span class="oc-nv">${esc(n)}</span>`).join(" ") : "sin recepciones calzadas"}${pk ? " · parte N° " + esc(pk) : ""} · ${fa ? "factura " + esc(fa) : "sin factura calzada"}</div></summary><div class="oc-cxi">${crDetalleHtml(x, f.id)}</div></details>`;
}
function crSinOc() {
  const C = CR(), q = normD(CRQ);
  const S = (C.sinOc || []).filter(r => (!CRP || r[5] === CRP) && (!CRM || marcaDeP(PROD[r[1]]) === CRM) && (!q || normD([r[1], nomP(r[1]), r[5], nParte(r[6])].join(" ")).includes(q)));
  let h = `<div class="oc-c"><h3>Recepciones sin OC</h3><p class="oc-sub">Mercadería que llegó (últimos ${C.sinOcDias || 120} días) y no calza con ninguna orden enviada. No castiga al proveedor: no cuenta en Plazo ni en Fill rate. ${S.length} recepción(es).</p>`;
  if (!S.length) return h + `<p class="oc-sub">Ninguna recepción sin orden con este filtro.</p></div>`;
  h += `<div class="oc-tw"><table><thead><tr><th>Fecha</th><th>Producto</th><th class="n">Unidades</th><th>Proveedor</th><th>Parte</th><th>Destino</th></tr></thead><tbody>${S.slice(0, 30).map(r => `<tr><td>${dmy(r[2])}</td><td>${esc(nomP(r[1]))}<small>${esc(r[1])}${r[7] ? " · " + esc(r[7]) : ""}</small></td><td class="n">${fn(r[3])}</td><td>${esc(r[5] || "—")}</td><td>${esc(nParte(r[6]))}</td><td>${r[4] ? "Tienda" : "Distribuidora"}</td></tr>`).join("")}</tbody></table></div>`;
  return h + (S.length > 30 ? `<p class="oc-sub">Se muestran las primeras 30; el Excel trae las ${S.length}.</p>` : "") + `</div>`;
}
const medi = a => { const s = a.slice().sort((p, q) => p - q), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
function crMes() {   /* mismo criterio del script, sobre las OC cuya fecha prometida cae en el mes de hoy */
  const C = CR(), mes = HOY.slice(0, 7), tope = C.hasta || HOY, G = {};
  Object.keys(C.porOc || {}).forEach(id => { const o = C.porOc[id]; if (!(o.estadoG === "enviada" || o.estadoG === "cerrada") || !o.env || !o.p0 || o.p0.slice(0, 7) !== mes) return;
    const g = G[o.prov] = G[o.prov] || { prov: o.prov, n: 0, aT: 0, aN: 0, dias: [], fq: 0, fr: 0, comp: 0, compN: 0, nC: 0 }; g.n++; if (o.origen === "contada") g.nC++;   /* origen del dato (21-12-2026): «contada» = Defontana aún sin recepción, avanzó con lo contado en bodega */
    if (o.aTiempo != null) { g.aN++; if (o.aTiempo) g.aT++; } if (o.plazoDias != null) g.dias.push(o.plazoDias);
    if (o.estadoG === "cerrada" || masH(o.p0, 10) <= tope) o.lineas.forEach(l => { g.fq += l.q; g.fr += Math.min(l.rec, l.q); });
    if (o.completaPrimera != null) { g.compN++; if (o.completaPrimera) g.comp++; } });
  return Object.keys(G).sort((a, b) => a.localeCompare(b)).map(k => { const g = G[k]; return { prov: g.prov, oc: g.n, nC: g.nC, pctAT: g.aN ? g.aT / g.aN * 100 : null, med: medi(g.dias), fill: g.fq ? g.fr / g.fq * 100 : null, comp: g.compN ? g.comp / g.compN * 100 : null }; });
}
const origenTxt = (nC, n) => nC > 0 ? `<span class="oc-nv" title="Defontana todavía no tenía recepción de esas órdenes: avanzaron con lo contado en bodega">${nC} de ${n} contada${nC === 1 ? "" : "s"} en bodega</span>` : "Defontana";
function origenAcum(r) { const a = (r.plazo && r.plazo.casosContados) || 0, b = (r.cumple && r.cumple.casosContados) || 0; if (!a && !b) return "Defontana";
  return `<span class="oc-nv" title="Casos en que Defontana aún no tenía recepción y se usó lo contado en bodega">${[a ? a + " de " + ((r.plazo && r.plazo.casos) || 0) + " en plazo" : "", b ? b + " de " + ((r.cumple && r.cumple.casos) || 0) + " en fill rate" : ""].filter(Boolean).join(" · ")} con lo contado</span>`; }
function crIndHtml() {
  const I = IND(), C = CR(); if (!C) return "";
  const M = crMes().filter(r => !CRP || r.prov === CRP), mes = HOY.slice(5, 7) + "-" + HOY.slice(0, 4);
  const tM = M.length ? `<div class="oc-tw"><table><thead><tr><th>Proveedor</th><th class="n">OC</th><th class="n">A tiempo</th><th class="n">Plazo (días háb.)</th><th class="n">Fill rate</th><th class="n">Completas al 1.er envío</th><th class="n">Contado en bodega</th><th>Origen del dato</th></tr></thead><tbody>${M.map(r => `<tr><td>${esc(r.prov)}</td><td class="n">${r.oc}</td><td class="n">${pc(r.pctAT)}</td><td class="n">${r.med == null ? "—" : fn(r.med)}</td><td class="n">${pc(r.fill)}</td><td class="n">${pc(r.comp)}</td><td class="n">${(c => c ? pc(c.pct) + `<small>${c.n} orden(es)</small>` : "—")(contadoProv(r.prov))}</td><td>${origenTxt(r.nC, r.oc)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="oc-sub">Ninguna orden con fecha prometida en este mes.</p>`;
  const A = I ? Object.keys(I.porProv || {}).map(k => I.porProv[k]).filter(r => (!CRP || r.prov === CRP) && r.oc > 0).sort((a, b) => a.prov.localeCompare(b.prov)) : [];
  const tA = A.length ? `<div class="oc-tw"><table><thead><tr><th>Proveedor</th><th class="n">OC</th><th class="n">A tiempo</th><th class="n">Plazo mediana / P90</th><th class="n">Fill rate</th><th class="n">Completas al 1.er envío</th><th class="n">Nota plazo</th><th class="n">Nota fill</th><th>Origen del dato</th></tr></thead><tbody>${A.map(r => `<tr><td>${esc(r.prov)}${r.califica ? "" : "<small>pocos casos: sin nota</small>"}</td><td class="n">${r.oc}</td><td class="n">${pc(r.plazo.pctATiempo)}</td><td class="n">${r.plazo.mediana == null ? "—" : fn(r.plazo.mediana) + " / " + fn(r.plazo.p90)}</td><td class="n">${pc(r.cumple.fill)}</td><td class="n">${pc(r.cumple.pctCompletas)}</td><td class="n">${r.plazo.nota == null ? "—" : r.plazo.nota}</td><td class="n">${r.cumple.nota == null ? "—" : r.cumple.nota}</td><td>${origenAcum(r)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="oc-sub">Aún no hay órdenes enviadas con datos para medir.</p>`;
  return `<div class="oc-c"><h3>Plazo y Fill rate por proveedor</h3><h4>Este mes (${mes})</h4>${tM}<h4>Acumulado${I ? " · últimos " + I.ventana + " días hasta el " + dmy(I.hasta) : ""}</h4>${tA}
    <p class="oc-sub">${esc((I && I.nota) || "Plazo: días hábiles del envío a la primera recepción. Fill rate: unidades recibidas ÷ pedidas, sin bonificadas.")} Las recepciones sin OC no entran.</p></div>`;
}
function crCuerpo() {
  const F = crFilas(), cuentas = {}; F.forEach(f => { cuentas[f.x.estado] = (cuentas[f.x.estado] || 0) + 1; });
  const res = ORDEN_EST.filter(e => cuentas[e]).map(e => cuentas[e] + " " + (ESTCR[e][1]).toLowerCase()).join(" · ");
  return `<p class="oc-sub" id="crRes">${F.length} orden(es)${res ? " · " + esc(res) : ""}</p>${F.length ? F.map(crCard).join("") : `<div class="oc-c"><p class="oc-sub">Ninguna orden enviada coincide con el filtro.</p></div>`}${crSinOc()}${crIndHtml()}`;
}
function vCruce() {
  let h = `<div class="oc-c"><h3>Cruce con el Mayor</h3><p class="oc-sub">Cada orden enviada contra las partes de entrada del Mayor Auxiliar y las facturas del Libro Mayor. Solo lectura: esta pantalla no cambia ninguna orden.</p>
    <div class="oc-acc"><button type="button" class="oc-b" data-oc="xls-cruce">⬇ Excel del cruce</button><button type="button" class="oc-b" data-oc="cr-fin">← Volver a las órdenes</button></div><div class="oc-msg" id="ocMsg" role="status"></div></div>`;
  const C = CR(), al = (LEER && LEER.recepAl) || (C && C.al) || "";
  if (!LEER) return h + `<div class="oc-c"><p class="oc-sub">Cargando…</p></div>`;
  if (!C) return h + `<div class="oc-av" id="crSin">${esc(LEER.cruceEstado || "Aún no hay recepciones para el cruce (se arman al actualizar los datos de Drive).")}</div>`;
  const nEsp = Object.keys(C.porOc || {}).filter(id => C.porOc[id].enEspera).length, viejo = !al || dif(HOY, al) > 4;
  if (nEsp || viejo) h += `<div class="oc-av" id="crEspera" role="status"><b>En espera de datos.</b> El Mayor Auxiliar llega hasta el ${dmy(al)}${viejo && al ? " (hace " + dif(HOY, al) + " días: está desactualizado)" : ""}${!al ? " (sin fecha de datos)" : ""}. ${nEsp ? nEsp + " orden(es) con la fecha prometida vencida quedan «en espera de datos»: no se marcan atrasadas ni incompletas hasta que el Mayor cubra su fecha." : "Ninguna orden queda marcada como atrasada por falta de datos."}</div>`;
  const prov = [...new Set(Object.keys(C.porOc).map(i => C.porOc[i]).filter(o => o.estadoG === "enviada" || o.estadoG === "cerrada").map(o => o.prov).concat((C.sinOc || []).map(r => r[5]).filter(Boolean)))].sort((a, b) => a.localeCompare(b));
  const marcas = [...new Set(Object.keys(C.porOc).flatMap(i => C.porOc[i].lineas.map(l => marcaDeP(PROD[l.cod]))))].sort((a, b) => a.localeCompare(b));
  const est = ORDEN_EST.map(e => [e, ESTCR[e][1]]);
  h += `<div class="oc-fl"><label><span class="oc-t">Buscar (orden, factura, parte, producto)</span><input class="oc-in" id="crQ" value="${esc(CRQ)}" maxlength="60" autocomplete="off" placeholder="Ej.: OC-2026-0003 o N.º de factura"></label>
    <label><span class="oc-t">Proveedor</span><select class="oc-in" id="crP"><option value="">Todos</option>${prov.map(p => `<option value="${esc(p)}"${p === CRP ? " selected" : ""}>${esc(p)}</option>`).join("")}</select></label>
    <label><span class="oc-t">Marca</span><select class="oc-in" id="crM"><option value="">Todas</option>${marcas.map(p => `<option value="${esc(p)}"${p === CRM ? " selected" : ""}>${esc(p)}</option>`).join("")}</select></label>
    <label><span class="oc-t">Ordenar por</span><select class="oc-in" id="crO"><option value="est"${CRO === "est" ? " selected" : ""}>Estado del cruce</option><option value="alza"${CRO === "alza" ? " selected" : ""}>Mayor alza de precio (costo recibido vs pactado)</option><option value="baja"${CRO === "baja" ? " selected" : ""}>Mayor baja de precio</option></select></label>
    <label><span class="oc-t">Estado del cruce</span><select class="oc-in" id="crE"><option value="">Todos</option>${est.map(([k, t]) => `<option value="${esc(k)}"${k === CRE ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label></div>`;
  return h + `<div id="crCuerpo">${crCuerpo()}</div><div id="crAmb">${ambHtml()}</div>`;
}
function crBloqueDetalle(o) {
  const C = CR(), x = C && C.porOc && C.porOc[o.id]; if (o.d.estado !== "enviada" && o.d.estado !== "cerrada") return "";
  if (!C || !x) return `<div class="oc-cxd"><h4>Cruce con el Mayor</h4><p class="oc-sub">${esc((LEER && LEER.cruceEstado) || "Todavía no hay datos del cruce para esta orden.")}</p></div>`;
  const k = (ESTCR[x.estado] || ["bo"])[0], at = atrasoTxt(x);
  return `<div class="oc-cxd"><h4>Cruce con el Mayor</h4><p class="oc-sub"><span class="oc-est ${k}">${esc((ESTCR[x.estado] || [0, x.estado])[1])}</span> Recibidas ${fn(x.recibidas)} de ${fn(x.pedidas)} u (${pc(x.pct)})${at ? " · " + esc(at) : ""}. Datos del Mayor hasta el ${dmy((LEER && LEER.recepAl) || C.al)}.</p>${crDetalleHtml(x, o.id)}<button type="button" class="oc-b" data-oc="cruce">Ver todo el cruce</button></div>`;
}
/* ---------- Recepción contada contra lo pedido (mejora media 20-12-2026): SOLO LECTURA de recepcionLeer (script 2026-12-20.2, contrato docs/barras_contrato.md §5).
   Lo que cuenta la bodega con el lector (menú «Inventario y escáner» → Recepción) se ve aquí contra la orden: cumplimiento, diferencias, «fuera de la orden», quién contó y cuándo.
   No escribe nada al servidor ni toca la OC. Sin conexión: se muestra el último dato guardado en este equipo y se avisa. ---------- */
const RECMAX = 40;
const canonRec = r => ({ id: r.id, oc: r.oc, ocNum: r.ocNum || "", prov: r.prov || "", fecha: r.fecha || "", por: r.por || "", app: r.app || "", v: r.v || 0, mod: r.mod || "", nota: r.nota || "", lineas: Array.isArray(r.lineas) ? r.lineas.map(l => ({ cod: l.cod, nom: l.nom || "", pedido: Number(l.pedido) || 0, contado: Number(l.contado) || 0, diferencia: Number(l.diferencia) || 0, enOc: l.enOc !== false })) : [], resumen: r.resumen || null });
function recepGuardarCache() { const K = Object.keys(RECS).sort((a, b) => (RECS[b].t || 0) - (RECS[a].t || 0)); K.slice(RECMAX).forEach(k => { delete RECS[k]; }); lsS(LK.rec, RECS); }
function recepAplicar(rs, completo, id) {   /* completo = lectura de UNA orden (reemplaza); si no, mezcla por id de recepción (nunca pierde lo ya guardado) */
  const por = {}; rs.forEach(r => { if (r && r.oc) (por[r.oc] = por[r.oc] || []).push(canonRec(r)); });
  const ids = completo ? [id] : Object.keys(por);
  ids.forEach(k => { const nuevas = por[k] || [], viejo = RECS[k] ? RECS[k].rec : [];
    const m = new Map(); if (!completo) viejo.forEach(r => m.set(r.id, r)); nuevas.forEach(r => m.set(r.id, r));
    RECS[k] = { t: Date.now(), rec: [...m.values()], par: completo ? 0 : 1 }; });
  recepGuardarCache();
}
const recepSoporte = r => r && r.ok === false && /desconocid|no reconoc|unknown|no existe la acci/i.test(String(r.error || ""));
async function recepTodas() {   /* una lectura de las últimas 60 días: rellena la línea «contado» de la lista */
  if (RECTODAS && Date.now() - RECTODAS < 60 * 1000) return; RECTODAS = Date.now();
  const r = await api({ accion: "recepcionLeer" });
  if (r && r.ok && Array.isArray(r.recepciones)) { recepAplicar(r.recepciones, false); if (UI.vista === "lista") refrescar(); else if (UI.vista === "cruce") { if (typeof pintarCr === "function") pintarCr(); } else pintarRec(); }
}
async function recepCargar(id, forzar) {
  const o = OCS()[id]; if (!o || o.pend || o.nuevo || (o.d.estado !== "enviada" && o.d.estado !== "cerrada")) return;
  const S = RECST[id] || (RECST[id] = {}); if (S.cargando) return; if (!forzar && S.hecho && Date.now() - S.hecho < 15 * 1000) return;
  S.cargando = true; pintarRec();
  const r = await api({ accion: "recepcionLeer", oc: id });
  S.cargando = false; S.hecho = Date.now();
  if (r && r.ok && Array.isArray(r.recepciones)) { recepAplicar(r.recepciones, true, id); S.red = false; S.err = ""; }
  else if (r && (r.clave === false || r.permiso === false)) { S.red = false; S.err = r.error || "Sin permiso para ver las recepciones contadas."; }
  else if (recepSoporte(r)) { S.red = false; S.err = "El script de Google aún no guarda recepciones contadas (se actualiza solo dentro de la hora)."; }
  else { S.red = true; S.err = (r && r.error) || "Sin conexión."; }
  pintarRec();
}
function pintarRec() { if (UI.vista !== "detalle") return; const e = $("ocRecep"), o = OCS()[UI.id]; if (e && o) e.innerHTML = recepInner(o); }
const recepCola = id => { const c = lsG("barras-cola", []); return Array.isArray(c) ? c.filter(e => e && e.k === "recep" && e.d && e.d.ocId === id).length : 0; };
function recepResumen(R) {   /* suma de varias recepciones de la misma orden (cumplimiento = Σ mín(contado, pedido) ÷ Σ pedido) */
  const m = new Map(); R.forEach(r => r.lineas.forEach(l => { const x = m.get(l.cod) || { cod: l.cod, pedido: l.enOc ? l.pedido : 0, contado: 0, enOc: l.enOc }; x.contado += l.contado; if (l.enOc) { x.pedido = l.pedido; x.enOc = true; } m.set(l.cod, x); }));
  let ped = 0, ok = 0, falt = 0, sob = 0, fuera = 0; m.forEach(x => { if (x.enOc) { ped += x.pedido; ok += Math.min(x.contado, x.pedido); if (x.contado < x.pedido) falt += x.pedido - x.contado; else sob += x.contado - x.pedido; } else fuera += x.contado; });
  return { cumpl: ped > 0 ? Math.round(ok / ped * 1000) / 10 : null, falt, sob, fuera, ped, ok };
}
function contadoPct(id) { const C = RECS[id], o = OCS()[id]; if (!C || !C.rec.length || !o || (o.d.estado !== "enviada" && o.d.estado !== "cerrada")) return null; return recepResumen(C.rec).cumpl; }   /* % contado en bodega de una orden (null si nadie la contó) */
function contadoProv(prov) { const mes = HOY.slice(0, 7); let ped = 0, ok = 0, n = 0; Object.keys(OCS()).forEach(id => { const o = OCS()[id], C = RECS[id]; if (!o || o.d.prov !== prov || !C || !C.rec.length || (o.d.estado !== "enviada" && o.d.estado !== "cerrada") || String(o.d.prometida || "").slice(0, 7) !== mes) return; const x = recepResumen(C.rec); if (x.ped > 0) { ped += x.ped; ok += x.ok; n++; } }); return n ? { pct: Math.round(ok / ped * 1000) / 10, n } : null; }   /* contado en bodega de un proveedor este mes (Σ mín(contado, pedido) ÷ Σ pedido de sus órdenes con fecha prometida del mes y alguna recepción contada) */
function recepLinea(o) { const C = RECS[o.id]; if (!C || !C.rec.length || (o.d.estado !== "enviada" && o.d.estado !== "cerrada")) return ""; const x = recepResumen(C.rec); return x.cumpl == null ? "" : ` · contado en bodega ${pc(x.cumpl)}`; }
const recCls = c => c == null ? "" : c >= 98 ? "ok" : "pa";
function recepTabla(R) {
  const L = R.lineas, mal = L.filter(l => l.diferencia !== 0 || !l.enOc), bien = L.filter(l => l.diferencia === 0 && l.enOc);
  const fila = l => `<tr><td>${esc(l.nom || nomP(l.cod))}<small>${esc(l.cod)}${l.enOc ? "" : " · fuera de la orden"}</small></td><td class="n">${fn(l.pedido)}</td><td class="n">${fn(l.contado)}</td><td class="n${l.diferencia < 0 ? " oc-mal" : ""}">${l.diferencia > 0 ? "+" : ""}${fn(l.diferencia)}</td></tr>`;
  const tb = F => `<div class="oc-tw"><table><thead><tr><th>Producto</th><th class="n">Pedido</th><th class="n">Contado</th><th class="n">Diferencia</th></tr></thead><tbody>${F.map(fila).join("")}</tbody></table></div>`;
  return (mal.length ? tb(mal) : `<p class="oc-sub">Todo lo pedido llegó completo y no hay productos fuera de la orden.</p>`) + (bien.length ? `<details><summary class="oc-sub" style="cursor:pointer">Ver las ${bien.length} línea(s) completas</summary>${tb(bien)}</details>` : "");
}
function recepInner(o) {
  const S = RECST[o.id] || {}, C = RECS[o.id], R = C ? C.rec.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.mod).localeCompare(String(a.mod))) : [];
  let h = `<h4>Recepción contada en bodega</h4>`;
  const cola = recepCola(o.id);
  if (cola) h += `<div class="oc-av" id="ocRecCola" role="status">Este equipo tiene lo contado de esta orden sin enviar al servidor (${cola} envío(s) pendiente(s)). Aparecerá aquí cuando se envíe.</div>`;
  if (S.err && /permiso|clave|solo gerencia/i.test(S.err)) return h + `<div class="oc-av e" role="alert">${esc(S.err)}</div>`;
  if (S.err && !S.red) h += `<div class="oc-av e" role="alert">${esc(S.err)}</div>`;
  if (S.red) h += `<div class="oc-av" id="ocRecRed" role="status">Sin conexión: se muestra el último dato guardado en este equipo${C ? " (leído el " + esc(dmy(iso(C.t)) + " " + new Date(C.t).toTimeString().slice(0, 5)) + ")" : ", pero todavía no hay datos de esta orden"}. Puede haber conteos más nuevos.</div>`;
  if (S.cargando && !C) return h + `<p class="oc-sub">Leyendo lo contado…</p>`;
  if (!R.length) { h += S.err && !S.red ? "" : `<p class="oc-sub" id="ocRecVacia">${S.red && !C ? "" : "Todavía nadie ha contado esta orden con el lector (Inventario y escáner → Recepción)."}</p>`; return h + `<div class="oc-acc"><button type="button" class="oc-b" data-oc="rec-act" data-id="${esc(o.id)}"${S.cargando ? " disabled" : ""}>Actualizar</button></div>`; }
  const T = recepResumen(R);
  if (R.length > 1) h += `<p class="oc-sub"><span class="oc-est ${recCls(T.cumpl)}">${pc(T.cumpl)}</span> En total (suma de las ${R.length} recepciones): faltan ${fn(T.falt)} u · sobran ${fn(T.sob)} u · fuera de la orden ${fn(T.fuera)} u. Si dos personas contaron lo mismo, las cantidades se suman: revisar.</p>`;
  R.forEach(r => { const s = r.resumen || {};
    h += `<details class="oc-cx ${recCls(s.cumplimiento)}" open><summary><div class="oc-r1"><b>${esc(r.por || "—")} · contó el ${esc(dmy(r.fecha))}</b><span class="oc-est ${recCls(s.cumplimiento)}">${pc(s.cumplimiento)} cumplido</span></div>
      <div class="oc-r2">Actualizado ${esc(dmyh(r.mod))} · ${s.completos != null && s.productos != null ? s.completos + " de " + (s.productos - (s.fuera || 0)) + " línea(s) completas · " : ""}faltan ${fn(s.unidadesFaltantes)} u · sobran ${fn(s.unidadesSobrantes)} u · fuera de la orden ${fn(s.unidadesFuera)} u</div></summary>
      <div class="oc-cxi">${recepTabla(r)}${r.nota ? `<p class="oc-sub">Nota: ${esc(r.nota)}</p>` : ""}</div></details>`; });
  h += `<p class="oc-sub">Leído ${C && C.t ? esc(dmy(iso(C.t)) + " " + new Date(C.t).toTimeString().slice(0, 5)) : "—"}${C && C.par ? " (de las últimas 8 semanas; abre la orden para ver todo)" : ""}.</p>`;
  return h + `<div class="oc-acc"><button type="button" class="oc-b" data-oc="rec-act" data-id="${esc(o.id)}"${S.cargando ? " disabled" : ""}>Actualizar</button><button type="button" class="oc-b" data-oc="xls-rec" data-id="${esc(o.id)}">⬇ Excel de lo contado</button></div>`;
}
const recepHtml = o => (o.d.estado === "enviada" || o.d.estado === "cerrada") ? `<div class="oc-cxd" id="ocRecep">${recepInner(o)}</div>` : "";
function excelRecep(id) {
  const o = OCS()[id], C = RECS[id]; if (!o || !C || !C.rec.length) { msg("Todavía no hay recepciones contadas para exportar.", true); return; } if (typeof window.hwfXlsx !== "function") { msg("Falta el generador de Excel en esta app.", true); return; }
  const d = o.d, F = [["HWF · Recepción contada · Orden de compra " + (d.num || "")], ["Proveedor", d.prov], ["Estado de la orden", chip(o).t], []];
  C.rec.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach(r => { const s = r.resumen || {};
    F.push(["Contó", r.por, "Fecha", dmy(r.fecha), "Cumplimiento %", s.cumplimiento == null ? "" : s.cumplimiento]); F.push(["Producto", "Código", "Pedido", "Contado", "Diferencia", "En la orden"]);
    r.lineas.forEach(l => F.push([l.nom || nomP(l.cod), l.cod, l.pedido, l.contado, l.diferencia, l.enOc ? "sí" : "fuera de la orden"])); F.push([]); });
  try { bajar(window.hwfXlsx(F, "Recepción contada"), "Recepcion_contada_" + sano(d.num || d.prov) + ".xlsx"); msg("Excel generado.", false); } catch (e) { msg("No se pudo generar el Excel.", true); }
}
function pintarCr() { const e = $("crCuerpo"); if (e) e.innerHTML = crCuerpo(); }
/* ---------- Respaldo PDF de las órdenes enviadas y facturas ambiguas del cruce (21-12-2026): SOLO LECTURA (ocRespaldos y ocAmbiguas, script 2026-12-21.1, docs/barras_contrato.md §6).
   Ninguna de las dos escribe nada. 25-12-2026: «Elegir esta» vincula la factura con una de sus combinaciones y «Deshacer» la devuelve a la lista
   (ocVincularFactura, script 2026-12-25.1; solo Gerencia y Administración, con conexión; con un script anterior los botones no aparecen). Sin conexión se muestra el último dato guardado en este equipo y se avisa. ---------- */
const urlOk = u => /^https:\/\/[^\s"'<>]+$/i.test(String(u || ""));
async function respaldosCargar(forzar) {
  if (RSPST.cargando || (!forzar && RSPST.t && Date.now() - RSPST.t < 60 * 1000)) return; RSPST.cargando = true; RSPST.t = Date.now();
  const r = await api({ accion: "ocRespaldos", limite: 300 }); RSPST.cargando = false;
  if (r && r.ok && Array.isArray(r.respaldos)) { RSP = { t: Date.now(), total: Number(r.total) || r.respaldos.length, truncado: !!r.truncado, sinRespaldo: (Array.isArray(r.sinRespaldo) ? r.sinRespaldo : []).map(String).slice(0, 500),
      respaldos: r.respaldos.slice(0, 300).map(x => ({ url: String(x.url || ""), nombre: String(x.nombre || ""), num: String(x.num || ""), ocId: String(x.ocId || ""), fecha: String(x.fecha || ""), hora: String(x.hora || ""), prueba: !!x.prueba })) }; lsS(LK.rsp, RSP); RSPST.red = false; RSPST.err = ""; }
  else if (r && (r.clave === false || r.permiso === false)) { RSPST.red = false; RSPST.err = r.error || "Sin permiso para ver los respaldos."; }
  else if (recepSoporte(r)) { RSPST.red = false; RSPST.err = "El script de Google aún no trae los respaldos PDF (se actualiza solo dentro de la hora)."; }
  else RSPST.red = true;
  pintarRsp();
}
const rspDe = o => { if (!RSP) return null; const l = RSP.respaldos.filter(x => !x.prueba && urlOk(x.url) && ((x.ocId && x.ocId === o.id) || (x.num && o.d.num && x.num === o.d.num))); return l.length ? l[0] : null; };   /* más nuevos primero */
const rspEnlace = (x, cl) => `<a class="${cl || "oc-b"}" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" data-rsp="1">Ver respaldo PDF</a>`;
function rspHtml(o) {
  if (o.d.estado !== "enviada" && o.d.estado !== "cerrada") return ""; const x = rspDe(o); let h = "";
  if (x) h = `<p class="oc-sub">${rspEnlace(x)} PDF de lo que se envió al proveedor${x.fecha ? ", guardado el " + esc(dmy(x.fecha)) + (x.hora ? " " + esc(x.hora) : "") : ""}.</p>`;
  else if (RSP && o.d.num && RSP.sinRespaldo.includes(String(o.d.num))) h = `<p class="oc-sub">Esta orden no tiene respaldo PDF guardado (puede ser de antes de que se guardaran).</p>`;
  if (RSPST.err && !RSP) h += `<p class="oc-sub">${esc(RSPST.err)}</p>`;
  if (RSPST.red && (x || RSP)) h += `<p class="oc-sub" id="ocRspRed">Sin conexión: se muestra el último dato guardado en este equipo${RSP ? " (leído el " + esc(dmy(iso(RSP.t)) + " " + new Date(RSP.t).toTimeString().slice(0, 5)) + ")" : ""}.</p>`;
  return h;
}
function pintarRsp() { if (UI.vista === "detalle") { const e = $("ocRsp"), o = OCS()[UI.id]; if (e && o) e.innerHTML = rspHtml(o); } else if (UI.vista === "lista") refrescar(); }
async function ambCargar(forzar) {
  if (!ADM || AMBST.cargando || (!forzar && AMBST.t && Date.now() - AMBST.t < 30 * 1000)) return; AMBST.cargando = true; AMBST.t = Date.now(); pintarAmb();
  const r = await api({ accion: "ocAmbiguas", limite: 100 }); AMBST.cargando = false;
  if (r && r.ok && Array.isArray(r.ambiguas)) { AMB = { t: Date.now(), r: { total: Number(r.total) || r.ambiguas.length, baseV: String(r.baseV || ""), recepAl: String(r.recepAl || ""), nota: String(r.nota || ""), vincular: r.vincular === true, vinculadas: (Array.isArray(r.vinculadas) ? r.vinculadas : []).slice(0, 200).map(f => ({ factura: String(f.factura || ""), n: String(f.n == null ? "" : f.n), fecha: String(f.fecha || ""), total: Number(f.total) || 0, prov: String(f.prov || ""), v: Number(f.v) || 0, por: String(f.por || ""), mod: String(f.mod || ""), vigente: f.vigente !== false,
      partes: (Array.isArray(f.partes) ? f.partes : []).slice(0, 12).map(q => ({ num: String(q.num || ""), fecha: String(q.fecha || ""), neto: Number(q.neto) || 0 })) })), ambiguas: r.ambiguas.slice(0, 100).map(f => ({ factura: String(f.factura || ""), v: Number(f.v) || 0, n: String(f.n == null ? "" : f.n), fecha: String(f.fecha || ""), total: Number(f.total) || 0, prov: String(f.prov || ""),
      opciones: (Array.isArray(f.opciones) ? f.opciones : []).slice(0, 6).map(o => ({ dif: Number(o.dif) || 0, partes: (Array.isArray(o.partes) ? o.partes : []).slice(0, 12).map(q => ({ k: String(q.k || ""), num: String(q.num == null ? "" : q.num), fecha: String(q.fecha || ""), prov: String(q.prov || ""), neto: Number(q.neto) || 0, ocupadaPor: q.ocupadaPor ? String(q.ocupadaPor) : "" })) })) })) } }; lsS(LK.amb, AMB); AMBST.red = false; AMBST.err = ""; AMBST.sinSoporte = false; }
  else if (r && (r.clave === false || r.permiso === false)) { AMBST.red = false; AMBST.err = r.error || "Sin permiso para ver las facturas ambiguas."; }
  else if (recepSoporte(r)) { AMBST.red = false; AMBST.sinSoporte = true; }
  else if (r && r.ok === false && !r.red && !r.sinConexion) { AMBST.red = false; AMBST.err = r.error || "No se pudo leer la lista."; }
  else AMBST.red = true;
  pintarAmb();
}
function ambHtml() {
  if (!ADM) return ""; const R = AMB && AMB.r;
  let h = `<div class="oc-c" id="crAmbBox"><h3>Facturas ambiguas del cruce</h3><p class="oc-sub">Facturas del Libro Mayor que podrían calzar con más de una combinación de partes de entrada. ${R && R.vincular ? "Elige la correcta con «Elegir esta»; siempre se puede deshacer." : "Solo lectura."}</p>
    <div class="oc-acc"><button type="button" class="oc-b" data-oc="amb-act"${AMBST.cargando ? " disabled" : ""}>↻ Actualizar</button></div>`;
  if (AMBST.cargando) h += `<p class="oc-sub" role="status">Consultando…</p>`;
  if (AMBST.err) h += `<div class="oc-av e" role="alert">${esc(AMBST.err)}</div>`;
  if (AMBST.sinSoporte) h += `<div class="oc-av" role="status">El script de Google aún no trae esta lista (se actualiza solo dentro de la hora).${R ? " Se muestra lo último guardado." : ""}</div>`;
  if (AMBST.red) h += `<div class="oc-av" id="crAmbRed" role="status">Sin conexión: ${R ? "se muestra lo último guardado en este equipo (leído el " + esc(dmy(iso(AMB.t)) + " " + new Date(AMB.t).toTimeString().slice(0, 5)) + ")." : "todavía no hay datos guardados."}</div>`;
  if (!R) return h + `</div>`;
  if (AMBST.ok) h += `<div class="oc-av" id="crAmbOk" role="status">${esc(AMBST.ok)}</div>`;
  if (!R.ambiguas.length) return h + `<p class="oc-sub">${esc((!R.baseV && R.nota) || "No hay facturas ambiguas en el cruce.")}</p>${ambVincHtml(R)}</div>`;
  h += `<p class="oc-sub" id="crAmbRes">${R.total} factura(s) ambigua(s)${R.ambiguas.length < R.total ? " · se muestran las primeras " + R.ambiguas.length : ""}${R.recepAl ? " · datos del Mayor hasta el " + esc(dmy(R.recepAl)) : ""}</p>`;
  h += R.ambiguas.map(f => `<details class="oc-cx bo" data-amb="${esc(f.n)}"><summary><div class="oc-r1"><b>Factura N° ${esc(f.n)} · ${esc(f.prov || "—")}</b><span class="oc-est bo">${f.opciones.length} opción(es)</span></div><div class="oc-r2">${esc(dmy(f.fecha))} · total ${fm(f.total)}</div></summary>
    <div class="oc-cxi">${f.opciones.map((o, i) => `<p class="oc-sub"><b>Opción ${i + 1}${i === 0 ? " (la de menor diferencia)" : ""}</b> · diferencia ${fm(o.dif)}</p><ul class="oc-hi">${o.partes.map(q => `<li>Parte N° ${esc(q.num)} · ${esc(dmy(q.fecha))} · ${esc(q.prov || "—")} · neto ${fm(q.neto)}${q.ocupadaPor ? " · <span class=\"oc-mal\">ya usada por la factura " + esc(q.ocupadaPor.split("|").pop()) + "</span>" : ""}</li>`).join("")}</ul>${ambElegir(R, f, o, i)}`).join("") || `<p class="oc-sub">Sin combinaciones para mostrar.</p>`}</div></details>`).join("");
  return h + ambVincHtml(R) + `</div>`;
}
function pintarAmb() { const e = $("crAmb"); if (!e || UI.vista !== "cruce") return; const ab = [...e.querySelectorAll("details[open][data-amb]")].map(d => d.dataset.amb); e.innerHTML = ambHtml(); e.querySelectorAll("details[data-amb]").forEach(d => { if (ab.includes(d.dataset.amb)) d.open = true; }); }
/* botón de cada combinación, con confirmación en la misma pantalla */
function ambElegir(R, f, o, i) {
  if (!R.vincular || !f.factura || !o.partes.length || !o.partes.every(q => q.k)) return ""; const q = AMBST.conf, dis = AMBST.guardando || AMBST.cargando ? " disabled" : "";
  if (o.partes.some(x => x.ocupadaPor)) return `<p class="oc-sub">No se puede elegir: una de sus partes ya está usada.</p>`;
  if (q && q.f === f.factura && q.i === i) return `<div class="oc-av" role="alert">¿Vincular la factura ${esc(f.n)} con ${o.partes.length === 1 ? "la parte" : "las partes"} N° ${esc(o.partes.map(x => x.num).join(", "))}?<div class="oc-acc"><button type="button" class="oc-b p" data-oc="amb-si" data-id="${esc(f.factura)}"${dis}>${AMBST.guardando ? "Guardando…" : "Sí, vincular"}</button><button type="button" class="oc-b" data-oc="amb-no"${dis}>No</button></div></div>`;
  return `<div class="oc-acc"><button type="button" class="oc-b" data-oc="amb-elegir" data-id="${esc(f.factura)}" data-i="${i}"${dis}>Elegir esta</button></div>`;
}
function ambVincHtml(R) { const L = R.vinculadas || []; if (!L.length) return ""; const dis = AMBST.guardando || AMBST.cargando ? " disabled" : "";
  return `<h3 id="crVinc" style="margin-top:14px">Vinculadas a mano (${L.length})</h3>` + L.map(f => { const c = AMBST.conf && AMBST.conf.f === f.factura && AMBST.conf.i === -1;
    return `<div class="oc-cx" data-vinc="${esc(f.n)}" style="padding:10px 12px"><div class="oc-r1"><b>Factura N° ${esc(f.n)} · ${esc(f.prov || "—")}</b></div><div class="oc-r2">${f.fecha ? esc(dmy(f.fecha)) + " · total " + fm(f.total) + " · " : ""}Parte N° ${esc(f.partes.map(q => q.num).join(", "))}</div>
      <p class="oc-sub">Elegida por ${esc(f.por || "—")}${f.mod ? " el " + esc(dmyh(f.mod)) : ""}.${f.vigente ? "" : ` <span class="oc-mal">No rige: la factura o una de sus partes ya no está en los datos.</span>`}</p>
      ${!R.vincular ? "" : c ? `<div class="oc-av" role="alert">¿Deshacer el vínculo? La factura vuelve a la lista de ambiguas.<div class="oc-acc"><button type="button" class="oc-b p" data-oc="amb-si" data-id="${esc(f.factura)}"${dis}>${AMBST.guardando ? "Guardando…" : "Sí, deshacer"}</button><button type="button" class="oc-b" data-oc="amb-no"${dis}>No</button></div></div>`
        : `<div class="oc-acc"><button type="button" class="oc-b" data-oc="amb-elegir" data-id="${esc(f.factura)}" data-i="-1"${dis}>Deshacer</button></div>`}</div>`; }).join(""); }
/* guarda el vínculo (o lo deshace). No usa la cola: sin conexión avisa y no guarda. El opId se repite al reintentar lo mismo, así no se aplica dos veces */
async function ambGuardar(fk) {
  const R = AMB && AMB.r, q = AMBST.conf; if (!R || !q || q.f !== fk || AMBST.guardando) return;
  if (!POR()) { AMBST.conf = null; msg("Primero escribe tu nombre (arriba).", true); ST.sinNombre = true; render(); const i = $("ocPor"); if (i) i.focus(); return; }
  const des = q.i === -1, f = (des ? R.vinculadas : R.ambiguas).find(x => x.factura === fk), o = f && !des ? f.opciones[q.i] : null; if (!f || (!des && !o)) { AMBST.conf = null; return pintarAmb(); }
  const partes = des ? null : o.partes.map(x => x.k), clave = JSON.stringify([fk, partes, f.v]); if (!AMBST.op || AMBST.op.clave !== clave) AMBST.op = { clave, opId: uid("v") };
  AMBST.guardando = true; AMBST.err = ""; AMBST.ok = ""; pintarAmb(); const r = await api({ accion: "ocVincularFactura", factura: fk, partes, v: f.v, opId: AMBST.op.opId, por: POR() }); AMBST.guardando = false;
  if (!r || r.red || r.sinConexion) { AMBST.err = "Sin conexión: no se guardó. Intenta de nuevo."; return pintarAmb(); }
  AMBST.conf = null; AMBST.op = null;
  if (r.ok) { AMBST.ok = des ? "Vínculo deshecho: la factura " + f.n + " volvió a la lista." : "Factura " + f.n + " vinculada."; await ambCargar(true); leer(true); }
  else { const e = r.error || "No se pudo guardar el vínculo."; if (r.conflicto || /Actualiza la lista|ya está/.test(e)) await ambCargar(true); AMBST.err = e; pintarAmb(); }
}
function excelCruce() {
  const C = CR(); if (!C) { msg("Todavía no hay cruce para exportar.", true); return; } if (typeof window.hwfXlsx !== "function") { msg("Falta el generador de Excel en esta app.", true); return; }
  const F = [["HWF · Cruce de órdenes de compra con el Mayor · " + dmy(HOY)], ["Datos del Mayor hasta", dmy((LEER && LEER.recepAl) || C.al)], ["Filtro", [CRP || "todos los proveedores", CRM || "todas las marcas", CRE ? (ESTCR[CRE] || [0, CRE])[1] : "todos los estados", CRQ ? "búsqueda «" + CRQ + "»" : ""].filter(Boolean).join(" · ")], [],
    ["N.º OC", "Proveedor", "Estado del cruce", "Enviada", "Prometida", "Vence (con gracia)", "Días de atraso", "Pedidas", "Recibidas", "% recibido", "De más", "Niveles de calce", "Partes de entrada", "Facturas calzadas", "Plazo (días hábiles)", "A tiempo", "Mayor diferencia de precio (% costo recibido vs pactado)", "Producto de la mayor diferencia", "Contado en bodega (%)", "Origen del dato"]];
  crFilas().forEach(f => { const x = f.x; F.push([x.num, x.prov, (ESTCR[x.estado] || [0, x.estado])[1], dmy(x.env), dmy(x.p0), dmy(x.vence), x.atrasada && x.vence ? dif(HOY, x.vence) : "", x.pedidas, x.recibidas, x.pct, x.deMas,
    [...new Set(x.entregas.filter(z => !z[5]).map(z => z[4] === "manual" ? "Manual" : z[4]))].join(" "), [...new Set(x.entregas.map(z => nParte(z[6])))].join(" "), x.facturas.map(q => q[0] + " (" + (q[3] || "—") + ")").join(" · "), x.plazoDias == null ? "" : x.plazoDias, x.aTiempo == null ? "" : x.aTiempo ? "Sí" : "No", (m => m ? m.difPrecioPct : "")(difMax(x)), (m => m ? nomP(m.cod) : "")(difMax(x)), (c => c == null ? "" : c)(contadoPct(f.id)), x.origen === "contada" ? "Contado en bodega (Defontana sin recepción)" : x.origen === "defontana" ? "Defontana" : ""]); });
  F.push([], ["Recepciones sin OC (no castigan al proveedor)"], ["Fecha", "Código", "Producto", "Unidades", "Proveedor", "Parte", "Destino", "Motivo"]);
  const q = normD(CRQ); (C.sinOc || []).filter(r => (!CRP || r[5] === CRP) && (!CRM || marcaDeP(PROD[r[1]]) === CRM) && (!q || normD([r[1], nomP(r[1]), r[5], nParte(r[6])].join(" ")).includes(q))).forEach(r => F.push([dmy(r[2]), r[1], nomP(r[1]), r[3], r[5] || "", nParte(r[6]), r[4] ? "Tienda" : "Distribuidora", r[7] || ""]));
  F.push([], ["Indicadores · este mes"], ["Proveedor", "OC", "% a tiempo", "Plazo mediana (días hábiles)", "Fill rate %", "% completas al 1.er envío", "Contado en bodega %", "Origen del dato"]);
  crMes().filter(r => !CRP || r.prov === CRP).forEach(r => F.push([r.prov, r.oc, r.pctAT == null ? "" : Math.round(r.pctAT * 10) / 10, r.med == null ? "" : r.med, r.fill == null ? "" : Math.round(r.fill * 10) / 10, r.comp == null ? "" : Math.round(r.comp * 10) / 10, (c => c ? c.pct : "")(contadoProv(r.prov)), r.nC > 0 ? r.nC + " de " + r.oc + " OC con lo contado en bodega" : "Defontana"]));
  const I = IND(); if (I) { F.push([], ["Indicadores · acumulado últimos " + I.ventana + " días hasta " + dmy(I.hasta)], ["Proveedor", "OC", "% a tiempo", "Plazo mediana", "Plazo P90", "Fill rate %", "% completas al 1.er envío", "Nota plazo", "Nota fill rate", "Origen del dato"]);
    Object.keys(I.porProv || {}).map(k => I.porProv[k]).filter(r => r.oc > 0 && (!CRP || r.prov === CRP)).sort((a, b) => a.prov.localeCompare(b.prov)).forEach(r => F.push([r.prov, r.oc, r.plazo.pctATiempo == null ? "" : r.plazo.pctATiempo, r.plazo.mediana == null ? "" : r.plazo.mediana, r.plazo.p90 == null ? "" : r.plazo.p90, r.cumple.fill == null ? "" : r.cumple.fill, r.cumple.pctCompletas == null ? "" : r.cumple.pctCompletas, r.plazo.nota == null ? "" : r.plazo.nota, r.cumple.nota == null ? "" : r.cumple.nota, (a => a ? "Casos con lo contado en bodega: plazo " + a + ", fill rate " + r.cumple.casosContados : "Defontana")((r.plazo.casosContados || 0) + (r.cumple.casosContados || 0))])); }
  try { bajar(window.hwfXlsx(F, "Cruce con el Mayor"), "Cruce_OC_con_el_Mayor_" + HOY + ".xlsx"); msg("Excel generado.", false); } catch (e) { msg("No se pudo generar el Excel.", true); }
}
/* ---------- pantalla «Proveedores» (menú propio): la misma ficha de contactos, sin las órdenes ---------- */
function hTopProv() { return `<div class="oc-top"><h2>Proveedores</h2><div class="oc-acc"><button type="button" class="oc-b" data-oc="act">↻ Actualizar</button></div></div><p class="oc-sub" id="ocEst" role="status" aria-live="polite">${esc(textoEstado())}</p>`; }
function pintarProv(box) {
  if (BOX && BOX !== box) BOX.innerHTML = "";
  BOX = box; css(); montar();
  if (!PROVMODO) { PROVPREV = { vista: UI.vista, id: UI.id }; PROVMODO = true; CT = null; }
  UI.vista = "contactos"; CTQ = CTQ || "";
  render();
  const viejo = !ST.ultimaLectura || Date.now() - ST.ultimaLectura > 60 * 1000;
  if (!DAT || !LEER || viejo) cargar(); else if (COLA.length) enviar();
  if (ENV.length) envProgramar(400);
}
/* ================= Excel (solo .xlsx) ================= */
function bajar(bl, nombre) { const u = URL.createObjectURL(bl), a = document.createElement("a"); a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
const sano = s => String(s || "x").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "x";
function excelOc(id) {
  const o = OCS()[id]; if (!o) return; if (typeof window.hwfXlsx !== "function") { msg("Falta el generador de Excel en esta app.", true); return; }
  const d = o.d, n = d.lineas.length, F = [["HWF · Orden de compra " + (d.num || "(sin número aún)")], ["Proveedor", d.prov], ["Estado", chip(o).t], ["Destino", d.destino === "tienda" ? "Tienda" : "Distribuidora"],
    ["Fecha de la orden", dmy(d.fecha)], ["Fecha prometida", dmy(d.prometida)], ["Enviada", d.enviada ? dmyh(d.enviada) + (d.medio ? " · " + (MEDIOS[d.medio] || d.medio) : "") : "—"], ["Creada por", o.creadoPor || "—"], []];
  F.push(["Producto", "Código", "Unidades", "Precio neto", "Origen del precio", "Neto línea"]);
  /* valores ya calculados (el generador de Excel de las apps no guarda fórmulas) */
  d.lineas.forEach(l => { const pr = precioLinea(l), q = Number(l.q) || 0, v = pr.p == null ? 0 : Math.round(q * pr.p * 100) / 100;
    F.push([l.nom || (PROD[l.cod] && PROD[l.cod].nom) || l.cod, l.cod, q, pr.p == null ? "" : pr.p, pr.p == null ? "sin precio" : pr.ref ? "costo referencial" : "pactado", v]); });
  F.push([]); const T = totales(d), neto = T.neto, iva = T.iva;
  F.push(["Neto", "", "", "", "", neto]); F.push(["IVA " + Math.round(IVA() * 100) + " %", "", "", "", "", iva]); F.push(["Total", "", "", "", "", neto + iva]);
  try { bajar(window.hwfXlsx(F, "Orden de compra"), "Orden_de_compra_" + sano(d.num || d.prov) + ".xlsx"); msg("Excel generado.", false); } catch (e) { msg("No se pudo generar el Excel.", true); }
}
function excelLista() {
  if (typeof window.hwfXlsx !== "function") { msg("Falta el generador de Excel en esta app.", true); return; }
  const F = [["HWF · Órdenes de compra · " + dmy(HOY)], ["Filtro: " + (UI.fProv || "todos los proveedores") + " · " + ({ abiertas: "abiertas", todas: "todas" }[UI.fEst] || UI.fEst)], [],
    ["N.º OC", "Estado", "Proveedor", "Destino", "Fecha OC", "Enviada", "Prometida", "Líneas", "Unidades", "Neto", "IVA", "Total", "Creada por", "Último cambio por", "Contado en bodega (%)"]];
  filtradas().forEach(o => { const t = totales(o.d); F.push([o.d.num || "", chip(o).t, o.d.prov, o.d.destino === "tienda" ? "Tienda" : "Distribuidora", dmy(o.d.fecha), o.d.enviada ? dmyh(o.d.enviada) : "", dmy(o.d.prometida), t.lineas, t.unid, t.neto, t.iva, t.total, o.creadoPor || "", o.por || "", (c => c == null ? "" : c)(contadoPct(o.id))]); });
  try { bajar(window.hwfXlsx(F, "Órdenes de compra"), "Ordenes_de_compra_" + HOY + ".xlsx"); msg("Excel generado.", false); } catch (e) { msg("No se pudo generar el Excel.", true); }
}
function msg(t, err) { const m = $("ocMsg"); if (m) { m.textContent = t; m.className = "oc-msg" + (err ? " e" : ""); } else { ST.aviso = t; const e = $("ocEst"); if (e) e.textContent = t; } }
/* ================= acciones ================= */
function ver(id) { UI.vista = "detalle"; UI.id = id; PAN = null; ED = null; render(); try { window.scrollTo(0, 0); } catch (e) {} recepCargar(id); }
function panOk() {
  const o = OCS()[UI.id]; if (!o || !PAN) return;
  if (!POR()) { msg("Primero escribe tu nombre (arriba).", true); ST.sinNombre = true; render(); return; }
  const t = PAN.t, mot = ($("ocPanMot") || {}).value ? $("ocPanMot").value.trim() : "";
  if (t === "eliminar") { encolar("eliminar", o.id); PAN = null; UI.vista = "lista"; UI.id = null; render(); return; }
  if ((t === "enviar" || t === "reabrir") && faltaPrecio(o.d)) { msg("No se puede dejar la orden como enviada: faltan precios pactados en " + faltaPrecio(o.d) + " línea(s). Edita el borrador y escribe el precio de cada producto.", true); return; }
  if (t === "enviar") { encolar("guardar", o.id, { estado: "enviada", medio: ($("ocPanMedio") || {}).value || "otro" }); PAN = null; render(); return; }
  if (mot.length < 3) { PAN.mot = mot; const m = $("ocPanMot"); if (m) { m.focus(); m.setCustomValidity && m.setCustomValidity(""); } msg("Escribe el motivo (mínimo 3 letras).", true); return; }
  encolar("guardar", o.id, { estado: t === "cerrar" ? "cerrada" : t === "anular" ? "anulada" : "enviada" }, mot); PAN = null; render();
}
function agregarProducto(txt) {
  const v = String(txt || "").trim(); if (!v) return false; const cod = v.split(" · ")[0].trim();
  let p = PROD[cod] || ((DAT && DAT.productos) || []).find(x => norm(x.nom) === norm(v) || norm(x.cod) === norm(cod));
  if (!p) { const m = $("ocMsg"); if (m) { m.textContent = "No encontré ese producto: elige uno de la lista."; m.className = "oc-msg e"; } return false; }
  if (ED.d.lineas.some(l => l.cod === p.cod)) { const m = $("ocMsg"); if (m) { m.textContent = "Ese producto ya está en la orden."; m.className = "oc-msg e"; } return false; }
  if (ED.d.lineas.length >= 80) { const m = $("ocMsg"); if (m) { m.textContent = "Máximo 80 productos por orden."; m.className = "oc-msg e"; } return false; }
  ED.d.lineas.push({ cod: p.cod, nom: p.nom, q: p.sugerido > 0 && ED.d.destino !== "tienda" ? p.sugerido : "" }); ED.msg = ""; ED.err = false;
  if (ED.marca && marcaDeP(p) !== ED.marca) { ED.marca = ""; ED.msg = "El producto es de otra marca: se muestran todas las marcas para que lo veas."; }
  return true;
}
function elegirProveedor(v) {
  const d = ED.d, canon = provCanon(v), hay = d.lineas.some(l => Number(l.q) > 0);
  d.prov = canon; ED.marca = "";
  if (ED.autoProm || !okF(d.prometida)) { d.prometida = promSugerida(); ED.autoProm = true; }
  if (!hay && ED.autoLin && provInfo(canon)) { const S = sugeridoDe(provInfo(canon).prov, d.destino); if (S.length) { d.lineas = S; ED.msg = "Se cargó lo sugerido (" + S.length + " producto(s)): ajusta las unidades o quita lo que no quieras."; ED.err = false; } ED.autoLin = false; }
  render();
}
function clic(e) {
  const b = e.target.closest && e.target.closest("[data-oc]"); if (!b || !b.closest("#ocApp")) return; const a = b.dataset.oc, id = b.dataset.id;
  if (a === "ver") ver(id); else if (a === "lista") { UI.vista = "lista"; UI.id = null; ED = null; PAN = null; render(); }
  else if (a === "act") { cargar(); respaldosCargar(true); if (UI.vista === "cruce") ambCargar(true); }
  else if (a === "cruce") { PAN = null; ED = null; UI.vista = "cruce"; render(); try { window.scrollTo(0, 0); } catch (x) {} ambCargar(false); }
  else if (a === "amb-act") { AMBST.ok = ""; AMBST.conf = null; ambCargar(true); }
  else if (a === "amb-elegir") { AMBST.conf = { f: id, i: Number(b.dataset.i) }; AMBST.ok = ""; AMBST.err = ""; pintarAmb(); }
  else if (a === "amb-no") { AMBST.conf = null; pintarAmb(); }
  else if (a === "amb-si") ambGuardar(id);
  else if (a === "cr-fin") { UI.vista = "lista"; UI.id = null; render(); }
  else if (a === "xls-cruce") excelCruce();
  else if (a === "ct-lista") { if (UI.vista !== "contactos") CTORIG = UI.vista === "editor" || UI.vista === "detalle" ? { vista: UI.vista, id: UI.id } : { vista: "lista" }; CT = null; PAN = null; UI.vista = "contactos"; render(); try { window.scrollTo(0, 0); } catch (x) {} }
  else if (a === "ct-fin") { CT = null; if (CTORIG.vista === "editor" && ED) UI.vista = "editor"; else if (CTORIG.vista === "detalle" && OCS()[CTORIG.id]) { UI.vista = "detalle"; UI.id = CTORIG.id; } else { UI.vista = "lista"; UI.id = null; } render(); }
  else if (a === "ct-ver") { const p = provsCt().find(x => x.k === b.dataset.k); if (p) abrirCt(p.nombre, { vista: "contactos" }); }
  else if (a === "ct-ed") { if (ED && String(ED.d.prov).trim()) abrirCt(ED.d.prov, { vista: "editor" }); }
  else if (a === "ct-oc") { const o = OCS()[id || UI.id]; if (o) abrirCt(o.d.prov, { vista: "detalle", id: o.id, pan: b.dataset.pan === "1" }); }
  else if (a === "ct-ok") guardarCt(); else if (a === "ct-no") { if (CT) salirCt(CT.volver); }
  else if (a === "nueva") { PAN = null; nuevoED(null); UI.vista = "editor"; UI.id = ED.id; render(); try { window.scrollTo(0, 0); } catch (x) {} }
  else if (a === "editar") { const o = OCS()[id]; if (!o) return; PAN = null; nuevoED(o); UI.vista = "editor"; UI.id = id; render(); try { window.scrollTo(0, 0); } catch (x) {} }
  else if (a === "ed-no") { const id2 = ED && !ED.nuevo ? ED.id : null; ED = null; if (id2) { UI.vista = "detalle"; UI.id = id2; } else { UI.vista = "lista"; UI.id = null; } render(); }
  else if (a === "ed-ok") guardarED();
  else if (a === "quitar") { const i = Number(b.dataset.i); ED.d.lineas.splice(i, 1); render(); }
  else if (a === "sug") { const g = provInfo(ED.d.prov); if (!g) return; const S = sugeridoDe(g.prov, ED.d.destino, ED.marca); ED.autoLin = false;
    if (!S.length) { ED.msg = ED.marca ? "No hay productos sugeridos de la marca " + ED.marca + " hoy." : "Este proveedor no tiene productos con sugerido hoy."; ED.err = false; render(); return; }
    const ya = new Set(ED.d.lineas.map(l => l.cod)); let n = 0; S.forEach(x => { if (!ya.has(x.cod) && ED.d.lineas.length < 80) { ED.d.lineas.push(x); n++; } }); ED.msg = n ? "Se agregaron " + n + " producto(s) sugeridos." : "Lo sugerido ya estaba en la orden."; ED.err = false; render(); }
  else if (a === "enviada" || a === "cerrar" || a === "anular" || a === "reabrir" || a === "eliminar") { PAN = { id, t: a === "enviada" ? "enviar" : a }; render(); const m = $("ocPanMot") || $("ocPanMedio"); if (m) { try { m.focus(); } catch (x) {} } }
  else if (a === "correo") pedirCorreo(id || UI.id); else if (a === "env-ok") confirmarCorreo(); else if (a === "wa") abrirWa(id || UI.id);
  else if (a === "pan-ok") panOk(); else if (a === "pan-no") { PAN = null; render(); }
  else if (a === "xls-oc") excelOc(id || UI.id); else if (a === "xls-lista") excelLista();
  else if (a === "rec-act") recepCargar(id || UI.id, true); else if (a === "xls-rec") excelRecep(id || UI.id);
  else if (a === "por") { const v = ($("ocPor") || {}).value ? $("ocPor").value.trim() : ""; if (!v) return; lsS(LK.por, v.slice(0, 60)); ST.sinNombre = false; render(); if (COLA.length) enviar(); }
  else if (a === "oke") { ST.errGuardar = []; render(); }
  else if (a === "env-oke") { delete ENVR[id]; render(); }
  else if (a === "confl-ver") { const c = CONFL[Number(b.dataset.i)]; CONFL.splice(Number(b.dataset.i), 1); guardarCola(); if (c && (c.tipo || "oc") === "proveedor") abrirCt(nomDeFicha(c.id), { vista: "contactos" }); else if (c && c.actual) ver(c.id); else { UI.vista = "lista"; render(); } }
  else if (a === "confl-rep") { const i = Number(b.dataset.i), c = CONFL[i]; if (!c) return; CONFL.splice(i, 1); const act = c.actual ? c.actual.d : {}, d = Object.assign({}, c.datos);
    COLA.push({ opId: uid("o"), op: "guardar", tipo: c.tipo || "oc", id: c.id, datos: d, motivo: c.motivo || "", v: null, env: false }); guardarCola(); programar(100); render(); }
  else if (a === "confl-des") { CONFL.splice(Number(b.dataset.i), 1); guardarCola(); render(); }
}
function cambio(e) {
  const t = e.target; if (!t || !t.closest || !t.closest("#ocApp")) return; const id = t.id;
  if (id === "ocFp") { UI.fProv = t.value; lsS(LK.ui, { fProv: UI.fProv, fEst: UI.fEst }); render(); }
  else if (id === "ocFe") { UI.fEst = t.value; lsS(LK.ui, { fProv: UI.fProv, fEst: UI.fEst }); render(); }
  else if (id === "crP") { CRP = t.value; pintarCr(); }
  else if (id === "crE") { CRE = t.value; pintarCr(); }
  else if (id === "crO") { CRO = t.value === "alza" || t.value === "baja" ? t.value : "est"; pintarCr(); }
  else if (id === "crM") { CRM = t.value; pintarCr(); }
  else if (id === "ctSin") { CTSIN = !!t.checked; pintarCtLista(); }
  else if (!ED || UI.vista !== "editor") return;
  else if (id === "ocProv") elegirProveedor(t.value);
  else if (id === "ocMarca") { ED.marca = t.value; aplicarMarca(); }
  else if (id === "ocDest") { ED.d.destino = t.value; if (ED.autoProm) ED.d.prometida = promSugerida(); render(); }
  else if (id === "ocFecha") { ED.d.fecha = t.value; if (ED.autoProm && okF(t.value)) { ED.d.prometida = promSugerida(); render(); } }
  else if (id === "ocProm") { ED.d.prometida = t.value; ED.autoProm = false; ED.msg = ""; const w = $("ocMsg"); if (w) { w.textContent = ""; w.className = "oc-msg"; } if (okF(t.value) && (dow(t.value) === 0 || dow(t.value) === 6)) { if (w) w.textContent = "Ojo: esa fecha cae en fin de semana."; } }
  else if (id === "ocAdd") { if (agregarProducto(t.value)) render(); else t.value = ""; }
  else if (id === "ocTodos") { ED.todos = !!t.checked; render(); }
}
function entrada(e) {
  const t = e.target; if (!t || !t.closest || !t.closest("#ocApp")) return;
  if (UI.vista === "cruce") { if (t.id === "crQ") { CRQ = t.value; pintarCr(); } return; }
  if (UI.vista === "contactos") { if (t.id === "ctQ") { CTQ = t.value; pintarCtLista(); } else if (CT) { if (t.id === "ctCorreo") CT.correo = t.value; else if (t.id === "ctWa") CT.wa = t.value; else if (t.id === "ctNom") CT.contacto = t.value; else return; CT.msg = ""; CT.err = false; const m = $("ocMsg"); if (m) { m.textContent = ""; m.className = "oc-msg"; } pintarCtPrev(); } return; }
  if (!ED || UI.vista !== "editor") return;
  if (t.dataset.q != null) { const l = ED.d.lineas[Number(t.dataset.q)]; if (l) { l.q = t.value === "" ? "" : Number(t.value); pintarTot(); } }
  else if (t.dataset.p != null) { const l = ED.d.lineas[Number(t.dataset.p)]; if (l) { if (t.value === "") delete l.precio; else l.precio = Number(t.value); pintarTot(); } }
  else if (t.id === "ocRef") ED.d.refProv = t.value; else if (t.id === "ocNota") ED.d.nota = t.value; else if (t.id === "ocMot") ED.motivo = t.value;
}
let MONTADO = false;
function montar() { if (MONTADO) return; MONTADO = true; document.addEventListener("click", clic); document.addEventListener("change", cambio); document.addEventListener("input", entrada);
  window.addEventListener("online", () => { if (COLA.length) programar(500); if (ENV.length) envProgramar(500); });
  document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target && e.target.id === "ocPor") { e.preventDefault(); const b = document.querySelector('#ocApp [data-oc="por"]'); if (b) b.click(); } }); }
window.hwfOc = { pintar, pintarProv, cargar, abrirCt, validarCt, FICHAS, leer, enviar, despachar, textoWa, excelOc, excelLista, totales, estado: { get ENV() { return ENV; }, get ENVR() { return ENVR; }, get COLA() { return COLA; }, get CONFL() { return CONFL; }, get LEER() { return LEER; }, get DAT() { return DAT; }, ST, UI, get ED() { return ED; } } };
window.hwfOc.recepCargar = recepCargar; window.hwfOc.recepTodas = recepTodas; window.hwfOc.recepResumen = recepResumen;   /* mejora 20-12-2026 (lectura de recepciones contadas) */
})();
