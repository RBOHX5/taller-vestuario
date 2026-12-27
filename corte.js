/* Corte: separa la prenda del fondo a partir de una zona probable y de trazos (mezclas de color + corte mínimo). */
(function (raiz) {
  const pausa = () => new Promise(r => setTimeout(r, 0));
  // Corte mínimo de Boykov y Kolmogorov en una grilla de 8 vecinos. cap: enteros por arco; tr: >0 prenda, <0 fondo
  function flujo(n, off, cap, tr) {
    const T = new Uint8Array(n), P = new Int8Array(n).fill(-1), TS = new Int32Array(n), D = new Int32Array(n), enQ = new Uint8Array(n), Q = new Int32Array(n + 1), FIN = 8, HUE = 9;
    let a = 0, z = 0, t = 0; const orf = [];
    const act = i => { if (!enQ[i]) { enQ[i] = 1; Q[z++] = i; if (z > n) z = 0; } };
    for (let i = 0; i < n; i++) if (tr[i]) { T[i] = tr[i] > 0 ? 1 : 2; P[i] = FIN; D[i] = 1; act(i); }
    const huerf = i => { P[i] = HUE; orf.push(i); };
    let p = -1;
    for (;;) {
      if (p < 0 || !T[p]) { p = -1; while (a !== z) { const i = Q[a++]; if (a > n) a = 0; enQ[i] = 0; if (T[i]) { p = i; break; } } if (p < 0) break; }
      let dc = -1; const tp = T[p];
      for (let d = 0; d < 8; d++) {
        const q = p + off[d]; if (q < 0 || q >= n || (tp === 1 ? cap[p * 8 + d] : cap[q * 8 + (d ^ 1)]) <= 0) continue;
        if (!T[q]) { T[q] = tp; P[q] = d ^ 1; TS[q] = TS[p]; D[q] = D[p] + 1; act(q); }
        else if (T[q] !== tp) { dc = d; break; }
        else if (TS[q] <= TS[p] && D[q] > D[p]) { P[q] = d ^ 1; TS[q] = TS[p]; D[q] = D[p] + 1; }
      }
      t++; if (dc < 0) { p = -1; continue; }
      let s = p, k = p + off[dc], ds = dc; if (tp === 2) { s = k; k = p; ds = dc ^ 1; }
      let m = cap[s * 8 + ds], x;
      for (x = s; P[x] !== FIN;) { const y = x + off[P[x]], c = cap[y * 8 + (P[x] ^ 1)]; if (c < m) m = c; x = y; } if (tr[x] < m) m = tr[x];
      for (x = k; P[x] !== FIN;) { const c = cap[x * 8 + P[x]]; if (c < m) m = c; x += off[P[x]]; } if (-tr[x] < m) m = -tr[x];
      cap[s * 8 + ds] -= m; cap[k * 8 + (ds ^ 1)] += m;
      for (x = s; P[x] !== FIN;) { const h = P[x], y = x + off[h]; cap[x * 8 + h] += m; if (!(cap[y * 8 + (h ^ 1)] -= m)) huerf(x); x = y; } if (!(tr[x] -= m)) huerf(x);
      for (x = k; P[x] !== FIN;) { const h = P[x], y = x + off[h]; cap[y * 8 + (h ^ 1)] += m; if (!(cap[x * 8 + h] -= m)) huerf(x); x = y; } if (!(tr[x] += m)) huerf(x);
      for (let o = 0; o < orf.length; o++) {
        const i = orf[o], ti = T[i]; let mj = -1, md = 1e9;
        for (let d = 0; d < 8; d++) {
          const q = i + off[d]; if (q < 0 || q >= n || T[q] !== ti || P[q] < 0 || (ti === 1 ? cap[q * 8 + (d ^ 1)] : cap[i * 8 + d]) <= 0) continue;
          let j = q, l = 0; for (;;) { if (TS[j] === t) { l += D[j]; break; } const h = P[j]; l++; if (h === FIN) { TS[j] = t; D[j] = 1; break; } if (h === HUE || h < 0) { l = 1e9; break; } j += off[h]; }
          if (l < 1e9) { if (l < md) { md = l; mj = d; } for (j = q; TS[j] !== t; j += off[P[j]]) { TS[j] = t; D[j] = l--; } }
        }
        if (mj >= 0) { P[i] = mj; TS[i] = t; D[i] = md + 1; continue; }
        for (let d = 0; d < 8; d++) { const q = i + off[d]; if (q < 0 || q >= n || T[q] !== ti) continue; if ((ti === 1 ? cap[q * 8 + (d ^ 1)] : cap[i * 8 + d]) > 0) act(q); const h = P[q]; if (h >= 0 && h < 8 && q + off[h] === i) huerf(q); }
        T[i] = 0; P[i] = -1;
      }
      orf.length = 0;
    }
    return T;
  }
  // ---------- Mezclas de color ----------
  const K = 5, KF = 8, FE = 2;
  function agrupa(X, idx, K) {
    const m = idx.length, C = [], L = new Uint8Array(m), D = new Float32Array(m).fill(1e9);
    let j = idx[m >> 1]; for (let k = 0; k < K; k++) { C.push([X[j * 3], X[j * 3 + 1], X[j * 3 + 2]]); let mx = -1; for (let i = 0; i < m; i++) { const q = idx[i] * 3, d = (X[q] - C[k][0]) ** 2 + (X[q + 1] - C[k][1]) ** 2 + (X[q + 2] - C[k][2]) ** 2; if (d < D[i]) D[i] = d; const v = D[i] * (.3 + .7 * ((i * 7919 % 1000) / 1000)); if (v > mx) { mx = v; j = idx[i]; } } }
    for (let r = 0; r < 7; r++) { const S = C.map(() => [0, 0, 0, 0]); for (let i = 0; i < m; i++) { const q = idx[i] * 3; let b = 0, bd = 1e9; for (let k = 0; k < K; k++) { const d = (X[q] - C[k][0]) ** 2 + (X[q + 1] - C[k][1]) ** 2 + (X[q + 2] - C[k][2]) ** 2; if (d < bd) { bd = d; b = k; } } L[i] = b; const s = S[b]; s[0] += X[q]; s[1] += X[q + 1]; s[2] += X[q + 2]; s[3]++; } S.forEach((s, k) => { if (s[3]) C[k] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; }); }
    return L;
  }
  function mezcla(X, idx, L, K) {
    const G = []; for (let k = 0; k < K; k++) {
      let n = 0, a = 0, b = 0, c = 0; for (let i = 0; i < idx.length; i++) if (L[i] === k) { const q = idx[i] * 3; a += X[q]; b += X[q + 1]; c += X[q + 2]; n++; } if (n < 4) continue; a /= n; b /= n; c /= n;
      let v = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < idx.length; i++) if (L[i] === k) { const q = idx[i] * 3, x = X[q] - a, y = X[q + 1] - b, z = X[q + 2] - c; v[0] += x * x; v[1] += x * y; v[2] += x * z; v[3] += y * y; v[4] += y * z; v[5] += z * z; }
      v = v.map(q => q / n); v[0] += 6; v[3] += 6; v[5] += 6; const [p, q, r, s, t, u] = v, A = s * u - t * t, B = r * t - q * u, Cc = q * t - r * s, det = p * A + q * B + r * Cc;
      G.push([a, b, c, A / det, B / det, Cc / det, (p * u - r * r) / det, (q * r - p * t) / det, (p * s - q * q) / det, Math.log(n / idx.length) - .5 * Math.log(det)]);
    } return G;
  }
  const coste = (G, X, q) => { let s = 0, mx = -1e9; const e = []; for (const g of G) { const x = X[q] - g[0], y = X[q + 1] - g[1], z = X[q + 2] - g[2], v = g[9] - .5 * (x * x * g[3] + 2 * x * y * g[4] + 2 * x * z * g[5] + y * y * g[6] + 2 * y * z * g[7] + z * z * g[8]); e.push(v); if (v > mx) mx = v; } for (const v of e) s += Math.exp(v - mx); return -(mx + Math.log(s)); };
  const comp = (G, X, q) => { let b = 0, mx = -1e9; G.forEach((g, k) => { const x = X[q] - g[0], y = X[q + 1] - g[1], z = X[q + 2] - g[2], v = g[9] - .5 * (x * x * g[3] + 2 * x * y * g[4] + 2 * x * z * g[5] + y * y * g[6] + 2 * y * z * g[7] + z * z * g[8]); if (v > mx) { mx = v; b = k; } }); return b; };
  // ---------- Grafo ---------- F: 1 fondo seguro, 2 prenda segura, 0 libre, 3 no participa
  function corta(X, w, h, F, gp, gf, fe = 0) { // fe: confianza previa en que lo libre es prenda
    const W = w + 2, n = W * (h + 2), off = [1, -1, W, -W, W + 1, -W - 1, W - 1, -W + 1], cap = new Int32Array(n * 8), tr = new Int32Array(n), dx = [1, -1, 0, 0, 1, -1, -1, 1], dy = [0, 0, 1, -1, 1, -1, 1, -1];
    let s = 0, c = 0; for (let y = 0; y < h - 1; y += 2) for (let x = 0; x < w - 1; x += 2) { const i = (y * w + x) * 3; for (const j of [i + 3, i + w * 3]) { s += (X[i] - X[j]) ** 2 + (X[i + 1] - X[j + 1]) ** 2 + (X[i + 2] - X[j + 2]) ** 2; c++; } }
    const be = c / (2 * s + 1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, f = F[i]; if (f === 3) continue; const p = (y + 1) * W + x + 1;
      tr[p] = f === 1 ? -9e6 : f === 2 ? 9e6 : Math.max(-3e4, Math.min(3e4, Math.round((coste(gf, X, i * 3) - coste(gp, X, i * 3) + fe) * 100))) || 1;
      for (let d = 0; d < 8; d += 2) { const a = x + dx[d], b = y + dy[d]; if (a < 0 || b < 0 || a >= w || b >= h) continue; const j = b * w + a; if (F[j] === 3 || (f && F[j])) continue; const v = Math.round(5000 / (d > 3 ? 1.414 : 1) * Math.exp(-be * ((X[i * 3] - X[j * 3]) ** 2 + (X[i * 3 + 1] - X[j * 3 + 1]) ** 2 + (X[i * 3 + 2] - X[j * 3 + 2]) ** 2))); cap[p * 8 + d] = v; cap[(p + off[d]) * 8 + (d ^ 1)] = v; }
    }
    const T = flujo(n, off, cap, tr), M = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; M[i] = F[i] === 2 || (F[i] === 0 && T[(y + 1) * W + x + 1] === 1) ? 1 : 0; } return M;
  }
  // engorda una máscara r píxeles (caja separable)
  function engorda(M, w, h, r) {
    const A = new Uint8Array(w * h), B = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) { let u = -1e9; for (let x = 0; x < w; x++) { if (M[y * w + x]) u = x; if (x - u <= r) A[y * w + x] = 1; } u = 1e9; for (let x = w - 1; x >= 0; x--) { if (M[y * w + x]) u = x; if (u - x <= r) A[y * w + x] = 1; } }
    for (let x = 0; x < w; x++) { let u = -1e9; for (let y = 0; y < h; y++) { if (A[y * w + x]) u = y; if (y - u <= r) B[y * w + x] = 1; } u = 1e9; for (let y = h - 1; y >= 0; y--) { if (A[y * w + x]) u = y; if (u - y <= r) B[y * w + x] = 1; } } return B;
  }
  // deja la pieza mayor (y las que tocan trazos) y tapa agujeros pequeños
  function limpia(M, w, h, man, mn = .12) {
    const n = w * h, Q = new Int32Array(n);
    for (const v of [1, 0]) {
      const L = new Int32Array(n), T = [0], S = [0], B = [0]; let k = 0;
      for (let i = 0; i < n; i++) if (M[i] === v && !L[i]) { let a = 0, z = 0, s = 0, b = 0; k++; Q[z++] = i; L[i] = k; while (a < z) { const p = Q[a++], x = p % w; if (man && man[p] === (v ? 2 : 1)) s = 1; if (!x || x === w - 1 || p < w || p >= n - w) b = 1; for (const j of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (j >= 0 && j < n && M[j] === v && !L[j]) { L[j] = k; Q[z++] = j; } } T[k] = z; S[k] = s; B[k] = b; }
      let mx = 0; for (const t of T) if (t > mx) mx = t; const lim = v ? mx * mn : n * .0015;
      for (let i = 0; i < n; i++) if (L[i] && !S[L[i]] && T[L[i]] < lim && (v || !B[L[i]])) M[i] = 1 - v;
    } return M;
  }
  // D: RGBA; ini: máscara probable; man: trazos 1 fondo, 2 prenda. Devuelve la máscara a tamaño completo
  async function separar(D, w, h, ini, man, lazo) { // lazo: la prenda fue rodeada a mano
    const k = Math.max(1, Math.max(w, h) / 380), a = Math.max(8, Math.round(w / k)), b = Math.max(8, Math.round(h / k)), X = new Float32Array(a * b * 3), I = new Uint8Array(a * b), S = new Uint8Array(a * b);
    for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) {
      const x0 = x * w / a | 0, x1 = Math.max(x0 + 1, (x + 1) * w / a | 0), y0 = y * h / b | 0, y1 = Math.max(y0 + 1, (y + 1) * h / b | 0); let r = 0, g = 0, u = 0, c = 0, m = 0, f1 = 0, f2 = 0;
      for (let j = y0; j < y1 && j < h; j++) for (let i = x0; i < x1 && i < w; i++) { const p = j * w + i; r += D[p * 4]; g += D[p * 4 + 1]; u += D[p * 4 + 2]; m += ini[p]; if (man[p] === 1) f1++; else if (man[p] === 2) f2++; c++; }
      const q = y * a + x; X[q * 3] = r / c; X[q * 3 + 1] = g / c; X[q * 3 + 2] = u / c; I[q] = m * 2 > c ? 1 : 0; S[q] = f1 > f2 ? 1 : f2 ? 2 : 0;
    }
    const U = I.slice(); for (let i = 0; i < U.length; i++) if (S[i]) U[i] = S[i] - 1; const cerca = engorda(U, a, b, Math.round(Math.max(a, b) * .075)), ronda = engorda(U, a, b, Math.round(Math.max(a, b) * .16)), F = new Uint8Array(a * b); for (let i = 0; i < F.length; i++) F[i] = S[i] || (cerca[i] ? 0 : 1);
    const fino = Math.max(2, Math.round(Math.max(a, b) * .022)); let M = U, gp, gf, ap, af;
    for (let v = 0; v < 4; v++) {
      const P = [], N = []; // al principio aprende solo del centro de la zona y de lo que está claramente fuera
      if (v < 2) { const no = engorda(M.map(e => 1 - e), a, b, v ? 1 : fino), ce = v ? null : engorda(M, a, b, fino); for (let i = 0; i < M.length; i++) if (S[i] ? S[i] === 2 : !no[i]) P.push(i); else if (S[i] === 1 || (ronda[i] && (v ? !M[i] : !ce[i]))) N.push(i); }
      if (P.length < 40 || N.length < 40) { P.length = N.length = 0; for (let i = 0; i < M.length; i++) M[i] ? P.push(i) : ronda[i] && N.push(i); } if (P.length < 40 || N.length < 40) return ini.slice();
      ap = gp ? P.map(i => comp(gp, X, i * 3)) : agrupa(X, P, K); af = gf ? N.map(i => comp(gf, X, i * 3)) : agrupa(X, N, KF); gp = mezcla(X, P, ap, K); gf = mezcla(X, N, af, KF);
      const m = corta(X, a, b, F, gp, gf, lazo ? FE : 0); let c = 0; for (let i = 0; i < m.length; i++) c += m[i] !== M[i]; let s = 0; for (const e of m) s += e; if (s < 40) return ini.slice(); M = m; await pausa(); if (c < m.length * .001) break;
    }
    const mn = lazo ? .015 : .12; M = limpia(M, a, b, S, mn);
    // afina el borde a tamaño completo, solo en una franja
    const G = new Uint8Array(w * h), V = new Float32Array(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) G[y * w + x] = M[Math.min(b - 1, y * b / h | 0) * a + Math.min(a - 1, x * a / w | 0)];
    if (k < 1.3) { for (let i = 0; i < G.length; i++) if (man[i]) G[i] = man[i] - 1; return G; }
    for (let i = 0; i < w * h; i++) { V[i * 3] = D[i * 4]; V[i * 3 + 1] = D[i * 4 + 1]; V[i * 3 + 2] = D[i * 4 + 2]; }
    const inv = G.map(v => 1 - v), r = Math.ceil(k * 1.3), e1 = engorda(G, w, h, r), e2 = engorda(inv, w, h, r), f1 = engorda(G, w, h, r + 1), f2 = engorda(inv, w, h, r + 1), Z = new Uint8Array(w * h);
    for (let i = 0; i < Z.length; i++) Z[i] = e1[i] && e2[i] ? man[i] || 0 : f1[i] && f2[i] ? (G[i] ? 2 : 1) : 3;
    await pausa(); const R = corta(V, w, h, Z, gp, gf); for (let i = 0; i < R.length; i++) { if (Z[i] === 3) R[i] = G[i]; if (man[i]) R[i] = man[i] - 1; }
    // suaviza por mayoría de vecinos
    const O = R.slice(); for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; if (Z[i] === 3 || man[i]) continue; let s = 0; for (let j = -2; j < 3; j++) for (let q = -2; q < 3; q++) s += R[i + j * w + q]; O[i] = s > 12 ? 1 : 0; }
    return limpia(O, w, h, man, mn);
  }
  raiz.Corte = { separar, engorda }; if (typeof module !== 'undefined') module.exports = raiz.Corte;
})(typeof window !== 'undefined' ? window : globalThis);
