/* HWF Gerencia · Panel gráfico (09-12-2026; muestra aprobada: docs/muestras_dashboard/muestra_dashboard.html).
   TELÉFONO (10-12-2026, aprobado): bajo 1200 px es la misma pantalla en una columna (indicadores, tarjetas apiladas, mapa en una tarjeta que abre a pantalla completa con zoom y arrastre táctil); mismos datos y mismo cálculo.
   Lo publica web/patch_dashboard_mapa.py como admin/dashboard.js (se carga al abrir Más → «Panel gráfico» y queda en el caché del service
   worker). Escritorio (>= 1200 px) y teléfono (columna única). Pantalla completa sobre la app; Esc o «Volver» la cierra.
   DATOS: solo los que la app ya tiene cargados (window.hwfBi.base(): ventas por cliente/producto/día, vendedores, metas, NP Defontana, documentos por día;
   window.hwfBi.info(): proveedor y marca por producto; cobranza: cxCobr()). Sin acciones nuevas, sin datos embebidos, sin nombres de personal ni de clientes en el código.
   DEFINICIONES (CLAUDE.md): venta = facturado NETO de la DISTRIBUIDORA (sin tienda: vendedor «Tienda Hellywoof» ni «CLIENTE BOLETA»); avance de meta = facturado + NP Defontana pendientes
   (siempre con desglose); proyección = SOLO facturado al ritmo de días hábiles de Chile; ticket = venta neta ÷ documentos con venta (BASE.vdia; sin notas de crédito);
   clientes con compra = venta neta > 0 en el mes; cobranza = vence hasta hoy + 31 días más todo lo vencido. Comparación = mismo período (mismos días) del mes anterior.
   MAPA: contorno SVG propio (sin internet ni teselas). Cada comuna del cliente se normaliza (sin tildes ni mayúsculas, alias) contra datos/comunas.json; las que no calzan o están fuera de la zona
   NO se pierden: van al panel «Comunas sin ubicar» y la prueba de cuadratura exige círculos + sin ubicar = venta del mes.
   MODO «ventas» (31-12-2026, decisión de gerencia; reemplaza la del 15-12-2026): el MISMO panel en la app Ventas, «todo igual que Gerencia, menos proveedores y tienda», sin código personal.
   Se activa solo si la página define window.hwfDashVentas (web/patch_dashboard_ventas.py): base(), info(), cobranza(), metas(y, m), aviso(). Datos = acción `datosPanelVentas` del script (sin tienda).
   Alcance fijo «Distribuidora» sin selector; «Top marcas» sin la opción «Proveedor»; ni la tienda ni los proveedores se nombran en el DOM. */
(function () {
"use strict";
if (window.hwfDash) return;
const FER = new Set(["2026-01-01","2026-04-03","2026-04-04","2026-05-01","2026-05-21","2026-06-21","2026-06-29","2026-07-16","2026-08-15","2026-09-18","2026-09-19","2026-10-12","2026-10-31","2026-11-01","2026-12-08","2026-12-25","2027-01-01","2027-03-26","2027-03-27","2027-05-01","2027-05-21","2027-06-21","2027-06-28","2027-07-16","2027-08-15","2027-09-17","2027-09-18","2027-09-19","2027-10-11","2027-10-31","2027-11-01","2027-12-08","2027-12-25","2028-01-01","2028-04-14","2028-04-15","2028-05-01","2028-05-21","2028-06-20","2028-06-26","2028-07-16","2028-08-15","2028-09-18","2028-09-19","2028-10-09","2028-10-27","2028-11-01","2028-12-08","2028-12-25"]); /* lista única: web/feriados.py */
/* Mínimo de venta para marcar «sube/baja» en una comuna (pesos netos, en el mayor de los dos períodos comparados). Bajo el mínimo el círculo va gris. Propuesta: $300.000 (≈ una factura mediana). */
const UMBRAL_MIN = 300000;
const UMBRAL_PCT = 3;   /* variación (%) bajo la cual se considera «plano» */
const TIENDA = "Tienda Hellywoof";
/* Tabla de comunas, alias y regiones: datos/comunas.json (única; web/patch_dashboard_mapa.py la inserta aquí al publicar). Región g = índice en REG; la última («Otra región») queda fuera del mapa. */
const DAT = {"regiones":["Valparaíso","Metropolitana","O'Higgins","Maule","Ñuble","Biobío","La Araucanía","Los Ríos","Los Lagos","Otra región (fuera del mapa)"],"alias":{"calera":"la calera","coyhaique":"coihaique","stgo":"santiago","santiago centro":"santiago","san vicente de t-t":"san vicente","san vicente de tagua tagua":"san vicente","san vicente tagua tagua":"san vicente","san francisco de mostazal":"mostazal","marchihue":"marchigue","vina":"vina del mar","pto montt":"puerto montt","pto varas":"puerto varas","til til":"tiltil","quinta tilcoco":"quinta de tilcoco"},"comunas":[["Valparaíso",-33.047,-71.613,0],["Viña del Mar",-33.0245,-71.5518,0],["Concón",-32.93,-71.52,0],["Quilpué",-33.047,-71.443,0],["Villa Alemana",-33.042,-71.373,0],["Casablanca",-33.3194,-71.4089,0],["San Antonio",-33.593,-71.612,0],["Cartagena",-33.55,-71.6,0],["Santo Domingo",-33.64,-71.63,0],["El Quisco",-33.4,-71.7,0],["Algarrobo",-33.37,-71.67,0],["Quillota",-32.879,-71.248,0],["La Calera",-32.787,-71.213,0],["La Cruz",-32.82,-71.23,0],["Limache",-33.0,-71.27,0],["Olmué",-33.0,-71.18,0],["Quintero",-32.78,-71.53,0],["Puchuncaví",-32.72,-71.42,0],["Nogales",-32.73,-71.2,0],["Hijuelas",-32.8,-71.15,0],["Los Andes",-32.834,-70.598,0],["San Esteban",-32.8,-70.58,0],["Calle Larga",-32.84,-70.63,0],["Rinconada",-32.85,-70.7,0],["San Felipe",-32.75,-70.725,0],["Santa María",-32.75,-70.67,0],["Llaillay",-32.84,-70.97,0],["Catemu",-32.69,-70.96,0],["Panquehue",-32.8,-70.84,0],["La Ligua",-32.45,-71.23,0],["Cabildo",-32.42,-71.07,0],["Petorca",-32.25,-70.93,0],["Zapallar",-32.55,-71.46,0],["Papudo",-32.51,-71.45,0],["Santiago",-33.4489,-70.6693,1],["Providencia",-33.43,-70.61,1],["Las Condes",-33.41,-70.57,1],["Ñuñoa",-33.457,-70.597,1],["Vitacura",-33.38,-70.57,1],["Lo Barnechea",-33.35,-70.52,1],["La Reina",-33.45,-70.54,1],["Peñalolén",-33.49,-70.53,1],["Macul",-33.49,-70.6,1],["La Florida",-33.52,-70.6,1],["Puente Alto",-33.61,-70.576,1],["Pirque",-33.64,-70.55,1],["San José de Maipo",-33.64,-70.35,1],["Maipú",-33.51,-70.757,1],["Cerrillos",-33.5,-70.71,1],["Estación Central",-33.46,-70.68,1],["Pudahuel",-33.44,-70.76,1],["Cerro Navia",-33.42,-70.74,1],["Lo Prado",-33.44,-70.72,1],["Quinta Normal",-33.43,-70.7,1],["Renca",-33.4,-70.72,1],["Quilicura",-33.36,-70.73,1],["Conchalí",-33.38,-70.67,1],["Huechuraba",-33.37,-70.64,1],["Recoleta",-33.4,-70.64,1],["Independencia",-33.42,-70.66,1],["San Miguel",-33.5,-70.65,1],["San Joaquín",-33.5,-70.62,1],["La Cisterna",-33.53,-70.66,1],["El Bosque",-33.56,-70.68,1],["San Ramón",-33.54,-70.64,1],["La Granja",-33.54,-70.62,1],["La Pintana",-33.58,-70.63,1],["Lo Espejo",-33.52,-70.69,1],["Pedro Aguirre Cerda",-33.49,-70.67,1],["San Bernardo",-33.59,-70.7,1],["Calera de Tango",-33.63,-70.77,1],["Padre Hurtado",-33.57,-70.82,1],["Peñaflor",-33.61,-70.88,1],["Talagante",-33.665,-70.928,1],["El Monte",-33.68,-71.02,1],["Isla de Maipo",-33.75,-70.9,1],["Melipilla",-33.687,-71.215,1],["María Pinto",-33.52,-71.12,1],["Curacaví",-33.406,-71.133,1],["San Pedro",-33.9,-71.46,1],["Alhué",-34.04,-71.09,1],["Buin",-33.732,-70.743,1],["Paine",-33.81,-70.74,1],["Lampa",-33.28,-70.88,1],["Colina",-33.2,-70.67,1],["Tiltil",-33.08,-70.93,1],["Rancagua",-34.1708,-70.7444,2],["Machalí",-34.1808,-70.6511,2],["Graneros",-34.0647,-70.7272,2],["Mostazal",-33.98,-70.7128,2],["Codegua",-34.0353,-70.6672,2],["Requínoa",-34.285,-70.8183,2],["Rengo",-34.4022,-70.8567,2],["Olivar",-34.21,-70.82,2],["Doñihue",-34.2264,-70.965,2],["Coinco",-34.2697,-70.9722,2],["Coltauco",-34.2867,-71.0806,2],["Quinta de Tilcoco",-34.3519,-70.9631,2],["Malloa",-34.4464,-70.945,2],["San Vicente",-34.4386,-71.0786,2],["Pichidegua",-34.3586,-71.2833,2],["Peumo",-34.3833,-71.1667,2],["Las Cabras",-34.2933,-71.3092,2],["San Fernando",-34.5853,-70.989,2],["Chimbarongo",-34.7122,-71.0433,2],["Placilla",-34.6139,-71.115,2],["Nancagua",-34.6625,-71.2156,2],["Chépica",-34.7317,-71.275,2],["Santa Cruz",-34.6386,-71.3653,2],["Palmilla",-34.6036,-71.3592,2],["Peralillo",-34.485,-71.4917,2],["Lolol",-34.7286,-71.645,2],["Pumanque",-34.6064,-71.6669,2],["Marchigüe",-34.3967,-71.6189,2],["La Estrella",-34.2,-71.6667,2],["Litueche",-34.1167,-71.7333,2],["Navidad",-33.9573,-71.8337,2],["Paredones",-34.65,-71.9,2],["Pichilemu",-34.3871,-72.0033,2],["Curicó",-34.9828,-71.2394,3],["Teno",-34.8703,-71.1622,3],["Romeral",-34.9611,-71.1272,3],["Molina",-35.1144,-71.2828,3],["Sagrada Familia",-34.9947,-71.38,3],["Rauco",-34.9289,-71.3125,3],["Hualañé",-34.9767,-71.8047,3],["Licantén",-34.9833,-72.0,3],["Vichuquén",-34.8833,-72.0,3],["Talca",-35.4264,-71.6554,3],["Pelarco",-35.3739,-71.3264,3],["Río Claro",-35.2833,-71.2667,3],["San Rafael",-35.3167,-71.5167,3],["San Clemente",-35.5383,-71.4869,3],["Maule",-35.5333,-71.7,3],["Pencahue",-35.4,-71.8167,3],["Curepto",-35.0833,-72.0167,3],["Constitución",-35.3333,-72.4167,3],["Empedrado",-35.6,-72.2833,3],["Chanco",-35.7333,-72.5333,3],["Pelluhue",-35.8167,-72.5667,3],["Cauquenes",-35.9672,-72.3222,3],["San Javier",-35.5953,-71.7294,3],["Villa Alegre",-35.6869,-71.7442,3],["Yerbas Buenas",-35.6869,-71.5603,3],["Colbún",-35.695,-71.4067,3],["Linares",-35.8467,-71.5931,3],["Longaví",-35.9653,-71.6828,3],["Retiro",-36.0453,-71.76,3],["Parral",-36.1436,-71.8261,3],["Chillán",-36.6066,-72.1034,4],["Chillán Viejo",-36.6228,-72.1317,4],["San Carlos",-36.4246,-71.958,4],["Bulnes",-36.742,-72.3,4],["Quillón",-36.7378,-72.47,4],["Quirihue",-36.28,-72.54,4],["Coelemu",-36.49,-72.7,4],["Cobquecura",-36.13,-72.79,4],["Yungay",-37.12,-72.02,4],["Pemuco",-36.97,-72.1,4],["El Carmen",-36.9,-72.02,4],["Pinto",-36.7,-71.9,4],["San Ignacio",-36.82,-71.93,4],["Ñiquén",-36.29,-71.9,4],["San Nicolás",-36.5,-72.21,4],["Coihueco",-36.62,-71.83,4],["San Fabián",-36.55,-71.55,4],["Portezuelo",-36.53,-72.42,4],["Ránquil",-36.65,-72.55,4],["Treguaco",-36.43,-72.66,4],["Ninhue",-36.4,-72.4,4],["Concepción",-36.827,-73.05,5],["Talcahuano",-36.72,-73.12,5],["Hualpén",-36.79,-73.09,5],["San Pedro de la Paz",-36.84,-73.11,5],["Chiguayante",-36.92,-73.03,5],["Penco",-36.74,-72.99,5],["Tomé",-36.62,-72.96,5],["Hualqui",-36.97,-72.94,5],["Coronel",-37.03,-73.15,5],["Lota",-37.09,-73.16,5],["Santa Juana",-37.17,-72.94,5],["Florida",-36.82,-72.66,5],["Arauco",-37.25,-73.32,5],["Curanilahue",-37.48,-73.35,5],["Lebu",-37.61,-73.65,5],["Los Álamos",-37.67,-73.4,5],["Cañete",-37.8,-73.4,5],["Contulmo",-38.0,-73.23,5],["Tirúa",-38.33,-73.5,5],["Los Ángeles",-37.4697,-72.3537,5],["Cabrero",-37.03,-72.4,5],["Yumbel",-37.1,-72.55,5],["Laja",-37.28,-72.71,5],["San Rosendo",-37.27,-72.73,5],["Nacimiento",-37.5,-72.67,5],["Negrete",-37.59,-72.55,5],["Mulchén",-37.72,-72.24,5],["Santa Bárbara",-37.67,-72.02,5],["Quilleco",-37.47,-71.97,5],["Tucapel",-37.29,-71.95,5],["Quilaco",-37.68,-71.97,5],["Antuco",-37.33,-71.68,5],["Alto Biobío",-37.9,-71.3,5],["Angol",-37.795,-72.7164,6],["Renaico",-37.67,-72.58,6],["Collipulli",-37.95,-72.43,6],["Ercilla",-38.05,-72.37,6],["Victoria",-38.23,-72.33,6],["Traiguén",-38.25,-72.67,6],["Lumaco",-38.16,-72.91,6],["Purén",-38.03,-73.07,6],["Los Sauces",-37.97,-72.83,6],["Curacautín",-38.44,-71.89,6],["Lonquimay",-38.43,-71.23,6],["Lautaro",-38.53,-72.44,6],["Galvarino",-38.4,-72.78,6],["Perquenco",-38.42,-72.37,6],["Temuco",-38.739,-72.599,6],["Padre Las Casas",-38.77,-72.6,6],["Vilcún",-38.67,-72.23,6],["Cholchol",-38.6,-72.85,6],["Nueva Imperial",-38.74,-72.95,6],["Carahue",-38.71,-73.17,6],["Freire",-38.95,-72.62,6],["Pitrufquén",-38.98,-72.64,6],["Gorbea",-39.1,-72.67,6],["Toltén",-39.22,-73.23,6],["Cunco",-38.93,-72.03,6],["Melipeuco",-38.85,-71.7,6],["Villarrica",-39.285,-72.228,6],["Pucón",-39.28,-71.98,6],["Loncoche",-39.37,-72.63,6],["Curarrehue",-39.36,-71.58,6],["Teodoro Schmidt",-38.98,-73.08,6],["Saavedra",-38.78,-73.4,6],["Valdivia",-39.814,-73.246,7],["Corral",-39.89,-73.43,7],["Lanco",-39.43,-72.77,7],["Mariquina",-39.54,-72.96,7],["Máfil",-39.65,-72.95,7],["Los Lagos",-39.85,-72.81,7],["Paillaco",-40.07,-72.87,7],["Panguipulli",-39.64,-72.33,7],["Futrono",-40.13,-72.39,7],["La Unión",-40.29,-73.08,7],["Río Bueno",-40.33,-72.95,7],["Lago Ranco",-40.31,-72.5,7],["Osorno",-40.5739,-73.1335,8],["Puyehue",-40.67,-72.6,8],["San Pablo",-40.4,-73.0,8],["San Juan de la Costa",-40.5,-73.4,8],["Río Negro",-40.78,-73.22,8],["Purranque",-40.91,-73.16,8],["Puerto Octay",-40.97,-72.88,8],["Fresia",-41.15,-73.42,8],["Frutillar",-41.12,-73.05,8],["Llanquihue",-41.26,-73.01,8],["Puerto Varas",-41.32,-72.99,8],["Puerto Montt",-41.4717,-72.9369,8],["Cochamó",-41.49,-72.31,8],["Calbuco",-41.77,-73.13,8],["Maullín",-41.62,-73.6,8],["Los Muermos",-41.4,-73.46,8],["Ancud",-41.87,-73.83,8],["Quemchi",-42.14,-73.47,8],["Castro",-42.48,-73.76,8],["Dalcahue",-42.38,-73.65,8],["Chonchi",-42.62,-73.77,8],["Quellón",-43.12,-73.62,8],["La Serena",-29.9,-71.25,9],["Coquimbo",-29.95,-71.34,9],["Ovalle",-30.6,-71.2,9],["Illapel",-31.63,-71.17,9],["Los Vilos",-31.91,-71.51,9],["Salamanca",-31.78,-70.97,9],["Coihaique",-45.57,-72.07,9],["Punta Arenas",-53.16,-70.91,9],["Copiapó",-27.37,-70.33,9],["Antofagasta",-23.65,-70.4,9],["Iquique",-20.21,-70.15,9],["Arica",-18.48,-70.31,9],["Putaendo",-32.63,-70.72,0],["El Tabo",-33.45,-71.67,0],["Curaco de Vélez",-42.44,-73.59,8],["Puqueldón",-42.6,-73.65,8],["Queilén",-42.88,-73.47,8],["Quinchao",-42.47,-73.5,8],["Hualaihué",-41.97,-72.7,8],["Chaitén",-42.92,-72.71,8],["Futaleufú",-43.18,-71.87,8],["Palena",-43.62,-71.8,8],["Aysén",-45.4,-72.7,9]]};
const REG = DAT.regiones, NREG = REG.length - 1, ALIAS = DAT.alias;
const nk = s => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\(.*?\)/g, " ").replace(/[.;:]/g, " ").replace(/\b(comuna|ciudad|region)\b/g, " ").replace(/\s+/g, " ").trim();
const COM = DAT.comunas.map((p, i) => ({ i, n: p[0], k: nk(p[0]), lat: +p[1], lon: +p[2], g: +p[3] }));
const PORK = {}; COM.forEach(c => { PORK[c.k] = c; });
function geo(raw) {
  const segs = String(raw || "").split(/[,\/]/).map(nk).filter(Boolean);
  for (const k of segs) { const c = PORK[ALIAS[k] || k]; if (c) return c; }
  return null;
}
/* ================= utilidades ================= */
const $ = id => document.getElementById(id);
const N = (v, d = 1) => v.toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d });
const mm = v => N(v / 1e6, 1), CLP = v => (v < 0 ? "−$" : "$") + Math.round(Math.abs(v)).toLocaleString("es-CL");
  /* bajo un millón se muestra en miles (02-01-2027): con «$0,0 MM» un día con ventas chicas parecía en cero */
  const corto = v => v && Math.abs(v) < 1e6 ? N(v / 1e3, 0) + " mil" : mm(v), plata = v => v && Math.abs(v) < 1e6 ? "$" + N(v / 1e3, 0) + " mil" : "$" + mm(v) + " MM";
const pct = (a, b) => b > 0 ? (a / b - 1) * 100 : null;
const sg = p => p == null ? "nuevo" : (p >= 0 ? "+" : "−") + N(Math.abs(p), 1) + "%";
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const U = s => String(s).replace(/(-?\d*\.?\d+)rem/g, "calc($1*var(--u))");   /* 1 rem = tamaño base del panel (--u) */
const dim = (y, m) => new Date(y, m, 0).getDate();
const k2 = (y, m, d) => y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
const hab = (y, m, d) => { const w = new Date(y, m - 1, d).getDay(); return w !== 0 && w !== 6 && !FER.has(k2(y, m, d)); };
const habiles = (y, m, d1, d2) => { let n = 0; for (let d = d1; d <= d2; d++) if (hab(y, m, d)) n++; return n; };
const addM = (ym, n) => { const t = Math.floor(ym / 100) * 12 + (ym % 100 - 1) + n; return Math.floor(t / 12) * 100 + t % 12 + 1; };
const MESN = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], MESL = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const ymTxt = ym => MESL[ym % 100 - 1] + " " + Math.floor(ym / 100);
const nom1 = t => nk(t).split(" ")[0];
const lsG = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
const lsS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const HV = () => window.hwfDashVentas || null, MV = () => !!HV();   /* modo «ventas» (31-12-2026): todo igual que Gerencia menos proveedores y tienda */
  /* «Por facturar mañana» (15-12-2026): los pedidos pendientes (NP) se rotulan así en Ventas, Gerencia y Administración (mismo dashboard.js) */
  const PEND_T = (h = new Date()) => { const x = new Date(h.getFullYear(), h.getMonth(), h.getDate()); let n = 0;   /* próximo día hábil: «mañana», «el lunes»… (02-01-2027) */
    do { x.setDate(x.getDate() + 1); n++; } while (n < 15 && !hab(x.getFullYear(), x.getMonth() + 1, x.getDate()));
    return "por facturar " + (n === 1 ? "mañana" : "el " + ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][x.getDay()]); };
  const PEND_M = () => { const t = PEND_T(); return t[0].toUpperCase() + t.slice(1); };
const MOB = () => innerWidth < 1200;   /* teléfono / tablet angosta: una columna con desplazamiento */
const RM = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
/* ================= datos de la app ================= */
const HB = () => window.hwfBi || null;
function baseApp() { try { if (MV()) return HV().base(); const h = HB(); return h && h.base ? h.base() : null; } catch (e) { return null; } }
let PR = null;
function preparar() {
  const B = baseApp(); if (!B || !Array.isArray(B.rows) || !B.rows.length || !Array.isArray(B.clientes)) return null;
  if (PR && PR.B === B && PR.n === B.rows.length && PR.nc === B.clientes.length) return PR;
  const V = B.vend || [], tv = V.indexOf(TIENDA), anioB = B.anio || new Date().getFullYear();
  const ci = B.clientes.map((c, i) => { const raw = String((Array.isArray(B.comunaN) && B.comunaN.length === B.clientes.length && B.comunaN[i]) || c[1] || "").trim(),   /* BASE.comunaN (script 2026-12-09.4): comuna oficial; si no viene, el texto libre del informe */ g = geo(raw), nombre = String(c[0] || "");
    return { nombre, raw, g, tienda: /CLIENTE BOLETA/i.test(nombre), rut: String(c[4] || ""), nk: nk(nombre),
      gk: g && g.g < NREG ? "c" + g.i : "u:" + (g ? nk(g.n) : nk(raw) || "(sin comuna)"), lb: g ? g.n : raw ? raw : "(sin comuna)", fuera: !!(g && g.g >= NREG) }; });
  const por = {}, info = (() => { try { if (MV()) return HV().info() || []; const h = HB(); return h && h.info ? h.info() : []; } catch (e) { return []; } })();
  const porT = {};   /* tienda = vendedor «Tienda Hellywoof» o cliente «CLIENTE BOLETA» (misma definición del resto de las apps); distribuidora = todo lo demás */
  for (const r of B.rows) { const c = ci[r[0]]; if (!c) continue; const ym = (r[8] || anioB) * 100 + r[2]; if (c.tienda || r[7] === tv) (porT[ym] = porT[ym] || []).push(r); else (por[ym] = por[ym] || []).push(r); }
  const ord = o => Object.keys(o).map(Number).sort((a, b) => b - a), meses = ord(por), mesesT = ord(porT), mesesA = ord(Object.assign({}, por, porT));
  const cs = String(B.corte || ""), corte = { y: +cs.slice(0, 4) || anioB, m: +cs.slice(5, 7) || 1, d: +cs.slice(8, 10) || 28 }; corte.ym = corte.y * 100 + corte.m;
  /* 01-01-2027: el mes del corte entra en la lista aunque aún no tenga ventas (se ve en $0 con su meta y sus días). Solo si es posterior al último mes con datos; la tienda, solo si hay tienda. */
  if (B.rows.length) { const hayTienda = mesesT.length > 0;
    if (!(meses[0] >= corte.ym)) { meses.unshift(corte.ym); por[corte.ym] = por[corte.ym] || []; }
    if (hayTienda && !(mesesT[0] >= corte.ym)) { mesesT.unshift(corte.ym); porT[corte.ym] = porT[corte.ym] || []; }
    if (!(mesesA[0] >= corte.ym)) mesesA.unshift(corte.ym); }
  const cl = {}; ci.forEach((c, i) => { if (c.rut) cl[c.rut.replace(/[^0-9kK]/g, "").toUpperCase()] = i; });
  PR = { B, n: B.rows.length, nc: B.clientes.length, V, tv, ci, por, porT, porA: {}, meses, mesesT, mesesA, hayT: mesesT.length > 0, corte, info, anioB, cl };
  return PR;
}
/* FILTROS MÚLTIPLES (31-12-2026): vs = vendedores elegidos (vacío = todos) e yms = meses elegidos (orden ascendente, nunca cero). v e ym son accesores compatibles: v = primero o -1; ym = el mes más reciente. */
const ST = { yms: [], vs: [], c: null,
  get v() { return this.vs.length ? this.vs[0] : -1; }, set v(x) { this.vs = x >= 0 ? [x] : []; },
  get ym() { return this.yms.length ? this.yms[this.yms.length - 1] : 0; }, set ym(x) { this.yms = x ? [x] : []; }, mb: "pv", mo: "v", view: "full", sc: "total" };   /* mo = orden de «Top proveedores/marcas»: v = venta, m = margen (18-12-2026) */   /* sc = alcance: total (distribuidora + tienda; por defecto: son canales complementarios que se suman), dist (solo distribuidora, sin tienda), tienda (solo tienda) */
