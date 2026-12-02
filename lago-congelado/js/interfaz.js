/* =====================================================================
   INTERFAZ · Lago congelado
   ---------------------------------------------------------------------
   Todo lo visual: dibuja el lago, conecta los botones y deslizadores,
   y muestra qué está pensando el agente. No contiene reglas del juego
   (están en ambiente.js) ni aprendizaje (está en agente.js).
   ===================================================================== */

const EPOCAS = [50, 100, 250, 500, 1000, 2000, 5000, 10000];
const $ = id => document.getElementById(id);

/* Estado de la interfaz (qué modo está activo, qué se muestra, etc.). */
const ui = {
  env: null,
  agente: null,
  modo: "quieto",          // quieto | entrenando | viendo | agente | manual
  gen: null,               // episodio en curso (generador de agente.js)
  porEntrenar: 0,          // épocas que faltan en el modo actual
  totalEntrenar: 0,
  acumuladoMs: 0,
  ultimoTiempo: 0,
  ultimoPaso: null,        // último paso jugado (para "qué piensa" y la fórmula)
  ultimaFormula: null,     // último detalle de aprendizaje
  posVisual: { f: 0, c: 0 },
  mapaAzar: null,
};

/* ---------------------------------------------------------------------
   PARÁMETROS: leer los controles y crear ambiente / agente
   --------------------------------------------------------------------- */

/* Lee los deslizadores y actualiza los números que se ven al lado. */
function leerParametros() {
  const p = {
    epocas: EPOCAS[+$("inEpocas").value - 1],
    alpha: +$("inAlpha").value,
    gamma: +$("inGamma").value,
    epsilon: +$("inEpsilon").value,
    decaimiento: +$("inDecaimiento").value,
    velocidad: +$("inVelocidad").value,
    algoritmo: $("selAlgoritmo").value,
  };
  $("vEpocas").textContent = p.epocas.toLocaleString("es");
  $("vAlpha").textContent = p.alpha.toFixed(2);
  $("vGamma").textContent = p.gamma.toFixed(3);
  $("vEpsilon").textContent = p.epsilon.toFixed(2);
  $("vDecaimiento").textContent = p.decaimiento.toFixed(4);
  $("vVelocidad").textContent = p.velocidad > 60 ? "máxima" : p.velocidad + " pasos/s";
  return p;
}

/* Pasa los parámetros de los controles al agente (sin borrar lo aprendido). */
function aplicarParametrosAgente() {
  const p = leerParametros();
  const a = ui.agente;
  a.alpha = p.alpha; a.gamma = p.gamma; a.decaimiento = p.decaimiento; a.algoritmo = p.algoritmo;
  if (a.epocas === 0) a.epsilon = p.epsilon;
}

/* Devuelve las filas del mapa elegido en el selector. */
function filasDelMapa() {
  const v = $("selMapa").value;
  if (MAPAS_FIJOS[v]) return MAPAS_FIJOS[v].filas;
  const n = v === "azar6" ? 6 : 8;
  if (!ui.mapaAzar || ui.mapaAzar.length !== n) ui.mapaAzar = generarMapa(n);
  return ui.mapaAzar;
}

/* Crea el ambiente con el mapa, el resbalón y las recompensas elegidas.
   Si cambia el tamaño del mapa, también crea un agente nuevo. */
function crearAmbiente() {
  detener();
  const filas = filasDelMapa();
  ui.env = new LagoCongelado({
    filas,
    resbalon: +$("selResbalon").value,
    recompensas: RECOMPENSAS[$("selRecompensas").value],
  });
  if (!ui.agente || ui.agente.nEstados !== ui.env.nEstados) reiniciarAgente();
  ui.posVisual = { f: 0, c: 0 };
  ui.ultimoPaso = null;
  ajustarLienzo();
}

