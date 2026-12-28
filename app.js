/* تفريغ — النسخة المستقلة: تسجيل وتفريغ بمحرك يختاره المستخدم، ومعالجة بـ Claude أو ChatGPT أو Gemini */
{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast=m=>{const t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('show'),3800)};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};

/* ---------- الإعدادات ---------- */
const DEF={engine:'gemini',ai:'claude',every:10,tash:'full',kGemini:'',kOpenai:'',kClaude:'',srvUrl:'',dia:'ar',
  mGeminiStt:'gemini-3.8-flash',mWhisper:'whisper-1',mClaude:'claude-sonnet-5-5',mGpt:'gpt-4o',mGemini:'gemini-3.8-flash'};
let cfg={...DEF};try{Object.assign(cfg,JSON.parse(localStorage.getItem('tafrigh-cfg'))||{})}catch(e){}
/* ترقية أسماء النماذج القديمة المحفوظة */
['mGeminiStt','mGemini'].forEach(k=>{if(/^gemini-2\.5/.test(cfg[k]||''))cfg[k]=DEF[k]});
const saveCfg=()=>{try{localStorage.setItem('tafrigh-cfg',JSON.stringify(cfg))}catch(e){}};
saveCfg();
const FIELDS=['engine','dia','ai','every','tash','kGemini','kOpenai','kClaude','srvUrl','mGeminiStt','mWhisper','mClaude','mGpt','mGemini'];

/* ---------- التخزين (IndexedDB مع احتياط localStorage) ---------- */
let idb=null;
function openDB(){return new Promise(res=>{try{const r=indexedDB.open('tafrigh',1);r.onupgradeneeded=()=>r.result.createObjectStore('s',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>res(null)}catch(e){res(null)}})}
function tx(mode){return idb.transaction('s',mode).objectStore('s')}
async function loadAll(){
  if(idb)return new Promise(res=>{const q=tx('readonly').getAll();q.onsuccess=()=>res(q.result||[]);q.onerror=()=>res([])});
  try{return JSON.parse(localStorage.getItem('tafrigh-sessions'))||[]}catch(e){return[]}
}
function saveOne(s){s.updated=Date.now();
  if(idb){try{tx('readwrite').put(JSON.parse(JSON.stringify(s)))}catch(e){}}
  else{try{localStorage.setItem('tafrigh-sessions',JSON.stringify(S))}catch(e){toast('امتلأت ذاكرة المتصفح؛ صدّر نسخة احتياطية')}}
}
function delOne(id){if(idb){try{tx('readwrite').delete(id)}catch(e){}}else{try{localStorage.setItem('tafrigh-sessions',JSON.stringify(S))}catch(e){}}}
let saveT=null;function queueSave(){clearTimeout(saveT);saveT=setTimeout(()=>cur&&saveOne(cur),800)}

let S=[],cur=null;

/* ---------- العرض ---------- */
function blank(){return{id:uid(),title:'',kind:'محاضرة',speaker:'',date:today(),raw:'',blocks:[],topics:[],keywords:[],summary:'',refs:[],rels:[],created:Date.now(),updated:Date.now()}}
function newSession(){const s=blank();S.unshift(s);open(s.id);saveOne(s)}
function open(id){cur=S.find(x=>x.id===id)||null;renderAll();showPane(cur&&cur.src);if(cur&&cur.src==='yt'&&cur.yt&&cur.yt.id&&typeof ytPreview==='function'){$('ytUrl').value='https://youtu.be/'+cur.yt.id;ytPreview()}}
/* القائمة: آخر ثلاثة تفريغات ظاهرة، والبقية في قائمة منسدلة؛ وعند البحث تظهر كل النتائج */
let moreOpen=false;
function renderList(){
  const q=$('search').value.trim();
  const arr=S.filter(s=>!q||(s.title+' '+s.topics.join(' ')+' '+s.speaker).includes(q)).sort((a,b)=>(b.updated||b.created||0)-(a.updated||a.created||0));
  const li=s=>`<li><button type="button" data-id="${esc(s.id)}" class="${cur&&cur.id===s.id?'cur':''}">${esc(s.title||'تفريغ بلا عنوان')}<small>${esc(s.kind)} · ${esc(s.speaker||'—')} · ${esc(s.date)}</small></button></li>`;
  if(!arr.length){$('list').innerHTML='<li class="empty" style="padding:10px">'+(q?'لا نتائج':'لا تفريغات بعد')+'</li>';return}
  if(q||arr.length<=3){$('list').innerHTML=arr.map(li).join('');return}
  const top=arr.slice(0,3),rest=arr.slice(3);
  $('list').innerHTML=top.map(li).join('')+`<li><details id="moreList"${moreOpen||rest.some(s=>cur&&cur.id===s.id)?' open':''}><summary style="cursor:pointer;padding:8px 4px;color:var(--mute);font-size:18px">بقية التفريغات (${rest.length})</summary><ul class="list" style="margin-top:6px;max-height:none">${rest.map(li).join('')}</ul></details></li>`;
  $('moreList').addEventListener('toggle',e=>{moreOpen=e.target.open});
}
function renderOut(){
  const o=$('out');
  if(!cur||!cur.blocks.length){o.innerHTML='<div class="empty">اضغط «ابدأ التسجيل» أو ارفع ملفًا صوتيًا أو الصق نصًا؛ يظهر هنا كلام المتكلم بحروفه مشكولًا مرقّمًا، وكل تعليق في الحاشية.</div>';return}
  const notes=[];
  const sups=b=>(b.n||[]).map(n=>{notes.push(n);const i=notes.length;return`<sup><a href="#fn${i}" id="fr${i}">(${i})</a></sup>`}).join('');
  const kj=(tag,cls,b)=>{const sp=sups(b);return`<${tag} class="kj ${cls}" data-src="${esc(b.x)}" data-sup="${esc(sp)}">${esc(b.x)}${sp}</${tag}>`};
  const body=cur.blocks.map(b=>b.t==='h'?`<h3>${esc(b.x)}</h3>`:b.t==='q'?kj('blockquote','q',b):b.t==='pend'?`<p class="pend">${esc(b.x)}</p>`:kj('p','',b)).join('');
  const ham=notes.length?`<div class="hamish"><ol>${notes.map((n,i)=>`<li id="fn${i+1}"><span class="k">${esc(n.k||'تعليق')}</span>${esc(n.x)} <a href="#fr${i+1}" aria-label="رجوع">↩</a></li>`).join('')}</ol></div>`:'';
  o.innerHTML=body+ham;justifyAll(o);
}
function allRels(){const m=new Map();S.forEach(s=>(s.rels||[]).forEach(r=>{const k=[s.id,r.id].sort().join('|');if(S.some(x=>x.id===r.id)&&!m.has(k))m.set(k,{a:s.id,b:r.id,why:r.why,w:r.w||2})}));return[...m.values()]}
function renderSide(){
  const s=cur;
  $('summary').textContent=s&&s.summary?s.summary:'بعد «حلّل واربط» تظهر هنا الموضوعات والمراجع والتفريغات المرتبطة.';
  $('tags').innerHTML=s?s.topics.map(t=>`<li>${esc(t)}</li>`).join(''):'';
  $('refs').innerHTML=s&&s.refs.length?s.refs.map(r=>{const u=/^https:\/\//.test(r.url||'')?esc(r.url):'';const inner=`<span class="src">${esc(r.src)}</span>${esc(r.book)}<small>${esc(r.snip||'')}</small>`;return`<li>${u?`<a href="${u}" target="_blank" rel="noopener">${inner}</a>`:`<a>${inner}</a>`}</li>`}).join(''):'<li style="color:var(--mute);font-size:17px">لا مراجع بعد</li>';
  const rels=allRels().filter(r=>s&&(r.a===s.id||r.b===s.id));
  $('rel').innerHTML=rels.map(r=>{const o=S.find(x=>x.id===(r.a===s.id?r.b:r.a));return o?`<li><button type="button" data-id="${esc(o.id)}">${esc(o.title||'بلا عنوان')}<small>${esc(r.why)}</small></button></li>`:''}).join('');
  drawGraph();
}
function renderMeta(){const s=cur;['title','speaker'].forEach(k=>$(k).value=s?s[k]:'');$('kind').value=s?s.kind:'محاضرة';$('raw').textContent=s?s.raw:''}
function renderAll(){renderList();renderMeta();renderOut();renderSide();typeof renderSum==='function'&&renderSum();typeof renderFus==='function'&&renderFus()}
function drawGraph(){
  const svg=$('graph'),W=svg.clientWidth||300,H=260,n=S.length;
  if(!n){svg.innerHTML='';return}
  const cx=W/2,cy=H/2,R=Math.min(W,H)/2-40,pos={};
  S.forEach((s,i)=>{const a=-Math.PI/2+i*2*Math.PI/n;pos[s.id]=n===1?[cx,cy]:[cx+R*Math.cos(a),cy+R*Math.sin(a)]});
  const lines=allRels().map(r=>{const[a,b]=[pos[r.a],pos[r.b]];return`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#d98e04" stroke-opacity=".7" stroke-width="${1+(+r.w||1)}"/>`}).join('');
  const nodes=S.map(s=>{const[x,y]=pos[s.id],c=cur&&cur.id===s.id;return`<g data-id="${esc(s.id)}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="${c?13:9}" fill="${c?'#d98e04':'#0f3b3a'}" stroke="#fff" stroke-width="2"/><text x="${x}" y="${y+28}" text-anchor="middle" font-size="15" fill="currentColor">${esc((s.title||'بلا عنوان').slice(0,16))}</text></g>`}).join('');
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=lines+nodes;
}
new ResizeObserver(drawGraph).observe($('graph'));

/* ---------- أدوات ---------- */
const b64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(blob)});
/* طلب مع إعادة المحاولة عند ازدحام الخدمة أو تجاوز الحد (429/500/503) */
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function jfetch(url,opt,tries=4){
  for(let i=0;;i++){
    let r,t,j=null;
    try{r=await fetch(url,opt);t=await r.text();try{j=JSON.parse(t)}catch(e){}}
    catch(e){if(i<tries){await sleep(2000*(i+1));continue}throw new Error('تعذّر الاتصال بالخدمة')}
    if(r.ok)return j;
    const m=(j&&(j.error&&(j.error.message||j.error)||j.message))||String(t).slice(0,200);
    if([429,500,502,503].includes(r.status)&&i<tries){
      let wait=0;try{const d=(j.error.details||[]).find(x=>x.retryDelay);if(d)wait=parseFloat(d.retryDelay)*1000}catch(e){}
      if(wait>90000){const h=Math.ceil(wait/3600000);const e=new Error('انتهت حصة النموذج المجانية؛ تتجدد بعد نحو '+(wait>=3600000?h+' ساعة':Math.ceil(wait/60000)+' دقيقة')+'. '+String(typeof m==='string'?m:'').slice(0,160));e.quota=true;throw e}
      wait=Math.max(wait,4000*2**i);setState&&setState('انتظار '+Math.round(wait/1000)+' ث بسبب حدّ الخدمة…');
      await sleep(Math.min(wait,60000));continue;
    }
    throw new Error(r.status+': '+(typeof m==='string'?m:JSON.stringify(m)));
  }
}
/* سجل الأخطاء: يبقى ظاهرًا حتى تراه */
const errs=[];
function logErr(where,msg){const d=new Date();errs.unshift(String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+' — '+where+': '+msg);
  $('errBox').classList.remove('hide');$('errN').textContent=errs.length;$('errList').innerHTML=errs.slice(0,30).map(e=>'<li>'+esc(e)+'</li>').join('');toast(where+': '+msg.slice(0,80))}
/* لا تُفتح الإعدادات وحدها أثناء العمل: يُذكر الخطأ في السجل فقط */
function needKey(k,name){if(!cfg[k])throw new Error('لا يوجد مفتاح '+name+' في الإعدادات');return cfg[k]}
/* نموذج المعالجة: المختار إن كان له مفتاح، وإلا أول نموذج له مفتاح */
const AIKEY={claude:'kClaude',chatgpt:'kOpenai',gemini:'kGemini'};
function pickAI(){if(cfg[AIKEY[cfg.ai]])return cfg.ai;return['gemini','claude','chatgpt'].find(a=>cfg[AIKEY[a]])||cfg.ai}
/* قراءة JSON متسامحة: تقبل نصًا قبله أو بعده، أو أكثر من كائن متتابع (تُدمج فقراتها) */
function parseJSON(t){t=String(t||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'');
  try{return JSON.parse(t)}catch(e){}
  const objs=[];let d=0,st=-1,q=false,esc=false;
  for(let i=0;i<t.length;i++){const c=t[i];if(q){if(esc)esc=false;else if(c==='\\')esc=true;else if(c==='"')q=false;continue}
    if(c==='"')q=true;else if(c==='{'){if(!d)st=i;d++}else if(c==='}'&&d){d--;if(!d){try{objs.push(JSON.parse(t.slice(st,i+1)))}catch(e){}}}}
  if(!objs.length)throw new Error('ردّ النموذج ليس JSON صالحًا');
  if(objs.length===1)return objs[0];
  const o=Object.assign({},objs[0]);o.paras=objs.flatMap(x=>x.paras||[]);return o}

/* ---------- نموذج Gemini احتياطي عند نفاد الحصة ---------- */
const LITE='gemini-3.5-flash-lite',spent=new Set();
const gm=k=>spent.has(cfg[k])?LITE:cfg[k];
async function withLite(k,fn){try{return await fn(gm(k))}catch(e){if(e.quota&&gm(k)!==LITE){spent.add(cfg[k]);logErr('Gemini','نفدت حصة '+cfg[k]+'؛ انتقلت تلقائيًا إلى '+LITE);return await fn(LITE)}throw e}}

/* ---------- محركات التفريغ: صوت ← نص ---------- */
const STT_PROMPT='فرّغ هذا المقطع الصوتي العربي تفريغًا حرفيًا كما نُطق، دون تشكيل ولا تصحيح ولا زيادة ولا حذف ولا تعليق. إن لم يكن فيه كلام فأعد نصًا فارغًا. أعد النص وحده.';
/* محرك الجهاز (tinyasr): يعمل في عامل خلفي، ويُنزَّل نموذجه مرة واحدة ثم يبقى في المتصفح */
let dev=null,devId=0;const devWait=new Map();
function devAsk(msg){
  if(!dev){
    dev=new Worker('engine/worker.js');
    const drop=why=>{dev&&dev.terminate();dev=null;devWait.forEach(w=>w.rej(new Error(why)));devWait.clear()};
    dev.onerror=e=>{e.preventDefault&&e.preventDefault();drop('توقف محرك الجهاز؛ أعد المحاولة')};
    dev.onmessage=({data:m})=>{
      if(m.type==='progress'){const p='يُنزَّل محرك الجهاز: '+(m.t?Math.min(100,Math.round(m.n/m.t*100))+'%':Math.round(m.n/1048576)+' م.ب');$('devState').textContent=p;setState(m.t&&m.n>=m.t?'يُجهَّز محرك الجهاز…':p);return}
      const w=devWait.get(m.id);devWait.delete(m.id);if(!w)return;
      if(m.type==='done'){$('devState').textContent='المحرك جاهز ومحفوظ على جهازك ✓';w.res(m.text)}else{$('devState').textContent=m.error;w.rej(new Error(m.error))}};
  }
  return new Promise((res,rej)=>{const id=++devId;devWait.set(id,{res,rej});dev.postMessage({id,...msg},msg.pcm?[msg.pcm.buffer]:[])});
}
async function transcribe(blob){
  const e=cfg.engine;
  if(e==='device'){const pcm=(await toPCM(blob)).slice();return devAsk({pcm,lang:cfg.dia||'ar'})}
  if(e==='gemini'){
    const key=needKey('kGemini','Gemini');
    if(!/wav|mpeg|mp3|ogg|aac|flac/.test(blob.type)){try{blob=(await fileToChunks(blob,3600))[0]}catch(err){}}
    const b64d=await b64(blob),mt=(blob.type||'audio/webm').split(';')[0];
    return withLite('mGeminiStt',async M=>{const j=await jfetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(M)}:generateContent?key=${encodeURIComponent(key)}`,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({contents:[{parts:[{text:STT_PROMPT},{inline_data:{mime_type:mt,data:b64d}}]}],generationConfig:{temperature:0}})});
    return((j.candidates||[])[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim();});
  }
  const url=e==='server'?cfg.srvUrl:'https://api.openai.com/v1/audio/transcriptions';
  if(!url)throw new Error('لا يوجد عنوان سيرفر في الإعدادات')
  const fd=new FormData();const ext=/mp4|m4a/.test(blob.type)?'m4a':/wav/.test(blob.type)?'wav':/ogg/.test(blob.type)?'ogg':'webm';
  fd.append('file',blob,'chunk.'+ext);fd.append('model',e==='server'?(cfg.mWhisper||'whisper-1'):cfg.mWhisper);fd.append('language','ar');fd.append('response_format','json');
  const h={};if(e==='whisper')h.Authorization='Bearer '+needKey('kOpenai','OpenAI');else if(cfg.kOpenai&&e==='server'&&/openai\.com/.test(url))h.Authorization='Bearer '+cfg.kOpenai;
  const j=await jfetch(url,{method:'POST',headers:h,body:fd});
  return String(j&&j.text||'').trim();
}

/* ---------- نماذج المعالجة ---------- */
async function askAI(prompt){
  const a=pickAI();
  if(a==='claude'){
    const j=await jfetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':needKey('kClaude','Claude'),'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
      body:JSON.stringify({model:cfg.mClaude,max_tokens:8000,messages:[{role:'user',content:prompt}]})});
    return(j.content||[]).map(c=>c.text||'').join('');
  }
  if(a==='chatgpt'){
    const j=await jfetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+needKey('kOpenai','OpenAI')},
      body:JSON.stringify({model:cfg.mGpt,response_format:{type:'json_object'},messages:[{role:'user',content:prompt}]})});
    return j.choices?.[0]?.message?.content||'';
  }
  return withLite('mGemini',async M=>{
  const j=await jfetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(M)}:generateContent?key=${encodeURIComponent(needKey('kGemini','Gemini'))}`,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}})});
  return((j.candidates||[])[0]?.content?.parts||[]).map(p=>p.text||'').join('');});
}
const askJSON=async p=>parseJSON(await askAI(p));

