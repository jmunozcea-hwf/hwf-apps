/* «Técnicas de venta» e «Info de la tienda» dentro de INFO · Nutrición y suplementos (pedido de Jorge 10-12-2026; reemplaza el borrador «Info y técnicas de venta» con pestañas).
   Mismo código en Ventas y Tienda: se publica como ventas/infoventa.js y tienda/infoventa.js (web/patch_infoventa.py) y se carga al abrir uno de los botones nuevos.
   No repite las fichas de producto (ya están en «Fichas alimentos / suplementos / dermocosmética»). Sin precios, teléfonos, correos ni nombres del personal.
   Lo que no está confirmado queda «por confirmar». Sin exportaciones. API: window.hwfInfoVenta.vista(elemento, "tecv"|"tiendav") y .ventaDerm(elemento). */
(function () {
  "use strict";
  var W = window;
  if (W.hwfInfoVenta) return;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var PC = '<span class="iv-pc">por confirmar</span>';

  /* ---------- contenido (borrador) ---------- */
  var TECNICAS = {
    ofrecer: {
      t: "Cómo ofrecer", s: "en 4 pasos, pensando en un pet shop o veterinaria",
      items: [
        ["1. Parte por su negocio, no por tu lista", "Antes de ofrecer, pregunta qué se le vende más, qué le queda parado en la bodega y qué le piden los clientes que hoy no tiene. Una pregunta abierta vale más que cinco productos nombrados."],
        ["2. Ofrece pocas cosas, bien elegidas", "Lleva 2 o 3 productos pensados para ese cliente (uno que rota, uno de mejor margen, uno nuevo). Si muestras 15 productos, no recuerda ninguno."],
        ["3. Habla de lo que gana él", "Rotación, recompra, clientes que vuelven, menos quiebres de stock. Los datos de la ficha (proteína, grasa, ingredientes) sirven para que él se lo explique a su cliente."],
        ["4. Deja la siguiente acción lista", "Termina con una propuesta concreta: «te dejo armado el pedido con esto, ¿lo revisamos hoy?». Evita el «cualquier cosa me avisas»."]
      ]
    },
    objeciones: {
      t: "Objeciones comunes", s: "qué hay detrás y cómo responder",
      items: [
        ["«Está caro»", "Pregunta con qué lo compara (precio por kilo, marca, bolsa completa). Compara por kilo y por ración diaria, no por bolsa. Si hay diferencia real de calidad, muéstrala en la ficha; si no, ofrece otro formato o una marca alternativa."],
        ["«Ya tengo proveedor»", "No lo ataques. Propón probar con un pedido pequeño de algo que él no tiene o que hoy le cuesta conseguir, y comparar con calma. Tu meta es ser su segunda opción confiable."],
        ["«Esa marca no la conoce nadie»", "Una marca nueva se vende con una muestra, la ficha nutricional y una recomendación tuya. Ofrece partir con el formato chico y revisar cómo rota en 30 días."],
        ["«Me queda parado / no rota»", "Pide ver qué tiene parado. Ayuda a elegir el formato correcto y la cantidad justa; es mejor un pedido más frecuente y chico que una compra grande que se estanca."],
        ["«Déjame pensarlo»", "Pregunta qué falta para decidir: precio, producto, plazo de entrega o pago. Acuerda un día y una hora para volver a hablar; sin fecha, no hay seguimiento."],
        ["«No tengo plata ahora»", "Escucha y revisa con él el pedido mínimo útil. Condiciones de pago y crédito: " + PC + " (las define Gerencia; no prometer nada que no esté aprobado)."]
      ]
    },
    cruzada: {
      t: "Venta cruzada", s: "ofrecer un complemento sin presionar",
      items: [
        ["Alimento + algo para la misma mascota", "Quien compra alimento seco puede llevar húmedo, snack o premio de la misma línea. Ofrece UN complemento, no cinco."],
        ["Alimento + higiene", "Gato: arena sanitaria; perro: productos de cuidado según lo que ya vende el negocio."],
        ["Alimento + salud", "Suplementos o cuidado especial cuando el cliente final tiene una condición (articulaciones, piel, digestión). Revisa la ficha y recomienda con prudencia: ante una enfermedad, que consulte al veterinario."],
        ["Formato siguiente", "Quien compra el saco chico seguido puede ahorrar con el grande; quien compra mucho puede probar el chico de otra variedad. Revisa el historial del cliente antes de ofrecer."],
        ["Regla simple", "Un complemento por visita o por llamada, siempre explicando para qué sirve. Si dice que no, no insistas: déjalo anotado para la próxima."]
      ]
    },
    cierre: {
      t: "Cierre", s: "cómo dejar el pedido tomado",
      items: [
        ["Cierre por alternativa", "«¿Prefieres que te lo despachemos esta semana o la próxima?» en vez de «¿quieres comprar?»."],
        ["Cierre por resumen", "Repite lo acordado en tres líneas (productos, cantidades, fecha) y pregunta «¿lo dejo así?». Evita errores y da seguridad."],
        ["Cierre por siguiente paso", "Si todavía no compra, cierra la reunión con algo agendado: muestra, ficha enviada, llamada de seguimiento con fecha."],
        ["Urgencia honesta", "Úsala solo si es real (stock limitado, promoción con fecha). Nunca inventes escasez."],
        ["Después del cierre", "Confirma el pedido por escrito, avisa la fecha de entrega y pregunta cómo le fue con lo anterior. La recompra se gana ahí."]
      ]
    }
  };

  var TIENDA = {
    nombre: "Hellywoof",
    direccion: "Av. España 717, Local 2, Curicó",
    instagram: "@hellywoof_curico",
    dias: "Abre todos los días, también feriados, salvo los feriados irrenunciables del comercio: 1 de enero, 1 de mayo, 18 y 19 de septiembre y 25 de diciembre.",
    sabado: "El sábado es el día de más venta de la tienda."
  };

  /* ---------- estilos ---------- */
  var CSS = '.iv{display:grid;gap:12px}.iv *{box-sizing:border-box}' +
    '.iv-bor{background:#FFF3D6;color:#6B4700;border:1px solid #F0D58A;border-radius:12px;padding:10px 12px;font-size:.84rem;line-height:1.4}' +
    '.iv-c{background:var(--card,var(--surface,#fff));border:1px solid var(--line,#DDE3E8);border-radius:14px;padding:14px;color:var(--ink,#0F1E29)}' +
    '.iv-c h2{margin:0 0 2px;font-size:1.02rem}.iv-c h2 small{font-weight:600;font-size:.78rem;color:var(--muted,#5B6874)}' +
    '.iv-t{border:1px solid var(--line,#DDE3E8);border-radius:12px;margin:0 0 8px;background:var(--card,var(--surface,#fff))}' +
    '.iv-t summary{cursor:pointer;font-weight:800;font-size:.92rem;padding:12px;min-height:46px;display:flex;align-items:center}.iv-t p{margin:0;padding:0 12px 12px;font-size:.88rem;line-height:1.5}' +
    '.iv-pc{display:inline-block;background:#FFE7C2;color:#8A5A00;border-radius:999px;padding:1px 8px;font-size:.74rem;font-weight:800;white-space:nowrap}' +
    '.iv-kv{display:grid;gap:0}.iv-kv div{display:grid;grid-template-columns:minmax(0,1fr);gap:2px;padding:10px 0;border-bottom:1px solid var(--line,#E3E9EE)}.iv-kv div:last-child{border-bottom:0}' +
    '.iv-pv{border-top:1px solid var(--line,#DDE3E8);padding-top:8px;font-size:.88rem;line-height:1.45}.iv-pv ul{margin:4px 0 6px;padding-left:18px}.iv-pv p{margin:0}' +
    '.iv-kv dt,.iv-kv span.k{font-size:.74rem;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:var(--muted,#5B6874)}.iv-kv dd,.iv-kv span.v{margin:0;font-size:.92rem;line-height:1.45}';

  var ST = { abierto: {} };

  function vistaTecnicas() {
    var html = '<div class="iv-c"><h2>Técnicas de venta <small>guía breve para pet food en Chile</small></h2><p style="margin:6px 0 0;font-size:.86rem;color:var(--muted,#5B6874)">Ideas para conversar con pet shops, veterinarias y clientes de mostrador. Las objeciones y técnicas más largas siguen en «Técnicas» (Ventas) y «Venta» (Tienda).</p></div>';
    ["ofrecer", "objeciones", "cruzada", "cierre"].forEach(function (k, i) {
      var T = TECNICAS[k];
      html += '<div class="iv-c"><h2>' + esc(T.t) + ' <small>' + esc(T.s) + "</small></h2><div style='margin-top:10px'>" +
        T.items.map(function (it, j) { return '<details class="iv-t"' + (i === 0 && j === 0 ? " open" : "") + "><summary>" + esc(it[0]) + "</summary><p>" + it[1] + "</p></details>"; }).join("") + "</div></div>";
    });
    return html;
  }

  function vistaTienda() {
    var T = TIENDA;
    function fila(k, v) { return '<div><span class="k">' + esc(k) + '</span><span class="v">' + v + "</span></div>"; }
    return '<div class="iv-c"><h2>Tienda ' + esc(T.nombre) + ' <small>Curicó</small></h2><div class="iv-kv" style="margin-top:8px">' +
      fila("Ubicación", esc(T.direccion)) +
      fila("Días de atención", esc(T.dias) + " " + esc(T.sabado)) +
      fila("Horario por hora", PC + " (apertura y cierre; también el horario especial de Navidad y Año Nuevo)") +
      fila("Instagram", esc(T.instagram)) +
      fila("Teléfono o WhatsApp de la tienda", PC + " (se agrega cuando Jorge lo confirme)") +
      fila("Promociones vigentes", PC + " (no hay promociones de la tienda registradas en el sistema; no prometer ninguna al cliente)") +
      fila("Medios de pago y despacho", PC) + "</div></div>" +
      '<div class="iv-c"><h2>Cómo derivar clientes <small>a la tienda o a la distribuidora</small></h2><div style="margin-top:10px">' +
      [["Una persona con su mascota (compra para su casa)", "Invítala a la tienda de Curicó: dale la dirección y cuéntale que puede seguirla en Instagram. La tienda atiende al público general."],
       ["Un negocio de mascotas (pet shop, veterinaria, criadero)", "No se atiende en la tienda: se deriva a la distribuidora HWF. Pídele nombre del negocio y comuna, y avisa a su vendedor o a Gerencia para que lo contacten; también puede registrarse en el portal B2B de hwf.cl (la cuenta la aprueba Gerencia)."],
       ["Alguien que consulta por un producto que la tienda no tiene", "Anota el producto y la consulta; no prometas fecha ni precio. Avisa a Logística para ver si se puede conseguir."],
       ["Reclamo o problema con una compra", "Escucha, anota los datos de la compra y avisa a Gerencia. No ofrezcas cambios o descuentos que no estén aprobados."]]
      .map(function (it, j) { return '<details class="iv-t"' + (j === 0 ? " open" : "") + "><summary>" + esc(it[0]) + "</summary><p>" + esc(it[1]) + "</p></details>"; }).join("") + "</div></div>";
  }

  /* ---------- Dermocosmética OxyMed: cómo venderla (se agrega a las fichas que ya existen, sin repetirlas) ---------- */
  var DERM_GENERAL = {
    t: "Cómo ofrecer dermocosmética OxyMed", s: "línea veterinaria de TropiClean (EE. UU.)",
    items: [
      ["A quién se la ofreces", "Primero a veterinarias y clínicas (la recomiendan en consulta) y a peluquerías caninas o pet shops con baño. Para el dueño final, siempre «según indicación de su médico veterinario»."],
      ["Qué puedes decir y qué no", "Habla de lo que dice la ficha: limpieza, calma de la picazón, piel sensible. No prometas curar enfermedades ni reemplazar un tratamiento; ante una lesión o picazón que no cede, que consulte al veterinario."],
      ["El pedido ideal", "Baño + acondicionador + spray: el cliente que parte por un producto suele necesitar el siguiente. Ofrece UN complemento por visita."],
      ["Por confirmar", "Condición de venta y registro en Chile, promociones o packs, y reposición de stock: " + PC + " (los define Gerencia). No prometas nada de esto."]
    ]
  };
  var DERM_VENTA = [
    { k: /anti-?picaz.*shampoo|shampoo.*anti-?picaz/i, ofrecer: "Perros y gatos que se rascan, con piel seca, irritada o descamada.", pts: ["Es el primer baño del tratamiento: limpia a fondo y calma la picazón.", "Va bien con el Spray Anti-Picazón para aliviar entre baños.", "Para veterinarias y peluquerías con clientes que consultan por picazón."] },
    { k: /hipoalerg/i, ofrecer: "Perros y gatos con piel sensible o alergias diagnosticadas por su veterinario.", pts: ["Sin aroma, sin jabón y sin colorantes: es el baño suave de todos los días.", "Sirve para mantener a la mascota entre tratamientos, con indicación del veterinario.", "Ofrécelo como segundo producto a quien ya compra el shampoo anti picazón."] },
    { k: /acondicionador/i, ofrecer: "Mascotas con piel seca o descamación persistente, o con recaídas.", pts: ["Se usa después del shampoo medicado: véndelos en par.", "Hidrata y ayuda a recuperar la barrera de la piel (mantención a largo plazo, según la ficha).", "Para clínicas que dan seguimiento: el cliente vuelve a comprarlo."] },
    { k: /spray/i, ofrecer: "Mascotas con una zona puntual irritada o con picazón entre baños.", pts: ["Alivio localizado: se aplica directo sobre la piel afectada.", "Formato chico de 236 ml, fácil de mostrar en mostrador o en consulta.", "Complemento natural del shampoo anti picazón."] }
  ];
  function ventaDerm(cuerpo) {
    if (!cuerpo) return;
    if (!document.getElementById("ivCss")) { var s = document.createElement("style"); s.id = "ivCss"; s.textContent = CSS; document.head.appendChild(s); }
    cuerpo.querySelectorAll(".iv-dv").forEach(function (x) { x.remove(); });
    var G = DERM_GENERAL, g = document.createElement("div");
    g.className = "nu-card iv-dv"; g.innerHTML = "<h3 style='margin:0'>" + esc(G.t) + " <small class='nu-mut'>" + esc(G.s) + "</small></h3>" + G.items.map(function (it, j) { return '<details class="iv-t"' + (j === 0 ? " open" : "") + "><summary>" + esc(it[0]) + "</summary><p>" + it[1] + "</p></details>"; }).join("");
    cuerpo.insertBefore(g, cuerpo.firstChild);
    cuerpo.querySelectorAll(".nu-card:not(.iv-dv) h4").forEach(function (h) {
      var d = null; DERM_VENTA.forEach(function (x) { if (!d && x.k.test(h.textContent)) d = x; }); if (!d) return;
      var c = h.closest(".nu-card"), b = document.createElement("div"); b.className = "iv-dv iv-pv";
      b.innerHTML = "<b>Puntos de venta</b><ul>" + d.pts.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul><p><b>Se ofrece a:</b> " + esc(d.ofrecer) + "</p>";
      c.appendChild(b);
    });
  }

  function html(cual) {
    var cuerpo = cual === "tiendav" ? vistaTienda() : vistaTecnicas();
    return '<div class="iv"><div class="iv-bor">Guía de apoyo para conversar con clientes. Lo marcado «por confirmar» todavía no tiene dato oficial.</div>' + cuerpo + "</div>";
  }

  function vista(box, cual) {
    if (!box) return;
    if (!document.getElementById("ivCss")) { var s = document.createElement("style"); s.id = "ivCss"; s.textContent = CSS; document.head.appendChild(s); }
    box.innerHTML = html(cual);
  }

  W.hwfInfoVenta = { vista: vista, ventaDerm: ventaDerm, tecnicas: TECNICAS, tienda: TIENDA, derm: DERM_VENTA, css: CSS };
})();
