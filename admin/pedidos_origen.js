/* HWF Administración / Gerencia · «Pedidos por origen» (pedido de Jorge 09-12-2026).
   Lo publica web/patch_pedidos_origen.py como <app>/pedidos_origen.js (se carga al abrir el menú; precacheado por el service worker).
   Una fila por pedido, con tres INGRESOS:
     app  = nota de pedido hecha por un vendedor en la app de Ventas     (acción del script «pedidosVer», filas que NO son B2B)
     b2b  = pedido que el cliente hace solo en el portal de clientes      (acción «pedidosVer», filas con origen B2B / N.º «B2B-…»)
     np   = NP de Defontana pendiente de facturar                        (BASE.cots de la app: [N.º, fecha, cliente, vendedor, cartera, cant, descripción, monto])
   Sin margen, sin costo, sin RUT, sin teléfono, sin observaciones ni productos: solo lo necesario para ordenar y cuadrar pedidos.
   Vistas (decisión de Jorge 10-12-2026): «Resumen por cliente», «Resumen por vendedor» (dentro de cada grupo, el origen: app de vendedores, NP Defontana,
   portal de clientes) y «Detalle por día y origen» (una fila por pedido, agrupable por día, origen, cliente o vendedor). No hay «tipo» de pedido:
   el resumen por cliente y por vendedor lo reemplaza. Los posibles duplicados se muestran APARTE y NO se restan por defecto.
   REGLA ANTI DOBLE CONTEO (explícita): (1) si una nota de la app o del portal ya está «En Defontana · NP n» y esa NP n aparece en las NP de
   Defontana, se cuenta UNA vez como la nota (la NP queda marcada «ya contada en <N.º>» y NO suma). (2) Si no hay vínculo pero la NP tiene el mismo
   cliente y un neto igual (±1 % o ±$1.000) a una nota no anulada de ±15 días, queda marcada «posible duplicado» y SÍ suma, pero se informa aparte
   «de los cuales posibles duplicados» para que se descuenten si Leslie los confirma. (3) Anulados se muestran y no suman.
   Venta neta sin IVA; distribuidora sin tienda (cartera «Tienda Hellywoof» y «CLIENTE BOLETA» quedan fuera).
   Sin datos embebidos: todo llega en tiempo de ejecución con la conexión de la app. */