/* ---------- المعالجة: الأصل محفوظ، والتعليقات في الحواشي ---------- */
const norm=s=>String(s).replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/[^ء-يa-zA-Z0-9\s]/g,' ').split(/\s+/).filter(Boolean);
/* المقارنة بمحاذاة الكلمات (أطول تتابع مشترك)، فلا يُفسد دمجُ كلمتين أو تصحيحُ كلمة واحدة المقارنةَ كلها */
function faithful(src,out){
  const a=norm(src),b=norm(out);if(!a.length)return true;if(!b.length)return false;
  const n=a.length,m=b.length;let prev=new Array(m+1).fill(0),curr=new Array(m+1).fill(0);
  for(let i=1;i<=n;i++){for(let j=1;j<=m;j++)curr[j]=a[i-1]===b[j-1]?prev[j-1]+1:Math.max(prev[j],curr[j-1]);[prev,curr]=[curr,prev]}
  const l=prev[m],missing=n-l,added=m-l,tol=Math.max(2,Math.ceil(n*0.06));
  return missing<=tol&&added<=tol;
}
/* الدمج الأمين: كلمات المتكلم هي الأصل دائمًا.
   كل كلمة طابقها النموذج تؤخذ بتشكيله وترقيمه، وكل كلمة غيّرها أو حذفها تبقى كما سُمعت،
   وما زاده النموذج يُسقط، وما استبدله يُذكر في الحاشية. فلا يُرَدّ مقطع كامل بعد اليوم. */
