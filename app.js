/* Taller de vestuario: catálogo, probador, patronaje, clientes y tienda. */
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app'), dlg = $('#dlg');
const SOLO = window.Local || null; // versión independiente: todo queda en este teléfono (local.js)
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const fecha = t => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
let tt; const toast = (t, ms = 4200) => { $('#toast').textContent = t; clearTimeout(tt); tt = setTimeout(() => $('#toast').textContent = '', ms); };

const E = { // estado
  listo: false, cap: {}, editor: false, yo: null, prendas: [], clientes: [], trabajos: [], pendiente: [], tienda: [], conf: {},
  pat: { prenda: '', talla: 'Mujer M', cliente: '', m: { ...Patron.TALLAS['Mujer M'] }, p: Patron.normal({ tipo: 'camisa' }), papel: 'carta' },
  ed: null, pr: null,
};

// ---------- Datos ----------
const ruta = c => c === 'tienda' ? 'tienda' : `data/users/${E.yo}/lists/${c}`;
async function guardar(c, o) {
  const { id, ...d } = o, l = E[c], i = l.findIndex(x => x.id === id);
  if (!E.cap.db) throw new Error('Esta vista no puede guardar. Abre la página con tu sesión de Claude iniciada.');
  await E.cap.db.doc(ruta(c) + '/' + id).set(JSON.parse(JSON.stringify(d)));
  i < 0 ? l.unshift(o) : l[i] = o;
}
async function borrar(c, id) { await E.cap.db.doc(ruta(c) + '/' + id).delete(); E[c] = E[c].filter(x => x.id !== id); }
async function subir(canvas, tipo, q) {
  if (!E.cap.assets) throw new Error('Solo quien edita esta página puede guardar fotos.');
  let b = await Img.aBlob(canvas, tipo, q); return (await E.cap.assets.upload(b)).id;
}
const tirar = async (...ids) => { for (const id of ids) if (id) try { await E.cap.assets?.delete(id); } catch (e) { /* queda huérfana */ } };
const url = id => !/^[\w-]+$/.test(id || '') ? '' : SOLO ? SOLO.url(id) : '/_blob/' + id;
const falla = e => { console.error(e); return ({ not_granted: 'No se dio permiso para usar Claude en esta página. Recárgala para volver a intentarlo.', rate_limited: 'Alcanzaste el límite de uso por ahora. Intenta de nuevo en unos minutos.', refused: 'Claude no pudo analizar esta foto. Prueba con otra.', invalid_json: 'El análisis llegó incompleto. Intenta de nuevo.', quota_or_state: 'No queda espacio para fotos. Elimina algunas prendas o pruebas.', declined: 'Descarga cancelada.', host_unavailable: 'Aquí no se pueden descargar archivos. Abre la página en un navegador.', session_expired: 'Tu sesión expiró. Vuelve a iniciar sesión.', image_rejected: 'La foto no se pudo leer. Prueba con otra.' })[e?.code] || e?.message || 'Algo falló. Intenta de nuevo.'; };
async function ocupado(b, txt, fn) { const t = b?.innerHTML; if (b) { b.disabled = true; b.textContent = txt; } try { return await fn(); } catch (e) { toast(falla(e), 7000); } finally { if (b?.isConnected) { b.disabled = false; b.innerHTML = t; } } }
async function descargar(nombre, data) {
  if (!E.cap.downloads) return toast('Aquí no se pueden descargar archivos. Abre la página en claude.ai con tu sesión.', 7000);
  await E.cap.downloads.save({ filename: nombre.replace(/[\\/:*?"<>|]+/g, '-'), data }); toast('Archivo listo.');
}
const dinero = n => { try { return new Intl.NumberFormat('es', { style: 'currency', currency: E.conf.moneda || 'CLP', maximumFractionDigits: ['USD', 'EUR', 'PEN'].includes(E.conf.moneda) ? 2 : 0 }).format(n); } catch (e) { return String(n); } };

// ---------- Diálogos y fotos ----------
function abrir(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; $$('[data-x]', dlg).forEach(b => b.onclick = () => dlg.close()); return dlg; }
// El evento close llega tarde: se ignora si ya se abrió otro diálogo
function alCerrar(fn) { const h = () => { if (dlg.open) return; dlg.removeEventListener('close', h); fn(); }; dlg.addEventListener('close', h); }
const confirmar = (t, si) => new Promise(ok => { abrir(`<div><h2>${esc(t)}</h2><div class="fila"><button class="pel" id="dsi">${esc(si)}</button><button data-x>Cancelar</button></div></div>`); let r = false; $('#dsi').onclick = () => { r = true; dlg.close(); }; alCerrar(() => ok(r)); });
const elegir = inp => new Promise(ok => { inp.value = ''; inp.onchange = () => ok(inp.files[0] || null); inp.click(); });
// En la app de Claude para celular las páginas no pueden abrir la cámara: ahí se muestra un solo botón
const tactil = matchMedia('(pointer:coarse)').matches, UA = navigator.userAgent;
let sinCam = !SOLO && tactil && (/; wv\)|claude/i.test(UA) || (/iPhone|iPad/.test(UA) && !/Safari\//.test(UA))); try { sinCam ||= tactil && localStorage.sinCam === '1'; } catch (e) { /* sin memoria local */ }
const botFoto = (cam, gal, pri) => sinCam ? `<button${pri ? ' class="pri"' : ''} ${gal}>Elegir una foto</button>` : `<button${pri ? ' class="pri"' : ''} ${cam}>Sacar foto</button><button ${gal}>Elegir una foto</button>`;
const ayudaCam = () => sinCam ? 'Toma la foto con la cámara de tu celular y después elígela aquí. ' : '';
async function camara(titulo, max = 1100) { // devuelve un lienzo o null
  if (tactil || !navigator.mediaDevices?.getUserMedia) {
    const f = await elegir($('#camara')); if (f && tactil && Date.now() - f.lastModified > 18e4) { sinCam = true; try { localStorage.sinCam = '1'; } catch (e) { /* sin memoria local */ } } // llegó una foto antigua: abrió la galería
    return f && Img.deBlob(f, max);
  }
  let st;
  try { st = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } }); }
  catch (e) { toast('La cámara no está disponible aquí. Elige una foto guardada.', 6000); const f = await elegir($('#archivo')); return f && Img.deBlob(f, max); }
  return new Promise(ok => {
    let r = null; abrir(`<div><h2>${esc(titulo)}</h2><video autoplay playsinline muted></video><div class="fila"><button class="pri" id="dis">Tomar foto</button><button id="cont">En 10 segundos</button><button data-x>Cancelar</button></div><p id="cta" role="status">Cámara encendida</p></div>`);
    const v = $('video', dlg); v.srcObject = st; let iv;
    const tomar = () => { if (v.videoWidth) { r = Img.aLienzo(v, max); dlg.close(); } };
    $('#dis').onclick = tomar; $('#cont').onclick = () => { let n = 10; clearInterval(iv); $('#cta').textContent = n; iv = setInterval(() => { $('#cta').textContent = --n; if (!n) { clearInterval(iv); tomar(); } }, 1000); };
    alCerrar(() => { clearInterval(iv); st.getTracks().forEach(t => t.stop()); ok(r); });
  });
}
const galeria = async max => { const f = await elegir($('#archivo')); return f && Img.deBlob(f, max); };

// ---------- Dibujo SVG ----------
const TR = { corte: ['#12163a', 1.7, ''], costura: ['#2438c9', 1, '4 3'], pinza: ['#c4123a', 1.2, ''], hilo: ['#6a6f92', 1, ''], piquete: ['#12163a', 2.2, ''] };
const n2 = n => +n.toFixed(2);
const prims = (a, blanco) => a.map(q => {
  if (q.k === 'poly') { const [c, w, d] = TR[q.s]; return `<${q.cerrado ? 'polygon' : 'polyline'} points="${q.pts.map(p => n2(p[0]) + ',' + n2(p[1])).join(' ')}" fill="none" stroke="${blanco ? (q.s === 'pinza' ? '#ffd84a' : '#fff') : c}" stroke-width="${blanco ? w * 1.1 : w}" stroke-linejoin="round" vector-effect="non-scaling-stroke"${d ? ` stroke-dasharray="${d}"` : ''}/>`; }
  return `<text x="${n2(q.x)}" y="${n2(q.y)}" font-size="${n2(q.z)}" text-anchor="middle" font-family="Jost,sans-serif" fill="#12163a"${q.b ? ' font-weight="600"' : ''}${q.r ? ` transform="rotate(${q.r} ${n2(q.x)} ${n2(q.y)})"` : ''}>${esc(q.t)}</text>`;
}).join('');
const cajaP = a => Patron.caja(a.filter(q => q.k === 'poly').flatMap(q => q.pts));
function svgCroquis(d, blanco, cl = 'croq') {
  const a = cajaP(d.croquis.frente), b = cajaP(d.croquis.espalda), w = Math.max(a.w, b.w), y = Math.min(a.y, b.y), h = Math.max(a.y + a.h, b.y + b.h) - y, g = 7;
  return `<svg class="${cl}" role="img" aria-label="Croquis técnico: frente y espalda" viewBox="${n2(-w / 2 - 1)} ${n2(y - 1)} ${n2(w * 2 + g + 2)} ${n2(h + (blanco ? 2 : 7))}"><g>${prims(d.croquis.frente, blanco)}</g><g transform="translate(${n2(w + g)} 0)">${prims(d.croquis.espalda, blanco)}</g>${blanco ? '' : `<g font-size="3" text-anchor="middle" fill="#12163a" font-family="Jost,sans-serif"><text y="${n2(y + h + 4.6)}">Frente</text><text x="${n2(w + g)}" y="${n2(y + h + 4.6)}">Espalda</text></g>`}</svg>`;
}
function svgMoldes(d, ancho = 100) {
  const a = Patron.acomodar(d.piezas, ancho);
  return `<svg class="mol" role="img" aria-label="Moldes de la prenda" viewBox="-1 -1 ${n2(a.w + 2)} ${n2(a.h + 2)}">${a.pos.map(o => `<g transform="translate(${n2(o.x)} ${n2(o.y)})">${prims(o.z.prim)}</g>`).join('')}</svg>`;
}

// ---------- PDF ----------
const PAPEL = { a4: ['A4', 210, 297], carta: ['Carta', 215.9, 279.4], plotter: ['Plotter, una sola lámina'] };
const PS = { corte: [18, 22, 58, .45], costura: [36, 56, 201, .2, [2, 1.4]], pinza: [196, 18, 58, .25], hilo: [106, 111, 146, .2], piquete: [18, 22, 58, .5] };
function pdfPrims(doc, a, ox, oy, k, fino = 1) { // k: mm por cm
  for (const q of a) {
    if (q.k === 'poly') {
      const [r, g, b, w, d] = PS[q.s]; doc.setDrawColor(r, g, b); doc.setLineWidth(w * fino); doc.setLineDashPattern(d || [], 0);
      const P = q.pts.map(p => [ox + p[0] * k, oy + p[1] * k]); doc.lines(P.slice(1).map((p, i) => [p[0] - P[i][0], p[1] - P[i][1]]), P[0][0], P[0][1], [1, 1], 'S', !!q.cerrado);
    } else { doc.setFont('helvetica', q.b ? 'bold' : 'normal'); doc.setFontSize(Math.max(3, q.z * k * 2.6)); doc.setTextColor(18, 22, 58); const w = doc.getTextWidth(q.t); q.r ? doc.text(q.t, ox + q.x * k, oy + q.y * k - w / 2, { angle: -90 }) : doc.text(q.t, ox + q.x * k - w / 2, oy + q.y * k); }
  }
  doc.setLineDashPattern([], 0);
}
const JS = () => { if (!window.jspdf) throw new Error('El generador de PDF aún se está cargando. Intenta en unos segundos.'); return window.jspdf.jsPDF; };
async function pdfFicha(d, t) { // ficha técnica: foto, croquis, medidas, piezas
  const doc = new (JS())({ unit: 'mm', format: E.pat.papel === 'carta' ? 'letter' : 'a4' }), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 14;
  const T = (s, x, y, z = 10, b = 0) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(z); doc.setTextColor(18, 22, 58); doc.text(s, x, y); };
  T(t.titulo, M, 20, 20, 1); T([t.quien, fecha(Date.now())].filter(Boolean).join('  ·  '), M, 27, 10);
  let y = 34, x = M; const alto = 78;
  if (t.foto) { try { const c = await Img.deId(t.foto, 800), j = Img.lienzo(c.width, c.height), g = j.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, j.width, j.height); g.drawImage(c, 0, 0); const k = Math.min(54 / c.width, alto / c.height); doc.addImage(j.toDataURL('image/jpeg', .88), 'JPEG', M, y, c.width * k, c.height * k); x = M + 60; } catch (e) { console.warn(e); } }
  const a = cajaP(d.croquis.frente), b = cajaP(d.croquis.espalda), w = Math.max(a.w, b.w), y0 = Math.min(a.y, b.y), h = Math.max(a.y + a.h, b.y + b.h) - y0, k = Math.min((W - M - x - 6) / (2 * w + 6), (alto - 6) / h);
  pdfPrims(doc, d.croquis.frente, x + w / 2 * k, y - y0 * k, k, .8); pdfPrims(doc, d.croquis.espalda, x + (w * 1.5 + 6) * k, y - y0 * k, k, .8);
  T('Frente', x + w / 2 * k - 5, y + h * k + 5, 9); T('Espalda', x + (w * 1.5 + 6) * k - 6, y + h * k + 5, 9);
  y += alto + 10; T('Medidas de la persona (cm)', M, y, 12, 1); T('Prenda terminada (cm)', W / 2 + 6, y, 12, 1); y += 6;
  Patron.MEDIDAS.forEach(([q, n], i) => T(`${n}: ${d.m[q]}`, M + (i % 2) * 46, y + (i >> 1) * 5.4, 9));
  finales(d).forEach(([n, v], i) => T(`${n}: ${v}`, W / 2 + 6 + (i % 2) * 44, y + (i >> 1) * 5.4, 9)); y += 40;
  T('Piezas para cortar', M, y, 12, 1); y += 6; d.piezas.forEach(z => { T(`${z.nombre}: ${z.corte}. ${n1(z.w)} × ${n1(z.h)} cm`, M, y, 9); y += 5; });
  y += 2; const no = [`Tela estimada: ${d.tela} m en ancho de 150 cm. Costura ${d.p.costura} cm, ruedo ${d.p.ruedo} cm (incluidos en la línea de corte).`, ...avisos(d), t.notas].filter(Boolean);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  for (const s of no) for (const l of doc.splitTextToSize(s, W - 2 * M)) { if (y > H - 10) { doc.addPage(); y = 18; } T(l, M, y, 9); y += 4.6; }
  doc.addPage(); T('Croquis de patronaje a escala', M, 18, 14, 1);
  let mejor = null; for (let q = 60; q <= 190; q += 10) { const z = Patron.acomodar(d.piezas, q), s = Math.min((W - 2 * M) / z.w, (H - 40) / z.h); if (!mejor || s > mejor.s) mejor = { ...z, s }; }
  mejor.pos.forEach(o => pdfPrims(doc, o.z.prim, M + o.x * mejor.s, 26 + o.y * mejor.s, mejor.s, .6)); T(`Escala aproximada 1:${Math.round(10 / mejor.s)}. Para cortar usa el PDF a tamaño real.`, M, H - 8, 9);
  return doc.output('blob');
}
const n1 = n => Math.round(n * 10) / 10;
function pdfReal(d, t, papel) {
  const P = JS(), tx = (doc, s, x, y, z = 9, b = 0) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(z); doc.setTextColor(18, 22, 58); doc.text(s, x, y); };
  const cuadro = (doc, x, y) => { doc.setDrawColor(196, 18, 58); doc.setLineWidth(.4); doc.rect(x, y, 50, 50); tx(doc, 'Control: 5 × 5 cm', x + 10, y + 26, 9); };
  if (papel === 'plotter') { const a = Patron.acomodar(d.piezas, 86), w = a.w * 10 + 20, h = a.h * 10 + 90, doc = new P({ unit: 'mm', format: [w, h], orientation: w > h ? 'l' : 'p' }); tx(doc, `${t.titulo}  ${t.quien || ''}`, 10, 20, 22, 1); tx(doc, 'Imprimir al 100 %, sin ajustar a la página', 10, 30, 12); cuadro(doc, w - 62, 6); a.pos.forEach(o => pdfPrims(doc, o.z.prim, 10 + o.x * 10, 70 + o.y * 10, 10)); return { blob: doc.output('blob'), n: 1 }; }
  const [, W, H] = PAPEL[papel], M = 12, uw = W - 2 * M, uh = H - 2 * M, f = papel === 'carta' ? 'letter' : 'a4';
  const paginas = a => { // hojas que realmente llevan dibujo
    const h = [], C = Math.ceil(a.w * 10 / uw - .001), F = Math.ceil(a.h * 10 / uh - .001);
    const cajas = a.pos.flatMap(o => o.z.prim.filter(q => q.k === 'poly').flatMap(q => q.pts.slice(0, q.cerrado ? undefined : -1).flatMap((p, i) => { const s = q.pts[(i + 1) % q.pts.length], n = Math.max(1, Math.ceil(Math.hypot(s[0] - p[0], s[1] - p[1]) / 2)); return Array.from({ length: n + 1 }, (_, k) => [(o.x + p[0] + (s[0] - p[0]) * k / n) * 10, (o.y + p[1] + (s[1] - p[1]) * k / n) * 10]); })));
    const S = new Set(cajas.map(([x, y]) => Math.min(F - 1, Math.max(0, Math.floor(y / uh))) * 100 + Math.min(C - 1, Math.max(0, Math.floor(x / uw)))));
    for (let r = 0; r < F; r++) for (let c = 0; c < C; c++) if (S.has(r * 100 + c)) h.push([r, c]);
    return { ...a, C, F, h };
  };
  let a = null; for (let c = 2; c <= 8; c++) for (const g of [2, 1, .5]) { const z = paginas(Patron.acomodar(d.piezas, c * uw / 10, g)); if (!a || z.h.length < a.h.length) a = z; }
  const { C, F, h: hojas } = a, doc = new P({ unit: 'mm', format: f });
  tx(doc, `${t.titulo}  ${t.quien || ''}`, M, 20, 17, 1);
  ['1. Imprime al 100 % (tamaño real, sin ajustar a la página).', '2. Mide el cuadro rojo: debe tener 5 × 5 cm exactos.', '3. Recorta por el marco gris de cada hoja y pega borde con borde según el mapa.', '4. La línea continua es el corte; la segmentada azul es la costura.'].forEach((s, i) => tx(doc, s, M, 30 + i * 6, 10));
  cuadro(doc, M, 58); const mk = Math.min((W - 2 * M - 60) / (C * uw), (H - 80) / (F * uh)); const mx = M + 60;
  a.pos.forEach(o => pdfPrims(doc, o.z.prim.filter(q => q.s === 'corte'), mx + o.x * 10 * mk, 58 + o.y * 10 * mk, 10 * mk, .5));
  const nom = (r, c) => String.fromCharCode(65 + c) + (r + 1); hojas.forEach(([r, c]) => { doc.setDrawColor(150); doc.setLineWidth(.2); doc.rect(mx + c * uw * mk, 58 + r * uh * mk, uw * mk, uh * mk); tx(doc, nom(r, c), mx + c * uw * mk + 2, 58 + r * uh * mk + 5, 9, 1); });
  hojas.forEach(([r, c]) => {
    doc.addPage(f); doc.saveGraphicsState(); doc.rect(M, M, uw, uh, null); doc.clip(); doc.discardPath();
    a.pos.forEach(o => { const X = (o.x + o.z.caja.x) * 10 - c * uw, Y = (o.y + o.z.caja.y) * 10 - r * uh; if (X < uw && Y < uh && X + o.z.caja.w * 10 > 0 && Y + o.z.caja.h * 10 > 0) pdfPrims(doc, o.z.prim, M + o.x * 10 - c * uw, M + o.y * 10 - r * uh, 10); });
    doc.restoreGraphicsState(); doc.setDrawColor(160); doc.setLineWidth(.15); doc.rect(M, M, uw, uh); tx(doc, `Hoja ${nom(r, c)}   ${t.titulo}`, M + 2, M - 3, 9, 1);
  });
  return { blob: doc.output('blob'), n: hojas.length + 1 };
}
function finales(d) { const f = d.fin, N = { largo: 'Largo', pecho: 'Pecho', cintura: 'Cintura', cadera: 'Cadera', ruedo: 'Ruedo', manga: 'Manga', bocamanga: 'Boca de manga', entrepierna: 'Entrepierna', tiro: 'Tiro total' }; return Object.entries(N).filter(([k]) => f[k]).map(([k, n]) => [n, n1(f[k])]); }
function avisos(d) {
  const { p } = d, r = [];
  if (Patron.familia(p.tipo) === 'superior' && p.cierre === 'ninguno' && p.tela === 'plano') r.push(p.tipo === 'vestido' || p.silueta === 'entallada' ? 'Sin cierre en tela plana: agrega una cremallera invisible en el costado o en el centro espalda para poder ponerse la prenda.' : 'Tela plana sin cierre: comprueba que la cabeza pase por el escote o agrega una abertura.');
  if (p.tipo === 'chaqueta') r.push('El molde es solo del exterior. Para el forro usa las mismas piezas.');
  if (p.tela === 'punto' && p.holgura === 'ajustada') r.push('Calce ajustado: la prenda mide menos que el cuerpo y necesita tela con buena elasticidad.');
  r.push('Haz una prueba en tela económica antes de cortar la definitiva.'); return r;
}

