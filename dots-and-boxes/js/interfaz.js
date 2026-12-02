/* =====================================================================
   INTERFAZ · Dots and Boxes
   ---------------------------------------------------------------------
   Todo lo visual: dibuja el tablero, recibe los clics, conecta botones
   y paneles, y muestra qué piensa la IA y cómo cambian sus pesos.
   Las reglas están en ambiente.js y el aprendizaje en agente.js.
   ===================================================================== */

const EPOCAS = [100, 500, 1000, 3000, 10000, 30000, 100000];
const TIPOS = [
  { valor: "humano", nombre: "Tú" },
  { valor: "ia", nombre: "IA (aprende)" },
  { valor: "basico", nombre: "Básico (reglas)" },
  { valor: "aleatorio", nombre: "Aleatorio" },
];
const $ = id => document.getElementById(id);

/* Estado de la interfaz. */
const ui = {
  agente: new AgenteLineal(),
  partida: null,
  modo: "partida",          // partida | entrenando | viendo | evaluando
  porHacer: 0, total: 0,    // épocas pendientes del modo actual
  acumuladoMs: 0, ultimoTiempo: 0,
  ultimaDecision: null,     // última jugada de la IA con sus opciones (para "qué piensa")
  ultimaFormula: null,      // último detalle de aprendizaje
  hover: -1,                // línea bajo el ratón
  cacheEval: { clave: "", opciones: [] },
  eval: null,               // evaluación en curso
};

/* ---------------------------------------------------------------------
   PARÁMETROS
   --------------------------------------------------------------------- */

/* Lee los controles y escribe los valores al lado de cada deslizador. */
function leerParametros() {
  const p = {
    epocas: EPOCAS[+$("inEpocas").value - 1],
    alpha: +$("inAlpha").value, gamma: +$("inGamma").value,
    epsilon: +$("inEpsilon").value, decaimiento: +$("inDecaimiento").value,
    velocidad: +$("inVelocidad").value,
  };
  $("vEpocas").textContent = p.epocas.toLocaleString("es");
  $("vAlpha").textContent = p.alpha.toFixed(3);
  $("vGamma").textContent = p.gamma.toFixed(2);
  $("vEpsilon").textContent = p.epsilon.toFixed(2);
  $("vDecaimiento").textContent = p.decaimiento.toFixed(4);
  $("vVelocidad").textContent = p.velocidad > 30 ? "máxima" : p.velocidad + " jugadas/s";
  return p;
}

/* Pasa α, γ y el decaimiento al agente (sin borrar lo aprendido). */
function aplicarParametros() {
  const p = leerParametros(), a = ui.agente;
  a.alpha = p.alpha; a.gamma = p.gamma; a.decaimiento = p.decaimiento;
  if (a.partidas === 0) a.epsilon = p.epsilon;
}

/* Nombre para mostrar de un jugador según su tipo. */
function nombreJugador(partida, j) {
  const tipo = partida.jugadores[j];
  if (tipo === "humano") return partida.jugadores[3 - j] === "humano" ? `Jugador ${j}` : "Tú";
  return { ia: "IA", basico: "Básico", aleatorio: "Aleatorio" }[tipo];
}

/* ---------------------------------------------------------------------
   MODOS: partida normal, entrenar, ver entrenamiento, evaluar
   --------------------------------------------------------------------- */

/* Cambia de modo y marca el botón correspondiente. */
function ponerModo(modo) {
  ui.modo = modo;
  $("btnEntrenar").classList.toggle("activo", modo === "entrenando");
  $("btnVerEntreno").classList.toggle("activo", modo === "viendo");
  $("btnEvaluar").classList.toggle("activo", modo === "evaluando");
}

/* Empieza una partida con los jugadores y el tamaño elegidos. */
function nuevaPartida() {
  aplicarParametros();
  ponerModo("partida");
  const jugadores = { 1: $("selJ1").value, 2: $("selJ2").value };
  ui.partida = new Partida(+$("selTamano").value, jugadores, ui.agente, $("chkAprendeJugando").checked);
  ui.ultimaDecision = null;
  ui.acumuladoMs = 0;
  anunciarTurno();
}