function mergeKeep(raw,paras){
  const rw=raw.split(/\s+/).filter(Boolean),rk=rw.map(w=>norm(w).join(''));
  const mt=[];paras.forEach((p,pi)=>String(p.text).split(/\s+/).filter(Boolean).forEach(w=>{const k=norm(w).join('');if(k)mt.push({w,k,pi});else if(mt.length)mt[mt.length-1].w+=' '+w}));
  const n=rw.length,m=mt.length;
  const L=Array.from({length:n+1},()=>new Uint16Array(m+1));
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=rk[i]&&rk[i]===mt[j].k?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  const out=paras.map(p=>({t:p.type==='q'?'q':'p',w:[],n:(p.notes||[]).filter(x=>x&&x.x).map(x=>({k:String(x.k||'تعليق'),x:String(x.x)}))}));
  if(!out.length)out.push({t:'p',w:[],n:[]});
  let i=0,j=0,pi=0,kept=[],added=[];const sub=[];
  const flush=()=>{if(kept.length&&added.length)sub.push({pi,a:kept.join(' '),b:added.join(' ')});kept=[];added=[]};
  while(i<n||j<m){
    if(i<n&&j<m&&rk[i]&&rk[i]===mt[j].k){flush();pi=mt[j].pi;out[pi].w.push(mt[j].w);i++;j++}
    else if(j<m&&(i>=n||L[i][j+1]>=L[i+1][j])){added.push(mt[j].w.replace(/[^\u0600-\u06FF\w]/g,''));j++}
    else{out[pi].w.push(rw[i]);kept.push(rw[i]);i++}
  }
  flush();
  sub.forEach(x=>{if(x.b&&x.b!==x.a)out[x.pi].n.unshift({k:'سماع',x:'كما سُمع: «'+x.a+'»، ولعل الصواب: «'+x.b+'»'})});
  const res=out.filter(o=>o.w.length).map(o=>({t:o.t,x:o.w.join(' '),n:o.n}));
  return res.length?res:[{t:'p',x:raw,n:[]}];
}
const tashText=()=>cfg.tash==='full'?'شكّل النص تشكيلًا كاملًا صحيحًا':cfg.tash==='light'?'شكّل ما يُشكل فقط من الكلمات':'لا تشكّل النص';
let queue=Promise.resolve(),noAiTold=false;
function processChunk(text,s=cur){
  if(!s||!text.trim())return;
  /* محرك الجهاز يعمل بلا أي مفتاح: يُحفظ النص كما سُمع دون تشكيل ولا حواشٍ */
  if(cfg.engine==='device'&&!cfg[AIKEY[pickAI()]]){
    queue=queue.then(()=>{s.blocks.push({t:'p',x:text.trim(),n:[]});if(cur===s)renderOut();scrollOut();saveOne(s);
      if(!noAiTold){noAiTold=true;toast('حُفظ النص دون تشكيل؛ أضف مفتاح نموذج معالجة للتشكيل والحواشي')}});return}
  const pb={t:'pend',x:'… جارٍ المعالجة: '+text.slice(0,60)};s.blocks.push(pb);if(cur===s)renderOut();scrollOut();
  queue=queue.then(async()=>{
    const prev=s.blocks.filter(b=>b!==pb&&b.t!=='pend').slice(-2).map(b=>b.x).join('\n');
    const prompt=`أنت مُفرِّغ أمين لكلام المتكلمين في ${s.kind}${s.speaker?' (المتكلم: '+s.speaker+')':''}. يصلك مقطع تفريغ آلي خام.
القاعدة الأولى: كلام المتكلم هو الأصل، يبقى بحروفه وترتيبه كما قاله، لا تزد فيه كلمة ولا تحذف ولا تبدّل ولا تعِد صياغته، ولا تضع فيه عناوين من عندك.
المسموح لك في النص فقط: ${tashText()}، وعلامات الترقيم، وتقسيمه فقرات، ووضع الآية بين ﴿ ﴾ والحديث بين « » دون تغيير لفظ المتكلم ولو أخطأ.
كل ما سوى ذلك يذهب إلى الحواشي (notes) مربوطًا بالفقرة، وأنواعها (k):
- "سماع": كلمة يُرجَّح أن الآلة أخطأت سماعها، اذكر المسموع والمرجّح.
- "عزو": اسم السورة ورقم الآية لآية ذكرها، أو بيان أن المتكلم قرأها بلفظ يخالف المصحف واذكر لفظ المصحف.
- "تخريج": من أخرج الحديث أو الأثر إن كنت متيقنًا، وإلا فاكتب "يُراجع تخريجه".
- "بيان": شرح لفظ غريب أو مصطلح.
- "تفريع": مسألة متفرعة أو فائدة يتصل بها الكلام.
- "مناقشة": ملحوظة علمية أو قول آخر في المسألة.
لا تكتب حاشية إلا لفائدة حقيقية، والحواشي مختصرة.
أعد JSON فقط بالشكل: {"paras":[{"type":"p" أو "q" للفقرة التي هي آية أو حديث فقط,"text":"نص المتكلم المشكول","notes":[{"k":"عزو","x":"..."}]}]}
السياق السابق (لا تعده، إنما هو للاستمرار):
${prev||'(بداية التفريغ)'}
المقطع الجديد:
${text}`;
    try{
      let paras=[];
      try{const r=await askJSON(prompt);paras=(r&&r.paras||[]).filter(p=>p&&p.text)}catch(e){logErr('المعالجة','ردّ غير منظم، أُعيد الطلب بصيغة أبسط')}
      if(!paras.length){
        const t2=String(await askAI(`${tashText()}، وضع علامات الترقيم وقسّمه فقرات بسطر فارغ بينها. لا تغيّر أي كلمة ولا تحذف ولا تزد ولا تصحح. أعد النص وحده دون مقدمة ودون JSON:\n\n${text}`)).trim().replace(/^```\w*\s*|```$/g,'');
        paras=t2.split(/\n\s*\n|\n/).map(x=>x.trim()).filter(Boolean).map(x=>({type:'p',text:x,notes:[]}));
      }
      const nb=mergeKeep(text,paras);
      s.blocks.splice(s.blocks.indexOf(pb),1,...nb);
    }catch(e){pb.t='p';pb.x=text;logErr('المعالجة (حُفظ النص خامًا)',e.message)}
    if(cur===s)renderOut();scrollOut();saveOne(s);
  });
}
function scrollOut(){const o=$('out');o.lastElementChild&&o.lastElementChild.scrollIntoView({block:'nearest',behavior:'smooth'})}

/* ---------- التحليل والربط ---------- */
async function analyze(){
  const s=cur;if(!s)return;
  const body=s.blocks.filter(b=>b.t!=='pend').map(b=>b.x).join('\n');
  if(!body.trim()){toast('لا نص للتحليل بعد');return}
  $('anBtn').disabled=true;$('anBtn').textContent='يحلّل…';$('summary').textContent='جارٍ التحليل والربط…';$('summary').scrollIntoView({block:'nearest',behavior:'smooth'});
  try{
    const others=S.filter(x=>x.id!==s.id&&x.topics.length).map(x=>({id:x.id,title:x.title,topics:x.topics,summary:x.summary}));
    const a=await askJSON(`حلّل هذا التفريغ العربي (${s.kind}). أعد JSON فقط بالشكل:
{"title":"عنوان مناسب","summary":"خلاصة في سطرين","topics":["٣ إلى ٧ موضوعات"],"keywords":["٢ إلى ٤ عبارات بحث عربية قصيرة يحتمل ورودها في كتب التراث، بلا تشكيل"],"books":[{"book":"اسم كتاب تراثي يبحث المسألة","author":"مؤلفه","why":"وجه الصلة"}],"rels":[{"id":"معرّف تفريغ آخر","why":"سبب الترابط في جملة","w":1}]}
في books اذكر ٣ إلى ٥ كتب معروفة تتيقن وجودها. في rels اذكر فقط التفريغات الأخرى المرتبطة فعلًا موضوعًا أو مسألةً أو دليلًا (w من 1 إلى 3)، وإلا فاجعلها [].
التفريغات الأخرى: ${JSON.stringify(others).slice(0,12000)}
نص التفريغ:
${body.slice(0,20000)}`);
    if(!s.title&&a.title)s.title=a.title;
    s.summary=a.summary||'';s.topics=a.topics||[];s.keywords=a.keywords||[];
    s.rels=(a.rels||[]).filter(r=>S.some(x=>x.id===r.id&&x.id!==s.id));
    const sug=(a.books||[]).map(b=>({src:'اقتراح',book:b.book+(b.author?' — '+b.author:''),snip:b.why||'',url:''}));
    s.refs=sug;renderAll();saveOne(s);toast('تم التحليل والربط');
    const tr=await turathRefs(s.keywords);if(tr.length){s.refs=tr.concat(sug);if(cur===s)renderSide();saveOne(s)}
  }catch(e){logErr('التحليل',e.message);renderSide()}
  $('anBtn').disabled=false;$('anBtn').textContent='حلّل واربط';
}
/* البحث في تراث عبر واجهته العامة إن سمحت؛ وإلا يبقى الاقتراح وحده */
async function turathRefs(kw){
  const out=[];if(!kw||!kw.length)return out;
  try{
    const ac=new AbortController();const tm=setTimeout(()=>ac.abort(),8000);
    const j=await jfetch('https://api.turath.io/search?q='+encodeURIComponent(kw[0])+'&ver=3',{signal:ac.signal},0);clearTimeout(tm);
    const arr=j.data||j.results||[];
    arr.slice(0,5).forEach(h=>{let m=h.meta;if(typeof m==='string'){try{m=JSON.parse(m)}catch(e){m={}}}m=m||{};
      out.push({src:'تراث',book:(m.book_name||'')+(m.author_name?' — '+m.author_name:''),snip:String(h.snip||h.text||'').replace(/<[^>]+>/g,'').slice(0,110),url:h.book_id?`https://app.turath.io/book/${h.book_id}?page=${m.page_id||''}`:''})});
  }catch(e){}
  return out;
}

/* ---------- التسجيل: مقاطع مستقلة كل N ثانية ---------- */
let stream=null,mr=null,rec=false,secs=0,tick=null,segT=null;
function pickMime(){for(const m of['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg'])if(window.MediaRecorder&&MediaRecorder.isTypeSupported(m))return m;return''}
function fmt(n){return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
let sttQ=Promise.resolve(),inflight=0,failed=[],note='';
/* تُجمع نصوص المقاطع وتُرسل للمعالجة دفعةً (نحو 30 ثانية من الكلام) لتقليل عدد الطلبات */
let ptxt='',pT=null;
function queueText(t,s){ptxt+=(ptxt?' ':'')+t;clearTimeout(pT);if(ptxt.length>=350)flushText(s);else pT=setTimeout(()=>flushText(s),rec?30000:1500)}
function flushText(s){clearTimeout(pT);const t=ptxt.trim();ptxt='';if(t)processChunk(t,s)}
function sendAudio(blob,s){
  if(!blob||blob.size<2000)return;
  inflight++;setState();
  sttQ=sttQ.then(async()=>{
    try{const t=await transcribe(blob);if(t){s.raw+=(s.raw?' ':'')+t;if(cur===s){$('raw').textContent=s.raw;$('raw').scrollTop=1e9}queueText(t,s)}}
    catch(e){failed.push({blob,s});logErr('التفريغ',e.message)}
    inflight--;setState();updRetry();
    if(!rec&&!inflight)flushText(s);
  });
}
function updRetry(){$('retryBtn').classList.toggle('hide',!failed.length);$('retryBtn').textContent='أعد تفريغ المقاطع الفاشلة ('+failed.length+')'}
function setState(msg){note=typeof msg==='string'?msg:'';$('rawState').textContent=note||(rec?`يسجّل — ${cfg.engine==='device'?'يُفرَّغ على جهازك':'يُرسل'} كل ${cfg.every} ثوانٍ${inflight?(cfg.engine==='device'?' · في الانتظار: ':' · في الطريق: ')+inflight:''}`:(inflight?'يُفرّغ المقاطع الباقية: '+inflight:'متوقف'))}
function startSegment(s){
  const mime=pickMime();const chunks=[];
  mr=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);
  mr.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  mr.onstop=()=>{sendAudio(new Blob(chunks,{type:mr&&mr.mimeType||mime||'audio/webm'}),s);if(rec)startSegment(s)};
  mr.start();
}
/* محرك الجهاز: يُقطع المقطع عند أول سكتة بعد مدته، وبحد أقصى 8 ثوانٍ زيادة */
let pauseCtx=null;
function cutAtPause(){
  let an=null;const buf=new Float32Array(2048);
  try{pauseCtx=new (window.AudioContext||window.webkitAudioContext)();an=pauseCtx.createAnalyser();an.fftSize=2048;pauseCtx.createMediaStreamSource(stream).connect(an)}catch(e){an=null}
  let t0=Date.now(),loud=0,quiet=0;
  segT=setInterval(()=>{
    if(an){an.getFloatTimeDomainData(buf);let e=0;for(const v of buf)e+=v*v;e=Math.sqrt(e/buf.length);loud=Math.max(e,loud*.995);quiet=e<loud*.12?quiet+1:0}
    const over=Date.now()-t0-cfg.every*1000;
    if(over>=0&&(!an||quiet>=(over<5000?6:3)||over>=8000)&&mr&&mr.state==='recording'){t0=Date.now();quiet=0;mr.stop()}
  },50);
}
async function startRec(tab){
  if(!navigator.mediaDevices||!window.MediaRecorder){toast('المتصفح لا يدعم التسجيل');return}
  if(cfg.engine==='gemini'&&!cfg.kGemini||cfg.engine==='whisper'&&!cfg.kOpenai||cfg.engine==='server'&&!cfg.srvUrl){toast('أكمل إعداد محرك التفريغ أولًا');$('setBtn').click();return}
  if(tab){
    /* صوت تبويب أو الشاشة (على الحاسب): يُختار التبويب ويُفعَّل «مشاركة الصوت» */
    try{const d=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});const a=d.getAudioTracks();
      if(!a.length){d.getTracks().forEach(t=>t.stop());toast('لم يُشارَك الصوت؛ فعّل «مشاركة صوت التبويب» عند الاختيار');return}
      d.getVideoTracks().forEach(t=>t.stop());stream=new MediaStream(a);a[0].addEventListener('ended',()=>{if(rec)stopRec()})}
    catch(e){toast('أُلغي اختيار التبويب');return}
  }else{
  try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})}catch(e){toast('لم يُؤذن باستخدام الميكروفون');return}
  }
  if(!cur)newSession();
  if(cfg.engine==='device')devAsk({}).then(()=>setState()).catch(()=>{});
  const s=cur;rec=true;secs=0;
  $('recBtn').classList.add('on');$('recLbl').textContent='إيقاف';
  tick=setInterval(()=>{secs++;$('timer').textContent=fmt(secs);$('fTimer').textContent=fmt(secs)},1000);$('fbar').classList.remove('hide');$('fTimer').textContent='00:00';
  startSegment(s);
  if(cfg.engine==='device')cutAtPause();
  else segT=setInterval(()=>{if(mr&&mr.state==='recording')mr.stop()},cfg.every*1000);
  setState();
}
function stopRec(){
  rec=false;clearInterval(tick);clearInterval(segT);if(pauseCtx){pauseCtx.close().catch(()=>{});pauseCtx=null}
  if(mr&&mr.state==='recording')mr.stop();
  setTimeout(()=>{stream&&stream.getTracks().forEach(t=>t.stop());stream=null},300);
  $('recBtn').classList.remove('on');$('recLbl').textContent='ابدأ التسجيل';$('fbar').classList.add('hide');setState();queueSave();
}
$('retryBtn').addEventListener('click',()=>{const f=failed;failed=[];updRetry();f.forEach(x=>sendAudio(x.blob,x.s))});

