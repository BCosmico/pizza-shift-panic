// Builds the menu mockup: node build.mjs <render dir> <out dir>. Inline HTML plus PNG screenshots.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { medalSvg, stampSvg } from '../../src/medal-art.ts';
const [renders, out] = process.argv.slice(2);
const root = new URL('../../', import.meta.url);
const data = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const font = n => `@font-face{font-family:P${n};src:url(${data(new URL(`src/assets/fonts/pizza-pixel-${n}.woff2`, root), 'font/woff2')})}`;
const icon = (rows, colors) => `<svg class="icon" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${rows.flatMap((r, y) =>
  [...r].map((c, x) => colors[c] ? `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${colors[c]}"/>` : '')).join('')}</svg>`;
const slice = icon(['.oooooooooo.', 'oooooooooooo', '.yyyyyyyyyy.', '.yyrryyyyyy.', '..yrryyrry..', '..yyyyyrry..', '...yyyyyy...', '...yrryyy...', '....rryy....', '....yyyy....', '.....yy.....', '.....yy.....'], { o: '#a7474c', y: '#fff1d2', r: '#d8433a' });
const gear = icon(['....cc....', '.c.cccc.c.', '.cccccccc.', '..ccc.ccc.'.replace('ccc.ccc', 'cc..cc.'), 'ccc....ccc', 'ccc....ccc', '..cc..cc..', '.cccccccc.', '.c.cccc.c.', '....cc....'], { c: '#fff1d2' });
const sound = icon(['....c.....', '...cc..c..', 'ccccc...c.', 'ccccc.c.c.', 'ccccc.c.c.', 'ccccc...c.', '...cc..c..', '....c.....'], { c: '#fff1d2' });
const helmet = icon(['...tttttt...', '..tttttttt..', '.ttytttttty.'.slice(0, 12), '.tyyttttttt.', 'ttyyyttttttt', 'tttyyttttttt', 'tttyttkkkkkk', 'ttttttk.....', 'ttttttk.....', '.tttttkk....'], { t: '#83f0bd', y: '#fff1d2', k: '#18151f' });
const scooter = icon(['.........rr..', '........rrk..', '.........r...', 'bbbb.....rr..', 'bbbbkkk..rr..', 'rrrrrrr..rrr.', 'rrrrrrrrrrrrr', '.kk.rrrrr.kk.', 'kwwk.....kwwk', '.kk.......kk.'], { r: '#ff755d', k: '#d3bdb9', b: '#fff1d2', w: '#6c545f' });
const cup = icon(['.ggggggg.', 'ggggggggg', 'g.ggggg.g', 'g.ggggg.g', '.ggggggg.', '...ggg...', '....g....', '...ggg...', '..ggggg..'], { g: '#ffd05c' });

const ui = () => `
  <div class="scene"><i class="on"></i><i class="off"></i><b></b><b></b><b></b></div><div class="shadeer"></div>
  <div class="tools"><button aria-label="Sound">${sound}</button><button aria-label="Settings">${gear}</button></div>
  <div class="menu">
    <div class="logo" role="img" aria-label="Turbo Slice"></div>
    <button class="go"><span>Deliver</span>${slice}</button>
    <div class="cards">
      <details class="rank"><summary><strong>Rank 1</strong><span class="pips"><i style="--v:0%"></i><i style="--v:0%"></i><i style="--v:0%"></i></span><em>Next: Bolt print</em><span class="more"></span></summary>
        <ul><li>Beat 2 mega events <b>0/2</b><button>Skip</button></li><li>Reach ×2 fire <b>0/1</b><button>Skip</button></li><li>15 close calls <b>0/15</b><button>Skip</button></li></ul></details>
      <button class="daily"><span class="top"><span class="what"><strong>Daily run</strong><small>Deliver 1 pizza</small><small class="pay">Bronze · +50 tips</small></span>
        <span class="medals">${['bronze', 'silver', 'gold'].map(id => medalSvg(id, true)).join('')}</span></span>
        <span class="foot"><span class="stamps">${Array.from({ length: 7 }, (_, i) => stampSvg(i < 1)).join('')}${helmet}</span><small>New in 5h</small></span></button>
      <div class="pair"><button>${scooter}<span>Garage<small>3685 tips</small></span></button><button>${cup}<span>Records<small>60426 pts</small></span></button></div>
    </div>
  </div>`;