/* Entrenamiento rápido: muchas partidas por cuadro sin dibujarlas. */
function entrenar() {
  aplicarParametros();
  ui.porHacer = ui.total = leerParametros().epocas;
  ponerModo("entrenando");
  mensaje(`⚡ Entrenando ${ui.total.toLocaleString("es")} partidas en ${$("selTamanoEntreno").value}×${$("selTamanoEntreno").value}…`);
}

/* Elige el rival de la próxima partida de entrenamiento. */
function rivalDeEntreno() {
  const r = $("selRival").value;
  return r === "mezcla" ? (Math.random() < 0.5 ? "ia" : "basico") : r;
}

/* Ver el entrenamiento: partidas de entrenamiento dibujadas jugada a jugada. */
function verEntrenamiento() {
  aplicarParametros();
  ui.porHacer = ui.total = leerParametros().epocas;
  ponerModo("viendo");
  empezarPartidaVista();
}

/* Prepara la siguiente partida que se verá durante "Ver entrenamiento". */
function empezarPartidaVista() {
  const rival = rivalDeEntreno();
  const iaEs = Math.random() < 0.5 ? 1 : 2;
  const jugadores = rival === "ia" ? { 1: "ia", 2: "ia" } : { [iaEs]: "ia", [3 - iaEs]: rival };
  ui.partida = new Partida(+$("selTamanoEntreno").value, jugadores, ui.agente, true);
  ui.partida.iaEs = iaEs;
  mensaje(`👀 Entrenando contra <b>${rival === "ia" ? "sí misma" : rival}</b>: explora (ε = ${ui.agente.epsilon.toFixed(2)}) y aprende en cada jugada.`);
}

/* Evaluar: juega contra los rivales fijos sin explorar ni aprender. */
function iniciarEvaluacion() {
  ponerModo("evaluando");
  const n = +$("selTamano").value;
  ui.eval = { n, cola: [], resultados: { basico: [0, 0, 0], aleatorio: [0, 0, 0] } };
  const cuantas = n === 9 ? 20 : 50;
  for (const rival of ["basico", "aleatorio"]) for (let i = 0; i < cuantas; i++) ui.eval.cola.push(rival);
  ui.porHacer = ui.total = ui.eval.cola.length;
  mensaje(`🏁 Evaluando en ${n}×${n} contra Básico y Aleatorio…`);
}

/* Detiene entrenamiento / evaluación y vuelve a una partida normal. */
function detener() {
  ui.porHacer = 0;
  if (ui.modo !== "partida") { mensaje("Detenido."); nuevaPartida(); }
}

/* ---------------------------------------------------------------------
   BUCLE PRINCIPAL
   --------------------------------------------------------------------- */

/* Avanza el modo activo ~60 veces por segundo y redibuja. */
function bucle(t) {
  const dt = Math.min(100, t - (ui.ultimoTiempo || t));
  ui.ultimoTiempo = t;
  const inicio = performance.now();

  if (ui.modo === "entrenando") {
    const n = +$("selTamanoEntreno").value;
    while (ui.porHacer > 0 && performance.now() - inicio < 14) {
      entrenarPartida(ui.agente, n, rivalDeEntreno());
      ui.porHacer--;
    }
    if (ui.porHacer === 0) { mensaje("¡Entrenamiento terminado! Juega una partida o pulsa <b>Evaluar</b>."); nuevaPartida(); }
  } else if (ui.modo === "evaluando") {
    while (ui.eval.cola.length && performance.now() - inicio < 14) jugarUnaEvaluacion();
    ui.porHacer = ui.eval.cola.length;
    if (!ui.eval.cola.length) terminarEvaluacion();
  } else if (ui.partida && !ui.partida.tab.terminado && !ui.partida.turnoHumano()) {
    const v = leerParametros().velocidad;
    if (v > 30) {
      while (ui.partida && !ui.partida.tab.terminado && !ui.partida.turnoHumano() && performance.now() - inicio < 12) jugarTurnoMaquina();
    } else {
      ui.acumuladoMs += dt;
      if (ui.acumuladoMs >= 1000 / v) { ui.acumuladoMs = 0; jugarTurnoMaquina(); }
    }
  }

  dibujarTablero();
  actualizarPaneles();
  requestAnimationFrame(bucle);
}