/* ---------- تفريغ ملف صوتي: يُقطَّع مقاطع WAV مدة كل منها 45 ثانية ---------- */
function wav(samples,rate){
  const b=new ArrayBuffer(44+samples.length*2),v=new DataView(b);
  const w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  w(0,'RIFF');v.setUint32(4,36+samples.length*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){const x=Math.max(-1,Math.min(1,samples[i]));v.setInt16(44+i*2,x<0?x*0x8000:x*0x7fff,true)}
  return new Blob([b],{type:'audio/wav'});
}
async function toPCM(file){
  const ab=await file.arrayBuffer();
  const ctx=new (window.AudioContext||window.webkitAudioContext)();
  const dec=await ctx.decodeAudioData(ab);ctx.close&&ctx.close();
  const rate=16000,len=Math.ceil(dec.duration*rate);
  const off=new OfflineAudioContext(1,len,rate);const src=off.createBufferSource();src.buffer=dec;src.connect(off.destination);src.start();
  return(await off.startRendering()).getChannelData(0);
}
/* أهدأ موضع في الثواني الثماني السابقة للحد، حتى لا تُشطر كلمة بين مقطعين */
function quietCut(pcm,end,rate){
  if(end>=pcm.length)return pcm.length;
  const w=Math.round(rate*.3),st=Math.round(rate*.05);let best=end,min=Infinity;
  for(let a=end-8*rate;a+w<=end;a+=st){let e=0;for(let k=a;k<a+w;k+=4)e+=pcm[k]*pcm[k];if(e<=min){min=e;best=a+(w>>1)}}
  return best;
}
async function fileToChunks(file,segSec=45){
  const rate=16000,pcm=await toPCM(file);
  const seg=segSec*rate,out=[];
  for(let i=0;i<pcm.length;){const j=cfg.engine==='device'?quietCut(pcm,i+seg,rate):i+seg;out.push(wav(pcm.subarray(i,j),rate));i=j}
  return out;
}