/* días de apertura de la tienda = todos los días salvo los irrenunciables: MISMA lista que av2DiasTienda (patch_avance, cuadro «Avance del mes») */
const IRR_T = ["01-01", "05-01", "09-18", "09-19", "12-25"];
const abre = (m, d) => !IRR_T.includes(String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0"));
const SCN = { dist: "Distribuidora", total: "Total", tienda: "Tienda" };
/* SIN DÍAS PARA COMPARAR (01-01-2027, pedido de gerencia «que en feriados no diga nada»): si el período en curso o el de referencia no tiene ningún día hábil (distribuidora) o de apertura (tienda; Total con tienda),
   no se muestra ninguna comparación ni el texto que la explica. Las cifras propias no cambian. */
const conTienda = () => ST.sc === "tienda" || (ST.sc === "total" && !!PR && PR.hayT && ST.v < 0 && ST.c == null);
const nDias = (y, m, hasta, ap) => { let n = 0; for (let d = 1; d <= Math.min(hasta, dim(y, m)); d++) if (ap ? abre(m, d) : hab(y, m, d)) n++; return n; };
const ytdOk = R => R.m > 1 || (nDias(R.y, 1, R.cut, conTienda()) > 0 && nDias(R.y - 1, 1, R.cut, conTienda()) > 0);   /* desde febrero el acumulado siempre trae días hábiles */
let LAST = null;
/* ================= cálculo ================= */
const enV = i => ST.vs.indexOf(i) >= 0;
function filasMes(P, sc, mk) { return sc === "dist" ? P.por[mk] : sc === "tienda" ? P.porT[mk] : (P.porA[mk] || (P.porA[mk] = (P.por[mk] || []).concat(P.porT[mk] || []))); }
/* esperado a la fecha (fracción de la meta): tiempo transcurrido de cada canal ponderado por su meta */
function espDe(A) { const tot = A.scope === "total" && !ST.vs.length && ST.c == null, tD = A.totD ? A.trD / A.totD : 0, tT = A.totT ? A.trT / A.totT : 0, meta = tot ? A.metaD + A.metaT : A.meta;
  return !(meta > 0) ? 0 : tot ? (A.metaD * tD + A.metaT * tT) / meta : A.scope === "tienda" ? tT : tD; }
function agg() { return ST.yms.length > 1 ? aggVarios() : aggMes(ST.ym, false); }   /* con UN mes es el camino de siempre */
/* un mes; yoy = comparar contra el mismo mes del año anterior (varios meses) en vez del mes anterior */
function aggMes(ym, yoy) {
  const P = PR, B = P.B, S = ST, y = Math.floor(ym / 100), m = ym % 100, act = ym === P.corte.ym, cut = act ? P.corte.d : dim(y, m), cutP = yoy && !act ? 31 : cut;
  const pm = yoy ? ym - 100 : addM(ym, -1), prior = [addM(ym, -1), addM(ym, -2), addM(ym, -3)], nPrior = Math.max(1, prior.filter(k => P.por[k]).length);
  const G = {}, grp = (c) => G[c.gk] || (G[c.gk] = { gk: c.gk, lb: c.lb, fuera: c.fuera, v: 0, pv: 0, hab: 0, sum: {}, sv: {}, cli: new Set() });
  const sc = { v: 0, pv: 0, cost: 0, pcost: 0, day: {}, dcost: {}, cli: {}, pcli: {}, br: {}, nuevoV: 0, vD: 0, vT: 0, costD: 0, costT: 0, pvD: 0, pvT: 0, pcostD: 0, pcostT: 0 };
  const tien = { v: 0, pv: 0, day: {} };   /* venta de la tienda del mes (punto aparte del mapa; no depende del filtro de comuna) */
  const rowsOf = mk => filasMes(P, S.sc, mk);
  const vend = {}, act4 = {}, last = {}; let totV = 0, totAll = 0;
  const brK = r => { const x = P.info[r[1]]; return x ? (S.mb === "ma" ? x.ma : x.pv) || "Sin dato" : "Sin dato"; };
  const meses = [ym].concat(prior); if (!meses.includes(pm)) meses.push(pm);
  for (const mk of meses) {
    const rows = rowsOf(mk); if (!rows) continue; const isCur = mk === ym, isPrev = mk === pm, isPrior = prior.includes(mk);
    for (const r of rows) {
      const c = P.ci[r[0]], v = +r[5] || 0, d = r[3] || 1, vi = r[7], esT = c.tienda || vi === P.tv, cu = (+r[4] || 0) * (+r[6] || 0);
      const vOk = esT ? S.v < 0 : (S.v < 0 || enV(vi)), cOk = esT ? S.c == null : (S.c == null || c.gk === S.c);   /* la tienda no tiene vendedor ni comuna: con filtro de vendedor o de comuna queda fuera */
      if (isCur) { if (d > cut) continue;
        if (!esT) { const g = grp(c); g.sv[vi] = (g.sv[vi] || 0) + v; totAll += v;
          if (cOk) vend[vi] = (vend[vi] || 0) + v;
          if (vOk) { totV += v; g.v += v; g.sum[r[0]] = (g.sum[r[0]] || 0) + v; }
          if (v > 0 && vOk) { const f = ym * 100 + d; if (!last[r[0]] || f > last[r[0]]) last[r[0]] = f; } }
        else if (S.v < 0) { tien.v += v; tien.day[d] = (tien.day[d] || 0) + v; }
        if (vOk && cOk) { sc.v += v; sc.cost += cu; sc.day[d] = (sc.day[d] || 0) + v; sc.dcost[d] = (sc.dcost[d] || 0) + cu; if (esT) { sc.vT += v; sc.costT += cu; } else { sc.vD += v; sc.costD += cu; sc.cli[r[0]] = (sc.cli[r[0]] || 0) + v; }
          const bk = brK(r), o = sc.br[bk] = sc.br[bk] || { v: 0, c: 0, pv: 0 }; o.v += v; o.c += cu; } }
      else if (esT) { if (isPrev && d <= cutP) { if (S.v < 0) tien.pv += v; if (vOk && cOk) { sc.pv += v; sc.pcost += cu; sc.pvT += v; sc.pcostT += cu; const bk = brK(r), o = sc.br[bk] = sc.br[bk] || { v: 0, c: 0, pv: 0 }; o.pv += v; } } }
      else { const g = grp(c);
        if (isPrior) { if (vOk) { g.hab += v; if (cOk) act4[r[0]] = (act4[r[0]] || 0) + v; }
          if (v > 0 && vOk) { const f = mk * 100 + d; if (!last[r[0]] || f > last[r[0]]) last[r[0]] = f; } }
        if (isPrev && d <= cutP && vOk) { g.pv += v; if (cOk) { sc.pv += v; sc.pcost += cu; sc.pvD += v; sc.pcostD += cu; sc.pcli[r[0]] = (sc.pcli[r[0]] || 0) + v; const bk = brK(r), o = sc.br[bk] = sc.br[bk] || { v: 0, c: 0, pv: 0 }; o.pv += v; } } }
    }
  }
  Object.values(G).forEach(g => { g.hab = g.hab / nPrior; });
  /* clientes: con compra (venta neta > 0 en el mes) y activos (venta neta > 0 en el mes o en el promedio de los 3 anteriores) */
  Object.keys(sc.cli).forEach(k => { act4[k] = (act4[k] || 0) + sc.cli[k]; });
  const conCompra = Object.values(sc.cli).filter(v => v > 0).length, conCompraPrev = Object.values(sc.pcli).filter(v => v > 0).length, activos = Object.values(act4).filter(v => v > 0).length;
  /* documentos con venta: BASE.docsCD = [[cliente, aaaammdd, aaaammdd…]] (script 2026-12-09.4; permite ticket por comuna) o, si no viene, BASE.vdia [aaaammdd, vendedor, documentos sin NC, neto contado] */
  let docsD = 0, pdocsD = 0, docsT = 0, pdocsT = 0, hayDocs = false, porComuna = false; const docDiaD = {}, docDiaT = {};
  if (S.sc !== "tienda") {
    if (Array.isArray(B.docsCD) && B.docsCD.length && S.v < 0) { porComuna = hayDocs = true;
      B.docsCD.forEach(x => { const c = P.ci[x[0]]; if (!c || c.tienda || (S.c != null && c.gk !== S.c)) return; for (let k = 1; k < x.length; k++) { const f = +x[k], fm = Math.floor(f / 100), fd = f % 100;
        if (fm === ym && fd <= cut) { docsD++; docDiaD[fd] = (docDiaD[fd] || 0) + 1; } else if (fm === pm && fd <= cutP) pdocsD++; } }); }
    else (B.vdia || []).forEach(x => { if (x[1] === P.tv || (S.v >= 0 && !enV(x[1]))) return; const f = +x[0], fm = Math.floor(f / 100), fd = f % 100; if (x[2]) hayDocs = true;
      if (fm === ym && fd <= cut) { docsD += +x[2] || 0; docDiaD[fd] = (docDiaD[fd] || 0) + (+x[2] || 0); } else if (fm === pm && fd <= cutP) pdocsD += +x[2] || 0; }); }
  if (S.sc !== "dist" && S.v < 0 && S.c == null && P.tv >= 0) (B.vdia || []).forEach(x => { if (x[1] !== P.tv) return; const f = +x[0], fm = Math.floor(f / 100), fd = f % 100; if (x[2]) hayDocs = true;   /* documentos de la tienda: BASE.vdia del vendedor «Tienda Hellywoof» */
    if (fm === ym && fd <= cut) { docsT += +x[2] || 0; docDiaT[fd] = (docDiaT[fd] || 0) + (+x[2] || 0); } else if (fm === pm && fd <= cutP) pdocsT += +x[2] || 0; });
  const docs = docsD + docsT, pdocs = pdocsD + pdocsT, docDia = {}; [docDiaD, docDiaT].forEach(o => Object.keys(o).forEach(k => { docDia[k] = (docDia[k] || 0) + o[k]; }));
  /* metas y pendientes */
  const h = HB(); let metaD = 0; try { metaD = MV() ? 0 : (h && h.meta ? h.meta(y, m) : 0) || 0; } catch (e) {}
  const MT = (() => { try { if (MV()) return HV().metas(y, m) || null; if (typeof METAS !== "undefined" && METAS && METAS.mes === m && METAS.anio === y && METAS.metas) return METAS.metas; } catch (e) {} return Number(B.metaMes) === m && (!B.anio || B.anio === y) ? B.metas || null : null; })();
  const nameV = i => P.V[i];
  const metaV = i => MT && MT[nameV(i)] > 0 ? +MT[nameV(i)] : 0;
  const libre = S.v < 0 && S.c == null;   /* la tienda no tiene vendedor ni comuna: solo entra al avance y a la proyección sin esos filtros */
  const cotsAll = act ? (B.cots || []) : [], cots = cotsAll.filter(c => nom1(c[4]) !== nom1(TIENDA)), cotsT = cotsAll.filter(c => nom1(c[4]) === nom1(TIENDA));
  const cliPorNombre = (() => { const o = {}; P.ci.forEach((c, i) => { o[c.nk] = i; }); return o; })();
  const cotOk = c => { if (S.c != null) { const i = cliPorNombre[nk(c[2])]; if (i == null || P.ci[i].gk !== S.c) return false; } return true; };
  const cotV = (c, vi) => nom1(c[4]) === nom1(nameV(vi));
  const pendD = S.sc === "tienda" ? 0 : cots.filter(c => cotOk(c) && (S.v < 0 || S.vs.some(i => cotV(c, i)))).reduce((a, c) => a + (+c[7] || 0), 0);
  const pendT = S.sc !== "dist" && libre ? cotsT.reduce((a, c) => a + (+c[7] || 0), 0) : 0, pend = pendD + pendT;
  const vendIdx = P.V.map((n, i) => i).filter(i => i !== P.tv);
  const pendV = {}; vendIdx.forEach(i => { pendV[i] = cots.filter(c => cotOk(c) && cotV(c, i)).reduce((a, c) => a + (+c[7] || 0), 0); });
  if (MV() && MT) metaD = Object.values(MT).reduce((t, v) => t + (Number(v) || 0), 0);   /* modo ventas: la meta del mes es la del vendedor (MT solo trae la suya) */
  const metaT = MV() ? 0 : MT ? Object.entries(MT).filter(([k]) => /tienda|hellywoof/i.test(k)).reduce((t, [, v]) => t + (Number(v) || 0), 0) : 0;   /* misma regla que «Avance del mes» (patch_avance) */
  const metaVs = S.vs.every(i => metaV(i) > 0) ? S.vs.reduce((t, i) => t + metaV(i), 0) : 0;   /* varios vendedores: suma; si a alguno le falta meta no hay meta ni % */
  const meta = S.sc === "tienda" ? metaT : S.c != null ? 0 : S.v >= 0 ? metaVs : S.sc === "total" ? metaD + metaT : metaD;
  /* días del gráfico: distribuidora = hábiles (Chile); tienda y total = días de apertura (todos salvo irrenunciables) */
  const dmm = dim(y, m), H = []; for (let d = 1; d <= dmm; d++) if (S.sc === "dist" ? hab(y, m, d) : abre(m, d)) H.push(d);
  const tot = H.length, tr = act ? H.filter(d => d <= cut).length : tot, ritmo = tr ? (S.sc === "dist" ? sc.vD : sc.v) / tr : 0;
  /* proyección de cierre = SOLO facturado: distribuidora al ritmo de días hábiles; tienda al ritmo de días de apertura; total = suma de las dos (nunca pendientes) */
  const totD = habiles(y, m, 1, dmm), trD = act ? habiles(y, m, 1, cut) : totD, totT = H.length ? Array.from({ length: dmm }, (_, i) => i + 1).filter(d => abre(m, d)).length : 0, trT = act ? Array.from({ length: Math.min(cut, dmm) }, (_, i) => i + 1).filter(d => abre(m, d)).length : totT;
  const projD = S.sc === "tienda" ? 0 : act ? (trD ? sc.vD / trD * totD : sc.vD) : sc.vD, projT = S.sc === "dist" ? 0 : act ? (trT ? sc.vT / trT * totT : sc.vT) : sc.vT, proy = projD + projT;
  /* cuadratura: círculos (comunas ubicadas en el mapa) + sin ubicar + punto de la tienda = venta del mes del alcance (con el filtro de vendedor) */
  const tienV = S.sc === "dist" ? 0 : tien.v;
  const loc = Object.values(G).filter(g => g.gk[0] === "c"), unl = Object.values(G).filter(g => g.gk[0] === "u").sort((a, b) => b.v - a.v);
  const circ = loc.reduce((a, g) => a + g.v, 0), sin = unl.reduce((a, g) => a + g.v, 0);
  const serie = H.filter(d => d <= cut).map(d => ({ v: sc.day[d] || 0, c: sc.dcost[d] || 0, n: docDia[d] || 0 }));
  const R = { ym, y, m, act, cut, pm, scope: S.sc, multi: false, cmpOk: true, serie, act4, G, sc, vend, last, totV, totAll, circ, sin, loc, unl, conCompra, conCompraPrev, activos, docs, pdocs, docsD, pdocsD, docsT, pdocsT, hayDocs, porComuna, docDia, metaD, metaT, MT, metaV, meta, pend, pendD, pendT, pendV, vendIdx, tot, tr, ritmo, proy, projD, projT, totD, trD, totT, trT, H, nPrior,
    tien: { v: tienV, pv: S.sc === "dist" ? 0 : tien.pv, day: tien.day },
    cuadra: { circ, sin, tien: tienV, tot: totV + tienV, dif: Math.round(circ + sin + tienV - (totV + tienV)) } };
  /* días que se comparan: [en curso, referencia] del alcance y, aparte, [en curso, referencia] hábiles de la distribuidora (comunas y clientes son solo de ella) */
  const py = Math.floor(pm / 100), pmm = pm % 100;
  R.dcmp = [nDias(y, m, cut, conTienda()), nDias(py, pmm, cutP, conTienda()), nDias(y, m, cut, false), nDias(py, pmm, cutP, false)];
  R.sinS = !(R.dcmp[0] && R.dcmp[1]); R.sinD = !(R.dcmp[2] && R.dcmp[3]);
  R.porMes = [R]; R.esp = espDe(R); R.espV = () => totD ? trD / totD : 0;
  return R;
}
/* ---- varios meses: cada mes por separado y se combinan (31-12-2026). Sumas: venta, costo, documentos, pendientes, proyección; clientes = UNIÓN; meta solo si la tienen TODOS los meses; comparación = mismos meses del año anterior ---- */
function aggVarios() {
  const P = PR, S = ST, M = S.yms.map(k => aggMes(k, true)), L = M[M.length - 1], sum = f => M.reduce((a, x) => a + (f(x) || 0), 0);
  const addO = (o, src) => { Object.keys(src).forEach(k => { o[k] = (o[k] || 0) + src[k]; }); };
  const sc = { br: {}, cli: {}, pcli: {}, day: {}, dcost: {} };
  ["v", "pv", "cost", "pcost", "nuevoV", "vD", "vT", "costD", "costT", "pvD", "pvT", "pcostD", "pcostT"].forEach(k => { sc[k] = sum(x => x.sc[k]); });
  const G = {}, vend = {}, pendV = {};
  M.forEach(x => { addO(sc.cli, x.sc.cli); addO(sc.pcli, x.sc.pcli); addO(vend, x.vend); addO(pendV, x.pendV);
    Object.entries(x.sc.br).forEach(([k, o]) => { const t = sc.br[k] = sc.br[k] || { v: 0, c: 0, pv: 0 }; t.v += o.v; t.c += o.c; t.pv += o.pv; });
    Object.values(x.G).forEach(g => { const t = G[g.gk] || (G[g.gk] = { gk: g.gk, lb: g.lb, fuera: g.fuera, v: 0, pv: 0, hab: 0, sum: {}, sv: {}, cli: new Set() }); t.v += g.v; t.pv += g.pv; addO(t.sum, g.sum); addO(t.sv, g.sv); }); });
  Object.values(M[0].G).forEach(g => { G[g.gk].hab = g.hab; });   /* habitual = promedio de los 3 meses anteriores al primero elegido */
  const act4 = Object.assign({}, M[0].act4); M.slice(1).forEach(x => addO(act4, x.sc.cli));
  /* última compra: desde 3 meses antes del primer elegido hasta el último (incluye los meses intermedios no elegidos) */
  const last = {}; for (let k = addM(M[0].ym, -3); k <= L.ym; k = addM(k, 1)) (filasMes(P, S.sc, k) || []).forEach(r => { const c = P.ci[r[0]], d = r[3] || 1; if (!c || c.tienda || r[7] === P.tv || !(+r[5] > 0) || (S.vs.length && !enV(r[7])) || (k === P.corte.ym && d > P.corte.d)) return; const f = k * 100 + d; if (!last[r[0]] || f > last[r[0]]) last[r[0]] = f; });
  /* comparación: si en algún mes elegido falta la venta del mismo mes del año anterior, no se muestra variación */
  const cmpOk = M.every(x => (S.sc === "tienda" || !P.por[x.ym] || !!P.por[x.ym - 100]) && (S.sc === "dist" || S.vs.length || S.c != null || !P.porT[x.ym] || !!P.porT[x.ym - 100]) && !!(filasMes(P, S.sc, x.ym - 100) || []).length);
  const tien = { v: sum(x => x.tien.v), pv: sum(x => x.tien.pv), day: {} };
  let conCompraPrev = Object.values(sc.pcli).filter(v => v > 0).length, pdocs = sum(x => x.pdocs), pdocsD = sum(x => x.pdocsD), pdocsT = sum(x => x.pdocsT);
  if (!cmpOk) { sc.pv = sc.pcost = sc.pvD = sc.pvT = sc.pcostD = sc.pcostT = 0; sc.pcli = {}; conCompraPrev = 0; pdocs = pdocsD = pdocsT = 0; tien.pv = 0; Object.values(G).forEach(g => { g.pv = 0; }); Object.values(sc.br).forEach(o => { o.pv = 0; }); }
  /* metas: la suma solo si TODOS los meses elegidos tienen meta */
  const metaTodos = f => M.every(x => f(x) > 0) ? sum(f) : 0, algunos = f => M.some(x => f(x) > 0) && !M.every(x => f(x) > 0);
  const metaD = metaTodos(x => x.metaD), metaT = metaTodos(x => x.metaT), mixta = algunos(x => x.metaD) || algunos(x => x.metaT), metaV = i => metaTodos(x => x.metaV(i));
  const meta = S.sc === "tienda" ? metaT : S.c != null ? 0 : S.vs.length ? (S.vs.every(i => metaV(i) > 0) ? S.vs.reduce((t, i) => t + metaV(i), 0) : 0) : S.sc === "total" ? (mixta ? 0 : metaD + metaT) : metaD;
  const tot = sum(x => x.tot), tr = sum(x => x.tr), ritmo = tr ? (S.sc === "dist" ? sc.vD : sc.v) / tr : 0;
  const loc = Object.values(G).filter(g => g.gk[0] === "c"), unl = Object.values(G).filter(g => g.gk[0] === "u").sort((a, b) => b.v - a.v);
  const circ = loc.reduce((a, g) => a + g.v, 0), sin = unl.reduce((a, g) => a + g.v, 0), totV = sum(x => x.totV), tienV = tien.v;
  const docsD = sum(x => x.docsD), docsT = sum(x => x.docsT), hayDocs = M.some(x => x.hayDocs) && M.every(x => x.docs > 0 || !(x.sc.v > 0));
  const A = { ym: L.ym, y: L.y, m: L.m, act: M.some(x => x.act), cut: L.cut, pm: L.pm, scope: S.sc, multi: true, cmpOk, porMes: M, serie: [].concat(...M.map(x => x.serie)), act4, G, sc, vend, last, totV, totAll: sum(x => x.totAll), circ, sin, loc, unl,
    conCompra: Object.values(sc.cli).filter(v => v > 0).length, conCompraPrev, activos: Object.values(act4).filter(v => v > 0).length, docs: docsD + docsT, pdocs, docsD, pdocsD, docsT, pdocsT, hayDocs, porComuna: M.every(x => x.porComuna), docDia: {},
    metaD, metaT, MT: null, metaV, meta, pend: sum(x => x.pend), pendD: sum(x => x.pendD), pendT: sum(x => x.pendT), pendV, vendIdx: L.vendIdx, tot, tr, ritmo, proy: sum(x => x.proy), projD: sum(x => x.projD), projT: sum(x => x.projT), totD: sum(x => x.totD), trD: sum(x => x.trD), totT: sum(x => x.totT), trT: sum(x => x.trT), H: [], nPrior: M[0].nPrior,
    tien, cuadra: { circ, sin, tien: tienV, tot: totV + tienV, dif: Math.round(circ + sin + tienV - (totV + tienV)) } };
  A.dcmp = [0, 1, 2, 3].map(i => sum(x => x.dcmp[i])); A.sinS = !(A.dcmp[0] && A.dcmp[1]); A.sinD = !(A.dcmp[2] && A.dcmp[3]);
  const tf = S.sc === "total" && !S.vs.length && S.c == null, mm_ = x => tf ? x.metaD + x.metaT : x.meta;
  A.esp = meta > 0 && sum(mm_) > 0 ? sum(x => espDe(x) * mm_(x)) / sum(mm_) : 0;
  A.espV = i => sum(x => x.metaV(i)) > 0 ? sum(x => x.metaV(i) * x.espV()) / sum(x => x.metaV(i)) : 0;
  return A;
}
/* ---- textos de los filtros ---- */
const mesesCorto = yms => { const a = yms.map(k => Math.floor(k / 100)), mes = k => MESL[k % 100 - 1];
  if (yms.length === 1) return ymTxt(yms[0]);
  if (yms.length === 2) return a[0] === a[1] ? mes(yms[0]) + " + " + ymTxt(yms[1]) : ymTxt(yms[0]) + " + " + ymTxt(yms[1]);
  return yms.length + " meses"; };
/* para rótulos de tarjetas: siempre dice cuáles son */
const mesesTxt = () => { const yms = ST.yms; if (yms.length < 3) return mesesCorto(yms);
  const seguidos = yms.every((k, i) => !i || k === addM(yms[i - 1], 1)), mismo = yms.every(k => Math.floor(k / 100) === Math.floor(yms[0] / 100)), mes = k => MESL[k % 100 - 1];
  if (seguidos) return (mismo ? mes(yms[0]) : ymTxt(yms[0])) + "–" + ymTxt(yms[yms.length - 1]);
  return mismo && yms.length <= 4 ? yms.map(mes).join(", ") + " " + Math.floor(yms[0] / 100) : yms.map(k => mes(k) + " " + String(Math.floor(k / 100)).slice(2)).join(", "); };
const anioAnt = () => { const y = Math.floor(ST.yms[0] / 100); return ST.yms.every(k => Math.floor(k / 100) === y) ? "mismos meses " + (y - 1) : "mismos meses del año anterior"; };
const vendTxt = () => ST.vs.length > 3 ? ST.vs.length + " vendedores" : ST.vs.map(i => PR.V[i]).join(" + ");
const sinMetaTxt = A => A.multi && ST.c == null ? "sin meta para todos los meses" : ST.vs.length > 1 && ST.c == null ? "sin meta para todos los vendedores elegidos" : ST.c != null ? "sin meta por comuna" : "sin meta cargada";
/* clase de color de un círculo: sube / plano / baja según variación, solo sobre el mínimo de venta */
function clsCom(g) { if (LAST && (LAST.cmpOk === false || LAST.sinD)) return "nd"; const mx = Math.max(g.v, g.pv); if (mx < UMBRAL_MIN) return "nd"; if (g.pv <= 0) return "up"; const p = (g.v / g.pv - 1) * 100; return p >= UMBRAL_PCT ? "up" : p <= -UMBRAL_PCT ? "dn" : "fl"; }
function clsP(p) { return p == null ? "up" : p >= UMBRAL_PCT ? "up" : p <= -UMBRAL_PCT ? "dn" : "fl"; }
const arrow = c => c === "up" ? "▲" : c === "dn" ? "▼" : "▬";
/* ================= estilos ================= */
const CSS = `
#hwfd{--u:clamp(11px,.68vw,14px);font-size:var(--u);--bg:#04141E;--bg2:#072B3F;--pn:rgba(11,49,71,.58);--pn-s:rgba(16,66,94,.55);--bd:rgba(128,198,201,.20);--bd2:rgba(128,198,201,.42);--tx:#EEF7FA;--mut:#8FB6C4;--dim:#5E8497;--t:#80C6C9;--t2:#4DB3BA;--up:#3DE0A0;--fl:#F5BE4F;--dn:#FF6B6B;--nd:#7C97A5;--warn:#FF8A5B;--ocean:#05202F;--land:#0F4562;--r0:#124C6C;--r1:#0F4361;--arg:#082637;--line:rgba(128,198,201,.10);--rg:rgba(128,198,201,.16);--glass-hi:rgba(255,255,255,.07);--sh:0 10px 30px rgba(0,0,0,.35);--grid:rgba(128,198,201,.045);--glow:.9;--tk:rgba(4,20,30,.8);--f:Inter,"Inter var","Segoe UI Variable","Segoe UI",system-ui,-apple-system,Roboto,sans-serif;color-scheme:dark}
#hwfd[data-theme=light]{--bg:#E4EDF2;--bg2:#F4F8FA;--pn:rgba(255,255,255,.78);--pn-s:rgba(255,255,255,.9);--bd:rgba(11,49,71,.13);--bd2:rgba(11,49,71,.3);--tx:#0B2230;--mut:#4F6877;--dim:#7D95A3;--t:#1B8D95;--t2:#14727A;--up:#13935D;--fl:#B87708;--dn:#D23B3B;--nd:#8397A3;--warn:#D2562B;--ocean:#D3E5EF;--land:#F8FBFC;--r0:#F1F6F8;--r1:#E7EFF3;--arg:#E4EBEF;--line:rgba(11,49,71,.08);--rg:rgba(11,49,71,.14);--glass-hi:rgba(255,255,255,.9);--sh:0 8px 22px rgba(11,49,71,.10);--grid:rgba(11,49,71,.05);--glow:.35;--tk:rgba(255,255,255,.85);color-scheme:light}
#hwfd{position:fixed;inset:0;z-index:9500;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;font-family:var(--f);color:var(--tx);font-feature-settings:"tnum","cv11","ss01";font-variant-numeric:tabular-nums;line-height:1.3;background:radial-gradient(1200px 700px at 12% -10%,var(--bg2),transparent 60%),radial-gradient(900px 600px at 100% 100%,rgba(77,179,186,.13),transparent 60%),var(--bg)}
#hwfd *{box-sizing:border-box}
#hwfd::before{content:"";position:absolute;inset:0;pointer-events:none;background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:44px 44px;mask-image:radial-gradient(ellipse at 50% 40%,#000 30%,transparent 85%)}
.hd-app{position:relative;height:100%;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;gap:.55rem;padding:.6rem .75rem .5rem}
.hd-hd{display:flex;align-items:center;gap:.8rem;min-width:0}
.hd-logo{display:flex;align-items:center;gap:.55rem;font-weight:800;letter-spacing:-.01em;font-size:1.25rem;white-space:nowrap}
.hd-logo i{width:1.7rem;height:1.7rem;border-radius:.55rem;background:linear-gradient(135deg,var(--t),#2B7C9A);display:grid;place-items:center;box-shadow:0 0 18px rgba(128,198,201,.45);color:#04202e;font-style:normal;font-size:.9rem;font-weight:900}
.hd-logo small{display:block;font-size:.66rem;font-weight:600;color:var(--mut);letter-spacing:.08em;text-transform:uppercase}
.hd-ctl{display:flex;align-items:center;gap:.5rem;margin-left:auto}
.hd-ctl label,.hd-ctl .hd-mfw{font-size:.62rem;text-transform:uppercase;letter-spacing:.08em;color:var(--mut);font-weight:700;display:grid;gap:.1rem}
.hd-mfb{display:flex;align-items:center;justify-content:space-between;gap:.5rem;text-align:left}.hd-mfb>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.hd-mfb::after{content:"▾";color:var(--mut);flex:none}.hd-mfb:disabled{opacity:.9;cursor:default}.hd-mfb:disabled::after{content:""}
.hd-ctl .hd-lms .hd-mfb{width:11.5rem}.hd-ctl .hd-lvd .hd-mfb{width:13rem}
.hd-mfp{position:fixed;z-index:60;overflow-y:auto;overscroll-behavior:contain;max-width:calc(100% - 16px);background:var(--bg2);color:var(--tx);border:1px solid var(--bd2);border-radius:.65rem;box-shadow:var(--sh);padding:.25rem;font-size:.8rem;scrollbar-width:thin;scrollbar-color:var(--bd2) transparent}
.hd-mfo{display:flex;align-items:center;gap:.55rem;padding:.32rem .55rem;border-radius:.4rem;cursor:pointer;font-weight:600;white-space:nowrap}.hd-mfo:hover{background:rgba(128,198,201,.14)}.hd-mfo:focus-within{background:rgba(128,198,201,.2);box-shadow:inset 0 0 0 1px var(--bd2)}
.hd-mfr{display:flex;align-items:center;gap:.25rem}.hd-mfr .hd-mfo{flex:1 1 auto}
.hd-mfs{flex:none;border:1px solid var(--bd2);background:transparent;color:var(--mut);font:inherit;font-size:.72rem;font-weight:700;border-radius:.4rem;padding:.16rem .5rem;margin-right:.2rem;cursor:pointer}.hd-mfs:hover,.hd-mfs:focus-visible{background:var(--t);color:#04202e;border-color:var(--t);outline:none}
.hd-mfo input{margin:0;width:1.05rem;height:1.05rem;accent-color:var(--t);flex:none;cursor:pointer}.hd-mfo input[aria-disabled=true]{opacity:.6;cursor:default}
.hd-ctl select,.hd-btn{background:var(--pn-s);color:var(--tx);border:1px solid var(--bd);border-radius:.55rem;padding:.3rem .55rem;font-weight:650;font-size:.8rem;font-family:inherit;cursor:pointer;backdrop-filter:blur(8px);transition:border-color .2s,background .2s}
.hd-ctl select:hover,.hd-btn:hover:not(:disabled){border-color:var(--bd2)}
.hd-seg{display:inline-flex;border:1px solid var(--bd);border-radius:.55rem;overflow:hidden;background:var(--pn-s)}
.hd-seg button{border:0;background:none;color:var(--mut);padding:.32rem .6rem;font-size:.74rem;font-weight:700;font-family:inherit;cursor:pointer;transition:all .2s}
.hd-seg button[aria-pressed=true]{background:linear-gradient(135deg,var(--t),var(--t2));color:#03202c}
.hd-chipf{display:none;align-items:center;gap:.35rem;background:rgba(128,198,201,.16);border:1px solid var(--bd2);border-radius:99px;padding:.2rem .35rem .2rem .7rem;font-size:.78rem;font-weight:700;white-space:nowrap}
.hd-chipf.on{display:inline-flex}.hd-chipf button{border:0;background:var(--t);color:#04202e;width:1.2rem;height:1.2rem;border-radius:50%;cursor:pointer;font-weight:900;line-height:1;padding:0}
.hd-pn{position:relative;background:var(--pn);border:1px solid var(--bd);border-radius:.8rem;display:flex;flex-direction:column;min-height:0;min-width:0;backdrop-filter:blur(14px) saturate(1.3);box-shadow:var(--sh),inset 0 1px 0 var(--glass-hi)}
.hd-pn::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(135deg,rgba(128,198,201,.10),transparent 35%);opacity:var(--glow)}
.hd-pn h3{margin:0;padding:.5rem .75rem .15rem;font-size:.7rem;font-weight:750;letter-spacing:.09em;text-transform:uppercase;color:var(--mut);display:flex;align-items:center;gap:.4rem;white-space:nowrap;overflow:hidden}
.hd-pn h3 em{font-style:normal;margin-left:auto;font-weight:600;letter-spacing:0;text-transform:none;color:var(--dim);font-size:.68rem;overflow:hidden;text-overflow:ellipsis}
.hd-bd{flex:1;min-height:0;position:relative;overflow:hidden;padding:.15rem .75rem .55rem}
.hd-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr)) minmax(0,1.45fr);gap:.55rem}
.hd-yt{grid-template-columns:1.35fr 1fr;align-items:start}
.hd-yc{min-width:0}
.hd-yc .hd-ks{margin-top:.1rem}
.hd-k{position:relative;padding:.55rem .8rem .5rem;display:grid;grid-template-columns:1fr auto;align-items:center;gap:.1rem .5rem;overflow:hidden}
.hd-k::before{content:"";position:absolute;left:0;top:.7rem;bottom:.7rem;width:3px;border-radius:3px;background:linear-gradient(var(--t),transparent);box-shadow:0 0 12px var(--t)}
.hd-kl{grid-column:1/-1;font-size:.64rem;font-weight:750;letter-spacing:.09em;text-transform:uppercase;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hd-kv{font-size:clamp(1.5rem,2.05vw,2.3rem);font-weight:800;letter-spacing:-.025em;line-height:1.05;white-space:nowrap}
.hd-ks{grid-column:1;font-size:.7rem;color:var(--mut);line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hd-kg{grid-column:2;grid-row:2/4;width:clamp(3.3rem,4.6vw,5.4rem);height:clamp(2.6rem,3.2vw,3.6rem)}
.hd-kg svg{width:100%;height:100%;overflow:visible}
.hd-cp{display:inline-flex;align-items:center;gap:.15rem;border-radius:99px;padding:0 .4rem;font-weight:750;font-size:.68rem}
.hd-cp.up{color:var(--up);background:rgba(61,224,160,.13)}.hd-cp.dn{color:var(--dn);background:rgba(255,107,107,.13)}.hd-cp.fl{color:var(--fl);background:rgba(245,190,79,.13)}.hd-cp.nd{color:var(--nd);background:rgba(124,151,165,.14)}
.ring-t{font-size:.62rem;font-weight:800;fill:var(--tx)}
.hd-main{display:grid;grid-template-columns:minmax(0,24fr) minmax(0,52fr) minmax(0,24fr);gap:.55rem;min-height:0}
.hd-col{display:flex;flex-direction:column;gap:.55rem;min-height:0}
.hd-row{display:grid;align-items:center;gap:.45rem;padding:.12rem .25rem;border-radius:.4rem;cursor:pointer;font-size:.75rem;transition:background .2s}
.hd-row:hover{background:rgba(128,198,201,.10)}.hd-row.sel{background:rgba(128,198,201,.2);box-shadow:inset 0 0 0 1px var(--bd2)}.hd-row.dim{opacity:.42}
.hd-rk,.hd-mc,.hd-sc{height:1.45rem}
.hd-rk{grid-template-columns:5.4rem minmax(0,1fr) 3.5rem 3rem}
.hd-nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}
.hd-tr{height:.55rem;border-radius:.3rem;background:rgba(128,198,201,.09);position:relative}
.hd-tr>i{position:absolute;left:0;top:0;bottom:0;border-radius:.3rem;background:linear-gradient(90deg,color-mix(in srgb,var(--c,var(--t)) 45%,transparent),var(--c,var(--t)));box-shadow:0 0 10px color-mix(in srgb,var(--c,var(--t)) 50%,transparent);transition:width .6s cubic-bezier(.2,.8,.2,1)}
.hd-tr>b{position:absolute;top:-.2rem;bottom:-.2rem;width:2px;background:var(--tx);border-radius:2px;box-shadow:0 0 6px var(--tx)}
.hd-tr>u{position:absolute;left:0;top:0;bottom:0;border-radius:.3rem;background:repeating-linear-gradient(135deg,rgba(128,198,201,.45) 0 3px,rgba(128,198,201,.12) 3px 6px);transition:all .6s}
.hd-v{text-align:right;font-weight:700}.hd-d{text-align:right;font-weight:700;font-size:.7rem}
.up{color:var(--up)}.dn{color:var(--dn)}.fl{color:var(--fl)}.nd{color:var(--nd)}
.hd-vd{grid-template-columns:6.6rem minmax(0,1fr) 5.4rem}#hd-bVend{display:flex;flex-direction:column}#hd-bVend .hd-row{flex:1;max-height:2.7rem;min-height:1.2rem}
.hd-mc{grid-template-columns:6rem minmax(0,1fr) 3.4rem 2.6rem}
.hd-sc{grid-template-columns:minmax(0,1fr) 2.6rem 3.4rem 3.6rem;font-size:.74rem}
.hd-hint{font-size:.64rem;color:var(--dim)}
.hd-lg{display:flex;gap:.8rem;flex-wrap:wrap;font-size:.64rem;color:var(--mut);margin-bottom:.2rem}.hd-lg i{display:inline-block;width:.7rem;height:.45rem;border-radius:2px;margin-right:.25rem;vertical-align:middle}
.hd-cob{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin-bottom:.45rem}
.hd-cob div b{display:block;font-size:1.35rem;font-weight:800;letter-spacing:-.02em}.hd-cob span{font-size:.62rem;text-transform:uppercase;letter-spacing:.07em;color:var(--mut);font-weight:700}
.hd-stk{display:flex;height:.7rem;border-radius:.4rem;overflow:hidden;gap:2px;margin-bottom:.35rem}.hd-stk i{display:block;transition:flex .6s}
.hd-mp .hd-bd{padding:0}
#hd-mapbox{position:absolute;inset:0;border-radius:inherit;overflow:hidden;background:radial-gradient(ellipse at 40% 45%,color-mix(in srgb,var(--ocean) 60%,#0a4a6a) 0,var(--ocean) 70%)}
#hd-map{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;display:block}
.hd-mt{position:absolute;left:.9rem;top:.7rem;z-index:3;pointer-events:none}.hd-mt b{font-size:1rem;font-weight:800;letter-spacing:-.01em;display:block}.hd-mt span{font-size:.7rem;color:var(--mut)}
.hd-zm{position:absolute;right:.7rem;top:.65rem;z-index:3;display:flex;gap:.35rem;flex-wrap:wrap;justify-content:flex-end;max-width:62%}
.hd-zm button{border:1px solid var(--bd);background:var(--pn-s);color:var(--mut);backdrop-filter:blur(8px);border-radius:99px;font-size:.68rem;font-weight:700;font-family:inherit;padding:.2rem .6rem;cursor:pointer;transition:all .2s}
.hd-zc{position:absolute;left:.7rem;top:3.7rem;z-index:3;display:flex;gap:.35rem;align-items:center}
.hd-zc button{border:1px solid var(--bd);background:var(--pn-s);color:var(--tx);backdrop-filter:blur(8px);border-radius:.55rem;font-size:.8rem;font-weight:800;font-family:inherit;min-width:1.9rem;height:1.9rem;padding:0 .55rem;cursor:pointer}
.hd-zc button[data-zb=reset]{font-size:.68rem;font-weight:700;color:var(--mut)}.hd-zc button:hover{border-color:var(--bd2)}
#hd-mapbox{touch-action:none;cursor:grab;outline:none}#hd-mapbox.arr{cursor:grabbing}#hd-mapbox:focus-visible{box-shadow:inset 0 0 0 2px var(--t)}
.hd-zm button[aria-pressed=true]{color:#03202c;background:var(--t);border-color:var(--t)}
.hd-lgd,.hd-szl,.hd-ov{position:absolute;z-index:3;background:var(--pn-s);backdrop-filter:blur(10px);border:1px solid var(--bd);border-radius:.6rem;padding:.4rem .6rem;font-size:.66rem;color:var(--mut)}
.hd-lgd{left:.8rem;bottom:.7rem;display:grid;gap:.2rem}.hd-lgd div{display:flex;align-items:center;gap:.4rem}
.hd-lgd i{width:.7rem;height:.7rem;border-radius:50%;display:inline-block;border:2px solid currentColor;background:color-mix(in srgb,currentColor 45%,transparent);box-shadow:0 0 8px currentColor}
.hd-lgd i.ring{background:none;border-style:dashed;box-shadow:none;color:var(--dim)}
.hd-szl{right:.8rem;bottom:.7rem}.hd-szl svg{display:block}
.hd-ov{top:17%;width:12.5rem;border-radius:.7rem;padding:.5rem .6rem;box-shadow:var(--sh)}
#hd-ovL{left:.8rem}#hd-ovR{right:.8rem}.hd-ov h5{margin:0 0 .3rem;font-size:.62rem;letter-spacing:.09em;text-transform:uppercase;color:var(--mut);font-weight:750}
.hd-ov .hd-row{grid-template-columns:minmax(0,1fr) auto;font-size:.74rem;height:1.3rem}.hd-ov .hd-rr{grid-template-columns:5.2rem minmax(0,1fr) 2.2rem;height:1.2rem;cursor:default}
.hd-ov .hd-su{grid-template-columns:minmax(0,1fr) auto;height:1.2rem}.hd-mp .hd-ov[hidden]{display:none!important}
#hd-tip{position:absolute;z-index:6;pointer-events:none;background:rgba(4,20,30,.92);color:#EEF7FA;border:1px solid var(--bd2);border-radius:.6rem;padding:.55rem .7rem;font-size:.74rem;min-width:13rem;opacity:0;transform:translateY(4px);transition:opacity .15s,transform .15s;box-shadow:0 12px 30px rgba(0,0,0,.5)}
#hwfd[data-theme=light] #hd-tip{background:rgba(255,255,255,.96);color:#0B2230;box-shadow:0 12px 30px rgba(11,49,71,.25)}
#hd-tip.on{opacity:1;transform:none}#hd-tip h4{margin:0 0 .3rem;font-size:.9rem;font-weight:800}#hd-tip h4 small{font-weight:600;color:var(--mut);font-size:.66rem;margin-left:.3rem}
#hd-tip{line-height:1.35;box-sizing:border-box;width:max-content}#hd-tip table{width:100%;border-collapse:collapse;margin:0;background:none}#hd-tip th,#hd-tip td,#hd-tip tr{font-size:inherit;line-height:inherit;border:0;background:none;text-transform:none;letter-spacing:normal;position:static;white-space:normal;min-width:0;height:auto;color:inherit}#hd-tip table{font-size:inherit;min-width:0}#hd-tip td{padding:.07rem 0;text-align:left;vertical-align:top}#hd-tip td:last-child{text-align:right;font-weight:700;padding-left:.7rem}#hd-tip td:first-child{color:var(--mut)}
.lnd{fill:var(--land);stroke:var(--bd2);stroke-width:1}.rg0{fill:var(--r0)}.rg1{fill:var(--r1)}.rgl{stroke:var(--rg);fill:none}.arg{fill:var(--arg)}.grat{stroke:var(--line)}
.gt{fill:var(--dim);font-weight:600;opacity:.8}.rt{fill:var(--mut);opacity:.4;font-weight:800;letter-spacing:.2em}
.flow{fill:none;stroke:var(--t);stroke-linecap:round;animation:hd-flow 1.6s linear infinite}
.cc{cursor:pointer;transition:opacity .3s}.cc circle.b{fill:currentColor;fill-opacity:.42;stroke:currentColor;filter:drop-shadow(0 0 7px currentColor)}.cc:hover circle.b{fill-opacity:.7}
.cc.dim{opacity:.28}.cc.selc circle.b{stroke:var(--tx);fill-opacity:.65}.cc .core{fill:currentColor;opacity:.95}
.up-c{color:var(--up)}.fl-c{color:var(--fl)}.dn-c{color:var(--dn)}.nd-c{color:var(--nd)}
.pop{animation:hd-pop .7s cubic-bezier(.2,1.3,.4,1) both;transform-box:fill-box;transform-origin:center}
.pulse{fill:none;stroke:var(--up);transform-box:fill-box;transform-origin:center;animation:hd-pulse 2.6s ease-out infinite;pointer-events:none}
.nos{fill:none;stroke:var(--dim);cursor:pointer}.nos.hl{stroke:var(--warn);animation:hd-blink 1s infinite}
.lb{font-weight:700;fill:var(--tx);paint-order:stroke;stroke:var(--ocean);stroke-linejoin:round;pointer-events:none}
.base{fill:#fff;stroke:var(--t);pointer-events:none}
.hd-axl{stroke:var(--line)}.hd-tx{fill:var(--mut);font-weight:600}.hd-gx{fill:var(--dim)}.hd-lnec,.hd-lpro{paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round}
.hd-tk{display:flex;align-items:center;height:1.9rem;background:var(--tk);border:1px solid var(--bd);border-radius:.6rem;overflow:hidden;backdrop-filter:blur(10px);font-size:.74rem}
.hd-tag{flex:none;padding:0 .8rem;font-weight:800;font-size:.64rem;letter-spacing:.1em;text-transform:uppercase;color:#03202c;background:linear-gradient(90deg,var(--t),var(--t2));height:100%;display:flex;align-items:center;gap:.4rem}
.hd-belt{flex:1;overflow:hidden;white-space:nowrap;mask-image:linear-gradient(90deg,transparent,#000 3%,#000 97%,transparent)}
.hd-run{display:inline-block;animation:hd-belt 90s linear infinite;padding-left:1rem}
.hd-run span{margin-right:2.2rem;color:var(--mut)}.hd-run b{color:var(--tx);font-weight:700}.hd-run em{font-style:normal;color:var(--up);font-weight:700}
.hd-clk{flex:none;padding:0 .9rem;font-weight:700;border-left:1px solid var(--bd);height:100%;display:flex;align-items:center;gap:.5rem;color:var(--tx)}
.hd-live{display:inline-block;width:.5rem;height:.5rem;border-radius:50%;background:var(--up);animation:hd-live 2s infinite}
.hd-modal{position:absolute;inset:0;z-index:20;background:rgba(2,10,16,.55);display:grid;place-items:center;backdrop-filter:blur(3px)}
.hd-modal>div{background:var(--bg2);border:1px solid var(--bd2);border-radius:.9rem;padding:1rem 1.2rem;width:min(38rem,92vw);max-height:80vh;overflow:auto;box-shadow:var(--sh)}
.hd-modal h4{margin:0 0 .4rem;font-size:1rem}.hd-modal table{width:100%;border-collapse:collapse;font-size:.8rem}.hd-modal td,.hd-modal th{padding:.25rem .3rem;border-bottom:1px solid var(--line);text-align:right}.hd-modal td:first-child,.hd-modal th:first-child{text-align:left}.hd-modal th{font-size:.64rem;text-transform:uppercase;letter-spacing:.06em;color:var(--mut)}
.hd-vacio{display:grid;place-items:center;height:100%;color:var(--mut);font-size:.85rem;text-align:center;padding:1rem}
.hd-extra{position:relative;padding:.2rem .75rem 1.2rem;display:grid;grid-template-columns:repeat(auto-fit,minmax(24rem,1fr));gap:.55rem;align-items:start}
.hd-extra>h2{grid-column:1/-1;margin:.3rem .1rem 0;font-size:.74rem;letter-spacing:.09em;text-transform:uppercase;color:var(--mut);font-weight:750}
.hd-xc .hd-bd{flex:none;overflow:visible;padding:.15rem .75rem .7rem}
.hd-xc h3{white-space:normal;flex-wrap:wrap}
.hd-xb p{margin:.25rem 0;font-size:.72rem;color:var(--mut);line-height:1.4}
.hd-xk{display:grid;grid-template-columns:repeat(auto-fit,minmax(6.6rem,1fr));gap:.4rem;margin:.1rem 0 .3rem}
.hd-xk div{background:var(--pn-s);border:1px solid var(--bd);border-radius:.5rem;padding:.3rem .5rem;display:grid;gap:.05rem;min-width:0}
.hd-xk b{font-size:1.02rem;font-weight:800;letter-spacing:-.01em;white-space:nowrap}
.hd-xk>div>span{font-size:.58rem;text-transform:uppercase;letter-spacing:.07em;color:var(--mut);font-weight:700}
.hd-xk small{font-size:.64rem;color:var(--mut);line-height:1.25}
.hd-xbar{position:relative;height:.85rem;border-radius:.45rem;background:rgba(128,198,201,.12);margin:.6rem 0 .45rem}
.hd-xbar>i{position:absolute;left:0;top:0;bottom:0;border-radius:.45rem}
.hd-xbar>i.f{background:linear-gradient(90deg,color-mix(in srgb,var(--t) 45%,transparent),var(--t));z-index:2}
.hd-xbar>i.p{background:repeating-linear-gradient(135deg,rgba(128,198,201,.55) 0 3px,rgba(128,198,201,.15) 3px 6px);z-index:1}
.hd-xbar>i.d{background:var(--t)}.hd-xbar>i.t{background:#F0A818;border-radius:0 .45rem .45rem 0}
.hd-xbar>s{position:absolute;top:-.25rem;bottom:-.25rem;width:2px;background:var(--tx);z-index:3}
.hd-xbar>s.e{background:var(--fl);width:3px}
.hd-xbar.xap{height:.7rem;margin:.3rem 0}
.hd-xbar.xap>i{position:static;display:block;height:100%;float:left;border-radius:0}.hd-xbar.xap>i.d{border-radius:.45rem 0 0 .45rem}
.hd-xbar.xap{overflow:hidden}
.hd-xsub{margin:.55rem 0 .15rem;font-size:.62rem;font-weight:750;letter-spacing:.09em;text-transform:uppercase;color:var(--mut)}
.hd-xlink{display:inline-flex;margin-top:.45rem;border:1px solid var(--bd2);background:var(--pn-s);color:var(--tx);border-radius:.55rem;padding:.3rem .7rem;font:inherit;font-size:.78rem;font-weight:700;cursor:pointer}
.hd-xlink:hover{border-color:var(--t)}
.hd-xr{display:grid;grid-template-columns:7.2rem minmax(0,1fr) 3.4rem 2.8rem;align-items:center;gap:.45rem;padding:.1rem .25rem;font-size:.75rem;height:1.45rem}
.hd-sm{display:inline-flex;margin-left:.3rem;border:1px solid var(--bd);border-radius:.45rem;overflow:hidden;background:var(--pn-s);text-transform:none;letter-spacing:0}
.hd-sm button{border:0;background:none;color:var(--mut);padding:.08rem .45rem;font-size:.62rem;font-weight:700;font-family:inherit;cursor:pointer}
.hd-sm button[aria-pressed=true]{background:linear-gradient(135deg,var(--t),var(--t2));color:#03202c}
.hd-lxs .hd-btn{font-size:.74rem}
.hd-mapX,.hd-mbar,.hd-mapOpen{display:none}
`;
const CSS_RAW = `
@keyframes hd-flow{to{stroke-dashoffset:-9}}
@keyframes hd-pop{from{transform:scale(0);opacity:0}}
@keyframes hd-pulse{from{transform:scale(1);opacity:.9}to{transform:scale(2.3);opacity:0}}
@keyframes hd-blink{50%{opacity:.25}}
@keyframes hd-belt{to{transform:translateX(-50%)}}
.hd-apb{padding:.15rem .1rem .25rem}.hd-apg{display:grid;grid-template-columns:1fr 1fr;gap:.4rem;margin:.35rem 0 .2rem}.hd-ap{background:var(--pn-s);border:1px solid var(--bd);border-radius:.5rem;padding:.3rem .5rem;display:grid;gap:.05rem;min-width:0}.hd-ap b{font-size:.6rem;text-transform:uppercase;letter-spacing:.08em;color:var(--mut);display:flex;align-items:center;gap:.3rem}.hd-ap b i{width:.55rem;height:.55rem;border-radius:2px;flex:none}.hd-ap strong{font-size:1.05rem;font-variant-numeric:tabular-nums}.hd-ap span{font-size:.66rem;color:var(--mut);white-space:nowrap}
@keyframes hd-live{0%{box-shadow:0 0 0 0 var(--up)}70%,100%{box-shadow:0 0 0 .5em transparent}}
@media (prefers-reduced-motion:reduce){#hwfd *,#hwfd *::before,#hwfd *::after{animation:none!important;transition:none!important}#hwfd .hd-belt{overflow:auto}}
`;
/* ===== teléfono (10-12-2026): una columna con desplazamiento; el mapa es una tarjeta que abre a pantalla completa ===== */
const CSS_M = `
@media (max-width:1199px){
#hwfd{--u:13px}
#hwfd .hd-app{display:block;height:100%;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:calc(10px + env(safe-area-inset-top)) 12px calc(18px + env(safe-area-inset-bottom))}
#hwfd .hd-app>*+*{margin-top:10px}
/* encabezado (01-01-2027): fila 1 = Volver, Tema, PDF y Más; fila 2 = título a lo ancho; después los filtros. Las reglas van con «.hd-ctl label.x» para ganarle a «.hd-ctl label» (antes «Más» y los rótulos no se ocultaban y los botones tapaban el título) */
#hwfd .hd-hd{flex-wrap:wrap;gap:8px;align-items:flex-end}
#hwfd .hd-hd button{max-width:none}/* la app limita «header button» a 112 px: recortaba Mes, Vendedor y Alcance */
#hwfd .hd-ctl{display:contents}
#hwfd .hd-ctl label,#hwfd .hd-ctl .hd-mfw{display:grid;gap:3px;min-width:0}
#hwfd .hd-ctl label.hd-lvl{order:0;flex:2 1 auto}
#hwfd .hd-ctl label.hd-ltm{order:1}
#hwfd .hd-ctl label.hd-lpd{order:2}
#hwfd .hd-ctl label.hd-lxs{order:3}
#hwfd .hd-ctl label.hd-ltm,#hwfd .hd-ctl label.hd-lpd,#hwfd .hd-ctl label.hd-lxs{flex:1 1 auto}
#hwfd .hd-ctl label.hd-lvl,#hwfd .hd-ctl label.hd-ltm,#hwfd .hd-ctl label.hd-lpd,#hwfd .hd-ctl label.hd-lxs{font-size:0;gap:0}
#hwfd .hd-logo{order:4;flex:1 1 100%;min-width:0;white-space:normal;font-size:1.05rem;line-height:1.2}
#hwfd .hd-logo i{flex:none}#hwfd .hd-logo div{min-width:0}
#hwfd .hd-chipf{order:5}
#hwfd .hd-ctl label.hd-lsc{order:6;flex:1 1 100%}
#hwfd .hd-ctl .hd-lms,#hwfd .hd-ctl .hd-lvd{order:7;flex:1 1 40%}
#hwfd .hd-ctl label.hd-lmb{order:8;flex:1 1 100%}
#hwfd .hd-seg{display:flex;width:100%}
#hwfd .hd-seg button{flex:1;padding:9px 4px;min-height:38px;font-size:.82rem}
#hwfd .hd-ctl select,#hwfd .hd-btn{width:100%;min-height:38px;font-size:.85rem}
#hwfd .hd-ctl .hd-lms .hd-mfb,#hwfd .hd-ctl .hd-lvd .hd-mfb{width:100%}
#hwfd .hd-mfp{font-size:.9rem}
#hwfd .hd-mfo{min-height:40px}
#hwfd .hd-mfs{min-height:36px;min-width:52px;font-size:.8rem}
#hwfd .hd-ctl .hd-lvl .hd-btn,#hwfd .hd-ctl .hd-ltm .hd-btn,#hwfd .hd-ctl .hd-lpd .hd-btn,#hwfd .hd-ctl .hd-lxs .hd-btn{padding:0 10px;white-space:nowrap}
#hwfd .hd-kpis{grid-template-columns:1fr 1fr;gap:8px}
#hwfd .hd-k{padding:10px 12px 10px 14px}
#hwfd .hd-k:nth-child(1),#hwfd .hd-k:nth-child(6),#hwfd .hd-k:nth-child(7){grid-column:1/-1}
#hwfd .hd-kl{white-space:normal;font-size:.64rem}
#hwfd .hd-kv{font-size:1.75rem}
#hwfd .hd-ks{white-space:normal;font-size:.74rem;line-height:1.35}
#hwfd .hd-kg{width:3.6rem;height:3rem}
#hwfd .hd-main{display:flex;flex-direction:column;gap:10px}
#hwfd .hd-col{display:contents}
#hwfd .hd-main [data-k]{flex:none!important}
#hwfd .hd-main [data-k=mapa]{order:1}#hwfd .hd-main [data-k=rank]{order:2}#hwfd .hd-main [data-k=vend]{order:3}#hwfd .hd-main [data-k=mar]{order:4}#hwfd .hd-main [data-k=cob]{order:5}#hwfd .hd-main [data-k=sin]{order:6}#hwfd .hd-main [data-k=dia]{order:7}#hwfd .hd-main [data-k=heat]{order:8}
#hwfd .hd-pn h3{padding:11px 12px 4px;white-space:normal;flex-wrap:wrap;overflow:visible;font-size:.74rem}
#hwfd .hd-pn h3 em{white-space:normal;overflow:visible;text-align:right}
#hwfd .hd-bd{flex:none;overflow:visible;padding:2px 12px 12px}
#hwfd #hd-bDia{height:210px;overflow:hidden}#hwfd #hd-bHeat{height:190px;overflow:hidden}
#hwfd .hd-row{height:auto!important;min-height:36px;padding:6px 4px;font-size:.86rem}
#hwfd .hd-rk{grid-template-columns:6.8rem minmax(0,1fr) 3.4rem 3.1rem}
#hwfd .hd-vd{grid-template-columns:6.2rem minmax(0,1fr) 5.2rem}
#hwfd #hd-bVend{display:block}#hwfd #hd-bVend .hd-row{max-height:none}
#hwfd .hd-mc{grid-template-columns:6.4rem minmax(0,1fr) 3.4rem 2.8rem}
#hwfd .hd-sc{grid-template-columns:minmax(0,1fr) 2.2rem 3.4rem 4.8rem;font-size:.8rem}
#hwfd .hd-tr{height:.7rem}
#hwfd .hd-cob div b{font-size:1.25rem}
#hwfd .hd-lg{font-size:.72rem;gap:.5rem .9rem}
#hwfd .hd-hint{font-size:.72rem}
#hwfd{overflow:hidden}
#hwfd .hd-extra{display:grid;grid-template-columns:1fr;gap:10px;padding:0}
#hwfd .hd-extra>h2{margin:6px 2px 0;font-size:.74rem}
#hwfd .hd-xr{grid-template-columns:6.6rem minmax(0,1fr) 3.4rem 2.8rem;min-height:34px;height:auto;font-size:.82rem}
#hwfd .hd-xk b{font-size:1.1rem}
#hwfd .hd-xlink{min-height:40px;height:40px;align-self:flex-start;align-items:center;white-space:nowrap;padding:0 14px}
#hwfd .hd-sm button{padding:.25rem .6rem;font-size:.7rem;min-height:26px}
#hwfd .hd-tk{height:38px}#hwfd .hd-clk{display:none}
#hwfd .hd-modal>div{width:94vw;max-height:84vh;padding:14px}
/* tarjeta del mapa: vista previa + resumen; el botón la abre a pantalla completa */
#hwfd .hd-mp{display:grid;grid-template-columns:128px minmax(0,1fr);grid-template-areas:"mt mt" "map l" "map r" "btn btn";column-gap:10px;padding:0 12px 12px}
#hwfd .hd-mp .hd-mt{position:static;grid-area:mt;padding:11px 0 8px;pointer-events:auto}
#hwfd .hd-mp .hd-mt b{font-size:.95rem}#hwfd .hd-mp .hd-mt span{font-size:.72rem;display:block;line-height:1.35}
#hwfd .hd-mp .hd-bd{grid-area:map;position:relative;height:300px;align-self:start;min-height:0;padding:0;border-radius:12px;overflow:hidden;cursor:pointer}
#hwfd .hd-mp:not(.full) #hd-mapbox{pointer-events:none}
#hwfd .hd-mp:not(.full) .tpt text{display:none}
#hwfd .hd-mp:not(.full) .hd-zm,#hwfd .hd-mp:not(.full) .hd-zc,#hwfd .hd-mp:not(.full) .hd-lgd,#hwfd .hd-mp:not(.full) .hd-szl,#hwfd .hd-mp:not(.full) #hd-tip{display:none}
#hwfd .hd-mp .hd-ov{position:static;width:auto;padding:6px 8px;box-shadow:none;background:none;border:0;backdrop-filter:none}
#hwfd #hd-ovL{grid-area:l;left:auto}#hwfd #hd-ovR{grid-area:r;right:auto}
#hwfd .hd-mp .hd-ov .hd-row{font-size:.78rem;min-height:26px;padding:2px 2px}
#hwfd .hd-mp .hd-ov .hd-rr{grid-template-columns:4.6rem minmax(0,1fr) 2.2rem}
#hwfd .hd-mapOpen{display:block;grid-area:btn;margin-top:10px;width:100%;min-height:46px;border:0;border-radius:12px;background:linear-gradient(135deg,var(--t),var(--t2));color:#03202c;font:inherit;font-size:.92rem;font-weight:800;cursor:pointer}
/* mapa a pantalla completa */
#hwfd .hd-mp.full{position:fixed;inset:0;z-index:40;display:block;padding:0;border-radius:0;border:0;background:var(--bg);backdrop-filter:none;box-shadow:none}
#hwfd .hd-mp.full::after{display:none}
#hwfd .hd-mp.full .hd-bd{position:absolute;inset:0;height:auto;align-self:auto;min-height:0;border-radius:0;cursor:default}
#hwfd .hd-mp.full .hd-ov,#hwfd .hd-mp.full .hd-mapOpen{display:none!important}
#hwfd .hd-mp.full .hd-mt{position:absolute;left:12px;top:calc(10px + env(safe-area-inset-top));right:68px;z-index:4;padding:7px 12px;background:var(--pn-s);backdrop-filter:blur(8px);border:1px solid var(--bd);border-radius:12px;min-height:44px;display:flex;flex-direction:column;justify-content:center}
#hwfd .hd-mp.full .hd-mt span{display:none}
#hwfd .hd-mp.full .hd-mapX{display:grid;place-items:center;position:absolute;right:12px;top:calc(10px + env(safe-area-inset-top));width:44px;height:44px;border-radius:50%;z-index:5;border:1px solid var(--bd2);background:var(--pn-s);color:var(--tx);font-size:1.7rem;line-height:1;padding:0 0 3px;cursor:pointer;backdrop-filter:blur(8px)}
#hwfd .hd-mp.full .hd-zm{display:flex;position:absolute;left:12px;right:12px;top:calc(66px + env(safe-area-inset-top));max-width:none;flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start;padding-bottom:4px;z-index:4;scrollbar-width:none}
#hwfd .hd-mp.full .hd-zm button{white-space:nowrap;flex:none;min-height:36px;padding:0 13px;font-size:.78rem}
#hwfd .hd-mp.full .hd-zc{display:flex;flex-direction:column;align-items:flex-end;gap:8px;position:absolute;right:12px;left:auto;top:auto;bottom:calc(84px + env(safe-area-inset-bottom));z-index:4}
#hwfd .hd-mp.full .hd-zc button{min-width:46px;height:46px;font-size:1.3rem;border-radius:12px}
#hwfd .hd-mp.full .hd-zc button[data-zb=reset]{font-size:.72rem;padding:0 10px;height:38px}
#hwfd .hd-mp.full .hd-mbar{display:flex;align-items:center;gap:10px;position:absolute;left:0;right:0;bottom:0;z-index:4;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--pn-s);backdrop-filter:blur(10px);border-top:1px solid var(--bd)}
#hwfd .hd-mp.full .hd-mbar .hd-btn{width:auto;flex:none;min-height:38px;padding:0 14px}
#hwfd .hd-mp.full .hd-mbar span{flex:1;font-size:.72rem;line-height:1.3}
#hwfd .hd-mp.full .hd-lgd{display:none;left:12px;right:12px;bottom:calc(72px + env(safe-area-inset-bottom));z-index:6;font-size:.74rem}
#hwfd .hd-mp.full .hd-szl{display:none;left:12px;right:auto;bottom:calc(72px + env(safe-area-inset-bottom));z-index:6}
#hwfd .hd-mp.full.lg .hd-lgd{display:grid;bottom:calc(72px + 98px + env(safe-area-inset-bottom))}
#hwfd .hd-mp.full.lg .hd-szl{display:block}
#hwfd .hd-mp.full #hd-tip{left:12px!important;right:12px;top:auto!important;bottom:calc(72px + env(safe-area-inset-bottom));min-width:0;z-index:8;font-size:.82rem}
}
@media (max-width:399px){
#hwfd .hd-kv{font-size:1.4rem}
#hwfd .hd-k{padding:10px 8px 10px 12px}
#hwfd .hd-kg{width:2.7rem;height:2.4rem}
#hwfd .hd-ks{font-size:.7rem}
}
@media (min-width:700px) and (max-width:1199px){
#hwfd .hd-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}
#hwfd .hd-k:nth-child(1),#hwfd .hd-k:nth-child(6){grid-column:auto}
#hwfd .hd-k:nth-child(7){grid-column:1/-1}
#hwfd .hd-app{max-width:900px;margin:0 auto}
}
`;
function pref(css) { return css.replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => sel.split(",").map(s => { s = s.trim(); return s.indexOf("#hwfd") === 0 ? s : "#hwfd " + s; }).join(",") + "{" + body + "}"); }
/* modo ventas: sin selector de alcance (solo distribuidora) ni de Proveedor/Marca (solo marcas) */
const CSS_V = `
#hwfd.hd-mv .hd-lsc,#hwfd.hd-mv .hd-lmb{display:none!important}
@media (min-width:1200px) and (max-width:1599px){
#hwfd .hd-kv{font-size:1.32rem}
#hwfd .hd-kg{width:2.5rem;height:2.3rem}
#hwfd .hd-k{padding-left:.7rem;padding-right:.5rem}
}
/* 31-12-2026: títulos de los indicadores completos en computador (se cortaban con «…»): hasta 2 líneas y todas las cifras a la misma altura */
@media (min-width:1200px){
#hwfd .hd-kpis .hd-kl{white-space:normal;overflow:visible;line-height:1.2;min-height:2.4em;letter-spacing:.06em;text-wrap:balance}
}
`;
/* ===== tarjetas con desplazamiento interno y vista ampliada (19-12-2026, pedido de gerencia) ===== */
const SX_IDS = ["hd-bRank", "hd-bVend", "hd-bMar", "hd-bCob", "hd-bSin"], SX_SEL = SX_IDS.map(i => "#" + i).join(",") + ",.hd-xc .hd-xb";
const CSS_S = `
${SX_IDS.map(i => "#hwfd #" + i).join(",")},#hwfd .hd-xc .hd-xb{overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--bd2) transparent}
#hwfd .hd-xc .hd-xb{max-height:26rem}
#hwfd .hd-sx.hd-sb{-webkit-mask-image:linear-gradient(#000 calc(100% - 1.7rem),transparent);mask-image:linear-gradient(#000 calc(100% - 1.7rem),transparent)}
#hwfd .hd-sx.hd-sa{-webkit-mask-image:linear-gradient(transparent,#000 1.5rem);mask-image:linear-gradient(transparent,#000 1.5rem)}
#hwfd .hd-sx.hd-sa.hd-sb{-webkit-mask-image:linear-gradient(transparent,#000 1.5rem,#000 calc(100% - 1.7rem),transparent);mask-image:linear-gradient(transparent,#000 1.5rem,#000 calc(100% - 1.7rem),transparent)}
#hwfd .hd-pn[data-k]:focus-visible{outline:2px solid var(--t);outline-offset:2px}
#hwfd .hd-ph{visibility:hidden}
#hwfd .hd-ampl{position:fixed;inset:0;z-index:15;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;padding:clamp(8px,3vh,32px) clamp(8px,3vw,40px);background:rgba(2,10,16,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);overscroll-behavior:contain}
#hwfd .hd-ampd{--u:clamp(14px,1vw,17px);position:relative;display:flex;flex-direction:column;width:min(1000px,100%);max-height:100%;border-radius:.9rem;box-shadow:var(--sh);outline:0}
#hwfd .hd-ampd>.hd-pn{flex:0 1 auto!important;min-height:0;width:100%;background:var(--bg2);overflow:hidden}
#hwfd .hd-ampd>.hd-pn h3{padding:.5rem 3.8rem .4rem .9rem;min-height:3.3rem;flex:none;white-space:normal;flex-wrap:wrap;overflow:visible}
#hwfd .hd-ampd .hd-bd,${SX_IDS.map(i => "#hwfd .hd-ampd #" + i).join(",")},#hwfd .hd-ampd .hd-xc .hd-xb{flex:1 1 auto;min-height:0;max-height:none;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding-bottom:.9rem}
#hwfd .hd-ampd #hd-bVend .hd-row{flex:none;max-height:none;min-height:1.9rem}
#hwfd .hd-ampd #hd-bDia{flex:none;height:min(58vh,420px);overflow:hidden}#hwfd .hd-ampd #hd-bHeat{flex:none;height:min(52vh,360px);overflow:hidden}
#hwfd .hd-ampx{position:absolute;top:.5rem;right:.6rem;z-index:3;width:2.2rem;height:2.2rem;min-width:36px;min-height:36px;border-radius:50%;border:1px solid var(--bd2);background:var(--pn-s);color:var(--tx);font:inherit;font-size:1.05rem;font-weight:800;line-height:1;cursor:pointer;display:grid;place-items:center;padding:0}
#hwfd .hd-ampx:hover{background:var(--t);color:#04202e}
#hwfd .hd-ampb{flex:none;width:1.7rem;height:1.7rem;min-width:28px;min-height:28px;margin:-.2rem 0 -.2rem .15rem;padding:0;display:inline-grid;place-items:center;border-radius:.45rem;border:1px solid var(--bd2);background:transparent;color:var(--mut);font-family:"Segoe UI Symbol","Noto Sans Symbols 2","Apple Symbols",system-ui,sans-serif;font-size:.95rem;font-weight:700;line-height:1;letter-spacing:0;text-transform:none;cursor:pointer}
#hwfd .hd-ampb:hover{background:var(--t);color:#04202e;border-color:var(--t)}
#hwfd .hd-ampb:focus-visible{outline:2px solid var(--t);outline-offset:2px}
@media (max-width:1199px){
#hwfd ${SX_IDS.map(i => "#" + i).join(",#hwfd ")}{max-height:min(52vh,340px);overscroll-behavior:auto}
#hwfd .hd-xc .hd-xb{max-height:min(66vh,460px);overscroll-behavior:auto}
#hwfd .hd-ampd ${SX_IDS.map(i => "#" + i).join(",#hwfd .hd-ampd ")},#hwfd .hd-ampd .hd-xc .hd-xb{max-height:none;overscroll-behavior:contain}
#hwfd.hd-amp-on .hd-app{overflow:hidden}
#hwfd .hd-ampd{--u:14px;width:100%}
#hwfd .hd-ampx{width:44px;height:44px;top:6px}
#hwfd .hd-ampb{width:44px;height:44px;margin:-10px -6px -10px 2px;font-size:1.15rem}
#hwfd .hd-ampd>.hd-pn h3{min-height:56px;padding-right:62px}
}
`;
/* ===== orden de «Más indicadores» (22-12-2026, pedido de gerencia «reorganizar»): ancho completo (4 columnas o 2 + 2, nunca 3 + 1), tarjetas de una fila con el mismo alto
   y barras/gráfico que crecen, indicadores del Avance en 4 o 2 + 2 y el botón ⤢ en la línea del título (también en teléfono). Lo de ancho/alto es solo escritorio (>= 1200 px). ===== */