/* Juega la jugada de una máquina (IA, básico o aleatorio). */
function jugarTurnoMaquina() {
  const res = ui.partida.paso();
  registrarJugada(res);
}

/* Después de cualquier jugada: guarda lo que pensó la IA, explica y revisa el final. */
function registrarJugada(res) {
  if (res.tipo === "ia") ui.ultimaDecision = res;
  if (ui.partida.ultimaFormula) ui.ultimaFormula = ui.partida.ultimaFormula;
  const p = ui.partida, quien = nombreJugador(p, res.jugador);
  if (res.cerradas.length) mensaje(`✅ <b>${quien}</b> cerró ${res.cerradas.length} caja${res.cerradas.length > 1 ? "s" : ""} y vuelve a jugar.`);
  if (p.tab.terminado) return finDePartida();
  if (!res.cerradas.length) anunciarTurno();
}

/* Mensaje de a quién le toca. */
function anunciarTurno() {
  const p = ui.partida;
  if (ui.modo === "viendo") return;
  mensaje(p.turnoHumano() ? `Turno de <b>${nombreJugador(p, p.tab.turno)}</b>: haz clic entre dos puntos.`
                          : `Juega <b>${nombreJugador(p, p.tab.turno)}</b>…`);
}

/* Fin de una partida: anuncia el ganador; en "ver entrenamiento" sigue con la próxima. */
function finDePartida() {
  const p = ui.partida, g = p.tab.ganador();
  const texto = g === 0 ? `Empate ${p.tab.puntos[1]} a ${p.tab.puntos[2]}.`
                        : `🏆 Ganó <b>${nombreJugador(p, g)}</b> ${p.tab.puntos[g]} a ${p.tab.puntos[3 - g]}.`;
  if (ui.modo === "viendo") {
    const iaEs = p.iaEs;
    const resultado = g === 0 ? 0 : (g === iaEs ? 1 : -1);
    ui.agente.terminarPartida(resultado, p.tab.puntos[iaEs] - p.tab.puntos[3 - iaEs]);
    ui.porHacer--;
    if (ui.porHacer > 0) {
      mensaje(texto + " Siguiente partida…");
      // el tablero final se queda a la vista un momento y luego empieza la siguiente
      setTimeout(() => { if (ui.modo === "viendo") empezarPartidaVista(); }, 700);
      return;
    }
    mensaje(texto + " Terminó el entrenamiento que estabas viendo.");
    ponerModo("partida");
    return;
  }
  mensaje(texto + " Pulsa <b>Nueva partida</b> para jugar otra.");
}

/* Una partida de evaluación (sin aprender). */
function jugarUnaEvaluacion() {
  const rival = ui.eval.cola.pop(), n = ui.eval.n;
  const iaEs = ui.eval.cola.length % 2 ? 1 : 2;
  const p = new Partida(n, { [iaEs]: "ia", [3 - iaEs]: rival }, ui.agente, false);
  while (!p.tab.terminado) p.paso();
  const g = p.tab.ganador();
  ui.eval.resultados[rival][g === iaEs ? 0 : g === 0 ? 1 : 2]++;
}

/* Muestra el resultado de la evaluación. */
function terminarEvaluacion() {
  const r = ui.eval.resultados, n = ui.eval.n;
  const linea = (nombre, v) => {
    const tot = v[0] + v[1] + v[2];
    return `contra <b>${nombre}</b>: gana <b>${Math.round(100 * v[0] / tot)}%</b> (${v[0]} G · ${v[1]} E · ${v[2]} P)`;
  };
  $("evaluacion").innerHTML = `Evaluación en ${n}×${n}, sin explorar:<br>${linea("Básico", r.basico)}<br>${linea("Aleatorio", r.aleatorio)}`;
  mensaje("Evaluación terminada (mira el panel de progreso).");
  nuevaPartida();
}

