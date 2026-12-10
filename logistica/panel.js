/* HWF Logística · Panel gráfico de inicio (10-12-2026, MUESTRA para aprobación de Jorge).
   Pantalla de inicio de Logística (sección «inicio»), teléfono primero (una columna, 420 px) y escritorio (>= 1000 px, rejilla de dos columnas).
   Lo publica web/patch_logistica_panel.py como logistica/panel.js (se carga con <script src>, queda precacheado en el service worker).
   DATOS: solo los que la app ya tiene: paquete logistica.json (DATA(): stock por bodega, venta de 4 meses, pedidos pendientes NP, clientes),
   calendario de despacho (acción calLeer ya existente + copia local «hwf-cd»), rutas y entregas del día (rutaLeer y logEstado ya existentes).
   SIN acciones nuevas del script. Sin RUT, teléfonos ni nombres de personas: pedidos por comuna y vehículos por nombre de vehículo.
   DEFINICIONES (CLAUDE.md): inventario de la bodega DISTRIBUIDORA vs venta de la distribuidora (la tienda tiene bodega propia: no entra ni se compara);
   «Qué comprar» = la misma cuenta de Abastecimiento (abastDatos) y sus montos tal como Abastecimiento los muestra; no se suma nada nuevo.
   Exportar: solo PDF (imprimir esta pantalla). El Excel por proveedor sigue dentro de Abastecimiento. */
(function () {
"use strict";
if (window.hwfLogPanel) return;
const FER = new Set(["2026-01-01","2026-04-03","2026-04-04","2026-05-01","2026-05-21","2026-06-21","2026-06-29","2026-07-16","2026-08-15","2026-09-18","2026-09-19","2026-10-12","2026-10-31","2026-11-01","2026-12-08","2026-12-25","2027-01-01","2027-03-26","2027-03-27","2027-05-01","2027-05-21","2027-06-21","2027-06-28","2027-07-16","2027-08-15","2027-09-17","2027-09-18","2027-09-19","2027-10-11","2027-10-31","2027-11-01","2027-12-08","2027-12-25","2028-01-01","2028-04-14","2028-04-15","2028-05-01","2028-05-21","2028-06-20","2028-06-26","2028-07-16","2028-08-15","2028-09-18","2028-09-19","2028-10-09","2028-10-27","2028-11-01","2028-12-08","2028-12-25"]);   /* lista única: web/feriados.py */
const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"], MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const z2 = n => String(n).padStart(2, "0");
const iso = d => d.getFullYear() + "-" + z2(d.getMonth() + 1) + "-" + z2(d.getDate());
const mas = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const lunesDe = d => mas(d, -((d.getDay() + 6) % 7));
const semIso = d => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); const y = t.getUTCFullYear(); return y + "-W" + z2(Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)); };
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const N = (n, d) => (Number(n) || 0).toLocaleString("es-CL", { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 });
const nk = s => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();
const bonito = s => String(s || "").replace(/\s+/g, " ").trim().toLowerCase().replace(/(^|[\s\-(])(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/ (De|Del|La|Las|Los|Y|El) /g, m => m.toLowerCase());
const lg = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } };
const g = nombre => { try { return (0, eval)(nombre); } catch (e) { return undefined; } };   /* globales de la app principal (const/function de nivel superior) */
const SECN = { dash: "Panel clásico", inv: "Inventario", abast: "Abastecimiento", rutas: "Rutas", cal: "Calendario", seg: "Seguimiento", flota: "Flota", ped: "Pedidos", traza: "Trazabilidad", piq: "Piqueo", auditor: "Auditor" };

