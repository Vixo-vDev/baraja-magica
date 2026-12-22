import * as THREE from './vendor/three.module.min.js';
import { TOTAL_REGALOS as TOTAL } from './config.js';
import { crearRetos } from './juegos.js';
import { crearMusica } from './musica.js';

const $ = (id) => document.getElementById(id);
const canvas = $('escena');
const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
const azar = (a, b) => a + Math.random() * (b - a);

/* ---------- Progreso guardado (en este navegador) ---------- */
const CLAVE = 'baraja-magica-v1';
let estado = { guardados: [], pendiente: null, desbloqueada: false };
try {
  if (new URLSearchParams(location.search).has('reiniciar')) {
    localStorage.removeItem(CLAVE);
    history.replaceState(null, '', location.pathname);
  }
  Object.assign(estado, JSON.parse(localStorage.getItem(CLAVE) || '{}'));
} catch { /* sin almacenamiento: el progreso dura lo que dure la pestaña */ }
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch {} };
const restantes = () => Array.from({ length: TOTAL }, (_, i) => i + 1).filter((n) => !estado.guardados.includes(n));
function sortear(lista) {
  const limite = Math.floor(2 ** 32 / lista.length) * lista.length;
  const u = new Uint32Array(1);
  do crypto.getRandomValues(u); while (u[0] >= limite);
  return lista[u[0] % lista.length];
}

/* ---------- Sonido sintetizado ---------- */
let audio = null, conSonido = true;
function nota(f, dur = 0.12, tipo = 'sine', vol = 0.12, cuando = 0, hasta = f) {
  if (!conSonido || !audio) return;
  const t = audio.currentTime + cuando, o = audio.createOscillator(), g = audio.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, hasta), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(audio.destination);
  o.start(t); o.stop(t + dur);
}
const fanfarria = () => [523, 659, 784, 1047, 1319].forEach((f, i) => nota(f, 0.35, 'triangle', 0.12, i * 0.09));
function activarAudio() {
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch {}
  iniciarMusica(audio);
}
$('sonido').onclick = () => {
  conSonido = !conSonido;
  $('sonido').textContent = `Sonido: ${conSonido ? 'sí' : 'no'}`;
  $('sonido').setAttribute('aria-pressed', conSonido);
};

// Vals en la pantalla principal y la canción al barajar y elegir carta; en los retos, nada.
const iniciarMusica = crearMusica(() => {
  if (!conSonido || enReto) return null;
  if (fase === 'menu' || fase === 'final') return 'vals';
  return ['barajando', 'elegir', 'revelando'].includes(fase) ? 'cancion' : null;
});

/* ---------- Animaciones ---------- */
let tweens = [];
const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const rebote = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
function animar(dur, paso, { espera = 0, curva = suave } = {}) {
  const k = calma ? 0.25 : 1;
  return new Promise((fin) => tweens.push({ t: -espera * k, dur: dur * k, paso, curva, fin }));
}
function mover(obj, a, dur, opts) {
  const p0 = obj.position.clone(), r0 = obj.rotation.clone(), s0 = obj.scale.x;
  let iniciado = false;
  return animar(dur, (e) => {
    if (!iniciado) { iniciado = true; p0.copy(obj.position); r0.copy(obj.rotation); }
    for (const eje of ['x', 'y', 'z']) {
      if (a[eje] !== undefined) obj.position[eje] = p0[eje] + (a[eje] - p0[eje]) * e;
      const r = a['r' + eje];
      if (r !== undefined) obj.rotation[eje] = r0[eje] + (r - r0[eje]) * e;
    }
    if (a.s !== undefined) obj.scale.setScalar(s0 + (a.s - s0) * e);
  }, opts);
}

