/* SPDX-License-Identifier: GPL-3.0-or-later
   عامل خلفي يشغّل محرك tinyasr داخل المتصفح: صوت 16 كيلوهرتز ← نص. لا يخرج الصوت من الجهاز. */
const CACHE='tafrigh-engine-1',REV='39021c5';
let x=null,model=0,boot=null;
const mem=()=>new Uint8Array(x.memory.buffer);
const str=p=>{if(!p)return'';const m=mem();let e=p;while(m[e])e++;return new TextDecoder().decode(m.slice(p,e))};
const put=b=>{const p=x.tinyasr_alloc(b.length);mem().set(b,p);return p};
/* استدعاء يعيد مؤشرًا، أو يكتب سبب الفشل */
function call(f){const e=x.tinyasr_alloc(512);mem()[e]=0;const p=f(e,512),why=str(e);x.tinyasr_dealloc(e,512);if(!p)throw new Error(why||'تعذّر تشغيل المحرك');return p}

/* الملف من ذاكرة الجهاز، وإلا فمن الشبكة مع بيان التقدم ثم يُحفظ */
async function file(name,onProg){
  const url=new URL(name+'?r='+REV,self.location.href).href;let c=null;
  try{c=await caches.open(CACHE);const m=await c.match(url);if(m)return new Uint8Array(await m.arrayBuffer())}catch(e){}
  let r;try{r=await fetch(url)}catch(e){throw new Error('تعذّر تنزيل محرك الجهاز؛ تحقق من الاتصال')}
  if(!r.ok)throw new Error('تعذّر تنزيل محرك الجهاز ('+r.status+')');
  const total=+r.headers.get('content-length')||0,rd=r.body.getReader(),parts=[];let n=0;
  for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;onProg&&onProg(n,total)}
  const b=new Uint8Array(n);let o=0;for(const p of parts){b.set(p,o);o+=p.length}
  if(c)try{await c.put(url,new Response(b))}catch(e){}
  return b;
}
async function gunzip(b){
  if(b[0]!==0x1f||b[1]!==0x8b)return b;
  if(typeof DecompressionStream==='undefined')throw new Error('هذا المتصفح قديم لا يدعم محرك الجهاز؛ حدّثه');
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
async function start(){
  const prog=(n,t)=>postMessage({type:'progress',n,t});
  const wasm=(async()=>{const b=await file('tinyasr-relaxed.wasm');return WebAssembly.validate(b)?b:file('tinyasr.wasm')})();
  const [w,vad,ar]=await Promise.all([wasm,file('silero_vad.onnx.gz').then(gunzip),file('ar.tzf.gz',prog).then(gunzip)]);
  x=(await WebAssembly.instantiate(w,{env:{now:()=>performance.now()/1000}})).instance.exports;
  const a=put(ar),v=put(vad);
  try{model=call((e,n)=>x.tinyasr_load(a,ar.length,v,vad.length,e,n))}
  finally{x.tinyasr_dealloc(a,ar.length);x.tinyasr_dealloc(v,vad.length)}
}
const ready=()=>boot||(boot=start().catch(e=>{boot=null;throw e}));

function recognize(pcm,lang){
  const lb=new TextEncoder().encode(lang+'\0'),l=put(lb);let f;
  try{f=call((e,n)=>x.tinyasr_file_new(model,l,0,e,n))}finally{x.tinyasr_dealloc(l,lb.length)}
  const words=[],drain=()=>{for(let r;(r=x.tinyasr_file_next(f));)for(const w of JSON.parse(str(r)))words.push(w.text)};
  try{
    for(let i=0;i<pcm.length;i+=80000){
      const c=pcm.subarray(i,i+80000),p=x.tinyasr_alloc(c.length*4);
      new Float32Array(x.memory.buffer,p,c.length).set(c);x.tinyasr_file_push(f,p,c.length);x.tinyasr_dealloc(p,c.length*4);drain();
    }
    x.tinyasr_file_finish(f);drain();
  }finally{x.tinyasr_file_free(f)}
  return words.join(' ').replace(/\s+/g,' ').trim();
}
onmessage=async({data:m})=>{
  try{await ready();postMessage({type:'done',id:m.id,text:m.pcm?recognize(m.pcm,m.lang||'ar'):''})}
  catch(e){postMessage({type:'fail',id:m.id,error:String(e&&e.message||e)})}
};
