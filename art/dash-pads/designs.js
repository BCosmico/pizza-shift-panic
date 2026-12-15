// Canvas top points down the course. Only Oven Rush is baked for the game.
export function paintPad(ctx, design, time, fired) {
  const box = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  function polygon(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }
  function arrow(y, w, rise, depth, color) {
    polygon(color, [[128-w,y+rise],[128,y],[128+w,y+rise],[128+w,y+rise+depth],
      [128,y+depth],[128-w,y+rise+depth]]);
  }
  ctx.clearRect(0,0,256,256);
  const phase = time % 1;
  if (design === 'oven') {
    // Checkerboard delivery livery around a hot, color-cycling enamel surface.
    box(0,0,256,256,'#4b162d');
    box(3,3,250,250,'#ffb534');
    for(let i=0;i<32;i++) {
      const t = (1 + Math.cos(2*Math.PI*(i/40 + phase)))/2;
      box(7,7+i*7.6,242,8,'hsl('+(-19+60*t)+' 100% '+(54+3*t)+'%)');
    }
    for (const x of [6,226]) {
      box(x,6,24,244,'#591536');
      for (let i=0;i<20;i++) box(x+12*(i%2),8+12*i,12,12,'#fff8d5');
    }
    for(const y of [16,126]){
      arrow(y+9,90,54,49,'#b82b1d');
      arrow(y,90,54,49,'#ffe284');
      arrow(y,90,54,40,'#fffef1');
    }
    box(30,246,196,6,'#ffe869');
  } else {
    // Armored conveyor with lamps chasing from the entry lip to the exit.
    box(0,0,256,256,'#0d1124');
    for(let i=-1;i<17;i++) {
      const y = 16*i - (phase*80)%16;
      box(35,y,186,13,'#27354a');
      box(35,y,186,3,'#465575');
    }
    for(const x of [0,220]){
      box(x,0,36,256,'#4f536b');
      box(x+3,0,30,256,'#a4a8b7');
      box(x+6,3,24,250,'#101728');
      for(let j=0;j<7;j++){
        const y=212-30*j;
        box(x+8,y,20,22,'#096585');
        box(x+8,y,20,17,((j+7-Math.floor(phase*14)%7)%7)<3?'#efffff':'#0bd1e7');
      }
      for(const y of [5,236]) box(x+10,y,16,14,'#f66025');
    }
    for(let i=0;i<3;i++){
      const y=163-74*i;
      const light = (1+Math.cos(Math.PI*2*(2*phase-i/3)))/2;
      arrow(y,84,38,34,'#003758');
      arrow(y,84,38,29,'#00a4c4');
      arrow(y,84,38,22,'hsl(165 100% '+(50+48*light)+'%)');
    }
    box(0,234,256,22,'#10121f');
    for(let i=0;i<8;i++){
      const x=i*32;
      polygon('#ffd245',[[x,256],[x+14,234],[x+31,234],[x+17,256]]);
    }
  }
  if(fired) box(0,0,256,256,'rgba(255,255,255,.55)');
}
