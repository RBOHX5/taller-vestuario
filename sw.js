// Guarda la aplicación en el teléfono para abrirla sin internet
const V='taller-777871164f',F=["./", "app.js", "corte.js", "icono-192.png", "icono-512.png", "imagen.js", "index.html", "jost-400.woff2", "jost-500.woff2", "jost-600.woff2", "jspdf.js", "lamina.js", "local.js", "manifest.webmanifest", "patron.js", "style.css"];
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))))});
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('taller-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