const CSS_X = `
#hwfd .hd-xc{container-type:inline-size}
#hwfd #hd-xSkuBox{height:390px}
#hwfd .hd-xg#hd-xSkuBox>svg{position:static;display:block}
#hwfd .hd-ampd .hd-xc h3{flex-wrap:nowrap}
#hwfd .hd-ampd .hd-xc h3>span{flex:0 1 auto;min-width:0}
#hwfd .hd-ampd .hd-xc h3>em{flex:1 1 0;min-width:0;white-space:normal;text-align:right}
#hwfd .hd-ampd .hd-xc h3>.hd-ampb{flex:none}
#hwfd .hd-extra .hd-xc h3{flex-wrap:nowrap;white-space:nowrap;min-width:0}
#hwfd .hd-extra .hd-xc h3>span{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
#hwfd .hd-extra .hd-xc h3>em{flex:1 1 0;min-width:0;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#hwfd .hd-extra .hd-xc .hd-ampb{flex:none}
#hwfd #hd-xAv .hd-xk{grid-template-columns:repeat(2,minmax(0,1fr))}
@media (max-width:1199px){@container (min-width:360px){#hwfd #hd-xAv .hd-xk{grid-template-columns:repeat(4,minmax(0,1fr))}}}
@media (min-width:1200px){
#hwfd .hd-extra{grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch}
#hwfd .hd-extra .hd-xc .hd-xb{flex:1 1 auto;max-height:none;display:flex;flex-direction:column}
#hwfd .hd-extra .hd-xb>div[id]{flex:1 0 auto;display:flex;flex-direction:column}
#hwfd .hd-extra .hd-xlink{align-self:flex-start}
#hwfd .hd-extra .hd-xg{flex:1 0 150px}
#hwfd .hd-extra #hd-xSkuBox{flex-basis:390px}
#hwfd .hd-ampd #hd-xSkuBox{height:min(66vh,640px)}
#hwfd .hd-extra .hd-xf{flex:1 0 auto;display:flex;flex-direction:column;justify-content:space-evenly}
#hwfd .hd-extra .hd-xf .hd-xr{flex:1 0 1.45rem;max-height:4rem;height:auto;grid-template-rows:minmax(0,1fr)}
#hwfd .hd-extra .hd-xf .hd-tr{align-self:center;height:45%;min-height:.55rem;max-height:1.8rem}
#hwfd .hd-extra #hd-xAv>.hd-xbar{flex:1 0 .85rem;max-height:3.8rem}
#hwfd .hd-extra #hd-xAv>.hd-xbar.xap{flex-basis:.7rem;max-height:3rem}
#hwfd .hd-ampd .hd-xg{height:min(44vh,340px)}
}
@media (min-width:1200px){@container (min-width:440px){#hwfd #hd-xAv .hd-xk{grid-template-columns:repeat(4,minmax(0,1fr))}}}
@media (min-width:1500px){#hwfd .hd-extra{grid-template-columns:repeat(4,minmax(0,1fr))}}
#hwfd .hd-xg{position:relative;height:150px}
#hwfd .hd-xg>svg{position:absolute;left:0;top:0}
`;
const CSSF = () => U(pref(CSS)) + CSS_RAW + U(CSS_M) + U(CSS_V) + U(CSS_S) + U(CSS_X);
/* ================= estructura ================= */
/* ================= tarjetas adicionales (Fase 2, 18-12-2026): fila «Más indicadores» bajo el panel (escritorio: se baja con la rueda o «Más ↓»; teléfono: siguen a las demás tarjetas) ================= */
const XC = [
  { id: "av", t: "Avance del mes", em: "facturado + " + PEND_T() + " vs meta", f: (A, bd, em) => xAvance(A, bd, em) },
  { id: "sku", t: "SKU, ticket y clientes · semanal", em: "distribuidora · semana ISO", f: (A, bd, em) => xSku(A, bd, em) },
  { id: "ant", t: "Cobranza por antigüedad", em: "vence hasta hoy + 31 y vencido", f: (A, bd, em) => xAnt(A, bd, em) },
  { id: "cmp", t: "Comparativo entre años", em: "acumulado del año", f: (A, bd, em) => xCmp(A, bd, em) }
];
const XHTML = `<section class="hd-extra" id="hd-extra" aria-label="Más indicadores"><h2>Más indicadores</h2>${XC.map(x => `<div class="hd-pn hd-xc" data-k="x-${x.id}"><h3><span>${x.t}</span><em id="hd-xe-${x.id}">${x.em}</em></h3><div class="hd-bd hd-xb" id="hd-xb-${x.id}"></div></div>`).join("")}</section>`;
const HTML = `<div class="hd-app">
  <header class="hd-hd">
    <div class="hd-logo"><i>H</i><div>HWF Gerencia · Panel gráfico<small id="hd-sub">total · distribuidora + tienda</small></div></div>
    <div class="hd-ctl">
      <span class="hd-chipf" id="hd-chipF"><span id="hd-chipT"></span><button id="hd-chipX" title="Quitar filtro" aria-label="Quitar filtro">×</button></span>
      <label class="hd-lsc">Alcance<div class="hd-seg" id="hd-segSc"><button data-sc="total" aria-pressed="true">Total</button><button data-sc="dist" aria-pressed="false">Distribuidora</button><button data-sc="tienda" aria-pressed="false">Tienda</button></div></label>
      <label class="hd-lmb">Marcas<div class="hd-seg" id="hd-segMb"><button data-m="pv" aria-pressed="true">Proveedor</button><button data-m="ma" aria-pressed="false">Marca</button></div></label>
      <div class="hd-mfw hd-lms"><span id="hd-lbMes">Mes</span><button type="button" class="hd-btn hd-mfb" id="hd-selMes" aria-haspopup="dialog" aria-expanded="false" aria-labelledby="hd-lbMes hd-selMes"><span></span></button></div>
      <div class="hd-mfw hd-lvd"><span id="hd-lbVend">Vendedor</span><button type="button" class="hd-btn hd-mfb" id="hd-selVend" aria-haspopup="dialog" aria-expanded="false" aria-labelledby="hd-lbVend hd-selVend"><span></span></button></div>
      <label class="hd-ltm">Tema<button class="hd-btn" id="hd-btnTema" type="button">Claro</button></label>
      <label class="hd-lxs">&nbsp;<button class="hd-btn" id="hd-btnXs" type="button" title="Ir a los indicadores adicionales">Más ↓</button></label>
      <label class="hd-lpd">&nbsp;<button class="hd-btn" id="hd-btnPdf" type="button" title="Descargar la vista actual en PDF (respeta filtros y tema)">PDF</button></label>
      <label class="hd-lvl">&nbsp;<button class="hd-btn" id="hd-btnX" type="button">← Volver</button></label>
    </div>
  </header>
  <section class="hd-kpis">
    <div class="hd-pn hd-k"><div class="hd-kl">Venta del mes · facturado neto</div><div class="hd-kv"><span id="nVenta">0</span></div><div class="hd-kg" id="gVenta"></div><div class="hd-ks" id="sVenta"></div></div>
    <div class="hd-pn hd-k"><div class="hd-kl">Avance de meta · facturado + ${PEND_T()}</div><div class="hd-kv"><span id="nAv">0</span></div><div class="hd-kg" id="gAv"></div><div class="hd-ks" id="sAv"></div></div>
    <div class="hd-pn hd-k"><div class="hd-kl">Proyección de cierre · solo facturado</div><div class="hd-kv"><span id="nPr">0</span></div><div class="hd-kg" id="gPr"></div><div class="hd-ks" id="sPr"></div></div>
    <div class="hd-pn hd-k"><div class="hd-kl">Margen bruto</div><div class="hd-kv"><span id="nMg">0</span></div><div class="hd-kg" id="gMg"></div><div class="hd-ks" id="sMg"></div></div>
    <div class="hd-pn hd-k"><div class="hd-kl" id="kCl">Clientes con compra</div><div class="hd-kv"><span id="nCl">0</span></div><div class="hd-kg" id="gCl"></div><div class="hd-ks" id="sCl"></div></div>
    <div class="hd-pn hd-k"><div class="hd-kl">Ticket promedio</div><div class="hd-kv"><span id="nTk">0</span></div><div class="hd-kg" id="gTk"></div><div class="hd-ks" id="sTk"></div></div>
    <div class="hd-pn hd-k hd-yt" id="hd-kYt"><div class="hd-kl" id="kYt">Acumulado del año · venta y margen</div><div class="hd-yc"><div class="hd-kv"><span id="nYv">0</span></div><div class="hd-ks" id="sYv"></div></div><div class="hd-yc"><div class="hd-kv"><span id="nYm">0</span></div><div class="hd-ks" id="sYm"></div></div></div>
  </section>
  <div class="hd-main">
    <aside class="hd-col">
      <div class="hd-pn" data-k="rank" style="flex:1.2"><h3><span id="hd-hRank">Ranking de comunas</span><em id="eRank"></em></h3><div class="hd-bd" id="hd-bRank"></div></div>
      <div class="hd-pn" data-k="dia" style="flex:1"><h3>Venta diaria vs ritmo necesario<em id="eDia"></em></h3><div class="hd-bd" id="hd-bDia"></div></div>
      <div class="hd-pn" data-k="heat" style="flex:.85"><h3>Mapa de calor · día de semana × semana<em id="eHeat"></em></h3><div class="hd-bd" id="hd-bHeat"></div></div>
    </aside>
    <section class="hd-pn hd-mp" data-k="mapa">
      <div class="hd-mt"><b id="hd-mtT"></b><span id="hd-mtS"></span></div>
      <div class="hd-zm" id="hd-zm"></div>
      <div class="hd-zc" id="hd-zc"><button type="button" data-zb="in" title="Acercar (+)" aria-label="Acercar">+</button><button type="button" data-zb="out" title="Alejar (−)" aria-label="Alejar">−</button><button type="button" data-zb="reset" title="Volver a la vista inicial (0 o Esc)">Restablecer</button><span class="hd-hint" id="hd-zl"></span></div>
      <div class="hd-bd"><div id="hd-mapbox" tabindex="0" role="application" aria-label="Mapa de ventas: rueda para acercar, arrastrar para mover, teclas + − 0 y flechas"><svg id="hd-map" xmlns="http://www.w3.org/2000/svg"></svg></div></div>
      <div class="hd-ov" id="hd-ovL"></div><div class="hd-ov" id="hd-ovR"></div>
      <div class="hd-lgd" id="hd-lgd"></div><div class="hd-szl" id="hd-szl"></div><div id="hd-tip"></div>
      <button type="button" class="hd-mapX" id="hd-mapX" aria-label="Cerrar el mapa">×</button>
      <div class="hd-mbar"><button type="button" class="hd-btn" id="hd-lgBtn" aria-expanded="false">Leyenda</button><span id="hd-cuM" class="hd-hint"></span></div>
      <button type="button" class="hd-mapOpen" id="hd-mapOpen">Abrir el mapa a pantalla completa</button>
    </section>
    <aside class="hd-col">
      <div class="hd-pn" data-k="vend" style="flex:1"><h3><span id="hd-hVend">Venta por vendedor vs meta</span><em id="eVend">clic para filtrar</em></h3><div class="hd-bd" id="hd-bVend"></div></div>
      <div class="hd-pn" data-k="mar" style="flex:.85"><h3 id="hd-hMar">Top proveedores<span class="hd-sm" id="hd-segMo" role="group" aria-label="Ordenar por"><button type="button" data-o="v" aria-pressed="true">Venta</button><button type="button" data-o="m" aria-pressed="false">Margen</button></span><em id="eMar"></em></h3><div class="hd-bd" id="hd-bMar"></div></div>
      <div class="hd-pn" data-k="cob" style="flex:.95"><h3>Cobranza<em id="eCob">vence hasta hoy + 31 y vencido</em></h3><div class="hd-bd" id="hd-bCob"></div></div>
      <div class="hd-pn" data-k="sin" style="flex:1.05"><h3><span id="hd-hSin">Comunas sin compra este mes</span><em id="eSin">oportunidad</em></h3><div class="hd-bd" id="hd-bSin"></div></div>
    </aside>
  </div>
  <footer class="hd-tk"><div class="hd-tag"><span class="hd-live"></span><span id="hd-tkTag">Facturado reciente</span></div><div class="hd-belt"><div class="hd-run" id="hd-run"></div></div><div class="hd-clk" id="hd-clk"></div></footer>
</div>${XHTML}`;
/* ================= números animados y gráficos pequeños ================= */
function setNum(id, to, fmt) { const el = $(id); if (!el) return; const from = el._v == null ? 0 : el._v; el._v = to; if (RM() || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), dur = 900; cancelAnimationFrame(el._r); (function f(t) { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(from + (to - from) * e); if (p < 1) el._r = requestAnimationFrame(f); })(t0); }
let UID = 0;
function spark(arr, col, fl) { if (arr.length < 2) return ""; const id = "hg" + (++UID), mx = Math.max(...arr, 1), mn = fl ? Math.min(...arr) - (Math.max(...arr) - Math.min(...arr)) * .2 : Math.min(...arr, 0);
  const pts = arr.map((v, i) => [i / (arr.length - 1) * 100, 28 - (v - mn) / ((mx - mn) || 1) * 24]), l = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  return `<svg viewBox="0 0 100 32" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".5"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><path d="${l} L100 32 L0 32Z" fill="url(#${id})"/><path d="${l}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round" style="filter:drop-shadow(0 0 3px ${col})"/></svg>`; }
