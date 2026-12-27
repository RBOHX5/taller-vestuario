/* Motor de patronaje: medidas (cm) + parámetros de la prenda -> piezas a escala real. */
(function (root) {
  const H = Math.hypot, rnd = (n, d = 1) => +n.toFixed(d);

  // ---------- Geometría ----------
  class Trazo {
    constructor(x, y) { this.pts = [[x, y]]; this.sa = []; }
    l(x, y, sa) { this.pts.push([x, y]); this.sa.push(sa); return this; }
    c(x1, y1, x2, y2, x, y, sa) {
      const [a, b] = this.pts[this.pts.length - 1], n = 18;
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t;
        this.pts.push([u ** 3 * a + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x,
                       u ** 3 * b + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y]);
        this.sa.push(sa);
      }
      return this;
    }
    fin(sa) { this.sa.push(sa); return this; } // borde de cierre
  }
  const largo = p => p.slice(1).reduce((s, q, i) => s + H(q[0] - p[i][0], q[1] - p[i][1]), 0);
  const curva = (a, b, c, d) => new Trazo(...a).c(...b, ...c, ...d, 0).pts;
  function enLargo(p, d) {
    for (let i = 1; i < p.length; i++) {
      const s = H(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      if (d <= s) return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * d / s, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * d / s];
      d -= s;
    }
    return p[p.length - 1];
  }
  function limpiar(t) { // quita puntos repetidos
    const P = [], S = [], n = t.pts.length;
    for (let i = 0; i < n; i++) {
      const q = t.pts[(i + 1) % n];
      if (H(q[0] - t.pts[i][0], q[1] - t.pts[i][1]) > 0.005) { P.push(t.pts[i]); S.push(t.sa[i] ?? 0); }
    }
    return { pts: P, sa: S };
  }
  function margen(pts, sa) {
    const n = pts.length;
    let area = 0;
    pts.forEach((p, i) => { const q = pts[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; });
    const sg = area > 0 ? 1 : -1, N = pts.map((p, i) => {
      const q = pts[(i + 1) % n], l = H(q[0] - p[0], q[1] - p[1]);
      return [sg * (q[1] - p[1]) / l, -sg * (q[0] - p[0]) / l];
    }), out = [];
    for (let i = 0; i < n; i++) {
      const j = (i + n - 1) % n, [ax, ay] = N[j], [bx, by] = N[i], a = sa[j], b = sa[i], [x, y] = pts[i];
      const det = ax * by - ay * bx, lim = 2.6 * Math.max(a, b, 0.01);
      if (Math.abs(det) > 0.02) {
        const dx = (a * by - b * ay) / det, dy = (ax * b - bx * a) / det;
        if (H(dx, dy) <= lim) { out.push([x + dx, y + dy]); continue; }
      }
      out.push([x + ax * a, y + ay * a]);
      if (Math.abs(a - b) > 0.01 || Math.abs(det) > 0.02) out.push([x + bx * b, y + by * b]);
    }
    return out;
  }
  const caja = pts => {
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
    return { x: a, y: b, w: c - a, h: d - b };
  };
  function normalEn(pts, p) {
    let m = 1e9, r = [1, 0];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length], l = H(b[0] - a[0], b[1] - a[1]);
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l)));
      const d = H(a[0] + t * (b[0] - a[0]) - p[0], a[1] + t * (b[1] - a[1]) - p[1]);
      if (d < m) { m = d; r = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }
    });
    return r;
  }

  // Convierte un trazo en una pieza dibujable
  function pieza(nombre, corte, t, x = {}) {
    const { pts, sa } = limpiar(t), corteP = margen(pts, sa), b = caja(corteP), s = caja(pts), prim = [];
    prim.push({ k: 'poly', s: 'corte', pts: corteP, cerrado: true });
    prim.push({ k: 'poly', s: 'costura', pts, cerrado: true });
    (x.lineas || []).forEach(l => prim.push({ k: 'poly', s: l.s || 'pinza', pts: l.pts }));
    (x.piquetes || []).forEach(p => {
      const [nx, ny] = normalEn(pts, p);
      prim.push({ k: 'poly', s: 'piquete', pts: [[p[0] - nx * .5, p[1] - ny * .5], [p[0] + nx * .5, p[1] + ny * .5]] });
    });
    const chico = b.h < 11 || b.w < 9, cx = x.cx ?? s.x + s.w / 2, cy = x.cy ?? s.y + s.h * .52;
    if ((chico || x.sinHilo) && b.w >= b.h) {
      const f = Math.min(.9, b.h / 6);
      prim.push({ k: 'text', x: s.x + s.w / 2, y: s.y + s.h / 2 - f * .15, t: nombre, z: f, b: 1 });
      prim.push({ k: 'text', x: s.x + s.w / 2, y: s.y + s.h / 2 + f * 1.15, t: corte, z: f * .85 });
    } else {
      const gx = chico ? s.x + s.w * .2 : cx - Math.min(6, s.w * .27), g0 = s.y + s.h * .3, g1 = s.y + s.h * .8, z = Math.min(1.25, s.w / 14, s.h / 12);
      prim.push({ k: 'poly', s: 'hilo', pts: [[gx, g0], [gx, g1]] },
        { k: 'poly', s: 'hilo', pts: [[gx - .5, g0 + 1], [gx, g0], [gx + .5, g0 + 1]] },
        { k: 'poly', s: 'hilo', pts: [[gx - .5, g1 - 1], [gx, g1], [gx + .5, g1 - 1]] });
      [nombre, corte, `${rnd(s.w)} × ${rnd(s.h)} cm sin costura`].forEach((q, i) =>
        prim.push({ k: 'text', x: cx + s.w * .04, y: cy + i * z * 1.5, t: q, z: i ? z * .75 : z, b: !i }));
    }
    if (x.doblez) {
      const [y0, y1] = x.doblez, d0 = y0 + (y1 - y0) * .25, d1 = y0 + (y1 - y0) * .75, e = x.dx || 0;
      prim.push({ k: 'poly', s: 'hilo', pts: [[e + .3, d0], [e + 1.4, d0], [e + 1.4, d1], [e + .3, d1]] },
        { k: 'text', x: e + 2.3, y: (d0 + d1) / 2, t: 'DOBLEZ DE LA TELA', z: .7, r: 90 });
    }
    return { nombre, corte, prim, caja: b, w: s.w, h: s.h, n: x.n || 1, alDoblez: !!x.doblez };
  }
  function tira(nombre, corte, w, h, sa, n = 1, extra = {}) {
    const t = new Trazo(0, 0).l(w, 0, sa).l(w, h, sa).l(0, h, sa).fin(sa);
    return pieza(nombre, corte, t, { n, ...extra });
  }

  // ---------- Medidas y opciones ----------
  const MEDIDAS = [
    ['altura', 'Estatura', 'De la cabeza al piso, sin zapatos'],
    ['pecho', 'Contorno de pecho', 'Por la parte más saliente'],
    ['cintura', 'Contorno de cintura', 'Por la parte más angosta'],
    ['cadera', 'Contorno de cadera', 'Por la parte más ancha'],
    ['hombros', 'Ancho de espalda', 'De hombro a hombro'],
    ['talle', 'Largo de talle', 'De la nuca a la cintura'],
    ['cuello', 'Contorno de cuello', 'En la base'],
    ['brazo', 'Largo de brazo', 'Del hombro a la muñeca'],
    ['contBrazo', 'Contorno de brazo', 'En la parte más ancha'],
    ['muneca', 'Contorno de muñeca', ''],
    ['tiro', 'Altura de tiro', 'Sentado: de la cintura al asiento'],
    ['entrepierna', 'Entrepierna', 'De la ingle al piso'],
  ];
  const K = MEDIDAS.map(m => m[0]);
  const fila = a => Object.fromEntries(K.map((k, i) => [k, a[i]]));
  const TALLAS = {
    'Mujer XS': fila([160, 80, 62, 88, 36.5, 39.5, 34, 57, 25.5, 15, 25.5, 74]),
    'Mujer S': fila([162, 86, 68, 94, 37.5, 40, 35, 58, 27, 15.5, 26, 75]),
    'Mujer M': fila([165, 92, 74, 100, 38.5, 41, 36, 59, 28.5, 16, 27, 76]),
    'Mujer L': fila([166, 100, 82, 108, 40, 41.5, 37.5, 59.5, 31, 16.5, 28, 76]),
    'Mujer XL': fila([167, 108, 91, 116, 41.5, 42, 39, 60, 33.5, 17.5, 29, 76]),
    'Mujer XXL': fila([168, 118, 102, 125, 43.5, 42.5, 41, 60, 37, 18.5, 30.5, 75]),
    'Hombre S': fila([170, 90, 76, 92, 43, 43.5, 37.5, 62, 29, 16.5, 25.5, 79]),
    'Hombre M': fila([174, 98, 84, 99, 45, 44.5, 39, 63, 31, 17, 26, 81]),
    'Hombre L': fila([177, 106, 93, 106, 47, 45.5, 41, 64, 33.5, 18, 27, 82]),
    'Hombre XL': fila([180, 115, 103, 113, 49, 46.5, 43, 65, 36, 19, 28, 83]),
    'Hombre XXL': fila([182, 125, 114, 121, 51, 47, 45.5, 65.5, 39, 20, 29.5, 83]),
  };
  const RANGO = { altura: [135, 215], pecho: [68, 165], cintura: [50, 165], cadera: [70, 175], hombros: [30, 62], talle: [33, 56], cuello: [28, 56], brazo: [45, 80], contBrazo: [19, 60], muneca: [12, 28], tiro: [20, 42], entrepierna: [58, 102] };

  const TIPOS = { polera: 'Polera / camiseta', camisa: 'Camisa / blusa', poleron: 'Polerón / sudadera', chaqueta: 'Chaqueta / abrigo', vestido: 'Vestido', falda: 'Falda', pantalon: 'Pantalón', short: 'Short' };
  const familia = t => t === 'falda' ? 'falda' : (t === 'pantalon' || t === 'short') ? 'pantalon' : 'superior';
  const OPC = {
    tela: ['Tejido de la tela', { punto: 'De punto (elástica)', plano: 'Plana (sin elasticidad)' }],
    holgura: ['Calce', { ajustada: 'Ajustado', regular: 'Regular', amplia: 'Holgado', oversize: 'Oversize' }],
    silueta: ['Silueta', { recta: 'Recta', entallada: 'Entallada', evase: 'Evasé' }],
    largo: ['Largo', { corto: 'Corto', cadera: 'A la cadera', bajo: 'Bajo la cadera', mini: 'Sobre la rodilla', rodilla: 'A la rodilla', midi: 'Media pierna', maxi: 'Al tobillo' }],
    manga: ['Manga', { sin: 'Sin manga', corta: 'Corta', tres: 'Tres cuartos', larga: 'Larga' }],
    escote: ['Escote o cuello', { redondo: 'Redondo', v: 'En V', cuadrado: 'Cuadrado', barco: 'Barco', camisa: 'Cuello camisa', alto: 'Cuello alto', capucha: 'Capucha' }],
    pierna: ['Pierna', { pitillo: 'Pitillo', recta: 'Recta', ancha: 'Ancha', campana: 'Acampanada' }],
    cierre: ['Cierre', { ninguno: 'Sin cierre', botones: 'Botones delante', cremallera: 'Cremallera', elastico: 'Cintura elástica' }],
    bolsillo: ['Bolsillos', { ninguno: 'Sin bolsillos', parche: 'De parche', canguro: 'Canguro', lateral: 'En la costura' }],
  };
  function visibles(p) { // qué opciones aplican a cada prenda
    const f = familia(p.tipo), o = OPC, pick = (k, v) => [k, o[k][0], v ? Object.fromEntries(v.map(x => [x, o[k][1][x]])) : o[k][1]];
    if (f === 'superior') return [pick('tela'), pick('holgura'), pick('silueta'),
      pick('largo', p.tipo === 'vestido' ? ['mini', 'rodilla', 'midi', 'maxi'] : p.tipo === 'chaqueta' ? ['corto', 'cadera', 'bajo', 'mini', 'rodilla', 'midi'] : ['corto', 'cadera', 'bajo', 'mini']),
      pick('manga'), pick('escote'), pick('cierre', ['ninguno', 'botones', 'cremallera']), pick('bolsillo')];
    if (f === 'falda') return [pick('tela'), pick('silueta', ['recta', 'evase']), pick('largo', ['mini', 'rodilla', 'midi', 'maxi']), pick('cierre', ['cremallera', 'elastico']), pick('bolsillo', ['ninguno', 'parche', 'lateral'])];
    return [pick('tela'), pick('holgura'), pick('pierna'), pick('largo', p.tipo === 'short' ? ['mini', 'rodilla'] : ['midi', 'maxi']), pick('cierre', ['cremallera', 'elastico']), pick('bolsillo', ['ninguno', 'parche', 'lateral'])];
  }
  const BASE = {
    polera: { tela: 'punto', holgura: 'regular', silueta: 'recta', largo: 'cadera', manga: 'corta', escote: 'redondo', cierre: 'ninguno' },
    camisa: { tela: 'plano', holgura: 'regular', silueta: 'recta', largo: 'bajo', manga: 'larga', escote: 'camisa', cierre: 'botones' },
    poleron: { tela: 'punto', holgura: 'amplia', silueta: 'recta', largo: 'cadera', manga: 'larga', escote: 'capucha', cierre: 'ninguno', bolsillo: 'canguro' },
    chaqueta: { tela: 'plano', holgura: 'regular', silueta: 'recta', largo: 'bajo', manga: 'larga', escote: 'camisa', cierre: 'botones', bolsillo: 'parche' },
    vestido: { tela: 'plano', holgura: 'ajustada', silueta: 'evase', largo: 'rodilla', manga: 'sin', escote: 'redondo', cierre: 'ninguno', vuelo: 10, pinza: true },
    falda: { tela: 'plano', silueta: 'evase', largo: 'rodilla', cierre: 'cremallera', vuelo: 6 },
    pantalon: { tela: 'plano', holgura: 'regular', pierna: 'recta', largo: 'maxi', cierre: 'cremallera', bolsillo: 'lateral' },
    short: { tela: 'plano', holgura: 'regular', pierna: 'recta', largo: 'mini', cierre: 'cremallera', bolsillo: 'lateral' },
  };
  function normal(p = {}) { // completa y valida parámetros, vengan de donde vengan
    const tipo = TIPOS[p.tipo] ? p.tipo : 'polera';
    const r = { tipo, holgura: 'regular', bolsillo: 'ninguno', vuelo: 0, pinza: false, ajuste: 0, costura: 1, ruedo: 3, ...BASE[tipo] };
    for (const [k, , v] of visibles(r)) if (v[p[k]]) r[k] = p[k];
    const num = (k, a, b) => { const n = Number(p[k]); if (p[k] != null && p[k] !== '' && isFinite(n)) r[k] = Math.max(a, Math.min(b, n)); };
    num('vuelo', 0, 30); num('ajuste', -20, 30); num('costura', .5, 2.5); num('ruedo', 1, 6); if (p.botones && r.cierre === 'botones') r.botones = Math.max(3, Math.min(14, Math.round(p.botones) || 7));
    if (typeof p.pinza === 'boolean') r.pinza = p.pinza;
    if (tipo === 'camisa') for (const k of ['canesu', 'bajoCurvo', 'unBolsillo', 'cuelloAbotonado']) if (typeof p[k] === 'boolean') r[k] = p[k];
    return r;
  }
  function medidasOk(m) {
    const r = {};
    for (const k of K) { const n = Number(m?.[k]) || TALLAS['Mujer M'][k]; r[k] = Math.max(RANGO[k][0], Math.min(RANGO[k][1], n)); }
    return r;
  }

  // ---------- Prenda superior (polera, camisa, polerón, chaqueta, vestido) ----------
  function superior(m, p) {
    const pz = [], sa = p.costura, ru = p.ruedo, sub = p.bajoCurvo && p.tipo === 'camisa' ? 7 : 0, punto = p.tela === 'punto';
    const ease = (punto ? { ajustada: -4, regular: 6, amplia: 14, oversize: 24 } : { ajustada: 5, regular: 10, amplia: 16, oversize: 24 })[p.holgura] + (p.tipo === 'chaqueta' ? 6 : 0);
    const rib = p.tipo === 'poleron', abierto = p.cierre !== 'ninguno';
    const W = (m.pecho + ease) / 4, Q = (m.cadera + Math.max(ease, punto ? -4 : 4)) / 4;
    const over = p.holgura === 'oversize' ? 2.5 : p.holgura === 'amplia' ? 1 : 0;
    const uy = m.pecho / 8 + 10.5 + Math.max(0, ease) * .16 + (p.manga === 'sin' ? -1 : 0); // sisa bajo punto hombro-cuello
    let hs = Math.min(m.hombros / 2 + over - (p.manga === 'sin' ? 1.5 : 0), W - 1.2);
    let nw = m.cuello / 6 + .6, nd = m.cuello / 6 + 1.2, nb = 2.2;
    if (p.escote === 'redondo') { nw += 1; nd += 1.5; }
    if (p.escote === 'v') { nw += .8; nd += 9; }
    if (p.escote === 'cuadrado') { nw += 2.5; nd += 5; }
    if (p.escote === 'barco') { nw += 5; nd = 6; }
    if (p.escote === 'capucha') { nw += 1; nd += 1; }
    if (p.tipo === 'chaqueta') { nw += .6; nd += .8; }
    nw = Math.min(nw, hs - 3.5);
    const cintY = 2.2 + m.talle, cadY = cintY + 20, piso = m.altura * .845, rod = piso - m.altura * .285;
    let L = ({ corto: cintY + 5, cadera: cadY - 2, bajo: cadY + 9, mini: rod - 12, rodilla: rod, midi: rod + 22, maxi: piso - 7 })[p.largo] + p.ajuste;
    L = Math.max(uy + 12, L);
    const puno = rib ? 6 : 0, Lp = L - puno;
    // costado
    const ent = p.silueta === 'entallada' || (p.tipo === 'vestido' && p.holgura === 'ajustada');
    let wx = W, dart = 0;
    if (ent) {
      const meta = (m.cintura + Math.max(ease, punto ? -2 : 5)) / 4, sup = W - meta;
      if (sup <= 0) wx = meta; else if (punto) wx = W - Math.min(sup, 6); else { const lado = Math.min(sup * .5, 3.5); wx = W - lado; dart = Math.min(sup - lado, 3.5); if (dart < .8) { wx -= dart; dart = 0; } }
    } else wx = Math.max(W, (m.cintura + Math.max(ease, 2)) / 4);
    const vuelo = p.silueta === 'evase' ? p.vuelo : 0;
    const costX = y => { // ancho del costado a la altura y (sin pinza de busto)
      let x;
      if (y <= cintY) x = W + (wx - W) * (y - uy) / (cintY - uy);
      else if (y <= cadY) { const t = (y - cintY) / (cadY - cintY); x = wx + (Math.max(Q, ent ? 0 : W) - wx) * Math.sin(t * Math.PI / 2); }
      else x = Math.max(Q, ent ? 0 : W);
      if (vuelo) x += vuelo * Math.max(0, (y - cintY) / Math.max(1, Lp - cintY)) * (Lp > cintY ? 1 : 0);
      return x;
    };
    const pb = p.pinza && !punto ? 2.5 : 0;
    const ext = p.cierre === 'botones' ? 2 : 0, vista = p.cierre === 'botones' ? 4 : 0;

    function cuerpo(del) {
      const sl = del ? 4.6 : 4, d = del ? pb : 0, n = del ? nd : nb, f = del && abierto;
      const x0 = f ? -ext : 0, S = [hs, sl], U = [W, uy], can = !del && p.canesu ? nb + 8.5 : 0;
      let t = new Trazo(nw, 0);
      if (!can) t.l(S[0], S[1], sa);
      const k = del ? 3 : 1.8;
      const sisa = curva(S, [hs - k, sl + (uy - sl) * .5], [hs - k * .55, uy], U);
      if (can) { // canesú aparte; la espalda conserva el resto de la sisa
        const i = sisa.findIndex(q => q[1] >= can), a = sisa[i - 1], b = sisa[i], c = [a[0] + (b[0] - a[0]) * (can - a[1]) / (b[1] - a[1]), can];
        const cz = new Trazo(nw, 0).l(S[0], S[1], sa); sisa.slice(1, i).forEach(q => cz.l(q[0], q[1], sa)); cz.l(c[0], c[1], sa).l(0, can, sa).l(0, nb, 0);
        curva([0, nb], [nw * .62, nb], [nw, nb * .55], [nw, 0]).slice(1, -1).forEach(q => cz.l(q[0], q[1], sa)); cz.fin(sa);
        pz.push(pieza('Canesú', 'Cortar 2 al doblez (exterior y forro)', cz, { doblez: [nb, can], n: 2, cy: can * .45, cx: hs * .55, sinHilo: true }));
        t = new Trazo(0, can).l(c[0], c[1], sa); sisa.slice(i).forEach(q => t.l(q[0], q[1], sa));
      } else t.c(hs - k, sl + (uy - sl) * .5, hs - k * .55, uy, U[0], U[1], sa);
      for (let y = uy + 4; y < Lp - sub - .5; y += 4) t.l(costX(y), y + (y > uy + 6 ? d : 0), sa);
      const hx = costX(Lp - sub);
      t.l(hx, Lp + d - sub, sa);
      const caida = vuelo ? Math.min(3.5, vuelo * .16) : 0, bajo = rib ? sa : ru;
      if (sub) t.c(hx * .8, Lp + d - sub * .9, hx * .72, Lp + d, hx * .42, Lp + d, bajo).l(0, Lp + d, bajo); else if (caida) t.c(hx * .66, Lp + d + caida * .9, hx * .33, Lp + d + caida, 0, Lp + d + caida, bajo); else t.l(0, Lp + d, bajo);
      const yb = Lp + d + caida;
      if (f && ext) t.l(x0, yb, bajo);
      t.l(x0, n, f ? (vista || sa) : 0);
      if (f && ext) t.l(0, n, sa);
      if (can) t.sa.pop(), t.pts.pop(), t.fin(0);
      let esc;
      if (del && p.escote === 'v') esc = curva([0, n], [nw * .42, n * .62], [nw * .86, n * .3], [nw, 0]);
      else if (del && p.escote === 'cuadrado') esc = [[0, n], [nw - .8, n], [nw, 0]];
      else esc = curva([0, n], [nw * .62, n], [nw, n * .55], [nw, 0]);
      if (!can) { esc.slice(1, -1).forEach(q => t.l(q[0], q[1], sa)); t.fin(sa); }
      const lineas = [], piq = [enLargo(sisa.slice().reverse(), 8)];
      if (!del) piq.push(enLargo(sisa.slice().reverse(), 9));
      if (L > cintY + 1) piq.push([costX(cintY), cintY + d]);
      if (d) { const ax = W * .56, ay = uy + 5; const b1 = [costX(uy + 4), uy + 4], b2 = [costX(uy + 6.5), uy + 4 + d]; lineas.push({ pts: [b1, [ax, ay], b2] }); piq.push(b1, b2); }
      if (dart) {
        const dx = W * .47, y0 = uy + (del ? 5 + d : 1), y1 = Math.min(cintY + 12, Lp - 2) + d, yc = cintY + d;
        if (y1 > yc) lineas.push({ pts: [[dx, y0], [dx + dart / 2, yc], [dx, y1], [dx - dart / 2, yc], [dx, y0]] });
      }
      if (f && ext) lineas.push({ s: 'costura', pts: [[0, n], [0, yb]] });
      if (f && p.cierre === 'botones') { const nB = p.botones || Math.max(3, Math.round((yb - n) / 9)); for (let i = 0; i < nB; i++) { const y = n + 1.5 + i * (yb - n - 8) / (nB - 1); lineas.push({ s: 'piquete', pts: [[-.8, y], [.8, y]] }); } }
      if (del && p.bolsillo === 'parche') { const px = W * .28, py = p.tipo === 'chaqueta' || p.tipo === 'vestido' ? cintY + 6 : uy + 1; if (py + 15 < Lp) lineas.push({ s: 'costura', pts: [[px, py], [px + 12, py], [px + 12, py + 14], [px, py + 14], [px, py]] }); }
      pz.push(pieza(del ? 'Delantero' : 'Espalda', f ? 'Cortar 2 en espejo' : 'Cortar 1 al doblez', t, { lineas, piquetes: piq, doblez: f ? null : [can || n, yb], n: f ? 2 : 1, cx: hs * .55, cy: Math.min(uy + 10, Lp * .6) }));
      return { sisa: largo(sisa), esc: largo(esc) };
    }
    const D = cuerpo(true), E = cuerpo(false), escTot = 2 * (D.esc + E.esc), ruedoTot = 4 * costX(Lp);
    let mg = null;
    if (p.manga !== 'sin') {
      const AH = D.sisa + E.sisa, meta = AH + (punto ? 0 : 1.6);
      const bw = Math.min(m.contBrazo + Math.max(punto ? 2 : 5, ease * .55), AH * .9);
      const copa = h => new Trazo(0, h).c(bw * .2, h, bw * .27, 0, bw / 2, 0, 0).c(bw * .73, 0, bw * .8, h, bw, h, 0).pts;
      let a = 1, b = 30; for (let i = 0; i < 40; i++) { const c = (a + b) / 2; largo(copa(c)) < meta ? a = c : b = c; }
      const h = (a + b) / 2, fino = p.tipo === 'camisa' && p.manga === 'larga' ? 6 : (rib ? puno : 0);
      const total = p.manga === 'corta' ? Math.max(h + 7, m.brazo * .36) : p.manga === 'tres' ? m.brazo * .74 : m.brazo + 1 - over;
      const lm = Math.max(h + 5, total - fino), minP = m.muneca + (p.tipo === 'camisa' ? 9 : rib ? 6 : p.tipo === 'chaqueta' ? 12 : 5);
      const hw = p.manga === 'corta' ? bw - 2.5 : p.manga === 'tres' ? Math.max(minP, bw * .78) : Math.min(bw - 1, Math.max(minP, bw * .55)), x = (bw - hw) / 2;
      const t = new Trazo(0, h).c(bw * .2, h, bw * .27, 0, bw / 2, 0, sa).c(bw * .73, 0, bw * .8, h, bw, h, sa);
      t.l(bw - x, lm, sa).l(x, lm, fino ? sa : Math.min(ru, 3)).fin(sa);
      const c = copa(h), r = c.slice().reverse();
      pz.push(pieza('Manga', 'Cortar 2 en espejo', t, { n: 2, piquetes: [[bw / 2, 0], enLargo(c, 8), enLargo(r, 8), enLargo(c, 9)], cy: h + (lm - h) * .35 }));
      mg = { total, bw, hw, h };
      if (fino) rib ? pz.push(tira('Puño', 'Cortar 2 en rib', Math.max(m.muneca + 2, hw * .75), fino * 2, sa, 2))
                    : pz.push(tira('Puño', 'Cortar 4 (2 con entretela)', m.muneca + 7, fino, sa, 4)), p.canesu && pz.push(tira('Aletilla de manga', 'Cortar 2', 16, 5, sa, 2));
    }
    if (rib) pz.push(tira('Pretina de rib', 'Cortar 1 al doblez', ruedoTot * .85 / 2, puno * 2, sa, 1, { doblez: [0, puno * 2] }));
    if (p.escote === 'camisa') {
      const e = escTot / 2, pi = 3.2;
      pz.push(pieza('Pie de cuello', 'Cortar 2 al doblez (1 con entretela)', new Trazo(0, 0).c(e * .5, 0, e * .8, -.3, e, -1.2, sa).c(e + ext, -1.4, e + ext, pi - 2, e + ext, pi - 1.4, sa).c(e * .8, pi - .3, e * .5, pi, 0, pi, sa).fin(0), { n: 2, doblez: [0, pi] }));
      pz.push(pieza('Cuello', 'Cortar 2 al doblez (1 con entretela)', new Trazo(0, 0).l(e + 1.5, -1, sa).l(e - .4, 5.6, sa).c(e * .8, 5.2, e * .5, 5, 0, 5, sa).fin(0), { n: 2, doblez: [0, 5] }));
    } else if (p.escote === 'capucha') {
      const e = escTot / 2, hh = Math.max(33, m.altura * .205), w = Math.max(e, 23);
      pz.push(pieza('Capucha', 'Cortar 2 en espejo', new Trazo(0, 0).c(w * .5, -1, w * .92, 2, w + 1, 11, sa).c(w + 2, 21, w * 1.02, hh - 7, e, hh, sa).c(e * .7, hh + 1.6, e * .3, hh + 1.6, 0, hh - .5, sa).fin(3), { n: 2 }));
    } else if (p.escote === 'alto') pz.push(tira('Cuello alto', punto ? 'Cortar 1 al hilo' : 'Cortar 2 al sesgo', escTot * (punto ? .9 : 1) + ext, punto ? 14 : 5, sa, punto ? 1 : 2));
    else if (punto) pz.push(tira('Tira de cuello', 'Cortar 1 en rib', escTot * .86, 5, sa, 1));
    else pz.push(tira('Bies de escote', 'Cortar 1 al sesgo (45°)', escTot + 2, 3, .7, 1));
    if (p.manga === 'sin') pz.push(tira(punto ? 'Tira de sisa' : 'Bies de sisa', punto ? 'Cortar 2 en rib' : 'Cortar 2 al sesgo (45°)', (D.sisa + E.sisa) * (punto ? .88 : 1) + (punto ? 0 : 2), punto ? 4 : 3, .7, 2));
    if (p.bolsillo === 'canguro') { const a = Math.min(17, W * .72), h = 20; pz.push(pieza('Bolsillo canguro', abierto ? 'Cortar 2 en espejo' : 'Cortar 1 al doblez', new Trazo(0, 0).l(a * .62, 0, 1.5).c(a * .7, 6, a * .9, 11, a, 12, 2).l(a, h, 1.5).l(0, h, 1.5).fin(abierto ? 1.5 : 0), { doblez: abierto ? null : [0, h], n: abierto ? 2 : 1 })); }
    bolsillos(pz, p);
    const hemX = costX(Lp), cad = L > cadY - 4;
    const fin = { largo: L, pecho: 4 * W, cintura: 4 * (wx - dart), cadera: cad ? 4 * costX(Math.min(cadY, Lp)) : 0, ruedo: 4 * hemX, hombro: hs * 2, sisa: uy, manga: mg ? mg.total : 0, bocamanga: mg ? mg.hw : 0, brazo: mg ? mg.bw : 0, cintY };
    return { pz, fin, plano: { f: 'superior', nw, nd, nb, hs, W, uy, L, Lp, cintY, costX, mg, ext, vuelo, dart, pb } };
  }
  function bolsillos(pz, p) {
    if (p.bolsillo === 'parche') pz.push(pieza(p.unBolsillo ? 'Bolsillo de pecho' : 'Bolsillo parche', p.unBolsillo ? 'Cortar 1' : 'Cortar 2', new Trazo(0, 0).l(13, 0, 3).l(13, 13, 1).l(6.5, 15.5, 1).l(0, 13, 1).fin(1), { n: p.unBolsillo ? 1 : 2 }));
    if (p.bolsillo === 'lateral') pz.push(pieza('Fondo de bolsillo', 'Cortar 4 (2 pares en espejo)', new Trazo(0, 0).c(9, 1, 15, 5, 16, 15, 1).c(16.5, 25, 8, 28, 0, 19, 1).fin(1), { n: 4 }));
  }

  // ---------- Falda ----------
  function falda(m, p) {
    const pz = [], sa = p.costura, el = p.cierre === 'elastico', punto = p.tela === 'punto';
    const Q = (m.cadera + (punto ? 0 : 4)) / 4, cin = (m.cintura + (punto ? 0 : 1)) / 4, tob = m.altura * .845 - 2.2 - m.talle, rod = tob - m.altura * .285;
    const L = Math.max(24, ({ mini: rod - 13, rodilla: rod, midi: rod + 22, maxi: tob - 7 })[p.largo] + p.ajuste), vu = p.silueta === 'evase' ? p.vuelo : 0, hy = Math.min(20, L - 2);
    for (const del of [true, false]) {
      const sup = Math.max(0, Q - cin), lado = el ? 0 : Math.min(sup * .5, 3.5), d = el ? 0 : Math.min(sup - lado, del ? 3 : 4), wx = el ? Q : Math.max(cin + d, Q - lado - (sup - lado - d)), y0 = del ? 0 : .8, sub = el ? 0 : 1.2;
      const ab = !del && !el, ca = vu ? Math.min(4, vu * .16) : 0, hx = Q + vu;
      const t = new Trazo(0, y0).c(wx * .4, y0, wx * .7, y0 - .2, wx, -sub, sa).c(wx + (Q - wx) * .6, hy * .35, Q + vu * .05, hy * .7, Q + vu * hy / L, hy, sa).l(hx, L - ca * .2, sa).c(hx * .66, L + ca * .7, hx * .33, L + ca, 0, L + ca, p.ruedo).fin(ab ? 1.5 : 0);
      const dx = wx * .5, lineas = d > .5 ? [{ pts: [[dx - d / 2, y0 - .2], [dx, del ? 9.5 : 12.5], [dx + d / 2, y0 - .3]] }] : [];
      const piq = [[Q + vu * hy / L, hy]]; if (ab) piq.push([0, Math.min(20, L - 4)]);
      pz.push(pieza(del ? 'Delantero' : 'Espalda', ab ? 'Cortar 2 en espejo' : 'Cortar 1 al doblez', t, { lineas, piquetes: piq, doblez: ab ? null : [y0, L + ca], n: ab ? 2 : 1 }));
    }
    const pret = el ? 4 * Q : m.cintura + 1 + 3;
    pz.push(tira('Pretina', (el ? 'Cortar 1 al doblez' : 'Cortar 1 al doblez, con entretela'), pret / 2, 8, sa, 1, { doblez: [0, 8] }));
    bolsillos(pz, p);
    return { pz, fin: { largo: L + 4, cintura: el ? m.cintura * .95 : m.cintura + 1, cadera: 4 * Q, ruedo: 4 * (Q + vu) }, plano: { f: 'falda', cin: el ? Q * .82 : cin, Q, vu, L, hy, el } };
  }

  // ---------- Pantalón y short ----------
  function pantalon(m, p) {
    const pz = [], sa = p.costura, el = p.cierre === 'elastico', punto = p.tela === 'punto';
    const e = (punto ? { ajustada: -3, regular: 3, amplia: 9, oversize: 16 } : { ajustada: 2, regular: 5, amplia: 11, oversize: 18 })[p.holgura], HH = m.cadera + e, Q = HH / 4;
    const cy = m.tiro + 1 + Math.max(0, e - 4) * .12, hy = cy * .68, pr = 4; // la pretina queda sobre la cintura
    const tob = cy + m.entrepierna - 3, ky = cy + m.entrepierna * .44;
    const L = Math.max(cy + 6, (p.tipo === 'short' ? { mini: cy + 11, rodilla: ky - 3 } : { midi: cy + m.entrepierna * .72, maxi: tob })[p.largo] + p.ajuste);
    const mus = m.cadera * .58 + e * .5;
    const rodC = Math.max({ pitillo: m.cadera * .37, recta: m.cadera * .455, ancha: m.cadera * .56, campana: m.cadera * .42 }[p.pierna], 32), bajoC = { pitillo: Math.max(30, m.cadera * .31), recta: m.cadera * .42, ancha: m.cadera * .58, campana: m.cadera * .58 }[p.pierna];
    const pers = y => y <= ky ? mus + (rodC - mus) * Math.max(0, (y - cy) / (ky - cy)) : rodC + (bajoC - rodC) * Math.min(1, (y - ky) / (tob - ky));
    let refInt = 0, tiroTot = 0;
    for (const del of [true, false]) {
      const w = Q + (del ? -1 : 1), ex = del ? HH / 20 : HH / 9.2, cx = (w + ex) / 2 - (del ? 0 : 1.2), dW = del ? -1 : 1;
      const cb = del ? w - 1 : w - 3.4, y0 = del ? 0 : -2.6, cq = (m.cintura + (punto ? 0 : 1)) / 4 + (del ? .5 : -.5), sup = Math.max(0, cb - cq);
      let pin = el ? 0 : Math.min(sup, del ? 2 : 3.2); if (pin < .6) pin = 0;
      const ox = el ? 0 : cb - cq - pin, semi = y => pers(y) / 2 / 2 + dW / 2 * 1;
      const corto = L < ky, hL = semi(L), kL = semi(ky);
      const interno = drop => {
        const b = [w + ex, cy + drop];
        return corto ? [b, [cx + hL + Math.max(0, (w + ex - cx - hL) * .35), L]] : curva(b, [w + ex - (w + ex - cx - kL) * .72, cy + drop + (ky - cy) * .3], [cx + kL + .4, ky - (ky - cy) * .3], [cx + kL, ky]);
      };
      let drop = 0;
      if (del) refInt = largo(interno(0)); else { let a = -1, b = 4; for (let i = 0; i < 30; i++) { drop = (a + b) / 2; largo(interno(drop)) > refInt ? a = drop : b = drop; } }
      const t = new Trazo(ox, 0);
      if (y0) t.l(cb, y0, sa); else t.l(cb, 0, sa);
      const tc = curva([w, hy], [w + .1, cy - (cy - hy) * .28], [w + ex * .38, cy + drop], [w + ex, cy + drop]);
      t.l(w, hy, del ? sa : 1.5); tc.slice(1).forEach(q => t.l(q[0], q[1], sa));
      tiroTot += H(w - cb, hy - y0) + largo(tc);
      interno(drop).slice(1).forEach(q => t.l(q[0], q[1], sa));
      const ext = corto ? Math.min(0, cx - hL) * .4 : cx - hL;
      if (!corto) t.l(cx + hL, L, sa);
      t.l(ext, L, p.ruedo);
      if (!corto) t.l(cx - kL, ky, sa).c(cx - kL - .2, ky - (ky - cy) * .5, 0, cy + 4, 0, hy, sa);
      else t.l(0, hy, sa);
      if (el) t.fin(sa); else t.c(0, hy * .6, ox * .6, hy * .25, ox, 0, sa).fin(sa);
      const mx = ox + (cb - ox) * .5, my = y0 * .5, lineas = pin ? [{ pts: [[mx - pin / 2, my], [mx, my + (del ? 8 : 11)], [mx + pin / 2, my]] }] : [];
      const piq = [[0, hy]]; if (!corto) piq.push([cx - kL, ky], [cx + kL, ky]);
      pz.push(pieza(del ? 'Delantero' : 'Trasero', 'Cortar 2 en espejo', t, { lineas, piquetes: piq, n: 2, cx: cx, cy: Math.min(cy + 5, L - 8) }));
    }
    const pret = el ? HH - 4.4 : m.cintura + 1 + 4;
    pz.push(tira('Pretina', el ? 'Cortar 1 al doblez' : 'Cortar 1 al doblez, con entretela', pret / 2, pr * 2, sa, 1, { doblez: [0, pr * 2] }));
    if (!el) pz.push(pieza('Vista de bragueta', 'Cortar 2 (1 con entretela)', new Trazo(0, 0).l(4.5, 0, 1).l(4.5, 13, 1).c(4.5, 16, 3, 18, 0, 18.5, 1).fin(1), { n: 2 }));
    bolsillos(pz, p);
    return { pz, fin: { largo: L + pr, cintura: el ? m.cintura * .95 : m.cintura + 1, cadera: HH, ruedo: pers(L), tiro: tiroTot, entrepierna: L - cy }, plano: { f: 'pantalon', cin: el ? Q * .85 : (m.cintura + 1) / 4, Q, hy, cy, L, bajo: pers(L) / 2, ky, rod: pers(Math.min(ky, L)) / 2, el, pr } };
  }

  // ---------- Croquis técnico (dibujo plano) ----------
  function croquis(d, p) {
    const q = d.plano, F = [], B = [], esp = a => a.map(([x, y]) => [-x, y]);
    const add = (A, pts, s = 'corte', cerrado) => A.push({ k: 'poly', s, pts, cerrado });
    const dos = (A, pts, s) => { add(A, pts, s); add(A, esp(pts), s); };
    if (q.f === 'superior') {
      const k = .92;
      for (const [A, n, del] of [[F, q.nd, 1], [B, q.nb, 0]]) {
        const sb = p.bajoCurvo && p.tipo === 'camisa' ? 7 : 0, lado = []; for (let y = q.uy; y < q.Lp - sb; y += 3) lado.push([q.costX(y) * k, y]); lado.push([q.costX(q.Lp - sb) * k, q.Lp - sb]);
        const sisa = curva([q.hs, 4.3], [q.hs - 2.4, 4.3 + (q.uy - 4.3) * .5], [q.hs - 1.2, q.uy], [q.W * k, q.uy]);
        const esc = del && p.escote === 'v' ? [[0, n], [q.nw, 0]] : del && p.escote === 'cuadrado' ? [[0, n], [q.nw - .8, n], [q.nw, 0]] : curva([0, n], [q.nw * .62, n], [q.nw, n * .55], [q.nw, 0]);
        const hx = q.costX(q.Lp) * k, ca = q.vuelo ? 2.5 : .8;
        if (q.mg) {
          const an = (p.manga === 'corta' ? 48 : 68) * Math.PI / 180, l = q.mg.total, a = [q.hs + Math.cos(an) * l, 4.3 + Math.sin(an) * l], w = q.mg.hw / 2 * .95, b = [a[0] - Math.sin(an) * w, a[1] + Math.cos(an) * w];
          b[0] = Math.max(b[0], q.W * k + 1);
          const cd = [[q.hs, 4.3], a, b, [q.W * k, q.uy]];
          dos(A, cd);
          const f = p.tipo === 'poleron' || (p.tipo === 'camisa' && p.manga === 'larga') ? 6 : 2, u = [Math.cos(an) * f, Math.sin(an) * f];
          dos(A, [[a[0] - u[0], a[1] - u[1]], [b[0] - u[0], b[1] - u[1]]], f > 2 ? 'pinza' : 'costura');
        }
        const med = [...esc, ...sisa, ...lado], ruedo = sb ? [...curva([hx, q.Lp - sb], [hx * .8, q.Lp - sb * .9], [hx * .72, q.Lp], [hx * .42, q.Lp]), [0, q.Lp]] : curva([hx, q.Lp], [hx * .6, q.Lp + ca], [hx * .3, q.Lp + ca], [0, q.Lp + ca]);
        dos(A, [...med, ...ruedo]);
        if (q.L > q.Lp) { dos(A, [[hx, q.Lp], [hx * .93, q.L], [0, q.L + ca]]); }
        else dos(A, ruedo.map(([x, y]) => [x, y - 2]), 'costura');
        if (!del && p.canesu) add(A, [[-sisa.find(z => z[1] >= n + 8.5)[0], n + 8.5], [sisa.find(z => z[1] >= n + 8.5)[0], n + 8.5]], 'pinza');
        if (q.dart) { const x = q.W * .47; dos(A, [[x, q.uy + 5], [x, Math.min(q.Lp - 2, q.cintY + 12)]], 'costura'); }
        if (del && q.pb) dos(A, [[q.W * k, q.uy + 5], [q.W * .58, q.uy + 4]], 'costura');
        if (p.escote === 'camisa') { if (del) dos(A, [[q.nw, 0], [q.nw - .6, -3.5], [q.nw * .5, -2.4], [0, n], [q.nw * .55, n + 4.5], [q.nw + 2.6, 2.2], [q.nw, 0]], 'pinza'), p.cuelloAbotonado && [-1, 1].forEach(z => add(A, circ(z * q.nw * .62, n + 3, .45), 'pinza', 1)); else add(A, [[-q.nw, 0], [-q.nw + .6, -3.8], [q.nw - .6, -3.8], [q.nw, 0]], 'pinza'); }
        else if (p.escote === 'capucha') { dos(A, curva([q.nw, 0], [q.nw + 6, -9], [q.nw + 2, -24], [0, -24]), 'pinza'); if (del) dos(A, curva([.5, n], [q.nw * 1.1, -4], [q.nw * .9, -19], [0, -20]), 'pinza'); }
        else if (p.escote === 'alto') add(A, [[-q.nw, 0], [-q.nw + .7, -6], [q.nw - .7, -6], [q.nw, 0]], 'pinza');
        else dos(A, esc.map(([x, y]) => [x + (x / q.nw) * 1.3, y + 1.6 * (1 - y / (n + 8)) * (y > .2 || x < q.nw - .2 ? 1 : 0)]), 'costura');
        if (del) {
          if (p.cierre !== 'ninguno') add(A, [[q.ext, n + 1], [q.ext, q.L + ca]], 'pinza');
          if (p.cierre === 'botones') { const N = p.botones || Math.max(3, Math.round((q.L - n) / 9)); for (let i = 0; i < N; i++) add(A, circ(0, n + 2 + i * (q.L - n - 7) / (N - 1), .6), 'pinza', 1); }
          if (p.cierre === 'cremallera') for (let y = n + 2; y < q.L; y += 1.6) add(A, [[-.5, y], [.5, y]], 'costura');
          if (p.bolsillo === 'canguro') { const y = q.Lp - 21; dos(A, [[0, y], [9, y], [14, y + 12], [14, y + 20]], 'pinza'); }
          if (p.bolsillo === 'parche') { const y = p.tipo === 'chaqueta' || p.tipo === 'vestido' ? q.cintY + 6 : q.uy + 1; if (y + 15 < q.Lp) (p.unBolsillo ? add : dos)(A, [[q.W * .28, y], [q.W * .28 + 12, y], [q.W * .28 + 12, y + 13], [q.W * .28 + 6, y + 15], [q.W * .28, y + 13], [q.W * .28, y]], 'pinza'); }
        }
      }
    } else if (q.f === 'falda') {
      for (const A of [F, B]) {
        const hx = q.Q * .95 + q.vu, l = [[q.cin, 0], ...curva([q.cin, 4], [q.cin + 2, 8], [q.Q * .95, q.hy * .7], [q.Q * .95 + q.vu * q.hy / q.L, q.hy]), [hx, q.L], ...curva([hx, q.L], [hx * .6, q.L + 2.5], [hx * .3, q.L + 2.5], [0, q.L + 2.5])];
        dos(A, l); add(A, [[-q.cin, 0], [q.cin, 0]]); add(A, [[-q.cin, 4], [q.cin, 4]], 'pinza');
        if (q.el) for (let x = -q.cin + 1.5; x < q.cin; x += 2) add(A, [[x, .6], [x, 3.4]], 'costura'); else dos(A, [[q.cin * .5, 4], [q.cin * .52, 14]], 'costura');
        dos(A, curva([hx, q.L - 2], [hx * .6, q.L + .5], [hx * .3, q.L + .5], [0, q.L + .5]), 'costura');
      }
      if (p.cierre === 'cremallera') add(B, [[0, 0], [0, q.L + 2.5]], 'pinza');
    } else {
      for (const A of [F, B]) {
        const c = q.Q * .8, h = q.hy + q.pr, y = q.cy + q.pr, L = q.L + q.pr, k = q.ky + q.pr, corto = L <= k, sep = corto ? 1 : 3, b = q.bajo * .95, r = q.rod * .95;
        const l = [[q.cin, 0], [q.cin, q.pr], ...curva([q.cin, q.pr], [q.cin + 1.5, h * .5], [q.Q * .95, h * .7], [q.Q * .95, h])];
        if (!corto) l.push([sep + r, k]);
        l.push([sep + b + (corto ? 0 : 0), L], [sep, L], [0, y]);
        dos(A, l); add(A, [[-q.cin, 0], [q.cin, 0]]); add(A, [[-q.cin, q.pr], [q.cin, q.pr]], 'pinza'); add(A, [[0, q.pr], [0, y]], 'pinza');
        dos(A, [[sep, L - 2], [sep + b, L - 2]], 'costura');
        if (q.el) for (let x = -q.cin + 1.5; x < q.cin; x += 2) add(A, [[x, .6], [x, 3.4]], 'costura');
        if (A === F && p.bolsillo === 'lateral') dos(A, curva([q.cin * .6, q.pr], [q.cin * .65, q.pr + 6], [q.cin, q.pr + 9], [q.Q * .93, q.pr + 11]), 'pinza');
        if (A === B && p.bolsillo === 'parche') dos(A, [[c * .3, h - 7], [c * .95, h - 7], [c * .95, h + 6], [c * .62, h + 8], [c * .3, h + 6], [c * .3, h - 7]], 'pinza');
        if (A === F && !q.el) add(A, curva([3, q.pr], [3, h], [2.5, h + 2], [0, h + 4]), 'costura');
      }
    }
    return { frente: F, espalda: B };
  }
  function circ(x, y, r) { return Array.from({ length: 12 }, (_, i) => [x + r * Math.cos(i * Math.PI / 6), y + r * Math.sin(i * Math.PI / 6)]); }

  // ---------- Resultado ----------
  function trazar(med, par) {
    const m = medidasOk(med), p = normal(par), f = familia(p.tipo);
    const d = f === 'superior' ? superior(m, p) : f === 'falda' ? falda(m, p) : pantalon(m, p);
    const plano = croquis(d, p);
    return { m, p, piezas: d.pz, fin: d.fin, croquis: plano, tela: consumo(d.pz) };
  }
  // Coloca piezas en filas dentro de un ancho dado
  function acomodar(piezas, ancho, sep = 2) {
    ancho = Math.max(ancho, ...piezas.map(z => z.caja.w));
    const o = [...piezas].sort((a, b) => b.caja.h - a.caja.h), filas = [], pos = [];
    let H0 = 0, W0 = 0;
    for (const z of o) {
      let r = filas.find(r => r.x + z.caja.w <= ancho && z.caja.h <= r.h + .01), dy = 0;
      if (!r) { r = { x: 0, y: H0, h: z.caja.h, col: null }; filas.push(r); H0 += z.caja.h + sep; }
      if (r.col && z.caja.w <= r.col.w && z.caja.h <= r.h - r.col.y) { dy = r.col.y; pos.push({ z, x: r.col.x - z.caja.x, y: r.y + dy - z.caja.y }); r.col.y += z.caja.h + sep; continue; }
      pos.push({ z, x: r.x - z.caja.x, y: r.y - z.caja.y });
      r.col = { x: r.x, w: z.caja.w, y: z.caja.h + sep };
      r.x += z.caja.w + sep; W0 = Math.max(W0, r.x - sep);
    }
    return { pos, w: W0, h: H0 - sep };
  }
  function consumo(pz) {
    const l = [];
    for (const z of pz) for (let i = 0; i < z.n; i++) l.push({ caja: { x: 0, y: 0, w: Math.min(148, z.caja.w * (z.alDoblez ? 2 : 1)), h: z.caja.h } });
    return Math.ceil(acomodar(l, 148, 1).h * 1.05 / 10) / 10;
  }

  root.Patron = { trazar, acomodar, normal, medidasOk, visibles, familia, caja, MEDIDAS, TALLAS, TIPOS, OPC, RANGO, BASE };
  if (typeof module !== 'undefined') module.exports = root.Patron;
})(typeof window !== 'undefined' ? window : globalThis);
