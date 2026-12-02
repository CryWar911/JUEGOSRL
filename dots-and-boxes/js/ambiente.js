/* =====================================================================
   AMBIENTE · Dots and Boxes (Timbiriche / Puntos y cajas)
   ---------------------------------------------------------------------
   Las reglas del juego:
     · por turnos, cada jugador traza UNA línea entre dos puntos vecinos;
     · quien cierra el 4.º lado de una caja se la queda y VUELVE a jugar;
     · cuando no quedan líneas, gana quien tenga más cajas.
   Funciona para tableros de n x n cajas (3x3, 6x6, 9x9…).
   Este archivo NO aprende nada.
   ===================================================================== */

class Tablero {
  /* n = número de cajas por lado. */
  constructor(n) {
    this.n = n;
    this.nH = (n + 1) * n;             // líneas horizontales
    this.nLineas = 2 * n * (n + 1);     // horizontales + verticales
    this.nCajas = n * n;
    this.precalcular();
    this.reiniciar();
  }

  /* Calcula UNA vez la geometría: qué cajas toca cada línea y qué líneas tiene cada caja.
     Líneas horizontales: id = f * n + c          (f = 0..n,   c = 0..n-1)
     Líneas verticales:   id = nH + f * (n+1) + c (f = 0..n-1, c = 0..n)   */
  precalcular() {
    const n = this.n;
    this.geometria = [];                               // para dibujar: { tipo, f, c }
    this.cajasDeLinea = [];                            // 1 o 2 cajas vecinas de cada línea
    for (let f = 0; f <= n; f++) for (let c = 0; c < n; c++) {
      const cajas = [];
      if (f > 0) cajas.push((f - 1) * n + c);
      if (f < n) cajas.push(f * n + c);
      this.geometria.push({ tipo: "h", f, c });
      this.cajasDeLinea.push(cajas);
    }
    for (let f = 0; f < n; f++) for (let c = 0; c <= n; c++) {
      const cajas = [];
      if (c > 0) cajas.push(f * n + c - 1);
      if (c < n) cajas.push(f * n + c);
      this.geometria.push({ tipo: "v", f, c });
      this.cajasDeLinea.push(cajas);
    }
    this.lineasDeCaja = [];                            // las 4 líneas de cada caja
    for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) {
      this.lineasDeCaja.push([
        f * n + c, (f + 1) * n + c,                    // arriba, abajo
        this.nH + f * (n + 1) + c, this.nH + f * (n + 1) + c + 1,   // izquierda, derecha
      ]);
    }
  }

  /* Tablero vacío, empieza el jugador 1. */
  reiniciar() {
    this.lineas = new Uint8Array(this.nLineas);   // 0 = libre, 1 o 2 = quién la trazó
    this.lados = new Uint8Array(this.nCajas);     // cuántos lados tiene cada caja (0..4)
    this.duenos = new Uint8Array(this.nCajas);    // 0 = nadie, 1 o 2 = de quién es la caja
    this.turno = 1;
    this.puntos = [0, 0, 0];                      // puntos[1] y puntos[2]
    this.jugadas = 0;
    this.ultima = -1;
  }

  /* Lista de líneas que todavía se pueden trazar. */
  libres() {
    const r = [];
    for (let i = 0; i < this.nLineas; i++) if (!this.lineas[i]) r.push(i);
    return r;
  }

  /* ¿Terminó la partida? (todas las líneas trazadas) */
  get terminado() { return this.jugadas === this.nLineas; }

  /* Traza una línea para el jugador de turno. Devuelve cuántas cajas cerró
     y si le toca otra vez (si cerró alguna, repite turno). */
  jugar(linea) {
    if (this.lineas[linea]) throw new Error("Esa línea ya está trazada");
    const jugador = this.turno;
    this.lineas[linea] = jugador;
    this.jugadas++;
    this.ultima = linea;
    const cerradas = [];
    for (const b of this.cajasDeLinea[linea]) {
      this.lados[b]++;
      if (this.lados[b] === 4) { this.duenos[b] = jugador; cerradas.push(b); }
    }
    this.puntos[jugador] += cerradas.length;
    if (cerradas.length === 0) this.turno = 3 - jugador;   // pasa el turno
    return { jugador, linea, cerradas, repite: cerradas.length > 0 };
  }

  /* 1 o 2 si alguien ganó, 0 si es empate. */
  ganador() {
    if (this.puntos[1] === this.puntos[2]) return 0;
    return this.puntos[1] > this.puntos[2] ? 1 : 2;
  }

  /* ¿Esta línea deja alguna caja con 3 lados? (eso le "regala" la caja al rival) */
  regalaCaja(linea) {
    return this.cajasDeLinea[linea].some(b => this.lados[b] === 2);
  }

  /* ¿Esta línea cierra alguna caja? */
  cierraCaja(linea) {
    return this.cajasDeLinea[linea].some(b => this.lados[b] === 3);
  }

  /* Simula trazar `linea` y luego capturar en cadena todas las cajas de 3 lados que
     vayan apareciendo. Devuelve { propias, cadena }: cajas que cierra esta línea y
     cuántas más se pueden capturar seguidas después (por quien juegue a continuación). */
  simularCadena(linea) {
    const lineas = this.lineas.slice(), lados = this.lados.slice();
    lineas[linea] = 1;
    let propias = 0, cadena = 0;
    const pila = [];
    for (const b of this.cajasDeLinea[linea]) {
      lados[b]++;
      if (lados[b] === 4) propias++;
      else if (lados[b] === 3) pila.push(b);
    }
    while (pila.length) {
      const b = pila.pop();
      if (lados[b] !== 3) continue;
      const falta = this.lineasDeCaja[b].find(l => !lineas[l]);
      lineas[falta] = 1;
      for (const b2 of this.cajasDeLinea[falta]) {
        lados[b2]++;
        if (lados[b2] === 4) cadena++;
        else if (lados[b2] === 3) pila.push(b2);
      }
    }
    return { propias, cadena };
  }
}
