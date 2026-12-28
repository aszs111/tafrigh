/* عامل الخدمة: يجعل «تفريغ» قابلًا للتثبيت ويفتح دون اتصال.
   الشبكة أولًا لملفات التطبيق حتى تصل التحديثات فورًا، والذاكرة احتياط عند انقطاع الاتصال. */
const C='tafrigh-v17';
const SHELL=['./','./index.html','./app.js','./engine/worker.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&!/^tafrigh-engine/.test(k)).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  const own=u.origin===location.origin, font=/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if(!own&&!font)return; /* طلبات Gemini وغيرها لا تمر بالذاكرة */
  if(own&&/\/engine\//.test(u.pathname)&&!/worker\.js$/.test(u.pathname))return; /* ملفات المحرك الكبيرة يحفظها عامله بنفسه */
  if(font){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{const cp=res.clone();caches.open(C).then(c=>c.put(r,cp));return res})));return}
  e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('./index.html'))));
});
