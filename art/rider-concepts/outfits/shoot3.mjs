import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
const ROOT='C:/Projects/pizza-shift-panic', OUT=process.argv[2], only=process.argv[3]?.split(',');
const { chromium }=createRequire(ROOT+'/package.json')('@playwright/test');
const BUST=[['back',[1.0,2.25,-2.6],[0,1.68,-.05],.54],['front',[.95,1.95,2.6],[0,1.7,.05],.54]];
const BIKE=[['back',[2.7,1.75,-2.2],[0,.78,-.1],.62],['front',[2.3,1.5,2.7],[0,.82,.1],.62]];
const BOX=[['back',[1.1,2.05,-2.5],[0,1.03,-.85],.5]];
const FIRE=[['back',[1.5,2.0,-5.4],[0,.95,-1.2],.55]];
const jobs=[];
for(const [ids,views,kind] of [
 ['roxy:mint luna:grape pepper:taxi bianca:ice rosa:neon coco:black marco:red sal:red otis:mint kenji:blue viggo:gold dex:black h_santa:red h_chef:red h_bee:taxi h_prop:blue h_crown:red h_cowboy:red h_cone:red h_duck:red h_pizza:red h_viking:red h_wizard:red h_party:red',BUST,'courier'],
 ['chef:red astro:ice bones:black racer:blue bee:taxi robot:mint ninja:grape santa:red aloha:ice dino:mint tux:black shark:blue',BIKE.map(([n,e,a])=>[n,[e[0]*.8,2.15,e[2]*.95],[0,1.2,0],.62]),'courier'],
 ['s_stripes s_flames s_cow s_checker s_leopard s_candy s_melon s_galaxy s_pepperoni s_tiger s_camo s_circuit',BIKE,'scooter'],
 ['b_check b_melon b_gift b_gold b_cheese b_chest b_boom b_bug b_dice',BOX,'scooter'],
 ['f_orange f_red f_lime f_pink f_grape f_gold f_ghost f_melon f_sunset f_shadow f_mint f_rainbow',FIRE,'effects']])
 for(const t of ids.split(' ')){const [id,paint='red']=t.split(':');if(!only||only.some(o=>id===o||(o.endsWith('*')&&id.startsWith(o.slice(0,-1)))))jobs.push({id,paint,views,kind})}
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.glb':'model/gltf-binary','.woff2':'font/woff2'};
const srv=createServer((q,r)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p==='/')p='/index.html';const f=join(OUT,'dist',p);if(!existsSync(f)){r.writeHead(404).end();return}r.writeHead(200,{'content-type':types[extname(f)]??'application/octet-stream'}).end(readFileSync(f))}).listen(0);
await new Promise(r=>srv.once('listening',r));
const url=`http://127.0.0.1:${srv.address().port}/`;
const b=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
async function shoot({id,paint,views,kind}){
  const page=await b.newPage({viewport:{width:640,height:640}}); let hit=0;
  page.on('pageerror',e=>console.log(id,String(e)));
  await page.route(new RegExp(`/${kind}-.*\\.${kind==='effects'?'png':'glb'}`),r=>{hit++;return r.fulfill({contentType:kind==='effects'?'image/png':'model/gltf-binary',body:readFileSync(`${OUT}/${id}.${kind==='effects'?'png':'glb'}`)})});
  await page.addInitScript(p=>{Math.random=()=>13511961/2**32;localStorage.setItem('pizza-panic-shift:profile:v1',JSON.stringify({balance:0,owned:['red',p],equipped:p}))},paint);
  await page.goto(url+'?manualClock');
  if(kind==='effects'){
    await page.click('#play',{timeout:60000});
    const got=await page.evaluate(async()=>{ const f=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      for(let i=0;i<400;i++){window.stepSimulation(6,0);await f();const t=window.riderRig?.turbo;if(t&&t.level>.9&&!t.blue&&!t.flare&&!t.ring)return i} return -1});
    if(got<0)console.log(id,'no turbo');
  } else await page.click('#garage',{timeout:60000});
  await page.addStyleTag({content:'#cabinet>*:not(#road),#shop,.masthead{opacity:0!important}'});
  for(const [v,eye,aim,fov] of views){
    await page.evaluate(c=>window.setCamera(c),{eye,aim,fov}); await page.waitForTimeout(350);
    await page.locator('#road').screenshot({path:`${OUT}/shot-${id}-${v}.png`});
  }
  if(!hit)console.log(id,'NOT SERVED'); await page.close();
}
const todo=[...jobs]; await Promise.all([0,1,2,3].map(async()=>{while(todo.length)await shoot(todo.shift())}));
console.log(jobs.length,'done'); await b.close(); srv.close();
