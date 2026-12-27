/* Lámina: zona probable de la prenda, hoja de instrucciones para una IA de imágenes y corrección del resultado. */
(function () {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // Máscara aproximada a partir de los puntos de la prenda (px)
  function zona(p, P, w, h) {
    const c = Img.lienzo(w, h), x = c.getContext('2d'), f = Patron.familia(p.tipo), pol = l => { const q = l.filter(k => P[k]); if (q.length < 3) return; x.beginPath(); q.forEach((k, i) => x[i ? 'lineTo' : 'moveTo'](...P[k])); x.closePath(); x.fill(); };
    x.lineCap = x.lineJoin = 'round';
    if (f === 'falda') pol(['cinturaI', 'caderaI', 'ruedoI', 'ruedoD', 'caderaD', 'cinturaD']);
    else if (f === 'pantalon') pol(['cinturaI', 'caderaI', 'bajoIe', 'bajoIi', 'entrepierna', 'bajoDi', 'bajoDe', 'caderaD', 'cinturaD']);
    else {
      pol(['cuelloI', 'hombroI', 'axilaI', 'cinturaI', 'ruedoI', 'ruedoD', 'cinturaD', 'axilaD', 'hombroD', 'cuelloD']);
      for (const L of ['I', 'D']) { const q = ['hombro', 'codo', 'puno'].map(k => P[k + L]).filter(Boolean); if (!P['puno' + L] || q.length < 2) continue; x.lineWidth = Math.max(w * .04, Math.min(w * .2, dist(P['hombro' + L], P['axila' + L] || q[1]) * .45)); x.beginPath(); q.forEach((v, i) => x[i ? 'lineTo' : 'moveTo'](...v)); x.stroke(); }
    }
    const D = x.getImageData(0, 0, w, h).data, M = new Uint8Array(w * h); for (let i = 0; i < M.length; i++) M[i] = D[i * 4 + 3] > 127 ? 1 : 0; return M;
  }
  // ¿El recorte por color ya coincide con la zona? Entonces se usa tal cual
  function coincide(M, Z, w, h) {
    const E = Corte.engorda(Z, w, h, Math.round(Math.max(w, h) * .05)); let a = 0, z = 0, m = 0, f = 0;
    for (let i = 0; i < M.length; i++) { z += Z[i]; if (M[i]) { m++; a += Z[i]; if (!E[i]) f++; } } return z > 0 && a / z > .85 && f < m * .06;
  }

  // ---------- Hoja ----------
  const PROP = [['1:1', 1], ['4:5', .8], ['3:4', .75], ['2:3', .667], ['9:16', .5625], ['5:4', 1.25], ['4:3', 1.333], ['3:2', 1.5], ['16:9', 1.778]];
  const proporcion = c => PROP.reduce((a, b) => Math.abs(Math.log(b[1] * c.height / c.width)) < Math.abs(Math.log(a[1] * c.height / c.width)) ? b : a)[0];
  function lamina({ persona, prenda, tipo, familia, reemplaza, conserva, detalles }) {
    const W = 2000, M = 40, G = 30, A = 1190, B = W - 2 * M - G - A, FF = 'Arial, Helvetica, sans-serif', t = Img.lienzo(8, 8).getContext('2d');
    const lineas = (s, z, b, an) => { t.font = `${b ? 700 : 400} ${z}px ${FF}`; const r = []; let l = ''; for (const p of String(s).split(/\s+/).filter(Boolean)) { if (l && t.measureText(l + ' ' + p).width > an) { r.push(l); l = p; } else l = l ? l + ' ' + p : p; } if (l) r.push(l); return r; };
    const tit = lineas(`GENERA UNA IMAGEN: edita la FOTO 1 y viste a la persona con la prenda de la FOTO 2 (${tipo}), en lugar de: ${reemplaza}.`, 44, 1, W - 2 * M - 72), hT = tit.length * 56 + 56;
    const hP = Math.round(A * persona.height / persona.width), hG = Math.round(B * .94 * prenda.height / prenda.width), alto = Math.min(hG, hP * .62), kG = Math.min(B * .94 / prenda.width, alto / prenda.height), hR = Math.round(prenda.height * kG) + 40, hB = 60;
    // detalle ampliado: zona del cuello o de la cintura
    const dw = prenda.width * (familia === 'superior' ? .42 : .6), dh = Math.min(prenda.height * .5, dw * .8), hD = Math.round(B * dh / dw), conD = hB + hR + 24 + hB + hD <= Math.max(hP + hB, 1500);
    const hF = Math.max(hB + hP, hB + hR + (conD ? 24 + hB + hD : 0)), an = (W - 2 * M - 40) / 2 - 40;
    const col = l => l.flatMap(s => lineas(s, 34, 0, an).map((q, i) => [q, !i])), c1 = col(['Cara, pelo, cuerpo, peso y postura', `Manos${conserva ? ' y el resto de la ropa: ' + conserva : ', calzado y el resto de la ropa'}`, 'Habitación, luz y encuadre de la FOTO 1']), c2 = col([...detalles, 'Caída y arrugas naturales, con sombras según la luz de la FOTO 1. No debe verse nada de la ropa reemplazada']);
    const fin = lineas(`RESULTADO: una sola fotografía realista en proporción ${proporcion(persona)}, con el encuadre completo de la FOTO 1, sin estirar ni angostar a la persona. No incluyas esta lámina, ni textos, ni recuadros, ni la FOTO 2.`, 40, 1, W - 2 * M - 68), hC = 60 + Math.max(c1.length, c2.length) * 46, hFin = fin.length * 54 + 50;
    const H = M + hT + G + hF + G + hC + G + hFin + M, o = Img.lienzo(W, H), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.textBaseline = 'top'; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    const T = (s, X, Y, z, b, f = '#111') => { x.font = `${b ? 700 : 400} ${z}px ${FF}`; x.fillStyle = f; x.fillText(s, X, Y); }, banda = (s, X, Y, w) => { x.fillStyle = '#c8102e'; x.fillRect(X, Y, w, hB); T(s, X + 18, Y + 13, 36, 1, '#fff'); };
    let y = M; x.fillStyle = '#111'; x.fillRect(M, y, W - 2 * M, hT); tit.forEach((l, i) => T(l, M + 36, y + 32 + i * 56, 44, 1, '#fff')); y += hT + G;
    banda('FOTO 1: PERSONA (foto a editar)', M, y, A); x.drawImage(persona, M, y + hB, A, hP);
    const X2 = M + A + G; banda('FOTO 2: PRENDA', X2, y, B); x.strokeStyle = '#c8102e'; x.lineWidth = 3; x.strokeRect(X2 + 1.5, y + hB, B - 3, hR); x.drawImage(prenda, X2 + (B - prenda.width * kG) / 2, y + hB + 20, prenda.width * kG, prenda.height * kG);
    if (conD) { const yD = y + hB + hR + 24; banda('DETALLE DE LA PRENDA', X2, yD, B); x.drawImage(prenda, (prenda.width - dw) / 2, 0, dw, dh, X2, yD + hB, B, hD); x.strokeRect(X2 + 1.5, yD + hB, B - 3, hD - 1.5); }
    y += hF + G; const xs = [M, M + (W - 2 * M - 40) / 2 + 40]; T('No cambies', xs[0], y, 38, 1); T('La prenda', xs[1], y, 38, 1);
    [c1, c2].forEach((c, k) => c.forEach(([l, p], i) => { const Y = y + 60 + i * 46; if (p) { x.beginPath(); x.arc(xs[k] + 12, Y + 18, 6, 0, 7); x.fillStyle = '#111'; x.fill(); } T(l, xs[k] + 36, Y, 34); }));
    y += hC + G; x.strokeStyle = '#c8102e'; x.lineWidth = 6; x.strokeRect(M + 3, y + 3, W - 2 * M - 6, hFin - 6); fin.forEach((l, i) => T(l, M + 34, y + 28 + i * 54, 40, 1));
    return o;
  }

  // ---------- Corrección del ancho ----------
  const gris = (c, w, h) => { const o = Img.lienzo(w, h), x = o.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.filter = 'blur(1px)'; x.drawImage(c, 0, 0, w, h); const D = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = D[i * 4] * .3 + D[i * 4 + 1] * .59 + D[i * 4 + 2] * .11; return g; };
  // Compara el resultado con la foto original. ancho: cuánto hay que ensanchar el resultado para recuperar la proporción real
  function registra(orig, res) {
    const w = 110, h = Math.round(w * orig.height / orig.width), a = 110, b = Math.round(a * res.height / res.width), O = gris(orig, w, h), R = gris(res, a, b);
    const nota = ([sx, sy, cx, cy]) => { // u,v en 0..1 de la original -> 0..1 del resultado
      let n = 0, p = 0, q = 0, pp = 0, qq = 0, pq = 0; for (let j = 1; j < h; j += 2) for (let i = 1; i < w; i += 2) { const X = (cx + ((i + .5) / w - .5) * sx) * a - .5, Y = (cy + ((j + .5) / h - .5) * sy) * b - .5; if (X < 0 || Y < 0 || X >= a - 1 || Y >= b - 1) continue; const x = X | 0, y = Y | 0, f = X - x, g = Y - y, k = y * a + x, r = (R[k] * (1 - f) + R[k + 1] * f) * (1 - g) + (R[k + a] * (1 - f) + R[k + a + 1] * f) * g, o = O[j * w + i]; n++; p += o; q += r; pp += o * o; qq += r * r; pq += o * r; }
      const tot = (w >> 1) * (h >> 1); if (n < tot * .6) return -1; return (pq - p * q / n) / Math.sqrt((pp - p * p / n) * (qq - q * q / n) + 1) * (.85 + .15 * n / tot);
    };
    const rel = (orig.width / orig.height) / (res.width / res.height); let mejor = null;
    for (const s0 of [[1, 1], rel > 1 ? [rel, 1] : [1, 1 / rel], rel > 1 ? [1, 1 / rel] : [rel, 1]]) for (const cy of [.46, .5, .54]) {
      let v = [...s0, .5, cy], m = nota(v); for (let e = .06; e > .002; e *= .6) for (let r = 0, si = true; si && r < 12; r++) { si = false; for (let k = 0; k < 4; k++) for (const d of [e, -e]) { const z = v.slice(); z[k] += d * (k > 1 ? .5 : 1); const t = nota(z); if (t > m) { m = t; v = z; si = true; } } }
      if (!mejor || m > mejor.m) mejor = { m, v };
    }
    const [sx, sy] = mejor.v; return { nota: mejor.m, ancho: (sy * res.height / orig.height) / (sx * res.width / orig.width) };
  }
  function ensancha(c, k) { const o = Img.lienzo(c.width * k, c.height), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); return o; }
  Object.assign(Img, { zona, coincide, lamina, registra, ensancha });
})();
