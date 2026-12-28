import sys; sys.path.insert(0,'/home/claude/zivly/tools'); import body; from body import *
OUT='/home/claude/zivly/client/pack/'; rng=np.random.default_rng(5)
class St(Hero):
    def __init__(s,name,H): s.name=name; s.H=H; s.J={b:np.zeros(3) for b in BONES}; s.parts=[]
R=lambda a:rot([0,1,0],a)
def block(s,c,sz,col,a=0,mat='stone',j=.03,bev=.10,tilt=None):
    r=R(a)
    if tilt is not None: r=r@tilt
    q=np.array(sz)*(1+rng.uniform(-j,j,3)); s.box(np.array(c)+rng.normal(0,.012,3),q,mat,hx(col)*rng.uniform(.72,1.15)*np.array([1,rng.uniform(.96,1.03),rng.uniform(.93,1.04)]),'pelvis',R=r@rot([1,0,0],rng.normal(0,.015))@rot([0,0,1],rng.normal(0,.015)),bev=bev,var=.10)
def ring(s,y,r,h,n,col,th=.42,ph=0,skip=(),j=.035):
    for i in range(n):
        if i in skip: continue
        a=(i+ph)/n*2*np.pi; block(s,[np.sin(a)*(r-th/2),y+h/2,np.cos(a)*(r-th/2)],(2*np.pi*r/n*1.02,h*.985,th),col,a,j=j)
def guard(team):
    s=St('tower%d'%team,6.6); c='#9a917f' if team==0 else '#5f6068'; d='#7f7565' if team==0 else '#45464e'
    s.lathe([(0,.0),(1.0,.0),(1.0,4.6),(0,4.6)],'stone','#2e2a25','pelvis',n=16)
    y=0; 
    for k,(r,h) in enumerate([(1.95,.38),(1.78,.36)]): ring(s,y,r,h,15-k,d,th=.75,ph=k*.5); y+=h
    n=0
    while y<4.35:
        h=rng.uniform(.27,.36); t=(y-.7)/3.7; r=1.42-.30*t; ring(s,y,r,h,13,c,th=.42,ph=(n%2)*.5+rng.uniform(-.05,.05)); y+=h; n+=1
    for i in range(12): a=i/12*2*np.pi; block(s,[np.sin(a)*1.22,y+.08,np.cos(a)*1.22],(.22,.34,.55),d,a)
    y+=.25; ring(s,y,1.62,.26,16,d,th=.5); y+=.26; ring(s,y,1.62,.26,16,c,th=.34,ph=.5); y+=.26
    for i in range(8): a=(i+.5)/8*2*np.pi; block(s,[np.sin(a)*1.46,y+.22,np.cos(a)*1.46],(.60,.46,.34),c,a)
    s.lathe([(0,y-.32),(1.35,y-.32)],'wood','#4a3826','pelvis',n=16)
    # dveře a střílny
    a=.6; 
    for x in np.linspace(-.27,.27,4): s.box(R(a)@np.array([x,1.12,1.50]),(.165,1.05,.10),'wood',hx('#4a3421')*rng.uniform(.8,1.2),'pelvis',R=R(a))
    for yy in (.85,1.42): s.box(R(a)@np.array([0,yy,1.56]),(.66,.07,.05),'metal','#3a3633','pelvis',R=R(a))
    for sg in (-1,1): block(s,R(a)@np.array([sg*.42,1.1,1.46]),(.2,1.15,.3),d,a)
    block(s,R(a)@np.array([0,1.78,1.46]),(1.1,.24,.34),d,a)
    for i in range(5): b=.6+i*1.257+.5; s.box(R(b)@np.array([0,2.9,1.27]),(.10,.55,.12),'dark','#050505','pelvis',R=R(b),var=0)
    if team==0:
        for i in range(4): a=i/4*2*np.pi+.4; s.tube([[np.sin(a)*1.05,y-.3,np.cos(a)*1.05],[np.sin(a)*1.05,y+1.05,np.cos(a)*1.05]],.075,'wood','#4a3421','pelvis',n=6)
    else:
        for i in range(4): a=(i+.5)/4*2*np.pi; p=np.array([np.sin(a)*1.45,y+.4,np.cos(a)*1.45]); s.tube([p,p+[0,.5,0],p+[-np.sin(a)*.12,1.25,-np.cos(a)*.12]],[.2,.15,.01],'stone',d,'pelvis',n=5,bump=.03)
    # praporce
    for i in range(3):
        a=.6+np.pi/3+i*2*np.pi/3; P=np.array([[R(a)@np.array([u*.30,4.75-v*1.7*(1-.12*abs(u)*-1 if v==1 else 1),1.72-.26*v+.05*np.sin(u*3+v*5)]) for u in np.linspace(-1,1,7)] for v in np.linspace(0,1,9)]); s.grid(P,'team','#ffffff',s.one(63,'pelvis')); s.tube([R(a)@np.array([-.36,4.78,1.74]),R(a)@np.array([.36,4.78,1.74])],.03,'wood','#3a2a1a','pelvis',n=6)
    for i in range(9): a=rng.uniform(0,6.28); q=rng.uniform(2.1,2.7); block(s,[np.sin(a)*q,.06,np.cos(a)*q],(rng.uniform(.2,.5),rng.uniform(.15,.3),rng.uniform(.2,.4)),d,rng.uniform(0,3),bev=.2)
    s.save(OUT+f's_tower{team}.glb',ao=30); print('vršek',y)
def core(team):
    s=St('core%d'%team,7); c='#a59b86' if team==0 else '#5d5d68'; d='#857a66' if team==0 else '#43434d'
    for k,(r,h,n) in enumerate([(4.0,.30,30),(3.35,.30,25),(2.7,.30,20)]): ring(s,k*.3,r,h,n,d if k%2 else c,th=.9,ph=k*.4); s.lathe([(0,k*.3+.27),(r-.6,k*.3+.27)],'stone',d,'pelvis',n=24)
    for i in range(6):
        a=i/6*2*np.pi+.3; H=[3.6,3.6,2.3,3.6,1.5,3.6][i]; b=np.array([np.sin(a)*2.95,.6,np.cos(a)*2.95]); block(s,b+[0,.16,0],(.95,.34,.95),d,a); y=.34; k=0
        while y<H: h=.52; block(s,b+[0,y+h/2,0],(.62-.02*k,h,.62-.02*k),c,a+rng.normal(0,.03),j=.02); y+=h; k+=1
        if H>3: block(s,b+[0,y+.12,0],(.86,.24,.86),d,a); 
    for i in (0,): 
        a=.3+np.pi/6; block(s,[np.sin(a)*2.6,4.95,np.cos(a)*2.6],(3.3,.36,.6),c,a)
    s.lathe([(0,1.0),(1.15,1.0),(1.2,1.12),(.85,1.3),(.7,1.6),(.95,1.85),(1.05,1.95),(.8,1.95),(.6,1.8),(0,1.75)],'stone',d,'pelvis',n=22,bump=.05)
    for i in range(12): a=rng.uniform(0,6.28); q=rng.uniform(4.0,4.6); block(s,[np.sin(a)*q,.08,np.cos(a)*q],(rng.uniform(.2,.6),rng.uniform(.15,.35),rng.uniform(.2,.5)),d,rng.uniform(0,3),bev=.2)
    s.save(OUT+f's_core{team}.glb',ao=30)
for t in (0,1): guard(t); core(t)
