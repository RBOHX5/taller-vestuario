/* Imagen: recorte de fondo, puntos de ajuste y deformación de la prenda sobre el cuerpo. */
(function () {
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const aBlob = (c, t, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('No se pudo exportar la imagen')), t, q));
  function deUrl(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('No se pudo abrir la imagen')); i.src = src; }); }
  function aLienzo(img, max) {
    const w = img.naturalWidth || img.videoWidth || img.width, h = img.naturalHeight || img.videoHeight || img.height, k = Math.min(1, max / Math.max(w, h)), c = lienzo(w * k, h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
  }
  async function deBlob(b, max = 1100) { const u = URL.createObjectURL(b); try { return aLienzo(await deUrl(u), max); } finally { URL.revokeObjectURL(u); } }
  async function deId(id, max = 1400) {
    if (window.Local) return aLienzo(await deUrl(Local.url(id)), max);
    try { const r = await fetch('/_blob/' + id); if (r.ok) return await deBlob(await r.blob(), max); } catch (e) { /* se intenta como imagen */ }
    return aLienzo(await deUrl('/_blob/' + id), max);
  }

  // Quita el fondo creciendo desde los bordes de la foto. man: 1 borrar, 2 conservar (pincel)
  function mascara(c, tol, man) {
    const w = c.width, h = c.height, n = w * h, d = c.getContext('2d').getImageData(0, 0, w, h).data, F = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; F[i * 3] = (r * .3 + g * .59 + b * .11) * .75; F[i * 3 + 1] = (r - g) * .9; F[i * 3 + 2] = (g - b) * .7; }
    const S = new Int32Array(n).fill(-1), Q = new Int32Array(n); let a = 0, z = 0;
    const sem = i => { if (S[i] < 0) { S[i] = i; Q[z++] = i; } };
    for (let x = 0; x < w; x++) { sem(x); sem((h - 1) * w + x); } for (let y = 0; y < h; y++) { sem(y * w); sem(y * w + w - 1); }
    const dist = (i, j) => Math.hypot(F[i * 3] - F[j * 3], F[i * 3 + 1] - F[j * 3 + 1], F[i * 3 + 2] - F[j * 3 + 2]), t1 = tol * .55, t2 = tol * 1.9;
    while (a < z) {
      const i = Q[a++], x = i % w, s = S[i];
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && S[j] < 0 && dist(i, j) < t1 && dist(j, s) < t2) { S[j] = s; Q[z++] = j; }
    }
    let M = new Uint8Array(n); for (let i = 0; i < n; i++) M[i] = S[i] < 0 ? 1 : 0;
    // descarta manchas sueltas
    const L = new Int32Array(n), T = [0]; let k = 0;
    for (let i = 0; i < n; i++) if (M[i] && !L[i]) { k++; a = 0; z = 0; Q[z++] = i; L[i] = k; while (a < z) { const p = Q[a++], x = p % w; for (const j of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (j >= 0 && j < n && M[j] && !L[j]) { L[j] = k; Q[z++] = j; } } T[k] = z; }
    const mx = T.reduce((p, q) => Math.max(p, q), 0); let cub = 0;
    for (let i = 0; i < n; i++) { if (M[i] && T[L[i]] < mx * .05) M[i] = 0; cub += M[i]; }
    const f = cub / n, falla = f < .03 || f > .97;
    if (falla) M.fill(1);
    if (man) for (let i = 0; i < n; i++) if (man[i]) M[i] = man[i] === 2 ? 1 : 0;
    return { M, falla };
  }
  function recortar(c, M) {
    const w = c.width, h = c.height, o = lienzo(w, h), x = o.getContext('2d'); x.drawImage(c, 0, 0);
    const I = x.getImageData(0, 0, w, h), D = I.data;
    for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) {
      let s = 0, k = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = q + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) { s += M[Y * w + X]; k++; } }
      D[(y * w + q) * 4 + 3] = M[y * w + q] ? 255 * s / k : 0;
    }
    x.putImageData(I, 0, 0); return o;
  }
  function limites(M, w, h) {
    let a = w, b = h, c = -1, d = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (M[y * w + x]) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
    return c < 0 ? { x: 0, y: 0, w, h } : { x: a, y: b, w: c - a + 1, h: d - b + 1 };
  }

  // ---------- Puntos ----------
  const NOM = { cuelloI: 'Cuello izq.', cuelloD: 'Cuello der.', hombroI: 'Hombro izq.', hombroD: 'Hombro der.', axilaI: 'Axila izq.', axilaD: 'Axila der.', codoI: 'Codo izq.', codoD: 'Codo der.', punoI: 'Puño izq.', punoD: 'Puño der.', cinturaI: 'Cintura izq.', cinturaD: 'Cintura der.', caderaI: 'Cadera izq.', caderaD: 'Cadera der.', ruedoI: 'Ruedo izq.', ruedoD: 'Ruedo der.', entrepierna: 'Entrepierna', bajoIe: 'Bajo izq. exterior', bajoIi: 'Bajo izq. interior', bajoDi: 'Bajo der. interior', bajoDe: 'Bajo der. exterior',
    cabeza: 'Coronilla', munecaI: 'Muñeca izq.', munecaD: 'Muñeca der.', rodillaI: 'Rodilla izq.', rodillaD: 'Rodilla der.', tobilloI: 'Tobillo izq.', tobilloD: 'Tobillo der.', pies: 'Piso' };
  function puntosPrenda(p) { // qué puntos usa cada tipo, con posición inicial 0..1 en el recorte
    const f = Patron.familia(p.tipo);
    if (f === 'falda') return { cinturaI: [.24, .02], cinturaD: [.76, .02], caderaI: [.1, .35], caderaD: [.9, .35], ruedoI: [.02, .97], ruedoD: [.98, .97] };
    if (f === 'pantalon') { const s = p.tipo === 'short'; return { cinturaI: [.16, .01], cinturaD: [.84, .01], caderaI: [.05, s ? .5 : .2], caderaD: [.95, s ? .5 : .2], entrepierna: [.5, s ? .68 : .3], bajoIe: [.03, .98], bajoIi: [s ? .47 : .4, .98], bajoDi: [s ? .53 : .6, .98], bajoDe: [.97, .98] }; }
    const m = p.manga, a = m === 'sin' ? 0 : m === 'corta' ? .2 : .24, top = p.escote === 'capucha' ? .22 : p.escote === 'camisa' || p.escote === 'alto' ? .05 : .01, v = p.tipo === 'vestido', r = { cuelloI: [.41, top], cuelloD: [.59, top], hombroI: [a + .06, top + .05], hombroD: [.94 - a, top + .05], axilaI: [a + .03, v ? .22 : .33], axilaD: [.97 - a, v ? .22 : .33] };
    if (m !== 'sin') { r.punoI = [.05, m === 'corta' ? .3 : .84]; r.punoD = [.95, r.punoI[1]]; }
    if (m === 'larga' || m === 'tres') { r.codoI = [.14, .48]; r.codoD = [.86, .48]; }
    r.cinturaI = [a + .05, v ? .4 : .62]; r.cinturaD = [.95 - a, r.cinturaI[1]];
    r.ruedoI = [v ? .02 : a + .03, .98]; r.ruedoD = [v ? .98 : .97 - a, .98];
    return r;
  }
  function puntosEnContorno(p, M, w, b) { // puntos iniciales en px, pegados al borde real de la prenda
    const B = puntosPrenda(p), r = {}, sup = Patron.familia(p.tipo) === 'superior';
    for (const k in B) r[k] = [b.x + B[k][0] * b.w, b.y + B[k][1] * b.h];
    const fila = y => { const Y = Math.max(b.y, Math.min(b.y + b.h - 1, Math.round(y))); let a = -1, c = -1; for (let x = b.x; x < b.x + b.w; x++) if (M[Y * w + x]) { if (a < 0) a = x; c = x; } return a < 0 ? null : [a, c]; };
    const pares = sup ? (p.manga === 'sin' ? ['axila', 'cintura', 'ruedo'] : p.manga === 'corta' ? ['cintura', 'ruedo'] : ['ruedo']) : ['cintura', 'cadera', 'ruedo'];
    for (const k of pares) if (r[k + 'I']) { const f = fila(r[k + 'I'][1]); if (f) { r[k + 'I'][0] = f[0]; r[k + 'D'][0] = f[1]; } }
    if (sup && p.manga === 'sin') { const f = fila(r.hombroI[1] + b.h * .02); if (f) { const c = f[1] - f[0]; r.hombroI[0] = f[0]; r.hombroD[0] = f[1]; r.cuelloI[0] = f[0] + c * .26; r.cuelloD[0] = f[1] - c * .26; } }
    if (r.bajoIe) { const f = fila(r.bajoIe[1]); if (f) { r.bajoIe[0] = f[0]; r.bajoDe[0] = f[1]; const Y = Math.min(b.y + b.h - 1, Math.round(r.bajoIe[1])), c = Math.round((f[0] + f[1]) / 2); let i = c, d = c; while (i > f[0] && !M[Y * w + i]) i--; while (d < f[1] && !M[Y * w + d]) d++; r.bajoIi[0] = i; r.bajoDi[0] = d; } }
    return r;
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dd = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // Destino de cada punto sobre el cuerpo (px), según pose, medidas y molde
  function destino(C, pat, aj = { ancho: 1, largo: 1 }) {
    const { m, p, fin } = pat, f = Patron.familia(p.tipo), pc = Math.max(.2, (C.pies[1] - C.cabeza[1]) / m.altura), S = mix(C.hombroI, C.hombroD, .5), cin = mix(C.cinturaI, C.cinturaD, .5), cad = mix(C.caderaI, C.caderaD, .5), r = {};
    const cen = y => y <= cin[1] ? mix(S, cin, Math.max(0, (y - S[1]) / Math.max(1, cin[1] - S[1])))[0] : mix(cin, cad, Math.min(1.5, (y - cin[1]) / Math.max(1, cad[1] - cin[1])))[0];
    const fc = p.holgura === 'ajustada' ? .355 : .365;
    const par = (k, y, cont, foto, factor = fc) => { const w = Math.max(cont * factor * pc, foto || 0) / 2 * aj.ancho, x = cen(y); r[k + 'I'] = [x - w, y]; r[k + 'D'] = [x + w, y]; };
    const wc = dd(C.cinturaI, C.cinturaD) * 1.03, wh = dd(C.caderaI, C.caderaD) * 1.03;
    if (f === 'superior') {
      const u = [(C.hombroD[0] - C.hombroI[0]), (C.hombroD[1] - C.hombroI[1])], l = Math.hypot(...u) || 1; u[0] /= l; u[1] /= l;
      const y0 = S[1] - 3.6 * pc, hw = Math.min(Math.max(fin.hombro / 2 * pc, l * .46), l * .68) * (1 + (aj.ancho - 1) * .5), nw = Math.min((m.cuello / 6 + (p.escote === 'barco' ? 5.6 : p.escote === 'cuadrado' ? 3 : 1.6)) * pc, hw * .7);
      r.cuelloI = [S[0] - u[0] * nw, y0 - u[1] * nw]; r.cuelloD = [S[0] + u[0] * nw, y0 + u[1] * nw];
      r.hombroI = [S[0] - u[0] * hw, S[1] - u[1] * hw - .4 * pc]; r.hombroD = [S[0] + u[0] * hw, S[1] + u[1] * hw - .4 * pc];
      par('axila', y0 + fin.sisa * pc, fin.pecho, l * .8);
      const yc = Math.min(y0 + fin.cintY * pc, cin[1] + 4 * pc), yr = y0 + fin.largo * aj.largo * pc;
      if (yr > yc + 3 * pc) par('cintura', yc, fin.cintura, wc);
      par('ruedo', yr, fin.ruedo, yr > cin[1] + 8 * pc && yr < cad[1] + 25 * pc ? Math.max(wh, 0) : yr <= cin[1] + 8 * pc ? wc : 0, p.silueta === 'evase' ? .4 : fc);
      if (fin.manga) for (const q of ['I', 'D']) {
        const H = r['hombro' + q], E = C['codo' + q], M = C['muneca' + q], a = dd(H, E), b = dd(E, M), en = d => d <= a ? mix(H, E, d / a) : mix(E, M, Math.min(1.12, (d - a) / b)), T = fin.manga * aj.largo * pc;
        r['puno' + q] = en(Math.min(T, a + b * 1.06)); if (p.manga === 'larga' || p.manga === 'tres') r['codo' + q] = E;
      }
    } else {
      par('cintura', cin[1], fin.cintura, wc); par('cadera', cad[1], fin.cadera, wh);
      if (f === 'falda') par('ruedo', cin[1] + fin.largo * aj.largo * pc, fin.ruedo, 0, p.silueta === 'evase' ? .4 : .37);
      else {
        r.entrepierna = [C.entrepierna[0], C.entrepierna[1] + 1.5 * pc];
        for (const [q, s] of [['I', -1], ['D', 1]]) {
          const h = [C.entrepierna[0] + s * wh * .26, C.entrepierna[1]], k = C['rodilla' + q], t = C['tobillo' + q], a = dd(h, k), b = dd(k, t), T = fin.entrepierna * aj.largo * pc, c = T <= a ? mix(h, k, T / a) : mix(k, t, Math.min(1.12, (T - a) / b)), w = fin.ruedo * .44 / 2 * pc * aj.ancho;
          r['bajo' + q + 'e'] = [c[0] + s * w, c[1]]; r['bajo' + q + 'i'] = [c[0] - s * w * .95, c[1]];
        }
      }
    }
    return r;
  }
  // Deformación por mínimos cuadrados móviles (similitud): respeta cada punto y conserva la forma local
  function mls(P, Q) {
    const n = P.length;
    return (x, y) => {
      let W = 0, px = 0, py = 0, qx = 0, qy = 0; const w = [];
      for (let i = 0; i < n; i++) { const d = (P[i][0] - x) ** 2 + (P[i][1] - y) ** 2; if (d < .01) return Q[i]; const k = 1 / d ** 1.35; w.push(k); W += k; px += k * P[i][0]; py += k * P[i][1]; qx += k * Q[i][0]; qy += k * Q[i][1]; }
      px /= W; py /= W; qx /= W; qy /= W; let re = 0, im = 0, mu = 0;
      for (let i = 0; i < n; i++) { const a = P[i][0] - px, b = P[i][1] - py, c = Q[i][0] - qx, e = Q[i][1] - qy; re += w[i] * (a * c + b * e); im += w[i] * (a * e - b * c); mu += w[i] * (a * a + b * b); }
      re /= mu || 1; im /= mu || 1; const a = x - px, b = y - py; return [qx + a * re - b * im, qy + a * im + b * re];
    };
  }
  function vestir(out, g, src, dst) { // dibuja el recorte g deformado sobre el lienzo out
    const ks = Object.keys(src).filter(k => dst[k]), P = ks.map(k => [src[k][0] * g.width, src[k][1] * g.height]), Q = ks.map(k => dst[k]);
    if (ks.length < 3) return;
    // puntos medios de los contornos: estabilizan los bordes rectos
    for (const [a, b] of [['axilaI', 'ruedoI'], ['axilaD', 'ruedoD'], ['ruedoI', 'ruedoD'], ['cinturaI', 'cinturaD'], ['axilaI', 'axilaD'], ['caderaI', 'bajoIe'], ['caderaD', 'bajoDe'], ['entrepierna', 'bajoIi'], ['entrepierna', 'bajoDi'], ['caderaI', 'ruedoI'], ['caderaD', 'ruedoD']]) {
      if (/^(cintura|cadera|axila)/.test(a) && /^ruedo/.test(b) && a.startsWith('axila') && dst.cinturaI && src.cinturaI) continue;
      if (src[a] && src[b] && dst[a] && dst[b]) { const s = mix(src[a], src[b], .5); P.push([s[0] * g.width, s[1] * g.height]); Q.push(mix(dst[a], dst[b], .5)); }
    }
    const f = mls(P, Q), x = out.getContext('2d'), nx = 30, ny = Math.min(60, Math.max(20, Math.round(nx * g.height / g.width))), sx = g.width / nx, sy = g.height / ny, V = [];
    const mini = lienzo(nx, ny), mc = mini.getContext('2d'); mc.drawImage(g, 0, 0, nx, ny); const A = mc.getImageData(0, 0, nx, ny).data;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) V.push(f(i * sx, j * sy));
    const tri = (a, b, c, u) => {
      const [A0, B0, C0] = [V[a], V[b], V[c]], [s0, s1, s2] = u, cx = (A0[0] + B0[0] + C0[0]) / 3, cy = (A0[1] + B0[1] + C0[1]) / 3;
      const D = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1]);
      const m = q => { const d1 = B0[q] - A0[q], d2 = C0[q] - A0[q], a = (d1 * (s2[1] - s0[1]) - d2 * (s1[1] - s0[1])) / D, b = (d2 * (s1[0] - s0[0]) - d1 * (s2[0] - s0[0])) / D; return [a, b, A0[q] - a * s0[0] - b * s0[1]]; };
      const X = m(0), Y = m(1);
      x.save(); x.beginPath();
      for (const v of [A0, B0, C0]) { const l = Math.hypot(v[0] - cx, v[1] - cy) || 1, e = (l + .9) / l; x.lineTo(cx + (v[0] - cx) * e, cy + (v[1] - cy) * e); }
      x.clip(); x.transform(X[0], Y[0], X[1], Y[1], X[2], Y[2]);
      x.drawImage(g, 0, 0); x.restore();
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      let hay = 0; for (let b = -1; b < 2 && !hay; b++) for (let a = -1; a < 2; a++) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < nx && v < ny && A[(v * nx + u) * 4 + 3] > 3) { hay = 1; break; } }
      if (!hay) continue;
      const a = j * (nx + 1) + i, X = i * sx, Y = j * sy;
      tri(a, a + 1, a + nx + 1, [[X, Y], [X + sx, Y], [X, Y + sy]]); tri(a + 1, a + nx + 2, a + nx + 1, [[X + sx, Y], [X + sx, Y + sy], [X, Y + sy]]);
    }
  }
  window.Img = { lienzo, aBlob, deBlob, deId, aLienzo, mascara, recortar, limites, puntosPrenda, puntosEnContorno, destino, vestir, NOM };
})();
