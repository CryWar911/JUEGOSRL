/* =====================================================================
   AGENTE · Aprendizaje por refuerzo con aproximación lineal
   ---------------------------------------------------------------------
   En un tablero de 9x9 hay 180 líneas: 2^180 estados posibles. ¡No cabe
   una tabla Q! Por eso el agente NO memoriza tableros: describe cada
   jugada posible con unas pocas CARACTERÍSTICAS (¿cierra una caja?,
   ¿regala una cadena?…) y aprende cuánto PESA cada una:

        Q(s, a) = w · φ(s, a)          (w = pesos, φ = características)

   Como las características son las mismas en cualquier tamaño, lo que
   aprende en 3x3 también sirve en 6x6 y 9x9.
   ===================================================================== */

const CARACTERISTICAS = [
  { nombre: "Sesgo (constante)",              ayuda: "Siempre vale 1." },
  { nombre: "Cajas que cierra",               ayuda: "Cajas que completa con esta línea (0, 1 o 2)." },
  { nombre: "Cajas que regala",               ayuda: "Cajas que deja con 3 lados para el rival." },
  { nombre: "Cadena que regala",              ayuda: "Cuántas cajas seguidas podrá capturar el rival (÷5)." },
  { nombre: "Cajas que deja con 2 lados",     ayuda: "Cajas que quedan 'a punto' de regalarse más adelante." },
  { nombre: "Línea del borde",                ayuda: "1 si la línea está en el borde del tablero." },
  { nombre: "Cadena que sigue capturando",    ayuda: "Si cerró una caja, cuántas más puede capturar seguidas (÷5)." },
  { nombre: "Regala habiendo jugadas seguras", ayuda: "1 si regala cajas aunque había líneas que no regalaban nada." },
];
const N_CARACTERISTICAS = CARACTERISTICAS.length;

/* Calcula el vector de características φ de trazar `linea` en el tablero actual.
   `haySeguras` = si existe alguna línea que no regala nada (se calcula una vez por turno). */
function caracteristicas(tab, linea, haySeguras) {
  let cierra = 0, regala = 0, crea2 = 0;
  for (const b of tab.cajasDeLinea[linea]) {
    if (tab.lados[b] === 3) cierra++;
    else if (tab.lados[b] === 2) regala++;
    else if (tab.lados[b] === 1) crea2++;
  }
  const { cadena } = tab.simularCadena(linea);
  return [
    1,
    cierra,
    regala,
    cierra === 0 ? cadena / 5 : 0,
    crea2,
    tab.cajasDeLinea[linea].length === 1 ? 1 : 0,
    cierra > 0 ? cadena / 5 : 0,
    regala > 0 && haySeguras ? 1 : 0,
  ];
}

/* ¿Queda alguna línea que no regale cajas al rival? */
function hayJugadasSeguras(tab, libres) {
  return libres.some(l => !tab.regalaCaja(l));
}

class AgenteLineal {
  /* Pesos en cero: al principio todas las jugadas valen lo mismo (juega al azar). */
  constructor(p = {}) {
    this.alpha = p.alpha ?? 0.02;          // tasa de aprendizaje
    this.gamma = p.gamma ?? 0.9;           // descuento del futuro
    this.epsilon = p.epsilon ?? 0.3;       // probabilidad de explorar
    this.epsilonMin = 0.02;
    this.decaimiento = p.decaimiento ?? 0.998;
    this.reiniciar(this.epsilon);
  }

  /* Olvida todo: pesos en cero e historial vacío. */
  reiniciar(epsilon) {
    this.w = new Array(N_CARACTERISTICAS).fill(0);
    if (epsilon !== undefined) this.epsilon = epsilon;
    this.partidas = 0;
    this.historial = [];     // por partida de entrenamiento: { resultado, diferencia }
  }

  /* Q(s,a) = w · φ : el valor de una jugada es la suma de sus características por sus pesos. */
  valor(phi) {
    let v = 0;
    for (let i = 0; i < phi.length; i++) v += this.w[i] * phi[i];
    return v;
  }

