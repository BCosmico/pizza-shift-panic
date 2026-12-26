// node shoot.mjs dist out rider:hat:outfit,... [views]
import { chromium } from '@playwright/test';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [dist,out,looks,viewArg='close,wide,back']=process.argv.slice(2);
const SEED=process.env.SEED||'.35';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.glb':'model/gltf-binary','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{let f=path.join(dist,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith(path.sep))f+='index.html';
 fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(b)})}).listen(0);
await new Promise(r=>srv.on('listening',r));
const b=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:900,height:900}});
p.on('pageerror',e=>console.log('ERR',e.message));
await p.addInitScript(s=>{Math.random=()=>+s},SEED);
await p.goto(`http://localhost:${srv.address().port}/?manualClock&mystery=off`);
await p.waitForFunction(()=>window.stepSimulation&&window.tryOn,null,{timeout:30000});
await p.waitForTimeout(1500);
await p.locator('#play:not([disabled])').click({timeout:15000});
await p.waitForTimeout(500);
await p.evaluate(()=>window.stepSimulation(260,0));
await p.addStyleTag({content:'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}'});
const V={close:{eye:[.75,1.95,1.75],aim:[0,1.72,0],fov:.55},face:{eye:[.28,1.86,1.9],aim:[0,1.82,0],fov:.42},side:{eye:[1.9,1.9,.2],aim:[0,1.8,.05],fov:.45},
 wide:{eye:[2.2,1.7,3.0],aim:[0,1.15,0],fov:.62},back:{eye:[0,3.2,-5.6],aim:[0,1.0,2],fov:.6}};
fs.mkdirSync(out,{recursive:true});
for(const l of looks.split(',')){const [rider,helmet='plain',outfit]=l.split(':');
 await p.evaluate(o=>window.tryOn(o),{rider,helmet,...(outfit?{outfit}:{})});
 for(const v of viewArg.split(',')){await p.evaluate(v=>window.setCamera(v),V[v]);await p.waitForTimeout(150);
  await p.locator('canvas').first().screenshot({path:`${out}/${rider}-${helmet}-${v}.png`});}}
await b.close();srv.close();
