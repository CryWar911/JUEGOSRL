/* =====================================================================
   AMBIENTE · Lago congelado
   ---------------------------------------------------------------------
   Las reglas del mundo: el mapa, cómo se mueve el pingüino (y cuándo
   resbala) y qué recompensa recibe. Este archivo NO aprende nada:
   solo responde "si haces esto, pasa esto".
   ===================================================================== */

/* Acciones posibles. El orden importa: las perpendiculares de una acción
   son (a + 1) % 4 y (a + 3) % 4, que es hacia donde se resbala. */
const ACCIONES = [
  { nombre: "Izquierda", flecha: "←", df: 0, dc: -1 },
  { nombre: "Abajo",     flecha: "↓", df: 1, dc: 0 },
  { nombre: "Derecha",   flecha: "→", df: 0, dc: 1 },
  { nombre: "Arriba",    flecha: "↑", df: -1, dc: 0 },
];

/* Mapas fijos. S = inicio, F = hielo firme, H = agujero, G = meta. */
const MAPAS_FIJOS = {
  clasico4: {
    nombre: "Clásico 4×4",
    filas: ["SFFF", "FHFH", "FFFH", "HFFG"],
  },
  clasico8: {
    nombre: "Clásico 8×8",
    filas: [
      "SFFFFFFF", "FFFFFFFF", "FFFHFFFF", "FFFFFHFF",
      "FFFHFFFF", "FHHFFFHF", "FHFFHFHF", "FFFHFFFG",
    ],
  },
};

/* Esquemas de recompensa para comparar en clase cómo cambia lo que aprende. */
const RECOMPENSAS = {
  clasica:  { nombre: "Clásica: meta +1, lo demás 0",          meta: 1, agujero: 0,  paso: 0 },
  castigos: { nombre: "Con castigos: agujero −1, paso −0.01",  meta: 1, agujero: -1, paso: -0.01 },
};

/* Genera un mapa n×n al azar que SIEMPRE tiene un camino del inicio a la meta. */
function generarMapa(n, probAgujero = 0.2) {
  for (let intento = 0; intento < 500; intento++) {
    const g = [];
    for (let f = 0; f < n; f++) {
      let fila = "";
      for (let c = 0; c < n; c++) {
        if (f === 0 && c === 0) fila += "S";
        else if (f === n - 1 && c === n - 1) fila += "G";
        else fila += Math.random() < probAgujero ? "H" : "F";
      }
      g.push(fila);
    }
    if (hayCamino(g)) return g;
  }
  return MAPAS_FIJOS.clasico4.filas;
}

/* Búsqueda en anchura: ¿se puede llegar de S a G sin pisar agujeros? */
function hayCamino(filas) {
  const n = filas.length;
  const visto = new Set(["0,0"]);
  const cola = [[0, 0]];
  while (cola.length) {
    const [f, c] = cola.shift();
    if (filas[f][c] === "G") return true;
    for (const a of ACCIONES) {
      const nf = f + a.df, nc = c + a.dc;
      const clave = nf + "," + nc;
      if (nf < 0 || nc < 0 || nf >= n || nc >= n || visto.has(clave) || filas[nf][nc] === "H") continue;
      visto.add(clave);
      cola.push([nf, nc]);
    }
  }
  return false;
}

/* El ambiente en sí: guarda dónde está el pingüino y aplica las reglas. */
class LagoCongelado {
  /* filas: el mapa · resbalon: probabilidad de NO ir a donde quería (0 a 1)
     recompensas: uno de los esquemas de RECOMPENSAS */
  constructor({ filas, resbalon = 0, recompensas = RECOMPENSAS.clasica }) {
    this.filas = filas;
    this.n = filas.length;
    this.nEstados = this.n * this.n;
    this.nAcciones = ACCIONES.length;
    this.resbalon = resbalon;
    this.recompensas = recompensas;
    this.maxPasos = 4 * this.n * this.n;   // corta episodios que dan vueltas para siempre
    this.reset();
  }

  /* Convierte (fila, columna) en el número de estado 0..n²-1 (la fila de la tabla Q). */
  estadoDe(f, c) { return f * this.n + c; }

  /* Convierte un número de estado en { f, c }. */
  posDe(s) { return { f: Math.floor(s / this.n), c: s % this.n }; }

  /* Qué hay en una casilla: "S", "F", "H" o "G". */
  celda(s) { const { f, c } = this.posDe(s); return this.filas[f][c]; }

  /* Un estado es terminal si es agujero o meta (el episodio termina ahí). */
  esTerminal(s) { const t = this.celda(s); return t === "H" || t === "G"; }

  /* Empieza un episodio nuevo en la casilla de inicio. Devuelve el estado. */
  reset() {
    this.estado = 0;
    this.pasos = 0;
    this.recompensaTotal = 0;
    this.terminado = false;
    this.camino = [0];
    return this.estado;
  }

  /* Decide la acción REAL: con probabilidad `resbalon` se desliza a un costado. */
  accionReal(a) {
    if (this.resbalon > 0 && Math.random() < this.resbalon) {
      return Math.random() < 0.5 ? (a + 1) % 4 : (a + 3) % 4;
    }
    return a;
  }

  /* Aplica una acción del agente. Devuelve todo lo que pasó en este paso. */
  paso(a) {
    const real = this.accionReal(a);
    const { f, c } = this.posDe(this.estado);
    const nf = f + ACCIONES[real].df, nc = c + ACCIONES[real].dc;
    const choco = nf < 0 || nc < 0 || nf >= this.n || nc >= this.n;
    if (!choco) this.estado = this.estadoDe(nf, nc);
    this.pasos++;
    this.camino.push(this.estado);

    const tipoCelda = this.celda(this.estado);
    let recompensa = this.recompensas.paso, tipo = choco ? "borde" : "hielo";
    if (tipoCelda === "G") { recompensa = this.recompensas.meta; tipo = "meta"; }
    if (tipoCelda === "H") { recompensa = this.recompensas.agujero; tipo = "agujero"; }

    const terminal = tipo === "meta" || tipo === "agujero";
    const truncado = !terminal && this.pasos >= this.maxPasos;
    this.terminado = terminal || truncado;
    this.recompensaTotal += recompensa;
    return {
      estado: this.estado, recompensa, tipo,
      terminal,            // terminó de verdad (meta o agujero): no hay futuro que estimar
      truncado,            // se acabó el tiempo: el futuro sí existía
      terminado: this.terminado,
      accionPedida: a, accionReal: real, resbalo: real !== a,
    };
  }
}