/* ---------- تفريغ مقطع يوتيوب برابطه (عبر Gemini، للمقاطع العامة فقط) ---------- */
const ytId=u=>{const m=String(u).match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/live\/|\/embed\/|\/v\/)([\w-]{11})(?![\w-])/);return m&&m[1]};
async function ytPart(url,a,b){return withLite('mGeminiStt',M=>ytPart1(url,a,b,M))}
async function ytPart1(url,a,b,M){
  const key=needKey('kGemini','Gemini');const clip=a>0||isFinite(b);
  const prompt=`فرّغ الكلام المنطوق في ${clip?`هذا الجزء من المقطع (من ${fmtT(a)} إلى ${isFinite(b)?fmtT(b):'النهاية'})`:'هذا المقطع كاملًا'} تفريغًا حرفيًا كما نُطق، دون تشكيل ولا تصحيح ولا زيادة ولا حذف ولا تعليق ولا وصف للمشاهد، ولا تكرر كلامًا لم يكرره المتكلم.
- اكتب في أول سطر مدة المقطع كله بهذه الصيغة: [[المدة 00:00:00]]
- وضع قبل كل دقيقتين تقريبًا من الكلام علامة الوقت الذي وصلت إليه في المقطع بهذه الصيغة: [[00:00:00]]
- إن انتهى المقطع داخل هذا الجزء فاكتب [[انتهى]] في آخر الرد، وإن كان الجزء كله بعد نهاية المقطع فأعد [[انتهى]] وحدها.`;
  try{
    const v={type:'video',uri:url};if(clip)v.processing={type:'static',start_offset:Math.round(a),...(isFinite(b)?{end_offset:Math.round(b)}:{})};
    const j=await jfetch('https://generativelanguage.googleapis.com/v1beta/interactions',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
      body:JSON.stringify({model:M,input:[v,{type:'text',text:prompt}]})});
    if(j&&j.output_text)return String(j.output_text).trim();
    const st=(j&&j.steps||[]).filter(x=>x.type==='model_output').pop();
    return((st&&st.content)||[]).map(c=>c.text||'').join('').trim();
  }catch(e){
    if(e.quota||!/^(400|404)/.test(e.message))throw e;
    /* احتياط: الطريقة الأقدم، مع تحديد الجزء فيها أيضًا */
    const part={file_data:{file_uri:url}};if(clip)part.video_metadata={start_offset:Math.round(a)+'s',...(isFinite(b)?{end_offset:Math.round(b)+'s'}:{})};
    const j=await jfetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(M)}:generateContent?key=${encodeURIComponent(key)}`,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({contents:[{parts:[part,{text:prompt}]}],generationConfig:{temperature:0}})});
    return((j.candidates||[])[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim();
  }
}
const fmtT=sec=>{sec=Math.max(0,Math.round(sec));const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),x=sec%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')};
const toSec=t=>{const p=t.split(':').map(Number);return p.reduce((a,v)=>a*60+v,0)};
/* يُستخرج من الرد: المدة، وآخر وقت بلغه، والنص بلا علامات */
function ytParse(t){const d=t.match(/\[\[\s*المدة\s*([\d:]+)\s*\]\]/);const ts=[...t.matchAll(/\[\[\s*(\d{1,2}(?::\d{2}){1,2})\s*\]\]/g)].map(m=>toSec(m[1]));
  return{dur:d?toSec(d[1]):0,last:ts.length?Math.max(...ts):0,end:/\[\[\s*انتهى\s*\]\]/.test(t),text:t.replace(/\[\[[^\]]*\]\]/g,' ').replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').trim()}}
/* كشف التكرار: إن جاء نص مطابق في أكثره لما فُرِّغ قبله فهو تكرار لا كلام جديد */
function repeated(prev,next){const a=new Set(norm(prev.slice(-6000))),b=norm(next);if(b.length<20)return false;let k=0;for(const w of b)if(a.has(w))k++;
  const shingle=x=>{const w=norm(x),o=new Set();for(let i=0;i+4<=w.length;i++)o.add(w.slice(i,i+4).join(' '));return o};
  const A=shingle(prev.slice(-8000)),B=shingle(next);if(!B.size)return false;let c=0;B.forEach(x=>{if(A.has(x))c++});return c/B.size>0.6}
let ytBusy=false,ytStop=false;
/* معاينة المقطع: صورته وعنوانه، ويُكتشف الرابط حال لصقه */
let ytMeta={id:null,title:''};
async function ytPreview(){
  const u=$('ytUrl').value.trim(),id=ytId(u);
  if(!id){$('ytCard').classList.add('hide');ytMeta={id:null,title:''};
    if(u)$('ytHint').textContent=/\/post\/|\/community/.test(u)?'هذا رابط منشور لا رابط مقطع: افتح المقطع نفسه ثم «مشاركة».':'هذا ليس رابط مقطع يوتيوب.';return null}
  $('ytHint').textContent='';if(ytMeta.id===id)return id;
  ytMeta={id,title:''};$('ytCard').classList.remove('hide');$('ytThumb').src='https://i.ytimg.com/vi/'+id+'/mqdefault.jpg';$('ytTitle').textContent='مقطع يوتيوب';
  const done=cur&&cur.yt&&cur.yt.id===id?cur.yt.done:0;$('ytSub').textContent=done?'فُرِّغ منه حتى '+fmtT(done)+' — اضغط لإكمال الباقي':'جاهز للتفريغ';
  $('ytBtn').textContent=done?'أكمل التفريغ':'فرّغ المقطع';
  try{const r=await fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent('https://www.youtube.com/watch?v='+id));if(r.ok){const j=await r.json();if(ytMeta.id===id){ytMeta.title=j.title||'';$('ytTitle').textContent=j.title||'مقطع يوتيوب';if(j.author_name)$('ytSub').textContent=j.author_name+' · '+$('ytSub').textContent}}}catch(e){}
  return id}
$('ytUrl').addEventListener('input',ytPreview);
$('ytPaste').addEventListener('click',async()=>{try{const t=await navigator.clipboard.readText();if(t){$('ytUrl').value=t.trim();ytPreview()}}catch(e){$('ytUrl').focus();toast('اضغط مطولًا في الخانة ثم «لصق»')}});
function ytProgress(a,from,to,txt){$('ytProg').classList.remove('hide');const tot=isFinite(to)?to-from:null;$('ytBar').style.width=tot?Math.min(100,(a-from)/tot*100)+'%':Math.min(95,10+(a-from)/60*3)+'%';$('ytProgT').textContent=txt}
$('ytBtn').addEventListener('click',async()=>{
  if(ytBusy){ytStop=true;$('ytBtn').textContent='يتوقف…';return}
  const id=await ytPreview();
  if(!id){$('ytHint').textContent=$('ytUrl').value.trim()?$('ytHint').textContent:'الصق رابط المقطع أولًا';$('ytUrl').focus();return}
  if(!cfg.kGemini){logErr('يوتيوب','يحتاج مفتاح Gemini في الإعدادات');return}
  if(rec){toast('أوقف التسجيل أولًا');return}
  if(!cur)newSession();const s=cur;const url='https://www.youtube.com/watch?v='+id;
  if(!s.title&&ytMeta.title){s.title=ytMeta.title;renderMeta();renderList()}
  const fromIn=+$('ytFrom').value||0,toIn=+$('ytTo').value||0;
  const resume=!fromIn&&s.yt&&s.yt.id===id&&s.yt.done?s.yt.done:0;
  const from=resume||Math.max(0,fromIn*60),to=toIn*60||Infinity;
  s.yt={id,done:from,dur:(s.yt&&s.yt.id===id&&s.yt.dur)||0};saveOne(s);
  ytBusy=true;ytStop=false;$('ytBtn').textContent='■ إيقاف';
  let finished=false,pos=from,dur=s.yt.dur||0,stuck=0,win=600,resumed=false;
  while(!ytStop&&pos<to){
    const end=Math.min(to,dur?dur:Infinity,pos+win);/* عشر دقائق في الطلب، وتصغر إن جاء التفريغ ناقصًا */
    const msg=`يُفرَّغ من ${fmtT(pos)}${dur?' — المدة '+fmtT(dur):''}`;setState(msg);ytProgress(pos,from,dur?Math.min(to,dur):to,msg+'…');
    let r;try{r=ytParse(await ytPart(url,pos,end))}catch(e){logErr('يوتيوب (من '+fmtT(pos)+')',e.message);break}
    if(r.dur&&!dur){dur=r.dur;s.yt.dur=dur}
    /* فحص الاكتمال: الكلام العربي نحو 100 كلمة في الدقيقة؛ فإن جاء أقل من ثلثها بكثير فالأرجح أن النموذج اختصر أو توقف */
    {const effE=dur?Math.min(end,dur):end,L=effE-pos,w=norm(r.text).length;
     if(!r.end&&!resumed&&isFinite(L)&&L>=120&&w<L/60*30&&win>150){win=Math.max(150,Math.round(win/2));setState('جاء التفريغ ناقصًا؛ يُعاد بجزء أصغر ('+fmtT(win)+')…');continue}}
    if(r.text&&repeated(s.raw||'',r.text)){if(resumed){finished=true;break}/* أُعيد الطلب من آخر علامة فجاء الكلام نفسه: بلغنا النهاية */logErr('يوتيوب','توقّف التفريغ عند '+fmtT(pos)+' لأن Gemini أعاد كلامًا سبق تفريغه؛ ما قبل هذا الموضع سليم');finished='repeat';break}
    if(r.text){s.raw+=(s.raw?' ':'')+r.text;if(cur===s){$('raw').textContent=s.raw;$('raw').scrollTop=1e9}queueText(r.text,s)}
    let next=isFinite(end)?end:(r.last||0);
    const effEnd=dur?Math.min(end,dur):end;
    resumed=false;
    if(r.end&&r.text){finished=true;break}
    if(r.last&&r.last>pos&&isFinite(effEnd)&&r.last<effEnd-180){next=r.last;resumed=true}/* الرد انقطع قبل نهاية الجزء بوضوح: نكمل من آخر وقت بلغه */
    else if(dur&&!isFinite(next))next=dur;
    if(r.end&&!r.text){finished=true;break}
    if(!isFinite(end)&&!r.last){finished=true;break}/* المقطع كله في طلب واحد بلا علامات */
    if(next<=pos){if(++stuck>=2){finished=true;break}next=pos+win}
    pos=next;s.yt.done=pos;saveOne(s);
    if(dur&&pos>=dur-5){finished=true;break}
  }
  if(pos>=to)finished=true;
  flushText(s);ytBusy=false;setState();
  const doneAt=fmtT(s.yt.done);
  if(finished==='repeat'){$('ytProgT').textContent='توقف عند '+fmtT(s.yt.done)+' بسبب تكرار من Gemini؛ ما قبله سليم';$('ytBtn').textContent='فرّغ المقطع'}
  else if(finished){s.yt.done=0;$('ytBar').style.width='100%';$('ytProgT').textContent='اكتمل التفريغ ✓';$('ytBtn').textContent='فرّغ المقطع';$('ytSub').textContent='اكتمل التفريغ';toast('اكتمل تفريغ المقطع')}
  else{$('ytProgT').textContent='توقف عند '+doneAt+'؛ اضغط «أكمل التفريغ» للمتابعة';$('ytBtn').textContent='أكمل التفريغ'}
  saveOne(s);
});
/* استقبال المشاركة من تطبيق يوتيوب (بعد تثبيت التطبيق) */
function handleShare(){
  const q=new URLSearchParams(location.search);let t=[q.get('url'),q.get('text'),q.get('title')].filter(Boolean).join(' ');
  if(!t)return;history.replaceState(null,'',location.pathname);
  /* بعض التطبيقات ترسل الرابط مرمَّزًا مرتين، فيُفك الترميز حتى يستقر */
  for(let i=0;i<3&&/%[0-9A-F]{2}/i.test(t);i++){try{t=decodeURIComponent(t)}catch(e){break}}
  const id=ytId(t)||ytId(t.replace(/\s+/g,''));
  if(!id){logErr('مشاركة','لم أجد رابط مقطع فيما وصل: '+t.slice(0,200));return}
  newSession();cur.src='yt';saveOne(cur);showPane('yt');$('ytUrl').value='https://youtu.be/'+id;ytPreview();
  $('ytBtn').scrollIntoView({block:'center'});toast('وصل الرابط؛ اضغط «فرّغ المقطع»');
}
if(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia&&!/Android|iPhone|iPad/i.test(navigator.userAgent))$('tabBtn').classList.remove('hide');
$('tabBtn').addEventListener('click',()=>{if(!rec)startRec(true)});



/* ---------- الأحداث ---------- */
$('recBtn').addEventListener('click',()=>rec?stopRec():startRec());
$('fStop').addEventListener('click',()=>{if(rec)stopRec()});
/* ---------- المصادر الأربعة ---------- */
function showPane(k){k=k==='pdf'?'file':(k||'rec');document.querySelectorAll('.pane').forEach(p=>p.classList.toggle('on',p.dataset.p===k));document.querySelectorAll('.srcTabs button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.s===k)))}
$('newBtn').addEventListener('click',()=>{if(rec||(typeof ytBusy!=='undefined'&&ytBusy)||pdfBusy){toast('أوقف العمل الجاري أولًا');return}$('newDlg').showModal()});
$('newClose').addEventListener('click',()=>$('newDlg').close());
document.querySelectorAll('.newGrid button').forEach(b=>b.addEventListener('click',()=>{$('newDlg').close();newSession();cur.src=b.dataset.n;saveOne(cur);showPane(cur.src);
  const box=document.querySelector('.pane.on');box&&box.scrollIntoView({block:'center',behavior:'smooth'});
  const f={pdf:'pdfFile',paste:'manual',yt:'ytUrl'}[cur.src];if(f==='manual'||f==='ytUrl')setTimeout(()=>$(f).focus(),300)}));
document.querySelectorAll('.srcTabs button').forEach(b=>b.addEventListener('click',()=>{if(rec)return;showPane(b.dataset.s);if(cur){cur.src=b.dataset.s;queueSave()}}));

/* ---------- التفريغ من PDF: يُقسَّم الملف خمس صفحات خمس صفحات ويُقرأ بـ Gemini ---------- */
let pdfBusy=false,pdfStop=false,pdfF=null;

function loadScript(u){return new Promise((res,rej)=>{const sc=document.createElement('script');sc.src=u;sc.onload=res;sc.onerror=()=>rej(new Error('تعذّر تحميل مكتبة PDF'));document.head.appendChild(sc)})}
async function pdfPart(blob,a,b,mime='application/pdf'){
  const key=needKey('kGemini','Gemini');const data=await b64(blob);
  const prompt=`انقل النص العربي في صفحات هذا الملف نقلًا حرفيًا كما هو بترتيب القراءة، دون تلخيص ولا تصحيح ولا زيادة ولا تعليق. احذف ترويسات الصفحات وتذييلاتها وأرقامها فقط. اجعل بين الفقرات سطرًا فارغًا، وضع الحواشي السفلية إن وجدت في آخر كل صفحة بعد سطر فيه: ـــــ . أعد النص وحده.`;
  return withLite('mGeminiStt',async M=>{const j=await jfetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(M)}:generateContent?key=${encodeURIComponent(key)}`,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({contents:[{parts:[{inline_data:{mime_type:mime,data}},{text:prompt}]}],generationConfig:{temperature:0}})});
    return((j.candidates||[])[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim()});
}

$('list').addEventListener('click',e=>{const b=e.target.closest('button[data-id]');if(b&&!rec)open(b.dataset.id)});
$('rel').addEventListener('click',e=>{const b=e.target.closest('button[data-id]');if(b&&!rec)open(b.dataset.id)});
$('graph').addEventListener('click',e=>{const g=e.target.closest('g[data-id]');if(g&&!rec)open(g.dataset.id)});
$('search').addEventListener('input',renderList);
['title','speaker','kind'].forEach(k=>$(k).addEventListener('input',()=>{if(!cur)newSession();cur[k]=$(k).value;renderList();queueSave()}));
/* تنظيف نص منسوخ من «النص» في يوتيوب: حذف أسطر التوقيت ووصف المدة وعلامات [موسيقى] */
function cleanTranscript(t){
  const D='(?:\\d+\\s*(?:ساعة|ساعات)|ساعتان|ساعة)',M='(?:\\d+\\s*(?:دقيقة|دقائق)|دقيقتان|دقيقة)',S='(?:\\d+\\s*(?:ثانية|ثوانٍ|ثوان)|ثانيتان|ثانية)';
  const lab=new RegExp(`(?:${D}\\s*(?:و\\s*)?)?(?:${M}\\s*(?:و\\s*)?)?${S}|(?:${D}\\s*(?:و\\s*)?)?${M}(?=\\s*(?:و\\s*)?${S})`,'g');
  const yt=(t.match(/\d+\s*(?:ثانية|ثوان)/g)||[]).length>=3;
  t=t.replace(/\[(?:موسيقى|تصفيق|ضحك|Music|Applause|Laughter)\]/gi,' ');
  t=t.split(/\n+/).map(l=>l.trim()).filter(l=>l&&!/^\d{1,2}(:\d{2}){1,2}$/.test(l)).map(l=>l.replace(/^\d{1,2}(:\d{2}){1,2}\s*/,'')).join(yt?' ':'\n');
  if(yt)t=t.replace(lab,' ').replace(/\b(?:Yeah|Uh|Um|Oh)\.?/gi,' ');
  return t.replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').trim();
}
/* تقطيع النص الملصوق: نحو 90 كلمة في المقطع، ويُفضَّل القطع عند نهاية جملة */
function splitWords(t,n=90){const w=t.split(/\s+/).filter(Boolean),out=[];let cur=[];w.forEach(x=>{cur.push(x);if(cur.length>=n&&/[.!؟?،:]$/.test(x)||cur.length>=n+30){out.push(cur.join(' '));cur=[]}});if(cur.length)out.push(cur.join(' '));return out}
$('manBtn').addEventListener('click',()=>{const t=cleanTranscript($('manual').value.trim());if(!t)return;if(!cur)newSession();cur.raw+=(cur.raw?'\n':'')+t;$('raw').textContent=cur.raw;$('manual').value='';
  splitWords(t).forEach(x=>processChunk(x))});
