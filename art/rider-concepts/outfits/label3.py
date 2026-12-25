import sys
from PIL import Image,ImageDraw,ImageFont
S,O=sys.argv[1:];f=ImageFont.truetype('C:/Windows/Fonts/ariblk.ttf',18)
def sheet(o,N,views=('back','front'),cols=4,W=400,H=290,only=None):
    rows=-(-len(N)//cols);r=Image.new('RGB',(cols*W,rows*(H+36)),'#17152a');d=ImageDraw.Draw(r)
    for i,(n,t) in enumerate(N):
        x,y=i%cols*W,i//cols*(H+36);w0=(W-2)//len(views)
        for j,v in enumerate(views):
            a=Image.open(f'{S}/shot-{n}-{v}.png').convert('RGB');w,h=a.size;s=min(w/w0,h/H);cw,ch=w0*s,H*s
            r.paste(a.crop((round((w-cw)/2),round((h-ch)/2),round((w+cw)/2),round((h+ch)/2))).resize((w0-1,H),Image.LANCZOS),(x+1+j*w0,y+35))
        d.text((x+W//2,y+18),t,font=f,fill='#ffd93a',anchor='mm')
    r.save(f'{O}/{o}.png')
z=lambda s:[tuple(x.split('=')) for x in s.split(',')]
sheet('riders',z("roxy=Roxy,luna=Luna,pepper=Pepper,bianca=Bianca,rosa=Nonna Rosa,coco=Coco,marco=Marco,sal=Big Sal,otis=Otis,kenji=Kenji,viggo=Viggo,dex=Dex"))
sheet('outfits',z("chef=Head Chef,astro=Moon Crust,bones=Bone Rattler,racer=Lucky Seven,bee=Buzz Delivery,robot=Robo-Rider,ninja=Night Ninja,santa=Santa's Courier,aloha=Aloha,dino=Dino Dash,tux=Sharp Dresser,shark=Big Bite"))
sheet('hats',z("h_santa=Santa Hat,h_chef=Chef Hat,h_bee=Bee Antennae,h_prop=Propeller Cap,h_crown=Pizza King,h_cowboy=Cowboy Hat,h_cone=Traffic Cone,h_duck=Rubber Duck,h_pizza=Slice Hat,h_viking=Viking,h_wizard=Wizard,h_party=Party Hat"))
sheet('scooters',z("s_stripes=Racing Stripes,s_flames=Hot Flames,s_cow=Moo-ped,s_checker=Checkerboard,s_leopard=Leopard,s_candy=Candy Cane,s_melon=Watermelon,s_galaxy=Galaxy,s_pepperoni=Pepperoni,s_tiger=Tiger,s_camo=Bubblegum Camo,s_circuit=Circuit"),("back",))
sheet('boxes',z("b_check=Checkerboard,b_melon=Watermelon,b_gift=Gift Wrap,b_gold=Gold Bar,b_cheese=Big Cheese,b_chest=Treasure Chest,b_boom=Boombox,b_bug=Ladybug,b_dice=Lucky Dice"),('back',),5,320,240)
sheet('flames',z("f_orange=Original,f_red=Cherry Bomb,f_lime=Slime,f_pink=Hot Pink,f_grape=Grape,f_gold=Gold,f_ghost=Ghost,f_melon=Watermelon,f_sunset=Sunset,f_shadow=Shadow,f_mint=Mint,f_rainbow=Rainbow"),('back',),6,266,240)
