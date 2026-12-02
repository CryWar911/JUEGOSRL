/* =====================================================================
   AGENTE · Aprendizaje por refuerzo con tabla Q
   ---------------------------------------------------------------------
   Aquí está TODO lo que es aprendizaje por refuerzo:
     · la tabla Q (cuánto vale cada acción en cada casilla),
     · cómo elige acciones (epsilon-greedy: explorar o explotar),
     · cómo aprende de cada paso (Q-Learning o SARSA),
     · el bucle de un episodio (agente <-> ambiente).
   ===================================================================== */

class AgenteQ {
  /* Crea una tabla Q vacía (todo en 0) para nEstados x nAcciones. */
  constructor(nEstados, nAcciones, p = {}) {
    this.nEstados = nEstados;
    this.nAcciones = nAcciones;
    this.alpha = p.alpha ?? 0.1;            // tasa de aprendizaje: cuánto corrige en cada paso
    this.gamma = p.gamma ?? 0.95;           // descuento: cuánto le importa el futuro
    this.epsilon = p.epsilon ?? 1.0;        // probabilidad de explorar (acción al azar)
    this.epsilonMin = p.epsilonMin ?? 0.01;
    this.decaimiento = p.decaimiento ?? 0.995;
    this.algoritmo = p.algoritmo ?? "qlearning";   // "qlearning" o "sarsa"
    this.reiniciar(this.epsilon);
  }

  /* Olvida todo: tabla Q en cero e historial vacío. */
  reiniciar(epsilon) {
    this.q = new Float64Array(this.nEstados * this.nAcciones);
    if (epsilon !== undefined) this.epsilon = epsilon;
    this.epocas = 0;
    this.historial = [];    // por episodio: { exito, pasos, recompensa }
  }

  /* Los 4 valores Q de un estado (una fila de la tabla). */
  valores(s) {
    const i = s * this.nAcciones;
    return Array.from(this.q.subarray(i, i + this.nAcciones));
  }

  /* El valor de un estado: lo mejor que cree que puede conseguir desde ahí. */
  valorEstado(s) { return Math.max(...this.valores(s)); }

  /* ¿Ya aprendió algo en este estado? (si todo es 0, no sabe nada todavía) */
  conoce(s) { return this.valores(s).some(v => v !== 0); }

  /* La mejor acción según la tabla (si hay empate, elige al azar entre las mejores). */
  mejorAccion(s) {
    const v = this.valores(s);
    const m = Math.max(...v);
    const mejores = v.map((x, a) => (x === m ? a : -1)).filter(a => a >= 0);
    return mejores[Math.floor(Math.random() * mejores.length)];
  }

  /* epsilon-greedy: con probabilidad epsilon EXPLORA (al azar), si no EXPLOTA (la mejor). */
  elegir(s, explorar = true) {
    if (explorar && Math.random() < this.epsilon) {
      return { accion: Math.floor(Math.random() * this.nAcciones), exploro: true };
    }
    return { accion: this.mejorAccion(s), exploro: false };
  }

  /* APRENDER de un paso (s, a, r, s'). Devuelve los números de la cuenta para mostrarlos.
       Q-Learning:  objetivo = r + gamma * max Q(s', ·)
       SARSA:       objetivo = r + gamma * Q(s', a')   (a' = la acción que de verdad hará)
       Q(s,a) <- Q(s,a) + alpha * (objetivo - Q(s,a)) */
  actualizar(s, a, r, s2, terminal, a2 = null) {
    const i = s * this.nAcciones + a;
    const qAntes = this.q[i];
    let siguiente = 0;
    if (!terminal) {
      siguiente = this.algoritmo === "sarsa" && a2 !== null
        ? this.q[s2 * this.nAcciones + a2]
        : this.valorEstado(s2);
    }
    const objetivo = r + (terminal ? 0 : this.gamma * siguiente);
    const error = objetivo - qAntes;                 // error TD: cuánto se equivocó
    this.q[i] = qAntes + this.alpha * error;
    return { s, a, r, s2, a2, terminal, qAntes, siguiente, objetivo, error,
             qDespues: this.q[i], alpha: this.alpha, gamma: this.gamma, algoritmo: this.algoritmo };
  }

  /* Después de cada episodio explora un poco menos. */
  decaerEpsilon() {
    this.epsilon = Math.max(this.epsilonMin, this.epsilon * this.decaimiento);
  }

  /* Anota cómo le fue en un episodio (para las gráficas). */
  registrarEpisodio(exito, pasos, recompensa) {
    this.epocas++;
    this.historial.push({ exito, pasos, recompensa });
  }

  /* Convierte el agente a un objeto simple para guardarlo como JSON. */
  exportar() {
    return { nEstados: this.nEstados, nAcciones: this.nAcciones, q: Array.from(this.q),
             epsilon: this.epsilon, epocas: this.epocas, algoritmo: this.algoritmo };
  }

  /* Carga un agente guardado (debe ser del mismo tamaño de mapa). */
  importar(d) {
    if (d.nEstados !== this.nEstados) throw new Error("El agente guardado es de otro tamaño de mapa.");
    this.q = Float64Array.from(d.q);
    this.epsilon = d.epsilon;
    this.epocas = d.epocas || 0;
    this.historial = [];
  }
}

/* EL BUCLE DE APRENDIZAJE POR REFUERZO (un episodio), como generador:
   hace `yield` en cada paso para que la interfaz pueda dibujarlo.
     1) el agente mira el estado y elige una acción
     2) el ambiente responde con nuevo estado y recompensa
     3) el agente aprende de lo que pasó (si aprender = true) */
function* jugarEpisodio(env, agente, aprender = true) {
  let s = env.reset();
  let { accion: a, exploro } = agente.elegir(s, aprender);
  while (true) {
    const res = env.paso(a);
    // la siguiente acción se elige YA (SARSA la necesita para aprender)
    let a2 = null, exploro2 = false;
    if (!res.terminal) ({ accion: a2, exploro: exploro2 } = agente.elegir(res.estado, aprender));
    const detalle = aprender ? agente.actualizar(s, a, res.recompensa, res.estado, res.terminal, a2) : null;
    yield { s, a, exploro, ...res, detalle };
    if (res.terminado) break;
    s = res.estado; a = a2; exploro = exploro2;
  }
  if (aprender) {
    agente.registrarEpisodio(env.celda(env.estado) === "G", env.pasos, env.recompensaTotal);
    agente.decaerEpsilon();
  }
}

/* Versión rápida para entrenar sin dibujar: juega un episodio completo. */
function entrenarEpisodio(env, agente) {
  for (const _ of jugarEpisodio(env, agente, true)) { /* solo aprender */ }
}
