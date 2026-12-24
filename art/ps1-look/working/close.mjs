import { createRequire } from 'node:module';import { mkdirSync } from 'node:fs';
const R=process.cwd().replaceAll('\\','/')+'/';const { chromium }=createRequire(R+'package.json')('@playwright/test');
const { preview }=await import('file:///'+R+'node_modules/vite/dist/node/index.js');const { createRun }=await import('file:///'+R+'src/game.ts');
const [,,dist,out,port]=process.argv;mkdirSync(out,{recursive:true});const F=1000/60;
const server=await preview({root:R,configFile:false,preview:{port:+port,strictPort:true},build:{outDir:dist},logLevel:'error'});
const browser=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
const want={24:['barricade','barrels','crates','cart','taxi','van'],28:['foodcart','island','pedestrian'],15:['pier']};
await Promise.all(Object.entries(want).map(async([seed,kinds])=>{const c=createRun('countdown',+seed).course;
 const page=await (await browser.newContext({viewport:{width:800,height:500}})).newPage();page.on('pageerror',e=>console.log('ERR',e.message));
 await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});await page.addInitScript(s=>{Math.random=()=>s/2**32;Object.defineProperty(document,'fullscreenEnabled',{value:false})},+seed);
 await page.goto(`http://localhost:${port}/?manualClock`);const st=page.locator('#play');await st.waitFor({timeout:30000});await page.waitForTimeout(1500);await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));await st.click();
 await page.evaluate(()=>window.stepSimulation(200,0));await page.addStyleTag({content:'#hud,.touch-controls,.masthead{display:none!important}'});
 const spots=kinds.map(k=>[k,c.hazards.find(h=>h.kind===k)]).filter(([,h])=>h).map(([k,h])=>[k,h.distance,h.offset]);
 for(const n of ['ramps'])c.ramps.slice(0,3).forEach((r,i)=>spots.push(['ramp'+i,r.lip-5,r.offset]));
 if(c.alley)spots.push(['alley',(c.alley.start??350)+30,0]);
 for(const [k,d,o] of spots){const x=c.center(d)+o,y=c.elevation(d);await page.evaluate(v=>window.setCamera(v),{eye:[x-3.5,y+3,d-8],aim:[x,y+.8,d],absolute:true,fov:.8});for(let i=0;i<4;i++)await page.clock.runFor(F);await page.waitForTimeout(120);await page.screenshot({path:`${out}/${seed}-${k}.png`});}
}));await browser.close();await server.close();process.exit();