/* Agente nuevo: tabla Q en cero. */
function reiniciarAgente() {
  detener();
  const p = leerParametros();
  ui.agente = new AgenteQ(ui.env.nEstados, ui.env.nAcciones, p);
  ui.ultimaFormula = null;
  ui.ultimoPaso = null;
  mensaje("Agente nuevo: su tabla Q está vacía, todavía no sabe nada.");
}

/* ---------------------------------------------------------------------
   MODOS: entrenar, ver entrenamiento, ver agente, jugar tú
   --------------------------------------------------------------------- */

/* Cambia de modo y actualiza la etiqueta y los botones. */
function ponerModo(modo, texto) {
  ui.modo = modo;
  $("chipModo").textContent = texto;
  $("flechas").hidden = modo !== "manual";
  for (const [id, m] of [["btnEntrenar", "entrenando"], ["btnVerEntreno", "viendo"],
                         ["btnVerAgente", "agente"], ["btnJugar", "manual"]]) {
    $(id).classList.toggle("activo", ui.modo === m);
  }
}

/* Entrenamiento rápido: muchos episodios por cuadro, sin dibujar cada paso. */
function entrenarRapido() {
  aplicarParametrosAgente();
  const p = leerParametros();
  ui.porEntrenar = ui.totalEntrenar = p.epocas;
  ponerModo("entrenando", "⚡ Entrenando…");
  mensaje(`Entrenando ${p.epocas.toLocaleString("es")} épocas…`);
}

/* Ver el entrenamiento paso a paso (explora y aprende mientras lo ves). */
function verEntrenamiento() {
  aplicarParametrosAgente();
  const p = leerParametros();
  ui.porEntrenar = ui.totalEntrenar = p.epocas;
  ui.gen = jugarEpisodio(ui.env, ui.agente, true);
  ponerModo("viendo", "👀 Viendo entrenamiento");
  mensaje("Mira cómo explora: al principio camina al azar y poco a poco aprende.");
}

/* Ver al agente usando solo lo aprendido (sin explorar ni aprender). */
function verAgente() {
  aplicarParametrosAgente();
  ui.gen = jugarEpisodio(ui.env, ui.agente, false);
  ui.totalEntrenar = 0;
  ponerModo("agente", "🎯 Agente jugando");
  mensaje("El agente usa su mejor acción en cada casilla (sin explorar).");
}

/* Modo manual: el usuario mueve al pingüino con flechas. */
function jugarTu() {
  detener();
  ui.env.reset();
  ui.ultimoPaso = null;
  ponerModo("manual", "🎮 Juegas tú");
  mensaje("Usa las flechas del teclado o los botones. ¡Cuidado, el hielo puede resbalar!");
}

/* Detiene cualquier modo. */
function detener() {
  ui.gen = null;
  ui.porEntrenar = 0;
  if (ui.env) ponerModo("quieto", "Listo");
}

/* Un movimiento del usuario en modo manual. */
function pasoManual(a) {
  if (ui.modo !== "manual") return;
  if (ui.env.terminado) ui.env.reset();
  const res = ui.env.paso(a);
  ui.ultimoPaso = { s: ui.env.camino[ui.env.camino.length - 2], a, exploro: false, ...res, detalle: null };
  describirResultado(res);
}

/* ---------------------------------------------------------------------
   BUCLE PRINCIPAL (se ejecuta ~60 veces por segundo)
   --------------------------------------------------------------------- */

/* Avanza el modo activo y redibuja todo. */
function bucle(t) {
  const dt = Math.min(100, t - (ui.ultimoTiempo || t));
  ui.ultimoTiempo = t;

  if (ui.modo === "entrenando") {
    const inicio = performance.now();
    while (ui.porEntrenar > 0 && performance.now() - inicio < 14) {
      entrenarEpisodio(ui.env, ui.agente);
      ui.porEntrenar--;
    }
    if (ui.porEntrenar === 0) {
      ponerModo("quieto", "Listo");
      mensaje(`¡Listo! Entrenado. Pulsa <b>Ver agente</b> para ver lo que aprendió.`);
    }
  } else if (ui.gen) {
    const v = leerParametros().velocidad;
    if (v > 60) {
      const inicio = performance.now();
      while (ui.gen && performance.now() - inicio < 12) avanzarEpisodio();
    } else {
      ui.acumuladoMs += dt;
      const cada = 1000 / v;
      while (ui.gen && ui.acumuladoMs >= cada) { ui.acumuladoMs -= cada; avanzarEpisodio(); }
    }
  }

  dibujarTablero();
  actualizarPaneles();
  requestAnimationFrame(bucle);
}

