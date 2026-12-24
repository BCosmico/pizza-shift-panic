import sys,glob,os
from PIL import Image,ImageDraw
d,out,cols,w=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
fs=sorted(f for p in sys.argv[5:] for f in glob.glob(d+'/'+p))
ims=[]
for f in fs:
    i=Image.open(f).convert('RGB');i=i.resize((w,i.height*w//i.width));ImageDraw.Draw(i).text((4,i.height-14),os.path.basename(f),fill='white');ims.append(i)
h=ims[0].height;r=-(-len(ims)//cols);o=Image.new('RGB',(cols*w,r*h))
for k,i in enumerate(ims):o.paste(i,(k%cols*w,k//cols*h))
o.save(out,quality=88)