(function () {
"use strict";
if (window.hwfPedOrigen) return;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nrm = s => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const fm = n => { n = Math.round(n || 0); return (n < 0 ? "−$" : "$") + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
const okF = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const T0 = s => { const p = s.split("-").map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); };
const iso = t => new Date(t).toISOString().slice(0, 10);
const add = (s, n) => iso(T0(s) + n * 864e5);
const dif = (a, b) => Math.round((T0(a) - T0(b)) / 864e5);
const dmy = s => okF(s) ? s.slice(8, 10) + "-" + s.slice(5, 7) + "-" + s.slice(0, 4) : "—";
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const dsem = s => DIAS[new Date(T0(s)).getUTCDay()];
const hoyCL = () => { try { return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago" }).format(new Date()); } catch (e) { return iso(Date.now()); } };
const lunes = s => add(s, -((new Date(T0(s)).getUTCDay() + 6) % 7));
const ING = { app: "App de vendedores", np: "NP Defontana", b2b: "Portal de clientes" };
const ING_O = ["app", "np", "b2b"];
const EST = { pen: "Pendiente", def: "En Defontana", fac: "Despachado / facturado", anu: "Anulado" };
const EST_O = ["pen", "def", "fac", "anu"];
const DIM = { cli: "Cliente", ven: "Vendedor", ing: "Ingreso", dia: "Día" };

/* ================= cálculo (puro; se prueba sin pantalla) ================= */
const grupoEtapa = e => ({ validado: "def", en_preparacion: "def", despachado: "fac", en_ruta: "fac", entregado: "fac", incidencia: "fac", anulado: "anu" })[e] || "pen";
const fNP = f => { const m = String(f || "").match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/); return m ? m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0") : (okF(String(f || "").slice(0, 10)) ? String(f).slice(0, 10) : ""); };
const esTienda = (cli, cart) => /BOLETA/.test(nrm(cli)) || /HELLY/.test(nrm(cart));
/* pv = lista de pedidosVer (null = no disponible); cots = filas de BASE.cots (null = no disponible) */
function armar(pv, cots) {
  const R = [], disp = { app: Array.isArray(pv), b2b: Array.isArray(pv), np: Array.isArray(cots) };
  (pv || []).forEach(p => { const b2b = p.b2b === true || /^B2B-/.test(String(p.num || "")); if (esTienda(p.cliente, p.cart)) return;
    const dia = okF(String(p.emision || "").slice(0, 10)) ? String(p.emision).slice(0, 10) : String(p.recibido || "").slice(0, 10), mn = String(p.estado || "").match(/NP\s+(\d+)/i);
    R.push({ id: (b2b ? "b2b:" : "app:") + (p.id || p.num), ing: b2b ? "b2b" : "app", num: String(p.num || ""), dia: okF(dia) ? dia : "", cliente: String(p.cliente || "Sin cliente").trim(), vend: String(p.vend || p.cart || "").trim(),
      neto: Number(p.neto) || 0, est: grupoEtapa(p.etapa), estTxt: String(p.estado || "").slice(0, 60) || "Recibido", np: mn ? mn[1] : "", dup: "", dupTxt: "", cuenta: true }); });
  const g = {}; (cots || []).forEach(c => { if (esTienda(c[2], c[4])) return; const o = g[c[0]] = g[c[0]] || { num: String(c[0]), f: c[1], cli: c[2], vd: c[3], neto: 0 }; o.neto += Number(c[7]) || 0; });
  Object.keys(g).forEach(k => { const o = g[k]; R.push({ id: "np:" + o.num, ing: "np", num: o.num, dia: fNP(o.f), cliente: String(o.cli || "Sin cliente").trim(), vend: String(o.vd || "").trim(), 
    neto: Math.round(o.neto), est: "def", estTxt: "En Defontana · por facturar", np: o.num, dup: "", dupTxt: "", cuenta: true }); });
  R.forEach(r => { if (r.est === "anu") r.cuenta = false; });
  /* regla anti doble conteo */
  const notas = R.filter(r => r.ing !== "np");
  R.filter(r => r.ing === "np").forEach(n => {
    const v = notas.find(x => x.np && x.np === n.num);
    if (v) { n.dup = "confirmado"; n.dupTxt = "ya contada en " + v.num; n.cuenta = false; return; }
    const w = notas.find(x => x.est !== "anu" && nrm(x.cliente) === nrm(n.cliente) && Math.abs(x.neto - n.neto) <= Math.max(1000, Math.abs(n.neto) * 0.01) && x.dia && n.dia && Math.abs(dif(x.dia, n.dia)) <= 15);
    if (w) { n.dup = "posible"; n.dupTxt = "posible duplicado de " + w.num; w.dup = "ref"; w.dupTxt = "misma compra que la NP " + n.num; } });
  return { rows: R, disp };
}
const filtra = (rows, F) => rows.filter(r => (!F.desde || r.dia >= F.desde) && (!F.hasta || r.dia <= F.hasta) && (!F.ing || r.ing === F.ing) && (!F.est || r.est === F.est) &&
  (!F.vend || r.vend === F.vend) && (!F.q || nrm(r.cliente + r.num + r.vend).includes(nrm(F.q))) && (F.verDup || r.dup !== "confirmado"));
const sumar = L => { const c = L.filter(r => r.cuenta); return { n: c.length, neto: c.reduce((s, r) => s + r.neto, 0), nTodos: L.length, pos: c.filter(r => r.dup === "posible"), pen: c.filter(r => r.est === "pen").length }; };
const KEY = { cli: r => r.cliente, ven: r => r.vend || "Sin vendedor", ing: r => ING[r.ing], dia: r => r.dia };
const ORD = { ing: (a, b) => ING_O.indexOf(a.ing) - ING_O.indexOf(b.ing) };
function agrupar(rows, niv) {
  if (!niv.length) return rows.slice().sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.num < b.num ? -1 : 1));
  const d = niv[0], m = {}; rows.forEach(r => { const k = KEY[d](r); (m[k] = m[k] || { k, dim: d, rows: [] }).rows.push(r); });
  let L = Object.values(m).map(x => Object.assign(x, { tot: sumar(x.rows), hijos: agrupar(x.rows, niv.slice(1)) }));
  L.sort(d === "dia" ? (a, b) => (a.k < b.k ? -1 : 1) : d === "ing" ? (a, b) => ING_O.indexOf(a.rows[0].ing) - ING_O.indexOf(b.rows[0].ing) : (a, b) => b.tot.neto - a.tot.neto || (a.k < b.k ? -1 : 1));
  return L;
}
const aplanar = (arb, prof) => arb.flatMap(x => x.hijos === undefined ? [{ t: "r", r: x }] : [{ t: "g", g: x, p: prof || 0 }].concat(aplanar(x.hijos, (prof || 0) + 1)));

/* ================= conexión y estado ================= */
function conn() { for (const f of ["SYC", "syCfg", "cfg"]) { try { const fn = (0, eval)(f); if (typeof fn === "function") { const c = fn(); if (c && c.url) return c; } } catch (e) {} } return null; }
async function api(d) {
  const c = conn(); if (!c) return { ok: false, sinConexion: true, error: "Esta app no está conectada al script de Google." };
  try { const r = await fetch(c.url, { method: "POST", body: JSON.stringify(Object.assign({ clave: c.clave, app: "admin" }, d)) }), t = await r.text();
    try { return JSON.parse(t); } catch (e) { return { ok: false, red: true, error: "El script de Google no respondió bien." }; } }
  catch (e) { return { ok: false, red: true, error: "Sin conexión." }; }
}
const lsG = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const ST = { pv: lsG("pedori-pv", null), t: 0, cargando: false, err: "", cots: undefined };
const HOY = hoyCL();
const UI = Object.assign({ vista: "cli", per: "mes", desde: "", hasta: "", ing: "", est: "", vend: "", q: "", verDup: false, niv: ["dia", "ing", ""], solo: false }, lsG("pedori-ui2", {}));
const cotsApp = () => { try { const fn = (0, eval)("COTS_BASE"); const r = typeof fn === "function" ? fn() : null; return Array.isArray(r) ? r : null; } catch (e) { return null; } };
let BOX = null, D = null;
function periodo() { const h = HOY; let d = "", a = "";
  if (UI.per === "sem") { d = lunes(h); a = add(d, 6); } else if (UI.per === "semant") { d = add(lunes(h), -7); a = add(d, 6); }
  else if (UI.per === "mes") { d = h.slice(0, 8) + "01"; a = h; } else if (UI.per === "mesant") { const y = Number(h.slice(0, 4)), m = Number(h.slice(5, 7)), py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1; d = py + "-" + String(pm).padStart(2, "0") + "-01"; a = add(h.slice(0, 8) + "01", -1); }
  else if (UI.per === "hoy") { d = a = h; } else { d = UI.desde || ""; a = UI.hasta || ""; }
  return { desde: d, hasta: a }; }
async function cargar(forzar) {
  if (ST.cargando) return; ST.cargando = true; ST.err = ""; pintarEstado();
  const r = await api({ accion: "pedidosVer", dias: 90 });
  ST.cargando = false;
  if (r && r.ok && Array.isArray(r.pedidos)) { ST.pv = r.pedidos; ST.t = Date.now(); lsS("pedori-pv", ST.pv); ST.err = ""; }
  else { ST.err = r && (r.clave === false || r.permiso === false) ? (r.error || "Sin permiso para ver los pedidos.") : (r && r.error) || "No se pudo leer."; if (!Array.isArray(ST.pv)) ST.pv = null; }
  render();
}
function resumen(rows, dim) { const m = {}; rows.forEach(r => { const k = KEY[dim](r); (m[k] = m[k] || { k, rows: [] }).rows.push(r); });
  return Object.values(m).map(x => Object.assign(x, { tot: sumar(x.rows), porIng: ING_O.map(o => ({ k: o, tot: sumar(x.rows.filter(r => r.ing === o)), hay: x.rows.some(r => r.ing === o) })) })).sort((a, b) => b.tot.neto - a.tot.neto || (a.k < b.k ? -1 : 1)); }
function calc() { const cots = cotsApp(), A = armar(ST.pv, cots), F = Object.assign({}, UI, periodo()), vis = filtra(A.rows, F), niv = UI.niv.filter(Boolean), dim = UI.vista === "ven" ? "ven" : "cli";
  const arb = agrupar(vis, niv); D = { A, F, vis, niv, arb, lineas: aplanar(arb, 0), tot: sumar(vis), porIng: ING_O.map(k => ({ k, tot: sumar(vis.filter(r => r.ing === k)) })), dim, res: resumen(vis, dim), dups: vis.filter(r => r.dup === "posible") }; return D; }
/* ================= pantalla ================= */
function CSS() { if ($("poCss")) return; const s = document.createElement("style"); s.id = "poCss"; s.textContent = `
#poApp{--c-line:var(--line,#DAE1E7);--c-sur:var(--surface,#fff);--c-sunk:var(--sunk,#E9EEF2);--c-muted:var(--muted,#5B6874);--c-navy:var(--navy,#0B3146);--c-ok:var(--ok,#1C7A4E);--c-warn:var(--warn,#9A5B00);--c-bad:var(--bad,#B3261E);display:grid;gap:10px;min-width:0;max-width:100%;padding:2px 0 90px}
#poApp *{box-sizing:border-box}
#poApp h3{margin:0;font-size:1.05rem;letter-spacing:-.01em} #poApp .muted{color:var(--c-muted)} #poApp .num{font-variant-numeric:tabular-nums}
#poApp .card{background:var(--c-sur);border:1px solid var(--c-line);border-radius:14px;padding:12px 14px;min-width:0;margin:0}
#poApp .btn{border:1px solid var(--c-line);background:var(--c-sur);border-radius:10px;padding:6px 12px;min-height:38px;font:inherit;font-weight:600;cursor:pointer;font-size:.85rem;color:inherit}
#poApp .btn.pri{background:var(--c-navy);color:#fff;border-color:var(--c-navy)}
#poApp .acciones{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#poApp .filtros{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end}
#poApp .filtros label{display:flex;flex-direction:column;font-size:.76rem;color:var(--c-muted);gap:3px;min-width:0}
#poApp .filtros select,#poApp .filtros input[type=date],#poApp .filtros input[type=search]{border:1px solid var(--c-line);border-radius:8px;padding:6px 8px;background:#fff;min-height:38px;width:100%;color:var(--ink,#0F1E29);font:inherit;font-size:.9rem;min-width:0}
#poApp .chk{flex-direction:row!important;align-items:center;gap:6px!important;font-size:.84rem!important;color:inherit!important;min-height:38px}
#poApp .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px}
#poApp .kpi{background:var(--c-sur);border:1px solid var(--c-line);border-radius:12px;padding:9px 12px;min-width:0;border-top:4px solid var(--c-line)}
#poApp .kpi span{display:block;font-size:.76rem;color:var(--c-muted)} #poApp .kpi b{font-size:1.15rem;font-variant-numeric:tabular-nums;overflow-wrap:anywhere} #poApp .kpi small{display:block;font-size:.74rem;color:var(--c-muted)}
#poApp .kpi.app{border-top-color:#0E6E8C}#poApp .kpi.np{border-top-color:#5B3FC4}#poApp .kpi.b2b{border-top-color:#1C7A4E}#poApp .kpi.tot{border-top-color:var(--c-navy);background:#F3F7FA}
#poApp .aviso{border-radius:10px;padding:8px 12px;font-size:.84rem;background:#FFF4DB;color:#6B4400}
#poApp .aviso.mal{background:#FDE7E4;color:#8C1D12}
#poApp .regla{font-size:.8rem;color:var(--c-muted)}
#poApp .lista{border:1px solid var(--c-line);border-radius:12px;overflow:hidden;background:var(--c-sur)}
#poApp .fila{display:grid;grid-template-columns:minmax(150px,2.4fr) 130px 104px 84px minmax(90px,1.1fr) 108px minmax(130px,1.4fr) minmax(130px,1.3fr);gap:8px;align-items:center;padding:7px 10px;border-top:1px solid var(--c-line);font-size:.84rem;min-width:0}
#poApp .fila>*{min-width:0;overflow-wrap:anywhere}
#poApp .cab{background:var(--c-sunk);font-weight:700;font-size:.76rem;color:var(--c-muted);border-top:0}
#poApp .gr{background:#EEF3F7;font-weight:700} #poApp .gr.p1{background:#F5F8FA;padding-left:22px} #poApp .gr.p2{background:#FAFBFC;padding-left:34px}
#poApp .gr .gt{grid-column:1/-1;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
#poApp .r{text-align:right}
#poApp .fila.nocuenta{opacity:.62}
#poApp .pchip{display:inline-block;border-radius:999px;padding:2px 9px;font-size:.74rem;font-weight:700;white-space:nowrap}
#poApp .pchip.app{background:#DFF3F8;color:#0A566D}#poApp .pchip.np{background:#EEE9FF;color:#4A32A8}#poApp .pchip.b2b{background:#E3F4EA;color:#155C3B}
#poApp .est{font-size:.78rem;font-weight:700}#poApp .est.pen{color:#9A5B00}#poApp .est.def{color:#1F5673}#poApp .est.fac{color:#1C7A4E}#poApp .est.anu{color:#7A8591;text-decoration:line-through}
#poApp .mk{font-size:.74rem;font-weight:700;border-radius:8px;padding:2px 7px;display:inline-block}
#poApp .mk.confirmado{background:#ECEFF2;color:#4A5560}#poApp .mk.posible{background:#FFE9C2;color:#7A4A00}#poApp .mk.ref{background:#F1EAD9;color:#6B5320}
#poApp .vacio{padding:18px;text-align:center;color:var(--c-muted)}
@media (max-width:760px){
 #poApp .fila.cab{display:none}
 #poApp .fila.gr{grid-template-columns:minmax(0,1fr)}
 #poApp .fila:not(.gr){grid-template-columns:minmax(0,1fr) 112px;gap:3px 8px;padding:9px 12px}
 #poApp .fila>[data-c=cli]{grid-area:cli;font-weight:700}#poApp .fila>[data-c=neto]{grid-area:neto}
 #poApp .fila:not(.gr){grid-template-areas:"cli neto" "ing ing" "ven ven" "est est" "mk mk"}
 #poApp .fila>[data-c=est]{text-align:left}
 #poApp .fila>[data-c=ven]{grid-area:ven;color:var(--c-muted)}#poApp .fila>[data-c=est]{grid-area:est;text-align:right;white-space:normal;max-width:none}#poApp .fila>[data-c=mk]{grid-area:mk}
 #poApp .fila>[data-c=dia],#poApp .fila>[data-c=num]{display:none}
 #poApp .fila>[data-c=ing]{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}
 #poApp .fila>[data-c=ing] .mv{font-size:.78rem;color:var(--c-muted)}
}
@media (min-width:761px){#poApp .mv{display:none}}
#poApp .fila.rs{grid-template-columns:minmax(0,1fr) 150px 90px 130px}
#poApp .fila.rs .og{padding-left:14px}
#poApp .tabs{display:flex;gap:6px;flex-wrap:wrap}
#poApp .tabs button{border:1px solid var(--c-line);background:var(--c-sur);border-radius:999px;padding:7px 14px;font:inherit;font-weight:600;cursor:pointer;font-size:.85rem;color:inherit;min-height:38px}
#poApp .tabs button[aria-selected=true]{background:var(--c-navy);color:#fff;border-color:var(--c-navy)}
#poApp .dups{border-left:4px solid #E0A100}
#poApp .dups .fila{grid-template-columns:70px minmax(0,1.6fr) 110px minmax(0,1.4fr)}
@media (max-width:760px){
 #poApp .fila.rs{grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;padding:7px 12px}#poApp .fila.rs.cab{display:none}#poApp .fila.rs .og{padding-left:10px}
 #poApp .fila.rs [data-c=rn]{text-align:right;font-size:.8rem;color:var(--c-muted)}
 #poApp .dups .fila{grid-template-columns:minmax(0,1fr) auto}
}
`; document.head.appendChild(s); }

const opt = (v, t, s) => `<option value="${esc(v)}"${String(s) === String(v) ? " selected" : ""}>${esc(t)}</option>`;
function dispTxt() { const A = D && D.A; if (!A) return ""; const f = []; if (!A.disp.app) f.push("App de vendedores y Portal de clientes: dato no disponible en esta app (no se pudo leer «pedidosVer»)"); if (!A.disp.np) f.push("NP Defontana: dato no disponible en esta app (la app no trae las NP de Defontana)"); return f; }
function render() {
  if (!BOX) return; CSS(); const C = calc(), F = C.F, A = C.A, avis = dispTxt(), vends = [...new Set(A.rows.map(r => r.vend).filter(Boolean))].sort();
  const nivSel = i => `<select data-po="niv${i}">${opt("", i ? "— ninguno —" : "Sin agrupar", UI.niv[i])}${Object.keys(DIM).map(k => opt(k, DIM[k], UI.niv[i])).join("")}</select>`;
  const cuenta = C.tot, pos = cuenta.pos, det = UI.vista === "det";
  const kp = k => { const t = C.porIng.find(x => x.k === k).tot, ok = A.disp[k]; return `<div class="kpi ${k}"><span>${ING[k]}</span>${ok ? `<b>${fm(t.neto)}</b><small>${t.n} pedido${t.n === 1 ? "" : "s"} · neto sin IVA</small>` : `<b>—</b><small>dato no disponible en esta app</small>`}</div>`; };
  const fil = r => `<div class="fila${r.cuenta ? "" : " nocuenta"}" data-id="${esc(r.id)}"><div data-c="cli">${esc(r.cliente)}</div><div data-c="ing"><span class="pchip ${r.ing}">${ING[r.ing]}</span><span class="mv">${esc(dmy(r.dia))} · N.º ${esc(r.num)}</span></div><div data-c="dia" class="num">${esc(dsem(r.dia) || "")} ${esc(dmy(r.dia))}</div><div data-c="num" class="num">${esc(r.num)}</div><div data-c="ven">${esc(r.vend || "—")}</div><div data-c="neto" class="r num">${fm(r.neto)}</div><div data-c="est"><span class="est ${r.est}">${esc(r.estTxt)}</span></div><div data-c="mk">${r.dup ? `<span class="mk ${r.dup}">${esc(r.dupTxt)}</span>` : ""}</div></div>`;
  const gr = (x, p) => `<div class="fila gr p${Math.min(p, 2)}" data-g="${esc(x.dim + ":" + x.k)}"><div class="gt"><span>${esc(DIM[x.dim])}: ${esc(x.dim === "dia" ? (dsem(x.k) || "") + " " + dmy(x.k) : x.k)}</span><span class="num">${x.tot.n} pedido${x.tot.n === 1 ? "" : "s"} · ${fm(x.tot.neto)}</span></div></div>`;
  const total = `<div class="fila gr"><div class="gt"><span>TOTAL GENERAL</span><span class="num">${cuenta.n} pedido${cuenta.n === 1 ? "" : "s"} · ${fm(cuenta.neto)}</span></div></div>`;
  let lista;
  if (!det) {
    lista = C.res.length ? C.res.map(g => `<div class="fila gr" data-g="${C.dim}:${esc(g.k)}"><div class="gt"><span>${esc(DIM[C.dim])}: ${esc(g.k)}</span><span class="num">${g.tot.n} pedido${g.tot.n === 1 ? "" : "s"} · ${fm(g.tot.neto)}</span></div></div>` +
      g.porIng.filter(o => o.hay).map(o => `<div class="fila rs${o.tot.n ? "" : " nocuenta"}" data-rs="${esc(g.k)}|${o.k}"><div class="og"><span class="pchip ${o.k}">${ING[o.k]}</span></div><div data-c="rn" class="num">${o.tot.n} pedido${o.tot.n === 1 ? "" : "s"}</div><div class="r num">${fm(o.tot.neto)}</div></div>`).join("")).join("") : `<div class="vacio">No hay pedidos para estos filtros.</div>`;
    lista = `<div class="lista" id="poLista"><div class="fila rs cab"><div>${DIM[C.dim]}</div><div></div><div>Pedidos</div><div class="r">Neto sin IVA</div></div>${lista}${total}</div>`;
  } else {
    const lineas = C.lineas.filter(l => !(UI.solo && l.t === "r")).map(l => l.t === "g" ? gr(l.g, l.p) : fil(l.r)).join("");
    lista = `<div class="lista" id="poLista"><div class="fila cab"><div>Cliente</div><div>Ingreso</div><div>Fecha</div><div>N.º</div><div>Vendedor</div><div class="r">Neto</div><div>Estado</div><div>Marca</div></div>${C.lineas.length ? lineas : `<div class="vacio">No hay pedidos para estos filtros.</div>`}${total}</div>`;
  }
  const dups = `<div class="card dups" id="poDups"><h3>Posibles duplicados <small class="muted" style="font-weight:400">· aparte, NO se restan del total</small></h3>${C.dups.length ? `<p class="regla" style="margin:2px 0 6px">${C.dups.length} NP de Defontana con el mismo cliente y neto de una nota de la app o del portal (±15 días). Sus montos suman en el total; si confirmas que son lo mismo, réstalos.</p><div class="lista">${C.dups.map(r => `<div class="fila" data-dup="${esc(r.num)}"><div class="num">NP ${esc(r.num)}</div><div>${esc(r.cliente)}</div><div class="r num">${fm(r.neto)}</div><div>${esc(r.dupTxt)} · ${esc(dmy(r.dia))}</div></div>`).join("")}</div>` : `<p class="regla" style="margin:2px 0 0">No hay posibles duplicados en este período.</p>`}</div>`;
  BOX.innerHTML = `<div id="poApp">
  <div class="card"><h3>Pedidos por origen <small class="muted" style="font-weight:400">· neto sin IVA, distribuidora sin tienda</small></h3>
   <p class="regla" style="margin:4px 0 0">Tres formas de ingreso: <b>nota de la app de vendedores</b>, <b>NP de Defontana</b> y <b>pedido que el cliente hace en el portal</b>. Una NP que ya viene de una nota se cuenta una sola vez.</p>
   <div id="poEstado" class="muted" style="font-size:.78rem;margin-top:4px"></div></div>
  ${avis && avis.length ? avis.map(t => `<div class="aviso mal">${esc(t)}</div>`).join("") : ""}
  <div class="tabs" role="tablist">${[["cli", "Resumen por cliente"], ["ven", "Resumen por vendedor"], ["det", "Detalle por día y origen"]].map(([k, t]) => `<button type="button" role="tab" data-po="vista" data-v="${k}" aria-selected="${UI.vista === k}">${t}</button>`).join("")}</div>
  <div class="card"><div class="filtros">
   <label>Período<select data-po="per">${[["hoy", "Hoy"], ["sem", "Esta semana"], ["semant", "Semana pasada"], ["mes", "Este mes"], ["mesant", "Mes pasado"], ["rango", "Rango de fechas"]].map(([v, t]) => opt(v, t, UI.per)).join("")}</select></label>
   ${UI.per === "rango" ? `<label>Desde<input type="date" data-po="desde" value="${esc(UI.desde)}"></label><label>Hasta<input type="date" data-po="hasta" value="${esc(UI.hasta)}"></label>` : ""}
   <label>Origen<select data-po="ing">${opt("", "Todos", UI.ing)}${ING_O.map(k => opt(k, ING[k], UI.ing)).join("")}</select></label>
   <label>Estado<select data-po="est">${opt("", "Todos", UI.est)}${EST_O.map(k => opt(k, EST[k], UI.est)).join("")}</select></label>
   <label>Vendedor<select data-po="vend">${opt("", "Todos", UI.vend)}${vends.map(t => opt(t, t, UI.vend)).join("")}</select></label>
   <label>Buscar<input type="search" data-po="q" placeholder="cliente, N.º o vendedor" value="${esc(UI.q)}"></label>
  </div>
  ${det ? `<div class="filtros" style="margin-top:8px"><label>Agrupar por (1.º)${nivSel(0)}</label><label>Luego por (2.º)${nivSel(1)}</label><label>Luego por (3.º)${nivSel(2)}</label>
   <label class="chk"><input type="checkbox" data-po="solo"${UI.solo ? " checked" : ""}> Solo subtotales</label><label class="chk"><input type="checkbox" data-po="verDup"${UI.verDup ? " checked" : ""}> Mostrar las ya contadas</label></div>` : ""}
  <div class="acciones" style="margin-top:8px"><button class="btn pri" data-po="xls">Exportar a Excel</button><button class="btn pri" data-po="pdf">Exportar a PDF</button><button class="btn" data-po="recargar">Actualizar datos</button></div></div>
  <div class="kpis">${ING_O.map(kp).join("")}
   <div class="kpi tot"><span>Total sin doble conteo</span><b>${fm(cuenta.neto)}</b><small>${cuenta.n} pedido${cuenta.n === 1 ? "" : "s"} · ${cuenta.pen} pendiente${cuenta.pen === 1 ? "" : "s"} de procesar</small>${pos.length ? `<small style="color:#7A4A00">incluye ${pos.length} posible${pos.length === 1 ? "" : "s"} duplicado${pos.length === 1 ? "" : "s"} (${fm(pos.reduce((s, r) => s + r.neto, 0))}), ver abajo</small>` : ""}</div></div>
  ${lista}${dups}
  <p class="regla">Regla de duplicados: si la nota ya figura «En Defontana · NP n» y esa NP está en Defontana, se cuenta una sola vez (la NP queda «ya contada» y no suma). Mismo cliente y mismo neto (±1 % o ±$1.000) en ±15 días sin vínculo: «posible duplicado»; suma y se muestra aparte. Los anulados se ven y no suman.</p></div>`;
  pintarEstado();
}
function pintarEstado() { const e = BOX && $("poEstado"); if (!e) return; const t = ST.t ? new Date(ST.t) : null; e.textContent = ST.cargando ? "Leyendo pedidos…" : ST.err ? "No se pudo actualizar: " + ST.err + (Array.isArray(ST.pv) ? " (se muestra la última copia)" : "") : t ? "Datos leídos a las " + String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0") + " · últimos 90 días de notas, NP al último corte de Defontana" : Array.isArray(ST.pv) ? "Mostrando la última copia guardada" : ""; }

/* ================= exportes (solo Excel y PDF) ================= */
const COLS = ["Cliente", "Ingreso", "Fecha", "N.º", "Vendedor", "Neto sin IVA", "Estado", "Marca", "Suma en el total"];
const filaX = r => [r.cliente, ING[r.ing], dmy(r.dia), r.num, r.vend, r.neto, r.estTxt, r.dupTxt, r.cuenta ? "sí" : "no"];
const matriz = (R, dim, etq) => { const A = [[etq].concat(ING_O.flatMap(o => [ING[o] + " · pedidos", ING[o] + " · neto"]), ["Total pedidos", "Total neto sin IVA"])];
  R.forEach(g => A.push([g.k].concat(g.porIng.flatMap(o => [o.tot.n, o.tot.neto]), [g.tot.n, g.tot.neto])));
  A.push(["TOTAL GENERAL"].concat(ING_O.flatMap(o => { const t = sumar(R.flatMap(g => g.rows.filter(r => r.ing === o))); return [t.n, t.neto]; }), [R.reduce((s, g) => s + g.tot.n, 0), R.reduce((s, g) => s + g.tot.neto, 0)])); return A; };
function resumenX(C) {
  const A = [["HWF · Pedidos por origen (neto sin IVA, distribuidora sin tienda)"], ["Período " + dmy(C.F.desde) + " a " + dmy(C.F.hasta) + " · generado " + dmy(HOY)], [], ["Resumen por origen", "Pedidos", "Neto sin IVA"]];
  C.porIng.forEach(x => A.push([ING[x.k], C.A.disp[x.k] ? x.tot.n : "dato no disponible", C.A.disp[x.k] ? x.tot.neto : ""]));
  A.push(["Total sin doble conteo", C.tot.n, C.tot.neto]); A.push(["de los cuales posibles duplicados (no restados)", C.tot.pos.length, C.tot.pos.reduce((s, r) => s + r.neto, 0)]); return A; }
function exportarXls() {
  const X = window.XLSX; if (!X || !X.utils) { toast("No se pudo cargar el generador de Excel."); return; } const C = calc(), wb = X.utils.book_new();
  const hoja = (A, n, w) => { const ws = X.utils.aoa_to_sheet(A); ws["!cols"] = w.map(x => ({ wch: x })); X.utils.book_append_sheet(wb, ws, n); };
  const det = [["HWF · Detalle de pedidos por origen"], COLS]; C.lineas.forEach(l => { if (l.t === "r") det.push(filaX(l.r)); else det.push([DIM[l.g.dim] + ": " + (l.g.dim === "dia" ? dmy(l.g.k) : l.g.k), "", "", "", "", l.g.tot.neto, l.g.tot.n + " pedidos", "subtotal", ""]); });
  det.push(["TOTAL GENERAL", "", "", "", "", C.tot.neto, C.tot.n + " pedidos", "", ""]); hoja(det, "Detalle", [30, 20, 12, 10, 18, 14, 28, 30, 10]);
  hoja(resumenX(C), "Resumen", [48, 16, 16]);
  hoja(matriz(resumen(C.vis, "cli"), "cli", "Cliente"), "Por cliente", [32, 14, 14, 14, 14, 14, 14, 12, 16]);
  hoja(matriz(resumen(C.vis, "ven"), "ven", "Vendedor"), "Por vendedor", [24, 14, 14, 14, 14, 14, 14, 12, 16]);
  const pd = [["Posibles duplicados (aparte, NO restados del total)"], ["NP Defontana", "Cliente", "Fecha", "Neto sin IVA", "Posible duplicado de"]]; C.dups.forEach(r => pd.push([r.num, r.cliente, dmy(r.dia), r.neto, r.dupTxt])); hoja(pd, "Posibles duplicados", [14, 32, 12, 14, 32]);
  X.writeFile(wb, "pedidos_por_origen_" + HOY + ".xlsx"); }
function exportarPdf() {
  const K = window.hwfPdfKit; if (!K || !K.Pdf) { toast("No se pudo generar el PDF: falta el generador de la app."); return; } const C = calc(), d = K.Pdf(), Mg = K.M, GR = K.GR, SU = K.SU, det = UI.vista === "det";
  const cols = det ? [["Cliente", 124, "l"], ["Origen", 66, "l"], ["Fecha", 46, "l"], ["N.º", 38, "l"], ["Vendedor", 58, "l"], ["Neto", 54, "r"], ["Estado", 78, "l"], ["Marca", 80, "l"]] : [[DIM[C.dim], 250, "l"], ["Origen", 120, "l"], ["Pedidos", 60, "r"], ["Neto sin IVA", 90, "r"]];
  const wT = cols.reduce((a, c) => a + c[1], 0), esc2 = (d.W - 2 * Mg) / wT; cols.forEach(c => c[1] *= esc2);
  const cab = () => { let x = Mg; d.rect(Mg, d.y - 11, d.W - 2 * Mg, 16, SU); cols.forEach(c => { d.texto(c[2] === "l" ? x + 2 : x + c[1] - 2, d.y, c[0], { sz: 7, b: 1, c: GR, al: c[2] }); x += c[1]; }); d.y += 14; };
  const pie = () => K.pie(d, "HWF · Pedidos por origen · " + dmy(HOY)), P = s => String(s).replace("−", "-"), TIT = "Pedidos por origen · " + (UI.vista === "cli" ? "resumen por cliente" : UI.vista === "ven" ? "resumen por vendedor" : "detalle por día y origen");
  K.cabecera(d, TIT, dmy(HOY), "Período " + dmy(C.F.desde) + " a " + dmy(C.F.hasta) + " · neto sin IVA · distribuidora sin tienda");
  C.porIng.forEach(x => { d.texto(Mg, d.y, ING[x.k] + ": " + (C.A.disp[x.k] ? x.tot.n + " pedidos · " + P(fm(x.tot.neto)) : "dato no disponible en esta app"), { sz: 9 }); d.y += 12; });
  d.texto(Mg, d.y, "Total sin doble conteo: " + C.tot.n + " pedidos · " + P(fm(C.tot.neto)) + (C.tot.pos.length ? " (incluye " + C.tot.pos.length + " posible(s) duplicado(s), ver al final)" : ""), { sz: 9, b: 1 }); d.y += 16; cab();
  const nueva = () => { if (d.y > d.H - 60) { pie(); d.pagina(); K.cabecera(d, TIT, dmy(HOY), "continuación"); cab(); } };
  const gl = (txt, der, p) => { nueva(); d.rect(Mg, d.y - 9, d.W - 2 * Mg, 12, [235, 241, 246]); d.texto(Mg + 2 + (p || 0) * 8, d.y, d.corta(txt, 330, 7, true), { sz: 7, b: 1 }); d.texto(d.W - Mg - 2, d.y, der, { sz: 7, b: 1, al: "r" }); d.y += 12; };
  if (!det) C.res.forEach(g => { gl(DIM[C.dim] + ": " + g.k, g.tot.n + " ped. · " + P(fm(g.tot.neto))); g.porIng.filter(o => o.hay).forEach(o => { nueva(); const x1 = Mg + cols[0][1];
    d.texto(Mg + 12, d.y, "", { sz: 7 }); d.texto(x1 + 2, d.y, ING[o.k], { sz: 7 }); d.texto(x1 + cols[1][1] + cols[2][1] - 2, d.y, String(o.tot.n), { sz: 7, al: "r" }); d.texto(d.W - Mg - 2, d.y, P(fm(o.tot.neto)), { sz: 7, al: "r" }); d.y += 12; }); });
  else { let nf = 0; C.lineas.filter(l => !(UI.solo && l.t === "r")).forEach(l => { if (l.t === "g") { gl(DIM[l.g.dim] + ": " + (l.g.dim === "dia" ? dmy(l.g.k) : l.g.k), l.g.tot.n + " ped. · " + P(fm(l.g.tot.neto)), l.p); return; } nueva();
    const r = l.r, v = [r.cliente, ING[r.ing], dmy(r.dia), r.num, r.vend, P(fm(r.neto)), r.estTxt, r.dupTxt]; let x = Mg; if (nf++ % 2) d.rect(Mg, d.y - 9, d.W - 2 * Mg, 12, [248, 250, 251]);
    cols.forEach((c, j) => { d.texto(c[2] === "l" ? x + 2 : x + c[1] - 2, d.y, d.corta(String(v[j] == null ? "" : v[j]), c[1] - 4, 7, false), { sz: 7, al: c[2] }); x += c[1]; }); d.y += 12; }); }
  nueva(); d.rect(Mg, d.y - 9, d.W - 2 * Mg, 13, [220, 230, 238]); d.texto(Mg + 2, d.y, "TOTAL GENERAL", { sz: 8, b: 1 }); d.texto(d.W - Mg - 2, d.y, C.tot.n + " pedidos · " + P(fm(C.tot.neto)), { sz: 8, b: 1, al: "r" }); d.y += 18;
  nueva(); d.texto(Mg, d.y, "Posibles duplicados (aparte, no restados del total): " + (C.dups.length || "ninguno"), { sz: 8, b: 1 }); d.y += 12;
  C.dups.forEach(r => { nueva(); d.texto(Mg + 4, d.y, d.corta("NP " + r.num + " · " + r.cliente + " · " + P(fm(r.neto)) + " · " + r.dupTxt, d.W - 2 * Mg - 8, 7, false), { sz: 7 }); d.y += 11; });
  pie(); K.bajar({ bytes: d.bytes(), nombre: "pedidos_por_origen_" + HOY + ".pdf" }); }
const toast = t => { const d = document.createElement("div"); d.style.cssText = "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#0B3146;color:#fff;padding:9px 14px;border-radius:10px;z-index:99999;font-size:.85rem;max-width:90vw"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2800); };

/* ================= eventos ================= */
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-po]"); if (!b || !BOX || !BOX.contains(b)) return; const k = b.dataset.po;
  if (k === "xls") exportarXls(); else if (k === "pdf") exportarPdf(); else if (k === "recargar") cargar(true);
  else if (k === "vista") { UI.vista = b.dataset.v; lsS("pedori-ui2", UI); render(); } });
