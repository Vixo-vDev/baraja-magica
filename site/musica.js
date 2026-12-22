// El vals se compuso para esta página y se genera en el navegador.
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
// Cada compás: [bajo, [acorde], [melodía en los tres tiempos; 0 = silencio]]
const COMPASES = [
  [45, [57, 60, 64], [76, 81, 84]], [41, [57, 60, 65], [83, 81, 77]],
  [43, [59, 62, 67], [74, 79, 83]], [40, [56, 59, 64], [80, 0, 76]],
  [45, [57, 60, 64], [81, 84, 88]], [38, [57, 62, 65], [86, 84, 81]],
  [40, [56, 59, 64], [83, 80, 76]], [45, [57, 60, 64], [81, 0, 0]],
];
const TIEMPO = 0.46;

// Al barajar y elegir carta suena esta grabación, en bucle
const CANCION = 'audio/muevete.mp3';

export function crearMusica(queSuena) {
  let ctx = null, actual = null, siguiente = 0, i = 0;
  const pistas = {};
  const cancion = new Audio(CANCION);
  cancion.loop = true;
  cancion.preload = 'auto';
  function campana(salida, midi, t, vol, dur, ataque = 0.012, armonico = 3) {
    for (const [mult, v] of [[1, 1], [armonico, 0.12]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = hz(midi) * mult;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * v, t + ataque);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(salida);
      o.start(t); o.stop(t + dur);
    }
  }
  const PIEZAS = {
    vals(salida, n, t) {
      const [bajo, acorde, melodia] = COMPASES[n % COMPASES.length];
      campana(salida, bajo, t, 0.09, TIEMPO * 2.6);
      for (const golpe of [1, 2]) acorde.forEach((m) => campana(salida, m, t + golpe * TIEMPO, 0.022, TIEMPO));
      melodia.forEach((m, k) => m && campana(salida, m, t + k * TIEMPO, 0.065, TIEMPO * 2.8));
      return TIEMPO * 3;
    },
  };
  function revisar() {
    const pieza = queSuena();
    if (pieza !== actual) {
      // La anterior se desvanece y la nueva entra suave
      if (actual === 'cancion') cancion.pause();
      else if (actual) pistas[actual].gain.setTargetAtTime(0, ctx.currentTime, 0.12);
      actual = pieza;
      if (actual === 'cancion') {
        cancion.currentTime = 0;
        cancion.play().catch(() => { actual = null; }); // si el navegador se niega, se reintenta
      } else if (actual) {
        pistas[actual].gain.setTargetAtTime(1, ctx.currentTime, 0.4);
        i = 0; siguiente = ctx.currentTime + 0.1;
      }
    }
    const vals = actual && actual !== 'cancion';
    if (vals && siguiente < ctx.currentTime) siguiente = ctx.currentTime + 0.1;
    while (vals && siguiente < ctx.currentTime + 0.5) siguiente += PIEZAS[actual](pistas[actual], i++, siguiente);
  }
  // Se llama desde un toque: el navegador no permite sonar antes.
  return function iniciar(contexto) {
    if (ctx || !contexto) return;
    ctx = contexto;
    for (const nombre of Object.keys(PIEZAS)) {
      pistas[nombre] = ctx.createGain();
      pistas[nombre].gain.value = 0;
      pistas[nombre].connect(ctx.destination);
    }
    // En iPhone la grabación debe arrancar una vez dentro de un toque
    if (queSuena() !== 'cancion') {
      cancion.muted = true;
      cancion.play().then(() => { if (actual !== 'cancion') cancion.pause(); cancion.muted = false; })
        .catch(() => { cancion.muted = false; });
    }
    setInterval(revisar, 120);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { ctx.suspend(); cancion.pause(); return; }
      ctx.resume();
      if (actual === 'cancion') cancion.play().catch(() => {});
    });
  };
}