function ring(a, b, col, txt) { const r = 17, C = 2 * Math.PI * r, id = "hr" + (++UID), A = Math.max(0, Math.min(1, a)), B = Math.max(0, Math.min(1 - A, b));
  return `<svg viewBox="0 0 44 44"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="var(--t)"/></linearGradient></defs><circle cx="22" cy="22" r="${r}" fill="none" stroke="var(--rg)" stroke-width="5"/>
  ${B > 0 ? `<circle cx="22" cy="22" r="${r}" fill="none" stroke="var(--t)" stroke-opacity=".35" stroke-width="5" stroke-dasharray="${B * C} ${C}" stroke-dashoffset="${-A * C}" transform="rotate(-90 22 22)"/>` : ""}
  <circle cx="22" cy="22" r="${r}" fill="none" stroke="url(#${id})" stroke-width="5" stroke-linecap="round" stroke-dasharray="${A * C} ${C}" transform="rotate(-90 22 22)" style="filter:drop-shadow(0 0 3px ${col})"/><text x="22" y="25" text-anchor="middle" class="ring-t">${txt}</text></svg>`; }
const root = () => $("hwfd");
function inner(bd) { const cs = getComputedStyle(bd); return [bd.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), bd.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)]; }
/* 19-12-2026 (pedido de gerencia): las listas ya NO se cortan en «y N más…»; se dibujan completas (tope de seguridad) y la tarjeta se desplaza por dentro (ver CSS_S y marcaSx). */
function fitN(bd, rem, res = 0) { return 600; }
const setH = (el, h) => { if (el) el.innerHTML = U(h); };
const vacio = t => `<div class="hd-vacio">${esc(t)}</div>`;
/* ================= render ================= */
function render(anim) {
  if (!root() || !PR) return; const A = LAST = agg(), S = ST, sc = A.sc, ymp = A.pm, mu = A.multi;
  const tag = mu ? mesesTxt() + (A.act ? " (" + MESL[PR.corte.m - 1] + " hasta el " + PR.corte.d + ")" : "") : "1–" + A.cut + " " + MESN[A.m - 1], ptag = mu ? anioAnt() : "1–" + A.cut + " " + MESN[ymp % 100 - 1], ptagC = mu ? ptag.replace(/^mismos meses (del )?/, "") : ptag; /* corto en las tarjetas para que no se corte: «vs 2025» */
  const sinCmp = `<span class="hd-cp nd">sin comparación</span>`;
  pintaMF();
  const sel = S.c != null ? (A.G[S.c] ? A.G[S.c].lb : "") : "";
  $("hd-sub").textContent = (MV() ? "distribuidora" : S.sc === "dist" ? "distribuidora (sin tienda)" : S.sc === "tienda" ? "tienda Hellywoof" : "total · distribuidora + tienda") + " · datos al " + PR.corte.d + "-" + String(PR.corte.m).padStart(2, "0") + "-" + PR.corte.y + (MV() && HV().aviso ? HV().aviso() : "");
  /* KPIs */
  let cum = 0; const cumA = A.serie.map(x => cum += x.v), dv = pct(sc.v, sc.pv);
  { const kl = $("sVenta").parentNode.querySelector(".hd-kl"); kl.textContent = mu ? "Venta de " + mesesTxt() + " · facturado neto" : "Venta del mes · facturado neto"; }
  setNum("nVenta", sc.v, plata);
  setH($("sVenta"), A.sinS ? "" : !A.cmpOk ? `${sinCmp} falta venta de los ${ptag}` : `<span class="hd-cp ${clsP(dv)}">${arrow(clsP(dv))} ${sg(dv)}</span> vs ${ptagC}${sc.pv ? `<span class="hd-pvm" id="hd-pvm"> · ${mu ? (A.act ? "a la misma fecha" : "en esos meses") : "mes anterior a la misma fecha"}: ${plata(sc.pv)}</span>` : ""}`); setH($("gVenta"), spark(cumA, "var(--t)"));
  const av = sc.v + A.pend, hasMeta = A.meta > 0;
  setNum("nAv", av, plata);
  setH($("sAv"), hasMeta ? `${corto(sc.v)} fact. + ${corto(A.pend)} ${PEND_T()} · meta ${mm(A.meta)}${S.sc === "total" && S.v < 0 && S.c == null ? " (" + mm(A.metaD) + " + " + (A.metaT > 0 ? mm(A.metaT) : "tienda sin meta") + ")" : ""}` : `${corto(sc.v)} fact. + ${corto(A.pend)} ${PEND_T()} · ${sinMetaTxt(A)}`);
  { const kl = $("sAv").parentNode.querySelector(".hd-kl"); if (kl) kl.textContent = "Avance de meta · facturado + " + PEND_T() + ""; }
  setH($("gAv"), ring(hasMeta ? sc.v / A.meta : 0, hasMeta ? A.pend / A.meta : 0, "var(--t2)", hasMeta ? Math.round(av / A.meta * 100) + "%" : "–"));
  const pr = hasMeta && !(A.act && !mu && nDias(A.y, A.m, A.cut, conTienda()) === 0) ? A.proy / A.meta : null, pc2 =   /* sin días transcurridos (feriado) no se dice «0% de meta» */ pr == null ? "nd" : pr >= 1 ? "up" : pr >= .9 ? "fl" : "dn";
  setNum("nPr", A.proy, plata);
  setH($("sPr"), `${pr != null ? `<span class="hd-cp ${pc2}">${Math.round(pr * 100)}% de meta</span> ` : ""}${S.sc === "total" && A.projT > 0 ? "distribuidora " + corto(A.projD) + " + tienda " + corto(A.projT) : dMM(A.ritmo) + "/día · " + A.tr + "/" + A.tot + (S.sc === "tienda" ? " días de apertura" : " hábiles")}${A.act ? "" : mu ? " · meses cerrados" : " · mes cerrado"}`);
  setH($("gPr"), ring(pr == null ? 0 : pr, 0, pc2 === "up" ? "var(--up)" : pc2 === "fl" ? "var(--fl)" : pc2 === "dn" ? "var(--dn)" : "var(--nd)", pr == null ? "–" : Math.round(pr * 100) + "%"));
  {   /* margen */
  const mg = sc.v ? (1 - sc.cost / sc.v) * 100 : 0, pmg = sc.pv ? (1 - sc.pcost / sc.pv) * 100 : 0, dm = mg - pmg; let cc = 0, cs = 0;
  const mgDay = A.serie.map(x => { cs += x.v; cc += x.c; return cs ? (1 - cc / cs) * 100 : 0; });
  setNum("nMg", mg, v => N(v, 1) + "%");
  setH($("sMg"), A.sinS ? "" : !A.cmpOk ? `${sinCmp} vs ${ptag}` : `<span class="hd-cp ${sc.pv ? (Math.abs(dm) < .4 ? "fl" : dm > 0 ? "up" : "dn") : "nd"}">${sc.pv ? (dm >= 0 ? "▲ +" : "▼ −") + N(Math.abs(dm), 1) + " pp" : "sin base"}</span> vs ${ptagC}`);
  setH($("gMg"), spark(mgDay.length > 1 ? mgDay : [0, 0], "var(--fl)", 1));
  /* acumulado del año (YTD): venta neta y margen desde el 1-ene hasta el día de corte del mes elegido, contra los mismos días del año anterior; mismos filtros y alcance del panel (Total = distribuidora + tienda) */
  const Y = acumAnios(A), y1 = Y.v1 ? (1 - Y.c1 / Y.v1) * 100 : 0, y0 = Y.n0 && Y.v0 ? (1 - Y.c0 / Y.v0) * 100 : null, dy = Y.n0 ? pct(Y.v1, Y.v0) : null, dp = y0 == null ? null : y1 - y0;
  $("kYt").textContent = "Acumulado " + Y.y + (mu ? " a " + MESN[Y.m - 1] : "") + " · venta y margen";
  setNum("nYv", Y.v1, plata); setNum("nYm", y1, v => N(v, 1) + "%");
  const yOk = ytdOk(Y);
  setH($("sYv"), !yOk ? "" : (dy == null ? "sin " + (Y.y - 1) : `<span class="hd-cp ${clsP(dy)}">${arrow(clsP(dy))} ${sg(dy)}</span> vs ${Y.y - 1}`) + (Y.n2 ? ` · ${Y.y - 2}: $${mm(Y.v2)}` : ""));
  setH($("sYm"), (!yOk || dp == null ? "" : `<span class="hd-cp ${Math.abs(dp) < .4 ? "fl" : dp > 0 ? "up" : "dn"}">${Math.abs(dp) < .05 ? "= igual" : (dp > 0 ? "▲ +" : "▼ −") + N(Math.abs(dp), 1) + " pp"}</span> `) + "$" + mm(Y.v1 - Y.c1) + " MM");
  $("hd-kYt").title = "Desde el 1 de enero hasta el " + Y.cut + " de " + MESN[Y.m - 1] + (!yOk ? "" : ", contra los mismos días de " + (Y.y - 1) + ": $" + mm(Y.v0) + " MM" + (Y.n2 ? " y de " + (Y.y - 2) + ": $" + mm(Y.v2) + " MM" : "")); Object.assign($("hd-kYt").dataset, { v1: Math.round(Y.v1), v0: Math.round(Y.v0), v2: Math.round(Y.v2), m1: y1.toFixed(3), m0: y0 == null ? "" : y0.toFixed(3) });
  }
  const dc = pct(A.conCompra, A.conCompraPrev), seen = new Set();
  const cliS = [].concat(...A.porMes.map(x => { const cliDay = {};
    (PR.por[x.ym] || []).forEach(r => { if ((r[3] || 1) <= x.cut && (S.v < 0 || enV(r[7])) && (S.c == null || PR.ci[r[0]].gk === S.c) && +r[5] > 0) { const d = r[3] || 1; (cliDay[d] = cliDay[d] || new Set()).add(r[0]); } });
    return x.H.filter(d => d <= x.cut).map(d => { if (cliDay[d]) cliDay[d].forEach(c => seen.add(c)); return seen.size; }); }));
  if (S.sc === "tienda") { $("kCl").textContent = "Días de apertura"; setNum("nCl", A.tr, v => String(Math.round(v)));
    setH($("sCl"), `de ${A.tot} ${mu ? "de los meses" : "del mes"} · ${dMM(A.ritmo)} por día abierto`); setH($("gCl"), spark(cumA, "var(--up)")); }
  else { $("kCl").textContent = S.sc === "total" ? "Clientes con compra · distribuidora" : "Clientes con compra"; setNum("nCl", A.conCompra, v => String(Math.round(v)));
    setH($("sCl"), (A.sinD ? "" : A.cmpOk ? `<span class="hd-cp ${clsP(dc)}">${arrow(clsP(dc))} ${sg(dc)}</span> ` : sinCmp + " ") + `de ${A.activos} activos (${mu ? "elegidos + 3 anteriores" : "3 meses"})`);
    setH($("gCl"), spark(cliS.length > 1 ? cliS : [0, 0], "var(--up)")); }
  const okT = A.hayDocs && (S.c == null || A.porComuna) && A.docs > 0, tk = okT ? sc.v / A.docs : 0, ptk = A.pdocs ? sc.pv / A.pdocs : 0, dt = okT ? pct(tk, ptk) : null;
  if (okT) setNum("nTk", tk, v => "$" + Math.round(v / 1000) + " mil"); else { const e = $("nTk"); e._v = null; e.textContent = "—"; }
  setH($("sTk"), okT ? (A.sinS ? "" : A.cmpOk ? `<span class="hd-cp ${clsP(dt)}">${arrow(clsP(dt))} ${sg(dt)}</span> ` : sinCmp + " ") + `${A.docs} docs · sin NC` : A.sinS && !A.docs && S.c == null ? "" : (S.c != null ? "no disponible por comuna" : "sin n.º de documentos en los datos"));
  setH($("gTk"), okT ? spark(ticketDia(A), "var(--t)") : "");
  /* ranking */
  $("hd-hRank").textContent = S.sc === "tienda" ? "Venta por día de la semana" : "Ranking de comunas";
  if (S.sc === "tienda") rankSemana(A);
  else {
  const rk = A.loc.filter(g => g.v > 0).sort((a, b) => b.v - a.v), bR = $("hd-bRank"); bR.innerHTML = ""; const nR = fitN(bR, 1.45, 0), top = rk.slice(0, nR), mx = top[0] ? top[0].v : 1;
  setH(bR, top.length ? top.map(g => { const c = clsCom(g), p = pct(g.v, g.pv); return `<div class="hd-row hd-rk ${S.c === g.gk ? "sel" : S.c != null ? "dim" : ""}" data-gk="${g.gk}"><span class="hd-nm">${esc(g.lb)}</span><div class="hd-tr" style="--c:var(--${A.sinD ? "t" : c})"><i style="width:${g.v / mx * 100}%"></i></div><span class="hd-v">${mm(g.v)}</span><span class="hd-d ${c}">${A.sinD ? "" : c === "nd" ? "–" : sg(p)}</span></div>`; }).join("") : vacio("Sin ventas en comunas ubicadas"));
  $("eRank").textContent = rk.length + " con venta";
  }
  if (S.c != null) requestAnimationFrame(() => muestraSel($("hd-bRank")));
  { const h = $("hd-bDia").parentNode.querySelector("h3"), t = mu ? "Venta por mes vs meta" : "Venta diaria vs ritmo necesario"; if (h.firstChild.textContent !== t) { h.firstChild.textContent = t; marcaBtnAmp(); } }
  if (mu) monthChart(A); else dailyChart(A); $("eDia").textContent = tag;
  heat(A.porMes[A.porMes.length - 1]); $("eHeat").textContent = mu ? "solo " + ymTxt(A.ym) + " (mes más reciente)" : ymTxt(A.ym);
  /* vendedores */
  $("hd-hVend").textContent = S.sc === "tienda" ? "Tienda · avance de la meta" : S.sc === "total" ? "Aporte por canal" : "Venta por vendedor vs meta"; $("eVend").textContent = S.sc === "tienda" ? "solo facturado y pendientes" : S.sc === "total" ? "suman el total" : "clic para filtrar";
  if (S.sc === "tienda") panelTienda(A); else {
  const ap = S.sc === "total" ? aportes(A) : "";
  const bV = $("hd-bVend"), vl = A.vendIdx.map(i => ({ i, n: PR.V[i], f: A.vend[i] || 0, p: A.pendV[i] || 0, m: A.metaV(i) })).filter(x => x.f > 0 || x.m > 0 || x.p > 0).sort((a, b) => b.f - a.f);
  const otros = (A.vend[-1] || 0) + Object.keys(A.vend).filter(k => !vl.some(x => String(x.i) === k) && +k !== PR.tv).reduce((a, k) => a + A.vend[k], 0);
  const mxv = Math.max(1, ...vl.map(x => Math.max(x.m, x.f + x.p))) * 1.06;
  const nV = S.sc === "total" ? Math.max(1, fitN(bV, 1.45, 8.6)) : vl.length;
  setH(bV, ap + `<div class="hd-lg"><span><i style="background:var(--t)"></i>facturado</span><span><i style="background:repeating-linear-gradient(135deg,rgba(128,198,201,.7) 0 2px,transparent 2px 4px)"></i>${PEND_T()}</span><span><i style="background:var(--tx);width:2px"></i>meta</span></div>` +
    (vl.slice(0, nV).map(x => { const a = x.m ? (x.f + x.p) / x.m * 100 : null, c = a == null ? "t" : a >= 100 ? "up" : a >= A.espV(x.i) * 100 ? "t" : "fl";
      return `<div class="hd-row hd-vd ${enV(x.i) ? "sel" : S.v >= 0 ? "dim" : ""}"data-v="${x.i}" title="${a == null ? (mu ? "sin meta para todos los meses" : "sin meta cargada para este mes") : N(a, 0) + "% de la meta (facturado + " + PEND_T() + ")"}"><span class="hd-nm">${esc(x.n)}</span><div class="hd-tr" style="--c:var(--${c});height:.65rem"><u style="width:${(x.f + x.p) / mxv * 100}%"></u><i style="width:${x.f / mxv * 100}%"></i>${x.m ? `<b style="left:${x.m / mxv * 100}%"></b>` : ""}</div><span class="hd-v">${mm(x.f + x.p)}<small class="hd-hint">${x.m ? " / " + mm(x.m) : ""}</small></span></div>`; }).join("") || vacio("Sin ventas por vendedor")) +
    (otros > 0 ? `<div class="hd-hint" style="padding:.1rem .25rem">Otros (sin vendedor propio): ${mm(otros)} MM</div>` : ""));
  }
  /* marcas / proveedores */
  const bM = $("hd-bMar"), moM = S.mo === "m";   /* orden por margen $ (Top proveedores/marcas: alternar venta ↔ margen, 18-12-2026) */
  const br = Object.entries(sc.br).map(([k, o]) => ({ k, v: o.v, mg: o.v - o.c, m: o.v ? (1 - o.c / o.v) * 100 : 0, p: pct(o.v, o.pv) })).filter(b => b.v > 0).sort((a, b) => moM ? b.mg - a.mg : b.v - a.v), nM = fitN(bM, 1.45, 0), bt = br.slice(0, nM), bmx = Math.max(1, ...bt.map(b => moM ? b.mg : b.v));
  setH(bM, bt.length ? bt.map(b => `<div class="hd-row hd-mc" style="cursor:default"><span class="hd-nm">${esc(b.k)}</span><div class="hd-tr"><i style="width:${Math.max(0, (moM ? b.mg : b.v) / bmx * 100)}%"></i></div><span class="hd-v" title="${moM ? "margen $ (venta " + mm(b.v) + " MM)" : "venta"}">${mm(moM ? b.mg : b.v)}</span><span class="hd-d ${b.m >= 25 ? "up" : b.m >= 15 ? "fl" : "dn"}" title="margen">${N(b.m, 0)}%</span></div>`).join("") : vacio(MV() ? "Sin ventas con marca" : "Sin ventas con proveedor"));
  $("eMar").textContent = moM ? "margen MM · margen %" : "venta MM · margen %"; { const sg2 = $("hd-segMo"); if (sg2) [...sg2.children].forEach(x => x.setAttribute("aria-pressed", x.dataset.o === (moM ? "m" : "v"))); } $("hd-hMar").firstChild.textContent = S.mb === "ma" ? "Top marcas" : "Top proveedores";
  if (S.sc === "tienda") { cobranzaTienda(); mejoresDias(A); } else { $("hd-hSin").textContent = mu ? "Comunas sin compra en esos meses" : "Comunas sin compra este mes"; $("eSin").textContent = "oportunidad"; cobranza(); sinCompra(A); }
  $("hd-mtT").textContent = "Venta neta por comuna · " + mesesTxt();
  $("hd-mtS").textContent = tag + (S.v >= 0 ? " · " + vendTxt() : "") + " · círculo = venta neta" + (A.sinD ? "" : " · color = variación vs " + ptag + " (solo sobre " + CLP(UMBRAL_MIN).replace("$", "$") + ")");
  extras(A);
  overlays(A); drawMap(anim); legend(A);
  $("hd-chipF").classList.toggle("on", S.c != null); if (S.c != null) $("hd-chipT").textContent = "Comuna: " + sel;
  marcaSxTodo();
}
/* ================= alcance «Tienda» y «Total»: la tienda y la distribuidora son canales complementarios que se suman (Total = distribuidora + tienda) ================= */
/* monto por día: en millones si pasa de 1 MM; si no, en miles (la tienda vende menos por día) */
const dMM = v => Math.abs(v) >= 1e6 ? "$" + mm(v) + " MM" : "$" + Math.round(v / 1000) + " mil";
function rankSemana(A) {
  const nm = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"], sum = [0, 0, 0, 0, 0, 0, 0], nd = [0, 0, 0, 0, 0, 0, 0];
  A.porMes.forEach(x => { for (let d = 1; d <= x.cut; d++) { const w = (new Date(x.y, x.m - 1, d).getDay() + 6) % 7; if (abre(x.m, d)) nd[w]++; sum[w] += x.sc.day[d] || 0; } });
  const mx = Math.max(1, ...sum);
  setH($("hd-bRank"), sum.map((v, i) => `<div class="hd-row hd-rk" style="cursor:default" title="${nd[i] ? "promedio por día abierto: " + CLP(v / nd[i]) : ""}"><span class="hd-nm">${nm[i]}</span><div class="hd-tr"><i style="width:${v / mx * 100}%"></i></div><span class="hd-v">${mm(v)}</span><span class="hd-d nd">${nd[i]} d</span></div>`).join(""));
  $("eRank").textContent = "venta MM · días abiertos";
}
function panelTienda(A) {
  const f = A.sc.v, p = A.pendT, m = A.metaT, mxv = Math.max(1, m, f + p) * 1.06, a = m ? (f + p) / m * 100 : null, c = a == null ? "t" : a >= 100 ? "up" : a >= (A.multi ? A.esp : A.tr / Math.max(1, A.tot)) * 100 ? "t" : "fl";
  const dias = diasVenta(A)[0], sinM = A.multi ? "sin meta para todos los meses" : "sin meta cargada para este mes";
  setH($("hd-bVend"), `<div class="hd-lg"><span><i style="background:var(--t)"></i>facturado</span><span><i style="background:repeating-linear-gradient(135deg,rgba(128,198,201,.7) 0 2px,transparent 2px 4px)"></i>${PEND_T()}</span><span><i style="background:var(--tx);width:2px"></i>meta</span></div>
   <div class="hd-row hd-vd" style="cursor:default" title="${a == null ? sinM : N(a, 0) + "% de la meta (facturado + " + PEND_T() + ")"}"><span class="hd-nm">Tienda Hellywoof</span><div class="hd-tr" style="--c:var(--${c});height:.65rem"><u style="width:${(f + p) / mxv * 100}%"></u><i style="width:${f / mxv * 100}%"></i>${m ? `<b style="left:${m / mxv * 100}%"></b>` : ""}</div><span class="hd-v">${mm(f + p)}<small class="hd-hint">${m ? " / " + mm(m) : ""}</small></span></div>
   <div class="hd-hint" style="padding:.2rem .25rem;line-height:1.5">${m ? "" : (A.multi ? "La tienda no tiene meta para todos los meses elegidos." : "Sin meta de la tienda cargada para este mes.") + "<br>"}Abierta ${A.tr} de ${A.tot} días ${A.multi ? "de " + mesesTxt() : "del mes"} (todos salvo irrenunciables) · ${dMM(A.ritmo)} por día abierto${dias ? "<br>Mejor día: " + dias[0] + " · " + mm(dias[1]) + " MM" : ""}<br>No hay venta por hora en los datos de la app.</div>`);
}
/* [«día mes», venta] de los meses elegidos, de mayor a menor */
const diasVenta = A => [].concat(...A.porMes.map(x => Object.entries(x.sc.day).filter(d => d[1] > 0).map(d => [d[0] + " " + MESN[x.m - 1], d[1]]))).sort((a, b) => b[1] - a[1]);
function mejoresDias(A) {
  $("hd-hSin").textContent = A.multi ? "Mejores días de " + mesesTxt() : "Mejores días del mes"; $("eSin").textContent = "venta neta MM";
  const bd = $("hd-bSin"), L = diasVenta(A), n = Math.max(1, fitN(bd, 1.45));
  setH(bd, L.slice(0, n).map(([d, v]) => `<div class="hd-row" style="grid-template-columns:1fr auto;cursor:default;height:1.45rem"><span class="hd-nm">${d}</span><span class="hd-v">${mm(v)}</span></div>`).join("") || vacio("Sin ventas en el mes"));
}
function cobranzaTienda() { $("eCob").textContent = "—"; setH($("hd-bCob"), vacio("La tienda vende al contado: no tiene cobranza")); }
/* «Aporte por canal»: composición del total (las partes suman 100 %); sin ranking ni flechas entre canales */
function aportes(A) {
  const sc = A.sc, T = sc.v || 1, pD = sc.vD / T * 100, pT = sc.vT / T * 100;
  const mg = (v, c) => v ? N((1 - c / v) * 100, 1) + " %" : "–", tk = (v, d) => d > 0 ? "$" + Math.round(v / d / 1000) + " mil" : "–";
  const card = (n, v, p, m, t, col) => `<div class="hd-ap"><b><i style="background:${col}"></i>${n}</b><strong>$${mm(v)} MM</strong><span>${N(p, 1)} % del total</span><span>Margen ${m}</span><span>Ticket ${t}</span></div>`;
  return `<div class="hd-apb"><div class="hd-stk" role="img" aria-label="distribuidora ${N(pD, 1)} %, tienda ${N(pT, 1)} %"><i style="flex:${Math.max(sc.vD, 0)};background:var(--t)"></i><i style="flex:${Math.max(sc.vT, 0)};background:#F0A818"></i></div>
   <div class="hd-apg">${card("Distribuidora", sc.vD, pD, mg(sc.vD, sc.costD), tk(sc.vD, A.docsD), "var(--t)")}${card("Tienda", sc.vT, pT, mg(sc.vT, sc.costT), tk(sc.vT, A.docsT), "#F0A818")}</div>
   <div class="hd-hint">Total $${mm(sc.v)} MM = distribuidora + tienda${sc.vT === 0 && (ST.v >= 0 || ST.c != null) ? " · con filtro de vendedor o comuna solo cuenta la distribuidora" : ""}</div></div>`;
}
function ticketDia(A) { let v = 0, n = 0; return A.serie.map(x => { v += x.v; n += x.n; return n ? v / n : 0; }); }
/* varios meses: una barra por mes (no se suman los «días 5» de meses distintos); meta de cada mes como raya y proyección del mes en curso punteada */
function monthChart(A) {
  const bd = $("hd-bDia"), [w, h] = inner(bd); if (w < 10) return; const M = A.porMes, n = M.length, L = 34, Rr = 8, T = 16, B = 18, iw = w - L - Rr, ih = h - T - B, fs = Math.max(9, Math.min(11, h / 16));
  const metaDe = x => A.scope === "total" && !ST.vs.length && ST.c == null ? (x.metaD > 0 ? x.metaD + x.metaT : 0) : x.meta;
  const mxv = Math.max(1, ...M.map(x => Math.max(x.sc.v, x.proy, metaDe(x)))) * 1.1, Y = v => T + ih - Math.max(0, v) / mxv * ih, paso = iw / n, bw = Math.min(paso * .7, 70); let g = "";
  for (let t = 0; t <= 3; t++) { const v = mxv * t / 3, y = Y(v); g += `<line class="hd-axl" x1="${L}" x2="${w - Rr}" y1="${y}" y2="${y}"/><text class="hd-tx" x="${L - 5}" y="${y + 3}" text-anchor="end" font-size="${fs}">${N(v / 1e6, mxv < 4e6 ? 1 : 0)}</text>`; }
  M.forEach((x, i) => { const cx = L + paso * (i + .5), bx = cx - bw / 2, me = metaDe(x), lab = MESN[x.m - 1] + (n > 6 ? "" : " " + String(x.y).slice(2)), tt = `${ymTxt(x.ym)}: ${CLP(x.sc.v)}${me > 0 ? " · meta " + CLP(me) : " · sin meta"}${x.act ? " · en curso, proyección " + CLP(x.proy) : ""}`;
    if (x.act && x.proy > x.sc.v) g += `<rect x="${bx}" y="${Y(x.proy)}" width="${bw}" height="${T + ih - Y(x.proy)}" rx="3" fill="none" stroke="var(--t)" stroke-dasharray="4 3"/>`;
    g += `<rect class="hd-bm" data-ym="${x.ym}" data-v="${Math.round(x.sc.v)}" x="${bx}" y="${Y(x.sc.v)}" width="${bw}" height="${T + ih - Y(x.sc.v)}" rx="3" fill="var(--t)" fill-opacity=".75"><title>${tt}</title></rect>`;
    if (me > 0) g += `<line x1="${bx - 3}" x2="${bx + bw + 3}" y1="${Y(me)}" y2="${Y(me)}" stroke="var(--warn)" stroke-width="2.2"><title>meta ${ymTxt(x.ym)}: ${CLP(me)}</title></line>`;
    if (n <= 8) g += `<text class="hd-lpro" x="${cx}" y="${Math.max(fs, Y(Math.max(x.sc.v, x.act ? x.proy : 0, me)) - 4)}" text-anchor="middle" font-size="${fs - 1}" fill="var(--tx)" font-weight="700">${N(x.sc.v / 1e6, 1)}</text>`;
    g += `<text class="hd-gx" x="${cx}" y="${h - 4}" text-anchor="middle" font-size="${fs - 1}">${lab}</text>`; });
  bd.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="Venta facturada por mes">${g}</svg>`;
}
function dailyChart(A) {
  const bd = $("hd-bDia"), [w, h] = inner(bd); if (w < 10) return; const L = 34, Rr = 8, T = 14, B = 18, iw = w - L - Rr, ih = h - T - B, H = A.H, n = H.length;
  const vals = H.map(d => d <= A.cut ? (A.sc.day[d] || 0) : null), mxv = Math.max(...vals.map(v => v || 0), A.ritmo * 1.6, 1) * 1.12, rem = n - A.tr, hasMeta = A.meta > 0;
  const need = hasMeta ? (rem > 0 ? Math.max(0, (A.meta - A.sc.v) / rem) : A.meta / n) : 0;
  const X = i => L + (n > 1 ? i / (n - 1) * iw : 0), Y = v => T + ih - (v / mxv) * ih, pts = vals.map((v, i) => v == null ? null : [X(i), Y(v)]).filter(Boolean);
  const sm = p => p.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join(" "), fs = Math.max(9, Math.min(11, h / 16)); let g = "";
  for (let t = 0; t <= 3; t++) { const v = mxv * t / 3, y = Y(v); g += `<line class="hd-axl" x1="${L}" x2="${w - Rr}" y1="${y}" y2="${y}"/><text class="hd-tx" x="${L - 5}" y="${y + 3}" text-anchor="end" font-size="${fs}">${N(v / 1e6, mxv < 4e6 ? 1 : 0)}</text>`; }
  const iC = H.indexOf(A.cut);
  H.forEach((d, i) => { if (d === A.cut || ((n <= 12 || i % 2 === 0) && (iC < 0 || Math.abs(X(i) - X(iC)) >= fs * 1.7))) g += `<text class="hd-gx" x="${X(i)}" y="${h - 4}" text-anchor="middle" font-size="${fs - 1}">${d}</text>`; });
  const id = "ha" + (++UID);
  /* rótulos «necesario» y «promedio»: si quedan encimados, el de la línea de arriba va sobre ella y el de la de abajo bajo la suya (22-12-2026) */
  let yN = Math.max(T + fs, Y(need) - 4), yP = Y(A.ritmo) + fs + 2;
  if (hasMeta && Math.abs(yN - yP) < fs + 2) {
    const nArriba = Y(need) <= Y(A.ritmo);
    let sup = Math.max(T + fs, Math.min(Y(need), Y(A.ritmo)) - 4), inf = Math.max(Math.max(Y(need), Y(A.ritmo)) + fs + 2, sup + fs + 2);
    inf = Math.min(inf, T + ih - 2); sup = Math.min(sup, inf - fs - 2);
    yN = nArriba ? sup : inf; yP = nArriba ? inf : sup;
  }
  bd.innerHTML = `<svg width="${w}" height="${h}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--t)" stop-opacity=".55"/><stop offset="1" stop-color="var(--t)" stop-opacity="0"/></linearGradient></defs>${g}
   ${pts.length > 1 ? `<path d="${sm(pts)} L${pts[pts.length - 1][0]} ${T + ih} L${pts[0][0]} ${T + ih}Z" fill="url(#${id})"/><path d="${sm(pts)}" fill="none" stroke="var(--t)" stroke-width="2.2" stroke-linejoin="round" style="filter:drop-shadow(0 0 4px var(--t))"/>` : ""}
   ${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="var(--bg)" stroke="var(--t)" stroke-width="1.6"/>`).join("")}
   ${hasMeta ? `<line x1="${L}" x2="${w - Rr}" y1="${Y(need)}" y2="${Y(need)}" stroke="var(--warn)" stroke-width="1.6" stroke-dasharray="5 4" style="filter:drop-shadow(0 0 3px var(--warn))"/><text class="hd-lnec" x="${w - Rr}" y="${yN}" text-anchor="end" font-size="${fs}" fill="var(--warn)" font-weight="700">${rem > 0 && A.act ? "necesario" : "ritmo de meta"} ${N(need / 1e6, 2)} MM/día</text>` : ""}
   <line x1="${L}" x2="${w - Rr}" y1="${Y(A.ritmo)}" y2="${Y(A.ritmo)}" stroke="var(--tx)" stroke-opacity=".5" stroke-dasharray="1 4"/>
   <text class="hd-lpro" x="${w - Rr}" y="${yP}" text-anchor="end" font-size="${fs - 1}" fill="var(--tx)" font-weight="600">promedio ${N(A.ritmo / 1e6, 2)} MM/día</text></svg>`;
}
function heat(A) {
  const bd = $("hd-bHeat"), [w, h] = inner(bd); if (w < 10) return; const first = new Date(A.y, A.m - 1, 1).getDay(), off = (first + 6) % 7, nd = dim(A.y, A.m), weeks = Math.ceil((off + nd) / 7);
  const NR = A.scope === "dist" ? 5 : 7, L = 18, T = 14, gap = 3, cw = (w - L) / weeks - gap, ch = (h - T) / NR - gap, fs = Math.max(8, Math.min(10.5, ch / 2.1)), mx = Math.max(1, ...Object.values(A.sc.day)); let s = "";
  ["L", "M", "M", "J", "V", "S", "D"].slice(0, NR).forEach((l, r) => s += `<text class="hd-gx" x="4" y="${T + r * (ch + gap) + ch / 2 + 3}" font-size="${fs}">${l}</text>`);
  for (let wk = 0; wk < weeks; wk++) { s += `<text class="hd-gx" x="${L + wk * (cw + gap) + cw / 2}" y="9" text-anchor="middle" font-size="${fs - .5}">S${wk + 1}</text>`;
    for (let r = 0; r < NR; r++) { const d = wk * 7 + r - off + 1; if (d < 1 || d > nd) continue; const x = L + wk * (cw + gap), y = T + r * (ch + gap), fer = A.scope === "dist" ? FER.has(k2(A.y, A.m, d)) : !abre(A.m, d), fut = d > A.cut, v = A.sc.day[d];
      if (fer) s += `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="4" fill="none" stroke="var(--dim)" stroke-dasharray="2 3"/><text x="${x + cw / 2}" y="${y + ch / 2 + 3}" text-anchor="middle" font-size="${fs - 1}" class="hd-gx">${A.scope === "dist" ? "feriado" : "cerrado"}</text>`;
      else if (fut) s += `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="4" fill="none" stroke="var(--line)"/>`;
      else { const q = Math.max(0, (v || 0)) / mx; s += `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="4" fill="var(--t)" fill-opacity="${.1 + q * .85}" style="filter:${q > .7 ? "drop-shadow(0 0 5px var(--t))" : "none"}"><title>${d} ${MESN[A.m - 1]}: ${CLP(v || 0)}</title></rect>${cw > 30 ? `<text x="${x + cw / 2}" y="${y + ch / 2 + 3}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${q > .55 ? "#03202c" : "var(--tx)"}">${N((v || 0) / 1e6, 1)}</text>` : ""}`; } } }
  bd.innerHTML = `<svg width="${w}" height="${h}">${s}</svg>`;
}
/* hoy (Chile) + 31 días, "aaaa-mm-dd": la misma regla de Gerencia (cxHasta) para apps que aún no la traen */
function hasta31() { const h = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date()).split("-").map(Number); return new Date(Date.UTC(h[0], h[1] - 1, h[2] + 31)).toISOString().slice(0, 10); }
/* documentos de la cobranza del panel (misma ventana que la pantalla Cobranza: hoy + 31 días y todo lo vencido) con los filtros de vendedor y comuna; null si no hay datos */
function cobDocs() {
  let docs = null;
  try { if (MV()) docs = (HV().cobranza() || {}).docs || []; else if (typeof cxCobr === "function") docs = cxCobr(); else if (typeof cxTodos === "function") { const h = hasta31(); docs = cxTodos().filter(d => { const v = String(d && d.fv || "").slice(0, 10); return !v || v <= h; }); } } catch (e) { docs = null; }   /* Administración aún no trae la ventana de 31 días: se aplica aquí con la misma regla */
  if (!docs || !docs.length) return null;
  const S = ST, nv = S.vs.length ? S.vs.map(i => nom1(PR.V[i])) : null;
  return docs.filter(d => (nv == null || nv.indexOf(nom1(d.cart)) >= 0) && (S.c == null || (MV() ? d.ci >= 0 && PR.ci[d.ci] && PR.ci[d.ci].gk === S.c : PR.cl[String(d.rut || "").replace(/[^0-9kK]/g, "").toUpperCase()] != null && PR.ci[PR.cl[String(d.rut).replace(/[^0-9kK]/g, "").toUpperCase()]].gk === S.c)));
}
function cobHasta() { let hasta = ""; try { hasta = MV() ? (HV().cobranza() || {}).hasta || hasta31() : typeof cxHasta === "function" ? cxHasta() : hasta31(); } catch (e) {} return hasta ? hasta.slice(8, 10) + "-" + hasta.slice(5, 7) + "-" + hasta.slice(0, 4) : "hoy + 31"; }
function cobranza() {
  const bd = $("hd-bCob"); let docs = cobDocs();
  if (!docs) { setH(bd, vacio("Sin datos de cobranza cargados")); return; }
  const Pb = [["Vencido +60 d", d => d.dias > 60, "var(--dn)"], ["Vencido 31–60", d => d.dias > 30 && d.dias <= 60, "var(--warn)"], ["Vencido 1–30", d => d.dias > 0 && d.dias <= 30, "var(--fl)"], ["Vence 0–15 d", d => d.dias <= 0 && d.dias >= -15, "var(--t)"], ["Vence 16–31 d", d => d.dias < -15, "var(--t2)"]];
  const b = Pb.map(p => docs.filter(p[1]).reduce((a, d) => a + (+d.saldo || 0), 0)), venc = b[0] + b[1] + b[2], win = b[3] + b[4], tot = (venc + win) || 1;
  const hf = cobHasta();
  const by = {}; docs.filter(d => d.dias > 0).forEach(d => { const k = d.rut || d.cli; by[k] = by[k] || { n: d.cli, v: 0 }; by[k].v += +d.saldo || 0; });
  const deud = Object.values(by).sort((a, z) => z.v - a.v), nR = Math.max(0, fitN(bd, 1.45, 5.2));
  $("eCob").textContent = "vence hasta " + hf + " y vencido";
  setH(bd, `<div class="hd-cob"><div><span>Vence hasta ${hf}</span><b style="color:var(--t)">$${mm(win)} MM</b></div><div><span>Vencido</span><b style="color:var(--dn)">$${mm(venc)} MM</b></div></div>
   <div class="hd-stk">${Pb.map((p, i) => `<i style="flex:${Math.max(b[i], 0) / tot};background:${p[2]};box-shadow:0 0 8px ${p[2]}" title="${p[0]}"></i>`).join("")}</div>
   <div class="hd-lg">${Pb.map((p, i) => `<span><i style="background:${p[2]}"></i>${p[0]} <b style="color:var(--tx)">${mm(b[i])}</b></span>`).join("")}</div>
   ${deud.slice(0, nR).map(x => `<div class="hd-row" style="grid-template-columns:1fr auto;cursor:default;height:1.45rem"><span class="hd-nm">${esc(x.n)}</span><span class="hd-v dn">${mm(x.v)} MM</span></div>`).join("")}`);
}
/* ================= tarjetas adicionales (Fase 2, 18-12-2026, aprobadas por gerencia): solo datos que la app ya tiene, sin acciones nuevas del script ================= */
function ubicaExtra() { const R = root(), x = $("hd-extra"), app = R && R.querySelector(".hd-app"); if (!x || !app) return; const dentro = x.parentNode === app; if (MOB()) { if (!dentro) app.insertBefore(x, app.querySelector(".hd-tk")); } else if (dentro) R.appendChild(x); }   /* teléfono: dentro de la columna que se desplaza; escritorio: debajo de la pantalla del panel */
function extras(A) {
  ubicaExtra();
  XC.forEach(x => { const bd = $("hd-xb-" + x.id); if (!bd) return;
    try { x.f(A, bd, $("hd-xe-" + x.id)); } catch (e) { setH(bd, vacio("No se pudo calcular esta tarjeta")); try { console.warn("tarjeta " + x.id, e); } catch (z) {} }
    const se = $("hd-xe-" + x.id); if (se) se.title = se.textContent; });
  skuDibuja();   /* al final: el alto de la fila depende de todas las tarjetas */
}
const kx = (l, b, s, c) => `<div><span>${l}</span><b${c ? ` class="${c}"` : ""}>${b}</b>${s ? `<small>${s}</small>` : ""}</div>`;
const alcTxt = () => (ST.sc === "total" ? "Total · distribuidora + tienda" : ST.sc === "tienda" ? "Tienda" : "Distribuidora") + (ST.v >= 0 ? " · " + vendTxt() : "") + (ST.c != null && LAST && LAST.G[ST.c] ? " · " + LAST.G[ST.c].lb : "");
/* ---- #2 Avance del mes (Total) con «Aporte de cada canal»: mismas definiciones de patch_avance_total (facturado + por facturar mañana vs meta; esperado a la fecha = tiempo de cada canal ponderado por su meta; proyección SOLO sobre lo facturado) ---- */
function xAvance(A, bd, em) {
  const S = ST, sc = A.sc, tot = S.sc === "total" && S.v < 0 && S.c == null, esT = S.sc === "tienda", fact = sc.v, pend = A.pend, av = fact + pend;
  const metaOk = tot ? A.metaD > 0 && A.metaT > 0 : A.meta > 0, meta = tot ? A.metaD + A.metaT : A.meta;   /* sin meta de un canal no hay meta total ni % */
  const esp = !metaOk ? 0 : A.esp;
  const pc = v => Math.round(v * 100) + "%", M = v => "$" + mm(v) + " MM";
  em.textContent = alcTxt() + " · " + mesesTxt();
  const falta = (!A.metaD && !A.metaT ? "ni la distribuidora ni la tienda tienen" : !A.metaT ? "la tienda no tiene" : "la distribuidora no tiene") + (A.multi ? " (en todos los meses)" : "");
  let h = `<div id="hd-xAv" data-fact="${Math.round(fact)}" data-pend="${Math.round(pend)}" data-meta="${metaOk ? Math.round(meta) : 0}" data-esp="${esp.toFixed(4)}" data-proy="${Math.round(A.proy)}" data-pd="${tot && fact > 0 ? Math.round(sc.vD / fact * 100) : ""}" data-pt="${tot && fact > 0 ? 100 - Math.round(sc.vD / fact * 100) : ""}">`;
  h += `<div class="hd-xk">${kx("Facturado", M(fact), metaOk ? pc(fact / meta) + " de la meta" : "")}${kx("" + PEND_M() + "", M(pend), tot ? "distribuidora " + M(A.pendD) + " · tienda " + M(A.pendT) : "")}${kx(tot ? "Meta total" : "Meta", metaOk ? M(meta) : "incompleta", metaOk ? (tot ? "distribuidora " + M(A.metaD) + " + tienda " + M(A.metaT) : "") : (tot ? "falta la meta: " + falta : sinMetaTxt(A)))}${kx("Proyección de cierre", M(A.proy), metaOk ? pc(A.proy / meta) + " de la meta · solo facturado" : "solo facturado, al ritmo de cada canal")}</div>`;
  if (metaOk) {
    const mx = Math.max(meta, av) * 1.04, W = v => Math.max(0, Math.min(100, v / mx * 100)).toFixed(1) + "%";
    h += `<div class="hd-xbar" role="img" aria-label="facturado ${pc(fact / meta)} de la meta, con lo ${PEND_T()} ${pc(av / meta)}, esperado a la fecha ${pc(esp)}"><i class="p" style="width:${W(av)}"></i><i class="f" style="width:${W(fact)}"></i><s style="left:${W(meta)}" title="meta"></s><s class="e" style="left:${W(meta * esp)}" title="esperado a la fecha"></s></div>
      <div class="hd-lg"><span><i style="background:var(--t)"></i>${pc(fact / meta)} facturado</span><span><i style="background:repeating-linear-gradient(135deg,rgba(128,198,201,.7) 0 2px,transparent 2px 4px)"></i>${pc(av / meta)} con lo ${PEND_T()} (${M(pend)})</span><span><i style="background:var(--fl);width:3px"></i>esperado a la fecha ${pc(esp)}</span><span><i style="background:var(--tx);width:2px"></i>meta</span></div>`;
  } else h += `<p>${tot ? "Meta total incompleta: " + falta + " meta cargada. Se muestra lo facturado, lo " + PEND_T() + " y la proyección; no se calcula % de meta." : "Sin meta para este alcance: se muestra lo facturado, lo " + PEND_T() + " y la proyección."}</p>`;
  if (tot) {
    const pD = fact > 0 ? Math.round(sc.vD / fact * 100) : 0, pT = fact > 0 ? 100 - pD : 0;
    h += `<div class="hd-xsub">Aporte de cada canal</div>` + (fact > 0 ? `<div class="hd-xbar xap" id="hd-xAp" role="img" aria-label="distribuidora ${pD} %, tienda ${pT} %"><i class="d" style="width:${pD}%"></i><i class="t" style="width:${pT}%"></i></div>
      <div class="hd-lg"><span data-c="dist"><i style="background:var(--t)"></i>Distribuidora ${M(sc.vD)} · ${pD}%</span><span data-c="tienda"><i style="background:#F0A818"></i>Tienda ${M(sc.vT)} · ${pT}%</span></div><p>Total ${M(fact)} = distribuidora + tienda (canales complementarios: se suman).</p>` : `<p>Aún sin venta facturada en ${mesesTxt()}.</p>`);
  }
  setH(bd, h + "</div>");
}
/* ---- #1 SKU por cliente por semana ISO (distribuidora), año actual vs anterior: misma definición que el Excel «SKU por cliente semanal» ---- */
/* SKU por cliente = productos con venta NETA > 0 (suma de facturas − notas de crédito del cliente-producto en la semana); clientes con compra = clientes con al menos un producto con neto > 0 esa semana.
   Solo semanas ISO COMPLETAS (la semana del corte no entra); semana ISO = lunes a domingo (la semana 1 puede incluir los últimos días de diciembre). Móvil de 4 semanas = promedio simple de las últimas 4. */
function isoSem(y, m, d) { const t = new Date(Date.UTC(y, m - 1, d)); t.setUTCDate(t.getUTCDate() + 3 - (t.getUTCDay() + 6) % 7); const iy = t.getUTCFullYear(); return [iy, 1 + Math.floor((t - Date.UTC(iy, 0, 1)) / 864e5 / 7)]; }
let SKUC = null;
function skuSem() {
  const P = PR, B = P.B, S = ST, key = [P.n, P.nc, S.vs.join(","), S.c].join("|"); if (SKUC && SKUC.P === P && SKUC.key === key) return SKUC.r;
  const cs = P.corte, cd = Date.UTC(cs.y, cs.m - 1, cs.d), dow = (new Date(cd).getUTCDay() + 6) % 7, dom = new Date(cd - dow * 864e5 - 864e5);   /* domingo anterior a la semana del corte */
  const u = isoSem(dom.getUTCFullYear(), dom.getUTCMonth() + 1, dom.getUTCDate()), Y = u[0], wMax = u[1];
  const mk = () => Array.from({ length: wMax + 1 }, () => ({ cl: new Set(), p: 0, v: 0 })), T = [mk(), mk(), mk()], M = new Map();   /* T[1] = año Y, T[0] = año anterior, T[2] = dos años antes */
  for (const r of B.rows) { const c = P.ci[r[0]]; if (!c || c.tienda || r[7] === P.tv) continue; if (S.v >= 0 && !enV(r[7])) continue; if (S.c != null && c.gk !== S.c) continue;
    const w = isoSem(r[8] || P.anioB, r[2], r[3] || 1), iy = w[0]; if (iy > Y || iy < Y - 2 || w[1] > wMax || w[1] < 1) continue; const a = iy === Y ? 1 : iy === Y - 1 ? 0 : 2, neto = +r[5] || 0;
    T[a][w[1]].v += neto; const k = ((a * 64 + w[1]) * 65536 + r[0]) * 65536 + r[1]; M.set(k, (M.get(k) || 0) + neto); }
  M.forEach((q, k) => { if (!(q > 0)) return; const prod = k % 65536; let t = (k - prod) / 65536; const cli = t % 65536; t = (t - cli) / 65536; const w = t % 64, a = (t - w) / 64, c = T[a][w]; c.p++; c.cl.add(cli); });
  /* documentos con venta por semana (ticket = venta neta ÷ documentos): BASE.docsCD o BASE.vdia; con filtro de vendedor solo vdia; comuna solo docsCD (si no se puede, sin ticket) */
  const D = [0, 1, 2].map(() => new Array(wMax + 1).fill(0));
  const sum = (f, q) => { const w = isoSem(Math.floor(f / 10000), Math.floor(f / 100) % 100, f % 100), iy = w[0]; if (iy <= Y && iy >= Y - 2 && w[1] >= 1 && w[1] <= wMax) D[iy === Y ? 1 : iy === Y - 1 ? 0 : 2][w[1]] += q; };
  if (Array.isArray(B.docsCD) && B.docsCD.length && S.v < 0) B.docsCD.forEach(x => { const c = P.ci[x[0]]; if (!c || c.tienda || (S.c != null && c.gk !== S.c)) return; for (let k = 1; k < x.length; k++) sum(+x[k], 1); });
  else if (S.c == null) (B.vdia || []).forEach(x => { if (x[1] === P.tv || (S.v >= 0 && !enV(x[1]))) return; sum(+x[0], +x[2] || 0); });
  const media4 = (w, i, k) => { const win = []; for (let j = i - 3; j <= i; j++) if (j >= 1 && w[j] && w[j][k] != null) win.push(w[j][k]); return i >= 4 && win.length === 4 ? win.reduce((x, y) => x + y, 0) / 4 : null; };
  const ser = a => { const w = [null]; let n = 0, p = 0, v = 0, ss = 0, ns = 0, st = 0, nt = 0, docs = 0; for (let i = 1; i <= wMax; i++) { const c = T[a][i], nc = c.cl.size, s = nc ? c.p / nc : null; n += nc; p += c.p; v += c.v; if (s != null) { ss += s; ns++; } const nd = D[a][i], tk = nd && c.v > 0 ? c.v / nd : null; docs += nd; if (tk != null) { st += tk; nt++; } w.push({ n: nc, p: c.p, v: c.v, s, tk }); }
    w.forEach((c, i) => { if (!c) return; c.ma = media4(w, i, "s"); c.tkma = media4(w, i, "tk"); c.nma = media4(w, i, "n"); });
    return { w, n, p, v, docs, cli: ns ? n / ns : null, media: ns ? ss / ns : null, pond: n ? p / n : null, ticket: nt ? st / nt : null }; };
  const r = { Y, wMax, a1: ser(1), a0: ser(0), a2: ser(2), hist: B.histDesde || null }; SKUC = { P, key, r }; return r;
}
function skuDibuja() {
  const box = $("hd-xSkuBox"), R = SKUC && SKUC.r; if (!box || !R) return;
  const w = Math.max(220, Math.floor(box.clientWidth)), h = Math.max(220, Math.floor(box.clientHeight)), ks = R.a1.ticket != null ? ["s", "tk", "n"] : ["s", "n"], h1 = Math.floor(h / ks.length);
  box.innerHTML = U(ks.map(k => skuChart(R, w, h1, k)).join(""));
}
const C2A = "color-mix(in srgb,var(--fl) 45%,transparent)";   /* dos años antes */
function skuChart(R, w, h, k) {
  const tk = k === "tk", cl = k === "n", tit = tk ? "Ticket promedio" : cl ? "Clientes con compra" : "SKU por cliente", kma = tk ? "tkma" : cl ? "nma" : "ma", u = tk ? 1e4 : cl ? 3 : .5, L = 42, Rr = 8, Tp = 16, Bt = 16, iw = Math.max(60, w - L - Rr), ih = h - Tp - Bt, n = R.wMax, vals = [];
  [R.a1, R.a0, R.a2].forEach(a => a.w.forEach(c => { if (c && c[k] != null) vals.push(c[k]); }));
  let lo = vals.length ? Math.floor(Math.min(...vals) / u) * u : 0, hi = vals.length ? Math.ceil(Math.max(...vals) / u) * u : u; if (!(hi > lo)) hi = lo + u * 2;
  const X = i => L + (n > 1 ? (i - 1) / (n - 1) * iw : iw / 2), Yv = v => Tp + ih - (v - lo) / (hi - lo) * ih;
  const path = (a, k) => { let d = "", on = false; for (let i = 1; i <= n; i++) { const v = a.w[i] && a.w[i][k]; if (v == null) { on = false; continue; } d += (on ? "L" : "M") + X(i).toFixed(1) + " " + Yv(v).toFixed(1) + " "; on = true; } return d; };
  let g = ""; for (let t = 0; t <= 3; t++) { const v = lo + (hi - lo) * t / 3, y = Yv(v); g += `<line class="hd-axl" x1="${L}" x2="${w - Rr}" y1="${y}" y2="${y}"/><text class="hd-tx" x="${L - 4}" y="${y + 3}" text-anchor="end" font-size="9">${tk ? N(v / 1000, 0) + " mil" : N(v, cl ? 0 : 1)}</text>`; }
  g += `<text class="hd-tx" x="${L}" y="9" font-size="10" font-weight="700">${tit}${tk ? " ($)" : ""}</text>`;
  const st = n > 26 ? 5 : n > 12 ? 2 : 1; for (let i = 1; i <= n; i++) if (i === 1 || i === n || (i % st === 0 && X(n) - X(i) >= 22 && X(i) - X(1) >= 14)) g += `<text class="hd-gx" x="${X(i)}" y="${h - 4}" text-anchor="middle" font-size="9">${i}</text>`;
  const ln = (a, k, col, sw, op, da) => `<path d="${path(a, k)}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-opacity="${op}"${da ? ` stroke-dasharray="${da}"` : ""} stroke-linejoin="round" stroke-linecap="round"/>`;
  return `<svg id="${tk ? "hd-xTkG" : cl ? "hd-xCliG" : "hd-xSkuG"}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${tit} por semana ISO, ${R.Y}, ${R.Y - 1}${R.a2.n ? " y " + (R.Y - 2) : ""}">${g}${R.a2.n ? ln(R.a2, kma, C2A, 2, 1) : ""}${ln(R.a0, k, "var(--fl)", 1, .4, "3 3")}${ln(R.a1, k, "var(--t)", 1, .4)}${ln(R.a0, kma, "var(--fl)", 2.2, 1, "5 3")}${ln(R.a1, kma, "var(--t)", 2.4, 1)}</svg>`;
}
function xSku(A, bd, em) {
  if (ST.sc === "tienda") { setH(bd, vacio("La tienda no entra: el SKU por cliente es solo de la distribuidora")); return; }
  const R = skuSem(); if (!R || R.wMax < 4 || R.a1.media == null) { setH(bd, vacio("Aún no hay semanas ISO completas con ventas para este alcance")); return; }
  const a1 = R.a1, a0 = R.a0, a2 = R.a2, otro = (v, f) => v != null ? " · " + (R.Y - 2) + ": " + f(v) : "", dif = a0.media ? (a1.media / a0.media - 1) * 100 : null, dtk = a1.ticket != null && a0.ticket ? (a1.ticket / a0.ticket - 1) * 100 : null, dcl = a0.cli ? (a1.cli / a0.cli - 1) * 100 : null, P$ = v => "$" + N(v, 0);
  em.textContent = "semanas ISO 1–" + R.wMax + " · solo distribuidora" + (ST.v >= 0 ? " · " + vendTxt() : "") + (ST.c != null && A.G[ST.c] ? " · " + A.G[ST.c].lb : "");
  const hist = R.hist ? String(R.hist) : "", histTxt = /^\d{8}$/.test(hist) ? hist.slice(6) + "-" + hist.slice(4, 6) + "-" + hist.slice(0, 4) : "";
  setH(bd, `<div id="hd-xSku" data-w="${R.wMax}" data-y="${R.Y}" data-m1="${a1.media.toFixed(4)}" data-m0="${a0.media != null ? a0.media.toFixed(4) : ""}" data-n1="${a1.n}" data-p1="${a1.p}" data-v1="${Math.round(a1.v)}" data-n0="${a0.n}" data-p0="${a0.p}" data-v0="${Math.round(a0.v)}" data-tk1="${a1.ticket != null ? Math.round(a1.ticket) : ""}" data-tk0="${a0.ticket != null ? Math.round(a0.ticket) : ""}" data-c1="${a1.cli != null ? a1.cli.toFixed(4) : ""}" data-c0="${a0.cli != null ? a0.cli.toFixed(4) : ""}" data-d1="${a1.docs}" data-d0="${a0.docs}" data-v2="${Math.round(a2.v)}" data-n2="${a2.n}">
    <div class="hd-xk">${kx("SKU por cliente · promedio semanal " + R.Y, N(a1.media, 2), a0.media != null ? R.Y - 1 + ": " + N(a0.media, 2) + (dif != null ? " · " + sg(dif) : "") + otro(a2.media, v => N(v, 2)) : "sin " + (R.Y - 1))}${kx("Ticket promedio · semanal " + R.Y, a1.ticket != null ? P$(a1.ticket) : "—", a1.ticket == null ? "sin documentos para este filtro" : a0.ticket != null ? R.Y - 1 + ": " + P$(a0.ticket) + (dtk != null ? " · " + sg(dtk) : "") + otro(a2.ticket, P$) : "sin " + (R.Y - 1))}${kx("Clientes con compra · promedio semanal " + R.Y, N(a1.cli, 1), a0.cli != null ? R.Y - 1 + ": " + N(a0.cli, 1) + (dcl != null ? " · " + sg(dcl) : "") + otro(a2.cli, v => N(v, 1)) : "sin " + (R.Y - 1))}</div>
    <div class="hd-lg"><span><i style="background:var(--t)"></i>${R.Y} · móvil 4 semanas</span><span><i style="background:var(--fl)"></i>${R.Y - 1} · móvil 4 semanas</span>${a2.n ? `<span><i style="background:${C2A}"></i>${R.Y - 2} · móvil 4 semanas</span>` : ""}<span>línea tenue = semana a semana</span></div><div class="hd-xg" id="hd-xSkuBox"></div>
    <p>SKU por cliente = productos con venta neta > 0 por cliente con compra esa semana (${N(a1.p, 0)} pares cliente-producto ÷ ${N(a1.n, 0)} clientes-semana = ${N(a1.pond, 2)} ponderado). Ticket promedio = venta neta ÷ documentos con venta de la semana. Clientes con compra = clientes distintos con venta neta > 0 en algún producto esa semana. Solo semanas ISO completas; la semana del corte no entra.${MV() ? "" : " Sin tienda."}${histTxt ? " Historial 2025 desde el " + histTxt + " (la semana 1 puede estar incompleta)." : ""}</p></div>`);
}
/* ---- #6 Cobranza por antigüedad: la misma ventana que la pantalla Cobranza (vence hasta hoy + 31 días y todo lo vencido) en barras por tramo, con días calle ---- */
function diasCalleP() {
  try { if (MV() || ST.c != null || ST.vs.length > 1 || typeof dcCalc !== "function" || typeof dcRef !== "function" || typeof cxTodos !== "function") return null; const B = baseApp();
    const r = dcCalc({ docs: cxTodos(), rows: B.rows || [], clientes: B.clientes || [], anio: B.anio, corte: B.corte, pagos: (window.__dvGet && __dvGet("CXC_PAGOS")) || [], fuente: (window.__dvGet && __dvGet("CXC_PAGOS_FUENTE")) || "cobranza", cart: ST.v >= 0 ? PR.V[ST.v] : undefined });
    const v = r && r.T ? dcRef(r.T) : null; return v != null && isFinite(v) ? v : null; } catch (e) { return null; }
}
function xAnt(A, bd, em) {
  if (ST.sc === "tienda") { setH(bd, vacio("La tienda vende al contado: no tiene cobranza")); return; }
  const docs = cobDocs(); if (!docs) { setH(bd, vacio("Sin datos de cobranza cargados")); return; }
  const T6 = [["Vencido +90 d", d => d.dias > 90, "var(--dn)"], ["Vencido 61–90", d => d.dias > 60 && d.dias <= 90, "color-mix(in srgb,var(--dn) 65%,var(--fl))"], ["Vencido 31–60", d => d.dias > 30 && d.dias <= 60, "color-mix(in srgb,var(--dn) 30%,var(--fl))"], ["Vencido 1–30", d => d.dias > 0 && d.dias <= 30, "var(--fl)"], ["Vence 0–15 d", d => d.dias <= 0 && d.dias >= -15, "var(--t)"], ["Vence 16–31 d", d => d.dias < -15, "var(--t2)"]];
  const b = T6.map(p => docs.filter(p[1]).reduce((a, d) => a + (+d.saldo || 0), 0)), venc = b[0] + b[1] + b[2] + b[3], win = b[4] + b[5], tot = (venc + win) || 1, mx = Math.max(1, ...b), hf = cobHasta(), dc = diasCalleP();
  em.textContent = "vence hasta " + hf + " y vencido";
  setH(bd, `<div id="hd-xAnt" data-b="${b.map(Math.round).join(",")}" data-dc="${dc != null ? dc.toFixed(1) : ""}" data-n="${docs.length}">
    <div class="hd-xk">${kx("Vence hasta " + hf, "$" + mm(win) + " MM", N(win / tot * 100, 0) + "% del saldo")}${kx("Vencido", "$" + mm(venc) + " MM", N(venc / tot * 100, 0) + "% del saldo", venc > 0 ? "dn" : "")}${dc != null ? kx("Días calle", Math.round(dc) + " días", "pago real o DSO contable") : kx("Documentos abiertos", String(docs.length), "con saldo en la ventana")}</div>
    <div class="hd-xf">${T6.map((p, i) => `<div class="hd-xr" title="${p[0]}: ${CLP(b[i])}"><span class="hd-nm">${p[0]}</span><div class="hd-tr" style="--c:${p[2]}"><i style="width:${Math.max(0, b[i]) / mx * 100}%"></i></div><span class="hd-v">${mm(b[i])}</span><span class="hd-d">${N(Math.max(0, b[i]) / tot * 100, 0)}%</span></div>`).join("")}</div>
    <p>Saldo por tramo de días de vencimiento, en millones.${MV() ? "" : " Días calle = promedio de pago real o DSO contable de la pantalla Cobranza" + (dc == null ? " (no disponible con este filtro)" : "") + "."}</p></div>`);
}
/* ---- #8 Comparativo entre años: acumulado del año hasta el mes (y día de corte) del panel contra el MISMO período del año anterior + enlace al menú «Comparativo» ---- */
function acumAnios(A) {
  const P = PR, S = ST, y = A.y, m = A.m, cut = A.cut; let v1 = 0, v0 = 0, n0 = 0, c1 = 0, c0 = 0, v2 = 0, n2 = 0;   /* v2 = dos años antes */
  const okR = (r, c) => (c.tienda || r[7] === P.tv) ? S.v < 0 && S.c == null : (S.v < 0 || enV(r[7])) && (S.c == null || c.gk === S.c);
  for (let mes = 1; mes <= m; mes++) for (const yy of [y, y - 1, y - 2]) { const ym = yy * 100 + mes, rows = S.sc === "dist" ? P.por[ym] : S.sc === "tienda" ? P.porT[ym] : (P.porA[ym] || (P.porA[ym] = (P.por[ym] || []).concat(P.porT[ym] || []))); if (!rows) continue;
    for (const r of rows) { if (mes === m && (r[3] || 1) > cut) continue; const c = P.ci[r[0]]; if (!c || !okR(r, c)) continue; const v = +r[5] || 0, k = (+r[4] || 0) * (+r[6] || 0); if (yy === y) { v1 += v; c1 += k; } else if (yy === y - 1) { v0 += v; c0 += k; n0++; } else { v2 += v; n2++; } } }
  return { y, m, cut, v1, v0, n0, c1, c0, v2, n2 };
}
function irComparativo() { const b = document.querySelector('#masSeg [data-m="cmp"], #lsBar [data-k="cmpa"], .ls-i[data-k="cmpa"]'); if (!b) return false; cerrar(); setTimeout(() => { try { b.click(); } catch (e) {} }, 80); return true; }
function xCmp(A, bd, em) {
  const R = acumAnios(A), M = v => "$" + mm(v) + " MM", per = "ene–" + MESN[R.m - 1] + (A.act ? " (hasta el " + R.cut + ")" : "");
  const yOk = ytdOk(R);
  em.textContent = alcTxt().replace(" · " + ymTxt(A.ym), "") + (yOk ? " · mismo período" : "");
  const hayLink = !!document.querySelector('#masSeg [data-m="cmp"], #lsBar [data-k="cmpa"], .ls-i[data-k="cmpa"]'), link = hayLink ? `<button type="button" class="hd-xlink" id="hd-xLnk">Ver Comparativo →</button>` : "";
  if (!yOk) { setH(bd, `<div id="hd-xCmp" data-v1="${Math.round(R.v1)}"><div class="hd-xk">${kx("Acumulado " + R.y, M(R.v1), per)}</div>${link}</div>`); const l1 = $("hd-xLnk"); if (l1) l1.onclick = irComparativo; return; }
  if (!R.n0 && !R.n2) { setH(bd, `<p>Sin ventas de ${R.y - 1} cargadas para comparar este período.</p>${link}`); const l0 = $("hd-xLnk"); if (l0) l0.onclick = irComparativo; return; }
  const d = pct(R.v1, R.v0), mx = Math.max(R.v1, R.v0, R.v2, 1);
  setH(bd, `<div id="hd-xCmp" data-v1="${Math.round(R.v1)}" data-v0="${Math.round(R.v0)}" data-v2="${Math.round(R.v2)}">
    <div class="hd-xk">${kx("Acumulado " + R.y, M(R.v1), per)}${kx("Mismo período " + (R.y - 1), M(R.v0), R.n2 ? R.y - 2 + ": " + M(R.v2) : per)}${kx("Variación sobre " + (R.y - 1), `<span class="${clsP(d)}">${sg(d)}</span>`, d == null ? "" : (R.v1 - R.v0 >= 0 ? "+" : "−") + M(Math.abs(R.v1 - R.v0)))}</div>
    <div class="hd-xf"><div class="hd-xr" style="grid-template-columns:3rem minmax(0,1fr) 5rem"><span class="hd-nm">${R.y}</span><div class="hd-tr" style="--c:var(--t)"><i style="width:${R.v1 / mx * 100}%"></i></div><span class="hd-v">${mm(R.v1)}</span></div>
    <div class="hd-xr" style="grid-template-columns:3rem minmax(0,1fr) 5rem"><span class="hd-nm">${R.y - 1}</span><div class="hd-tr" style="--c:var(--fl)"><i style="width:${R.v0 / mx * 100}%"></i></div><span class="hd-v">${mm(R.v0)}</span></div>${R.n2 ? `
    <div class="hd-xr" style="grid-template-columns:3rem minmax(0,1fr) 5rem"><span class="hd-nm">${R.y - 2}</span><div class="hd-tr" style="--c:${C2A}"><i style="width:${R.v2 / mx * 100}%"></i></div><span class="hd-v">${mm(R.v2)}</span></div>` : ""}</div>
    <p>Venta neta acumulada ${per} ${R.y} contra el mismo período de ${R.y - 1}${R.n2 ? " y " + (R.y - 2) : ""} (mismos días), sin IVA, con los filtros del panel.</p>${link}</div>`);
  const l = $("hd-xLnk"); if (l) l.onclick = irComparativo;
}
/* «última»: días desde la última compra (venta positiva) de la comuna, de los vendedores elegidos, hasta el CORTE del mes elegido; nunca posterior a él. Con varios meses: hasta el corte del
   último elegido, mirando desde 3 meses antes del primero (incluye los meses intermedios). «cli.» = clientes con compra en ese mismo tramo. */
function sinCompra(A) {
  const bd = $("hd-bSin"), P = PR, cart = {}; P.ci.forEach(c => { if (c.gk[0] === "c") cart[c.gk] = (cart[c.gk] || 0) + 0; });
  const refD = new Date(A.y, A.m - 1, A.cut) / 864e5, nCli = {};
  Object.keys(A.last).forEach(ci => { const c = P.ci[+ci]; if (c.gk[0] === "c") nCli[c.gk] = (nCli[c.gk] || 0) + 1; });
  const L = A.loc.filter(g => g.v <= 0 && g.hab > 0).map(g => { let last = 0; Object.keys(A.last).forEach(ci => { if (P.ci[+ci].gk === g.gk && A.last[ci] > last) last = A.last[ci]; });
    const ym = Math.floor(last / 100), d = last % 100; return { gk: g.gk, n: g.lb, cli: Object.keys(A.last).filter(ci => P.ci[+ci].gk === g.gk).length, hab: g.hab, days: last ? Math.round(refD - new Date(Math.floor(ym / 100), ym % 100 - 1, d) / 864e5) : null }; }).sort((a, b) => b.hab - a.hab);
  A.sinK = new Set(L.map(x => x.gk)); const n = fitN(bd, 1.45, 1.3);
  setH(bd, `<div class="hd-row hd-sc hd-hint" style="cursor:default;padding:0 .25rem;height:1.2rem"><span>comuna</span><span style="text-align:right">cli.</span><span style="text-align:right">habitual</span><span style="text-align:right">última</span></div>` +
    (L.slice(0, n).map(x => `<div class="hd-row hd-sc ${ST.c === x.gk ? "sel" : ""}" data-gk="${x.gk}" data-hl="1"><span class="hd-nm">${esc(x.n)}</span><span class="hd-v">${x.cli}</span><span class="hd-v">${mm(x.hab)}</span><span class="hd-d ${x.days != null && x.days > 45 ? "dn" : "fl"}">${x.days == null ? "> 3 meses" : "hace " + x.days + " d"}</span></div>`).join("") || `<div class="hd-hint">Todas las comunas con ventas habituales compraron este mes.</div>`));
}
/* teléfono: la línea de cuadratura también va en la barra inferior del mapa a pantalla completa */
function espejoCu() { const a = $("hd-cuadra"), b = $("hd-cuM"); if (a && b) b.textContent = a.textContent; }
function overlays(A) {
  if (A.scope === "tienda") { const T = A.tien, pv = T.pv ? pct(T.v, T.pv) : null;
    setH($("hd-ovL"), `<h5>Tienda Hellywoof</h5><div class="hd-row" style="cursor:default"><span class="hd-nm">${A.multi ? "Venta neta de " + mesesTxt() : "Venta neta del mes"}</span><span class="hd-v">${mm(T.v)} MM</span></div>${A.sinS ? "" : `<div class="hd-row" style="cursor:default"><span class="hd-nm">${A.multi ? "vs " + anioAnt() : "Mismo período anterior"}</span><span class="hd-d ${pv == null ? "nd" : clsP(pv)}">${pv == null ? "–" : sg(pv)}</span></div>`}<div class="hd-hint" style="margin-top:.3rem">La tienda vende con boleta: no tiene comuna de cliente. Se muestra en Curicó.</div>`);
    setH($("hd-ovR"), `<div class="hd-hint" id="hd-cuadra">${A.cuadra.dif === 0 ? "Cuadra: punto de la tienda = venta " + (A.multi ? "de los meses" : "del mes") + " ✓" : "¡No cuadra: dif. " + CLP(A.cuadra.dif) + "!"}</div>`);
    $("hd-ovL").hidden = false; espejoCu(); ajustaOv(); return; }
  const gr = A.loc.filter(g => g.v >= UMBRAL_MIN && g.pv >= UMBRAL_MIN).map(g => ({ gk: g.gk, n: g.lb, p: pct(g.v, g.pv) }));
  const row = (l, c) => l.map(x => `<div class="hd-row ${ST.c === x.gk ? "sel" : ""}" data-gk="${x.gk}"><span class="hd-nm">${esc(x.n)}</span><span class="hd-d ${c}">${sg(x.p)}</span></div>`).join("") || `<div class="hd-hint">–</div>`;
  $("hd-ovL").hidden = !!A.sinD;
  setH($("hd-ovL"), A.sinD ? "" : `<h5>▲ Crecen más</h5>${row(gr.slice().sort((a, b) => b.p - a.p).filter(x => x.p >= UMBRAL_PCT).slice(0, 4), "up")}<h5 style="margin-top:.45rem">▼ Caen más</h5>${row(gr.slice().sort((a, b) => a.p - b.p).filter(x => x.p <= -UMBRAL_PCT).slice(0, 3), "dn")}<div class="hd-hint" style="margin-top:.3rem">Solo comunas con venta ≥ ${CLP(UMBRAL_MIN)} en ambos períodos.</div>`);
  const rv = REG.slice(0, NREG).map((n, g) => ({ n, v: A.loc.filter(x => COM[+x.gk.slice(1)].g === g).reduce((a, x) => a + x.v, 0) })), rt = rv.reduce((a, x) => a + Math.max(x.v, 0), 0) || 1, rx = Math.max(1, ...rv.map(x => x.v));
  const su = A.unl.filter(g => g.v !== 0);
  setH($("hd-ovR"), `<h5>Venta por región</h5>` + rv.map(x => `<div class="hd-row hd-rr"><span class="hd-nm">${esc(x.n)}</span><div class="hd-tr"><i style="width:${Math.max(0, x.v) / rx * 100}%"></i></div><span class="hd-v">${N(Math.max(0, x.v) / rt * 100, 0)}%</span></div>`).join("") +
    `<h5 style="margin-top:.45rem">Comunas sin ubicar</h5>` + (su.length ? su.slice(0, 3).map(g => `<div class="hd-row hd-su" data-sin="1"><span class="hd-nm">${esc(g.lb)}${g.fuera ? " ·fuera" : ""}</span><span class="hd-v">${mm(g.v)}</span></div>`).join("") + `<div class="hd-row hd-su" data-sin="1"><span class="hd-hint">${su.length} en total · ver todas</span><span></span></div>` : `<div class="hd-hint">Todas las comunas con venta están ubicadas ✓</div>`) +
    `<div class="hd-hint" id="hd-cuadra" style="margin-top:.25rem">${A.cuadra.dif === 0 ? (A.scope === "total" && A.tien.v > 0 ? "Cuadra: círculos + sin ubicar + tienda" : "Cuadra: círculos + sin ubicar") + " = venta " + (A.multi ? "de los meses" : "del mes") + " ✓" : "¡No cuadra: dif. " + CLP(A.cuadra.dif) + "!"}</div>`);
  espejoCu(); ajustaOv();
}
function modalSin() {
  const A = LAST, root_ = root(); if (!A || !root_) return; const m = document.createElement("div"); m.className = "hd-modal"; m.id = "hd-modal";
  const L = A.unl.filter(g => g.v !== 0 || g.hab > 0);
  m.innerHTML = U(`<div><h4>Comunas sin ubicar en el mapa</h4><p class="hd-hint" style="margin:0 0 .5rem">La venta de estos clientes no se pierde: está en los totales y aquí se detalla. Círculos del mapa ${CLP(A.circ)} + sin ubicar ${CLP(A.sin)} = ${CLP(A.circ + A.sin)} (venta ${A.multi ? "de " + mesesTxt() : "del mes"}${ST.vs.length > 1 ? " de los vendedores" : ST.v >= 0 ? " del vendedor" : ""} ${CLP(A.totV)}).</p>
   <table><tr><th>Comuna (como viene en los datos)</th><th>Clientes</th><th>${A.multi ? "Venta" : "Venta del mes"}</th><th>Motivo</th></tr>${L.map(g => { const n = Object.keys(g.sum).length; return `<tr><td>${esc(g.lb)}</td><td>${n}</td><td>${CLP(g.v)}</td><td>${g.fuera ? "fuera de la zona del mapa" : "no está en la tabla de comunas"}</td></tr>`; }).join("") || `<tr><td colspan="4">Ninguna: todas las comunas están ubicadas.</td></tr>`}</table>
   <p style="text-align:right;margin:.6rem 0 0"><button class="hd-btn" id="hd-modalX" type="button">Cerrar</button></p></div>`);
  root_.appendChild(m); m.onclick = e => { if (e.target === m || e.target.id === "hd-modalX") m.remove(); };
}
/* ================= mapa ================= */
const PX = lon => (lon + 75.5) * 80.9, PY = lat => (-32 - lat) * 100;
const COAST = [[-71.35, -29.9], [-71.5, -31], [-71.6, -32.0], [-71.45, -32.55], [-71.62, -33.03], [-71.62, -33.6], [-71.84, -33.95], [-72.0, -34.39], [-72.18, -34.95], [-72.41, -35.33], [-72.53, -35.73], [-72.57, -35.83], [-72.8, -36.13], [-72.93, -36.55], [-73.1, -36.72], [-73.1, -36.85], [-73.15, -37.03], [-73.55, -37.12], [-73.35, -37.3], [-73.65, -37.61], [-73.55, -37.9], [-73.5, -38.33], [-73.4, -38.78], [-73.23, -39.22], [-73.2, -39.9], [-73.5, -41.0], [-73.8, -42.0], [-73.9, -43.2], [-73.85, -43.6]];
const BORD = [[-70.1, -29.9], [-70.0, -32.0], [-70.05, -32.8], [-70.05, -33.3], [-70.0, -34.0], [-70.1, -34.5], [-70.4, -35.0], [-70.4, -35.5], [-70.5, -36.0], [-71.0, -36.5], [-71.0, -37.0], [-71.2, -37.5], [-71.4, -38.0], [-71.2, -38.5], [-71.3, -39.0], [-71.5, -39.5], [-71.7, -40.0], [-71.8, -42.0], [-72.1, -43.2], [-72.2, -43.6]];
const BND = [[[-76, -31.9], [-69, -31.9]], [[-76, -33.9], [-69, -33.9]], [[-76, -34.85], [-72, -34.85], [-71, -34.8], [-69, -34.75]], [[-76, -36.0], [-72.6, -36.0], [-71.8, -36.2], [-69, -36.2]], [[-76, -36.5], [-73, -36.5], [-72.4, -36.85], [-71.6, -37.05], [-69, -36.9]], [[-76, -38.5], [-73.5, -38.5], [-73, -38.0], [-72.5, -37.8], [-71.7, -37.7], [-69, -37.7]], [[-76, -39.5], [-69, -39.5]], [[-76, -40.25], [-69, -40.25]], [[-76, -43.7], [-69, -43.7]]];
const RMP = [[-71.72, -33.85], [-71.72, -33.63], [-71.5, -33.28], [-71.1, -33.05], [-70.5, -32.95], [-70.05, -33.1], [-70.0, -34.15], [-70.4, -34.0], [-70.9, -33.95], [-71.3, -33.9]];
const REGLAB = [["VALPARAÍSO", -71.0, -32.45], ["METROPOLITANA", -70.55, -33.15], ["O'HIGGINS", -70.75, -34.5], ["MAULE", -71.1, -35.55], ["ÑUBLE", -71.7, -36.65], ["BIOBÍO", -72.0, -37.25], ["LA ARAUCANÍA", -72.0, -38.95], ["LOS RÍOS", -72.2, -39.9], ["LOS LAGOS", -72.6, -41.5]];
const VIEWS = { full: ["Zona completa", -72.3, -36.0, 8.3], valrm: ["Valparaíso–RM", -71.3, -33.45, 2.3], ohm: ["O'Higgins–Maule", -71.6, -35.15, 2.9], nb: ["Ñuble–Biobío", -72.3, -37.1, 2.7], ar: ["Araucanía", -72.3, -38.55, 2.7], sur: ["Los Ríos–Los Lagos", -72.6, -41.3, 3.4] };
let VW = { cx: PX(-72.3), cy: PY(-36), h: 830 }, TWEEN = 0;
const poly = a => a.map((p, i) => (i ? "L" : "M") + PX(p[0]).toFixed(1) + " " + PY(p[1]).toFixed(1)).join(" ");
const LAND = poly(COAST) + poly(BORD.slice().reverse()).replace(/^M/, "L") + "Z", ARG = poly(BORD) + `L${PX(-60)} ${PY(-43.7)} L${PX(-60)} ${PY(-29.9)}Z`;
const BASEC = COM.find(c => c.k === "curico");
function drawMap(anim) {
  const box = $("hd-mapbox"); if (!box) return; const cw = box.clientWidth, ch = box.clientHeight, A = LAST; if (!cw || !A) return;
  const sc = ch / VW.h, vw = cw / sc, vis = { x: VW.cx - vw / 2, y: VW.cy - VW.h / 2, w: vw, h: VW.h }, u = 1 / sc, reduce = RM();
  const prev = MOB() && !mapaFull(), rmax = prev ? 7 : MOB() ? Math.max(11, Math.min(22, ch * .028)) : Math.max(16, Math.min(34, ch * .036)), vmax = Math.max(1, ...A.loc.map(g => g.v), A.tien.v); A.rmax = rmax; A.vmax = vmax; const rp = v => v > 0 ? 4 + (rmax - 4) * Math.sqrt(v / vmax) : 0; A.rp = rp;
  let s = `<defs><clipPath id="hd-cl"><path d="${LAND}"/></clipPath></defs><path class="arg" d="${ARG}"/><g clip-path="url(#hd-cl)">`;
  for (let i = 0; i < BND.length - 1; i++) { const up = BND[i], lo = BND[i + 1].slice().reverse(); s += `<path class="rg${i % 2}" d="${poly(up)}${poly(lo).replace(/^M/, "L")}Z"/>`; }
  s += `<path d="${poly(RMP)}Z" style="fill:var(--land);fill-opacity:.55;stroke:var(--rg);stroke-dasharray:${3 * u} ${4 * u};stroke-width:${u}"/>`;
  for (let i = 1; i < BND.length - 1; i++) s += `<path class="rgl" style="stroke-width:${u};stroke-dasharray:${3 * u} ${4 * u}" d="${poly(BND[i])}"/>`;
  s += `</g><path class="lnd" style="fill:none;stroke-width:${1.2 * u}" d="${LAND}"/>`;
  for (let la = -33; la >= -43; la--) s += `<line class="grat" style="stroke-width:${u}" x1="${vis.x}" x2="${vis.x + vis.w}" y1="${PY(la)}" y2="${PY(la)}"/><text class="gt" font-size="${9.5 * u}" x="${vis.x + 6 * u}" y="${PY(la) - 3 * u}">${-la}°S</text>`;
  REGLAB.forEach(r => s += `<text class="rt" font-size="${10 * u}" text-anchor="middle" x="${PX(r[1])}" y="${PY(r[2])}">${r[0]}</text>`);
  s += `<text class="rt" font-size="${12 * u}" text-anchor="middle" x="${PX(-74.6)}" y="${PY(-35.0)}" transform="rotate(-90 ${PX(-74.6)} ${PY(-35.0)})">OCÉANO PACÍFICO</text><text class="rt" font-size="${12 * u}" text-anchor="middle" x="${PX(-69.2)}" y="${PY(-36.0)}" transform="rotate(90 ${PX(-69.2)} ${PY(-36.0)})">ARGENTINA</text>`;
  const bx = PX(BASEC.lon), by = PY(BASEC.lat);
  const items = A.loc.map(g => { const c = COM[+g.gk.slice(1)]; return { gk: g.gk, c, x: PX(c.lon), y: PY(c.lat), v: g.v, r: rp(g.v) * u, k: clsCom(g), p: pct(g.v, g.pv), g }; });
  const fl = items.filter(x => x.v > 0 && x.c !== BASEC).sort((a, b) => b.v - a.v).slice(0, 16);
  fl.forEach(x => { const mx = (bx + x.x) / 2 - (x.y - by) * .18, my = (by + x.y) / 2 + (x.x - bx) * .18, q = Math.sqrt(x.v / vmax); s += `<path class="flow" style="stroke-width:${(1 + 2.2 * q) * u};stroke-dasharray:${2 * u} ${7 * u};opacity:${.18 + .5 * q}" d="M${bx} ${by} Q${mx} ${my} ${x.x} ${x.y}"/>`; });
  items.filter(i => i.v <= 0 && A.sinK && A.sinK.has(i.gk)).forEach(i => s += `<circle class="nos ${ST.hl === i.gk ? "hl" : ""}" data-gk="${i.gk}" cx="${i.x}" cy="${i.y}" r="${6 * u}" style="stroke-width:${1.4 * u};stroke-dasharray:${2 * u} ${3 * u}"/>`);
  const pos = items.filter(i => i.v > 0).sort((a, b) => b.v - a.v);
  pos.forEach((i, n) => { const cl = `${i.k}-c ${ST.c === i.gk ? "selc" : ST.c != null ? "dim" : ""}`;
    if (i.k === "up" && i.p != null && i.p >= 15 && n < 14 && !reduce) s += `<circle class="pulse" cx="${i.x}" cy="${i.y}" r="${i.r}" style="stroke-width:${1.5 * u}"/>`;
    s += `<g class="cc ${cl}" data-gk="${i.gk}"><g class="${anim && !reduce ? "pop" : ""}" style="${anim && !reduce ? `animation-delay:${n * 14}ms` : ""}"><circle class="b" cx="${i.x}" cy="${i.y}" r="${i.r}" style="stroke-width:${(ST.c === i.gk ? 2.5 : 1.5) * u}"/><circle class="core" cx="${i.x}" cy="${i.y}" r="${Math.max(1.6 * u, i.r * .12)}"/></g></g>`; });
  if (A.tien.v > 0) { const rT = rp(A.tien.v) * u, tx = bx + (rmax * .9 + 4) * u, ty = by + (rmax * .9 + 4) * u, c = clsCom({ v: A.tien.v, pv: A.tien.pv });
    s += `<g class="tpt ${ST.c != null ? "dim" : ""}" data-tienda="1"><rect x="${tx - rT}" y="${ty - rT}" width="${rT * 2}" height="${rT * 2}" rx="${rT * .28}" style="fill:#F0A818;fill-opacity:.28;stroke:#F0A818;stroke-width:${1.8 * u}"/><rect x="${tx - Math.max(1.6 * u, rT * .12)}" y="${ty - Math.max(1.6 * u, rT * .12)}" width="${Math.max(3.2 * u, rT * .24)}" height="${Math.max(3.2 * u, rT * .24)}" style="fill:#F0A818"/>
      <text class="lb" font-size="${11 * u}" x="${tx + rT + 4 * u}" y="${ty + 3.5 * u}" style="stroke-width:${3 * u}px">Tienda · Curicó</text></g>`; }
  s += `<path class="base" style="stroke-width:${1.5 * u}" d="M${bx} ${by - 6 * u} l${6 * u} ${6 * u} l${-6 * u} ${6 * u} l${-6 * u} ${-6 * u}Z"/>`;
  const taken = [], P = p => [(p.x - vis.x) * sc, (p.y - vis.y) * sc]; let ls = "";
  const nLab = prev ? 0 : Math.min(90, Math.round((MOB() ? 11 : 15) + (HFULL / VW.h - 1) * 7));   /* más etiquetas al acercar; solo las que caen dentro de la pantalla y sin encimarse */
  pos.forEach(i => { const [px, py] = P(i); if (px < -20 || px > cw + 20 || py < -20 || py > ch + 20) return; if (taken.length >= nLab && ST.c !== i.gk) return; const r = i.r * sc, tw = i.c.n.length * 6.1 + 4, th = 12;
    for (const side of [1, -1]) { const x0 = side > 0 ? px + r + 4 : px - r - 4 - tw, bb = [x0, py - th / 2, x0 + tw, py + th / 2];
      if (!taken.some(t => bb[0] < t[2] && bb[2] > t[0] && bb[1] < t[3] && bb[3] > t[1])) { taken.push(bb); ls += `<text class="lb" font-size="${11 * u}" x="${i.x + side * (i.r + 4 * u)}" y="${i.y + 3.5 * u}" text-anchor="${side > 0 ? "start" : "end"}" style="stroke-width:${3 * u}px">${i.c === BASEC ? "◆ " : ""}${esc(i.c.n)}</text>`; break; } } });
  const svg = $("hd-map"); svg.setAttribute("viewBox", `${vis.x} ${vis.y} ${vis.w} ${vis.h}`); svg.innerHTML = s + ls;
}
function legend(A) {
  setH($("hd-lgd"), (A.sinD ? "" : `<div style="font-weight:700;color:var(--tx)">${!A.cmpOk ? "Sin comparación: falta venta de " + anioAnt() : "Variación vs " + (A.multi ? anioAnt() : "mismo período anterior")}</div><div style="color:var(--up)"><i></i><span style="color:var(--mut)">Sube ≥ +${UMBRAL_PCT} %</span></div><div style="color:var(--fl)"><i></i><span style="color:var(--mut)">Plano (±${UMBRAL_PCT} %)</span></div><div style="color:var(--dn)"><i></i><span style="color:var(--mut)">Baja ≤ −${UMBRAL_PCT} %</span></div><div style="color:var(--nd)"><i></i><span style="color:var(--mut)">Venta baja (&lt; ${CLP(UMBRAL_MIN)}): sin tendencia</span></div>`) + `<div><i class="ring"></i>Sin compra ${A.multi ? "en esos meses" : "este mes"}</div><div style="color:var(--tx)">◆ Base Curicó · líneas = flujo de despacho</div>${A.scope === "total" ? `<div style="color:var(--tx)"><b style="color:#F0A818">■</b> Tienda (punto aparte en Curicó) · <b>Total = distribuidora + tienda</b></div>` : A.scope === "tienda" ? `<div style="color:var(--tx)"><b style="color:#F0A818">■</b> Tienda Hellywoof (Curicó)</div>` : ""}`);
  const rm = A.rmax || 30, v = [A.vmax, A.vmax / 4, A.vmax / 16], w = rm * 2 + 70;
  $("hd-szl").innerHTML = `<div style="font-weight:700;color:var(--tx);margin-bottom:.15em">Venta neta</div><svg width="${w}" height="${rm * 2 + 12}"><g transform="translate(0 8)">${v.map(x => { const r = A.rp(x); return `<circle cx="${rm + 2}" cy="${rm * 2 + 2 - r}" r="${r}" fill="none" stroke="var(--mut)"/><line x1="${rm + 2}" x2="${rm * 2 + 10}" y1="${rm * 2 + 2 - 2 * r}" y2="${rm * 2 + 2 - 2 * r}" stroke="var(--dim)" stroke-dasharray="2 2"/><text x="${rm * 2 + 13}" y="${rm * 2 + 2 - 2 * r + 3}" font-size="9.5" fill="var(--mut)">${N(x / 1e6, 1)} MM</text>`; }).join("")}</g></svg>`;
}
/* el cuadro va SIEMPRE entero dentro del mapa (se mide su tamaño real) y al lado de la comuna, sin taparla: derecha, izquierda, abajo o arriba según quepa */
function muestraSel(l) { const f = l && l.querySelector(".sel"); if (!f) return; const r = f.getBoundingClientRect(), c = l.getBoundingClientRect(); if (r.top < c.top || r.bottom > c.bottom) l.scrollTop += r.top - c.top - (c.height - r.height) / 2; }
function ubicaTip(t, e) {
  const box = $("hd-mapbox"), b = box.getBoundingClientRect(), W = box.clientWidth, H = box.clientHeight, m = 6, s = 8;
  t.style.left = "0px"; t.style.top = "0px"; t.style.maxWidth = (W - 2 * m) + "px"; t.classList.add("on");
  const w = t.offsetWidth, h = t.offsetHeight, px = e.clientX - b.left, py = e.clientY - b.top;
  const g = e.target && e.target.closest && e.target.closest(".cc,.nos,.tpt"), o = g && (g.querySelector("circle,rect") || g).getBoundingClientRect();
  const a = o && o.width < W / 3 && o.height < H / 3 ? { l: o.left - b.left, r: o.right - b.left, t: o.top - b.top, b: o.bottom - b.top } : { l: px - 10, r: px + 10, t: py - 10, b: py + 10 };
  const cx = v => Math.max(m, Math.min(v, W - w - m)), cy = v => Math.max(m, Math.min(v, H - h - m));
  const op = [[a.r + s, cy(py - h / 2)], [a.l - s - w, cy(py - h / 2)], [cx(px - w / 2), a.b + s], [cx(px - w / 2), a.t - s - h]];
  const c = op.find(([x, y]) => x >= m && y >= m && x + w <= W - m && y + h <= H - m) || [cx(px < W / 2 ? a.r + s : a.l - s - w), cy(py < H / 2 ? a.b + s : a.t - s - h)];
  t.style.left = c[0] + "px"; t.style.top = c[1] + "px";
}
function tipTienda(e) {
  const A = LAST, T = A.tien, tot = A.sc.v || 1, t = $("hd-tip"), pv = T.pv ? pct(T.v, T.pv) : null, mg = A.sc.vT ? (1 - A.sc.costT / A.sc.vT) * 100 : 0;
  t.innerHTML = `<h4>Tienda Hellywoof<small>Curicó · boleta, sin comuna de cliente</small></h4><table><tr><td>Venta neta</td><td>${CLP(T.v)}</td></tr><tr><td>Parte del total</td><td>${N(T.v / tot * 100, 1)} %</td></tr><tr><td>Margen</td><td>${N(mg, 1)} %</td></tr>${A.sinS ? "" : `<tr><td>${A.multi ? "vs " + anioAnt() : "Mismo período del mes anterior"}</td><td>${pv == null ? "sin base" : sg(pv)}</td></tr>`}</table>`;
  ubicaTip(t, e);
}
function tip(gk, e) {
  const A = LAST, g = A.G[gk]; if (!g) return; const p = pct(g.v, g.pv), c = clsCom(g), cl = Object.values(g.sum).filter(v => v > 0).length;
  const vs = Object.entries(g.sv).sort((a, b) => b[1] - a[1])[0], vn = vs && vs[1] > 0 ? PR.V[+vs[0]] : "—", reg = gk[0] === "c" ? REG[COM[+gk.slice(1)].g] : "sin ubicar";
  const t = $("hd-tip"); t.innerHTML = `<h4>${esc(g.lb)}<small>${esc(reg)}</small></h4><table><tr><td>Venta neta</td><td>${CLP(g.v)}</td></tr><tr><td>Clientes con compra</td><td>${cl}</td></tr>${A.sinD ? "" : `<tr><td>Variación vs ${A.multi ? anioAnt() : "1–" + A.cut + " " + MESN[A.pm % 100 - 1]}</td><td class="${c}">${!A.cmpOk ? "sin comparación" : c === "nd" ? "venta baja (< " + CLP(UMBRAL_MIN) + ")" : sg(p)}</td></tr>`}<tr><td>Vendedor principal</td><td>${esc(vn)}</td></tr></table>`;
  ubicaTip(t, e);
}
/* ================= exportar a PDF (solo PDF o Excel, regla del proyecto): vista actual (filtros y tema), horizontal, una hoja ================= */
function pdfDeCanvas(cv) { /* mismo método que la Inteligencia de negocio de Gerencia: imagen JPEG dentro de un PDF mínimo (sin librerías) */
  const jpg = atob(cv.toDataURL("image/jpeg", 0.92).split(",")[1]), w = cv.width, h = cv.height, pw = Math.round(w * 0.375), ph = Math.round(h * 0.375), img = new Uint8Array(jpg.length);
  for (let i = 0; i < jpg.length; i++) img[i] = jpg.charCodeAt(i);
  const te = new TextEncoder(), P = [], off = []; let n = 0; const add = b => { const u = typeof b === "string" ? te.encode(b) : b; P.push(u); n += u.length; }, cont = "q " + pw + " 0 0 " + ph + " 0 0 cm /Im0 Do Q";
  add("%PDF-1.4\n"); const obj = (i, t) => { off[i] = n; add(i + " 0 obj\n" + t + "\nendobj\n"); };
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>"); obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pw + " " + ph + "] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
  off[4] = n; add("4 0 obj\n<< /Type /XObject /Subtype /Image /Width " + w + " /Height " + h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + img.length + " >>\nstream\n"); add(img); add("\nendstream\nendobj\n");
  obj(5, "<< /Length " + cont.length + " >>\nstream\n" + cont + "\nendstream"); const x = n; add("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i++) add(String(off[i]).padStart(10, "0") + " 00000 n \n"); add("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + x + "\n%%EOF");
  const out = new Uint8Array(n); let o = 0; P.forEach(u => { out.set(u, o); o += u.length; }); return out; }
const hoyCl = () => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
async function pdfVista() {
  const R = root(); if (!R) throw new Error("panel cerrado"); const mob = MOB(), ap = R.querySelector(".hd-app"), w = R.clientWidth, h = mob && ap ? Math.max(R.clientHeight, ap.scrollHeight) : R.clientHeight, S = 2;
  const clon = R.cloneNode(true); clon.querySelectorAll("#hd-tip,#hd-modal,#hd-zc,#hd-mapOpen,#hd-mapX,.hd-mbar").forEach(e => e.remove()); { const bp = clon.querySelector("#hd-btnPdf"); if (bp) bp.textContent = "PDF"; }
  const copia = (a, b) => { if (a.nodeType !== 1) return; const cs = getComputedStyle(a); let t = cs.cssText; if (!t) { const o = []; for (let i = 0; i < cs.length; i++) o.push(cs[i] + ":" + cs.getPropertyValue(cs[i])); t = o.join(";"); }
    b.setAttribute("style", t + ";animation:none!important;transition:none!important"); b.removeAttribute("class") ; for (let i = 0; i < a.children.length; i++) if (b.children[i]) copia(a.children[i], b.children[i]); };
  copia(R, clon); if (mob) { const ca = clon.querySelector(".hd-app"); if (ca) ca.setAttribute("style", ca.getAttribute("style") + ";height:" + h + "px!important;overflow:visible!important"); }
  clon.setAttribute("style", clon.getAttribute("style") + ";position:absolute!important;left:0;top:0;width:" + w + "px;height:" + h + "px;inset:auto!important"); clon.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${new XMLSerializer().serializeToString(clon)}</foreignObject></svg>`;
  const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error("no se pudo dibujar la vista")); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); });
  const cv = document.createElement("canvas"); cv.width = w * S; cv.height = h * S; const cx = cv.getContext("2d"); cx.fillStyle = getComputedStyle(R).getPropertyValue("--bg").trim() || "#04141E"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
  hwfDash._ult = cv; return { bytes: pdfDeCanvas(cv), nombre: "Panel_grafico_" + hoyCl() + ".pdf", w: cv.width, h: cv.height };
}
async function bajarPdf() { const b = $("hd-btnPdf"); if (!b || b.disabled) return; const t0 = b.textContent; b.disabled = true; b.textContent = "Generando…";
  try { const r = await pdfVista(), u = URL.createObjectURL(new Blob([r.bytes], { type: "application/pdf" })), a = document.createElement("a"); a.href = u; a.download = r.nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  catch (e) { try { toast("No se pudo generar el PDF: " + (e && e.message || e)); } catch (x) { alert("No se pudo generar el PDF."); } }
  b.disabled = false; b.textContent = t0; }
/* ================= apertura, eventos ================= */
let RZ = null, CLK = 0, KEY = null;
function setC(gk) { ST.c = ST.c === gk ? null : gk; render(false); }
/* ================= tarjetas: desplazamiento interno y vista ampliada (19-12-2026) =================
   (1) Las tarjetas con listas (Ranking, Vendedores, Proveedores, Cobranza, Comunas sin compra, «Más indicadores») se desplazan DENTRO de la tarjeta (rueda y arrastre táctil); una sombra suave en el borde avisa que hay más (clases hd-sa / hd-sb).
       Escritorio: el gesto se queda en la tarjeta; teléfono: al llegar al borde el gesto sigue con la página (overscroll-behavior:auto).
   (2) Doble clic (escritorio) / doble toque (teléfono) sobre una tarjeta (menos el mapa, que conserva su zoom) la pasa a una ventana ampliada con TODO su contenido: se MUEVE la tarjeta real (no una copia), así sigue viva
       (filtros, botones y gráficos, que se redibujan al tamaño nuevo) y un marcador deja su lugar. Cierra con Esc, clic fuera, ✕ o doble clic/toque de nuevo; role="dialog", aria-modal, foco al abrir y de vuelta al cerrar, Tab dentro.
       Los controles (botones, selectores, enlaces, interruptores) no abren la vista. Mismos datos y alcance: ninguna cuenta nueva. */
const TARJ_SEL = ".hd-pn[data-k]:not([data-k=mapa])", CTRL = "button,a,select,input,textarea,label,summary,[role=button],.hd-seg,.hd-sm,.hd-xlink,.hd-ampx,.hd-ampb";
let AMP = null;   /* { card, ph, ov, prev, t0 } mientras hay una tarjeta ampliada */
function marcaSx(el) { if (!el) return; const sa = el.scrollTop > 2, sb = el.scrollTop + el.clientHeight < el.scrollHeight - 2; el.classList.toggle("hd-sa", sa); el.classList.toggle("hd-sb", sb); }
function marcaSxTodo() { const R = root(); if (!R) return; R.querySelectorAll(".hd-sx").forEach(marcaSx); }
function tituloTarjeta(card) { const h = card.querySelector("h3"); if (!h) return "Tarjeta"; const t = [...h.childNodes].filter(n => n.nodeType === 3 || (n.tagName === "SPAN" && !n.classList.contains("hd-sm"))).map(n => n.textContent).join(" ").trim(); return t || "Tarjeta"; }
/* Botón visible «⤢» en la cabecera de cada tarjeta ampliable (descubrible en el teléfono, donde no hay doble clic): abre la MISMA vista ampliada; abierta, la misma tecla dice «Cerrar» (convive con la ✕ de la ventana). */
function marcaBtnAmp() { const R = root(); if (!R) return; R.querySelectorAll(".hd-ampb").forEach(b => { const on = !!AMP && AMP.card === b.closest(TARJ_SEL); b.setAttribute("aria-label", on ? "Cerrar" : "Ampliar"); b.setAttribute("aria-expanded", String(on)); b.title = (on ? "Cerrar la vista ampliada" : "Ampliar") + " · " + tituloTarjeta(b.closest(TARJ_SEL)); }); }
function ponBtnAmp(R) { R.querySelectorAll(TARJ_SEL).forEach(c => { const h = c.querySelector("h3"); if (!h || h.querySelector(".hd-ampb")) return;
  const b = document.createElement("button"); b.type = "button"; b.className = "hd-ampb"; b.textContent = "⤢"; b.setAttribute("aria-haspopup", "dialog"); h.appendChild(b); }); marcaBtnAmp(); }
function ampliar(card) {
  const R = root(); if (!R || AMP || !card) return;
  const cs = getComputedStyle(card), rc = card.getBoundingClientRect(), ph = document.createElement("div");
  ph.className = "hd-ph"; ph.setAttribute("aria-hidden", "true"); ph.style.cssText = "flex:none;height:" + Math.round(rc.height) + "px;order:" + cs.order + ";grid-column:" + cs.gridColumn;
  card.parentNode.insertBefore(ph, card);
  const ov = document.createElement("div"); ov.id = "hd-ampl"; ov.className = "hd-ampl";
  const dg = document.createElement("div"); dg.className = "hd-ampd"; dg.setAttribute("role", "dialog"); dg.setAttribute("aria-modal", "true"); dg.setAttribute("aria-label", tituloTarjeta(card) + " · vista ampliada"); dg.tabIndex = -1;
  const x = document.createElement("button"); x.type = "button"; x.className = "hd-ampx"; x.textContent = "✕"; x.setAttribute("aria-label", "Cerrar la vista ampliada"); x.title = "Cerrar (Esc)";
  dg.appendChild(card); dg.appendChild(x); ov.appendChild(dg); R.appendChild(ov); R.classList.add("hd-amp-on");
  AMP = { card, ph, ov, prev: document.activeElement, t0: Date.now() };
  ov.addEventListener("wheel", e => { if (!e.target.closest(".hd-bd")) e.preventDefault(); }, { passive: false });   /* escritorio: la rueda fuera de la lista no mueve la pantalla de atrás */
  ov.addEventListener("keydown", e => { if (e.key !== "Tab") return; const f = [...dg.querySelectorAll("button,a[href],select,input,[tabindex]")].filter(n => n.tabIndex >= 0 && n.offsetParent !== null && !n.disabled);
    if (!f.length) { e.preventDefault(); dg.focus(); return; } const i = f.indexOf(document.activeElement);
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); } });
  try { dg.focus({ preventScroll: true }); } catch (e) {}
  setTimeout(() => { if (AMP && AMP.ov === ov && !dg.contains(document.activeElement)) try { dg.focus({ preventScroll: true }); } catch (e) {} }, 400);
  render(false); marcaSxTodo(); requestAnimationFrame(marcaSxTodo); marcaBtnAmp();
}
function cerrarAmpl() {
  if (!AMP) return; const { card, ph, ov, prev } = AMP; AMP = null; const R = root();
  if (ph.parentNode) ph.parentNode.replaceChild(card, ph); ov.remove(); if (R) R.classList.remove("hd-amp-on");
  if (R) { render(false); marcaSxTodo(); requestAnimationFrame(marcaSxTodo); marcaBtnAmp(); }
  const f = prev && prev !== document.body && document.contains(prev) ? prev : card; try { f.focus({ preventScroll: true }); } catch (e) {}
}
function enlazaTarjetas(R) {
  R.querySelectorAll(SX_SEL).forEach(el => { el.classList.add("hd-sx"); el.addEventListener("scroll", () => marcaSx(el), { passive: true }); });
  ponBtnAmp(R);
  R.querySelectorAll(TARJ_SEL).forEach(c => { c.tabIndex = 0; const h = c.querySelector("h3"); if (h) h.title = "Doble clic (o doble toque) para ampliar"; });
  const recien = () => AMP && Date.now() - AMP.t0 < 450;   /* el mismo doble clic/toque que abre no debe cerrar enseguida */
  let ult = 0;   /* última apertura/cierre por gesto: el doble clic llega por dos vías (clic con detail 2 y «dblclick») y el doble toque por pointerup; solo vale la primera (llegan con pocos ms de diferencia) */
  const accion = e => { if (Date.now() - ult < 300) return;
    if (AMP) { if (!recien() && e.target.closest(".hd-ampd") && !e.target.closest(CTRL)) { ult = Date.now(); cerrarAmpl(); } return; }
    const c = e.target.closest(TARJ_SEL); if (!c || !R.contains(c) || e.target.closest(CTRL)) return; ult = Date.now(); ampliar(c); };
  R.addEventListener("dblclick", accion);
  /* sobre una fila filtrable el primer clic redibuja la tarjeta y el navegador ya no manda «dblclick»: el segundo clic (detail 2) lo cubre */
  R.addEventListener("click", e => { if (e.detail === 2) accion(e); }, true);   /* en captura: el clic de la fila redibuja y dejaría el objetivo suelto */
  let t1 = null, d0 = null;
  R.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") d0 = [e.clientX, e.clientY]; });
  R.addEventListener("pointerup", e => { if (e.pointerType !== "mouse" && e.target.closest && e.target.closest(CTRL)) { t1 = null; d0 = null; return; } if (e.pointerType === "mouse" || !d0) return; const mov = Math.hypot(e.clientX - d0[0], e.clientY - d0[1]); d0 = null; if (mov > 10) { t1 = null; return; }
    const ahora = Date.now();
    if (t1 && ahora - t1.t < 380 && Math.hypot(e.clientX - t1.x, e.clientY - t1.y) < 28) { t1 = null; accion(e); } else t1 = { t: ahora, x: e.clientX, y: e.clientY }; });
  R.addEventListener("click", e => { const b = e.target.closest(".hd-ampb"); if (!b || !R.contains(b)) return; e.preventDefault(); e.stopPropagation();
    if (AMP) { if (!recien()) cerrarAmpl(); return; } const c = b.closest(TARJ_SEL); if (c) { ult = Date.now(); ampliar(c); try { b.focus({ preventScroll: true }); } catch (x) {} } });   /* en el botón un doble clic no cierra al instante: `recien` y `ult` lo cubren */
  R.addEventListener("click", e => { if (!AMP) return; if (e.target.closest(".hd-ampx")) return cerrarAmpl(); if (e.target.id === "hd-ampl" && !recien()) cerrarAmpl(); });
  R.addEventListener("keydown", e => { if (AMP || e.key !== "Enter" || !e.target.matches || !e.target.matches(TARJ_SEL)) return; e.preventDefault(); ampliar(e.target); });
}
function enlazar(R) {
  R.addEventListener("click", e => {
    if (MOB()) { if (!mapaFull() && e.target.closest(".hd-mp .hd-bd,#hd-mapOpen")) return mapaFull(true);
      if (e.target.closest("#hd-mapX")) return mapaFull(false);
      if (e.target.closest("#hd-lgBtn")) { const mp = e.target.closest(".hd-mp"), on = mp.classList.toggle("lg"); $("hd-lgBtn").setAttribute("aria-expanded", String(on)); return; }
      if (mapaFull() && !e.target.closest(".cc,.nos,.tpt")) $("hd-tip").classList.remove("on"); }
    const g = e.target.closest(".cc,.nos"); if (g) { setC(g.dataset.gk); if (MOB() && mapaFull()) { if (ST.c === g.dataset.gk) tip(g.dataset.gk, e); else $("hd-tip").classList.remove("on"); } return; }
    if (MOB() && mapaFull() && e.target.closest(".tpt")) return tipTienda(e);
    const r = e.target.closest(".hd-row[data-gk]"); if (r) return setC(r.dataset.gk);
    if (e.target.closest("[data-sin]")) return modalSin();
    const v = e.target.closest(".hd-row[data-v]"); if (v) { ST.v = ST.vs.length === 1 && ST.v === +v.dataset.v ? -1 : +v.dataset.v; render(true); } });
  $("hd-chipX").onclick = () => { ST.c = null; render(false); };
  $("hd-btnX").onclick = () => cerrar(); $("hd-btnPdf").onclick = () => bajarPdf();
  $("hd-map").addEventListener("mousemove", e => { const g = e.target.closest(".cc,.nos"); if (g) tip(g.dataset.gk, e); else if (e.target.closest(".tpt")) tipTienda(e); else $("hd-tip").classList.remove("on"); });
  $("hd-map").addEventListener("mouseleave", () => $("hd-tip").classList.remove("on"));
  R.addEventListener("mouseover", e => { const r = e.target.closest(".hd-row[data-hl]"), k = r ? r.dataset.gk : null; if (k !== ST.hl) { ST.hl = k; R.querySelectorAll(".nos").forEach(n => n.classList.toggle("hl", n.dataset.gk === k)); } });
  $("hd-segSc").onclick = e => { const b = e.target.closest("button"); if (!b || b.disabled) return; cambiaAlcance(b.dataset.sc); };
  { const so = $("hd-segMo"); if (so) so.onclick = e => { const b = e.target.closest("button"); if (!b) return; ST.mo = b.dataset.o === "m" ? "m" : "v"; render(false); }; }
  { const xs = $("hd-btnXs"); if (xs) xs.onclick = () => { const x = $("hd-extra"); if (x) x.scrollIntoView({ behavior: RM() ? "auto" : "smooth", block: "start" }); }; }
  $("hd-segMb").onclick = e => { const b = e.target.closest("button"); if (!b) return; ST.mb = b.dataset.m; [...$("hd-segMb").children].forEach(x => x.setAttribute("aria-pressed", x === b)); render(false); };
  enlazaMF(R);
  $("hd-zm").innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button type="button" data-z="${k}" aria-pressed="${k === ST.view}">${v[0]}</button>`).join("");
  $("hd-zm").onclick = e => { const b = e.target.closest("button"); if (!b) return; ST.view = b.dataset.z; marcaChip(); const v = VIEWS[ST.view]; animaA({ cx: PX(v[1]), cy: PY(v[2]), h: v[3] * 100 }); };
  $("hd-zc").onclick = e => { const b = e.target.closest("button"); if (!b) return; const bx = $("hd-mapbox"); if (b.dataset.zb === "reset") return irInicial(); zoomEn(b.dataset.zb === "in" ? 1.6 : 1 / 1.6, bx.clientWidth / 2, bx.clientHeight / 2, true); };
  enlazaMapa();
  $("hd-btnTema").onclick = () => { const t = R.dataset.theme === "dark" ? "light" : "dark"; R.dataset.theme = t; $("hd-btnTema").textContent = t === "dark" ? "Claro" : "Oscuro"; lsS("hwf-dash-tema", t); };
}
/* meses con venta según el alcance; al cambiar de alcance se conserva el mes si existe */
function mesesDe(sc) { return (sc === "tienda" ? PR.mesesT : sc === "total" ? PR.mesesA : PR.meses).slice(0, 18); }
function llenaMeses() { const ms = mesesDe(ST.sc), P = PR, q = ST.yms.filter(m => ms.includes(m)); ST.yms = q.length ? q : [ms.includes(P.corte.ym) ? P.corte.ym : ms[0]]; pintaMF(); }
/* ================= filtros MES y VENDEDOR: botón con lista de casillas (31-12-2026). La lista cuelga de #hwfd con posición fija: ni el encabezado ni la columna del teléfono la recortan. ================= */
let MF = null;   /* { tipo: "mes" | "vend", btn, pop } */
const vendOps = () => PR.V.map((n, i) => i).filter(i => i !== PR.tv && PR.V[i]);
const mesOpTxt = m => ymTxt(m) + (m === PR.corte.ym ? " (en curso)" : "");
function pintaMF() {
  const bm = $("hd-selMes"), bv = $("hd-selVend"); if (!bm || !bv || !PR) return;
  bm.firstElementChild.textContent = ST.yms.length === 1 ? mesOpTxt(ST.ym) : mesesCorto(ST.yms);
  bv.firstElementChild.textContent = !ST.vs.length ? "Todos los vendedores" : ST.vs.length === 1 ? PR.V[ST.v] : ST.vs.length + " vendedores";
  bm.title = ST.yms.map(ymTxt).join(", "); bv.title = ST.vs.length ? ST.vs.map(i => PR.V[i]).join(", ") : "Todos los vendedores";
  if (!MF) return;
  MF.pop.querySelectorAll("input").forEach(x => { const v = +x.value, on = MF.tipo === "mes" ? ST.yms.includes(v) : v < 0 ? !ST.vs.length : enV(v); x.checked = on; x.setAttribute("aria-disabled", String(MF.tipo === "mes" && on && ST.yms.length === 1)); });
}
function ubicaMF() {
  if (!MF) return; const p = MF.pop, r = MF.btn.getBoundingClientRect(), W = innerWidth, H = innerHeight, w = Math.min(Math.max(r.width, p.offsetWidth), W - 16);
  p.style.minWidth = Math.min(r.width, W - 16) + "px"; p.style.left = Math.max(8, Math.min(r.left, W - w - 8)) + "px";
  const abajo = H - r.bottom - 12, arriba = r.top - 12; p.style.maxHeight = ""; const alto = p.scrollHeight + 2;
  if (alto <= abajo || abajo >= arriba) { p.style.top = (r.bottom + 4) + "px"; p.style.bottom = "auto"; p.style.maxHeight = Math.max(120, abajo) + "px"; } else { p.style.top = "auto"; p.style.bottom = (H - r.top + 4) + "px"; p.style.maxHeight = arriba + "px"; }
}
function cierraMF(foco) { if (!MF) return; const { btn, pop } = MF; MF = null; pop.remove(); btn.setAttribute("aria-expanded", "false"); btn.removeAttribute("aria-controls"); if (foco) try { btn.focus({ preventScroll: true }); } catch (e) {} }
function marcaMF(x) {
  const v = +x.value;
  if (MF.tipo === "mes") { const s = x.checked ? ST.yms.concat(v) : ST.yms.filter(m => m !== v); if (!s.length) return pintaMF();   /* nunca cero meses */
    ST.yms = [...new Set(s)].sort((a, b) => a - b); ST.c = null; }
  else { ST.vs = v < 0 ? [] : x.checked ? [...new Set(ST.vs.concat(v))].sort((a, b) => a - b) : ST.vs.filter(i => i !== v); }
  render(true); ubicaMF();
}
/* «solo»: deja esa única opción y cierra la lista (cambiar de mes o vendedor con un toque) */
function soloMF(v) { if (!MF) return; if (MF.tipo === "mes") { ST.yms = [v]; ST.c = null; } else ST.vs = [v]; cierraMF(true); render(true); }
function abreMF(tipo, btn) {
  const R = root(); if (!R) return;
  cierraMF();
  const p = document.createElement("div"); p.id = "hd-mfp"; p.className = "hd-mfp"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", tipo === "mes" ? "Elegir meses" : "Elegir vendedores"); p.dataset.f = tipo;
  const op = (v, t) => `<div class="hd-mfr"><label class="hd-mfo"><input type="checkbox" value="${v}"><span>${esc(t)}</span></label>${v < 0 ? "" : `<button type="button" class="hd-mfs" data-solo="${v}" tabindex="-1" aria-label="Solo ${esc(t)}">solo</button>`}</div>`;
  p.innerHTML = tipo === "mes" ? mesesDe(ST.sc).map(m => op(m, mesOpTxt(m))).join("") : op(-1, "Todos los vendedores") + vendOps().map(i => op(i, PR.V[i])).join("");
  R.appendChild(p); MF = { tipo, btn, pop: p }; btn.setAttribute("aria-expanded", "true"); btn.setAttribute("aria-controls", "hd-mfp"); pintaMF(); ubicaMF();
  p.addEventListener("change", e => marcaMF(e.target));
  p.addEventListener("click", e => { const b = e.target.closest("[data-solo]"); if (b) soloMF(+b.dataset.solo); });
  p.addEventListener("keydown", e => { const f = [...p.querySelectorAll("input")], i = f.indexOf(document.activeElement), s = document.activeElement && document.activeElement.closest(".hd-mfs");
    if (e.key === "ArrowRight" && i >= 0) { const b = f[i].closest(".hd-mfr").querySelector(".hd-mfs"); if (b) { e.preventDefault(); b.focus(); } }   /* teclado: → va a «solo», ← vuelve */
    else if (s && e.key === "ArrowLeft") { e.preventDefault(); s.parentNode.querySelector("input").focus(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); f[(i + (e.key === "ArrowDown" ? 1 : -1) + f.length) % f.length].focus(); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); f[e.key === "Home" ? 0 : f.length - 1].focus(); }
    else if (e.key === "Enter" && i >= 0) { e.preventDefault(); f[i].click(); }
    else if (e.key === "Tab") { e.preventDefault(); cierraMF(true); } });
  const ini = p.querySelector("input:checked") || p.querySelector("input"); if (ini) try { ini.focus({ preventScroll: true }); ini.scrollIntoView({ block: "nearest" }); } catch (e) {}
}
function enlazaMF(R) {
  [["mes", $("hd-selMes")], ["vend", $("hd-selVend")]].forEach(([t, b]) => { b.onclick = () => { if (MF && MF.tipo === t) cierraMF(true); else abreMF(t, b); };
    b.onkeydown = e => { if (e.key === "ArrowDown" && !b.disabled) { e.preventDefault(); abreMF(t, b); } }; });
  R.addEventListener("pointerdown", e => { if (MF && !MF.pop.contains(e.target) && !MF.btn.contains(e.target)) cierraMF(false); }, true);
  R.addEventListener("scroll", e => { if (MF && !MF.pop.contains(e.target)) ubicaMF(); }, true);
}
function cambiaAlcance(sc) {
  if (MV() || !SCN[sc] || (sc !== "dist" && !PR.hayT)) return; ST.sc = sc;   /* modo ventas: alcance fijo «Distribuidora» */ cierraMF(); ST.c = null; ST.v = -1;
  [...$("hd-segSc").children].forEach(x => x.setAttribute("aria-pressed", x.dataset.sc === sc));
  $("hd-selVend").parentNode.style.display = sc === "tienda" ? "none" : "";   /* la tienda no tiene vendedores ni comunas */
  llenaMeses();
  const v = viewInicial(); ST.view = v.k; marcaChip(); VW = { cx: v.cx, cy: v.cy, h: v.h }; ajustaOv();
  ticker(); render(true);
}
/* teléfono: el mapa de la tarjeta se abre a pantalla completa (clase «full»); al cerrar vuelve a la vista inicial */
function mapaFull(on) {
  const mp = document.querySelector("#hwfd .hd-mp"); if (!mp) return false; if (on === undefined) return mp.classList.contains("full");
  on = !!on && MOB(); if (mp.classList.contains("full") === on) return on;
  mp.classList.toggle("full", on); if (!on) { mp.classList.remove("lg"); const b = $("hd-lgBtn"); if (b) b.setAttribute("aria-expanded", "false"); }
  const v = viewInicial(); ST.view = v.k; marcaChip(); VW = { cx: v.cx, cy: v.cy, h: v.h }; const t = $("hd-tip"); if (t) t.classList.remove("on");
  requestAnimationFrame(() => aplicaVW(false)); return on;
}
/* ================= zoom y desplazamiento del mapa (rueda, arrastre, dos dedos, botones, teclado) =================
   Mientras se mueve solo cambia el viewBox del SVG (el navegador lo escala al instante, sin volver a armar ~300 comunas); al soltar se redibuja una vez
   para que círculos, etiquetas y trazos recuperen su tamaño en pantalla. Los círculos conservan su tamaño en pantalla: al acercar se separan las comunas juntas. */
