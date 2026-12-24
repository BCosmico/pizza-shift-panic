// node cap2.mjs dist out port "seed:tick,tick seed:tick"
import { createRequire } from 'node:module';import { mkdirSync } from 'node:fs';
const R=process.cwd().replaceAll('\\','/')+'/';const { chromium }=createRequire(R+'package.json')('@playwright/test');
const { preview }=await import('file:///'+R+'node_modules/vite/dist/node/index.js');
const { createRun, step }=await import('file:///'+R+'src/game.ts');const { clamp, collapseTarget }=await import('file:///'+R+'src/stage.ts');
const [,,dist,out,port,spec]=process.argv;mkdirSync(out,{recursive:true});const F=1000/60;
const server=await preview({root:R,configFile:false,preview:{port:+port,strictPort:true},build:{outDir:dist},logLevel:'error'});
const browser=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
async function ride(part){
 const [a,b,c]=part.split(':');const clip=c&&c.split('-').map(Number);const seed=+a,marks=b.split(',').map(Number);const run=createRun('countdown',seed),steers=[];
 for(let n=0;n<Math.max(...marks);n++){const ramp=run.course.truck?.ramp;const rt=ramp&&run.distance>ramp.lip-50&&run.distance<ramp.lip?ramp.offset:undefined;const j=run.course.jumps.delivery;
  const t=run.distance>900?(j&&run.distance<j.landing?j.offset:run.course.deliveryOffset):collapseTarget(run.course,run.distance)?.offset??rt??0;
  const s=run.phase==='run'&&run.deliveries<=run.section?clamp((t-run.offset)*1.4,-1,1):0;steers.push(s);step(run,{steer:s},()=>{});}
 const page=await (await browser.newContext({viewport:{width:1280,height:720}})).newPage();page.on('pageerror',e=>console.log('ERR',e.message));
 await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});
 await page.addInitScript(s=>{Math.random=()=>s/2**32;Object.defineProperty(document,'fullscreenEnabled',{value:false})},seed);
 await page.goto(`http://localhost:${port}/?manualClock`);const st=page.locator('#play');await st.waitFor({timeout:30000});await page.waitForTimeout(1500);
 await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));await st.click();await page.keyboard.press('ArrowLeft');
 for(let n=0;n<steers.length;){const next=marks.find(m=>m>n);const near=next-n<=75||(clip&&n>=clip[0]-60);const k=near?1:Math.min(20,next-75-n);
  await page.evaluate(a=>{for(const s of a)window.stepSimulation(1,s)},steers.slice(n,n+k));await page.clock.runFor(F);n+=k;
  if(clip&&n>clip[0]&&n%2===0)await page.screenshot({path:`${out}/c${String((n-clip[0])/2-1).padStart(4,'0')}.jpg`,type:'jpeg',quality:90});
  if(n===next)await page.screenshot({path:`${out}/${seed}-${String(n).padStart(5,'0')}.png`});}
 await page.close();}
await Promise.all(spec.split(' ').map(ride));await browser.close();await server.close();process.exit();