const CSS = `
#s-inicio .pg{--pgb:#1F5673;--pgr:#B42318;--pga:#C77F00;--pgv:#1C7A4E}
#s-inicio .pg-hd{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:2px 0 12px}
#s-inicio .pg-hd h2{margin:0;font-size:1.2rem}#s-inicio .pg-hd small{display:block;color:var(--muted);font-size:.78rem;font-weight:600}
#s-inicio .pg-hd .acc{display:flex;gap:8px;flex-wrap:wrap}
#s-inicio .pg-grid{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
#s-inicio .pg-grid>.card{margin:0;min-width:0}
#s-inicio .pg-kp{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#s-inicio .pg-kp .k b{font-size:1.5rem;line-height:1.1}#s-inicio .pg-kp .k.al{background:#FDE7E4}#s-inicio .pg-kp .k.av{background:#FFF1DC}
#s-inicio .pg-kp .k i{font-style:normal;font-size:.72rem;color:var(--muted);display:block}
#s-inicio .pg-b{display:grid;grid-template-columns:minmax(78px,30%) 1fr auto;gap:6px 8px;align-items:center;font-size:.84rem;padding:5px 0;border-bottom:1px solid var(--line)}
#s-inicio .pg-b:last-child{border-bottom:0}#s-inicio .pg-b .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}#s-inicio .pg-b .n small{display:block;color:var(--muted);font-weight:600;font-size:.7rem;white-space:normal}
#s-inicio .pg-b .v{font-variant-numeric:tabular-nums;font-weight:800;text-align:right;white-space:nowrap}
#s-inicio .pg-tr{height:10px;border-radius:6px;background:var(--sunk);overflow:hidden;position:relative}#s-inicio .pg-tr i{display:block;height:100%;border-radius:6px;background:var(--pgb)}
#s-inicio .pg-tr i.r{background:var(--pgr)}#s-inicio .pg-tr i.a{background:#E0A100}#s-inicio .pg-tr i.v{background:var(--pgv)}
#s-inicio .pg-tr u{position:absolute;top:-2px;bottom:-2px;width:2px;background:var(--ink);opacity:.55}
#s-inicio .pg-dia{display:grid;grid-template-columns:62px 1fr;gap:4px 10px;padding:8px 0;border-bottom:1px solid var(--line)}#s-inicio .pg-dia:last-child{border-bottom:0}
#s-inicio .pg-dia .d{font-weight:800;font-size:.86rem}#s-inicio .pg-dia .d small{display:block;color:var(--muted);font-weight:600;font-size:.7rem}
#s-inicio .pg-dia.hoy{background:#EAF3F8;border-radius:10px;padding-left:8px;padding-right:8px;margin:0 -8px}#s-inicio .pg-dia.fer .d{color:var(--pgr)}
#s-inicio .pg-ch{display:flex;gap:5px;flex-wrap:wrap}#s-inicio .pg-ch span{background:var(--sunk);border-radius:999px;padding:1px 9px;font-size:.76rem;font-weight:700}
#s-inicio .pg-ch span.nt{background:#FFF1DC;color:#7A4A00;font-weight:600}#s-inicio .pg-dia .m{font-size:.76rem;color:var(--muted);margin-top:3px}
#s-inicio .pg-ld{color:var(--muted);font-size:.84rem;padding:10px 0}#s-inicio .pg-vac{color:var(--muted);font-size:.84rem;padding:6px 0}
#s-inicio .pg-nota{font-size:.74rem;color:var(--muted);margin:8px 0 0}
#s-inicio .pg-card-h{display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap;margin-bottom:8px}#s-inicio .pg-card-h h2{margin:0}
#s-inicio .pg-card-h button{font-size:.78rem;padding:6px 10px}
#s-inicio .pg-pv{display:grid;grid-template-columns:1fr auto;gap:2px 8px;padding:8px 0;border-bottom:1px solid var(--line);font-size:.84rem}#s-inicio .pg-pv:last-of-type{border-bottom:0}
#s-inicio .pg-pv b{font-weight:800}#s-inicio .pg-pv .v{text-align:right;font-weight:800;font-variant-numeric:tabular-nums}#s-inicio .pg-pv small{color:var(--muted);font-size:.74rem}
#s-inicio #pgEnt{min-height:130px}
#s-inicio .pg-b.q{grid-template-columns:minmax(0,1fr) minmax(70px,28%) auto}#s-inicio .pg-b.q .n{white-space:normal;overflow:visible}
@media(min-width:1000px){
 #s-inicio .pg-grid{grid-template-columns:minmax(0,7fr) minmax(0,5fr);grid-template-areas:"kp kp" "sem qui" "ped com" "ent ent"}
 #s-inicio .pg-kp{grid-template-columns:repeat(6,minmax(0,1fr))}
 #s-inicio .pg-kp .k b{font-size:1.7rem}
 #s-inicio .pg-b{grid-template-columns:minmax(110px,26%) 1fr auto}
 #s-inicio #pgKp{grid-area:kp}#s-inicio #pgSem{grid-area:sem}#s-inicio #pgQui{grid-area:qui}#s-inicio #pgPed{grid-area:ped}#s-inicio #pgCom{grid-area:com}#s-inicio #pgEnt{grid-area:ent}
}
@media print{@page{size:A4 landscape;margin:10mm}body.pg-imp main>section:not(#s-inicio),body.pg-imp .top,body.pg-imp nav.bn,body.pg-imp .pg-hd .acc,body.pg-imp .pg-card-h button,body.pg-imp .toast{display:none!important}
 body.pg-imp #s-inicio .pg-grid{grid-template-columns:minmax(0,7fr) minmax(0,5fr);grid-template-areas:"kp kp" "sem qui" "ped com" "ent ent"}body.pg-imp #s-inicio .pg-kp{grid-template-columns:repeat(6,minmax(0,1fr))}
 body.pg-imp #s-inicio .card{break-inside:avoid;box-shadow:none;border:1px solid var(--line)}}`;

