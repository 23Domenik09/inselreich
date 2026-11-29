# Vorschau der Seefahrt-Bretter (gleiche Definitionen wie in src/logic.js)
from PIL import Image, ImageDraw
import math
def d(q,r): return max(abs(q),abs(r),abs(q+r))
L = {
 'ufer_normal': dict(R=4, home=lambda q,r: q<=-1 and d(q,r)<=3,
     isl=[[(1,-3),(2,-3),(1,-2)],[(3,-2),(3,-1)],[(1,1),(2,0),(1,2)]], fog=lambda q,r: False),
 'ufer_big': dict(R=5, home=lambda q,r: q<=-2 and d(q,r)<=4,
     isl=[[(0,-4),(1,-4),(0,-3)],[(3,-4),(4,-4),(3,-3)],[(2,-1),(3,-1),(2,0)],[(0,2),(1,2),(0,3),(1,1)],[(4,-2),(4,-1)]], fog=lambda q,r: False),
 'nebel_normal': dict(R=4, home=lambda q,r: q<=-1 and d(q,r)<=3, isl=[], fog=lambda q,r: q>=1 and d(q,r)<=3),
 'nebel_big': dict(R=5, home=lambda q,r: q<=-2 and d(q,r)<=4, isl=[], fog=lambda q,r: q>=0 and d(q,r)<=4),
}
for name,c in L.items():
    W=760; img=Image.new('RGB',(W,W),'white'); g=ImageDraw.Draw(img); S=W/(2*c['R']*1.5+3)
    cnt={'home':0,'isl':0,'fog':0,'sea':0}
    isl=set(h for I in c['isl'] for h in I)
    for q in range(-c['R'],c['R']+1):
        for r in range(-c['R'],c['R']+1):
            if d(q,r)>c['R']: continue
            x=W/2+1.5*q*S; y=W/2+math.sqrt(3)*(r+q/2)*S
            if c['home'](q,r): col=(95,143,58); k='home'
            elif (q,r) in isl: col=(200,170,60); k='isl'
            elif c['fog'](q,r): col=(180,180,190); k='fog'
            else: col=(60,110,160); k='sea'
            cnt[k]+=1
            g.polygon([(x+S*.95*math.cos(a*math.pi/3), y+S*.95*math.sin(a*math.pi/3)) for a in range(6)], fill=col, outline=(40,30,20))
    print(name, cnt); img.save(f'/tmp/lay_{name}.png')