// ---------- Claude ----------
async function preguntar(txt, lienzos) {
  const s = E.cap.sample; if (!s) throw new Error('El análisis con Claude no está disponible en esta vista. Abre la página con tu sesión iniciada.');
  return s.json(txt, { images: await Promise.all(lienzos.map(c => Img.aBlob(c, 'image/jpeg', .9))), cache: false });
}
const op = k => Object.entries(Patron.OPC[k][1]).map(([a, b]) => `"${a}" (${b})`).join(', ');
const PIDE_PRENDA = () => `Eres patronista experta. Analiza la prenda principal de la foto para trazar su molde. Responde SOLO un objeto JSON:
{"hay_prenda":true,"interior":false,"nombre":"nombre comercial corto","descripcion":"2 frases para vender la prenda, solo con lo que se ve","tela":"tela probable","colores":["color"],"notas":"notas de confección: costuras, terminaciones, avíos y detalles que el molde básico no incluye","detalles":["rasgo visible"],"params":{...},"puntos":{...}}
"hay_prenda" es false si no se ve ropa. "interior" es true si es ropa interior o traje de baño.
detalles: 4 a 6 frases cortas (máximo 14 palabras) para que otra IA reproduzca la prenda idéntica en una foto. Solo lo que se ve: color exacto y estampado con el tamaño y color de sus líneas; cuello o cintura; cantidad de botones; bolsillos y en qué lado de quien la usa; mangas, puños o bajos; forma del ruedo. No describas arrugas ni el fondo. La última frase dice cómo se lleva puesta, por ejemplo "Abotonada, con el primer botón abierto, por fuera del pantalón".
params, con uno de los valores entre comillas:
tipo: ${Object.entries(Patron.TIPOS).map(([a, b]) => `"${a}" (${b})`).join(', ')}
${Object.keys(Patron.OPC).map(k => `${k}: ${op(k)}`).join('\n')}
vuelo: cm extra por cuarto de ruedo si es evasé (0 a 30). pinza: true si lleva pinza de busto. botones: cantidad de botones del delantero, si se abotona.
Solo si es camisa, true o false: canesu (pieza horizontal en la espalda alta), bajoCurvo (ruedo curvo, más corto en los costados), unBolsillo (un solo bolsillo en el pecho), cuelloAbotonado (botones en las puntas del cuello).
puntos: coordenadas [x,y] enteras de 0 a 1000 relativas a la foto completa (0,0 arriba a la izquierda), sobre el borde de la prenda. I = lado izquierdo DE LA IMAGEN, D = lado derecho DE LA IMAGEN.
Si es prenda superior o vestido: cuelloI, cuelloD (donde el escote toca el hombro), hombroI, hombroD (costura del hombro con la manga), axilaI, axilaD, cinturaI, cinturaD, ruedoI, ruedoD (esquinas inferiores); si tiene mangas punoI, punoD (centro del borde de la manga); si son largas o tres cuartos también codoI, codoD (centro de la manga).
Si es falda: cinturaI, cinturaD, caderaI, caderaD, ruedoI, ruedoD.
Si es pantalón o short: cinturaI, cinturaD, caderaI, caderaD, entrepierna, bajoIe, bajoIi, bajoDi, bajoDe (esquinas del bajo de cada pierna: e exterior, i interior).`;
const PIDE_POSE = `Esta foto se usará en un probador de ropa. Localiza puntos del cuerpo. Responde SOLO un objeto JSON:
{"personas":1,"cuerpo_entero":true,"menor":false,"poca_ropa":false,"ropa":{"superior":"","inferior":"","calzado":""},"puntos":{"cabeza":[x,y],"hombroI":[x,y],"hombroD":[x,y],"codoI":[x,y],"codoD":[x,y],"munecaI":[x,y],"munecaD":[x,y],"cinturaI":[x,y],"cinturaD":[x,y],"caderaI":[x,y],"caderaD":[x,y],"entrepierna":[x,y],"rodillaI":[x,y],"rodillaD":[x,y],"tobilloI":[x,y],"tobilloD":[x,y],"pies":[x,y]}}
"menor": true si la persona parece o podría ser menor de 18 años. "poca_ropa": true si está desnuda o en ropa interior.
ropa: cada prenda visible en 2 a 5 palabras con su color, por ejemplo "polera azul marino". Vacío si no hay. Un vestido va en superior.
Coordenadas enteras de 0 a 1000 relativas a la foto completa (0,0 arriba a la izquierda). I = lado izquierdo DE LA IMAGEN, D = lado derecho DE LA IMAGEN.
cabeza = coronilla. hombro, codo, muñeca, rodilla, tobillo = centro de la articulación. cintura y cadera = borde exterior del cuerpo en su parte más angosta y más ancha. pies = punto más bajo de los pies.`;
const punto = v => Array.isArray(v) && v.length > 1 && v.every(n => isFinite(n)) ? [Math.max(-50, Math.min(1050, +v[0])) / 1000, Math.max(-50, Math.min(1050, +v[1])) / 1000] : null;