/* ---------- datos ---------- */
const ST = { cal: null, calOk: false, calCargando: false, ent: null, entFecha: "", entCargando: false, entT: 0 };
function bodegaDist(D) { const b = Object.keys(D.bodegas || {}); return b.find(x => /DISTRIBU/i.test(x)) || b[0] || ""; }
function calCache() { const o = lg("hwf-cd", null); return o && o.sems ? o.sems : {}; }
function semanas() { const h = new Date(), l = lunesDe(h.getDay() === 0 ? mas(h, 1) : h); return [l, mas(l, 7)]; }   /* domingo: la semana que empieza mañana */
function diasProg() {   /* [{f, nombre, dd, hoy, fer, pasado, comunas[], nota}] de esta semana y la siguiente */
  const hoy = iso(new Date()), C = ST.cal || calCache(), out = [];
  semanas().forEach((l, w) => { const cal = C[semIso(l)] || null; DIAS.forEach((n, i) => { const d = mas(l, i), f = iso(d), com = cal && cal.dias && cal.dias[i + 1] ? cal.dias[i + 1] : [], nota = cal && cal.notas && cal.notas[i + 1] ? String(cal.notas[i + 1]) : "";
      out.push({ f, w, i: i + 1, nombre: n, dd: z2(d.getDate()) + "-" + z2(d.getMonth() + 1), hoy: f === hoy, fer: FER.has(f), pasado: f < hoy, comunas: com.map(String), nota, hay: !!cal }); }); });
  return out; }
function pedidos() {   /* NP pendientes de la distribuidora agrupados por comuna */
  const pb = g("paradasBase"), dd = g("diasDesde"); if (typeof pb !== "function") return { n: 0, kg: 0, ant: 0, com: [] };
  const L = pb().filter(p => !p.manual), M = {};
  L.forEach(p => { const k = nk(p.comuna) || "__sin", o = M[k] = M[k] || { k, nombre: p.comuna ? bonito(p.comuna) : "Sin comuna", n: 0, kg: 0, ant: 0 }; o.n++; o.kg += p.kg || 0; if ((typeof dd === "function" ? dd(p.fecha) : 0) >= 3) o.ant++; });
  const com = Object.values(M).sort((a, b) => b.n - a.n || b.kg - a.kg);
  return { n: L.length, kg: L.reduce((t, p) => t + (p.kg || 0), 0), ant: com.reduce((t, o) => t + o.ant, 0), com }; }
function quiebre(D) {
  const inv = g("invFilas"), b = bodegaDist(D); if (typeof inv !== "function" || !b) return { sin: [], baj: [], b };
  const NOC = new Set((D.desc || []).map(String)), L = inv(b).filter(x => x.q > 0 && !NOC.has(String(x.cod)));
  return { b, sin: L.filter(x => x.stock <= 0).sort((a, c) => c.q - a.q), baj: L.filter(x => x.stock > 0 && x.dias < 7).sort((a, c) => a.dias - c.dias) }; }
