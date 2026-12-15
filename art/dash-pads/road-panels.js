// Each column spans a complete ramp, or one repeating section of the fast lane.
// Keep this order in sync with roadPanels in src/city.ts.
export function paintRoadPanels(ctx) {
  const palettes = [
    ['#70238d', '#fb3659'], // jump
    ['#143fa0', '#00e2ee'], // escape
    ['#9e3029', '#ff9d1c'], // pizza
    ['#075b7d', '#2dda98'], // elevated route
    ['#ab531d', '#ffca28'], // delivery
    ['#842252', '#ff6356'], // long jump
    ['#9a491d', '#ffc444'], // short jump
    ['#123148', '#0b655f'], // alley
  ];
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function shape(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }
  palettes.forEach(([dark, light], index) => {
    ctx.setTransform(1, 0, 0, 1, index * 128, 0);
    const lane = index === 7;
    const edge = lane ? '#75ffd8' : index === 1 ? '#83ffff' : '#ffcc51';
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, lane ? dark : light);
    gradient.addColorStop(0.5, light);
    gradient.addColorStop(1, dark);
    rect(0, 0, 128, 256, gradient);
    for (let y = 0; y < 256; y += 8) rect(0, y, 128, 2, '#1d153724');
    for (const x of [0, 112]) {
      rect(x, 0, 16, 256, '#251835');
      for (let i = 0; i < 32; i++) rect(x + 8 * (i % 2), i * 8, 8, 8, lane ? '#38b8a8' : '#fff3ce');
      rect(x ? 125 : 0, 0, 3, 256, edge);
    }
    if (lane) {
      for (const y of [16, 144]) {
        shape('#229998', [[22,y+44],[64,y],[106,y+44],[106,y+66],[64,y+22],[22,y+66]]);
        shape('#5ce2bc', [[22,y+44],[64,y],[106,y+44],[106,y+51],[64,y+7],[22,y+51]]);
      }
      return;
    }
    rect(0, 0, 128, 8, edge);
    rect(0, 248, 128, 8, edge);
    const tip = index === 6 ? 74 : 19;
    const end = index === 2 ? 128 : 195;
    for (const [dy, color] of [[9, '#39173899'], [4, edge], [0, '#fffdeb']]) {
      const y = tip + dy;
      shape(color, [[64,y],[107,y+73],[107,y+99],[78,y+71],[78,end+dy],
        [50,end+dy],[50,y+71],[21,y+99],[21,y+73]]);
    }
    if (index === 2) {
      shape('#fff2a1', [[27,154],[101,154],[64,238]]);
      rect(25, 148, 78, 13, '#963129');
      for (const [x,y] of [[45,168],[69,168],[57,192]]) rect(x, y, 13, 14, '#e64029');
    } else {
      for (const y of [213, 232]) rect(50, y, 28, 10, '#fff3cb');
    }
  });
}
