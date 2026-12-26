import sys;from pathlib import Path
s=Path(__file__).parent;g=s/'game'
t=(s/'wardrobe-stock.ts').read_text(encoding='utf8')
t=t.replace("import { hairColors,","import { OPTION } from './option.ts';\nimport { hairColors,",1)
t=t.replace("source.position.subtractToRef(home, holder.position);","""source.position.subtractToRef(home, holder.position);
      if (OPTION && place !== 'back') {
        const { s, piv, lift } = OPTION, p = holder.position;
        p.set(p.x * s, piv[1] + lift + (p.y - piv[1]) * s, piv[2] + (p.z - piv[2]) * s);
        holder.scaling.setAll(s);
      } else holder.scaling.setAll(1);
      // The options bring their own bare-headed hair and faces.
      if (OPTION && (place === 'face' ? !worn.nodes.face?.includes('santa') : place === 'hairSwing' || (place === 'hair' && !worn.nodes.hair?.includes('flat')))) holder.setEnabled(false);""",1)
t=t.replace("    figure.helmet.isVisible = Boolean(worn.helmet);","""    figure.helmet.isVisible = Boolean(worn.helmet);
    if (OPTION) for (const mesh of figure.head.parent!.getChildMeshes()) {
      const [kind, who] = mesh.name.split('.');
      if (!['Head', 'Hair', 'Under'].includes(kind)) continue;
      const bare = !worn.nodes.hat && !worn.helmet;
      mesh.setEnabled(who === (OPTION.riders.includes(worn.rider) ? worn.rider : 'marco') && (kind === 'Head' || (kind === 'Hair') === bare));
    }""",1)
(g/'src/wardrobe.ts').write_text(t,encoding='utf8')
