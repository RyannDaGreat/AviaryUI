import sys
from PIL import Image
id=sys.argv[1]; a=int(sys.argv[2]); b=int(sys.argv[3])
ims=[Image.open('tests/shots/%s-%02d.png'%(id,i)).resize((800,450)) for i in range(a,b+1)]
cols=2; rows=(len(ims)+1)//2
S=Image.new('RGB',(1600,450*rows),'white')
for i,im in enumerate(ims): S.paste(im,((i%cols)*800,(i//cols)*450))
S.save('tests/shots/%s-sheet-%d.png'%(id,a))