/* ---------------------------------------------------------------------
   DIBUJO DEL TABLERO
   --------------------------------------------------------------------- */
const lienzo = $("lienzo");
const ctx = lienzo.getContext("2d");

/* Resolución nítida según el tamaño real en pantalla. */
function ajustarLienzo() {
  const lado = lienzo.parentElement.clientWidth, dpr = window.devicePixelRatio || 1;
  lienzo.width = lado * dpr; lienzo.height = lado * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ajustarGrafica();
}

/* Medidas del tablero: margen y distancia entre puntos. */
function medidas() {
  const lado = lienzo.clientWidth, n = ui.partida.tab.n, m = lado * 0.07;
  return { lado, n, m, esp: (lado - 2 * m) / n };
}

/* Extremos (x1, y1, x2, y2) de una línea en píxeles. */
function extremos(linea) {
  const { m, esp } = medidas();
  const g = ui.partida.tab.geometria[linea];
  const x = m + g.c * esp, y = m + g.f * esp;
  return g.tipo === "h" ? [x, y, x + esp, y] : [x, y, x, y + esp];
}

/* Valores Q de todas las líneas libres para el jugador de turno (con memoria para no recalcular). */
function evaluacionActual() {
  const tab = ui.partida.tab, clave = tab.n + "-" + tab.jugadas + "-" + tab.turno + "-" + ui.agente.partidas;
  if (ui.cacheEval.clave !== clave) {
    ui.cacheEval = { clave, opciones: tab.terminado ? [] : ui.agente.evaluar(tab) };
  }
  return ui.cacheEval.opciones;
}

/* Color de verde (mejor) a rojo (peor) según la posición entre el mínimo y el máximo. */
function colorRelativo(v, min, max) {
  const t = max > min ? (v - min) / (max - min) : 0.5;
  const r = Math.round(220 - 170 * t), g = Math.round(80 + 100 * t), b = Math.round(70 + 30 * t);
  return `rgb(${r},${g},${b})`;
}