/* ---------- Texturas dibujadas ---------- */
function lienzo(w, h, dibuja) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  dibuja(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function estrella(g, x, y, r, puntas = 4, dentro = 0.32) {
  g.beginPath();
  for (let i = 0; i < puntas * 2; i++) {
    const a = (i * Math.PI) / puntas - Math.PI / 2, d = i % 2 ? r * dentro : r;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath(); g.fill();
}
function marco(g, w, h, fondo, linea) {
  g.fillStyle = fondo; g.beginPath(); g.roundRect(0, 0, w, h, 44); g.fill();
  g.strokeStyle = linea;
  g.lineWidth = 14; g.beginPath(); g.roundRect(22, 22, w - 44, h - 44, 30); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.roundRect(46, 46, w - 92, h - 92, 18); g.stroke();
}
const texturaDorso = () => lienzo(512, 768, (g, w, h) => {
  marco(g, w, h, '#2b0f52', '#f2c46d');
  g.save(); g.translate(w / 2, h / 2);
  g.strokeStyle = '#f2c46d55'; g.lineWidth = 3;
  for (let i = 0; i < 36; i++) { g.rotate(Math.PI / 18); g.beginPath(); g.moveTo(0, 90); g.lineTo(0, i % 2 ? 190 : 235); g.stroke(); }
  g.beginPath(); g.arc(0, 0, 130, 0, 7); g.stroke();
  g.fillStyle = '#f2c46d'; estrella(g, 0, 0, 115, 8, 0.45);
  g.fillStyle = '#2b0f52'; estrella(g, 0, 0, 54);
  g.restore();
  g.fillStyle = '#f2c46d';
  for (const [x, y] of [[96, 100], [416, 100], [96, 668], [416, 668]]) estrella(g, x, y, 30);
});
const texturaNumero = (n) => lienzo(512, 768, (g, w, h) => {
  marco(g, w, h, '#fff4de', '#b0123f');
  g.fillStyle = '#b0123f'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${n > 9 ? 250 : 360}px Limelight, serif`;
  g.fillText(n, w / 2, h / 2 + 12);
  g.font = '84px Limelight, serif';
  g.fillText(n, 110, 130);
  g.save(); g.translate(w - 110, h - 130); g.rotate(Math.PI); g.fillText(n, 0, 0); g.restore();
  g.fillStyle = '#c8922f'; estrella(g, w / 2, 135, 40); estrella(g, w / 2, h - 135, 40);
});
const brillo = lienzo(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, '#ffffff'); r.addColorStop(0.3, '#ffffff66'); r.addColorStop(1, '#ffffff00');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});

/* ---------- Renderizador y escena del mago ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

const magia = new THREE.Scene();
magia.background = new THREE.Color('#140824');
const camara = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
magia.add(new THREE.HemisphereLight('#ffe9c7', '#2a0f55', 1.7));
const foco = new THREE.DirectionalLight('#ffffff', 1.6);
foco.position.set(3, 6, 8);
magia.add(foco);

function puntos(n, color, tam, repartir) {
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set(repartir(), i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color, size: tam, map: brillo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
}
const polvo = puntos(350, '#f2c46d', 0.13, () => [azar(-12, 12), azar(-10, 10), azar(-9, 1)]);
magia.add(polvo);

function halo(color, tam, x, y, z, opacidad) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color, transparent: true, opacity: opacidad, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(tam, tam, 1); s.position.set(x, y, z); magia.add(s);
  return s;
}
halo('#7a3cff', 16, 0, 1.5, -6, 0.45);
halo('#ff5a8a', 9, 0, -3.5, -4, 0.3);

/* Telones */
function telon(lado) {
  const g = new THREE.PlaneGeometry(9, 18, 90, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 5.5) * 0.28);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#8d0c33', roughness: 0.75, side: THREE.DoubleSide }));
  m.position.set(lado * 4.4, 0, 3);
  magia.add(m);
  return m;
}
const telones = [telon(-1), telon(1)];

/* Caja: hueca, con tapa abierta */
const caja = new THREE.Group();
const rojo = new THREE.MeshStandardMaterial({ color: '#b0123f', roughness: 0.45, metalness: 0.15 });
const interior = new THREE.MeshStandardMaterial({ color: '#4a0620', roughness: 0.9 });
const oro = new THREE.MeshStandardMaterial({ color: '#f2c46d', roughness: 0.3, metalness: 0.55, emissive: '#4a2f08' });
function bloque(w, h, d, mat, x, y, z, padre) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); padre.add(m);
  return m;
}
const A = 4.7, F = 2.2, H = 1.5;
bloque(A, 0.15, F, interior, 0, -H / 2, 0, caja);
bloque(A, H, 0.14, rojo, 0, 0, F / 2, caja);
bloque(A, H, 0.14, rojo, 0, 0, -F / 2, caja);
bloque(0.14, H, F, rojo, -A / 2, 0, 0, caja);
bloque(0.14, H, F, rojo, A / 2, 0, 0, caja);
bloque(0.45, H + 0.02, 0.17, oro, 0, 0, F / 2, caja);
for (const x of [-A / 2, A / 2]) bloque(0.17, H + 0.02, 0.45, oro, x, 0, 0, caja);
const tapa = new THREE.Group();
tapa.position.set(0, H / 2, -F / 2);
bloque(A + 0.3, 0.3, F + 0.2, rojo, 0, 0.15, F / 2, tapa);
bloque(0.45, 0.33, F + 0.23, oro, 0, 0.15, F / 2, tapa);
for (const lado of [-1, 1]) {
  const lazo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.11, 10, 28), oro);
  lazo.position.set(lado * 0.34, 0.5, F / 2);
  lazo.rotation.set(0, 0, lado * -0.5);
  tapa.add(lazo);
}
tapa.rotation.x = -1.85;
caja.add(tapa);
caja.position.set(0, -3.5, 0);
caja.rotation.x = 0.42;
magia.add(caja);
const luzCaja = new THREE.PointLight('#f2c46d', 6, 8);
luzCaja.position.set(0, 0.3, 0.3);
caja.add(luzCaja);

/* Corazón para la última carta */
const forma = new THREE.Shape();
forma.moveTo(0, -1);
forma.bezierCurveTo(-1.7, 0.1, -1, 1.3, 0, 0.55);
forma.bezierCurveTo(1, 1.3, 1.7, 0.1, 0, -1);
const corazon = new THREE.Mesh(
  new THREE.ExtrudeGeometry(forma, { depth: 0.35, bevelThickness: 0.18, bevelSize: 0.12, bevelSegments: 5, curveSegments: 24 }).center(),
  new THREE.MeshStandardMaterial({ color: '#ff2f6d', roughness: 0.3, metalness: 0.2, emissive: '#6a0a2a' }));
corazon.position.set(0, 0.9, 0.5);
corazon.visible = false;
magia.add(corazon);
let latiendo = false;

/* Estrella dorada con rayos, para celebrar */
const puntas = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const a = (i * Math.PI) / 5 + Math.PI / 2, d = i % 2 ? 0.55 : 1.25;
  puntas[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
}
const trofeo = new THREE.Group();
const dorada = new THREE.Mesh(
  new THREE.ExtrudeGeometry(puntas, { depth: 0.3, bevelThickness: 0.14, bevelSize: 0.1, bevelSegments: 4 }).center(), oro);
const rayos = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), new THREE.MeshBasicMaterial({
  map: lienzo(512, 512, (g) => {
    g.translate(256, 256);
    const luz = g.createRadialGradient(0, 0, 40, 0, 0, 256);
    luz.addColorStop(0, '#ffe9a8'); luz.addColorStop(1, '#ffe9a800');
    g.fillStyle = luz;
    for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.beginPath(); g.moveTo(0, 0); g.lineTo(-24, -256); g.lineTo(24, -256); g.fill(); }
  }),
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
}));
rayos.position.z = -0.6;
trofeo.add(rayos, dorada);
trofeo.userData = { estrella: dorada, rayos };
trofeo.visible = false;
magia.add(trofeo);

/* Cartas */
const geoCarta = new THREE.PlaneGeometry(2, 3);
const texDorso = { t: null };
const cara = (tex) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.4 });
function crearCarta(numero) {
  const c = new THREE.Group();
  const dorso = new THREE.Mesh(geoCarta, cara(texDorso.t));
  c.add(dorso);
  c.userData.dorso = dorso;
  if (numero) ponerNumero(c, numero);
  magia.add(c);
  return c;
}
function ponerNumero(c, n) {
  const frente = new THREE.Mesh(geoCarta, cara(texturaNumero(n)));
  frente.rotation.y = Math.PI;
  frente.position.z = -0.006;
  c.add(frente);
}
let baraja = [];      // cartas boca abajo sobre la mesa
let enCaja = [];      // cartas ya guardadas
let elegida = null;
const quitar = (lista) => lista.forEach((c) => c.removeFromParent());

// Cada carta guardada tiene su hueco, sin salirse de las paredes (ancho de carta: 2)
const PASO_CAJA = Math.min(1.1, (A - 0.5) / TOTAL);
const ESCALA_CAJA = Math.min(0.52, PASO_CAJA * 0.47);
function lugarEnCaja(i) {
  const paso = PASO_CAJA;
  const local = new THREE.Vector3((i - (TOTAL - 1) / 2) * paso, 0.82, 0.1 + i * 0.012);
  caja.updateMatrixWorld();
  return caja.localToWorld(local);
}
function llenarCaja() {
  quitar(enCaja);
  enCaja = estado.guardados.map((n, i) => {
    const c = crearCarta(n);
    c.position.copy(lugarEnCaja(i));
    c.rotation.set(0.42, Math.PI, 0);
    c.scale.setScalar(ESCALA_CAJA);
    return c;
  });
}

function lugarAbanico(i, n) {
  const paso = n > 1 ? Math.min(1.75, 5.8 / (n - 1)) : 0;
  const d = i - (n - 1) / 2;
  return { x: d * paso, y: 1 - Math.abs(d) * 0.14, z: 0.6 + i * 0.03, rx: 0, ry: 0, rz: -d * 0.08, s: 1 };
}
async function barajar() {
  quitar(baraja);
  const n = restantes().length;
  baraja = Array.from({ length: n }, () => crearCarta());
  const mazo = Array.from({ length: 10 }, () => crearCarta());
  const todas = [...baraja, ...mazo];
  todas.forEach((c, i) => { c.position.set(0, -9, 1); c.rotation.z = azar(-1, 1); });
  await Promise.all(todas.map((c, i) => mover(c, { x: 0, y: 1, z: 0.3 + i * 0.02, rz: 0 }, 0.5, { espera: i * 0.035 })));
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    nota(300, 0.2, 'sawtooth', 0.04, 0, 900);
    await Promise.all(todas.map((c, i) => mover(c, { x: (i % 2 ? 1 : -1) * 2.2, rz: (i % 2 ? -1 : 1) * 0.35, ry: (i % 2 ? 1 : -1) * 0.5 }, 0.28, { espera: i * 0.012 })));
    await Promise.all(todas.map((c, i) => { nota(700 + i * 20, 0.04, 'square', 0.025, i * 0.02); return mover(c, { x: 0, rz: 0, ry: 0, z: 0.3 + ((i * 7) % todas.length) * 0.02 }, 0.24, { espera: i * 0.018 }); }));
  }
  await Promise.all(todas.map((c, i) => {
    const a = (i / todas.length) * Math.PI * 2;
    return mover(c, { x: Math.cos(a) * 2.7, y: 1 + Math.sin(a) * 2.7, rz: a - Math.PI / 2 }, 0.6);
  }));
  await Promise.all([
    ...baraja.map((c, i) => mover(c, lugarAbanico(i, n), 0.7, { espera: i * 0.08, curva: rebote })),
    ...mazo.map((c) => mover(c, { x: 0, y: -11, rz: azar(-2, 2) }, 0.6)),
  ]);
  quitar(mazo);
}

/* Efecto al pasar sobre una carta */
let resaltada = -1, apuntando = false;
const aura = halo('#f2c46d', 5.2, 0, 1, 0, 0);
aura.scale.set(3.8, 5.2, 1);
// Se calcula con el lugar en reposo para que la carta no "tiemble" al levantarse
function cartaBajo(e) {
  rayo.setFromCamera(puntero(e), camara);
  const { origin: o, direction: d } = rayo.ray;
  for (let i = baraja.length - 1; i >= 0; i--) {
    const l = lugarAbanico(i, baraja.length), t = (l.z - o.z) / d.z;
    const x = o.x + d.x * t - l.x, y = o.y + d.y * t - l.y;
    const c = Math.cos(l.rz), n = Math.sin(l.rz);
    if (Math.abs(x * c + y * n) <= 1 && Math.abs(y * c - x * n) <= 1.5) return i;
  }
  return -1;
}
function resaltar(i) {
  if (i === resaltada) return;
  resaltada = i;
  canvas.style.cursor = i < 0 ? '' : 'pointer';
  if (i < 0) return;
  // Arpegio mágico: cada carta tiene su propio tono
  const base = [523, 587, 659, 784, 880, 988][i % 6];
  nota(base, 0.35, 'triangle', 0.045);
  nota(base * 1.5, 0.3, 'sine', 0.03, 0.06);
  nota(base * 2, 0.45, 'sine', 0.022, 0.12);
  const l = lugarAbanico(i, baraja.length);
  for (let k = 0; k < (calma ? 0 : 10); k++) {
    const h = halo(k % 2 ? '#f2c46d' : '#5ee6d0', 0.4, l.x + azar(-1, 1), l.y + azar(-1.5, 1.5), l.z + 1, 1);
    const y0 = h.position.y;
    animar(azar(0.4, 0.9), (q) => { h.position.y = y0 + q; h.material.opacity = 1 - q; })
      .then(() => { h.removeFromParent(); h.material.dispose(); });
  }
}

/* Confeti */
let confeti = [];
const geoPapel = new THREE.PlaneGeometry(0.16, 0.26);
const colores = ['#f2c46d', '#5ee6d0', '#ff5a8a', '#fff4de', '#9d6bff'].map((c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
function explotar(escena, x, y, z, n, fuerza = 7) {
  for (let i = 0; i < (calma ? n / 4 : n); i++) {
    const m = new THREE.Mesh(geoPapel, colores[i % colores.length]);
    m.position.set(x, y, z);
    const a = azar(0, Math.PI * 2), v = azar(1, fuerza);
    confeti.push({ m, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 2, vz: azar(-2, 2), giro: azar(-9, 9), vida: azar(1.2, 2.6) });
    escena.add(m);
  }
}

/* ---------- Escena del espacio (minijuego) ---------- */
const espacio = new THREE.Scene();
espacio.background = new THREE.Color('#05020f');
const camJuego = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
espacio.add(new THREE.HemisphereLight('#bfe9ff', '#30104f', 2));
const sol = new THREE.DirectionalLight('#ffffff', 1.8);
sol.position.set(-4, 3, 8);
espacio.add(sol);
const estrellas = puntos(600, '#cfe4ff', 0.14, () => [azar(-16, 16), azar(-14, 14), azar(-14, -1)]);
espacio.add(estrellas);
const planeta = new THREE.Mesh(new THREE.SphereGeometry(3, 32, 24), new THREE.MeshStandardMaterial({ color: '#5b2ea6', roughness: 0.9 }));
planeta.position.set(7, 6, -10);
const anillo = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.18, 8, 60), new THREE.MeshBasicMaterial({ color: '#f2c46d' }));
anillo.rotation.x = 1.25;
planeta.add(anillo);
espacio.add(planeta);

const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3, ...extra });
function crearNave() {
  const n = new THREE.Group();
  const cuerpo = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 16), mat('#fff4de'));
  const alas = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 0.12), mat('#b0123f'));
  alas.position.y = -0.4;
  const cabina = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), mat('#5ee6d0', { emissive: '#146a5d' }));
  cabina.position.set(0, -0.05, 0.3);
  const fuego = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 12), new THREE.MeshBasicMaterial({ color: '#ff9b3d' }));
  fuego.position.y = -1.05; fuego.rotation.z = Math.PI;
  n.add(cuerpo, alas, cabina, fuego);
  n.userData.fuego = fuego;
  return n;
}
const nave = crearNave();
espacio.add(nave);
function crearAlien(color) {
  const a = new THREE.Group();
  const piel = mat(color, { emissive: color, emissiveIntensity: 0.2 });
  const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 16), piel);
  const platillo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.1, 8, 28), mat('#c9c4e8', { metalness: 0.7 }));
  platillo.rotation.x = 1.3; platillo.position.y = -0.18;
  a.add(cabeza, platillo);
  for (const l of [-1, 1]) {
    const ojo = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshBasicMaterial({ color: '#0a0316' }));
    ojo.position.set(l * 0.15, 0.08, 0.35);
    const antena = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.32), piel);
    antena.position.set(l * 0.2, 0.45, 0); antena.rotation.z = -l * 0.45;
    const bolita = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshBasicMaterial({ color: '#f2c46d' }));
    bolita.position.set(l * 0.27, 0.6, 0);
    a.add(ojo, antena, bolita);
  }
  return a;
}
const geoLaser = new THREE.CapsuleGeometry(0.07, 0.4, 4, 8);
const matLaser = new THREE.MeshBasicMaterial({ color: '#5ee6d0' });
const geoBomba = new THREE.SphereGeometry(0.27, 16, 12);
const matBomba = new THREE.MeshBasicMaterial({ color: '#ff2d2d' });
const geoNucleo = new THREE.SphereGeometry(0.13, 10, 8);
const matNucleo = new THREE.MeshBasicMaterial({ color: '#fff2a8' });
const resplandor = (color) => new THREE.SpriteMaterial({ map: brillo, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const matHaloBomba = resplandor('#ff7a1a');
// Proyectil enemigo: bola roja con centro claro, halo naranja y estela
function crearBomba() {
  const b = new THREE.Group();
  const nucleo = new THREE.Mesh(geoNucleo, matNucleo);
  nucleo.position.z = 0.25;
  b.add(new THREE.Mesh(geoBomba, matBomba), nucleo);
  for (const [y, tam] of [[0, 1.5], [0.45, 0.85], [0.8, 0.55]]) {
    const h = new THREE.Sprite(matHaloBomba);
    h.position.y = y; h.scale.set(tam, tam, 1);
    b.add(h);
  }
  return b;
}
// Destello breve donde hay un impacto
function destello(x, y, color) {
  const h = new THREE.Sprite(resplandor(color));
  h.position.set(x, y, 0.5);
  espacio.add(h);
  animar(0.3, (e) => { h.scale.setScalar(0.5 + e * 2); h.material.opacity = 1 - e; })
    .then(() => { h.removeFromParent(); h.material.dispose(); });
}

let juego = null;
const teclas = new Set();
function limpiarJuego() {
  if (!juego) return;
  [...juego.aliens, ...juego.laser, ...juego.bombas].forEach((o) => o.removeFromParent());
  juego = null;
}
function empezarJuego() {
  limpiarJuego();
  quitar(confeti.map((c) => c.m)); confeti = [];
  const aliens = [];
  for (let f = 0; f < 3; f++) for (let c = 0; c < 5; c++) {
    const a = crearAlien(['#7dff6b', '#ff7ad9', '#ffb03d'][f]);
    a.userData = { bx: (c - 2) * 1.5, by: 4.6 - f * 1.35, fase: c + f };
    a.position.set(a.userData.bx, a.userData.by + 9, 0);
    espacio.add(a); aliens.push(a);
  }
  juego = { aliens, laser: [], bombas: [], vidas: 3, t: 0, disparo: 0, bomba: 1.5, escudo: 1, destino: 0, total: aliens.length };
  nave.position.set(0, -5.6, 0);
  nave.visible = true;
  marcador();
}
const hud = (a, b) => { $('vidas').textContent = a; $('bajas').textContent = b; };
const marcador = () => hud('Vidas: ' + juego.vidas, `Aliens: ${juego.aliens.length}/${juego.total}`);
function empezarReto() {
  quitar(confeti.map((c) => c.m)); confeti = [];
  document.body.classList.add('jugando');
  $('marcador').hidden = false;
  boton(null);
  progreso(reto.ayuda);
  reto.iniciar();
  fase = 'juego';
}
function terminarJuego(gano) {
  if (fase !== 'juego') return;
  fase = 'menu';
  document.body.classList.remove('jugando');
  $('marcador').hidden = true;
  if (gano) {
    estado.desbloqueada = true; guardar();
    fanfarria();
    limpiarJuego();
    celebrar();
  } else {
    nota(220, 0.7, 'sawtooth', 0.1, 0, 60);
    limpiarJuego();
    nave.visible = false;
    mensaje(reto.derrota, 'No pasa nada, puedes intentarlo las veces que quieras.');
    boton('Volver a intentar', empezarReto);
    progreso('');
  }
}
function pasoJuego(dt) {
  const j = juego;
  j.t += dt; j.escudo -= dt; j.disparo -= dt; j.bomba -= dt;
  const dir = (teclas.has('ArrowRight') || teclas.has('d') ? 1 : 0) - (teclas.has('ArrowLeft') || teclas.has('a') ? 1 : 0);
  j.destino = THREE.MathUtils.clamp(j.destino + dir * 9 * dt, -4.4, 4.4);
  const dx = j.destino - nave.position.x;
  nave.position.x += dx * Math.min(1, dt * 14);
  nave.rotation.y = THREE.MathUtils.clamp(dx, -0.7, 0.7);
  nave.userData.fuego.scale.y = azar(0.7, 1.4);
  nave.visible = j.escudo <= 0 || Math.floor(j.t * 12) % 2 === 0;

  if (j.disparo <= 0) {
    j.disparo = 0.27;
    const l = new THREE.Mesh(geoLaser, matLaser);
    l.position.set(nave.position.x, nave.position.y + 0.9, 0);
    espacio.add(l); j.laser.push(l);
    nota(900, 0.07, 'square', 0.025, 0, 300);
  }
  const vaiven = Math.sin(j.t * 0.9) * 1.2;
  let masBajo = 99;
  for (const a of j.aliens) {
    const meta = a.userData.by - j.t * 0.17;
    a.position.x = a.userData.bx + vaiven;
    a.position.y += (meta - a.position.y) * Math.min(1, dt * 3);
    a.rotation.y = Math.sin(j.t * 2 + a.userData.fase) * 0.5;
    a.position.z = Math.sin(j.t * 3 + a.userData.fase) * 0.2;
    masBajo = Math.min(masBajo, a.position.y);
  }
  if (j.bomba <= 0 && j.aliens.length) {
    j.bomba = azar(0.8, 1.4);
    const a = j.aliens[Math.floor(Math.random() * j.aliens.length)];
    const b = crearBomba();
    b.position.copy(a.position);
    espacio.add(b); j.bombas.push(b);
  }
  j.laser = j.laser.filter((l) => {
    l.position.y += 14 * dt;
    const i = j.aliens.findIndex((a) => Math.hypot(a.position.x - l.position.x, a.position.y - l.position.y) < 0.6);
    if (i >= 0) {
      const [a] = j.aliens.splice(i, 1);
      destello(a.position.x, a.position.y, '#bfffb0');
      nota(200, 0.18, 'sawtooth', 0.08, 0, 50);
      a.removeFromParent(); l.removeFromParent(); marcador();
      return false;
    }
    if (l.position.y > 9) { l.removeFromParent(); return false; }
    return true;
  });
  j.bombas = j.bombas.filter((b) => {
    b.position.y -= 4.2 * dt;
    b.scale.setScalar(1 + Math.sin(j.t * 20) * 0.2);
    if (j.escudo <= 0 && Math.hypot(b.position.x - nave.position.x, b.position.y - nave.position.y) < 0.65) {
      j.vidas--; j.escudo = 1.6;
      destello(nave.position.x, nave.position.y, '#ff5a3c');
      nota(140, 0.4, 'sawtooth', 0.12, 0, 40);
      navigator.vibrate?.(120);
      b.removeFromParent(); marcador();
      return false;
    }
    if (b.position.y < -9) { b.removeFromParent(); return false; }
    return true;
  });
  if (!j.aliens.length) terminarJuego(true);
  else if (j.vidas <= 0 || masBajo < -4.6) terminarJuego(false);
}

const retoEspacio = {
  escena: espacio, camara: camJuego, medio: [5.2, 8],
  nombre: 'La batalla espacial',
  invitacion: 'Salva el espacio derrotando a todos los aliens.',
  ayuda: 'Arrastra para mover la nave. Dispara sola.',
  derrota: 'Los aliens ganaron esta vez',
  iniciar: empezarJuego, paso: pasoJuego,
  abajo: (e) => dirigirNave(e), arrastrar: (e) => dirigirNave(e),
};
const retos = [retoEspacio, ...crearRetos({
  azar, animar, mover, lienzo, estrella, marco, puntos, explotar, nota, hud,
  progreso: (t) => progreso(t), terminar: (g) => terminarJuego(g),
})];
const numeroDeReto = () => estado.guardados.length % retos.length;
let reto = retoEspacio;
listos = true;
ajustar();

/* ---------- Flujo de pantallas ---------- */
let fase = 'carga';
let enReto = false;
let accion = null;
let cuentaBeso = null;
const mensaje = (t, p) => { $('titulo').textContent = t; $('texto').textContent = p; };
const progreso = (t) => { $('progreso').textContent = t; };
function boton(etiqueta, fn) {
  const b = $('principal');
  b.hidden = !etiqueta;
  b.textContent = etiqueta || '';
  accion = fn || null;
  b.disabled = false;
  $('secundario').hidden = true;
  $('secundario').disabled = false;
  $('crono').hidden = true;
  cuentaBeso = null;
}
function segundoBoton(etiqueta, fn) {
  const b = $('secundario');
  b.textContent = etiqueta;
  b.hidden = false;
  b.onclick = () => { activarAudio(); fn(); };
}
$('principal').onclick = () => { activarAudio(); const f = accion; accion = null; f?.(); };
const cuenta = () => `${estado.guardados.length} de ${TOTAL} en tu caja`;

function abrirTelon(abierto) {
  return Promise.all(telones.map((t, i) => mover(t, { x: (i ? 1 : -1) * (abierto ? 11.5 : 4.4) }, 1.4)));
}
function inicio() {
  fase = 'menu';
  enReto = false;
  llenarCaja();
  progreso(cuenta());
  if (!restantes().length) return final();
  if (restantes().length === 1 && TOTAL > 1) return pedirBeso();
  const vacia = !estado.guardados.length;
  const siguiente = retos[numeroDeReto()];
  mensaje(vacia ? 'Tu caja está vacía' : 'Tu caja se va llenando',
    `Tu siguiente reto: ${siguiente.nombre.toLowerCase()}. ${siguiente.invitacion}`);
  boton('Jugar', irAlReto);
}
function irAlReto() {
  quitar(baraja); baraja = [];
  reto = retos[numeroDeReto()];
  enReto = true;
  nave.visible = false;
  nota(120, 0.8, 'sawtooth', 0.07, 0, 900);
  ajustar();
  empezarReto();
}
async function elegir() {
  enReto = false;
  fase = 'barajando';
  llenarCaja();
  mensaje(restantes().length === 1 ? 'La última carta' : '¡Reto superado!', 'El mago está barajando tus cartas…');
  boton(null); progreso(cuenta());
  await barajar();
  fase = 'elegir';
  mensaje('Elige una carta', 'Toca la que te llame. Ninguna sabe todavía que es la tuya.');
  boton('Elegir al azar', () => tomar(Math.floor(Math.random() * baraja.length)));
}
async function tomar(i) {
  if (fase !== 'elegir' || !baraja[i]) return;
  fase = 'revelando';
  resaltar(-1);
  aura.material.opacity = 0;
  apuntando = false;
  boton(null);
  const n = sortear(restantes());
  estado.pendiente = n; estado.desbloqueada = false; guardar();
  elegida = baraja.splice(i, 1)[0];
  ponerNumero(elegida, n);
  mensaje('…', 'Abracadabra');
  nota(200, 1.4, 'triangle', 0.1, 0, 1200);
  baraja.forEach((c, k) => mover(c, { x: c.position.x * 2.5, y: -12, rz: azar(-3, 3) }, 0.9, { espera: k * 0.06 }));
  await mover(elegida, { x: 0, y: 0.4, z: 3, rz: 0, s: 1.15 }, 0.8);
  await mover(elegida, { ry: Math.PI * 7 }, 1.5);
  revelar(n);
}
function revelar(n) {
  fase = 'revelada';
  fanfarria();
  explotar(magia, 0, 0.4, 2.6, 180);
  navigator.vibrate?.([60, 40, 120]);
  mensaje(`Regalo número ${n}`, 'Enséñale esta carta a tu mago. Él sabe qué hacer.');
  boton('Guardar en mi caja', meterEnCaja);
}
async function meterEnCaja() {
  fase = 'guardando';
  boton(null);
  const n = estado.pendiente, i = estado.guardados.length;
  estado.guardados.push(n); estado.pendiente = null; guardar();
  const c = elegida, destino = lugarEnCaja(i);
  await mover(c, { y: 1.2, z: 1, s: 0.7 }, 0.45);
  await mover(c, { x: destino.x, y: destino.y, z: destino.z, rx: 0.42, ry: Math.PI * 9, s: ESCALA_CAJA }, 0.9);
  enCaja.push(c); elegida = null;
  nota(880, 0.5, 'sine', 0.15); nota(1320, 0.6, 'sine', 0.1, 0.08);
  explotar(magia, destino.x, destino.y + 0.5, destino.z + 0.5, 40, 4);
  animar(0.5, (e) => caja.scale.setScalar(1 + Math.sin(e * Math.PI) * 0.1));
  inicio();
}
async function final() {
  fase = 'final';
  mensaje('¡Caja completa!', 'La magia terminó… por ahora. Ahora abre tu caja.');
  fanfarria();
  fuegos(12);
  boton('Jugar de nuevo', confirmarRepetir);
}
// Segundo toque para confirmar, dentro de la página: hay visores que bloquean confirm()
function confirmarRepetir() {
  mensaje('¿Empezar de nuevo?', 'La caja se vaciará y volverás a ganar cada carta.');
  boton('Sí, vaciar la caja', repetir);
}
async function repetir() {
  boton(null);
  // Las cartas bajan, la caja se cierra, gira y vuelve a abrirse vacía
  enCaja.forEach((c) => mover(c, { s: 0.01 }, 0.3));
  await mover(tapa, { rx: 0 }, 0.8);
  nota(150, 0.2, 'square', 0.1);
  estado = { guardados: [], pendiente: null, desbloqueada: false };
  guardar();
  llenarCaja();
  await animar(0.8, (e) => { caja.rotation.y = e * Math.PI * 2; });
  await mover(tapa, { rx: -1.85 }, 0.9);
  fanfarria();
  explotar(magia, 0, -2.5, 2, 220, 9);
  contarCuento();
}

/* ---------- Animaciones de victoria ---------- */
function fuegos(cuantos) {
  for (let i = 0; i < (calma ? 2 : cuantos); i++) {
    animar(0.01, () => {}, { espera: i * 0.32 }).then(() => {
      const x = azar(-2.8, 2.8), y = azar(-0.5, 3.5);
      explotar(magia, x, y, 1.5, 55, 5);
      destelloMagico(x, y, ['#f2c46d', '#5ee6d0', '#ff5a8a'][i % 3]);
      nota(azar(600, 1200), 0.3, 'triangle', 0.07, 0, 200);
    });
  }
}
function destelloMagico(x, y, color) {
  const h = halo(color, 0.5, x, y, 1.4, 1);
  animar(0.7, (e) => { h.scale.setScalar(0.5 + e * 4); h.material.opacity = 1 - e; })
    .then(() => { h.removeFromParent(); h.material.dispose(); });
}
async function celebrar() {
  fase = 'victoria';
  enReto = false;
  llenarCaja();
  mensaje('¡Ganaste!', 'Reto superado. Te ganaste una carta.');
  boton(null);
  progreso(cuenta());
  trofeo.visible = true;
  trofeo.position.set(0, -3, 1);
  trofeo.scale.setScalar(0.1);
  fuegos(7);
  await mover(trofeo, { y: 0.9, s: 1.35 }, 0.9, { curva: rebote });
  await animar(1.5, (e) => {
    trofeo.userData.estrella.rotation.y = e * Math.PI * 4;
    trofeo.userData.rayos.rotation.z = -e * 2;
  });
  await mover(trofeo, { y: 7, s: 0.2 }, 0.5);
  trofeo.visible = false;
  elegir();
}

/* ---------- El cuento del principio ---------- */
const CUENTO = [
  ['La caja sin nada', 'Había una vez una caja mágica: preciosa por fuera y guardando un gran secreto.'],
  ['Estaba vacía', 'El mago probó con monedas, pañuelos y conejos. Todo desaparecía. Nada quería quedarse.'],
  ['Requiere de ti', 'Porque esa caja solo guarda lo que se gana con valor, memoria, buen ojo y mucho cariño.'],
  ['Tu turno', 'Cada reto que superes encenderá una carta, y carta por carta la caja dejará de estar vacía.'],
];
async function contarCuento(i = 0) {
  fase = 'menu';
  if (i >= CUENTO.length) {
    mover(tapa, { rx: -1.85 }, 0.6);
    return inicio();
  }
  mensaje(...CUENTO[i]);
  progreso('');
  boton(i === CUENTO.length - 1 ? 'Llenar mi caja' : 'Seguir el cuento', () => contarCuento(i + 1));
  if (i < CUENTO.length - 1) segundoBoton('Saltar', () => contarCuento(CUENTO.length));
  nota(392 + i * 110, 0.6, 'sine', 0.08);
  // La caja empieza cerrada y se abre para mostrar que no hay nada
  if (i === 0) tapa.rotation.x = 0;
  if (i === 1) {
    await mover(tapa, { rx: -1.85 }, 1.2, { curva: rebote });
  }
  if (i === 2) animar(1.2, (e) => { luzCaja.intensity = 6 + Math.sin(e * Math.PI * 3) ** 2 * 25; });
}

/* ---------- La última carta se gana con un beso ---------- */
function pedirBeso() {
  mensaje('¿Ya te saboreaste al mago?', 'La última carta no se gana jugando. Tienes 30 segundos para darle su beso.');
  corazon.visible = true;
  latiendo = true;
  boton('Sí', aceptarBeso);
  segundoBoton('No', () => {
    nota(330, 0.35, 'triangle', 0.1, 0, 180);
    mensaje('¿Y qué esperas?', 'Sin beso no hay última carta. Ve por tu mago y vuelve a contestar.');
  });
  // Ni Sí ni No hasta que pasen 30 segundos
  $('principal').disabled = $('secundario').disabled = true;
  $('crono').hidden = false;
  cuentaBeso = { fin: Date.now() + 30000, ultimo: 0 };
  contar();
}
function contar() {
  const ms = cuentaBeso.fin - Date.now(), s = Math.ceil(ms / 1000);
  if (ms <= 0) {
    cuentaBeso = null;
    $('crono').hidden = true;
    $('principal').disabled = $('secundario').disabled = false;
    mensaje('¿Ya te saboreaste al mago?', 'Se acabó el tiempo. Ahora sí, contesta.');
    nota(988, 0.5, 'triangle', 0.12);
    return;
  }
  $('crono').style.setProperty('--resto', `${(ms / 300).toFixed(1)}%`);
  if (s !== cuentaBeso.ultimo) {
    cuentaBeso.ultimo = s;
    $('crono').textContent = s;
    nota(s <= 5 ? 880 : 660, 0.06, 'sine', 0.05);
  }
}
async function aceptarBeso() {
  latiendo = false;
  boton(null);
  estado.desbloqueada = true; guardar();
  mensaje('¡Qué rico!', 'El mago acepta tu pago.');
  fanfarria();
  navigator.vibrate?.([80, 60, 80]);
  explotar(magia, 0, 0.9, 1.5, 140);
  await mover(corazon, { s: 1.9 }, 0.5, { curva: rebote });
  await mover(corazon, { s: 0.01, ry: Math.PI * 4 }, 0.7);
  corazon.visible = false;
  corazon.scale.setScalar(1);
  corazon.rotation.y = 0;
  elegir();
}

/* ---------- Entrada ---------- */
const rayo = new THREE.Raycaster();
function puntero(e) {
  return new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
}
function dirigirNave(e) {
  rayo.setFromCamera(puntero(e), camJuego);
  const t = -rayo.ray.origin.z / rayo.ray.direction.z;
  juego.destino = THREE.MathUtils.clamp(rayo.ray.origin.x + rayo.ray.direction.x * t, -4.4, 4.4);
}
let inclinacion = { x: 0, y: 0 };
canvas.addEventListener('pointerdown', (e) => {
  activarAudio();
  if (fase === 'juego') { canvas.setPointerCapture(e.pointerId); return reto.abajo?.(e, puntero(e)); }
  if (fase === 'elegir') {
    apuntando = true;
    resaltar(cartaBajo(e));
  }
});
addEventListener('pointermove', (e) => {
  inclinacion = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 };
  if (fase === 'juego') reto.arrastrar?.(e);
  if (fase === 'elegir') resaltar(e.target === canvas ? cartaBajo(e) : -1);
});
canvas.addEventListener('pointerup', (e) => {
  if (fase === 'juego') reto.arriba?.(e);
  // Se elige al soltar: con el dedo se puede recorrer el abanico antes de decidir
  if (fase === 'elegir' && apuntando) {
    const i = cartaBajo(e);
    if (i >= 0) tomar(i);
    else resaltar(-1);
  }
  apuntando = false;
});
canvas.addEventListener('pointercancel', () => { apuntando = false; resaltar(-1); });
addEventListener('keydown', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  teclas.add(k);
  if (fase === 'juego' && !e.repeat) reto.tecla?.(k);
});
addEventListener('keyup', (e) => teclas.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
addEventListener('blur', () => teclas.clear());

/* ---------- Ciclo ---------- */
var listos = false;
function ajustar() {
  const w = innerWidth, h = innerHeight, asp = w / h;
  renderer.setSize(w, h, false);
  for (const { camara: cam, medio, encuadre, mirar } of [{ camara, medio: [4.3, 6.8] }, ...(listos ? retos : [])]) {
    cam.aspect = asp;
    encuadre?.(asp);
    if (medio) {
      const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      cam.position.z = Math.max(medio[1] / t, medio[0] / (t * asp));
    }
    mirar?.();
    cam.updateProjectionMatrix();
  }
}
addEventListener('resize', ajustar);
ajustar();

let reloj = 0;
function paso(dt) {
  reloj += dt;
  tweens = tweens.filter((w) => {
    w.t += dt;
    if (w.t < 0) return true;
    const p = Math.min(1, w.t / w.dur);
    w.paso(w.curva(p));
    if (p === 1) { w.fin(); return false; }
    return true;
  });
  confeti = confeti.filter((c) => {
    c.vida -= dt; c.vy -= 7 * dt;
    c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt;
    c.m.rotation.x += c.giro * dt; c.m.rotation.y += c.giro * 0.7 * dt;
    c.vx *= 1 - dt;
    if (c.vida < 0) { c.m.removeFromParent(); return false; }
    return true;
  });
  if (fase === 'juego') reto.paso(dt);
  if (cuentaBeso) contar();
  if (corazon.visible && latiendo) {
    // Latido doble
    const t = reloj % 1.3;
    corazon.scale.setScalar(1 + (calma ? 0 : Math.max(0, Math.sin(t * 14)) * (t < 0.45 ? 0.16 : 0)));
    corazon.rotation.y = Math.sin(reloj) * 0.45 * (calma ? 0 : 1);
  }
  const q = calma ? 0 : 1;
  polvo.rotation.y = Math.sin(reloj * 0.1) * 0.25 * q;
  polvo.position.y = Math.sin(reloj * 0.4) * 0.3 * q;
  estrellas.position.y = -((reloj * 0.8) % 2) * q;
  planeta.rotation.y += dt * 0.1 * q;
  if (fase === 'elegir') {
    const k = Math.min(1, dt * 12);
    const hacia = (v, meta) => v + (meta - v) * k;
    baraja.forEach((c, i) => {
      const l = lugarAbanico(i, baraja.length), sobre = i === resaltada;
      c.position.y = hacia(c.position.y, l.y + (sobre ? 0.55 : Math.sin(reloj * 2 + i) * 0.12 * q));
      c.position.z = hacia(c.position.z, l.z + (sobre ? 1 : 0));
      c.scale.setScalar(hacia(c.scale.x, sobre ? 1.18 : resaltada < 0 ? 1 : 0.94));
      c.rotation.z = hacia(c.rotation.z, sobre ? 0 : l.rz);
      c.rotation.y = hacia(c.rotation.y, (sobre ? Math.sin(reloj * 4) * 0.22 : Math.sin(reloj * 1.3 + i * 1.7) * 0.18 + inclinacion.x * 0.4) * q);
      c.rotation.x = inclinacion.y * 0.3 * q;
      if (sobre) aura.position.set(c.position.x, c.position.y, c.position.z - 0.35);
    });
    aura.material.opacity = hacia(aura.material.opacity, resaltada < 0 ? 0 : 0.7 + Math.sin(reloj * 6) * 0.15 * q);
  }
  if (fase === 'revelada' && elegida) {
    elegida.rotation.y = Math.PI * 7 + (Math.sin(reloj * 1.5) * 0.25 + inclinacion.x * 0.6) * q;
    elegida.position.y = 0.4 + Math.sin(reloj * 2) * 0.1 * q;
  }
}
const dibujar = () => renderer.render(enReto ? reto.escena : magia, enReto ? reto.camara : camara);
let antes = performance.now();
function ciclo(ahora) {
  const dt = Math.min(0.05, Math.max(0, (ahora - antes) / 1000));
  antes = ahora;
  paso(dt); dibujar();
  requestAnimationFrame(ciclo);
}

async function arrancar() {
  await Promise.race([document.fonts.load('360px Limelight'), new Promise((r) => setTimeout(r, 2500))]);
  texDorso.t = texturaDorso();
  if (window.__PRUEBA) window.__PRUEBA = { paso, dibujar, ver: () => ({ fase, estado, juego, reto }), tomar };
  else requestAnimationFrame(ciclo);

  llenarCaja();
  if (estado.pendiente) {
    // Recargó la página con una carta revelada: se muestra la misma.
    abrirTelon(true);
    elegida = crearCarta(estado.pendiente);
    elegida.position.set(0, 0.4, 3); elegida.rotation.y = Math.PI * 7; elegida.scale.setScalar(1.15);
    progreso(cuenta());
    revelar(estado.pendiente);
  } else if (estado.desbloqueada && restantes().length) {
    abrirTelon(true);
    elegir();
  } else {
    mensaje('La baraja mágica', 'Alguien preparó algo para ti.');
    boton('Abrir el telón', async () => {
      boton(null);
      fanfarria();
      if (!estado.guardados.length) tapa.rotation.x = 0;
      await abrirTelon(true);
      if (estado.guardados.length) inicio();
      else contarCuento();
    });
  }
}
arrancar();
