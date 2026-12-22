// Los retos 2, 3 y 4. El reto 1 (espacio) vive en app.js.
import * as THREE from './vendor/three.module.min.js';

export function crearRetos({ azar, animar, mover, lienzo, estrella, marco, puntos, explotar, nota, hud, progreso, terminar }) {
  const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25, ...extra });
  const pausa = (s) => animar(s, () => {});
  function escenario(fondo) {
    const escena = new THREE.Scene();
    escena.background = new THREE.Color(fondo);
    escena.add(new THREE.HemisphereLight('#fff0d6', '#2a0f55', 2));
    const luz = new THREE.DirectionalLight('#ffffff', 1.6);
    luz.position.set(3, 7, 6);
    escena.add(luz);
    const camara = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
    const grupo = new THREE.Group(); // todo lo de una partida
    escena.add(grupo);
    return { escena, camara, grupo };
  }
  const bolita = new THREE.SphereGeometry(0.42, 24, 18);

  /* ---------- Reto: carrera en primera persona ---------- */
  function carrera() {
    const base = escenario('#0b0624');
    const { escena, camara, grupo } = base;
    escena.fog = new THREE.Fog('#0b0624', 14, 55);
    const META = 450, CARRIL = 1.6;
    const suelo = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 140), mat('#2b1257'));
    suelo.rotation.x = -Math.PI / 2; suelo.position.z = -60;
    escena.add(suelo);
    const borde = new THREE.MeshBasicMaterial({ color: '#f2c46d' });
    for (const x of [-2.6, 2.6]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 140), borde);
      b.position.set(x, 0.04, -60); escena.add(b);
    }
    const cielo = puntos(350, '#cfe4ff', 0.25, () => [azar(-40, 40), azar(3, 30), azar(-60, -30)]);
    cielo.material.fog = false;
    escena.add(cielo);
    // Marcas y faroles que pasan de largo: dan la sensación de velocidad
    const pasan = [];
    const marca = new THREE.MeshBasicMaterial({ color: '#8f6bd8' });
    for (let i = 0; i < 16; i++) for (const x of [-0.8, 0.8]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 1.4), marca);
      m.position.set(x, 0.02, -i * 3.6); escena.add(m); pasan.push({ m, largo: 57.6 });
    }
    for (let i = 0; i < 10; i++) for (const x of [-3.5, 3.5]) {
      const farol = new THREE.Group();
      const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.6, 8), mat('#5b3b91'));
      poste.position.y = 1.3;
      const luz = new THREE.Mesh(bolita, new THREE.MeshBasicMaterial({ color: i % 2 ? '#5ee6d0' : '#ff5a8a' }));
      luz.scale.setScalar(0.6); luz.position.y = 2.75;
      farol.add(poste, luz); farol.position.set(x, 0, -i * 5.5); escena.add(farol); pasan.push({ m: farol, largo: 55 });
    }

    let p;
    function obstaculo() {
      const libre = Math.floor(Math.random() * 3);
      const cuantos = Math.random() < 0.5 ? 2 : 1;
      const carriles = [0, 1, 2].filter((c) => c !== libre).sort(() => Math.random() - 0.5).slice(0, cuantos);
      for (const c of carriles) {
        const bajo = Math.random() < 0.55;
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(1.3, bajo ? 0.6 : 2.4, 0.5),
          mat(bajo ? '#ffb03d' : '#d3164b', { emissive: bajo ? '#5a3300' : '#4a0015' }));
        m.position.set((c - 1) * CARRIL, bajo ? 0.3 : 1.2, -45);
        grupo.add(m);
        p.obstaculos.push({ m, c, bajo, visto: false });
      }
    }
    const cambiar = (d) => { p.carril = Math.max(0, Math.min(2, p.carril + d)); nota(400, 0.06, 'sine', 0.05, 0, 600); };
    const saltar = () => { if (p.y === 0) { p.vy = 7; nota(300, 0.18, 'square', 0.05, 0, 800); } };
    let gesto = null;
    return {
      ...base,
      nombre: 'La carrera',
      invitacion: 'Corre por el camino encantado hasta la meta sin chocar.',
      ayuda: 'Desliza a los lados para cambiar de carril. Toca para saltar.',
      derrota: 'Tropezaste en el camino',
      encuadre(aspecto) {
        camara.fov = Math.min(88, Math.max(62, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(0.44) / aspecto))));
      },
      iniciar() {
        grupo.clear();
        p = { carril: 1, y: 0, vy: 0, dist: 0, vidas: 3, espera: 0.8, escudo: 0, t: 0, obstaculos: [] };
        gesto = null;
        camara.position.set(0, 1.7, 0); camara.rotation.set(-0.1, 0, 0);
        this.marcador();
      },
      marcador() { hud('Vidas: ' + p.vidas, `Meta en ${Math.max(0, Math.ceil(META - p.dist))} m`); },
      paso(dt) {
        const v = 11 + (p.dist / META) * 7;
        p.t += dt; p.dist += v * dt; p.escudo -= dt; p.espera -= dt;
        if (p.espera <= 0 && p.dist < META - 40) { p.espera = 12 / v; obstaculo(); }
        p.vy -= 18 * dt; p.y = Math.max(0, p.y + p.vy * dt); if (p.y === 0) p.vy = 0;
        camara.position.x += ((p.carril - 1) * CARRIL - camara.position.x) * Math.min(1, dt * 12);
        camara.position.y = 1.7 + p.y + (p.y ? 0 : Math.abs(Math.sin(p.t * 9)) * 0.08);
        for (const o of pasan) { o.m.position.z += v * dt; if (o.m.position.z > 3) o.m.position.z -= o.largo; }
        for (const o of p.obstaculos) {
          o.m.position.z += v * dt;
          if (!o.visto && o.m.position.z > -0.7) {
            o.visto = true;
            if (o.c === p.carril && (!o.bajo || p.y < 0.45) && p.escudo <= 0) {
              p.vidas--; p.escudo = 1;
              o.m.visible = false;
              nota(140, 0.4, 'sawtooth', 0.12, 0, 40);
              navigator.vibrate?.(150);
              explotar(escena, camara.position.x, 1.4, -3, 30, 3);
            }
          }
          if (o.m.position.z > 2) o.m.removeFromParent();
        }
        p.obstaculos = p.obstaculos.filter((o) => o.m.parent);
        this.marcador();
        if (p.vidas <= 0) terminar(false);
        else if (p.dist >= META) terminar(true);
      },
      abajo(e) { gesto = { x: e.clientX, y: e.clientY, usado: false }; },
      arrastrar(e) {
        if (!gesto || gesto.usado) return;
        const dx = e.clientX - gesto.x, dy = e.clientY - gesto.y;
        if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) { cambiar(Math.sign(dx)); gesto.usado = true; }
        else if (dy < -30) { saltar(); gesto.usado = true; }
      },
      arriba() { if (gesto && !gesto.usado) saltar(); gesto = null; },
      tecla(k) {
        if (k === 'ArrowLeft' || k === 'a') cambiar(-1);
        if (k === 'ArrowRight' || k === 'd') cambiar(1);
        if (k === 'ArrowUp' || k === 'w' || k === ' ') saltar();
      },
      estado: () => p,
    };
  }

  /* ---------- Reto: memorama ---------- */
  function memorama() {
    const base = escenario('#160a33');
    const { escena, camara, grupo } = base;
    escena.add(puntos(200, '#f2c46d', 0.14, () => [azar(-10, 10), azar(-9, 9), azar(-8, -1)]));
    const dibujos = [
      (g) => { g.fillStyle = '#c8922f'; estrella(g, 256, 384, 170, 5, 0.45); },
      (g) => {
        g.fillStyle = '#b0123f'; g.beginPath(); g.moveTo(256, 540);
        g.bezierCurveTo(20, 370, 120, 170, 256, 300); g.bezierCurveTo(392, 170, 492, 370, 256, 540); g.fill();
      },
      (g) => {
        g.fillStyle = '#3b2a91'; g.beginPath(); g.arc(256, 384, 150, 0, 7); g.fill();
        g.fillStyle = '#fff4de'; g.beginPath(); g.arc(325, 335, 130, 0, 7); g.fill();
      },
      (g) => { // diamante
        g.fillStyle = '#d3164b'; g.beginPath();
        g.moveTo(256, 200); g.lineTo(396, 384); g.lineTo(256, 568); g.lineTo(116, 384); g.fill();
      },
      (g) => { // trébol
        g.fillStyle = '#12806a';
        for (const [x, y] of [[256, 290], [176, 410], [336, 410]]) { g.beginPath(); g.arc(x, y, 82, 0, 7); g.fill(); }
        g.beginPath(); g.moveTo(256, 390); g.lineTo(310, 560); g.lineTo(202, 560); g.fill();
      },
      (g) => { // sombrero de mago
        g.fillStyle = '#2e2350'; g.fillRect(170, 240, 172, 260); g.fillRect(100, 480, 312, 46);
        g.fillStyle = '#c8922f'; g.fillRect(170, 420, 172, 50);
      },
      (g) => { // rayo
        g.fillStyle = '#e8710a'; g.beginPath();
        for (const [x, y] of [[296, 190], [146, 420], [244, 420], [206, 580], [370, 330], [266, 330]]) g.lineTo(x, y);
        g.fill();
      },
      (g) => { // corona
        g.fillStyle = '#7b2fbf'; g.beginPath();
        for (const [x, y] of [[106, 500], [96, 260], [186, 370], [256, 220], [326, 370], [416, 260], [406, 500]]) g.lineTo(x, y);
        g.fill();
        g.fillRect(106, 520, 300, 40);
      },
    ];
    const figura = dibujos.map((d) => lienzo(512, 768, (g, w, h) => { marco(g, w, h, '#fff4de', '#b0123f'); d(g); }));
    const dorso = lienzo(512, 768, (g, w, h) => { marco(g, w, h, '#2b0f52', '#f2c46d'); g.fillStyle = '#f2c46d'; estrella(g, w / 2, h / 2, 130, 8, 0.45); });
    const geo = new THREE.PlaneGeometry(1.8, 2.7);
    const cara = (t) => new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.4 });
    let p;
    async function voltear(i) {
      const partida = p, c = p.cartas[i];
      if (!c || p.ocupado || c.abierta) return;
      c.abierta = true;
      nota(600, 0.08, 'sine', 0.08);
      mover(c.m, { ry: Math.PI }, 0.3);
      p.abiertas.push(c);
      if (p.abiertas.length < 2) return;
      p.ocupado = true;
      const [a, b] = p.abiertas;
      await pausa(0.75);
      if (partida !== p) return;
      if (a.par === b.par) {
        p.pares++; nota(880, 0.3, 'triangle', 0.12); nota(1320, 0.3, 'triangle', 0.1, 0.09);
        for (const x of [a, b]) explotar(escena, x.m.position.x, x.m.position.y, 0.5, 16, 3);
      } else {
        for (const x of [a, b]) { x.abierta = false; mover(x.m, { ry: 0 }, 0.3); }
      }
      p.abiertas = []; p.ocupado = false;
      hud(`Parejas: ${p.pares}/${figura.length}`, '');
      if (p.pares === figura.length) { await pausa(0.8); if (partida === p) terminar(true); }
    }
    const rayo = new THREE.Raycaster();
    return {
      ...base,
      nombre: 'El memorama',
      invitacion: 'Encuentra las ocho parejas escondidas entre las cartas.',
      ayuda: 'Memoriza las cartas y toca dos iguales.',
      medio: [3.4, 5.4],
      iniciar() {
        grupo.clear();
        const orden = figura.flatMap((_, i) => [i, i]);
        for (let i = orden.length - 1; i > 0; i--) { // mezcla pareja para todas las posiciones
          const j = Math.floor(Math.random() * (i + 1));
          [orden[i], orden[j]] = [orden[j], orden[i]];
        }
        const partida = (p = { abiertas: [], pares: 0, ocupado: true, cartas: [] });
        p.cartas = orden.map((par, i) => {
          const m = new THREE.Group();
          const atras = new THREE.Mesh(geo, cara(dorso));
          const frente = new THREE.Mesh(geo, cara(figura[par]));
          frente.rotation.y = Math.PI; frente.position.z = -0.01;
          m.add(atras, frente);
          m.position.set(((i % 4) - 1.5) * 1.22, (1.5 - Math.floor(i / 4)) * 1.82, 0);
          m.scale.setScalar(0.6);
          m.rotation.y = Math.PI;
          grupo.add(m);
          return { m, par, abierta: false };
        });
        hud(`Parejas: 0/${figura.length}`, '');
        pausa(3).then(() => Promise.all(partida.cartas.map((c) => mover(c.m, { ry: 0 }, 0.4)))).then(() => { partida.ocupado = false; });
      },
      paso() {},
      abajo(e, punto) {
        rayo.setFromCamera(punto, camara);
        const toque = rayo.intersectObjects(grupo.children, true)[0];
        if (toque) voltear(p.cartas.findIndex((c) => c.m === toque.object.parent));
      },
      // Teclado: 1-9 y a-g en orden de lectura
      tecla(k) { const i = '123456789abcdefg'.indexOf(k); if (i >= 0) voltear(i); },
      estado: () => p,
      voltear,
    };
  }

  /* ---------- Reto: la bolita y los sombreros ---------- */
  function sombreros() {
    const base = escenario('#1c0a2e');
    const { escena, camara, grupo } = base;
    escena.add(puntos(220, '#f2c46d', 0.14, () => [azar(-12, 12), azar(-6, 10), azar(-10, -3)]));
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.3, 48), mat('#8d0c33', { roughness: 0.85, metalness: 0 }));
    mesa.position.y = -0.15; mesa.scale.z = 0.6;
    escena.add(mesa);
    const X = [-2.4, 0, 2.4];
    function sombrero() {
      const s = new THREE.Group();
      const negro = mat('#2e2350', { roughness: 0.35, metalness: 0.45 });
      const copa = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 1.5, 32), negro);
      copa.position.y = 0.82;
      const ala = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.12, 32), negro);
      ala.position.y = 0.06;
      const cinta = new THREE.Mesh(new THREE.CylinderGeometry(0.775, 0.79, 0.3, 32), mat('#f2c46d'));
      cinta.position.y = 0.32;
      s.add(copa, ala, cinta);
      return s;
    }
    let p;
    async function barajar(partida) {
      const [s, b] = [p.sombreros, p.bola];
      await pausa(0.4);
      await mover(s[p.con], { y: 1.9 }, 0.45);
      await pausa(0.8);
      await mover(s[p.con], { y: 0 }, 0.45);
      b.visible = false;
      for (let i = 0; i < 7 && partida === p; i++) {
        const [a, c] = [0, 1, 2].sort(() => Math.random() - 0.5);
        const sa = s[a], sc = s[c], xa = sa.position.x, xc = sc.position.x;
        nota(350 + i * 40, 0.15, 'triangle', 0.06, 0, 700);
        await animar(0.55 - i * 0.025, (e) => {
          const arco = Math.sin(e * Math.PI) * 1.2;
          sa.position.set(xa + (xc - xa) * e, 0, arco);
          sc.position.set(xc + (xa - xc) * e, 0, -arco);
        });
      }
      if (partida !== p) return;
      p.listo = true;
      progreso('¿Dónde quedó la bolita? Toca un sombrero.');
    }
    async function escoger(i) {
      const partida = p;
      if (!p.listo || !p.sombreros[i]) return;
      p.listo = false;
      const gano = i === p.con;
      p.bola.position.x = p.sombreros[p.con].position.x;
      p.bola.visible = true;
      await mover(p.sombreros[i], { y: 1.9 }, 0.5);
      if (gano) { explotar(escena, p.bola.position.x, 0.6, 0.5, 70, 5); nota(880, 0.5, 'triangle', 0.14); }
      else await mover(p.sombreros[p.con], { y: 1.9 }, 0.5);
      await pausa(0.9);
      if (partida === p) terminar(gano);
    }
    const rayo = new THREE.Raycaster();
    return {
      ...base,
      nombre: 'Los sombreros',
      invitacion: 'Sigue la bolita mágica y adivina bajo qué sombrero quedó.',
      ayuda: 'No pierdas de vista la bolita.',
      derrota: 'El sombrero te engañó',
      medio: [3.8, 4.2],
      iniciar() {
        grupo.clear();
        const partida = (p = { listo: false, con: Math.floor(Math.random() * 3) });
        p.sombreros = X.map((x) => { const s = sombrero(); s.position.x = x; grupo.add(s); return s; });
        p.bola = new THREE.Mesh(bolita, mat('#5ee6d0', { emissive: '#1f9c8a' }));
        p.bola.position.set(X[p.con], 0.42, 0);
        grupo.add(p.bola);
        hud('', '');
        barajar(partida);
      },
      encuadre() {},
      mirar() { camara.position.y = camara.position.z * 0.45; camara.lookAt(0, 0.6, 0); },
      paso() {},
      abajo(e, punto) {
        rayo.setFromCamera(punto, camara);
        const toque = rayo.intersectObjects(p.sombreros, true)[0];
        if (toque) escoger(p.sombreros.indexOf(toque.object.parent));
      },
      // Teclas 1, 2 y 3: de izquierda a derecha
      tecla(k) {
        if (/^[1-3]$/.test(k) && p.listo) escoger(p.sombreros.indexOf([...p.sombreros].sort((a, b) => a.position.x - b.position.x)[k - 1]));
      },
      estado: () => p,
      escoger,
    };
  }

  return [carrera(), memorama(), sombreros()];
}