/* تأكيد بضغطتين: يتغير نص الزر نفسه ويبقى جاهزًا 10 ثوانٍ */
const armT={};
function armed(id,label){const b=$(id);if(armT[id]){clearTimeout(armT[id].t);b.textContent=armT[id].old;b.style.background='';b.style.color='';delete armT[id];return true}
  armT[id]={old:b.textContent,t:setTimeout(()=>{b.textContent=armT[id].old;b.style.background='';b.style.color='';delete armT[id]},10000)};
  b.textContent=label;b.style.background='#e8251a';b.style.color='#fff';return false}
/* إعادة معالجة التفريغ كله من نصه الخام */
let reArm=0;
$('reBtn').addEventListener('click',()=>{if(!cur||rec)return;const raw=cleanTranscript(cur.raw||'');if(!raw){toast('لا نص خام لهذا التفريغ');return}
  if(!armed('reBtn','اضغط هنا للتأكيد'))return;
  cur.raw=raw;$('raw').textContent=raw;cur.blocks=[];renderOut();splitWords(raw).forEach(x=>processChunk(x));saveOne(cur)});
$('anBtn').addEventListener('click',analyze);
$('ntBtn').addEventListener('click',e=>{const on=$('out').classList.toggle('nonotes');e.currentTarget.textContent=on?'الحواشي: مخفية':'الحواشي: ظاهرة';e.currentTarget.setAttribute('aria-pressed',String(!on))});
$('cpBtn').addEventListener('click',async()=>{if(!cur)return;const notes=[];const withN=!$('out').classList.contains('nonotes');
  const body=cur.blocks.filter(b=>b.t!=='pend').map(b=>b.t==='h'?'\n'+b.x+'\n':b.x+(withN?(b.n||[]).map(n=>{notes.push(n);return'('+notes.length+')'}).join(''):'')).join('\n');
  const t=(cur.title?cur.title+'\n\n':'')+body+(notes.length?'\n\n__________\n'+notes.map((n,i)=>'('+(i+1)+') '+(n.k?n.k+': ':'')+n.x).join('\n'):'');
  try{await navigator.clipboard.writeText(t);toast('نُسخ التفريغ')}catch(e){toast('تعذّر النسخ')}});
let delArm=0;
$('dlBtn').addEventListener('click',()=>{if(!cur||rec)return;if(!armed('dlBtn','تأكيد الحذف'))return;
  const id=cur.id;S=S.filter(x=>x.id!==id);S.forEach(x=>{const n=(x.rels||[]).length;x.rels=(x.rels||[]).filter(r=>r.id!==id);if(x.rels.length!==n)saveOne(x)});delOne(id);cur=S[0]||null;renderAll();toast('حُذف التفريغ')});
$('setBtn').addEventListener('click',()=>{FIELDS.forEach(f=>{$(f).value=String(cfg[f]??'')});keyHint();$('dlg').showModal()});
function keyHint(){$('devBox').classList.toggle('hide',$('engine').value!=='device');const a=$('ai').value,e=$('engine').value;const m=[];if(e==='device'&&!Object.values(AIKEY).some(k=>$(k).value.trim()))m.push('لا مفتاح لنموذج معالجة؛ سيُحفظ النص دون تشكيل ولا حواشٍ.');else if(!$(AIKEY[a]).value.trim())m.push('نموذج المعالجة المختار ليس له مفتاح؛ سيُستعمل نموذج آخر له مفتاح.');if(e==='gemini'&&!$('kGemini').value.trim()||e==='whisper'&&!$('kOpenai').value.trim()||e==='server'&&!$('srvUrl').value.trim())m.push('محرك التفريغ المختار ينقصه مفتاحه أو عنوانه.');$('keyHint').textContent=m.join(' ')}
$('devGet').addEventListener('click',()=>{$('devState').textContent='يُجهَّز…';devAsk({}).then(()=>setState()).catch(()=>setState())});
['ai','engine','kGemini','kOpenai','kClaude','srvUrl'].forEach(id=>$(id).addEventListener('input',keyHint));
$('dlgClose').addEventListener('click',()=>{FIELDS.forEach(f=>{cfg[f]=$(f).value.trim()});cfg.every=+cfg.every||10;saveCfg();$('dlg').close();toast('حُفظت الإعدادات')});
$('expBtn').addEventListener('click',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'tafrigh',v:1,sessions:S},null,1)],{type:'application/json'}));a.download='tafrigh-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)});
$('impFile').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const d=JSON.parse(await f.text());const arr=d.sessions||[];let n=0;arr.forEach(s=>{if(!s||!s.id)return;const i=S.findIndex(x=>x.id===s.id);if(i<0||(s.updated||0)>(S[i].updated||0)){if(i<0)S.push(s);else S[i]=s;saveOne(s);n++}});
    S.sort((a,b)=>(b.created||0)-(a.created||0));renderAll();toast('استُورد '+n+' تفريغًا')}catch(err){toast('الملف غير صالح')}});