document.addEventListener("change", e => { const b = e.target.closest && e.target.closest("[data-po]"); if (!b || !BOX || !BOX.contains(b)) return; const k = b.dataset.po;
  if (/^niv\d$/.test(k)) { const i = Number(k[3]); UI.niv[i] = b.value; if (!i && !b.value) UI.niv = ["", "", ""]; for (let j = 1; j < 3; j++) if (!UI.niv[j - 1]) UI.niv[j] = ""; const set = new Set(); UI.niv = UI.niv.map(v => { if (!v || set.has(v)) return ""; set.add(v); return v; }); }
  else if (k === "solo" || k === "verDup") UI[k] = b.checked; else if (k in UI) UI[k] = b.value; lsS("pedori-ui2", UI); render(); });
document.addEventListener("input", e => { const b = e.target.closest && e.target.closest('[data-po="q"]'); if (!b || !BOX || !BOX.contains(b)) return; UI.q = b.value; lsS("pedori-ui2", UI); clearTimeout(window.__poT); window.__poT = setTimeout(() => { render(); const q = BOX.querySelector('[data-po="q"]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); });

function pintar(box) { BOX = box; render(); if (!ST.t || Date.now() - ST.t > 5 * 60 * 1000) cargar(); }
window.hwfPedOrigen = { pintar, render, cargar, armar, filtra, agrupar, sumar, aplanar, resumen, calc, exportarXls, exportarPdf, UI, ST, get D() { return D; } };
})();