function compras(D) {
  const ab = g("abastDatos"), b = bodegaDist(D); if (typeof ab !== "function" || !b) return { P: [], tot: 0, urg: 0, n: 0 };
  const X = ab(b), C = X.L.filter(x => x.compra > 0), M = {};
  C.forEach(x => { const o = M[x.prov] = M[x.prov] || { prov: x.prov, n: 0, urg: 0, monto: 0 }; o.n++; if (x.urg) o.urg++; o.monto += x.monto; });
  const P = Object.values(M).sort((a, c) => c.monto - a.monto); return { P, tot: C.reduce((t, x) => t + x.monto, 0), urg: C.filter(x => x.urg).length, n: C.length }; }

/* ---------- tarjetas ---------- */
const pillCls = (m) => m <= 0 ? "r" : m < 4 ? "r" : "a";
function htmlKp(D, P, Q, C) {
  const dias = diasProg(), hoy = iso(new Date()), prog = new Set(); let leido = dias.some(d => d.hay);
  dias.filter(d => d.f >= hoy && !d.fer).forEach(d => d.comunas.forEach(c => prog.add(nk(c))));
  const sinDia = leido ? P.com.filter(o => o.k !== "__sin" && !prog.has(o.k)).reduce((t, o) => t + o.n, 0) + (P.com.find(o => o.k === "__sin") || { n: 0 }).n : null;
  const en = ST.ent; let entTxt = "—", entSub = "sin leer";
  if (en && en.ok) { entTxt = en.hechas + (en.plan ? " de " + en.plan : ""); entSub = en.rutas ? en.rutas + " ruta(s) enviada(s)" : "sin rutas enviadas hoy"; }
  const k = (t, v, s, c) => `<div class="k ${c || ""}"><span>${t}</span><b>${v}</b><i>${s}</i></div>`;
  return k("Pedidos pendientes", N(P.n), N(P.kg) + " kg en " + P.com.filter(o => o.k !== "__sin").length + " comunas") + k("Con 3 días o más", N(P.ant), "sin despachar", P.ant ? "av" : "")
    + k("Sin día programado", sinDia == null ? "—" : N(sinDia), sinDia == null ? "calendario sin leer" : "pedidos sin despacho próximo", sinDia ? "av" : "")
    + k("Sin stock con venta", N(Q.sin.length), "bodega " + E(bonito(Q.b || "—")), Q.sin.length ? "al" : "") + k("Stock bajo (< 7 días)", N(Q.baj.length), "quiebre próximo", Q.baj.length ? "av" : "")
    + k("Entregas de hoy", entTxt, entSub); }
function htmlSem() {
  const dias = diasProg(), P = ST.P, hoy = iso(new Date()), cnt = {}; (P ? P.com : []).forEach(o => { cnt[o.k] = o.n; });
  const sem = dias.filter(d => d.w === 0), mx = Math.max(1, ...dias.map(d => d.comunas.reduce((t, c) => t + (cnt[nk(c)] || 0), 0)));
  const fila = d => { const n = d.comunas.reduce((t, c) => t + (cnt[nk(c)] || 0), 0), ch = d.comunas.slice(0, 5).map(c => `<span>${E(bonito(c))}</span>`).join("") + (d.comunas.length > 5 ? `<span>+${d.comunas.length - 5}</span>` : "") + (d.nota ? `<span class="nt">${E(d.nota.length > 60 ? d.nota.slice(0, 58) + "…" : d.nota)}</span>` : "");
    return `<div class="pg-dia${d.hoy ? " hoy" : ""}${d.fer ? " fer" : ""}"><div class="d">${d.nombre.slice(0, 3)} ${d.dd.slice(0, 2)}<small>${d.hoy ? "hoy" : d.fer ? "feriado" : d.pasado ? "pasó" : ""}</small></div>
      <div>${ch ? `<div class="pg-ch">${ch}</div>` : `<div class="pg-vac">${d.hay ? "Sin comunas programadas" : "Calendario sin leer"}</div>`}${n || d.comunas.length ? `<div class="m">${N(n)} pedido(s) pendientes en esas comunas</div><div class="pg-tr" style="margin-top:4px"><i class="${d.pasado ? "" : "v"}" style="width:${Math.round(100 * n / mx)}%"></i></div>` : ""}</div></div>`; };
  const prox = dias.filter(d => d.w === 1 && d.comunas.length);
  return `<div class="pg-card-h"><h2>Programación de la semana <small>${E(sem[0].dd)} al ${E(sem[5].dd)}</small></h2><button type="button" class="btn" data-ir="cal">Abrir calendario</button></div>${sem.map(fila).join("")}
    ${prox.length ? `<p class="pg-nota">Próxima semana: ${prox.map(d => d.nombre.slice(0, 3) + " " + d.dd.slice(0, 2) + " (" + d.comunas.length + ")").join(" · ")}</p>` : ""}
    ${ST.calOk ? "" : '<p class="pg-nota">Calendario: copia guardada en este equipo' + (ST.calCargando ? " (actualizando…)" : "") + ".</p>"}`; }
