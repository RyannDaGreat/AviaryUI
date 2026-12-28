import sys
from PIL import Image
name=sys.argv[1]; files=sys.argv[2:]
ims=[Image.open('_tests/shots/'+f).resize((640,360)) for f in files]
rows=(len(ims)+1)//2
W=Image.new('RGB',(1280,360*rows))
for i,im in enumerate(ims): W.paste(im,((i%2)*640,(i//2)*360))
W.save('_tests/shots/sheet-'+name+'.png')