  /* Evalúa TODAS las líneas libres: devuelve [{ linea, phi, q }] ordenadas de mejor a peor. */
  evaluar(tab) {
    const libres = tab.libres();
    const seguras = hayJugadasSeguras(tab, libres);
    return libres
      .map(linea => { const phi = caracteristicas(tab, linea, seguras); return { linea, phi, q: this.valor(phi) }; })
      .sort((a, b) => b.q - a.q);
  }

  /* epsilon-greedy: explora (línea al azar) o explota (la de mayor Q; si empatan, al azar). */
  elegir(tab, explorar = true) {
    const opciones = this.evaluar(tab);
    const maxQ = opciones[0].q;
    let eleccion, exploro = false;
    if (explorar && Math.random() < this.epsilon) {
      eleccion = opciones[Math.floor(Math.random() * opciones.length)];
      exploro = true;
    } else {
      const mejores = opciones.filter(o => o.q >= maxQ - 1e-9);
      eleccion = mejores[Math.floor(Math.random() * mejores.length)];
    }
    return { ...eleccion, maxQ, exploro, opciones };
  }

  /* APRENDER (descenso de gradiente sobre el error TD):
       objetivo = r + γ · max Q(s', ·)      (o solo r si terminó la partida)
       δ = objetivo − Q(s, a)
       w ← w + α · δ · φ(s, a)
     Devuelve los números para mostrar la cuenta en pantalla. */
  actualizar(phi, r, maxQsig, terminal) {
    const qAntes = this.valor(phi);
    const objetivo = r + (terminal ? 0 : this.gamma * maxQsig);
    const error = objetivo - qAntes;
    const wAntes = this.w.slice();
    for (let i = 0; i < phi.length; i++) this.w[i] += this.alpha * error * phi[i];
    return { phi, r, maxQsig, terminal, qAntes, objetivo, error, wAntes, wDespues: this.w.slice(),
             alpha: this.alpha, gamma: this.gamma };
  }

  /* Al final de cada partida de entrenamiento: explora un poco menos y lo anota. */
  terminarPartida(resultado, diferencia) {
    this.partidas++;
    this.historial.push({ resultado, diferencia });
    this.epsilon = Math.max(this.epsilonMin, this.epsilon * this.decaimiento);
  }

  /* Para guardar en un archivo .json */
  exportar() { return { w: this.w, epsilon: this.epsilon, partidas: this.partidas }; }

  /* Cargar desde un .json guardado */
  importar(d) {
    if (!Array.isArray(d.w) || d.w.length !== N_CARACTERISTICAS) throw new Error("Archivo de pesos no válido.");
    this.w = d.w.slice();
    this.epsilon = d.epsilon;
    this.partidas = d.partidas || 0;
    this.historial = [];
  }
}

/* ---------------------------------------------------------------------
   RIVALES con reglas fijas (para entrenar o para comparar)
   --------------------------------------------------------------------- */

/* Rival "Aleatorio": cualquier línea libre. */
function jugadaAleatoria(tab) {
  const libres = tab.libres();
  return libres[Math.floor(Math.random() * libres.length)];
}

/* Rival "Básico": cierra cajas si puede; si no, juega seguro; si no queda más remedio,
   regala la cadena más corta posible. */
function jugadaBasica(tab) {
  const libres = tab.libres();
  const cierran = libres.filter(l => tab.cierraCaja(l));
  if (cierran.length) return cierran[Math.floor(Math.random() * cierran.length)];
  const seguras = libres.filter(l => !tab.regalaCaja(l));
  if (seguras.length) return seguras[Math.floor(Math.random() * seguras.length)];
  let mejor = libres[0], menor = Infinity;
  for (const l of libres) {
    const { cadena } = tab.simularCadena(l);
    if (cadena < menor) { menor = cadena; mejor = l; }
  }
  return mejor;
}

/* ---------------------------------------------------------------------
   PARTIDA: une tablero, jugadores y aprendizaje
   ---------------------------------------------------------------------
   Tipos de jugador: "ia", "aleatorio", "basico", "humano".
   La recompensa de una jugada de la IA = cajas que gana − cajas que gana el
   rival hasta que a la IA le vuelve a tocar. Así aprende que regalar
   cadenas sale caro aunque el castigo llegue después. */