/* ---------- التلخيص ---------- */
function renderSum(){const s=cur;const box=$('sumBox');if(!s||!s.digest){box.classList.add('hide');return}box.classList.remove('hide');$('sumOut').innerHTML=sumHTML(s.digest);justifyAll($('sumOut'))}
function sumHTML(t){let html='',inList=false;String(t).split(/\n+/).map(l=>l.trim()).filter(Boolean).forEach(l=>{
  if(/^#{1,3}\s*/.test(l)){if(inList){html+='</ul>';inList=false}html+='<h3 style="font-size:23px;color:var(--main,#0f3b3a);margin:10px 0 4px">'+esc(l.replace(/^#+\s*/,''))+'</h3>'}
  else if(/^[-•*]\s*/.test(l)){if(!inList){html+='<ul style="margin:0 0 8px;padding-inline-start:22px">';inList=true}{const x=l.replace(/^[-•*]\s*/,'');html+='<li class="kj" data-src="'+esc(x)+'" data-sup="">'+esc(x)+'</li>'}}
  else{if(inList){html+='</ul>';inList=false}html+='<p class="kj" data-src="'+esc(l)+'" data-sup="" style="margin:0 0 8px">'+esc(l)+'</p>'}});if(inList)html+='</ul>';return html}
$('smBtn').addEventListener('click',async()=>{
  const s=cur;if(!s)return;const body=s.blocks.filter(b=>b.t!=='pend').map(b=>b.x).join('\n');
  if(!body.trim()){toast('لا نص لتلخيصه بعد');return}
  $('smBtn').disabled=true;$('smBtn').textContent='يلخّص…';$('sumBox').classList.remove('hide');$('sumOut').textContent='جارٍ التلخيص…';$('sumBox').scrollIntoView({block:'nearest',behavior:'smooth'});
  try{
    const t=await askAI(`لخّص هذا التفريغ العربي (${s.kind}${s.speaker?' للمتكلم '+s.speaker:''}) تلخيصًا علميًا أمينًا، من كلام المتكلم وحده دون إضافة معلومات من خارجه ولا تقييم.
اكتب بالعربية بهذا الشكل، نصًا عاديًا لا JSON:
## الفكرة العامة
سطران أو ثلاثة.
## المسائل والنقاط
- نقطة لكل مسألة أو فكرة بالترتيب الذي ذكره المتكلم.
## الأدلة والشواهد
- الآيات والأحاديث والأقوال التي استدل بها كما ذكرها (احذف هذا القسم إن لم يوجد).
## الخلاصة والترجيح
- ما رجّحه المتكلم أو انتهى إليه.
النص:
${body.slice(0,40000)}`);
    s.digest=String(t).trim().replace(/^```\w*\s*|```$/g,'');renderSum();saveOne(s);toast('تم التلخيص');
  }catch(e){logErr('التلخيص',e.message);renderSum()}
  $('smBtn').disabled=false;$('smBtn').textContent='لخّص';
});
$('smCp').addEventListener('click',async()=>{if(!cur||!cur.digest)return;try{await navigator.clipboard.writeText(cur.digest.replace(/^#+\s*/gm,''));toast('نُسخ الملخص')}catch(e){toast('تعذّر النسخ')}});


/* ---------- التحويل من العامية إلى الفصحى (نسخة مستقلة، والأصل باقٍ كما هو) ---------- */
function renderFus(){const s=cur,box=$('fusBox');if(!s||!s.fusha||!s.fusha.paras||!s.fusha.paras.length){box.classList.add('hide');return}
  box.classList.remove('hide');$('fusInfo').textContent=s.fusha.dialect?'اللهجة: '+s.fusha.dialect:'';
  $('fusOut').innerHTML=s.fusha.paras.map(p=>'<p class="kj" data-src="'+esc(p)+'" data-sup="" style="margin:0 0 10px">'+esc(p)+'</p>').join('');justifyAll($('fusOut'))}
$('fsBtn').addEventListener('click',async()=>{
  const s=cur;if(!s)return;const src=s.blocks.filter(b=>b.t!=='pend'&&b.t!=='h').map(b=>b.x);
  if(!src.length){toast('لا نص لتحويله بعد');return}
  const dia=$('fusDia').value;
  /* دفعات من نحو 1800 حرف حتى لا ينقطع الرد */
  const batches=[];let bt=[],n=0;src.forEach(x=>{if(n+x.length>1800&&bt.length){batches.push(bt);bt=[];n=0}bt.push(x);n+=x.length});if(bt.length)batches.push(bt);
  $('fsBtn').disabled=true;$('fusBox').classList.remove('hide');$('fusOut').textContent='جارٍ التحويل إلى الفصحى…';$('fusBox').scrollIntoView({block:'nearest',behavior:'smooth'});
  const out=[];let detected='';
  try{
    for(let i=0;i<batches.length;i++){
      $('fsBtn').textContent=`يحوّل ${i+1}/${batches.length}…`;
      const r=await askJSON(`حوّل هذا الكلام المنطوق من العامية${dia?' (اللهجة '+dia+')':''} إلى عربية فصيحة سليمة.
- حافظ على المعنى كاملًا وترتيب الأفكار وأسلوب المتكلم وضمائره، دون تلخيص ولا زيادة ولا حذف لأي فكرة أو مثال.
- الألفاظ العامية تُبدَّل بمقابلها الفصيح الأقرب، والتراكيب العامية تُعاد بتركيب فصيح.
- الآيات والأحاديث والأشعار والأقوال المنقولة تبقى بلفظها كما هي.
- ما كان فصيحًا أصلًا يبقى كما هو.
- ${tashText()}، وضع علامات الترقيم.
- فقرة مقابل كل فقرة، بالعدد نفسه.
أعد JSON فقط: {"dialect":"اسم اللهجة التي ظهرت","paras":["...","..."]}
الفقرات:
${batches[i].map((x,k)=>(k+1)+'. '+x).join('\n')}`);
      if(r&&r.dialect&&!detected)detected=String(r.dialect);
      const ps=(r&&r.paras||[]).map(String).map(x=>x.replace(/^\d+\.\s*/,'')).filter(Boolean);
      out.push(...(ps.length?ps:batches[i]));
      s.fusha={dialect:dia||detected,paras:out.slice()};renderFus();
    }
    saveOne(s);toast('تم التحويل إلى الفصحى');
  }catch(e){logErr('الفصحى',e.message);if(out.length){s.fusha={dialect:dia||detected,paras:out};saveOne(s)}renderFus()}
  $('fsBtn').disabled=false;$('fsBtn').textContent='إلى الفصحى';
});
$('fusCp').addEventListener('click',async()=>{const s=cur;if(!s||!s.fusha)return;try{await navigator.clipboard.writeText((s.title?s.title+'\n\n':'')+s.fusha.paras.join('\n\n'));toast('نُسخ النص الفصيح')}catch(e){toast('تعذّر النسخ')}});
$('fusPdf').addEventListener('click',()=>{const s=cur;if(!s||!s.fusha){toast('حوّل النص إلى الفصحى أولًا');return}
  const meta=[s.kind,s.speaker,s.date].filter(Boolean).map(esc).join(' · ');
  $('printArea').innerHTML='<h1>'+esc(s.title||'تفريغ')+'</h1><div class="pm">بالفصحى'+(s.fusha.dialect?' (عن اللهجة '+esc(s.fusha.dialect)+')':'')+' — '+meta+'</div>'+s.fusha.paras.map(p=>'<p>'+esc(p)+'</p>').join('');
  const old=document.title;document.title=(s.title||'تفريغ')+' - بالفصحى';toast('اختر «حفظ بتنسيق PDF» في نافذة الطباعة');
  setTimeout(()=>{try{window.print()}catch(e){toast('تعذّر فتح الطباعة')}document.title=old},400)});

/* ---------- التصدير إلى PDF (بالطباعة: «حفظ بتنسيق PDF») ---------- */
function exportPDF(withNotes){
  const s=cur;if(!s||!s.blocks.some(b=>b.t!=='pend')){toast('لا نص للتصدير بعد');return}
  const notes=[];const sup=b=>withNotes?(b.n||[]).map(n=>{notes.push(n);return'<sup>('+notes.length+')</sup>'}).join(''):'';
  const body=s.blocks.filter(b=>b.t!=='pend').map(b=>b.t==='h'?'<h3>'+esc(b.x)+'</h3>':b.t==='q'?'<blockquote>'+esc(b.x)+sup(b)+'</blockquote>':'<p>'+esc(b.x)+sup(b)+'</p>').join('');
  const meta=[s.kind,s.speaker,s.date].filter(Boolean).map(esc).join(' · ');
  const sum=$('sumPdf').checked&&s.digest?'<div class="sum"><h2 style="margin-top:0">الملخص</h2>'+sumHTML(s.digest).replace(/ style="[^"]*"/g,'')+'</div>':'';
  const hm=withNotes&&notes.length?'<div class="hm"><ol>'+notes.map(n=>'<li><span class="k">['+esc(n.k||'تعليق')+']</span> '+esc(n.x)+'</li>').join('')+'</ol></div>':'';
  $('printArea').innerHTML='<h1>'+esc(s.title||'تفريغ')+'</h1><div class="pm">'+meta+'</div>'+sum+body+hm;
  const old=document.title;document.title=(s.title||'تفريغ')+(withNotes?' - بالحواشي':'');
  toast('اختر «حفظ بتنسيق PDF» في نافذة الطباعة');
  setTimeout(()=>{try{window.print()}catch(e){toast('تعذّر فتح الطباعة')}document.title=old},400);
}
/* PDF للملخص وحده */
$('smPdf').addEventListener('click',()=>{const s=cur;if(!s||!s.digest){toast('لا ملخص بعد؛ اضغط «لخّص» أولًا');return}
  const meta=[s.kind,s.speaker,s.date].filter(Boolean).map(esc).join(' · ');
  $('printArea').innerHTML='<h1>'+esc(s.title||'تفريغ')+'</h1><div class="pm">ملخص — '+meta+'</div>'+sumHTML(s.digest).replace(/ style="[^"]*"/g,'').replace(/<p>/g,'<p style="font-size:15pt">').replace(/<li>/g,'<li style="font-size:15pt;line-height:1.8">');
  const old=document.title;document.title=(s.title||'تفريغ')+' - ملخص';
  toast('اختر «حفظ بتنسيق PDF» في نافذة الطباعة');
  setTimeout(()=>{try{window.print()}catch(e){toast('تعذّر فتح الطباعة')}document.title=old},400)});
$('pdfN').addEventListener('click',()=>exportPDF(true));
$('pdf0').addEventListener('click',()=>exportPDF(false));


/* ---------- الضبط الكامل بالكشيدة وحجم الخط ---------- */
/* يُقسَّم كل فقرة إلى أسطر بقياس عرض الكلمات، ثم يُملأ نقص كل سطر بالتطويل (ـ) بين الحروف المتصلة،
   ويُترك ما بقي للمسافات، فيستوي السطر على حافتيه. النص المحفوظ والمنسوخ يبقى بلا تطويل. */
const VIEW=(()=>{let v={fs:24};try{v=Object.assign(v,JSON.parse(localStorage.getItem('tafrigh-view'))||{})}catch(e){}v.kash=true;return v})();/* الكشيدة مفعّلة دائمًا */
const saveView=()=>{try{localStorage.setItem('tafrigh-view',JSON.stringify(VIEW))}catch(e){}};
const cv=document.createElement('canvas').getContext('2d');
const DUAL='بتثجحخسشصضطظعغفقكلمنهيئـ';
const isMark=c=>/[ؐ-ًؚ-ٰٟۖ-ۭ]/.test(c);
const isAr=c=>/[ء-ي]/.test(c);
function slots(w){ /* مواضع التطويل الممكنة في كلمة: بعد حرف يتصل بما بعده */
  const out=[];const bare=w.replace(/[ً-ٰٟ]/g,'');if(/^[وفب]?(ال)?له$|^[وفب]?الله|^لله/.test(bare))return out;
  for(let i=0;i<w.length;i++){const c=w[i];if(!DUAL.includes(c)||c==='ـ')continue;let j=i+1;while(j<w.length&&isMark(w[j]))j++;
    if(j>=w.length||!isAr(w[j]))continue;if(c==='ل'&&/[اأإآ]/.test(w[j]))continue;if(j===w.length-1&&false)continue;out.push(j)}
  return out}
function fillLine(words,deficit,tw){
  if(deficit<tw||!VIEW.kash)return words.join(' ');
  let n=Math.floor(deficit*0.9/tw);const ws=words.map(w=>({w,s:slots(w),add:[]}));
  const cand=ws.filter(x=>x.s.length);if(!cand.length)return words.join(' ');
  /* جولة بعد جولة: تطويلة لكل كلمة صالحة، في أنسب موضع (الأخير غالبًا) */
  let round=0;while(n>0&&round<10){for(const x of cand){if(n<=0)break;const pos=x.s[(x.s.length-1-round%x.s.length+x.s.length)%x.s.length];x.add.push(pos);n--}round++}
  return ws.map(x=>{if(!x.add.length)return x.w;const cnt={};x.add.forEach(p=>cnt[p]=(cnt[p]||0)+1);let r='';for(let i=0;i<x.w.length;i++){if(cnt[i])r+='ـ'.repeat(cnt[i]);r+=x.w[i]}return r}).join(' ')}
function justify(el){
  const src=el.dataset.src;if(src==null)return;const sup=el.dataset.sup||'';
  const cs=getComputedStyle(el);const W=el.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-2;if(W<80){return}
  cv.font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;const m=t=>cv.measureText(t).width,sp=m(' '),tw=m('ـ');
  const words=src.split(/\s+/).filter(Boolean);const lines=[];let line=[],lw=0;
  for(const w of words){const ww=m(w);if(line.length&&lw+sp+ww>W){lines.push({w:line,lw});line=[w];lw=ww}else{lw+=(line.length?sp:0)+ww;line.push(w)}}
  if(line.length)lines.push({w:line,lw,last:true});
  el.innerHTML=lines.map(l=>l.last?'<span class="ln last">'+esc(l.w.join(' '))+sup+'</span>':'<span class="ln">'+esc(fillLine(l.w,W-l.lw,tw))+'</span>').join('');
}
function justifyAll(root){(root||document).querySelectorAll('.kj').forEach(justify)}
let jT=null;const rejust=()=>{clearTimeout(jT);jT=setTimeout(()=>{justifyAll($('out'));justifyAll($('sumOut'));justifyAll($('fusOut'))},120)};
new ResizeObserver(rejust).observe($('out'));
document.fonts&&document.fonts.ready.then(rejust);
function applyView(){document.documentElement.style.setProperty('--fs',VIEW.fs+'px');document.querySelectorAll('.fsVal').forEach(e=>e.textContent=Math.round(VIEW.fs/24*100)+'%');rejust()}
/* أزرار التكبير والتصغير: في أعلى كل مربع وتبقى ظاهرة أثناء النزول، مع إبقاء موضع القراءة */
function zoomBy(d,btn){const box=btn.closest('.box'),ref=box&&box.querySelector('#out,#sumOut,#fusOut');const r0=ref?ref.getBoundingClientRect().top:0;const top=-r0,h0=ref?ref.scrollHeight:1;
  VIEW.fs=Math.max(16,Math.min(48,VIEW.fs+d));saveView();applyView();
  if(ref&&top>0)setTimeout(()=>{const h1=ref.scrollHeight;const y=ref.getBoundingClientRect().top+scrollY+top*(h1/h0);scrollTo({top:y,behavior:'instant'})},160)}
document.addEventListener('click',e=>{const u=e.target.closest('.fsUp'),d=e.target.closest('.fsDn');if(u)zoomBy(2,u);else if(d)zoomBy(-2,d)});
/* سهما الانتقال: ↑ إلى رأس المربع (أزراره)، و↓ إلى آخر نصه */
document.addEventListener('click',e=>{const up=e.target.closest('.goTop'),dn=e.target.closest('.goBot');if(!up&&!dn)return;
  const box=(up||dn).closest('.box');if(!box){scrollTo({top:up?0:document.documentElement.scrollHeight,behavior:'instant'});return}
  const r=box.getBoundingClientRect();
  if(up)scrollTo({top:Math.max(0,r.top+scrollY-8),behavior:'instant'});
  else scrollTo({top:Math.max(0,r.bottom+scrollY-innerHeight+8),behavior:'instant'})});
applyView();


/* ---------- من ملف: PDF، صوت، فيديو، وورد، نص، صور ---------- */
const kindOf=f=>{const n=(f.name||'').toLowerCase(),t=f.type||'';
  if(t==='application/pdf'||n.endsWith('.pdf'))return'pdf';if(t.startsWith('audio/')||t.startsWith('video/')||/\.(mp3|m4a|wav|ogg|opus|aac|flac|mp4|webm|mkv|3gp)$/.test(n))return'audio';
  if(n.endsWith('.docx'))return'docx';if(n.endsWith('.doc'))return'doc';if(t.startsWith('text/')||/\.(txt|md)$/.test(n))return'text';if(t.startsWith('image/'))return'image';return'?'};
$('anyFile').addEventListener('change',e=>{pdfF=e.target.files[0]||null;$('fileName').textContent=pdfF?pdfF.name:'اختر ملفًا';
  $('pdfOpts').classList.toggle('hide',!(pdfF&&kindOf(pdfF)==='pdf'))});
function addText(t,s){t=cleanTranscript(t);if(!t.trim())return;s.raw+=(s.raw?'\n':'')+t;if(cur===s){$('raw').textContent=s.raw;$('raw').scrollTop=1e9}splitWords(t.replace(/\n+/g,' ')).forEach(x=>processChunk(x,s));saveOne(s)}
$('fileGo').addEventListener('click',async()=>{
  if(pdfBusy){pdfStop=true;$('fileGo').textContent='يتوقف…';return}
  if(!pdfF){$('anyFile').click();return}
  if(rec){toast('أوقف التسجيل أولًا');return}
  const k=kindOf(pdfF);if(!cur)newSession();const s=cur;if(!s.title){s.title=pdfF.name.replace(/\.[^.]+$/,'');renderMeta();renderList()}
  if(k==='doc'){logErr('ملف','صيغة .doc القديمة غير مدعومة؛ احفظ الملف بصيغة .docx أو PDF ثم أعد المحاولة');return}
  if(k==='?'){logErr('ملف','نوع هذا الملف غير مدعوم');return}
  if(k==='audio'){toast('يُجهَّز الملف…');try{const parts=await fileToChunks(pdfF);toast(`قُسّم الملف ${parts.length} مقطعًا؛ يُفرَّغ تباعًا`);parts.forEach(p=>sendAudio(p,s))}catch(e){logErr('ملف صوتي','تعذّر فتح الملف في هذا المتصفح')}return}
  if(k==='text'){addText(await pdfF.text(),s);toast('يُعالَج النص');return}
  if(k==='docx'){try{if(!window.mammoth)await loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js');const r=await mammoth.extractRawText({arrayBuffer:await pdfF.arrayBuffer()});addText(r.value||'',s);toast('يُعالَج نص الملف')}catch(e){logErr('وورد',e.message)}return}
  if(!cfg.kGemini){logErr(k==='pdf'?'PDF':'صورة','يحتاج مفتاح Gemini في الإعدادات');return}
  if(k==='image'){pdfBusy=true;setState('تُقرأ الصورة…');try{const t=await pdfPart(pdfF,1,1,pdfF.type||'image/jpeg');addText(t,s)}catch(e){logErr('صورة',e.message)}pdfBusy=false;setState();return}
  pdfBusy=true;pdfStop=false;$('fileGo').textContent='■ إيقاف';setState('يُجهَّز الملف…');
  try{
    if(!window.PDFLib)await loadScript('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js');
    const src=await PDFLib.PDFDocument.load(await pdfF.arrayBuffer(),{ignoreEncryption:true});
    const N=src.getPageCount(),from=Math.max(1,+$('pdfFrom').value||1),to=Math.min(N,+$('pdfTo').value||N),STEP=5;
    for(let a=from;a<=to&&!pdfStop;a+=STEP){
      const b=Math.min(a+STEP-1,to);setState(`PDF: الصفحات ${a}–${b} من ${N}…`);
      const d=await PDFLib.PDFDocument.create();(await d.copyPages(src,Array.from({length:b-a+1},(_,i)=>a-1+i))).forEach(p=>d.addPage(p));
      try{addText(await pdfPart(new Blob([await d.save()],{type:'application/pdf'}),a,b),s)}catch(e){logErr('PDF (الصفحات '+a+'–'+b+')',e.message);break}
    }
    toast('انتهت قراءة الملف');
  }catch(e){logErr('PDF',e.message)}
  pdfBusy=false;$('fileGo').textContent='فرّغ الملف';setState();
});

/* ---------- قابلية التثبيت ---------- */
const APPV='2026-12-28.1';
if('serviceWorker' in navigator&&location.protocol==='https:'){
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{});
  /* إذا وصل إصدار جديد من عامل الخدمة تُعاد الصفحة مرة واحدة لتظهر النسخة الجديدة */
  let reloaded=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloaded||rec||(typeof ytBusy!=='undefined'&&ytBusy)||pdfBusy)return;reloaded=true;location.reload()});
}
/* تحديث يدوي: يمسح الذاكرة المؤقتة ويعيد التحميل */
$('updBtn').addEventListener('click',async()=>{try{if('serviceWorker' in navigator){for(const r of await navigator.serviceWorker.getRegistrations())await r.unregister()}if(window.caches)for(const k of await caches.keys())if(!/^tafrigh-engine/.test(k))await caches.delete(k)}catch(e){}
  location.replace(location.pathname+'?u='+Date.now())});
$('appVer').innerHTML='الإصدار <bdi dir="ltr">'+APPV+'</bdi>';


/* ---------- التثبيت والجولة التعريفية عند أول فتح ---------- */
let instEvt=null;
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOS=/iPhone|iPad|iPod/i.test(navigator.userAgent);
function instHow(){
  if(standalone())return'التطبيق مثبّت عندك بالفعل ✓';
  if(instEvt)return'';
  if(isIOS)return'في Safari: اضغط زر «مشاركة» ⬆ أسفل الشاشة، ثم «إضافة إلى الشاشة الرئيسية».';
  return'في Chrome: افتح قائمة ⋮ ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». وإن كانت الصفحة مفتوحة داخل تطبيق آخر فافتحها في Chrome أولًا.';
}
function updInst(){const can=!!instEvt&&!standalone();$('instBtn').classList.toggle('hide',!can);$('tourInst').classList.toggle('hide',!can);$('tourInstHow').textContent=instHow()}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();instEvt=e;updInst()});
addEventListener('appinstalled',()=>{instEvt=null;updInst();toast('ثُبّت التطبيق ✓')});
async function doInstall(){if(!instEvt){$('tourInstHow').textContent=instHow();return}instEvt.prompt();try{await instEvt.userChoice}catch(e){}instEvt=null;updInst()}
$('instBtn').addEventListener('click',doInstall);$('tourInst').addEventListener('click',doInstall);
let tourI=0;const tourN=()=>document.querySelectorAll('#tourSlides section').length;
function tourShow(i){tourI=Math.max(0,Math.min(tourN()-1,i));document.querySelectorAll('#tourSlides section').forEach((x,k)=>x.classList.toggle('on',k===tourI));
  $('tourPrev').style.visibility=tourI?'visible':'hidden';$('tourNext').textContent=tourI===tourN()-1?'ابدأ':'التالي';
  $('tourDots').textContent=Array.from({length:tourN()},(_,k)=>k===tourI?'●':'○').join('');updInst()}
function tourOpen(i=0){tourShow(i);$('tour').showModal()}
function tourDone(){try{localStorage.setItem('tafrigh-tour','1')}catch(e){}$('tour').close()}
$('tourNext').addEventListener('click',()=>{if(tourI===tourN()-1)tourDone();else tourShow(tourI+1)});
$('tourPrev').addEventListener('click',()=>tourShow(tourI-1));
$('tourSkip').addEventListener('click',tourDone);
$('tourKeys').addEventListener('click',()=>{tourDone();$('setBtn').click()});
$('helpBtn').addEventListener('click',()=>tourOpen(0));
$('tour').addEventListener('keydown',e=>{if(e.key==='ArrowLeft')tourShow(tourI+1);if(e.key==='ArrowRight')tourShow(tourI-1)});

/* ---------- عن التطبيق والملاحظات ---------- */
/* بريد الملاحظات يُقرأ من ملف contact.json في المستودع: {"email":"..."} */
let contactEmail='';
async function loadContact(){if(contactEmail)return contactEmail;try{const r=await fetch('contact.json',{cache:'no-cache'});if(r.ok){const j=await r.json();if(j&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(j.email||''))contactEmail=j.email}}catch(e){}return contactEmail}
async function aboutOpen(){$('aboutVer').innerHTML='الإصدار <bdi dir="ltr">'+APPV+'</bdi>';
  if($('dlg').open)$('dlg').close();$('about').showModal();
  const em=await loadContact();
  $('mailAddr').textContent=em||'(لم يُضبط البريد بعد)';
  $('mailLink').href=em?'mailto:'+em+'?subject='+encodeURIComponent('ملاحظات على تطبيق تفريغ')+'&body='+encodeURIComponent('\n\n—\nالإصدار: '+APPV):'#';
  $('mailLink').style.visibility=em?'visible':'hidden';$('mailCopy').style.visibility=em?'visible':'hidden'}
$('aboutBtn').addEventListener('click',aboutOpen);$('aboutBtn2').addEventListener('click',aboutOpen);
$('aboutClose').addEventListener('click',()=>$('about').close());
$('mailCopy').addEventListener('click',async()=>{try{if(!contactEmail)return;await navigator.clipboard.writeText(contactEmail);toast('نُسخ البريد')}catch(e){toast('اضغط مطولًا على البريد لنسخه')}});

/* ---------- البدء ---------- */
(async()=>{
  idb=await openDB();
  S=(await loadAll()).sort((a,b)=>(b.created||0)-(a.created||0));cur=S[0]||null;renderAll();showPane(cur&&cur.src);handleShare();
  $('store').textContent=idb?'محفوظ في هذا المتصفح — صدّر نسخة احتياطية من الإعدادات':'محفوظ في هذا المتصفح';
  $('micNote').textContent='';setState();
  let seen=false;try{seen=!!localStorage.getItem('tafrigh-tour')}catch(e){}
  if(!seen&&!new URLSearchParams(location.search).get('text'))tourOpen(0);
  else if(!cfg.kGemini&&!cfg.kOpenai&&!cfg.kClaude)toast('ابدأ بإدخال مفاتيحك من «الإعدادات»');
})();
}
