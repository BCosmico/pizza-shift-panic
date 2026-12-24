// node perf.mjs <repo> <before dist> <after dist> <rounds> [events]: uncapped frame time and draw calls, builds alternating.
import { createRequire } from 'node:module';import { createServer } from 'node:http';import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';import { pathToFileURL } from 'node:url';
const [,,ROOT,A,B,rounds,set]=process.argv,R=resolve(ROOT);
const { chromium }=createRequire(join(R,'package.json'))('@playwright/test');
const g=await import(pathToFileURL(join(R,'src/game.ts')).href),st=await import(pathToFileURL(join(R,'src/stage.ts')).href);
const M={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
const serve=async d=>{const s=createServer((q,r)=>{let f=join(resolve(d),decodeURIComponent(new URL(q.url,'http://x').pathname));if(existsSync(f)&&statSync(f).isDirectory())f=join(f,'index.html');if(!existsSync(f)){r.statusCode=404;return r.end();}r.setHeader('content-type',M[extname(f)]??'application/octet-stream');createReadStream(f).pipe(r);});await new Promise(k=>s.listen(0,'127.0.0.1',k));return `http://127.0.0.1:${s.address().port}/?manualClock`;};
const urls={before:await serve(A),after:await serve(B)};
// With `events`, each view stops inside one event, steered along its lane.
const views=set==='events'?{clouds:[86025130,508],flood:[553212399,606],bridge:[612593731,470],train:[705019760,212]}:{downtown:[290420901,500],port:[578468705,500],market:[82333370,500],beach:[224037359,500]};
const plan=(S,to)=>{const rnd=Math.random;Math.random=()=>S/2**32;const run=g.createRun('countdown',S),out=[];while(run.distance<to&&out.length<4000){const c=run.course;let t=(set==='events'?st.eventTarget:st.collapseTarget)(c,run.distance)?.offset??0;for(const h of c.hazards)if(!h.crossing&&h.distance>run.distance-2&&h.distance<run.distance+42&&Math.abs(h.offset-t)<h.width+1.5)t=h.offset>0?h.offset-h.width-2.2:h.offset+h.width+2.2;const s=run.phase==='run'?st.clamp((t-run.offset)*1.4,-1,1):0;out.push(s);g.step(run,{steer:s},()=>{});}Math.random=rnd;return out;};
const b=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--disable-gpu-vsync','--disable-frame-rate-limit']});
const res={};
for(let n=0;n<+rounds;n++)for(const [name,[S,to]] of Object.entries(views))for(const which of n%2?['after','before']:['before','after']){
 const c=await b.newContext({viewport:{width:1280,height:720}});const p=await c.newPage();
 await p.addInitScript(s=>{Math.random=()=>s/2**32;window.__d=0;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=WebGL2RenderingContext.prototype[k];WebGL2RenderingContext.prototype[k]=function(...a){window.__d++;return o.apply(this,a)}}},S);
 await p.goto(urls[which]);await p.locator('#play').click();await p.keyboard.press('ArrowLeft');await p.waitForTimeout(700);
 const r=await p.evaluate(async steers=>{for(const s of steers)window.stepSimulation(1,s);const gl=document.getElementById('road').getContext('webgl2'),px=new Uint8Array(4);const f=()=>new Promise(k=>requestAnimationFrame(()=>{gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);k()}));
  for(let i=0;i<60;i++)await f();const d=window.__d,t=[];for(let i=0;i<200;i++){const a=performance.now();await f();t.push(performance.now()-a);}t.sort((x,y)=>x-y);return {draws:(window.__d-d)/200,med:t[100],p95:t[190]}},plan(S,to));
 ((res[name]??={})[which]??=[]).push(r);await c.close();}
const md=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
for(const [n,v] of Object.entries(res))console.log(n,...['before','after'].map(w=>`${w}: draws ${md(v[w].map(r=>r.draws)).toFixed(1)} median ${md(v[w].map(r=>r.med)).toFixed(2)} [${v[w].map(r=>r.med.toFixed(1)).join(' ')}] p95 ${md(v[w].map(r=>r.p95)).toFixed(2)} |`));
await b.close();process.exit();