const css = `${[10, 15, 20].map(font).join('')}
*{box-sizing:border-box}.frame{position:relative;overflow:hidden;color:#fff1d2;font:calc(var(--u)*15)/1.15 P10;-webkit-font-smoothing:none;background:#18151f}
.frame button{font:inherit;color:inherit;text-transform:uppercase;cursor:pointer;border:0;padding:0;text-align:left}
.frame strong{font-weight:400}.frame small{font-size:inherit;text-transform:none}.frame svg{display:block}
.phone{width:calc(var(--u)*390);height:calc(var(--u)*680)}.desk{width:calc(var(--u)*1280);height:calc(var(--u)*720)}
.scene,.scene i,.shadeer{position:absolute;inset:0}.scene i{background-size:cover;background-position:50% 0}
.phone .on{background-image:url(${data(renders + '/phone-on.webp', 'image/webp')})}.phone .off{background-image:url(${data(renders + '/phone-off.webp', 'image/webp')})}
.desk .on{background-image:url(${data(renders + '/desktop-on.webp', 'image/webp')})}.desk .off{background-image:url(${data(renders + '/desktop-off.webp', 'image/webp')})}
.off{opacity:0}.logo{aspect-ratio:1000/570;flex:none;background:url(${data(new URL('src/assets/ui/turbo-slice-logo.webp', root), 'image/webp')}) center/contain no-repeat}
.scene b{position:absolute;width:calc(var(--u)*16);height:calc(var(--u)*16);background:#fff1d2;opacity:0;left:var(--sx);top:var(--sy)}
.phone{--sx:86%;--sy:50%}.desk{--sx:93%;--sy:62%}
.phone .shadeer{background:linear-gradient(#160f1e90,#160f1e00 20%,#160f1e00 50%,#160f1ec0 60%,#160f1ee8)}
.desk .shadeer{background:linear-gradient(90deg,#160f1ef0,#160f1ed0 27%,#160f1e00 46%)}
.tools{position:absolute;z-index:2;right:calc(var(--u)*10);top:calc(var(--u)*10);display:flex;gap:calc(var(--u)*6)}
.tools button{width:calc(var(--u)*40);height:calc(var(--u)*40);display:grid;place-items:center;background:#241e2ad0}.tools .icon{width:calc(var(--u)*20)}
.menu{position:absolute;display:flex;flex-direction:column;gap:calc(var(--u)*8)}
.phone .menu{inset:calc(var(--u)*8) calc(var(--u)*14) calc(var(--u)*16)}
.phone .logo{width:calc(var(--u)*196);margin:0 auto auto}.phone .cards{order:1}.phone .go{order:2}
.desk .menu{left:calc(var(--u)*56);width:calc(var(--u)*420);top:0;bottom:0;justify-content:center;gap:calc(var(--u)*18)}.desk .logo{width:calc(var(--u)*350);align-self:center}
.cards{display:flex;flex-direction:column;gap:calc(var(--u)*8)}
.frame .go{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:calc(var(--u)*16);height:calc(var(--u)*66);margin-bottom:calc(var(--u)*7);background:linear-gradient(#ffe88a 0 12%,#ffc93f 12% 55%,#ff9d2b 55%);color:#3a1420;font:calc(var(--u)*46)/1 P20;letter-spacing:.03em;box-shadow:0 calc(var(--u)*7) #b0343f,0 calc(var(--u)*10) #18151f}
.desk .go{height:calc(var(--u)*78)!important}
.go .icon{width:calc(var(--u)*36)}.go:hover{filter:brightness(1.08)}.go:active{transform:translateY(calc(var(--u)*6));box-shadow:0 calc(var(--u)*1) #b0343f!important}
.go::after{content:'';position:absolute;inset:0 auto 0 -30%;width:16%;background:#fff8;transform:skewX(-20deg)}
.rank{background:#241a30f0}.rank summary{display:flex;align-items:center;gap:calc(var(--u)*10);height:calc(var(--u)*42);padding:0 calc(var(--u)*12);cursor:pointer;list-style:none}.rank summary::-webkit-details-marker{display:none}
.rank strong{color:#ffd05c;text-transform:uppercase}.rank em{font-style:normal;margin-left:auto;color:#d3bdb9}
.pips{display:flex;gap:calc(var(--u)*4)}.pips i{width:calc(var(--u)*22);height:calc(var(--u)*10);background:linear-gradient(90deg,#83f0bd var(--v),#57445f 0)}
.more{width:0;height:0;border:calc(var(--u)*5) solid transparent;border-top-color:#fff1d2;transform:translateY(calc(var(--u)*3))}.rank[open] .more{transform:rotate(180deg) translateY(calc(var(--u)*3))}
.rank ul{list-style:none;margin:0;padding:0 calc(var(--u)*12) calc(var(--u)*6)}.rank li{display:flex;align-items:center;min-height:calc(var(--u)*40);border-top:1px solid #57445f}.rank li b{font-weight:400;color:#83f0bd;margin-left:auto}.rank li button{background:#493547;padding:calc(var(--u)*8) calc(var(--u)*10);margin-left:calc(var(--u)*12)}
.frame .daily{display:block;width:100%;background:#ffecc4;color:#3a1f2c;--n:calc(var(--u)*5);clip-path:polygon(0 0,100% 0,100% calc(66% - var(--n)),calc(100% - var(--n)) 66%,100% calc(66% + var(--n)),100% 100%,0 100%,0 calc(66% + var(--n)),var(--n) 66%,0 calc(66% - var(--n)))}
.daily .top{display:flex;justify-content:space-between;align-items:center;height:calc(var(--u)*74);padding:0 calc(var(--u)*14)}.what{display:grid;gap:calc(var(--u)*2)}.daily strong{font:calc(var(--u)*24)/1 P15;color:#b4262f}.pay{color:#8a4a10}
.medals{display:flex;gap:calc(var(--u)*6)}.medals svg{filter:grayscale(.75) brightness(.62);opacity:.5;width:calc(var(--u)*42)}
.foot{display:flex;justify-content:space-between;align-items:center;height:calc(var(--u)*38);padding:0 calc(var(--u)*14);border-top:1px dashed #b98d6a}.stamps{display:flex;align-items:center;gap:calc(var(--u)*5)}.stamps svg{width:calc(var(--u)*22)}.stamps .icon{width:calc(var(--u)*24);margin-left:calc(var(--u)*4)}.stamps .icon rect[fill="#83f0bd"]{fill:#1f8f86}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:calc(var(--u)*8)}.pair button{display:flex;align-items:center;gap:calc(var(--u)*12);height:calc(var(--u)*50);padding:0 calc(var(--u)*12);background:#241a30f0}.pair button:hover,.tools button:hover{background:#59374a}.pair .icon{width:calc(var(--u)*30)}.pair small{display:block;color:#d3bdb9}
.frame :focus-visible{outline:3px solid #83f0bd;outline-offset:2px}
@media (prefers-reduced-motion:no-preference){.off{animation:flick 7s steps(1) infinite}.go::after{animation:sweep 4s linear infinite}.scene b{animation:steam 4s steps(10) infinite}.scene b:nth-of-type(2){animation-delay:-1.3s}.scene b:nth-of-type(3){animation-delay:-2.6s}}
@keyframes flick{0%,62%,66%,70%,100%{opacity:0}61%,64.5%{opacity:.85}68%{opacity:.6}}
@keyframes sweep{0%,70%{left:-30%}100%{left:120%}}
@keyframes steam{0%{opacity:.3;transform:scale(.6)}100%{opacity:0;transform:translate(60%,-420%) scale(1.8)}}`;
const page = (body, extra = '') => `<!doctype html><meta charset="utf-8"><title>Menu mockup</title><style>${css}${extra}</style>${body}`;
const phone = `<div class="frame phone">${ui()}</div>`, desk = `<div class="frame desk">${ui()}</div>`;
writeFileSync(out + '/mockup.html', page(`<div class="wrap">${phone}${desk}</div>`,
  'body{margin:0}.wrap{display:grid;gap:24px}.phone{--u:1px;margin:auto;max-width:100%}.desk{--u:calc(min(100vw - 16px,1280px)/1280)}'));
const browser = await chromium.launch();
await Promise.all([['phone', phone, 390, 680, 2], ['desktop', desk, 1280, 720, 1.5]].map(async ([name, body, width, height, deviceScaleFactor]) => {
  const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, reducedMotion: 'reduce' });
  await p.setContent(page(body, 'body{margin:0}.frame{--u:1px}'));
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `${out}/${name}.png` });
  if (name === 'phone') { await p.locator('.rank summary').click(); await p.screenshot({ path: `${renders}/phone-open.png` }); }
}));
await browser.close();
