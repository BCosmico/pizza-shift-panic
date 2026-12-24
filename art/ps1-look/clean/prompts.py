import sys;S=sys.argv[1];sys.argv=['x',S,'klein'];exec(open(S+'/gen2.py').read().split("if __name__")[0])
C="Clean cheerful 1990s 3D console game texture, pre-rendered CGI look, freshly painted, spotless, new, soft sunlight from the top left, bright bevelled top edges and soft darker lower edges. "
FL=" Straight-on orthographic view, fills the entire frame edge to edge with no surroundings, no perspective, no text, no dirt, no cracks, no stains."
Q={'wall':(C+"Neat painted brick wall, large even rounded bricks all painted the same pale cream colour, soft shading on every brick, gentle shade differences from brick to brick, eight rows, perfectly regular."+FL,512,512),
'stucco':(C+"Smooth pale cream stucco plaster wall with soft gentle trowel bumps, even colour, evenly lit."+FL,512,512),
'trainbrick':(C+"Neat brick wall of plump rounded pale sandy bricks in slightly different warm shades, clean light mortar with soft shadow, seven regular rows."+FL,512,512),
'windows':(C+"A wide row of exactly three identical apartment windows side by side, chunky glossy white window frames, half-lowered cheerful striped roller blinds, soft teal-blue glass with a pale diagonal sky reflection, a planter box with small red and pink flowers and green leaves along the whole bottom edge."+FL,1024,416),
'shop':(C+"A wide row of exactly three large identical window panes side by side in one chunky glossy cream-white frame, warm soft golden light inside, neat orange and cream curtains tied at both sides of every pane, soft peach gradient glass, gentle colours, not too bright."+FL,1024,416)}
for k,(n,(p,w,h)) in enumerate(Q.items()):send(klein(p,4095+k,f'klein4/{n}',None,w,h))