/* Dibuja cajas, líneas (trazadas, libres y la del ratón), puntos y la última jugada. */
function dibujarTablero() {
  if (!ui.partida) return;
  const tab = ui.partida.tab, { lado, n, m, esp } = medidas();
  ctx.clearRect(0, 0, lado, lado);
  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(0, 0, lado, lado);

  // cajas ganadas
  const colores = { 1: "rgba(59,111,216,.18)", 2: "rgba(232,116,59,.2)" };
  const textos = { 1: "#3b6fd8", 2: "#e8743b" };
  for (let b = 0; b < tab.nCajas; b++) {
    const dueno = tab.duenos[b];
    if (!dueno) continue;
    const f = Math.floor(b / n), c = b % n, x = m + c * esp, y = m + f * esp;
    ctx.fillStyle = colores[dueno];
    ctx.fillRect(x + 3, y + 3, esp - 6, esp - 6);
    ctx.fillStyle = textos[dueno];
    ctx.font = `700 ${Math.max(10, esp * 0.28)}px Segoe UI, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(nombreJugador(ui.partida, dueno).slice(0, 3).toUpperCase(), x + esp / 2, y + esp / 2);
    ctx.textBaseline = "alphabetic";
  }

  // líneas libres (con color de Q si se pidió)
  const verQ = $("chkQ").checked, verNum = $("chkNumeros").checked;
  const opciones = (verQ || verNum) ? evaluacionActual() : [];
  const qDe = new Map(opciones.map(o => [o.linea, o.q]));
  const qs = opciones.map(o => o.q), qMin = Math.min(...qs), qMax = Math.max(...qs);
  const grosor = Math.max(3, esp * 0.09);
  for (let l = 0; l < tab.nLineas; l++) {
    if (tab.lineas[l]) continue;
    const [x1, y1, x2, y2] = extremos(l);
    ctx.lineCap = "round";
    if (verQ && qDe.has(l)) {
      ctx.strokeStyle = colorRelativo(qDe.get(l), qMin, qMax);
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = grosor * 0.4;          // más finas que las trazadas, para no confundirlas
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = "#d9cfbd";
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
    }
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.globalAlpha = 1; ctx.setLineDash([]);
    if (verNum && qDe.has(l) && esp >= 45) {
      ctx.fillStyle = "#2a2520";
      ctx.font = `${Math.max(9, esp * 0.16)}px Consolas, monospace`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(qDe.get(l).toFixed(1), (x1 + x2) / 2, (y1 + y2) / 2);
      ctx.textBaseline = "alphabetic";
    }
  }

  // línea bajo el ratón (solo en turno humano)
  if (ui.hover >= 0 && ui.partida.turnoHumano() && !tab.lineas[ui.hover]) {
    const [x1, y1, x2, y2] = extremos(ui.hover);
    ctx.strokeStyle = tab.turno === 1 ? "rgba(59,111,216,.45)" : "rgba(232,116,59,.45)";
    ctx.lineWidth = grosor; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  // líneas trazadas
  for (let l = 0; l < tab.nLineas; l++) {
    const j = tab.lineas[l];
    if (!j) continue;
    const [x1, y1, x2, y2] = extremos(l);
    if (l === tab.ultima) {                                    // brillo de la última jugada
      ctx.strokeStyle = "rgba(245,200,60,.7)";
      ctx.lineWidth = grosor * 2.2; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.strokeStyle = j === 1 ? "#3b6fd8" : "#e8743b";
    ctx.lineWidth = grosor; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  // puntos
  ctx.fillStyle = "#2a2520";
  const r = Math.max(3, esp * 0.07);
  for (let f = 0; f <= n; f++) for (let c = 0; c <= n; c++) {
    ctx.beginPath(); ctx.arc(m + c * esp, m + f * esp, r, 0, Math.PI * 2); ctx.fill();
  }
}

/* Busca la línea libre más cercana al ratón (o -1 si no hay ninguna cerca). */
function lineaEn(px, py) {
  const tab = ui.partida.tab, { esp } = medidas();
  let mejor = -1, dMin = esp * 0.32;
  for (let l = 0; l < tab.nLineas; l++) {
    if (tab.lineas[l]) continue;
    const [x1, y1, x2, y2] = extremos(l);
    // distancia del ratón al segmento (sin contar los puntos de las puntas)
    const t = Math.max(0.1, Math.min(0.9, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / (esp * esp)));
    const d = Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
    if (d < dMin) { dMin = d; mejor = l; }
  }
  return mejor;
}

/* Clic del humano: traza la línea si es su turno. */
function clicEnTablero(e) {
  if (ui.modo !== "partida" || !ui.partida.turnoHumano()) return;
  const r = lienzo.getBoundingClientRect();
  const l = lineaEn(e.clientX - r.left, e.clientY - r.top);
  if (l < 0) return;
  const res = ui.partida.paso(l);
  ui.hover = -1;
  registrarJugada(res);
}

/* ---------------------------------------------------------------------
   PANELES
   --------------------------------------------------------------------- */

/* Formatea números cortos. */
function fmt(x) { return (Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2)).replace(/^-0\.00$/, "0.00"); }

/* Mensaje bajo el tablero. */
function mensaje(html) { $("mensaje").innerHTML = html; }

/* Nombre corto de una línea: horizontal o vertical y su posición. */
function nombreLinea(tab, l) {
  const g = tab.geometria[l];
  return (g.tipo === "h" ? "━ " : "┃ ") + `(${g.f + 1},${g.c + 1})`;
}

/* Refresca marcador, estadísticas, gráfica y paneles de explicación. */
function actualizarPaneles() {
  const p = ui.partida;
  if (p) {
    $("nombre1").textContent = nombreJugador(p, 1);
    $("nombre2").textContent = nombreJugador(p, 2);
    $("puntos1").textContent = p.tab.puntos[1];
    $("puntos2").textContent = p.tab.puntos[2];
    $("marcador1").classList.toggle("activo", !p.tab.terminado && p.tab.turno === 1);
    $("marcador2").classList.toggle("activo", !p.tab.terminado && p.tab.turno === 2);
    $("turno").textContent = p.tab.terminado ? "Fin" : `Turno de ${nombreJugador(p, p.tab.turno)}`;
  }
  const a = ui.agente, ult = a.historial.slice(-100);
  $("stPartidas").textContent = a.partidas.toLocaleString("es");
  $("stEpsilon").textContent = a.epsilon.toFixed(3);
  $("stVictorias").textContent = ult.length ? Math.round(100 * ult.filter(h => h.resultado === 1).length / ult.length) + "%" : "0%";
  $("stDiferencia").textContent = ult.length ? fmt(ult.reduce((s, h) => s + h.diferencia, 0) / ult.length) : "0";
  $("barraProgreso").style.width = (ui.total ? 100 * (1 - ui.porHacer / ui.total) : 0).toFixed(1) + "%";
  actualizarPesos();
  actualizarPensamiento();
  actualizarFormula();
  dibujarGrafica();
}

/* Panel de pesos: una barra por característica (azul = le gusta, rojo = la evita). */
let htmlPesos = "";
function actualizarPesos() {
  const w = ui.agente.w, tope = Math.max(0.5, ...w.map(Math.abs));
  let html = "";
  CARACTERISTICAS.forEach((c, i) => {
    const ancho = Math.abs(w[i]) / tope * 50, izq = w[i] >= 0 ? 50 : 50 - ancho;
    const color = w[i] >= 0 ? "var(--j1)" : "var(--rojo)";
    html += `<div class="fila-peso"><span>${c.nombre}<small>${c.ayuda}</small></span>
      <span class="barra"><i style="left:${izq}%;width:${ancho}%;background:${color}"></i></span>
      <b style="text-align:right">${fmt(w[i])}</b></div>`;
  });
  if (html !== htmlPesos) { $("pesos").innerHTML = html; htmlPesos = html; }
}

/* Panel "qué piensa": las 6 mejores jugadas de la última decisión de la IA con sus características. */
let htmlPensamiento = "";
function actualizarPensamiento() {
  const d = ui.ultimaDecision;
  let html;
  if (!d || !d.opciones) {
    html = `<p class="nota">Cuando juegue la IA verás aquí las jugadas que consideró, cuánto vale cada una (Q) y por qué.</p>`;
  } else {
    const tab = ui.partida.tab;
    html = d.exploro
      ? `<span class="insignia explora">🎲 Exploró: eligió una línea al azar (ε = ${ui.agente.epsilon.toFixed(2)})</span>`
      : `<span class="insignia explota">🎯 Explotó: eligió la línea con mayor Q</span>`;
    html += `<span class="nota">Consideró ${d.opciones.length} líneas. Las mejores:</span>
      <table class="tabla"><tr><th>Línea</th><th>Q = w·φ</th><th>Cierra</th><th>Regala</th><th>Cadena regalada</th><th>Sigue capturando</th></tr>`;
    const mostrar = d.opciones.slice(0, 6);
    if (!mostrar.some(o => o.linea === d.linea)) mostrar.push(d.opciones.find(o => o.linea === d.linea));
    for (const o of mostrar) {
      html += `<tr class="${o.linea === d.linea ? "elegida" : ""}"><td>${nombreLinea(tab, o.linea)}${o.linea === d.linea ? " ⭐" : ""}</td>
        <td>${fmt(o.q)}</td><td>${o.phi[1]}</td><td>${o.phi[2]}</td><td>${Math.round(o.phi[3] * 5)}</td><td>${Math.round(o.phi[6] * 5)}</td></tr>`;
    }
    html += `</table>`;
  }
  if (html !== htmlPensamiento) { $("pensamiento").innerHTML = html; htmlPensamiento = html; }
}

/* Panel de la fórmula: el error TD y cómo cambió cada peso en la última actualización. */
let htmlFormula = "";
function actualizarFormula() {
  const d = ui.ultimaFormula;
  let html;
  if (!d) {
    html = `<div class="ecuacion">Q(s,a) = w · φ(s,a)</div>
      <div class="ecuacion">w ← w + α · [ r + γ · max Q(s',·) − Q(s,a) ] · φ(s,a)</div>
      <p class="nota">Cuando la IA aprenda (Entrenar, Ver entrenamiento o jugando contigo con la opción activada)
      aquí verás la cuenta con los números reales.</p>`;
  } else {
    const futuro = d.terminal ? "0 (fin de la partida)" : `${fmt(d.gamma)} · <span class="num">${fmt(d.maxQsig)}</span>`;
    html = `<div class="ecuacion">objetivo = r + γ · max Q(s',·) = <span class="rec">${fmt(d.r)}</span> + ${futuro} = <b>${fmt(d.objetivo)}</b></div>
      <div class="ecuacion">error δ = objetivo − Q(s,a) = ${fmt(d.objetivo)} − <span class="num">${fmt(d.qAntes)}</span> = <span class="err">${fmt(d.error)}</span></div>
      <p class="nota"><b>r</b> = cajas que ganó con esa jugada − cajas que el rival ganó antes de su siguiente turno.
      Cada peso cambia en α · δ · φ (solo cambian los de las características que no valen 0):</p>
      <table class="tabla"><tr><th>Característica</th><th>φ</th><th>w antes</th><th>cambio</th><th>w después</th></tr>`;
    CARACTERISTICAS.forEach((c, i) => {
      if (!d.phi[i]) return;
      const cambio = d.wDespues[i] - d.wAntes[i];
      html += `<tr><td style="text-align:left">${c.nombre}</td><td>${fmt(d.phi[i])}</td><td>${fmt(d.wAntes[i])}</td>
        <td class="${cambio >= 0 ? "sube" : "baja"}">${cambio >= 0 ? "+" : ""}${cambio.toFixed(4)}</td><td>${fmt(d.wDespues[i])}</td></tr>`;
    });
    html += `</table>`;
  }
  if (html !== htmlFormula) { $("formula").innerHTML = html; htmlFormula = html; }
}

/* ---------------------------------------------------------------------
   GRÁFICA de victorias durante el entrenamiento
   --------------------------------------------------------------------- */
const grafica = $("grafica");
const gctx = grafica.getContext("2d");

/* Resolución nítida de la gráfica. */
function ajustarGrafica() {
  const dpr = window.devicePixelRatio || 1;
  grafica.width = grafica.clientWidth * dpr; grafica.height = grafica.clientHeight * dpr;
  gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/* Media móvil del % de victorias en las partidas de entrenamiento. */
let largoGrafica = -1;
function dibujarGrafica() {
  const h = ui.agente.historial;
  if (h.length === largoGrafica) return;
  largoGrafica = h.length;
  const W = grafica.clientWidth, H = grafica.clientHeight, area = { x: 34, y: 18, w: W - 44, h: H - 34 };
  gctx.clearRect(0, 0, W, H);
  gctx.font = "11px Segoe UI, sans-serif";
  gctx.fillStyle = "#7a6f62";
  gctx.fillText("% de partidas de entrenamiento ganadas", area.x, 11);
  for (const p of [0, 50, 100]) {
    const y = area.y + area.h - p / 100 * area.h;
    gctx.strokeStyle = "#efe8da";
    gctx.beginPath(); gctx.moveTo(area.x, y); gctx.lineTo(area.x + area.w, y); gctx.stroke();
    gctx.fillText(p + "%", 2, y + 4);
  }
  if (h.length < 2) { gctx.fillText("Entrena para ver la curva", area.x + area.w / 2 - 60, area.y + area.h / 2); return; }
  const ventana = Math.max(1, Math.min(200, Math.floor(h.length / 10)));
  const puntos = [];
  let suma = 0;
  for (let i = 0; i < h.length; i++) {
    suma += h[i].resultado === 1 ? 1 : 0;
    if (i >= ventana) suma -= h[i - ventana].resultado === 1 ? 1 : 0;
    puntos.push(suma / Math.min(i + 1, ventana));
  }
  const paso = Math.max(1, Math.floor(puntos.length / area.w));
  gctx.strokeStyle = "#5b4bc4"; gctx.lineWidth = 2;
  gctx.beginPath();
  for (let i = 0; i < puntos.length; i += paso) {
    const x = area.x + i / (puntos.length - 1) * area.w, y = area.y + area.h - puntos[i] * area.h;
    i === 0 ? gctx.moveTo(x, y) : gctx.lineTo(x, y);
  }
  gctx.stroke();
}

/* ---------------------------------------------------------------------
   GUARDAR / CARGAR pesos
   --------------------------------------------------------------------- */

/* Descarga los pesos en un .json */
function guardar() {
  const blob = new Blob([JSON.stringify({ juego: "dots-and-boxes", agente: ui.agente.exportar() })], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "dots-and-boxes-pesos.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

/* Carga pesos desde un .json */
function cargar(archivo) {
  const lector = new FileReader();
  lector.onload = () => {
    try {
      ui.agente.importar(JSON.parse(lector.result).agente);
      mensaje(`Pesos cargados (${ui.agente.partidas.toLocaleString("es")} partidas de experiencia).`);
    } catch (e) { mensaje("No se pudo cargar: " + e.message); }
  };
  lector.readAsText(archivo);
}

/* ---------------------------------------------------------------------
   CONEXIÓN de controles y arranque
   --------------------------------------------------------------------- */

/* Llena los selectores de jugadores y engancha cada control con su función. */
function conectarControles() {
  for (const [id, def] of [["selJ1", "humano"], ["selJ2", "ia"]]) {
    $(id).innerHTML = TIPOS.map(t => `<option value="${t.valor}">${t.nombre}</option>`).join("");
    $(id).value = def;
  }
  $("btnNueva").onclick = nuevaPartida;
  $("btnEntrenar").onclick = entrenar;
  $("btnVerEntreno").onclick = verEntrenamiento;
  $("btnEvaluar").onclick = iniciarEvaluacion;
  $("btnDetener").onclick = detener;
  $("btnReiniciar").onclick = () => { ui.agente.reiniciar(+$("inEpsilon").value); ui.ultimaFormula = null; ui.ultimaDecision = null;
                                      $("evaluacion").innerHTML = "Pesos en cero: la IA juega al azar."; nuevaPartida(); };
  $("btnGuardar").onclick = guardar;
  $("inCargar").onchange = e => e.target.files[0] && cargar(e.target.files[0]);
  for (const id of ["selTamano", "selJ1", "selJ2"]) $(id).onchange = nuevaPartida;
  for (const id of ["inEpocas", "inAlpha", "inGamma", "inEpsilon", "inDecaimiento", "inVelocidad"]) $(id).oninput = aplicarParametros;
  lienzo.addEventListener("mousemove", e => {
    if (ui.modo !== "partida" || !ui.partida.turnoHumano()) { ui.hover = -1; return; }
    const r = lienzo.getBoundingClientRect();
    ui.hover = lineaEn(e.clientX - r.left, e.clientY - r.top);
  });
  lienzo.addEventListener("mouseleave", () => { ui.hover = -1; });
  lienzo.addEventListener("click", clicEnTablero);
  window.addEventListener("resize", ajustarLienzo);
}

/* Arranque de la página. */
leerParametros();
conectarControles();
ajustarLienzo();
nuevaPartida();
requestAnimationFrame(bucle);