function htmlPed() {
  const P = ST.P, hoy = iso(new Date()), dias = diasProg().filter(d => d.f >= hoy && !d.fer), leido = dias.some(d => d.hay), top = P.com.slice(0, 10), mx = Math.max(1, ...top.map(o => o.n));
  const filas = top.map(o => { const dd = leido ? dias.filter(d => d.comunas.some(c => nk(c) === o.k)).slice(0, 3).map(d => d.nombre.slice(0, 3) + " " + d.dd.slice(0, 2)) : null;
    const sub = o.k === "__sin" ? "completar comuna en el cliente" : dd == null ? "" : dd.length ? "despacho: " + dd.join(", ") : "sin día programado";
    return `<div class="pg-b"><div class="n">${E(o.nombre)}<small>${E(sub)}</small></div><div class="pg-tr"><i class="${o.k !== "__sin" && dd && !dd.length ? "a" : ""}" style="width:${Math.max(3, Math.round(100 * o.n / mx))}%"></i></div><div class="v">${N(o.n)}${o.ant ? ` <span class="pill p-wa">${o.ant} ≥3 d</span>` : ""}</div></div>`; }).join("");
  return `<div class="pg-card-h"><h2>Pedidos pendientes por comuna <small>NP Defontana</small></h2><button type="button" class="btn" data-ir="rutas">Armar rutas</button></div>
    ${filas || '<div class="pg-vac">No hay pedidos pendientes en los datos.</div>'}${P.com.length > 10 ? `<p class="pg-nota">y ${P.com.length - 10} comuna(s) más con ${N(P.com.slice(10).reduce((t, o) => t + o.n, 0))} pedido(s).</p>` : ""}
    <p class="pg-nota">Barra ámbar = comuna con pedidos y sin día de despacho programado.</p>`; }
function htmlQui(Q) {
  const L = Q.sin.slice(0, 4).concat(Q.baj).slice(0, 8), mx = 14;
  const fila = x => { const d = x.stock <= 0 ? 0 : x.dias; return `<div class="pg-b q"><div class="n" title="${E(x.nombre)}">${E(x.nombre)}<small>${x.stock <= 0 ? "SIN STOCK" : N(x.stock) + " u en bodega"} · vende ${N(x.q)} u/mes</small></div>
    <div class="pg-tr"><i class="${d < 3 ? "r" : "a"}" style="width:${x.stock <= 0 ? 2 : Math.max(4, Math.round(100 * Math.min(d, mx) / mx))}%"></i><u style="left:${Math.round(100 * 7 / mx)}%" title="7 días"></u></div><div class="v">${x.stock <= 0 ? "0 d" : N(d, 1) + " d"}</div></div>`; };
  return `<div class="pg-card-h"><h2>Quiebre próximo <small>bodega distribuidora vs su venta</small></h2><button type="button" class="btn" data-ir="inv" data-f="bajo">Ver inventario</button></div>
    ${L.length ? L.map(fila).join("") : '<div class="pg-vac">Sin productos en quiebre ni con menos de 7 días de stock.</div>'}
    <p class="pg-nota">${N(Q.sin.length)} sin stock con venta · ${N(Q.baj.length)} con menos de 7 días. Días = stock ÷ venta diaria (línea = 7 días).</p>`; }
