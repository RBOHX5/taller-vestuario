/* Versión independiente: guarda todo en este teléfono (IndexedDB). No envía nada a ningún servidor. */
(function () {
  const YO = 'local', docs = new Map(), fotos = new Map(); let bd;
  const abre = new Promise((ok, no) => { const r = indexedDB.open('taller-vestuario', 1); r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('fotos'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const pide = (almacen, modo, fn) => new Promise((ok, no) => { const t = bd.transaction(almacen, modo), q = fn(t.objectStore(almacen)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error?.name === 'QuotaExceededError' ? new Error('No queda espacio en el teléfono. Elimina algunas prendas o pruebas.') : t.error || new Error('No se pudo guardar en el teléfono.')); });
  const todo = async a => { const [k, v] = await Promise.all([pide(a, 'readonly', s => s.getAllKeys()), pide(a, 'readonly', s => s.getAll())]); return k.map((x, i) => [x, v[i]]); };
  const ponFoto = async (id, b) => { await pide('fotos', 'readwrite', s => s.put(b, id)); fotos.set(id, { b, u: URL.createObjectURL(b) }); };
  const listo = (async () => { bd = await abre; for (const [k, v] of await todo('docs')) docs.set(k, v); for (const [k, b] of await todo('fotos')) fotos.set(k, { b, u: URL.createObjectURL(b) }); })();
  const copia = v => JSON.parse(JSON.stringify(v));
  const db = {
    doc: p => ({ get: async () => ({ exists: docs.has(p), data: () => copia(docs.get(p)) }), set: async d => { await pide('docs', 'readwrite', s => s.put(d, p)); docs.set(p, d); navigator.storage?.persist?.().catch(() => { }); }, delete: async () => { await pide('docs', 'readwrite', s => s.delete(p)); docs.delete(p); } }),
    collection: p => ({ get: async () => ({ docs: [...docs].filter(([k]) => k.startsWith(p + '/')).map(([k, v]) => ({ id: k.slice(p.length + 1), data: () => copia(v) })) }) }),
  };
  const nuevoId = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const caps = {
    db, user: { id: async () => YO, canEdit: async () => true },
    assets: { upload: async b => { const id = nuevoId(); await ponFoto(id, b); return { id }; }, delete: async id => { await pide('fotos', 'readwrite', s => s.delete(id)); const f = fotos.get(id); if (f) URL.revokeObjectURL(f.u); fotos.delete(id); } },
    downloads: { save: async ({ filename, data }) => { const b = data instanceof Blob ? data : new Blob([data], { type: filename.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream' }), a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = filename.normalize('NFD').replace(/[^\x20-\x7e]/g, ''); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); } },
  };
  window.claude = { use: async n => { await listo; return caps[n] ?? null; } };
  const aTexto = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
  const RUTA = /^data\/users\/local\/lists\/(prendas|clientes|trabajos)\/[\w-]+$/;
  window.Local = {
    url: id => fotos.get(id)?.u || '',
    ultimo: t => { try { if (t) localStorage.respaldo = t; return +localStorage.respaldo || 0; } catch (e) { return 0; } },
    exporta: async () => { const o = { app: 'taller-vestuario', version: 1, docs: {}, fotos: {} }; for (const [k, v] of docs) if (RUTA.test(k)) o.docs[k] = v; for (const [k, f] of fotos) o.fotos[k] = await aTexto(f.b); return new Blob([JSON.stringify(o)], { type: 'application/json' }); },
    importa: async f => {
      const malo = () => new Error('Ese archivo no es un respaldo de esta aplicación.'); let o; try { o = JSON.parse(await f.text()); } catch (e) { throw malo(); } if (o?.app !== 'taller-vestuario' || !o.docs || !o.fotos) throw malo();
      let n = 0; for (const [k, v] of Object.entries(o.fotos)) { const m = /^data:(image\/(?:webp|jpeg|png));base64,([\w+/=]+)$/.exec(v); if (!/^[\w-]+$/.test(k) || fotos.has(k) || !m) continue; const s = atob(m[2]), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); await ponFoto(k, new Blob([u], { type: m[1] })); }
      for (const [k, v] of Object.entries(o.docs)) { if (!RUTA.test(k) || docs.has(k) || !v || typeof v !== 'object') continue; await db.doc(k).set(v); n++; } return n;
    },
  };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
  let pedido; addEventListener('beforeinstallprompt', e => { e.preventDefault(); pedido = e; const b = document.getElementById('inst'); b.hidden = false; b.onclick = () => { pedido.prompt(); b.hidden = true; }; });
})();