/* Da UN paso del episodio que se está viendo. */
function avanzarEpisodio() {
  const r = ui.gen.next();
  if (!r.done) {
    ui.ultimoPaso = r.value;
    if (r.value.detalle) ui.ultimaFormula = r.value.detalle;
    if (ui.modo === "agente" || leerParametros().velocidad <= 20) describirResultado(r.value);
    return;
  }
  // terminó el episodio
  if (ui.modo === "viendo") {
    ui.porEntrenar--;
    if (ui.porEntrenar > 0) { ui.gen = jugarEpisodio(ui.env, ui.agente, true); return; }
    mensaje("Terminó la sesión de entrenamiento que estabas viendo.");
  }
  ui.gen = null;
  ponerModo("quieto", "Listo");
}

/* Escribe en el mensaje lo que acaba de pasar. */
function describirResultado(res) {
  const flecha = ACCIONES[res.accionPedida].flecha;
  let t = res.resbalo
    ? `Quiso ir ${flecha} pero <b>resbaló</b> ${ACCIONES[res.accionReal].flecha}. `
    : `Fue ${flecha}. `;
  if (res.tipo === "meta") t = "🎉 ¡Llegó al pescado! Recompensa " + fmt(res.recompensa);
  else if (res.tipo === "agujero") t += "💦 ¡Cayó al agua! Fin del episodio.";
  else if (res.tipo === "borde") t += "Chocó con el borde y se quedó en su lugar.";
  else if (res.truncado) t += "Se acabó el tiempo del episodio.";
  mensaje(t);
}

/* ---------------------------------------------------------------------
   DIBUJO DEL TABLERO
   --------------------------------------------------------------------- */
const lienzo = $("lienzo");
const ctx = lienzo.getContext("2d");

/* Ajusta la resolución del lienzo al tamaño real en pantalla (nítido en pantallas HD). */
function ajustarLienzo() {
  const lado = lienzo.parentElement.clientWidth;
  const dpr = window.devicePixelRatio || 1;
  lienzo.width = lado * dpr;
  lienzo.height = lado * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ajustarGrafica();
}

/* Dibuja el lago completo: casillas, capas de ayuda, camino y pingüino. */
function dibujarTablero() {
  const env = ui.env, n = env.n;
  const lado = lienzo.clientWidth, t = lado / n;
  ctx.clearRect(0, 0, lado, lado);

  const valores = [];
  for (let s = 0; s < env.nEstados; s++) valores.push(ui.agente.valorEstado(s));
  const maxV = Math.max(1e-9, ...valores.map(Math.abs));

  for (let s = 0; s < env.nEstados; s++) {
    const { f, c } = env.posDe(s);
    const x = c * t, y = f * t, tipo = env.celda(s);
    dibujarCasilla(x, y, t, tipo, s);
    if (tipo === "H" || tipo === "G") continue;
    if ($("chkCalor").checked && ui.agente.conoce(s)) {
      const v = valores[s] / maxV;
      ctx.fillStyle = v >= 0 ? `rgba(47,168,107,${0.55 * v})` : `rgba(217,83,79,${0.55 * -v})`;
      ctx.fillRect(x + 1, y + 1, t - 2, t - 2);
    }
    if ($("chkQ").checked && ui.agente.conoce(s)) dibujarValoresQ(x, y, t, s, maxV);
    if ($("chkFlechas").checked && ui.agente.conoce(s)) dibujarFlecha(x, y, t, ui.agente.mejorAccion(s));
  }
  if ($("chkCamino").checked) dibujarCamino(t);
  dibujarPinguino(t);
}