function htmlCom(C) {
  return `<div class="pg-card-h"><h2>Qué comprar por proveedor <small>resumen de Abastecimiento</small></h2><button type="button" class="btn" data-ir="abast">Abrir Abastecimiento</button></div>
    ${C.P.slice(0, 6).map(o => `<div class="pg-pv"><b>${E(o.prov)}</b><span class="v">${typeof g("mm") === "function" ? g("mm")(o.monto) : "$" + N(o.monto)}</span><small>${N(o.n)} producto(s) a pedir</small><small style="text-align:right">${o.urg ? `<span class="pill p-bad">${o.urg} urgente(s)</span>` : '<span class="pill p-ok">sin urgentes</span>'}</small></div>`).join("") || '<div class="pg-vac">No hay compras sugeridas ahora.</div>'}
    ${C.P.length > 6 ? `<p class="pg-nota">y ${C.P.length - 6} proveedor(es) más.</p>` : ""}
    <p class="pg-nota">Total sugerido ${typeof g("mm") === "function" ? g("mm")(C.tot) : "$" + N(C.tot)} en ${N(C.n)} producto(s). El Excel por proveedor está dentro de Abastecimiento.</p>`; }
function htmlEnt() {
  const en = ST.ent, h = new Date(), f = z2(h.getDate()) + "-" + z2(h.getMonth() + 1);
  const cab = `<div class="pg-card-h"><h2>Entregas de hoy <small>${f}</small></h2><button type="button" class="btn" data-ir="seg">Seguimiento en vivo</button></div>`;
  if (!en) return cab + `<div class="pg-ld">${ST.entCargando ? "Leyendo rutas y entregas de hoy…" : "Sin conexión: no se pudieron leer las entregas de hoy."}</div>`;
  if (!en.ok) return cab + `<div class="pg-vac">${E(en.error || "No se pudo leer el seguimiento de hoy.")}</div>`;
  if (!en.veh.length) return cab + '<div class="pg-vac">Sin rutas enviadas ni entregas registradas hoy.</div>';
  return cab + en.veh.map(v => { const pc = v.plan ? Math.min(100, Math.round(100 * v.hechas / v.plan)) : (v.hechas ? 100 : 0);
    return `<div class="pg-b"><div class="n">${E(v.nombre)}<small>${v.plan ? v.plan + " parada(s) planificadas" : "sin plan enviado"}${v.otras ? " · " + v.otras + " con observación" : ""}</small></div><div class="pg-tr"><i class="v" style="width:${pc}%"></i></div><div class="v">${v.hechas}${v.plan ? "/" + v.plan : ""}</div></div>`; }).join("")
    + `<p class="pg-nota">${en.hechas} entrega(s) conforme(s) de ${en.reg} registrada(s)${en.rutas ? " · " + en.rutas + " ruta(s) enviada(s)" : ""}. Actualizado ${E(en.hora)}.</p>`; }

/* ---------- pintado ---------- */
function llenar() {
  const D = g("DATA") && g("DATA")(); if (!D) return;
  ST.P = pedidos(); const Q = quiebre(D), C = compras(D), $ = id => document.getElementById(id);
  const set = (id, h) => { const e = $(id); if (e && e.innerHTML !== h) e.innerHTML = h; };
  set("pgKp", htmlKpBox(D, Q, C)); set("pgSem", htmlSem()); set("pgPed", htmlPed()); set("pgQui", htmlQui(Q)); set("pgCom", htmlCom(C)); set("pgEnt", htmlEnt()); }
const htmlKpBox = (D, Q, C) => `<div class="pg-kp">${htmlKp(D, ST.P, Q, C)}</div>`;
async function cargarCal() {
  const c = g("cfg") && g("cfg")(), sl = g("syLlamar"); if (!c || typeof sl !== "function" || ST.calCargando) return; ST.calCargando = true;
  const sems = semanas().map(semIso); let r = null; try { r = await sl(c, { accion: "calLeer", sems }); } catch (e) {}
  ST.calCargando = false;
  if (r && r.ok && r.semanas) { ST.cal = Object.assign({}, calCache(), r.semanas); ST.calOk = true; } llenar(); }
