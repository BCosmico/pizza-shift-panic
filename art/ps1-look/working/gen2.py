import json,urllib.request as u,sys
S,model=sys.argv[1:3];only=sys.argv[3:]
ST='Hand-painted 1990s console platformer game texture, chunky exaggerated shapes, rich saturated warm colours, painted light from the top left with bright highlights on upper edges and deep dark grooves below, hue-shifted shadows, slightly grimy. '
FL=' Flat orthographic front view, fills the whole square frame edge to edge, no perspective, no text, no letters.'
P={
'pizza':'Glossy pre-rendered 1990s 3D game item: one triangular slice of pepperoni pizza, chunky exaggerated puffy golden crust along the top, tip pointing straight down, thick melted orange-yellow cheese dripping over the edges, big curled shiny pepperoni, strong highlight and dark shading, seen straight from the front, isolated on plain pure black background.',
'windows':ST+'One wide old Italian city apartment window with three glass panes, chunky teal painted wooden frame with chipped paint, half-open slatted blinds, dark blue glass with a soft sky reflection, thick stone sill with drip stains.'+FL,
'shop':ST+'One Italian delicatessen shop window glowing warm yellow from inside, three panes, dark wooden frame, shelves with hanging salami, cheese wheels and bottles in silhouette, brighter at the top, dark at the bottom.'+FL,
'wall':ST+'Pale cream plaster wall, plaster cracked and fallen off in a few patches showing chunky bricks, water streaks, mottled stains, almost monochrome pale colour.'+FL,
'trainbrick':ST+'Wall of chunky rounded old bricks, each brick a slightly different shade, chipped corners, bright top edges, deep dark mortar gaps, pale beige almost monochrome colour, about six rows of bricks.'+FL,
'asphalt':'1990s racing game road texture seen from directly above, medium grey worn asphalt with coarse speckled gravel, subtle vertical darker tyre-worn streaks, a few hairline cracks and tar patches, no road markings, no perspective, fills the whole square frame.',
'bolt':ST+'Square electronics shop sign, fat bevelled cyan lightning bolt with thick chrome edge and glossy highlight, on a dark blue enamel panel with rivets and a chunky yellow metal border, light glow around the bolt.'+FL,
'disc':ST+'Square record shop sign, big shiny black vinyl record with pink label and rainbow light reflections in the grooves, on a purple enamel panel with rivets and a chunky chrome border.'+FL,
'sign':ST+'Square pizzeria sign, a chunky glossy pepperoni pizza slice pointing down with dripping cheese, on a deep red enamel panel with rivets and a chunky gold border.'+FL,
'fire':'1990s video game explosion sprite: a single jet of fire pointing straight up, white hot core at the bottom fading to yellow, orange then deep red ragged tips, soft smooth gradient, isolated on plain pure black background, centered.',
'smoke':'1990s video game sprite: a single round billowing puff of light grey smoke, chunky cauliflower lobes, lit from the top left, dark underside, isolated on plain pure black background, centered.',
'container':ST+'Side of a rusty orange-red corrugated steel freight train boxcar, chunky vertical ribs, sliding door in the middle, rivets, rust streaks, faded cream stripe.'+FL,
}
def zit(p,seed,pre):
    g=json.load(open(__import__('os').path.expanduser('~/.agents/skills/game-graphics/assets/concept.api.json')))
    g['4']['inputs']['text']=p;g['8']['inputs']['seed']=seed;g['6']['inputs'].update(width=512,height=512);g['10']['inputs']['filename_prefix']=pre;return g
def klein(p,seed,pre,ref=None,w=512,h=512):
    n=lambda c,**k:{'class_type':c,'inputs':k}
    g={'1':n('UNETLoader',unet_name='flux-2-klein-4b-fp8.safetensors',weight_dtype='default'),'2':n('CLIPLoader',clip_name='qwen_3_4b.safetensors',type='flux2',device='default'),
    '3':n('VAELoader',vae_name='flux2-vae.safetensors'),'4':n('CLIPTextEncode',clip=['2',0],text=p),'5':n('ConditioningZeroOut',conditioning=['4',0]),
    '6':n('EmptyFlux2LatentImage',width=w,height=h,batch_size=1),'7':n('Flux2Scheduler',steps=4,width=w,height=h),'8':n('KSamplerSelect',sampler_name='euler'),
    '9':n('CFGGuider',model=['1',0],positive=['4',0],negative=['5',0],cfg=1.0),'10':n('RandomNoise',noise_seed=seed),
    '11':n('SamplerCustomAdvanced',noise=['10',0],guider=['9',0],sampler=['8',0],sigmas=['7',0],latent_image=['6',0]),'12':n('VAEDecode',samples=['11',0],vae=['3',0]),'13':n('SaveImage',images=['12',0],filename_prefix=pre)}
    if ref:
        g['20']=n('LoadImage',image=ref);g['21']=n('VAEEncode',pixels=['20',0],vae=['3',0]);g['22']=n('ReferenceLatent',conditioning=['4',0],latent=['21',0]);g['9']['inputs']['positive']=['22',0]
    return g
def send(g):
    try:return json.load(u.urlopen(u.Request('http://127.0.0.1:8197/prompt',json.dumps({'prompt':g}).encode(),{'Content-Type':'application/json'})))['prompt_id']
    except u.HTTPError as e:print(e.read()[:900]);raise
if __name__=='__main__':
    for k,(n,p) in enumerate(P.items()):
        if only and n not in only:continue
        send((zit if model=='zit' else klein)(p,1995+k,f'{model}/{n}'))
    print('queued')