/* Una casilla: hielo con grietas, agujero de agua, inicio o meta con pescado. */
function dibujarCasilla(x, y, t, tipo, s) {
  const g = ctx.createLinearGradient(x, y, x + t, y + t);
  if (tipo === "H") { g.addColorStop(0, "#1b4a7a"); g.addColorStop(1, "#0d2742"); }
  else if (tipo === "G") { g.addColorStop(0, "#dcf7e6"); g.addColorStop(1, "#b7ebcb"); }
  else if (tipo === "S") { g.addColorStop(0, "#fff8dc"); g.addColorStop(1, "#ffefb3"); }
  else { g.addColorStop(0, "#eef8ff"); g.addColorStop(1, "#cfe9fb"); }
  ctx.fillStyle = g;
  ctx.fillRect(x, y, t, t);
  ctx.strokeStyle = "rgba(255,255,255,.9)";
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, t - 2, t - 2);

  if (tipo === "F") {                         // grietas del hielo (siempre iguales para cada casilla)
    ctx.strokeStyle = "rgba(120,170,210,.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const r = (k) => ((Math.sin(s * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
    ctx.moveTo(x + t * r(1), y + t * r(2));
    ctx.lineTo(x + t * r(3), y + t * r(4));
    ctx.lineTo(x + t * r(5), y + t * r(6));
    ctx.stroke();
  } else if (tipo === "H") {                  // ondas en el agua
    ctx.strokeStyle = "rgba(140,200,255,.35)";
    ctx.lineWidth = 2;
    for (const k of [0.18, 0.3]) {
      ctx.beginPath();
      ctx.ellipse(x + t / 2, y + t / 2, t * k * 1.3, t * k * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (tipo === "G") {
    emoji("🐟", x + t / 2, y + t / 2, t * 0.5);
  } else if (tipo === "S") {
    ctx.fillStyle = "#b08a1e";
    ctx.font = `600 ${Math.max(10, t * 0.16)}px Segoe UI, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("INICIO", x + t / 2, y + t * 0.88);
  }
}

/* Dibuja un emoji centrado. */
function emoji(e, x, y, tam) {
  ctx.font = `${tam}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(e, x, y);
  ctx.textBaseline = "alphabetic";
}

/* Los 4 valores Q de una casilla como triángulos de color (verde = bueno, rojo = malo). */
function dibujarValoresQ(x, y, t, s, maxV) {
  const q = ui.agente.valores(s);
  const cx = x + t / 2, cy = y + t / 2;
  const esquinas = {                      // triángulo hacia cada lado (izq, abajo, der, arriba)
    0: [[x, y], [x, y + t]], 1: [[x, y + t], [x + t, y + t]],
    2: [[x + t, y + t], [x + t, y]], 3: [[x + t, y], [x, y]],
  };
  const pos = { 0: [x + t * 0.17, cy], 1: [cx, y + t * 0.85], 2: [x + t * 0.83, cy], 3: [cx, y + t * 0.17] };
  for (let a = 0; a < 4; a++) {
    const v = q[a] / maxV;
    ctx.fillStyle = v >= 0 ? `rgba(47,168,107,${0.15 + 0.5 * v})` : `rgba(217,83,79,${0.15 + 0.5 * -v})`;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(...esquinas[a][0]);
    ctx.lineTo(...esquinas[a][1]);
    ctx.closePath();
    ctx.fill();
    if (t >= 56) {
      ctx.fillStyle = "#1d2b3a";
      ctx.font = `${Math.max(9, t * 0.12)}px Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(q[a].toFixed(2), ...pos[a]);
      ctx.textBaseline = "alphabetic";
    }
  }
}

/* Flecha con la mejor acción de la casilla (la "política" del agente). */
function dibujarFlecha(x, y, t, a) {
  const { df, dc } = ACCIONES[a];
  const cx = x + t / 2, cy = y + t / 2, L = t * ($("chkQ").checked ? 0.14 : 0.26);  // más chica si se ven los números Q
  ctx.strokeStyle = ctx.fillStyle = "rgba(29,43,58,.75)";
  ctx.lineWidth = Math.max(2, t * 0.05);
  ctx.beginPath();
  ctx.moveTo(cx - dc * L * 0.6, cy - df * L * 0.6);
  ctx.lineTo(cx + dc * L, cy + df * L);
  ctx.stroke();
  const px = -df, py = dc, bx = cx + dc * L * 0.45, by = cy + df * L * 0.45, ancho = t * 0.11;
  ctx.beginPath();
  ctx.moveTo(cx + dc * L * 1.25, cy + df * L * 1.25);
  ctx.lineTo(bx + px * ancho, by + py * ancho);
  ctx.lineTo(bx - px * ancho, by - py * ancho);
  ctx.fill();
}

/* El recorrido del episodio actual como puntitos. */
function dibujarCamino(t) {
  const camino = ui.env.camino;
  ctx.fillStyle = "rgba(47,127,209,.45)";
  for (const s of camino) {
    const { f, c } = ui.env.posDe(s);
    ctx.beginPath();
    ctx.arc(c * t + t / 2, f * t + t / 2, Math.max(3, t * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }
}

/* El pingüino, que se desliza suavemente a su casilla (se hunde si cayó al agua). */
function dibujarPinguino(t) {
  const destino = ui.env.posDe(ui.env.estado);
  ui.posVisual.f += (destino.f - ui.posVisual.f) * 0.35;
  ui.posVisual.c += (destino.c - ui.posVisual.c) * 0.35;
  const cx = ui.posVisual.c * t + t / 2, cy = ui.posVisual.f * t + t / 2;
  const cayo = ui.env.celda(ui.env.estado) === "H";
  const e = t * (cayo ? 0.22 : 0.3);

  ctx.save();
  ctx.translate(cx, cy);
  if (cayo) ctx.globalAlpha = 0.65;
  ctx.fillStyle = "rgba(0,0,0,.15)";                                   // sombra
  ctx.beginPath(); ctx.ellipse(0, e * 1.05, e * 0.8, e * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#1f2a36";                                            // cuerpo
  ctx.beginPath(); ctx.ellipse(0, 0, e * 0.8, e, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff";                                            // panza
  ctx.beginPath(); ctx.ellipse(0, e * 0.2, e * 0.55, e * 0.72, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#1f2a36";                                            // ojos
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * e * 0.25, -e * 0.45, e * 0.09, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#f5a623";                                            // pico y patas
  ctx.beginPath(); ctx.moveTo(-e * 0.14, -e * 0.3); ctx.lineTo(e * 0.14, -e * 0.3); ctx.lineTo(0, -e * 0.12); ctx.fill();
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * e * 0.3, e * 0.98, e * 0.2, e * 0.09, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  if (cayo) emoji("💦", cx, cy - t * 0.25, t * 0.3);
}

/* ---------------------------------------------------------------------
   PANELES: estadísticas, qué piensa, fórmula y gráfica
   --------------------------------------------------------------------- */

/* Formatea un número corto (sin decimales de más). */
function fmt(x) { return Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(3).replace(/\.?0+$/, "") || "0"; }

/* Muestra un mensaje bajo el tablero. */
function mensaje(html) { $("mensaje").innerHTML = html; }

/* Refresca chips, estadísticas, progreso y los paneles de explicación. */
function actualizarPaneles() {
  const a = ui.agente, env = ui.env;
  $("chipEpisodio").textContent = a.epocas;
  $("chipPasos").textContent = env.pasos;
  $("chipRecompensa").textContent = fmt(env.recompensaTotal);

  const ult = a.historial.slice(-100);
  const exito = ult.length ? ult.filter(h => h.exito).length / ult.length : 0;
  const pasos = ult.length ? ult.reduce((s, h) => s + h.pasos, 0) / ult.length : 0;
  $("stEpocas").textContent = a.epocas.toLocaleString("es");
  $("stEpsilon").textContent = a.epsilon.toFixed(3);
  $("stExito").textContent = Math.round(exito * 100) + "%";
  $("stPasos").textContent = pasos.toFixed(1);
  const prog = ui.totalEntrenar ? 1 - ui.porEntrenar / ui.totalEntrenar : 0;
  $("barraProgreso").style.width = (prog * 100).toFixed(1) + "%";

  actualizarPensamiento();
  actualizarFormula();
  dibujarGrafica();
}

/* Panel "qué está pensando": los 4 valores Q del estado actual como barras. */
let ultimoPensamiento = "";
function actualizarPensamiento() {
  const env = ui.env, s = env.estado, q = ui.agente.valores(s);
  const paso = ui.ultimoPaso;
  const mejor = ui.agente.conoce(s) ? ui.agente.mejorAccion(s) : -1;
  const tope = Math.max(1e-9, ...q.map(Math.abs));
  const { f, c } = env.posDe(s);

  let html = `<div class="nota">Está en la casilla <b>fila ${f + 1}, columna ${c + 1}</b> (estado ${s}). ` +
             `Para cada acción, la tabla Q dice cuánto espera ganar:</div>`;
  for (let a = 0; a < 4; a++) {
    const v = q[a], ancho = Math.abs(v) / tope * 50;
    const color = v >= 0 ? "var(--verde)" : "var(--rojo)";
    const izq = v >= 0 ? 50 : 50 - ancho;
    html += `<div class="fila-q ${a === mejor ? "elegida" : ""}">
      <span>${ACCIONES[a].flecha} ${ACCIONES[a].nombre}${a === mejor ? " ⭐" : ""}</span>
      <span class="barra-q"><i style="left:${izq}%;width:${ancho}%;background:${color}"></i></span>
      <span style="text-align:right">${v.toFixed(3)}</span></div>`;
  }
  if (paso) {
    html += `<div>` +
      (paso.detalle || ui.modo === "agente"
        ? (paso.exploro ? `<span class="insignia explora">🎲 Exploró (acción al azar, ε = ${ui.agente.epsilon.toFixed(2)})</span>`
                        : `<span class="insignia explota">🎯 Explotó (eligió la mejor que conoce)</span>`)
        : "") +
      (paso.resbalo ? `<span class="insignia resbala">🧊 Quería ${ACCIONES[paso.accionPedida].flecha} y resbaló ${ACCIONES[paso.accionReal].flecha}</span>` : "") +
      `</div>`;
  } else if (mejor < 0) {
    html += `<div class="nota">Todavía no sabe nada de esta casilla (todo vale 0): elegirá al azar.</div>`;
  }
  if (html !== ultimoPensamiento) { $("pensamiento").innerHTML = html; ultimoPensamiento = html; }
}

/* Panel de la fórmula: la actualización de la tabla Q con los números del último paso. */
let ultimaFormulaHtml = "";
function actualizarFormula() {
  const d = ui.ultimaFormula;
  let html;
  if (!d) {
    html = `<div class="ecuacion">Q(s,a) ← Q(s,a) + α · [ r + γ · max Q(s',·) − Q(s,a) ]</div>
            <p class="nota">Cuando el agente aprenda (Entrenar o Ver entrenamiento) aquí verás esta cuenta con los números reales.</p>`;
  } else {
    const sarsa = d.algoritmo === "sarsa";
    const futuro = d.terminal ? "0 (fin del episodio)" : `${fmt(d.gamma)} · <span class="num">${fmt(d.siguiente)}</span>`;
    const nombreFuturo = sarsa ? "Q(s', a')" : "max Q(s', ·)";
    const p1 = ui.env.posDe(d.s), p2 = ui.env.posDe(d.s2);
    html = `<div class="ecuacion">Q(s,a) ← Q(s,a) + α · [ r + γ · ${nombreFuturo} − Q(s,a) ]</div>
      <p>Estaba en <b>(${p1.f + 1},${p1.c + 1})</b>, eligió <b>${ACCIONES[d.a].flecha} ${ACCIONES[d.a].nombre}</b>,
         llegó a <b>(${p2.f + 1},${p2.c + 1})</b> y recibió <span class="rec">r = ${fmt(d.r)}</span>.</p>
      <div class="ecuacion">objetivo = <span class="rec">${fmt(d.r)}</span> + ${futuro} = <b>${fmt(d.objetivo)}</b></div>
      <div class="ecuacion">error δ = ${fmt(d.objetivo)} − <span class="num">${fmt(d.qAntes)}</span> = <span class="err">${fmt(d.error)}</span></div>
      <div class="ecuacion">Q nuevo = <span class="num">${fmt(d.qAntes)}</span> + ${fmt(d.alpha)} · <span class="err">${fmt(d.error)}</span> = <b>${fmt(d.qDespues)}</b></div>
      <p class="nota">${sarsa ? "SARSA usa el valor de la acción que de verdad hará después (incluida la exploración)."
                              : "Q-Learning usa el valor de la MEJOR acción siguiente, aunque luego explore."}
      El error δ dice cuánto se equivocaba; α decide qué parte de ese error corrige.</p>`;
  }
  if (html !== ultimaFormulaHtml) { $("formula").innerHTML = html; ultimaFormulaHtml = html; }
}

/* ---------------------------------------------------------------------
   GRÁFICA de éxito (media móvil)
   --------------------------------------------------------------------- */
const grafica = $("grafica");
const gctx = grafica.getContext("2d");

/* Ajusta la resolución de la gráfica. */
function ajustarGrafica() {
  const dpr = window.devicePixelRatio || 1;
  grafica.width = grafica.clientWidth * dpr;
  grafica.height = grafica.clientHeight * dpr;
  gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/* Dibuja el % de éxito por episodio (media móvil) para ver la curva de aprendizaje. */
let ultimoLargoGrafica = -1;
function dibujarGrafica() {
  const h = ui.agente.historial;
  if (h.length === ultimoLargoGrafica) return;
  ultimoLargoGrafica = h.length;
  const W = grafica.clientWidth, H = grafica.clientHeight;
  gctx.clearRect(0, 0, W, H);
  const area = { x: 34, y: 18, w: W - 44, h: H - 34 };
  gctx.font = "11px Segoe UI, sans-serif";
  gctx.fillStyle = "#63748a";
  gctx.fillText("% de episodios que llegan a la meta", area.x, 11);
  for (const p of [0, 50, 100]) {
    const y = area.y + area.h - (p / 100) * area.h;
    gctx.strokeStyle = "#e3ecf3";
    gctx.beginPath(); gctx.moveTo(area.x, y); gctx.lineTo(area.x + area.w, y); gctx.stroke();
    gctx.fillText(p + "%", 2, y + 4);
  }
  if (h.length < 2) {
    gctx.fillText("Entrena para ver la curva", area.x + area.w / 2 - 60, area.y + area.h / 2);
    return;
  }
  const ventana = Math.max(1, Math.min(100, Math.floor(h.length / 10)));
  const puntos = [];
  let suma = 0;
  for (let i = 0; i < h.length; i++) {
    suma += h[i].exito ? 1 : 0;
    if (i >= ventana) suma -= h[i - ventana].exito ? 1 : 0;
    puntos.push(suma / Math.min(i + 1, ventana));
  }
  const paso = Math.max(1, Math.floor(puntos.length / area.w));
  gctx.strokeStyle = "#2f7fd1";
  gctx.lineWidth = 2;
  gctx.beginPath();
  for (let i = 0; i < puntos.length; i += paso) {
    const x = area.x + (i / (puntos.length - 1)) * area.w;
    const y = area.y + area.h - puntos[i] * area.h;
    i === 0 ? gctx.moveTo(x, y) : gctx.lineTo(x, y);
  }
  gctx.stroke();
  gctx.fillText(`${h.length.toLocaleString("es")} episodios`, area.x + area.w - 80, H - 2);
}

/* ---------------------------------------------------------------------
   GUARDAR / CARGAR el agente (archivo JSON)
   --------------------------------------------------------------------- */

/* Descarga la tabla Q y el mapa en un archivo .json. */
function guardar() {
  const datos = { juego: "lago-congelado", mapa: ui.env.filas, agente: ui.agente.exportar() };
  const blob = new Blob([JSON.stringify(datos)], { type: "application/json" });
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(blob);
  enlace.download = `lago-agente-${ui.env.n}x${ui.env.n}.json`;
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}

/* Lee un archivo .json guardado y restaura el mapa y la tabla Q. */
function cargar(archivo) {
  const lector = new FileReader();
  lector.onload = () => {
    try {
      const d = JSON.parse(lector.result);
      ui.mapaAzar = d.mapa;
      const n = d.mapa.length;
      $("selMapa").value = MAPAS_FIJOS.clasico4.filas.join() === d.mapa.join() ? "clasico4"
                        : MAPAS_FIJOS.clasico8.filas.join() === d.mapa.join() ? "clasico8"
                        : (n === 6 ? "azar6" : "azar8");
      crearAmbiente();
      ui.env.filas = d.mapa;
      ui.agente.importar(d.agente);
      mensaje(`Agente cargado (${ui.agente.epocas} épocas de experiencia).`);
    } catch (e) {
      mensaje("No se pudo cargar: " + e.message);
    }
  };
  lector.readAsText(archivo);
}

/* ---------------------------------------------------------------------
   CONEXIÓN de botones, teclado y arranque
   --------------------------------------------------------------------- */

/* Engancha cada control con su función. */
function conectarControles() {
  $("btnEntrenar").onclick = entrenarRapido;
  $("btnVerEntreno").onclick = verEntrenamiento;
  $("btnVerAgente").onclick = verAgente;
  $("btnJugar").onclick = jugarTu;
  $("btnDetener").onclick = () => { detener(); mensaje("Detenido."); };
  $("btnReiniciar").onclick = reiniciarAgente;
  $("btnGuardar").onclick = guardar;
  $("inCargar").onchange = e => e.target.files[0] && cargar(e.target.files[0]);
  $("btnNuevoMapa").onclick = () => {
    if (!$("selMapa").value.startsWith("azar")) $("selMapa").value = "azar6";
    ui.mapaAzar = null;
    crearAmbiente();
    reiniciarAgente();
  };
  $("selMapa").onchange = () => { ui.mapaAzar = null; crearAmbiente(); reiniciarAgente(); };
  $("selResbalon").onchange = crearAmbiente;
  $("selRecompensas").onchange = crearAmbiente;
  $("selAlgoritmo").onchange = aplicarParametrosAgente;
  for (const id of ["inEpocas", "inAlpha", "inGamma", "inEpsilon", "inDecaimiento", "inVelocidad"]) {
    $(id).oninput = aplicarParametrosAgente;
  }
  for (const b of document.querySelectorAll("#flechas button")) b.onclick = () => pasoManual(+b.dataset.a);
  const teclas = { ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2, ArrowUp: 3 };
  window.addEventListener("keydown", e => {
    if (ui.modo === "manual" && e.key in teclas) { e.preventDefault(); pasoManual(teclas[e.key]); }
  });
  window.addEventListener("resize", ajustarLienzo);
}

/* Arranque de la página. */
leerParametros();
conectarControles();
crearAmbiente();
requestAnimationFrame(bucle);
