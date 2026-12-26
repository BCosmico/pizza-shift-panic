import sys
from PIL import Image,ImageDraw,ImageFont
D=sys.argv[1]; n=300; lab=330; top=64
R=[('base','Now','v0.50.1'),('A','A','Arcade hero'),('B','B','Mascot toon'),('C','C','Street racer'),('D','D','Hero + smile'),('E','E','Big head'),('F','F','Flat polygon'),('G','G','Cool cartoon'),('H','H','Toy figure'),('I','I','Clay puppet'),('J','J','Comic ink'),('K','K','Goggle crew')]
C=[('pepper-duck','close','Pepper'),('marco-plain','close','Marco'),('roxy-none','close','Roxy'),('sal-none','close','Sal'),('roxy-none','wide','Riding'),('marco-plain','back','Chase camera')]
f=lambda s,b=1:ImageFont.truetype('C:/Windows/Fonts/'+('segoeuib.ttf' if b else 'segoeui.ttf'),s)
g=6; s=Image.new('RGB',(lab+(n+0)*len(C),top+(n+g)*len(R)),(24,20,36)); d=ImageDraw.Draw(s)
for c,(_,_,t) in enumerate(C): d.text((lab+c*n+n/2,top/2),t,font=f(28),fill=(255,226,122),anchor='mm')
for r,(k,a,t) in enumerate(R):
    y=top+r*(n+g)
    d.text((lab/2,y+n/2-28),a,font=f(84 if len(a)==1 else 60),fill=(255,255,255),anchor='mm'); d.text((lab/2,y+n/2+48),t,font=f(32,0),fill=(200,192,220),anchor='mm')
    for c,(l,v,_) in enumerate(C): s.paste(Image.open(f'shots-{k}/{l}-{v}.png').convert('RGB').resize((n,n),Image.LANCZOS),(lab+c*n,y))
s.save(D+'/all-options.png',optimize=True); print(s.size)