class Partida {
  constructor(n, jugadores, agente, aprender) {
    this.tab = new Tablero(n);
    this.jugadores = jugadores;            // { 1: "ia", 2: "basico" } por ejemplo
    this.agente = agente;
    this.aprender = aprender;
    this.pendiente = { 1: null, 2: null }; // última jugada de cada IA esperando su recompensa
    this.ultimaFormula = null;
  }

  /* ¿Le toca a una persona? (la interfaz espera un clic) */
  turnoHumano() { return !this.tab.terminado && this.jugadores[this.tab.turno] === "humano"; }

  /* Juega UNA jugada del jugador de turno. Si es humano, se pasa la línea elegida.
     Devuelve qué pasó (para dibujarlo y explicarlo). */
  paso(lineaHumana = null) {
    const tab = this.tab, jugador = tab.turno, tipo = this.jugadores[jugador];
    let linea, info = { jugador, tipo, exploro: false, opciones: null, detalle: null };

    if (tipo === "humano") linea = lineaHumana;
    else if (tipo === "aleatorio") linea = jugadaAleatoria(tab);
    else if (tipo === "basico") linea = jugadaBasica(tab);
    else {
      const e = this.agente.elegir(tab, this.aprender);
      linea = e.linea;
      info.exploro = e.exploro;
      info.opciones = e.opciones;
      info.q = e.q;
      // aprender de la jugada ANTERIOR de esta IA: ahora ya sabemos su recompensa y max Q(s')
      const pend = this.pendiente[jugador];
      if (this.aprender && pend) {
        info.detalle = this.agente.actualizar(pend.phi, pend.r, e.maxQ, false);
        this.ultimaFormula = info.detalle;
      }
      this.pendiente[jugador] = { phi: e.phi, r: 0 };
    }

    const res = tab.jugar(linea);
    const ganadas = res.cerradas.length;
    if (this.pendiente[jugador]) this.pendiente[jugador].r += ganadas;
    const rival = 3 - jugador;
    if (this.pendiente[rival]) this.pendiente[rival].r -= ganadas;
    if (tab.terminado) this.finalizar();
    return { ...info, ...res };
  }

  /* Fin de partida: las IAs aprenden de su última jugada (ya no hay futuro). */
  finalizar() {
    for (const j of [1, 2]) {
      const pend = this.pendiente[j];
      if (this.aprender && pend && this.jugadores[j] === "ia") {
        this.ultimaFormula = this.agente.actualizar(pend.phi, pend.r, 0, true);
      }
      this.pendiente[j] = null;
    }
  }
}

/* Entrena UNA partida completa sin dibujar. La IA es el jugador 1 o 2 al azar.
   Devuelve el resultado desde el punto de vista de la IA (+1 gana, 0 empate, -1 pierde). */
function entrenarPartida(agente, n, rival) {
  const iaEs = Math.random() < 0.5 ? 1 : 2;
  const jugadores = rival === "ia" ? { 1: "ia", 2: "ia" } : { [iaEs]: "ia", [3 - iaEs]: rival };
  const p = new Partida(n, jugadores, agente, true);
  while (!p.tab.terminado) p.paso();
  const g = p.tab.ganador();
  const resultado = g === 0 ? 0 : (g === iaEs ? 1 : -1);
  agente.terminarPartida(resultado, p.tab.puntos[iaEs] - p.tab.puntos[3 - iaEs]);
  return resultado;
}

/* Evalúa sin aprender ni explorar: % de victorias contra un rival en `partidas` juegos. */
function evaluar(agente, n, rival, partidas = 100) {
  let ganadas = 0, empates = 0;
  for (let i = 0; i < partidas; i++) {
    const iaEs = i % 2 === 0 ? 1 : 2;
    const p = new Partida(n, { [iaEs]: "ia", [3 - iaEs]: rival }, agente, false);
    while (!p.tab.terminado) p.paso();
    const g = p.tab.ganador();
    if (g === iaEs) ganadas++;
    else if (g === 0) empates++;
  }
  return { ganadas, empates, perdidas: partidas - ganadas - empates, partidas };
}