// ---------- Puntos arrastrables ----------
function puntos(svg, w, h, P, cambio) { // P en px del lienzo; se modifica en el lugar
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const r = () => 7 * w / (svg.clientWidth || w);
  svg.innerHTML = Object.keys(P).map(k => `<g tabindex="0" role="button" aria-label="${esc(Img.NOM[k] || k)}: mover con las flechas" data-k="${k}"><title>${esc(Img.NOM[k] || k)}</title><circle class="a" fill="transparent"/><circle class="b" fill="#fff" stroke="#2438c9"/></g>`).join('');
  const pon = () => { const q = r(); $$('g', svg).forEach(g => { const p = P[g.dataset.k]; if (!p) return; g.setAttribute('transform', `translate(${p[0]} ${p[1]})`); g.children[1].setAttribute('r', q * 2.4); g.children[2].setAttribute('r', q); g.children[2].setAttribute('stroke-width', q * .4); }); };
  pon();
  $$('g', svg).forEach(g => {
    const k = g.dataset.k; let on = false;
    g.onpointerdown = e => { on = true; g.setPointerCapture(e.pointerId); e.preventDefault(); g.focus(); };
    g.onpointermove = e => { if (!on) return; const b = svg.getBoundingClientRect(); P[k] = [(e.clientX - b.left) / b.width * w, (e.clientY - b.top) / b.height * h]; pon(); cambio(k, false); };
    g.onpointerup = g.onpointercancel = () => { if (on) { on = false; cambio(k, true); } };
    g.onkeydown = e => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!m) return; e.preventDefault(); const s = w / 300 * (e.shiftKey ? 5 : 1); P[k] = [P[k][0] + m[0] * s, P[k][1] + m[1] * s]; pon(); cambio(k, true); };
  });
  return pon;
}

// ---------- Campos comunes ----------
const opts = (o, v) => Object.entries(o).map(([a, b]) => `<option value="${esc(a)}"${a === v ? ' selected' : ''}>${esc(b)}</option>`).join('');
const camposParam = (p, pre) => `<label>Tipo de prenda<select id="${pre}-tipo" data-p="tipo">${opts(Patron.TIPOS, p.tipo)}</select></label>` + Patron.visibles(p).map(([k, n, v]) => `<label>${n}<select id="${pre}-${k}" data-p="${k}">${opts(v, p[k])}</select></label>`).join('') +
  (p.silueta === 'evase' ? num(pre, 'vuelo', 'Vuelo por cuarto', p.vuelo, 0, 30, 1) : '') + num(pre, 'ajuste', 'Alargar o acortar', p.ajuste, -20, 30, 1) + num(pre, 'costura', 'Margen de costura', p.costura, .5, 2.5, .5) + num(pre, 'ruedo', 'Ruedo', p.ruedo, 1, 6, .5) +
  (Patron.familia(p.tipo) === 'superior' && p.tela === 'plano' ? `<label class="chk todo"><input type="checkbox" id="${pre}-pinza" data-p="pinza"${p.pinza ? ' checked' : ''}>Pinza de busto en el costado</label>` : '') +
  (p.tipo === 'camisa' ? [['canesu', 'Canesú en la espalda'], ['bajoCurvo', 'Bajo curvo'], ['unBolsillo', 'Un solo bolsillo de pecho'], ['cuelloAbotonado', 'Botones en las puntas del cuello']].map(([k, n]) => `<label class="chk todo"><input type="checkbox" id="${pre}-${k}" data-p="${k}"${p[k] ? ' checked' : ''}>${n}</label>`).join('') : '') +
  (p.cierre === 'botones' ? `<label>Botones del delantero<input type="number" inputmode="numeric" id="${pre}-botones" data-p="botones" value="${p.botones || ''}" min="3" max="14" placeholder="Automático"></label>` : '');