async function cargarEnt() {
  const c = g("cfg") && g("cfg")(), sl = g("syLlamar"), fl = g("flota"); const f = iso(new Date()); if (!c || typeof sl !== "function" || ST.entCargando) return;
  if (ST.ent && ST.entFecha === f && Date.now() - ST.entT < 120000) return; ST.entCargando = true;
  let Es = null, Ru = null; try { [Es, Ru] = await Promise.all([sl(c, { accion: "logEstado", fecha: f }), sl(c, { accion: "rutaLeer", fecha: f })]); } catch (e) {}
  ST.entCargando = false; ST.entFecha = f; ST.entT = Date.now();
  if (!Es || !Es.ok) { ST.ent = Es ? { ok: false, error: Es.error } : null; llenar(); return; }
  const F = typeof fl === "function" ? fl() : [], nom = id => (F.find(v => v.id === id) || {}).nombre || id, rutas = Ru && Ru.ok && Ru.ruta ? Ru.ruta.rutas || [] : [], ent = Es.entregas || [], V = {};
  rutas.forEach(r => { const o = V[r.veh] = V[r.veh] || { nombre: r.vehNombre || nom(r.veh), plan: 0, hechas: 0, otras: 0, ids: [r.veh, r.vehNombre] }; o.plan += (r.paradas || []).length; });
  Object.keys(Es.gps || {}).forEach(id => { V[id] = V[id] || { nombre: nom(id), plan: 0, hechas: 0, otras: 0, ids: [id, nom(id)] }; });
  let hechas = 0; ent.forEach(e => { const o = Object.values(V).find(v => v.ids.includes(e.veh)) || (V[e.veh] = { nombre: e.veh || "Vehículo", plan: 0, hechas: 0, otras: 0, ids: [e.veh] }); if (/conforme/i.test(e.estado || "")) { o.hechas++; hechas++; } else o.otras++; });
  ST.ent = { ok: true, veh: Object.values(V), plan: Object.values(V).reduce((t, v) => t + v.plan, 0), hechas, reg: ent.length, rutas: rutas.length, hora: new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }) };
  llenar(); }
function pintar() {
  const box = document.getElementById("s-inicio"); if (!box) return;
  const D = g("DATA") && g("DATA")(); if (!D) { box.innerHTML = '<div class="card"><p class="muted">Sin datos todavía: conecta la app.</p></div>'; return; }
  if (!document.getElementById("pgCss")) { const s = document.createElement("style"); s.id = "pgCss"; s.textContent = CSS; document.head.appendChild(s); }
  const h = new Date(), ult = (g("lsGet") && g("lsGet")("sec", "dash")) || "dash", un = SECN[ult] || "el menú";
  if (!document.getElementById("pgGrid")) box.innerHTML = `<div class="pg"><div class="pg-hd"><div><h2>Despacho de hoy</h2><small id="pgFec"></small></div><div class="acc"><button type="button" class="btn" id="pgPdf">PDF</button><button type="button" class="btn pri" id="pgVol"></button></div></div>
    <div class="pg-grid" id="pgGrid"><div class="card" id="pgKp"></div><div class="card" id="pgSem"></div><div class="card" id="pgPed"></div><div class="card" id="pgQui"></div><div class="card" id="pgCom"></div><div class="card" id="pgEnt"></div></div></div>`;
  const dn = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"][h.getDay()];
  document.getElementById("pgFec").textContent = dn + " " + h.getDate() + " de " + MESES[h.getMonth()] + " · datos de Drive " + ((D.act && D.act.drive) || D.corte || "—") + (D.stockFecha ? " · stock al " + D.stockFecha : "");
  const vol = document.getElementById("pgVol"); vol.textContent = "Ir a " + un; vol.onclick = () => { const s = (g("lsGet") && g("lsGet")("sec", "dash")) || "dash"; if (typeof g("ir") === "function") g("ir")(s === "inicio" ? "dash" : s); };
  document.getElementById("pgPdf").onclick = () => { document.body.classList.add("pg-imp"); const q = () => document.body.classList.remove("pg-imp"); window.addEventListener("afterprint", q, { once: true }); setTimeout(() => { window.print(); setTimeout(q, 2000); }, 50); };
  document.getElementById("pgGrid").onclick = e => { const b = e.target.closest("[data-ir]"); if (!b) return; if (b.dataset.f === "bajo") { try { (0, eval)('invF = "bajo"'); } catch (x) {} } g("ir")(b.dataset.ir); };
  llenar(); cargarCal(); cargarEnt(); }
window.hwfLogPanel = { pintar, _estado: ST };
})();