const HFULL = 830, ZMAX = 10;
function viewInicial() { const v = ST.sc === "tienda" ? VIEWS.ohm : VIEWS.full; return { cx: PX(v[1]), cy: PY(v[2]), h: v[3] * 100, k: ST.sc === "tienda" ? "ohm" : "full" }; }
function ajustaOv() { const a = $("hd-ovL"), b = $("hd-ovR"); if (!a || !b) return; const ver = VW.h > 800 || ST.sc === "tienda" ? "" : "none"; a.style.display = b.style.display = ver; }
function marcaChip() { const z = $("hd-zm"); if (z) [...z.children].forEach(x => x.setAttribute("aria-pressed", x.dataset.z === ST.view)); }
function limitaVW() { VW.h = Math.max(HFULL / ZMAX, Math.min(HFULL, VW.h)); VW.cx = Math.max(PX(-75.2), Math.min(PX(-69.6), VW.cx)); VW.cy = Math.max(PY(-30.2), Math.min(PY(-43.4), VW.cy)); }
let ZRD = 0;
function aplicaVW(rapido) {
  const box = $("hd-mapbox"), svg = $("hd-map"); if (!box || !svg) return; const cw = box.clientWidth, ch = box.clientHeight; if (!cw || !ch) return;
  limitaVW(); const vw = cw / (ch / VW.h); svg.setAttribute("viewBox", `${VW.cx - vw / 2} ${VW.cy - VW.h / 2} ${vw} ${VW.h}`); ajustaOv();
  const zl = $("hd-zl"); if (zl) zl.textContent = VW.h < HFULL - 1 ? "×" + N(HFULL / VW.h, 1) : "";
  clearTimeout(ZRD); if (rapido) ZRD = setTimeout(() => drawMap(false), 130); else drawMap(false);
}
function animaA(to) {
  cancelAnimationFrame(TWEEN); const a = Object.assign({}, VW), t0 = performance.now(), dur = RM() ? 1 : 600;
  (function f(t) { const p = Math.min(1, (t - t0) / dur), q = 1 - Math.pow(1 - p, 3); VW = { cx: a.cx + (to.cx - a.cx) * q, cy: a.cy + (to.cy - a.cy) * q, h: a.h + (to.h - a.h) * q }; aplicaVW(p < 1); if (p < 1) TWEEN = requestAnimationFrame(f); })(t0);
}
function irInicial() { const v = viewInicial(); ST.view = v.k; marcaChip(); animaA({ cx: v.cx, cy: v.cy, h: v.h }); }
const zoomado = () => VW.h < HFULL - 1 || ST.view !== viewInicial().k;
/* zoom por un factor dejando fijo el punto (mx, my) de la pantalla; anim = con transición (botones, doble clic, teclado) */
function zoomEn(f, mx, my, anim) {
  const box = $("hd-mapbox"); if (!box) return; cancelAnimationFrame(TWEEN); const cw = box.clientWidth, ch = box.clientHeight, sc = ch / VW.h, vw = cw / sc, vx = VW.cx - vw / 2, vy = VW.cy - VW.h / 2;
  const wx = vx + mx / sc, wy = vy + my / sc, h2 = Math.max(HFULL / ZMAX, Math.min(HFULL, VW.h / f)), sc2 = ch / h2, vw2 = cw / sc2, to = { cx: wx - mx / sc2 + vw2 / 2, cy: wy - my / sc2 + h2 / 2, h: h2 };
  ST.view = ""; marcaChip(); if (anim) animaA(to); else { VW = to; aplicaVW(true); }
}
function panPx(dx, dy) { const box = $("hd-mapbox"); if (!box) return; const sc = box.clientHeight / VW.h; VW.cx -= dx / sc; VW.cy -= dy / sc; ST.view = ""; marcaChip(); aplicaVW(true); }
function enlazaMapa() {
  const box = $("hd-mapbox"); if (!box) return; const pts = new Map(); let mov = false, d0 = 0, c0 = null, ult = null, arr = false;
  const rel = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  box.addEventListener("wheel", e => { e.preventDefault(); cancelAnimationFrame(TWEEN); const [x, y] = rel(e); zoomEn(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0017)), x, y, false); $("hd-tip").classList.remove("on"); }, { passive: false });
  box.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" && e.button !== 0) return; pts.set(e.pointerId, [e.clientX, e.clientY]); mov = false; cancelAnimationFrame(TWEEN);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); c0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; mov = true; } ult = [e.clientX, e.clientY]; });
  box.addEventListener("pointermove", e => { if (!pts.has(e.pointerId)) return;
    if (pts.size >= 2) { pts.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r = box.getBoundingClientRect();
      if (d0 > 0 && d > 0) zoomEn(d / d0, c[0] - r.left, c[1] - r.top, false); panPx(c[0] - c0[0], c[1] - c0[1]); d0 = d; c0 = c; return; }
    const dx = e.clientX - ult[0], dy = e.clientY - ult[1]; if (!mov && Math.hypot(e.clientX - pts.get(e.pointerId)[0], e.clientY - pts.get(e.pointerId)[1]) < 5) return;
    if (!mov) { mov = true; arr = true; box.classList.add("arr"); try { box.setPointerCapture(e.pointerId); } catch (x) {} $("hd-tip").classList.remove("on"); }
    ult = [e.clientX, e.clientY]; panPx(dx, dy); });
  const fin = e => { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (pts.size < 2) { d0 = 0; c0 = null; } if (!pts.size) { box.classList.remove("arr"); try { box.releasePointerCapture(e.pointerId); } catch (x) {} if (arr) { arr = false; const mv = mov; setTimeout(() => { mov = false; }, 0); void mv; } } };
  box.addEventListener("pointerup", fin); box.addEventListener("pointercancel", fin);
  /* un arrastre no cuenta como clic sobre una comuna */
  box.addEventListener("click", e => { if (mov) { e.stopPropagation(); e.preventDefault(); } }, true);
  box.addEventListener("dblclick", e => { const [x, y] = rel(e); zoomEn(2, x, y, true); });
  box.addEventListener("keydown", e => { const k = e.key, st = Math.max(30, box.clientWidth * 0.15);
    if (k === "+" || k === "=") { zoomEn(1.5, box.clientWidth / 2, box.clientHeight / 2, true); e.preventDefault(); }
    else if (k === "-" || k === "_") { zoomEn(1 / 1.5, box.clientWidth / 2, box.clientHeight / 2, true); e.preventDefault(); }
    else if (k === "0") { irInicial(); e.preventDefault(); }
    else if (k === "ArrowLeft") { panPx(st, 0); e.preventDefault(); } else if (k === "ArrowRight") { panPx(-st, 0); e.preventDefault(); }
    else if (k === "ArrowUp") { panPx(0, st); e.preventDefault(); } else if (k === "ArrowDown") { panPx(0, -st); e.preventDefault(); } });
}
function ticker() {
  const P = PR, ym = P.corte.ym, rows = (ST.sc === "tienda" ? P.porT[ym] || [] : P.por[ym] || []).filter(r => (r[3] || 1) <= P.corte.d), g = {};
  rows.forEach(r => { const k = ST.sc === "tienda" ? "t|" + r[3] : r[0] + "|" + r[3]; const o = g[k] = g[k] || { ci: ST.sc === "tienda" ? -1 : r[0], d: r[3] || 1, v: 0, vi: r[7] }; o.v += +r[5] || 0; });
  const L = Object.values(g).filter(x => x.v > 0).sort((a, b) => b.d - a.d || b.v - a.v).slice(0, 18);
  const it = L.map(o => o.ci < 0 ? `<span><b>Tienda Hellywoof</b> · venta del día · <em>${CLP(o.v)}</em> · ${String(o.d).padStart(2, "0")}-${String(P.corte.m).padStart(2, "0")}</span>` : `<span><b>${esc(P.ci[o.ci].nombre)}</b> · ${esc(P.ci[o.ci].lb)} · ${esc(P.V[o.vi] || "")} · <em>${CLP(o.v)}</em> · ${String(o.d).padStart(2, "0")}-${String(P.corte.m).padStart(2, "0")}</span>`).join("");
  setH($("hd-run"), it + it); $("hd-tkTag").textContent = ST.sc === "tienda" ? "Facturado reciente (venta de la tienda por día)" : "Facturado reciente (por cliente y día)";
  const dias = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"], tick = () => { const c = $("hd-clk"); if (!c) { clearInterval(CLK); return; } const d = new Date(), p = n => String(n).padStart(2, "0"); c.textContent = dias[d.getDay()] + " " + p(d.getDate()) + "-" + p(d.getMonth() + 1) + "-" + d.getFullYear() + " · " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()); };
  tick(); clearInterval(CLK); CLK = setInterval(tick, 1000);
}
function abrir(onClose) {
  if (root()) return true; const P = preparar(); if (!P) return "sin datos";
  const st = document.createElement("style"); st.id = "hwfdCss"; st.textContent = CSSF(); document.head.appendChild(st);
  const R = document.createElement("div"); R.id = "hwfd"; R.dataset.theme = lsG("hwf-dash-tema", "dark") === "light" ? "light" : "dark"; R.innerHTML = U(HTML); document.body.appendChild(R); { const lg = R.querySelector(".hd-logo div"); if (lg && lg.firstChild) lg.firstChild.textContent = MV() ? "HWF Ventas · Panel gráfico" : (/Administraci[oó]n/.test(document.title) ? "HWF Administración" : "HWF Gerencia") + " · Panel gráfico"; }
  $("hd-btnTema").textContent = R.dataset.theme === "dark" ? "Claro" : "Oscuro"; hwfDash._cierra = onClose || null;
  ST.mo = "v";
  if (MV()) { R.classList.add("hd-mv"); ST.mb = "ma"; $("hd-hMar").firstChild.textContent = "Top marcas"; }   /* modo ventas: marcas, nunca proveedores */
  ST.sc = MV() || !P.hayT ? "dist" : "total";   /* por defecto el Total (distribuidora + tienda); sin ventas de tienda en los datos, solo la distribuidora */
  if (!mesesDe(ST.sc).length) { R.querySelector(".hd-app").innerHTML = vacio("Sin ventas cargadas"); return true; }
  llenaMeses();
  [...$("hd-segSc").children].forEach(x => { x.setAttribute("aria-pressed", x.dataset.sc === ST.sc); if (x.dataset.sc !== "dist" && !P.hayT) { x.disabled = true; x.title = "Esta app no trae ventas de la tienda"; } });
  if (MV()) ["hd-segSc", "hd-segMb"].forEach(i => { $(i).innerHTML = ""; });   /* ni en el DOM: en Ventas no se nombra la tienda ni el proveedor */
  const vi = vendOps(); ST.v = -1; ST.c = null; ST.view = "full"; VW = { cx: PX(-72.3), cy: PY(-36), h: 830 };
  pintaMF(); enlazar(R); enlazaTarjetas(R); KEY = e => { if (e.key !== "Escape") return; if (MF) return cierraMF(true); if ($("hd-modal")) return $("hd-modal").remove(); if (AMP) return cerrarAmpl(); if (mapaFull()) return mapaFull(false); if (ST.c != null) { ST.c = null; render(false); } else if (zoomado()) irInicial(); else cerrar(); }; document.addEventListener("keydown", KEY);
  RZ = new ResizeObserver(() => {
    /* teléfono: el navegador sube y baja su barra de direcciones MIENTRAS el dedo desplaza (cambia solo el alto). Redibujar todas las tarjetas en ese momento interrumpe el desplazamiento táctil
       (18-12-2026, «estas tarjetas no se puede hacer scroll»): solo se redibuja si cambió el ANCHO (o el mapa está en pantalla completa, que sí usa el alto). */
    const w = R.clientWidth; if (MOB() && RZ._w === w && !mapaFull()) return; RZ._w = w;
    clearTimeout(RZ._t); RZ._t = setTimeout(() => { render(false); ubicaMF(); }, 120); }); RZ.observe(R);
  ticker(); requestAnimationFrame(() => render(true)); return true;
}
function cerrar() { const R = root(); if (!R) return; AMP = null; MF = null; if (RZ) RZ.disconnect(); clearInterval(CLK); document.removeEventListener("keydown", KEY); R.remove(); const s = $("hwfdCss"); if (s) s.remove(); const f = hwfDash._cierra; hwfDash._cierra = null; if (typeof f === "function") f(); }
const hwfDash = { ampliada: () => !!AMP, ampliar: k => { const c = root() && root().querySelector('[data-k="' + k + '"]'); if (c && c.matches(TARJ_SEL)) ampliar(c); return !!AMP; }, cerrarAmpliada: cerrarAmpl, mapa: mapaFull, movil: MOB, modoVentas: MV, zoom: () => ({ VW: Object.assign({}, VW), view: ST.view, ov: $("hd-ovL") ? $("hd-ovL").style.display : "" }), abrir, pdf: pdfVista, cerrar, abierto: () => !!root(), estado: () => ({ ST, A: LAST, PR }), umbral: () => UMBRAL_MIN, tabla: () => COM, geo, nk, refrescar: () => { PR = null; if (preparar()) render(false); } };
window.hwfDash = hwfDash;
})();