const num = (pre, k, n, v, a, b, s) => `<label>${n} (cm)<input type="number" inputmode="decimal" id="${pre}-${k}" data-p="${k}" value="${v}" min="${a}" max="${b}" step="${s}"></label>`;
const camposMed = (m, pre) => Patron.MEDIDAS.map(([k, n, a]) => `<label>${n}<input type="number" inputmode="decimal" id="${pre}-${k}" data-m="${k}" value="${esc(m[k])}" min="${Patron.RANGO[k][0]}" max="${Patron.RANGO[k][1]}" step="0.5" required>${a ? `<small>${a}</small>` : ''}</label>`).join('');
function leerP(r) { const p = {}; $$('[data-p]', r).forEach(e => p[e.dataset.p] = e.type === 'checkbox' ? e.checked : e.value); return p; }
function leerM(r) { const m = {}; $$('[data-m]', r).forEach(e => { const n = parseFloat(e.value); if (isFinite(n)) m[e.dataset.m] = n; }); return Patron.medidasOk(m); }
const selTalla = (id, v) => `<label class="todo">Partir desde una talla<select id="${id}"><option value="">Medidas propias</option>${Object.keys(Patron.TALLAS).map(t => `<option${t === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;

// ---------- Catálogo ----------
const portada = () => svgCroquis(Patron.trazar(Patron.TALLAS['Mujer M'], { tipo: 'chaqueta' }), true, 'tiza');
function vCatalogo() {
  if (!E.prendas.length) {
    app.innerHTML = `<section class="hero"><div><div class="txt"><h1>De la foto al molde</h1><p>${SOLO ? 'Fotografía una prenda, elige sus detalles' : 'Fotografía una prenda: se analiza, se dibuja su croquis'} y queda en tu catálogo con un patrón listo para imprimir a la medida de cada persona.</p><div class="fila">${botFoto('data-foto="cam"', 'data-foto="gal"', 1)}</div><p class="dato">${ayudaCam()}Mejor resultado: prenda extendida, vista completa, sobre un fondo liso de otro color.</p></div>${portada()}</div></section>
    <section><div class="cab"><div><h2>También puedes empezar por el molde</h2><p>Elige un tipo de prenda y ajusta medidas y detalles.</p></div></div><div class="rej">${Object.entries(Patron.TIPOS).slice(0, 8).map(([k, n]) => `<div class="card"><button class="papel" data-tipo="${k}" aria-label="Patrón de ${n}">${svgCroquis(Patron.trazar(Patron.TALLAS['Mujer M'], { tipo: k }))}</button><h3>${n}</h3></div>`).join('')}</div></section>`;
  } else {
    app.innerHTML = `<section><div class="cab"><div><h1>Catálogo</h1><p>${E.prendas.length === 1 ? '1 prenda guardada' : E.prendas.length + ' prendas guardadas'}</p></div><div class="fila">${botFoto('data-foto="cam"', 'data-foto="gal"', 1)}</div></div>
    ${E.prendas.length > 5 ? `<div class="cab"><label style="flex:1 1 240px;max-width:420px">Buscar<input id="busca" type="search" placeholder="Nombre, tipo o color"></label></div>` : ''}<div class="rej" id="rej"></div></section>`;
    const pinta = () => { const q = ($('#busca')?.value || '').toLowerCase(), l = E.prendas.filter(g => [g.nombre, Patron.TIPOS[g.params.tipo], ...(g.colores || [])].join(' ').toLowerCase().includes(q)); $('#rej').innerHTML = l.map(g => `<article class="card"><button class="foto" data-ver="${esc(g.id)}" aria-label="Abrir ${esc(g.nombre)}"><img loading="lazy" src="${url(g.recorte)}" alt="${esc(g.nombre)}"></button><h3>${esc(g.nombre)}</h3><p>${Patron.TIPOS[g.params.tipo]} ${g.publicada ? '<span class="pub">En la tienda</span>' : ''}</p>${g.precio ? `<p class="precio">${esc(dinero(g.precio))}</p>` : ''}</article>`).join('') || '<p>Ninguna prenda coincide con la búsqueda.</p>'; };
    pinta(); if ($('#busca')) $('#busca').oninput = pinta;
  }
  app.onclick = async e => {
    const f = e.target.closest('[data-foto]'), v = e.target.closest('[data-ver]'), t = e.target.closest('[data-tipo]');
    if (f) { const c = await (f.dataset.foto === 'cam' ? camara('Foto de la prenda') : galeria()).catch(x => toast(falla(x))); if (c) nueva(c); }
    if (v) fichaPrenda(E.prendas.find(g => g.id === v.dataset.ver));
    if (t) { E.pat.prenda = ''; E.pat.p = Patron.normal({ tipo: t.dataset.tipo }); location.hash = 'patronaje'; }
  };
}
function fichaPrenda(g) {
  const d = Patron.trazar(Patron.TALLAS['Mujer M'], g.params);
  abrir(`<div><div class="foto"><img src="${url(g.recorte)}" alt="${esc(g.nombre)}"></div><h2>${esc(g.nombre)}</h2><p>${esc(g.descripcion)}</p><p>${[g.tela, (g.colores || []).join(', '), g.precio && dinero(g.precio)].filter(Boolean).map(esc).join(' · ')}</p><div class="papel">${svgCroquis(d)}</div>${g.notas ? `<p class="not"><strong>Confección:</strong> ${esc(g.notas)}</p>` : ''}${(l => l.length ? `<h3>Pruebas guardadas</h3><div class="pruebas">${l.map(t => `<button data-pr="${esc(t.id)}" aria-label="Abrir patrón de ${esc(t.quien)}"><img src="${url(t.imagen)}" alt="Prueba de ${esc(t.quien)}"></button>`).join('')}</div>` : '')(E.trabajos.filter(t => t.prenda === g.id && t.imagen).slice(0, 8))}
  <div class="fila"><button class="pri" id="f-pat">Hacer patrón</button>${g.interior ? '' : '<button id="f-pro">Probar en una persona</button>'}${SOLO ? '' : `<button id="f-pub">${g.publicada ? 'Quitar de la tienda' : 'Publicar en la tienda'}</button>`}<button id="f-edi">Editar</button><button class="lig pel" id="f-del">Eliminar</button><button class="lig" data-x>Cerrar</button></div></div>`);
  $$('[data-pr]', dlg).forEach(b => b.onclick = () => { dlg.close(); abreTrabajo(b.dataset.pr); });
  $('#f-pat').onclick = () => { dlg.close(); usarPrenda(g.id); ir('patronaje'); };
  if ($('#f-pro')) $('#f-pro').onclick = () => { dlg.close(); E.pr ||= nuevoPr(); E.pr.prenda = g.id; E.pr.rec = null; ir('probador'); };
  if ($('#f-pub')) $('#f-pub').onclick = e => ocupado(e.target, 'Guardando', async () => { const x = { ...g, publicada: !g.publicada }; if (x.publicada) await publicar(x); else await borrar('tienda', g.id); await guardar('prendas', x); dlg.close(); ver(); toast(x.publicada ? 'Publicada en la tienda.' : 'Quitada de la tienda.'); });
  $('#f-edi').onclick = async () => { dlg.close(); await editar(g); };
  $('#f-del').onclick = async () => { dlg.close(); if (await confirmar(`¿Eliminar "${g.nombre}" del catálogo?`, 'Eliminar')) ocupado(null, '', async () => { if (g.publicada) await borrar('tienda', g.id); await borrar('prendas', g.id); await tirar(g.recorte, g.foto); ver(); toast('Prenda eliminada.'); }); };
}
const publicar = g => guardar('tienda', { id: g.id, nombre: g.nombre, descripcion: g.descripcion || '', tela: g.tela || '', colores: g.colores || [], precio: g.precio || 0, tipo: g.params.tipo, recorte: g.recorte, creada: g.creada });

// ---------- Editor de prenda ----------
async function nueva(c) {
  E.ed = { id: uid(), nuevo: true, c, M: null, man: new Uint8Array(c.width * c.height), params: Patron.normal({ tipo: 'polera' }), pts: null, nombre: '', descripcion: '', tela: '', colores: [], notas: '', detalles: [], precio: '', estado: SOLO ? 'listo' : 'analizando' };
  if (location.hash === '#prenda') ver(); else location.hash = 'prenda'; if (SOLO) E.ed.estado = 'listo'; else analizar();
}
async function editar(g) {
  try {
    toast('Abriendo la prenda.'); const c = await Img.deId(g.foto || g.recorte, 1100), r = await Img.deId(g.recorte, 1100), k = c.width / g.fw, M = new Uint8Array(c.width * c.height);
    const t = Img.lienzo(c.width, c.height), x = t.getContext('2d'); x.drawImage(r, g.caja.x * k, g.caja.y * k, g.caja.w * k, g.caja.h * k); const D = x.getImageData(0, 0, t.width, t.height).data; for (let i = 0; i < M.length; i++) M[i] = D[i * 4 + 3] > 127 ? 1 : 0;
    const pts = {}; for (const q in g.puntos) pts[q] = [(g.caja.x + g.puntos[q][0] * g.caja.w) * k, (g.caja.y + g.puntos[q][1] * g.caja.h) * k];
    E.ed = { ...g, nuevo: false, c, M, man: new Uint8Array(M.length), pts, detalles: g.detalles || [], params: Patron.normal(g.params), estado: 'listo' }; location.hash = 'prenda'; if (location.hash === '#prenda') ver();
  } catch (e) { toast(falla(e)); }
}
async function analizar() {
  const ed = E.ed; ed.estado = 'analizando'; pintaEstado();
  try {
    const r = await preguntar(PIDE_PRENDA(), [ed.c]); if (E.ed !== ed) return;
    if (!r || r.hay_prenda === false) { ed.estado = 'No se reconoce una prenda en la foto. Completa los datos a mano o usa otra foto.'; return vPrenda(); }
    if (r.interior === true) ed.interior = true;
    ed.params = Patron.normal(r.params || {}); for (const k of ['nombre', 'descripcion', 'tela', 'notas']) if (typeof r[k] === 'string') ed[k] = r[k].slice(0, 700);
    ed.colores = Array.isArray(r.colores) ? r.colores.map(String).slice(0, 6) : [];
    const base = Img.puntosPrenda(ed.params), P = {}; let n = 0; for (const k in base) { const v = punto(r.puntos?.[k]); if (v) { P[k] = [v[0] * ed.c.width, v[1] * ed.c.height]; n++; } }
    ed.detalles = Array.isArray(r.detalles) ? r.detalles.map(t => String(t).slice(0, 160)).slice(0, 8) : [];
    ed.pts = n === Object.keys(base).length ? P : null;
    if (ed.pts && !ed.tocado) { const w = ed.c.width, h = ed.c.height, Z = Img.zona(ed.params, P, w, h), S = Img.mascara(ed.c, 16, null); ed.M = !S.falla && Img.coincide(S.M, Z, w, h) ? S.M : await Corte.separar(pixeles(ed.c), w, h, Z, new Uint8Array(w * h)); if (E.ed !== ed) return; ed.caja = Img.limites(ed.M, w, h); }
    ed.estado = 'listo';
  } catch (e) { if (E.ed !== ed) return; ed.estado = falla(e); }
  if (location.hash === '#prenda') vPrenda();
}
function pintaEstado() { const s = $('#e-est'); if (!s || !E.ed) return; const t = E.ed.estado; s.innerHTML = t === 'analizando' ? '<p class="esp">Claude está analizando la prenda. Puede tardar hasta un minuto.</p>' : t === 'listo' ? '' : `<p class="err">${esc(t)}</p><button id="e-re">Analizar de nuevo</button>`; if ($('#e-re')) $('#e-re').onclick = analizar; }
function fondoLiso(c) { // ¿el borde de la foto es de un solo color? Si no, el recorte por color no sirve
  const x = c.getContext('2d'), w = c.width, h = c.height, g = Math.round(w * .03), L = []; for (const a of [[0, 0, w, g], [0, h - g, w, g], [0, 0, g, h], [w - g, 0, g, h]]) { const D = x.getImageData(...a).data; for (let i = 0; i < D.length; i += 148) L.push([D[i], D[i + 1], D[i + 2]]); }
  const m = [0, 1, 2].map(k => L.reduce((t, p) => t + p[k], 0) / L.length); return Math.sqrt(L.reduce((t, p) => t + (p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2 + (p[2] - m[2]) ** 2, 0) / L.length) < 38;
}
const pixeles = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
const ptsBase = ed => Img.puntosEnContorno(ed.params, ed.M, ed.c.width, ed.caja);
function vPrenda() {
  const ed = E.ed; if (!ed) return ir('catalogo');
  app.onclick = null;
  app.innerHTML = `<section><div class="cab"><div><h1>${ed.nuevo ? 'Nueva prenda' : 'Editar prenda'}</h1></div><button id="e-can">Cancelar</button></div><div id="e-est" style="margin-bottom:16px"></div>
  <div class="dos"><div class="pil"><p id="e-ay" role="status"></p><div class="escena cuadri"><div class="lienzo"><canvas id="e-c" aria-label="Prenda recortada"></canvas><svg class="pts" id="e-p"></svg></div></div>
  <div class="fila" role="group" aria-label="Herramienta">${[['lazo', 'Rodear prenda'], ['1', 'Marcar fondo'], ['2', 'Marcar prenda'], ...(SOLO ? [] : [['pts', 'Mover puntos']])].map(([k, n]) => `<button data-h="${k}">${n}</button>`).join('')}<button class="lig" id="e-des">Deshacer</button></div>
  <div class="g2"><label>Tamaño del pincel<input type="range" id="e-pin" min="6" max="70" value="20"></label><label class="chk"><input type="checkbox" id="e-exa">Pincel exacto: cambia solo lo que pinto</label></div>
  <button class="lig" id="e-res" style="justify-self:start">Reiniciar puntos</button></div>
  <form class="pil" id="e-f"><fieldset><legend>Datos de la prenda</legend><label>Nombre<input id="e-nombre" value="${esc(ed.nombre)}" maxlength="80" required></label><label>${SOLO ? 'Descripción' : 'Descripción para la tienda'}<textarea id="e-descripcion" maxlength="700">${esc(ed.descripcion)}</textarea></label><div class="g2">${SOLO ? '' : `<label>Precio<input id="e-precio" type="number" min="0" step="any" inputmode="decimal" value="${esc(ed.precio || '')}"></label>`}<label>Tela<input id="e-tela" value="${esc(ed.tela)}"></label><label>Colores<input id="e-colores" value="${esc(ed.colores.join(', '))}"></label></div><label>Notas de confección<textarea id="e-notas" maxlength="700">${esc(ed.notas)}</textarea></label><label>Detalles visibles, uno por línea<textarea id="e-detalles" rows="6" maxlength="900" placeholder="Azul marino con lunares blancos pequeños&#10;5 botones blancos al frente&#10;Un bolsillo a cada lado">${esc(ed.detalles.join('\n'))}</textarea><small>Se escriben en la lámina para la foto realista.</small></label></fieldset>
  <fieldset><legend>Construcción del molde</legend><div class="g2" id="e-par">${camposParam(ed.params, 'e')}</div></fieldset><div class="papel" id="e-cro"></div><button class="pri">Guardar en el catálogo</button></form></div></section>`;
  pintaEstado(); const c = $('#e-c'), x = c.getContext('2d'), w = c.width = ed.c.width, h = c.height = ed.c.height; let M, her = SOLO ? 'lazo' : 'pts', camino = [], corta = null, haciendo = 0; const pila = [], tz = Img.lienzo(w, h), tx = tz.getContext('2d', { willReadFrequently: true });
  const aplica = () => { M = ed.M; ed.caja = Img.limites(M, w, h); corta = Img.recortar(ed.c, M); pinta(); };
  const pinta = () => { x.clearRect(0, 0, w, h); x.drawImage(corta, 0, 0); if (her !== 'pts') { x.globalAlpha = .3; x.drawImage(ed.c, 0, 0); x.globalAlpha = .75; x.drawImage(tz, 0, 0); x.globalAlpha = 1; } };
  if (!ed.M) { const r = Img.mascara(ed.c, 16, null); ed.M = r.M; if (SOLO && (r.falla || !fondoLiso(ed.c))) ed.M.fill(1); else if (r.falla && ed.estado !== 'analizando') toast('No se pudo separar el fondo. Rodea la prenda con el dedo.', 6000); }
  const pp = () => { ed.pts ||= ptsBase(ed); puntos($('#e-p'), w, h, ed.pts, () => { }); }, cro = () => $('#e-cro').innerHTML = svgCroquis(Patron.trazar(Patron.TALLAS['Mujer M'], ed.params));
  const set = k => { her = k; $$('[data-h]').forEach(b => { b.classList.toggle('pri', b.dataset.h === k); b.setAttribute('aria-pressed', b.dataset.h === k); }); $('#e-p').style.display = k === 'pts' ? '' : 'none'; c.style.touchAction = k === 'pts' ? '' : 'none'; ayuda(); pinta(); };
  const ayuda = () => { const t = $('#e-ay'); if (t) t.textContent = her === 'lazo' ? 'Rodea la prenda con el dedo, por fuera del borde y sin levantarlo. Se borra todo lo demás.' : her === 'pts' ? 'Los puntos marcan costuras de la prenda. Arrástralos si no coinciden.' : her === '1' ? 'Pasa el dedo sobre lo que sobra. Basta un trazo corto en cada zona del fondo.' : 'Pasa el dedo sobre las partes de la prenda que se borraron.'; };
  aplica(); pp(); cro(); set(her);
  $$('[data-h]').forEach(b => b.onclick = () => set(b.dataset.h));
  $('#e-res').onclick = () => { ed.pts = null; pp(); };
  $('#e-des').onclick = () => { const v = pila.pop(); if (!v) return toast('No hay trazos que deshacer.'); haciendo++; Object.assign(ed, v); aplica(); };
  let on = null, raf = 0; const trazo = e => { const b = c.getBoundingClientRect(), k = w / b.width, X = (e.clientX - b.left) * k, Y = (e.clientY - b.top) * k; tx.strokeStyle = her === '2' ? '#2438c9' : '#e0193f'; tx.lineCap = 'round'; tx.lineWidth = (her === 'lazo' ? 4 : +$('#e-pin').value) * k; if (her === 'lazo') { tx.strokeStyle = '#2438c9'; if (on === true) camino = []; camino.push([X, Y]); } tx.beginPath(); tx.moveTo(...(on === true ? [X, Y] : on)); tx.lineTo(X + .01, Y); tx.stroke(); on = [X, Y]; raf ||= requestAnimationFrame(() => { raf = 0; pinta(); }); };
  const suelta = async () => { // el trazo enseña qué es prenda y qué es fondo, o pinta exacto
    const lazo = her === 'lazo'; if (lazo) { tx.clearRect(0, 0, w, h); if (camino.length < 8) { toast('Rodea la prenda completa sin levantar el dedo.'); return pinta(); } tx.fillStyle = '#000'; tx.beginPath(); camino.forEach((p, i) => tx[i ? 'lineTo' : 'moveTo'](...p)); tx.closePath(); tx.fill(); }
    const D = tx.getImageData(0, 0, w, h).data, v = +her; if (lazo) { let a = 0; for (let i = 3; i < D.length; i += 4) a += D[i] > 127; if (a < w * h * .02) { tx.clearRect(0, 0, w, h); toast('Rodea la prenda completa sin levantar el dedo.'); return pinta(); } }
    pila.push({ M: ed.M, man: ed.man }); if (pila.length > 8) pila.shift(); ed.man = ed.man.slice(); ed.M = ed.M.slice(); ed.tocado = true; if (lazo) ed.nuevoCorte = ed.lazo = true;
    if (lazo) for (let i = 0; i < ed.man.length; i++) { const d = D[i * 4 + 3] > 127; ed.man[i] = d ? 0 : 1; ed.M[i] = d ? 1 : 0; } else for (let i = 0; i < ed.man.length; i++) if (D[i * 4 + 3] > 127) { ed.man[i] = v; ed.M[i] = v - 1; } tx.clearRect(0, 0, w, h); aplica(); if (!lazo && $('#e-exa').checked) return;
    const n = ++haciendo; $('#e-ay').textContent = 'Buscando el borde de la prenda'; await new Promise(r => setTimeout(r, 30));
    try { const m = await Corte.separar(pixeles(ed.c), w, h, ed.M, ed.man, ed.lazo); if (n !== haciendo || E.ed !== ed || !c.isConnected) return; ed.M = m; aplica(); if (ed.nuevoCorte) { ed.nuevoCorte = false; if (SOLO || !ed.pts) { ed.pts = null; pp(); set(her); } } } catch (err) { toast(falla(err)); } ayuda();
  };
  c.onpointerdown = e => { if (her === 'pts') return; on = true; c.setPointerCapture(e.pointerId); trazo(e); }; c.onpointermove = e => on && trazo(e); c.onpointerup = c.onpointercancel = () => { if (on) { on = null; suelta(); } };
  $('#e-can').onclick = () => { haciendo++; E.ed = null; ir('catalogo'); };
  const f = $('#e-f');
  f.oninput = e => { const k = e.target.id.slice(2); if (['nombre', 'descripcion', 'tela', 'notas', 'precio'].includes(k)) ed[k] = e.target.value; if (k === 'detalles') ed.detalles = e.target.value.split('\n').map(s => s.trim()).filter(Boolean); if (k === 'colores') ed.colores = e.target.value.split(',').map(s => s.trim()).filter(Boolean); };
  $('#e-par').onchange = e => { const a = Object.keys(Img.puntosPrenda(ed.params)).join(), t = e.target.id; ed.params = e.target.dataset.p === 'tipo' ? Patron.normal({ tipo: e.target.value }) : Patron.normal(leerP(f)); $('#e-par').innerHTML = camposParam(ed.params, 'e'); document.getElementById(t)?.focus(); if (Object.keys(Img.puntosPrenda(ed.params)).join() !== a) { const v = ed.pts; ed.pts = ptsBase(ed); for (const k in ed.pts) if (v?.[k] && e.target.dataset.p !== 'tipo') ed.pts[k] = v[k]; pp(); } cro(); };
  f.onsubmit = e => { e.preventDefault(); ocupado($('button.pri:not([data-h])', f), 'Guardando', async () => {
    const b = ed.caja, r = Img.recortar(ed.c, M), q = Img.lienzo(b.w, b.h); q.getContext('2d').drawImage(r, -b.x, -b.y);
    const viejo = [ed.recorte, ed.foto], recorte = await subir(q, 'image/webp', .92), foto = await subir(ed.c, 'image/jpeg', .88), P = {};
    for (const k in ed.pts) P[k] = [n4((ed.pts[k][0] - b.x) / b.w), n4((ed.pts[k][1] - b.y) / b.h)];
    const g = { id: ed.id, nombre: ed.nombre.trim(), descripcion: ed.descripcion, tela: ed.tela, colores: ed.colores, notas: ed.notas, detalles: ed.detalles, precio: Math.max(0, parseFloat(ed.precio) || 0), params: ed.params, puntos: P, caja: b, fw: w, recorte, foto, interior: !!ed.interior, publicada: !!ed.publicada, creada: ed.creada || Date.now() };
    await guardar('prendas', g); if (g.publicada) await publicar(g); await tirar(...viejo); E.ed = null; if (E.pr) E.pr.rec = null; ir('catalogo'); toast('Prenda guardada con su croquis.');
  }); };
}
const n4 = n => Math.round(n * 1e4) / 1e4;

// ---------- Patronaje ----------
function usarPrenda(id) { E.pat.prenda = id; const g = E.prendas.find(x => x.id === id); if (g) E.pat.p = Patron.normal(g.params); }
const selCliente = (id, v) => `<label>Cliente<select id="${id}"><option value="">Sin cliente</option>${E.clientes.map(c => `<option value="${esc(c.id)}"${c.id === v ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>`;
function vPatronaje() {
  const s = E.pat;
  app.innerHTML = `<section><div class="cab"><div><h1>Patronaje</h1><p>Los moldes se recalculan con cada medida que cambies.</p></div></div><div class="dos"><div class="pil"><div class="papel" id="p-cro"></div><div class="datos" id="p-fin"></div><div class="papel mesa" id="p-mol"></div><div id="p-av"></div></div>
  <div class="pil"><div class="g2"><label>Prenda<select id="p-pre"><option value="">Molde base</option>${E.prendas.map(g => `<option value="${esc(g.id)}"${g.id === s.prenda ? ' selected' : ''}>${esc(g.nombre)}</option>`).join('')}</select></label>${E.editor ? selCliente('p-cli', s.cliente) : ''}</div>
  <fieldset><legend>Imprimir y guardar</legend><label>Papel<select id="p-pap">${Object.entries(PAPEL).map(([k, v]) => `<option value="${k}"${k === s.papel ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label><div class="fila"><button class="pri" id="p-real">Moldes a tamaño real (PDF)</button><button id="p-fic">Ficha con croquis (PDF)</button><button id="p-svg">SVG</button>${E.editor ? '<button id="p-gua">Guardar trabajo</button>' : ''}</div></fieldset>
  <fieldset><legend>Medidas de la persona (cm)</legend><div class="g2">${selTalla('p-tal', s.talla)}</div><div class="g2" id="p-med">${camposMed(s.m, 'p')}</div></fieldset><fieldset><legend>Construcción</legend><div class="g2" id="p-par">${camposParam(s.p, 'q')}</div></fieldset></div></div></section>`;
  let d; const g = () => E.prendas.find(x => x.id === s.prenda), cl = () => E.clientes.find(x => x.id === s.cliente);
  const calc = () => { d = Patron.trazar(s.m, s.p); $('#p-cro').innerHTML = svgCroquis(d); $('#p-mol').innerHTML = svgMoldes(d); $('#p-fin').innerHTML = [...finales(d), ['Tela, 150 cm de ancho', d.tela + ' m']].map(([n, v]) => `<div><b>${v}</b>${n}</div>`).join(''); $('#p-av').innerHTML = `<div class="not"><strong>Antes de cortar</strong><ul>${avisos(d).map(a => `<li>${esc(a)}</li>`).join('')}</ul></div>`; foto(); };
  const tit = () => ({ titulo: g()?.nombre || Patron.TIPOS[s.p.tipo], quien: cl()?.nombre || s.talla || 'Medidas propias', foto: g()?.recorte, notas: g()?.notas });
  const arch = x => `${tit().titulo} - ${tit().quien} - ${x}`;
  calc(); app.onclick = null;
  $('#p-pre').onchange = e => { usarPrenda(e.target.value); vPatronaje(); $('#p-pre').focus(); };
  if ($('#p-cli')) $('#p-cli').onchange = e => { s.cliente = e.target.value; if (cl()) { s.m = Patron.medidasOk(cl().medidas); s.talla = ''; } vPatronaje(); $('#p-cli').focus(); };
  $('#p-tal').onchange = e => { s.talla = e.target.value; if (s.talla) { s.m = { ...Patron.TALLAS[s.talla] }; $('#p-med').innerHTML = camposMed(s.m, 'p'); } calc(); };
  $('#p-med').onchange = () => { s.m = leerM($('#p-med')); s.talla = ''; $('#p-tal').value = ''; $('#p-med').innerHTML = camposMed(s.m, 'p'); calc(); };
  $('#p-par').onchange = e => { const t = e.target.id; s.p = e.target.dataset.p === 'tipo' ? Patron.normal({ tipo: e.target.value }) : Patron.normal(leerP($('#p-par'))); $('#p-par').innerHTML = camposParam(s.p, 'q'); document.getElementById(t)?.focus(); calc(); };
  $('#p-pap').onchange = e => s.papel = e.target.value;
  $('#p-real').onclick = e => ocupado(e.target, 'Preparando PDF', async () => { const r = pdfReal(d, tit(), s.papel); await descargar(arch(PAPEL[s.papel][0].split(',')[0] + ' tamaño real.pdf'), r.blob); toast(`PDF listo: ${r.n} ${r.n === 1 ? 'lámina' : 'hojas'}. Imprime al 100 %.`, 6000); });
  $('#p-fic').onclick = e => ocupado(e.target, 'Preparando PDF', async () => descargar(arch('ficha.pdf'), await pdfFicha(d, tit())));
  $('#p-svg').onclick = e => ocupado(e.target, 'Preparando', async () => { const a = Patron.acomodar(d.piezas, 86), w = n2(a.w + 2), h = n2(a.h + 2); await descargar(arch('moldes.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}cm" height="${h}cm" viewBox="-1 -1 ${w} ${h}">${a.pos.map(o => `<g transform="translate(${n2(o.x)} ${n2(o.y)})">${prims(o.z.prim)}</g>`).join('')}</svg>`); });
  if ($('#p-gua')) $('#p-gua').onclick = e => ocupado(e.target, 'Guardando', async () => { await guardar('trabajos', { id: uid(), titulo: tit().titulo, prenda: s.prenda, cliente: s.cliente, quien: tit().quien, medidas: s.m, params: s.p, imagen: '', fecha: Date.now() }); toast('Trabajo guardado en Clientes.'); });
}

// ---------- Probador ----------
const nuevoPr = () => ({ prenda: E.prendas.find(g => !g.interior)?.id || '', cliente: '', talla: 'Mujer M', m: { ...Patron.TALLAS['Mujer M'] }, c: null, foto: '', pose: null, ropa: null, txt: null, monta: false, ok: false, estado: '', rec: null, delta: {}, aj: { ancho: 1, largo: 1 }, frente: null });
function vProbador() {
  const s = E.pr ||= nuevoPr(), usables = E.prendas.filter(g => !g.interior); app.onclick = null;
  if (!usables.some(g => g.id === s.prenda)) { s.prenda = usables[0]?.id || ''; s.rec = null; }
  if (!usables.length) { app.innerHTML = `<section class="hero"><div><div class="txt"><h1>Probador</h1><p>Primero guarda una prenda en el catálogo. Después podrás ponerla sobre la foto de cuerpo entero de una persona, a su medida.</p><a class="btn pri" href="#catalogo">Ir al catálogo</a></div>${portada()}</div></section>`; return; }
  const G = () => E.prendas.find(g => g.id === s.prenda);
  const pend = !s.c && E.pendiente[0] && usables.some(g => g.id === E.pendiente[0].prenda) ? E.pendiente[0] : null;
  app.innerHTML = `<section><div class="cab"><div><h1>Probador</h1></div></div>${pend ? `<div class="not fila" style="margin-bottom:22px!important"><span style="flex:1 1 220px">Tienes una prueba esperando la foto de Gemini: <strong>${esc(usables.find(g => g.id === pend.prenda).nombre)}</strong>.</span><button class="pri" id="r-con">Continuar</button><button class="lig" id="r-olv">Descartar</button></div>` : ''}<div class="dos"><div class="pil"><div class="escena" id="r-esc"></div><div id="r-est"></div><div id="r-her" class="pil" hidden>
  <fieldset class="real"><legend>Foto realista con Gemini</legend><p>La lámina reúne las dos fotos y las instrucciones. En Gemini solo tienes que subirla.</p>
  ${SOLO ? '<div class="g2"><label class="todo">Ropa que se va a reemplazar<input id="a-fue" maxlength="80" placeholder="polera azul marino"></label><label class="todo">Ropa que se queda igual<input id="a-que" maxlength="80" placeholder="short azul y calcetines"></label></div>' : ''}
  <label>Cómo es la prenda, un detalle por línea<textarea id="a-txt" rows="6" maxlength="900"></textarea></label>
  <ol><li><p>Crea la lámina y descárgala.</p><button class="pri" id="a-lam">Crear lámina</button></li>
  <li><p>Súbela a un chat nuevo de Gemini y envíala. Si pide texto, escribe "Hazlo".</p><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener">Abrir Gemini</a></li>
  <li><p>Descarga la foto que te entregue y cárgala aquí. Se corrige el ancho si salió angosta.</p><button id="a-car">Cargar foto de Gemini</button></li></ol>
  <p class="not">Al subir la lámina, la foto de la persona llega a Google. Hazlo solo si lo autorizó.</p></fieldset>
  <button id="r-pat">Ver patrón a su medida</button>
  <details id="r-mon"${s.monta ? ' open' : ''}${SOLO ? ' hidden' : ''}><summary>Montaje rápido sin IA</summary><div class="pil">
  <div class="fila">${[['pts', 'Ajustar puntos'], ['1', 'Pasar cuerpo adelante'], ['0', 'Volver a cubrir'], ['ver', 'Ver sin puntos']].map(([k, n]) => `<button data-h="${k}">${n}</button>`).join('')}</div>
  <div class="g2"><label>Ancho<input type="range" id="r-anc" min=".8" max="1.35" step=".01" value="${s.aj.ancho}"></label><label>Largo<input type="range" id="r-lar" min=".7" max="1.35" step=".01" value="${s.aj.largo}"></label><label>Pincel<input type="range" id="r-pin" min="6" max="60" value="22"></label></div><p>Con "Pasar cuerpo adelante" pinta sobre manos o cabello para que queden delante de la prenda.</p>
  <div class="fila"><button class="pri" id="r-gua">Guardar prueba y patrón</button><button id="r-des">Descargar imagen</button><button class="lig" id="r-rei">Reiniciar ajuste</button></div></div></details></div></div>
  <div class="pil"><div class="g2"><label>Prenda<select id="r-pre">${usables.map(g => `<option value="${esc(g.id)}"${g.id === s.prenda ? ' selected' : ''}>${esc(g.nombre)}</option>`).join('')}</select></label>${selCliente('r-cli', s.cliente)}</div>
  <fieldset><legend>Foto de la persona</legend><label class="chk"><input type="checkbox" id="r-ok"${s.ok ? ' checked' : ''}>Es mayor de 18 años y autorizó usar su foto</label><div class="fila">${botFoto('id="r-cam"', 'id="r-gal"')}</div><p>${ayudaCam()}De frente, cuerpo entero, una sola persona y brazos algo separados.</p></fieldset>
  <fieldset><legend>Medidas de la persona (cm)</legend><div class="g2">${selTalla('r-tal', s.talla)}</div><div class="g2" id="r-med">${camposMed(s.m, 'r')}</div></fieldset></div></div></section>`;
  let her = 'pts', cv, D, pon;
  const est = () => $('#r-est').innerHTML = s.estado === 'pose' ? '<p class="esp">Claude está ubicando el cuerpo en la foto. Puede tardar hasta un minuto.</p>' : s.estado ? `<p class="err">${esc(s.estado)}</p>${s.c && !s.bloq ? '<button id="r-re">Intentar de nuevo</button>' : ''}` : '';
  const pat = () => Patron.trazar(s.m, G().params);
  const calcD = () => { const C = {}; for (const k in s.pose) C[k] = [s.pose[k][0] * s.c.width, s.pose[k][1] * s.c.height]; const b = Img.destino(C, pat(), s.aj), P = G().puntos; D = {}; for (const k in b) if (P[k]) { const e = s.delta[k] || [0, 0]; D[k] = [b[k][0] + e[0], b[k][1] + e[1]]; } s.base = b; };
  const compone = () => { // foto + prenda deformada + zonas del cuerpo por delante
    const w = s.c.width, h = s.c.height; if (!s.monta) { cv.getContext('2d').drawImage(s.c, 0, 0); return; } const o = Img.lienzo(w, h); Img.vestir(o, s.rec, G().puntos, D);
    if (s.frente) { const x = o.getContext('2d'); x.globalCompositeOperation = 'destination-out'; x.drawImage(s.frente, 0, 0); }
    const x = cv.getContext('2d'); x.clearRect(0, 0, w, h); x.drawImage(s.c, 0, 0); x.save(); x.shadowColor = 'rgba(10,12,40,.38)'; x.shadowBlur = w / 90; x.shadowOffsetY = w / 260; x.drawImage(o, 0, 0); x.restore();
  };
  let raf = 0; const pinta = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (cv?.isConnected && s.rec) compone(); }); };
  const montaPts = () => { const g = $('#r-p'); if (g) pon = puntos(g, s.c.width, s.c.height, D, k => { s.delta[k] = [D[k][0] - s.base[k][0], D[k][1] - s.base[k][1]]; pinta(); }); };
  const set = k => { her = k; $$('[data-h]').forEach(b => { b.classList.toggle('pri', b.dataset.h === k); b.setAttribute('aria-pressed', b.dataset.h === k); }); const g = $('#r-p'); if (g) g.style.display = k === 'pts' && s.monta ? '' : 'none'; if (cv) cv.style.touchAction = k === '1' || k === '0' ? 'none' : ''; };
  const recalc = () => { if (SOLO || !s.pose || !s.rec || !cv) return; calcD(); montaPts(); set(her); pinta(); };
  const escena = async () => {
    est(); const e = $('#r-esc');
    if (!s.c) { e.innerHTML = `<div class="vacio"><svg viewBox="0 0 120 210" width="130" aria-hidden="true"><g fill="none" stroke="#2438c9" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"><circle cx="60" cy="22" r="13"/><path d="M50 41c-16 3-20 8-22 24l-8 42M70 41c16 3 20 8 22 24l8 42M36 62l4 44-3 92M84 62l-4 44 3 92M60 112l-5 86M60 112l5 86"/></g><path d="M8 8v194M4 8h8M4 202h8M5 56h6M5 105h6M5 154h6" stroke="#c4123a" stroke-width="2"/></svg><p>Aquí aparecerá la foto de cuerpo entero</p></div>`; return; }
    e.innerHTML = `<div class="lienzo"><canvas id="r-c" width="${s.c.width}" height="${s.c.height}" aria-label="Persona con la prenda"></canvas><svg class="pts" id="r-p"></svg></div>`; cv = $('#r-c'); cv.getContext('2d').drawImage(s.c, 0, 0);
    if (!s.pose) return;
    const id = s.prenda; if (!s.rec) { try { const r = await Img.deId(G().recorte, 900); if (s.prenda !== id || !cv.isConnected) return; s.rec = r; } catch (x) { toast(falla(x)); return; } }
    $('#r-her').hidden = false; recalc();
    let on = false; const tr = ev => { if (!s.frente) s.frente = Img.lienzo(s.c.width, s.c.height); const b = cv.getBoundingClientRect(), k = s.c.width / b.width, x = s.frente.getContext('2d'), r = +$('#r-pin').value * k / 2, X = (ev.clientX - b.left) * k, Y = (ev.clientY - b.top) * k; x.globalCompositeOperation = her === '1' ? 'source-over' : 'destination-out'; const g = x.createRadialGradient(X, Y, r * .6, X, Y, r); g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); pinta(); };
    cv.onpointerdown = ev => { if (s.monta && (her === '1' || her === '0')) { on = true; cv.setPointerCapture(ev.pointerId); tr(ev); } }; cv.onpointermove = ev => on && tr(ev); cv.onpointerup = cv.onpointercancel = () => on = false;
  };
  const pose = async () => {
    if (SOLO) { s.pose = {}; s.estado = ''; return vProbador(); }
    s.estado = 'pose'; s.bloq = false; est(); const c = s.c;
    try {
      const r = await preguntar(PIDE_POSE, [c]); if (s.c !== c) return; const P = {}, claves = ['cabeza', 'hombroI', 'hombroD', 'codoI', 'codoD', 'munecaI', 'munecaD', 'cinturaI', 'cinturaD', 'caderaI', 'caderaD', 'entrepierna', 'rodillaI', 'rodillaD', 'tobilloI', 'tobilloD', 'pies'];
      for (const k of claves) P[k] = punto(r?.puntos?.[k]);
      const no = t => { s.estado = t; s.bloq = true; s.c = null; };
      if (r?.menor !== false) no('El probador solo se puede usar con personas adultas. La foto se descartó.');
      else if (r?.poca_ropa) no('Usa una foto de la persona vestida. La foto se descartó.');
      else if (!(r?.personas >= 1)) no('No se ve una persona en la foto. Prueba con otra.');
      else if (r.personas > 1) no('Hay más de una persona en la foto. Usa una donde aparezca sola.');
      else if (claves.some(k => !P[k]) || r.cuerpo_entero === false) no('No se ve el cuerpo entero. Aleja la cámara para incluir de la cabeza a los pies.');
      else { if (P.hombroI[0] > P.hombroD[0]) for (const k of claves) if (k.endsWith('I')) { const d = k.slice(0, -1) + 'D'; [P[k], P[d]] = [P[d], P[k]]; } s.pose = P; s.estado = ''; const v = r.ropa || {}; s.ropa = {}; for (const k of ['superior', 'inferior', 'calzado']) s.ropa[k] = typeof v[k] === 'string' ? v[k].slice(0, 60) : ''; }
    } catch (e) { if (s.c !== c) return; s.estado = falla(e); }
    if (location.hash === '#probador') vProbador();
  };
  const toma = async cam => { if (!$('#r-ok').checked) { toast('Confirma primero que la persona es adulta y autorizó la foto.'); $('#r-ok').focus(); return; } const c = await (cam ? camara('Foto de cuerpo entero', 1500) : galeria(1500)).catch(e => toast(falla(e))); if (!c) return; Object.assign(s, { c, foto: '', pose: null, ropa: null, delta: {}, frente: null, estado: '' }); if (location.hash !== '#probador') return; vProbador(); $('#r-gal') && E.pr.lanza(); };
  s.lanza = pose;
  escena(); $('#r-est').onclick = e => { if (e.target.id === 'r-re') pose(); };
  $('#r-ok').onchange = e => s.ok = e.target.checked; if ($('#r-cam')) $('#r-cam').onclick = () => toma(1); $('#r-gal').onclick = () => toma(0);
  $$('[data-h]').forEach(b => b.onclick = () => set(b.dataset.h));
  $('#r-anc').oninput = e => { s.aj.ancho = +e.target.value; recalc(); }; $('#r-lar').oninput = e => { s.aj.largo = +e.target.value; recalc(); };
  $('#r-rei').onclick = () => { s.delta = {}; s.aj = { ancho: 1, largo: 1 }; s.frente = null; $('#r-anc').value = $('#r-lar').value = 1; recalc(); };
  $('#r-pre').onchange = e => { s.prenda = e.target.value; s.rec = null; s.txt = null; s.delta = {}; s.frente = null; ponTxt(); escena(); };
  $('#r-cli').onchange = async e => { s.cliente = e.target.value; const c = E.clientes.find(x => x.id === s.cliente); if (c) { s.m = Patron.medidasOk(c.medidas); s.talla = ''; if (c.foto && c.pose) { try { s.c = await Img.deId(c.foto, 1500); Object.assign(s, { foto: c.foto, pose: c.pose, ropa: c.ropa || null, ok: true, estado: '', delta: {}, frente: null }); } catch (x) { toast('No se pudo abrir la foto guardada de este cliente.'); } } } vProbador(); };
  if (s.auto) { $('#r-cli').value = s.auto; s.auto = ''; $('#r-cli').onchange({ target: $('#r-cli') }); }
  $('#r-tal').onchange = e => { s.talla = e.target.value; if (s.talla) { s.m = { ...Patron.TALLAS[s.talla] }; $('#r-med').innerHTML = camposMed(s.m, 'r'); recalc(); } };
  $('#r-med').onchange = () => { s.m = leerM($('#r-med')); s.talla = ''; $('#r-tal').value = ''; $('#r-med').innerHTML = camposMed(s.m, 'r'); recalc(); };
  const alPat = () => { usarPrenda(s.prenda); const largo = s.aj.largo !== 1 ? Math.round(pat().fin.largo * (s.aj.largo - 1)) : 0; Object.assign(E.pat, { m: { ...s.m }, talla: s.talla, cliente: s.cliente }); if (largo) E.pat.p = Patron.normal({ ...E.pat.p, ajuste: E.pat.p.ajuste + largo }); };
  $('#r-pat').onclick = () => { alPat(); ir('patronaje'); };
  $('#r-des').onclick = e => ocupado(e.target, 'Preparando', async () => { compone(); await descargar(`${G().nombre} - prueba.jpg`, await Img.aBlob(cv, 'image/jpeg', .92)); });
  const guardaPrueba = async (boton, lienzo) => { const nom = E.clientes.find(c => c.id === s.cliente)?.nombre || await pedirNombre(); if (!nom) return; return ocupado(boton, 'Guardando', async () => {
    const imagen = await subir(lienzo, 'image/jpeg', .9); if (!s.foto) s.foto = await subir(s.c, 'image/jpeg', .88);
    const v = E.clientes.find(c => c.id === s.cliente), c = v ? { ...v, medidas: s.m, foto: s.foto, pose: s.pose, ropa: s.ropa } : { id: uid(), nombre: nom, contacto: '', notas: '', medidas: s.m, foto: s.foto, pose: s.pose, ropa: s.ropa, creado: Date.now() }; const vieja = v?.foto;
    await guardar('clientes', c); if (vieja && vieja !== s.foto) await tirar(vieja); await sinPendiente(); s.cliente = c.id; alPat();
    await guardar('trabajos', { id: uid(), titulo: G().nombre, prenda: s.prenda, cliente: c.id, quien: c.nombre, medidas: s.m, params: E.pat.p, imagen, fecha: Date.now() }); E.pat.cliente = c.id; ir('patronaje'); toast('Prueba guardada. Este es el patrón a su medida.', 6000);
  }); };
  $('#r-gua').onclick = e => { compone(); guardaPrueba(e.target, cv); };
  // ---------- Foto realista ----------
  $('#r-mon').ontoggle = e => { s.monta = e.target.open; set(her); pinta(); };
  const ponTxt = () => { s.txt ??= detallesDe(G()).join('\n'); $('#a-txt').value = s.txt; }; ponTxt(); $('#a-txt').oninput = e => s.txt = e.target.value;
  if (SOLO) for (const [k, i] of [['fue', '#a-fue'], ['que', '#a-que']]) { $(i).value = s.ropa?.[k] || ''; $(i).oninput = e => { s.ropa = { ...s.ropa, [k]: e.target.value.trim() }; }; }
  const dejaPendiente = async () => { // por si el teléfono cierra la página mientras se usa Gemini
    if (!E.cap.db || !E.cap.assets) return; if (!s.foto) s.foto = await subir(s.c, 'image/jpeg', .9);
    await sinPendiente(s.foto); await guardar('pendiente', { id: uid(), prenda: s.prenda, cliente: s.cliente, talla: s.talla, m: s.m, foto: s.foto, pose: s.pose, ropa: s.ropa, txt: s.txt, fecha: Date.now() });
  };
  $('#a-lam').onclick = e => ocupado(e.target, 'Creando lámina', async () => {
    const g = G(), p = Patron.normal(g.params), f = Patron.familia(p.tipo), r = s.ropa || {}, todo = p.tipo === 'vestido';
    const fuera = f === 'superior' ? [r.superior, todo && r.inferior] : [r.inferior], queda = f === 'superior' ? [!todo && r.inferior, r.calzado] : [r.superior, r.calzado], une = l => l.filter(Boolean).join(' y ');
    const l = Img.lamina({ persona: s.c, prenda: await Img.deId(g.recorte, 1400), tipo: Patron.TIPOS[p.tipo].toLowerCase(), familia: f, reemplaza: r.fue || une(fuera) || (todo ? 'la ropa que lleva puesta' : f === 'superior' ? 'la prenda superior que lleva puesta' : 'la prenda inferior que lleva puesta'), conserva: r.que || une(queda), detalles: s.txt.split('\n').map(t => t.trim()).filter(Boolean).slice(0, 10) });
    const nombre = `${g.nombre} - lámina para Gemini.jpg`, b = await Img.aBlob(l, 'image/jpeg', .93); dejaPendiente().catch(x => console.error(x));
    abrir('<div><h2>Lámina lista</h2><div class="foto" id="l-ver"></div><p>Súbela a un chat nuevo de Gemini, sin escribir nada.</p><div class="fila"><button class="pri" id="l-env" hidden>Enviar a Gemini</button><button id="l-des">Descargar lámina</button><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener">Abrir Gemini</a><button class="lig" data-x>Cerrar</button></div></div>');
    l.style.maxHeight = '52vh'; $('#l-ver').append(l); const arch = new File([b], 'lamina.jpg', { type: 'image/jpeg' });
    if (SOLO && navigator.canShare?.({ files: [arch] })) { $('#l-env').hidden = false; $('#l-env').onclick = () => navigator.share({ files: [arch] }).catch(x => { if (x.name !== 'AbortError') toast('No se pudo compartir. Descarga la lámina y súbela a Gemini.', 6000); }); } else $('#l-des').classList.add('pri'); $('#l-des').onclick = ev => ocupado(ev.target, 'Descargando', () => descargar(nombre, b));
  });
  $('#a-car').onclick = async () => {
    const f = await elegir($('#archivo')); if (!f) return; const c = await Img.deBlob(f, 2200).catch(x => toast(falla(x))); if (!c || !cv?.isConnected) return;
    const g = Img.registra(s.c, c), ok = g.nota > .6 && g.ancho > .6 && g.ancho < 1.8, k0 = ok ? g.ancho : 1; let k = Math.abs(k0 - 1) < .03 ? 1 : k0;
    abrir(`<div><h2>Foto realista</h2><div class="par"><figure><div id="v-a"></div><figcaption>Original</figcaption></figure><figure><div id="v-b"></div><figcaption>Con la prenda</figcaption></figure></div><p>${!ok ? 'No se pudo comparar con la foto original. Ajusta el ancho a ojo si hace falta.' : k === 1 ? 'Las proporciones coinciden con la foto original.' : `La IA dejó la foto un ${Math.round(Math.abs(1 - 1 / k) * 100)} % más ${k > 1 ? 'angosta' : 'ancha'}. Ya está corregida.`}</p><label>Ancho de la foto<input type="range" id="v-an" min=".6" max="1.8" step=".01" value="${k}"></label><p>Mira si cambiaron la cara, los botones o el estampado. La foto muestra el estilo; la talla la dan las medidas.</p><div class="fila"><button class="pri" id="v-gua">Guardar con su patrón</button><button id="v-des">Descargar</button><button id="v-otra">Elegir otra foto</button><button class="lig" data-x>Cerrar</button></div></div>`);
    const a = Img.lienzo(s.c.width, s.c.height); a.getContext('2d').drawImage(s.c, 0, 0); $('#v-a').append(a); $('#v-b').append(c); const pon = () => { c.style.aspectRatio = `${c.width * k} / ${c.height}`; }; pon();
    $('#v-an').oninput = e => { k = +e.target.value; pon(); }; const lista = () => k === 1 ? c : Img.ensancha(c, k);
    $('#v-gua').onclick = () => { const l = lista(); dlg.close(); guardaPrueba($('#a-car'), l); }; $('#v-otra').onclick = () => { dlg.close(); $('#a-car').click(); };
    $('#v-des').onclick = e => ocupado(e.target, 'Preparando', async () => descargar(`${G().nombre} - foto realista.jpg`, await Img.aBlob(lista(), 'image/jpeg', .93)));
  };
  if (pend) {
    $('#r-con').onclick = e => ocupado(e.target, 'Abriendo', async () => { const c = await Img.deId(pend.foto, 1500); Object.assign(s, { c, foto: pend.foto, pose: pend.pose, ropa: pend.ropa, prenda: pend.prenda, cliente: E.clientes.some(x => x.id === pend.cliente) ? pend.cliente : '', talla: pend.talla, m: Patron.medidasOk(pend.m), txt: pend.txt, ok: true, estado: '', rec: null, delta: {}, frente: null }); vProbador(); });
    $('#r-olv').onclick = e => ocupado(e.target, 'Descartando', async () => { await sinPendiente(); vProbador(); });
  }
}
async function sinPendiente(salvo) { for (const q of [...E.pendiente]) { await borrar('pendiente', q.id); if (q.foto && q.foto !== salvo && q.foto !== E.pr?.foto && !E.clientes.some(c => c.foto === q.foto)) await tirar(q.foto); } }
function detallesDe(g) { // lo que la IA debe reproducir; si la prenda es antigua se arma desde sus datos
  if (g.detalles?.length) return g.detalles;
  const p = Patron.normal(g.params), f = Patron.familia(p.tipo), n = k => Patron.OPC[k][1][p[k]].toLowerCase();
  return [g.colores?.length && `Colores: ${g.colores.join(', ')}`, g.tela && `Tela: ${g.tela}`, f === 'superior' && `Manga: ${n('manga')}. Cuello: ${n('escote')}`, f === 'pantalon' && `Pierna: ${n('pierna')}`, `Largo: ${n('largo')}`, p.botones && `${p.botones} botones al frente`, 'Mismo color, estampado y proporciones de la FOTO 2'].filter(Boolean);
}
const pedirNombre = () => new Promise(ok => { abrir('<form><h2>¿A nombre de quién?</h2><label>Nombre del cliente<input id="d-nom" required maxlength="80" autocomplete="off"></label><div class="fila"><button class="pri">Guardar</button><button type="button" data-x>Cancelar</button></div></form>'); let r = ''; $('form', dlg).onsubmit = e => { e.preventDefault(); r = $('#d-nom').value.trim(); dlg.close(); }; alCerrar(() => ok(r)); });

// ---------- Clientes y trabajos ----------
function abreTrabajo(id) { const t = E.trabajos.find(x => x.id === id); Object.assign(E.pat, { prenda: E.prendas.some(g => g.id === t.prenda) ? t.prenda : '', cliente: E.clientes.some(c => c.id === t.cliente) ? t.cliente : '', talla: '', m: Patron.medidasOk(t.medidas), p: Patron.normal(t.params) }); ir('patronaje'); }
function vClientes() {
  app.innerHTML = `<section><div class="cab"><div><h1>Clientes</h1><p>${SOLO ? 'Las medidas y fotos quedan solo en este teléfono.' : 'Las medidas son privadas. Las fotos también las puede abrir quien invites como editor de esta página.'}</p></div><button class="pri" id="c-nue">Agregar cliente</button></div><div class="lista">${E.clientes.map(c => `<div>${c.foto ? `<img src="${url(c.foto)}" alt="">` : ''}<div class="n"><h3>${esc(c.nombre)}</h3><p>Pecho ${esc(c.medidas.pecho)}, cintura ${esc(c.medidas.cintura)}, cadera ${esc(c.medidas.cadera)}, estatura ${esc(c.medidas.altura)}${c.contacto ? ' · ' + esc(c.contacto) : ''}</p></div><button data-pro="${esc(c.id)}">Probar prenda</button><button data-edi="${esc(c.id)}">Editar</button></div>`).join('') || '<p>Todavía no hay clientes. Agrégalos aquí o desde el probador.</p>'}</div></section>
  <section style="padding-top:0"><div class="cab"><h2>Trabajos guardados</h2></div><div class="rej">${E.trabajos.map(t => `<article class="card"><button class="${t.imagen ? 'foto llena' : 'papel'}" data-tra="${esc(t.id)}" aria-label="Abrir patrón de ${esc(t.titulo)}">${t.imagen ? `<img loading="lazy" src="${url(t.imagen)}" alt="Prueba de ${esc(t.titulo)}">` : svgCroquis(Patron.trazar(t.medidas, t.params))}</button><h3>${esc(t.titulo)}</h3><p>${esc(t.quien)}, ${fecha(t.fecha)}</p><div class="fila"><button data-tra="${esc(t.id)}">Abrir patrón</button><button class="lig pel" data-bt="${esc(t.id)}">Eliminar</button></div></article>`).join('') || '<p>Cada patrón o prueba que guardes aparecerá aquí.</p>'}</div></section>`;
  $('#c-nue').onclick = () => fCliente();
  app.onclick = async e => {
    const b = e.target.closest('button'), d = b?.dataset; if (!d) return;
    if (d.edi) fCliente(E.clientes.find(c => c.id === d.edi));
    if (d.pro) { E.pr = nuevoPr(); E.pr.auto = d.pro; ir('probador'); }
    if (d.tra) abreTrabajo(d.tra);
    if (d.bt && await confirmar('¿Eliminar este trabajo?', 'Eliminar')) { const t = E.trabajos.find(x => x.id === d.bt); ocupado(null, '', async () => { await borrar('trabajos', t.id); await tirar(t.imagen); ver(); }); }
  };
}
function fCliente(c) {
  const m = c?.medidas || Patron.TALLAS['Mujer M'];
  abrir(`<form><h2>${c ? 'Editar cliente' : 'Nuevo cliente'}</h2><label>Nombre<input id="k-nom" required maxlength="80" value="${esc(c?.nombre)}"></label><label>Contacto<input id="k-con" maxlength="120" value="${esc(c?.contacto)}"></label><div class="g2">${selTalla('k-tal', c ? '' : 'Mujer M')}</div><div class="g2" id="k-med">${camposMed(m, 'k')}</div><label>Notas<textarea id="k-not" maxlength="600">${esc(c?.notas)}</textarea></label><div class="fila"><button class="pri" id="k-ok">Guardar</button><button type="button" data-x>Cancelar</button>${c ? '<button type="button" class="lig pel" id="k-del">Eliminar</button>' : ''}</div></form>`);
  $('#k-tal').onchange = e => { if (e.target.value) $('#k-med').innerHTML = camposMed(Patron.TALLAS[e.target.value], 'k'); };
  $('form', dlg).onsubmit = e => { e.preventDefault(); ocupado($('#k-ok'), 'Guardando', async () => { await guardar('clientes', { id: uid(), creado: Date.now(), foto: '', pose: null, ...c, nombre: $('#k-nom').value.trim(), contacto: $('#k-con').value.trim(), notas: $('#k-not').value, medidas: leerM(dlg) }); dlg.close(); ver(); }); };
  if (c) $('#k-del').onclick = async () => { dlg.close(); if (await confirmar(`¿Eliminar a ${c.nombre}, con sus medidas, foto y pruebas?`, 'Eliminar')) ocupado(null, '', async () => { for (const t of E.trabajos.filter(t => t.cliente === c.id)) { await borrar('trabajos', t.id); await tirar(t.imagen); } await borrar('clientes', c.id); await tirar(c.foto); ver(); }); };
}

// ---------- Tienda ----------
function vTienda() {
  const l = E.tienda, c = E.conf;
  app.innerHTML = `<section class="hero"><div style="grid-template-columns:minmax(0,1fr)"><div class="txt"><h1>${esc(c.nombre || 'Vestuario a medida')}</h1><p>${esc(c.lema || 'Prendas confeccionadas con las medidas de cada persona.')}</p>${E.editor ? '<button id="t-conf">Configurar tienda</button>' : ''}</div></div></section>
  <section>${E.editor && !c.whatsapp ? '<p class="not" style="margin-bottom:22px!important">Agrega tu número de WhatsApp en "Configurar tienda" para recibir pedidos.</p>' : ''}<div class="rej">${l.map(g => `<article class="card"><button class="foto" data-t="${esc(g.id)}" aria-label="Ver ${esc(g.nombre)}"><img loading="lazy" src="${url(g.recorte)}" alt="${esc(g.nombre)}"></button><h3>${esc(g.nombre)}</h3>${g.precio ? `<p class="precio">${esc(dinero(g.precio))}</p>` : '<p>Precio a consultar</p>'}<button data-t="${esc(g.id)}">Pedir a medida</button></article>`).join('') || `<p>${E.editor ? 'Todavía no publicas prendas. Abre una en el catálogo y elige "Publicar en la tienda".' : 'Pronto habrá prendas disponibles.'}</p>`}</div></section>`;
  if ($('#t-conf')) $('#t-conf').onclick = fConf;
  app.onclick = e => { const b = e.target.closest('[data-t]'); if (b) pedir(l.find(g => g.id === b.dataset.t)); };
}
function pedir(g) {
  const w = String(E.conf.whatsapp || '').replace(/\D/g, ''), C = [['altura', 'Estatura'], ['pecho', 'Pecho'], ['cintura', 'Cintura'], ['cadera', 'Cadera']];
  abrir(`<div><div class="foto"><img src="${url(g.recorte)}" alt="${esc(g.nombre)}"></div><h2>${esc(g.nombre)}</h2>${g.precio ? `<p style="font-size:22px;font-weight:600">${esc(dinero(g.precio))}</p>` : ''}<p>${esc(g.descripcion)}</p><p>${[g.tela, (g.colores || []).join(', ')].filter(Boolean).map(esc).join(' · ')}</p>
  ${w ? `<fieldset><legend>Tus medidas, si las sabes (cm)</legend><div class="g2">${C.map(([k, n]) => `<label>${n}<input id="o-${k}" type="number" inputmode="decimal" min="40" max="220"></label>`).join('')}</div></fieldset>` : '<p class="not">La tienda aún no tiene un número de contacto.</p>'}<div class="fila">${w ? '<a class="btn pri" id="o-ir" target="_blank" rel="noopener">Pedir por WhatsApp</a>' : ''}<button data-x>Cerrar</button></div>${w ? `<p>También puedes escribir al +${w}.</p>` : ''}</div>`);
  if (!w) return; const arma = () => { const m = C.map(([k, n]) => [n, $('#o-' + k).value]).filter(x => x[1]).map(([n, v]) => `${n}: ${v} cm`); $('#o-ir').href = `https://wa.me/${w}?text=` + encodeURIComponent(`Hola, quiero pedir "${g.nombre}" a medida.` + (m.length ? `\nMis medidas: ${m.join(', ')}.` : '')); };
  arma(); dlg.oninput = arma;
}
function fConf() {
  const c = E.conf, M = { CLP: 'Peso chileno', USD: 'Dólar', EUR: 'Euro', MXN: 'Peso mexicano', COP: 'Peso colombiano', ARS: 'Peso argentino', PEN: 'Sol peruano' };
  abrir(`<form><h2>Configurar tienda</h2><label>Nombre<input id="s-nombre" maxlength="60" value="${esc(c.nombre)}"></label><label>Frase de presentación<input id="s-lema" maxlength="140" value="${esc(c.lema)}"></label><label>WhatsApp, con código de país<input id="s-whatsapp" type="tel" maxlength="24" value="${esc(c.whatsapp)}"><small>Ejemplo: 56 9 5550 1234</small></label><label>Moneda<select id="s-moneda">${opts(M, c.moneda || 'CLP')}</select></label><div class="fila"><button class="pri" id="s-ok">Guardar</button><button type="button" data-x>Cancelar</button></div></form>`);
  $('form', dlg).onsubmit = e => { e.preventDefault(); ocupado($('#s-ok'), 'Guardando', async () => { const n = {}; for (const k of ['nombre', 'lema', 'whatsapp', 'moneda']) n[k] = $('#s-' + k).value.trim(); if (!E.cap.db) throw new Error('Esta vista no puede guardar.'); await E.cap.db.doc('config/tienda').set(n); E.conf = n; dlg.close(); ver(); }); };
}

// ---------- Respaldo (solo en la versión independiente) ----------
function vRespaldo() {
  const u = SOLO.ultimo(); app.onclick = null;
  app.innerHTML = `<section><div class="cab"><div><h1>Respaldo</h1><p>Tus prendas, clientes y fotos están solo en este teléfono. Si borras los datos del navegador o cambias de teléfono, se pierden sin un respaldo.</p></div></div>
  <div class="dos"><div class="pil"><div class="datos"><div><b>${E.prendas.length}</b>Prendas</div><div><b>${E.clientes.length}</b>Clientes</div><div><b>${E.trabajos.length}</b>Trabajos</div></div><p>${u ? 'Último respaldo: ' + fecha(u) : 'Todavía no has hecho un respaldo.'}</p><div class="fila"><button class="pri" id="b-des">Guardar respaldo</button><button id="b-car">Cargar un respaldo</button></div></div>
  <div class="not"><strong>Cómo se usa</strong><ul><li>Guarda el archivo en Google Drive o envíatelo por correo.</li><li>Para pasar todo a otro teléfono, abre allí esta aplicación y carga el archivo.</li><li>Cargarlo agrega lo que falta y no borra lo que ya tienes.</li><li>El archivo incluye fotos y medidas de personas. Compártelo con cuidado.</li></ul></div></div><input type="file" id="b-arc" hidden></section>`;
  $('#b-des').onclick = e => ocupado(e.target, 'Preparando', async () => { const d = new Date(), z = n => String(n).padStart(2, '0'); await descargar(`taller-respaldo-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.json`, await SOLO.exporta()); SOLO.ultimo(Date.now()); vRespaldo(); });
  $('#b-car').onclick = async () => { const f = await elegir($('#b-arc')); if (f) ocupado($('#b-car'), 'Cargando', async () => { const n = await SOLO.importa(f); await cargaTodo(); vRespaldo(); toast(n ? `Se agregaron ${n} elementos.` : 'Ya tenías todo lo que trae ese respaldo.', 6000); }); };
}

// ---------- Navegación e inicio ----------
const VISTAS = { catalogo: ['Catálogo', vCatalogo], prenda: [null, vPrenda], probador: ['Probador', vProbador], patronaje: ['Patronaje', vPatronaje], clientes: ['Clientes', vClientes], tienda: ['Tienda', vTienda] };
if (SOLO) { delete VISTAS.tienda; VISTAS.respaldo = ['Respaldo', vRespaldo]; }
const actual = () => { const h = location.hash.slice(1); return !E.editor ? 'tienda' : VISTAS[h] ? h : 'catalogo'; };
const ir = h => { if (location.hash === '#' + h) ver(); else location.hash = h; };
function ver() {
  if (!E.listo) return; const a = actual(); if (dlg.open) dlg.close(); dlg.oninput = null;
  $('#nav').innerHTML = E.editor ? Object.entries(VISTAS).filter(([, v]) => v[0]).map(([k, v]) => `<a href="#${k}"${k === a || (a === 'prenda' && k === 'catalogo') ? ' aria-current="page"' : ''}>${v[0]}</a>`).join('') : '';
  $('#marca').textContent = E.conf.nombre || 'Taller de vestuario'; VISTAS[a][1](); const n = $('#nav'), t = $('[aria-current]', n); if (t) n.scrollLeft = t.offsetLeft - n.offsetLeft - 40;
}
addEventListener('hashchange', () => { ver(); scrollTo(0, 0); });
const foto = () => { try { window.claude?.hot?.snapshot(() => ({ pat: E.pat })); } catch (e) { /* sin recarga en vivo */ } };
async function cargaTodo(mal) {
  const db = E.cap.db; if (!db) return;
  const lee = async (c, o) => { try { const s = await db.collection(ruta(c)).get(); E[c] = s.docs.map(x => ({ ...x.data(), id: x.id })).sort((a, b) => (b[o] || 0) - (a[o] || 0)); } catch (e) { console.error(e); mal?.(); } };
  await Promise.all([lee('tienda', 'creada'), db.doc('config/tienda').get().then(s => { if (s.exists) E.conf = { ...s.data() }; }).catch(() => { }), ...(E.editor && E.yo ? [lee('prendas', 'creada'), lee('clientes', 'creado'), lee('trabajos', 'fecha'), lee('pendiente', 'fecha')] : [])]);
}
async function inicio(d) {
  if (d?.pat?.m) Object.assign(E.pat, d.pat, { m: Patron.medidasOk(d.pat.m), p: Patron.normal(d.pat.p) });
  const usa = (n, ms = 15000) => window.claude?.use ? Promise.race([window.claude.use(n).catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]) : Promise.resolve(null);
  const tarde = window.claude?.use ? ['sample', 'downloads'].map(n => window.claude.use(n).then(v => E.cap[n] = v).catch(() => { })) : [];
  const [db, user, assets] = await Promise.all([usa('db'), usa('user'), usa('assets')]); Object.assign(E.cap, { db, assets });
  E.yo = user ? await user.id().catch(() => null) : null; E.editor = window.claude?.use ? ((await user?.canEdit().catch(() => false)) ?? false) || !!assets : true;
  let mal = false; await cargaTodo(() => mal = true);
  if (!E.yo) E.cap.db = null;
  const av = $('#aviso'); if (E.editor && (!db || !E.yo)) { av.textContent = 'Vista sin conexión a tus datos: puedes trazar moldes, pero no guardar. Abre la página en claude.ai con tu sesión iniciada.'; av.hidden = false; } else if (mal) { av.textContent = 'No se pudieron cargar todos tus datos. Recarga la página antes de hacer cambios.'; av.hidden = false; }
  E.listo = true; ver(); void tarde;
}
if (window.claude?.hot?.ready) window.claude.hot.ready(inicio); else inicio(window.claude?.hot?.data);
}
