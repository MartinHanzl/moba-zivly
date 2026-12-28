import sys; sys.path.insert(0,'/home/claude/zivly/tools'); from body import *
OUT='/home/claude/zivly/client/pack/'
M=lambda g,a,m,w,r='caucasian',**k:{f'macrodetails/{r}-{g}-{a}':1,f'macrodetails/universal-{g}-{a}-{m}muscle-{w}weight':1,**{x.replace('__','/').replace('_','-'):v for x,v in k.items()}}
S=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
TORSO=('spine_01','spine_02','spine_03','clavicle_l','clavicle_r'); UA=('upperarm_l','upperarm_r'); LA=('lowerarm_l','lowerarm_r'); HD=('hand_l','hand_r'); TH=('thigh_l','thigh_r'); CF=('calf_l','calf_r'); FT=('foot_l','foot_r')
def skincol(base,lip='#8a4a42',cheek=.25,brow='#3a2a20',brows=1,dark=.3):
    def f(V,s):
        k=s.hh; c=np.broadcast_to(hx(base),(len(V),3)).copy(); front=S(.0,.05*s.H/1.8,V[:,2]-(s.eye[2]-.05)); g=lambda p,r:np.exp(-(((V-p)/np.array(r))**2).sum(1))*front
        e=s.eye
        for sx in (1,-1):
            p=e*np.array([sx,1,1]); q=g(p+[0,-.002,.012],(.024,.017,.05)); c*=(1-dark*q)[:,None]; q=g(p+[sx*.012,-.045,.0],(.03,.028,.06)); c=c*(1-cheek*q)[:,None]+hx('#a8483c')*(cheek*q)[:,None]
            if brows: a=S(.0,.8,g(p+[sx*.004,.026,.015],(.026,.0065,.06))*1.6)*brows; c=c*(1-a[:,None])+hx(brow)*a[:,None]
        q=S(.35,.8,g(s.mouth+[0,-.002,.02],(.026,.011,.05))); c=c*(1-.75*q[:,None])+hx(lip)*.75*q[:,None]; q=g(np.array([0,(e[1]+s.mouth[1])/2-.004,s.face]),(.018,.018,.03)); c=c*(1-.22*q[:,None])+hx('#a8483c')*.22*q[:,None]; return c
    return f
isin=lambda *g:(lambda c,d,G=sum([list(x) if isinstance(x,tuple) else [x] for x in g],[]):d in G)
def pants(s,col,mat='cloth',**k): s.wear(isin('pelvis',TH,CF),mat,col,off=.012,fold=.007,cover=('pelvis',)+TH+CF,**k)
def shirt(s,col,mat='cloth',sleeve=1,flare=0,fold=.008,lv=1,**k):
    H=s.H; g=isin('neck_01','pelvis',TORSO,UA,LA) if sleeve else isin(TORSO,'pelvis')
    def sh(V):
        if flare:
            for sd in 'lr':
                a,b=s.J['lowerarm_'+sd],s.J['hand_'+sd]; d=b-a; L=np.linalg.norm(d); d/=L; t=((V-a)@d)/L; r=V-a-((V-a)@d)[:,None]*d; near=(np.linalg.norm(r,axis=1)<.12)&(t>0)&(np.sign(V[:,0])==np.sign(a[0])); f=np.clip(t,0,1.1)**1.5*flare; V=V+np.where(near[:,None],r*f[:,None]*1.6+np.array([0,-1,0])*(f*np.linalg.norm(r,axis=1)*1.3)[:,None],0)
        return V
    s.wear(lambda c,d:g(c,d) and c[1]>s.J['pelvis'][1]-.03*H and c[1]<s.J['neck_01'][1]+.028*H and (sleeve or abs(c[0])<.19*H/1.8),mat,col,off=.014,fold=fold,lv=lv,shape=sh,cover=TORSO+(UA+LA if sleeve else ()),**k)
def boots(s,col,top=.62,**k): yk=s.J['calf_r'][1]*top; s.wear(lambda c,d:d in FT or (d in CF and c[1]<yk),'leather',col,off=.021,fold=.004,rim=.03,cover=FT,**k)
def gloves(s,col,long=1):
    s.wear(lambda c,d:d in LA and np.linalg.norm(c-s.J['hand_l' if c[0]>0 else 'hand_r'])<.13*s.H/1.8*long,'leather',col,off=.024,fold=.004,rim=.02); s.skin('leather',col,cover=set(BONES)-{'hand_l','hand_r'},shape=None); s.cover|=set(HD)
def belt(s,col='#3a2616',y=.0,w=.032,buckle='#b08a4a'):
    y0=s.J['spine_01'][1]+y*s.H; s.wear(lambda c,d:abs(c[1]-y0)<w*s.H/1.8*1.3 and abs(c[0])<.2,'leather',col,off=.034,fold=.0,rim=.012,lv=1)
    if buckle: z=max(p['V'][(np.abs(p['V'][:,1]-y0)<.02)&(np.abs(p['V'][:,0])<.03)][:,2].max(initial=0) for p in s.parts[-1:]); s.box([0,y0,z+.004],(.055,.05,.014),'metal',buckle,'spine_01')
def dress(s,col,mat='cloth',y0=.01,hem=.5,flare=1.35,folds=13,A=.022,rows=16,cols=72,front=None,wpel=.0,rim=.014,jag=0,off=.02,W=None,back=0,turn=0):
    """sukně, šos nebo suknice: od pasu y0 (podíl výšky nad pánví) k lemu"""
    k=s.H/1.8; yt=s.J['pelvis'][1]+y0*s.H; yb=hem*s.H; bv=s.core(); a=np.linspace(-np.pi,np.pi,cols,endpoint=False) if front is None else np.linspace(-np.pi+0,np.pi,cols); 
    if front is not None: a=np.linspace(front,2*np.pi-front,cols)
    P=np.zeros((rows,cols,3)); ph=rng.uniform(0,6,4); c0=np.array([0,0,s.J['pelvis'][2]-.005])
    for j,t in enumerate(a+turn):
        d=np.array([np.sin(t),0,np.cos(t)]); r=.0
        for y in np.linspace(yt+.02,yt-.12*k,5):
            h=bv.ray_cast(Vector(c0+np.array([0,y,0])+d*.6),Vector(-d),.6); r=max(r,0 if h[0] is None else np.linalg.norm(np.array(h[0])-c0-[0,y,0])*(1 if y>yt-.06*k else .93))
            if y==yt+.02: r0=r
        for i in range(rows):
            v=i/(rows-1); f=np.sin(t*folds+ph[0]+1.2*np.sin(t*3+ph[1]))+.45*np.sin(t*folds*2.1+ph[2]+v*1.5); R=(r0*(1-S(0,.22,v))+r*S(0,.22,v))+off*k+(flare-1)*r*v**1.1+A*k*f*v**.7*1.0+back*max(0,-np.cos(t))*v**1.6; y=yt+(yb-yt)*v+(jag*(noise(np.array([[t*4,v,1.]]),1.7)[0]-.6) if i==rows-1 and jag else 0); P[i,j]=c0+d*R+[0,y,0]
    def wf(V):
        w=np.zeros((len(V),len(BONES))); y=V[:,1]; t=S(yt-.03*k,s.J['thigh_l'][1]-.22*k,y*1.0)*0+1-S(s.J['calf_l'][1]+.12*k,yt-.02*k,y); lr=S(-.13*k,.13*k,V[:,0]); cal=1-S(s.J['calf_l'][1]-.22*k,s.J['calf_l'][1]+.06*k,y); t=t*(1-wpel); 
        w[:,BI['pelvis']]=1-t; w[:,BI['thigh_l']]=t*lr*(1-cal*.6); w[:,BI['thigh_r']]=t*(1-lr)*(1-cal*.6); w[:,BI['calf_l']]=t*lr*cal*.6; w[:,BI['calf_r']]=t*(1-lr)*cal*.6; return w
    s.grid(P,mat,col,wf,closed=front is None,rim=rim*k)
def cloak(s,col,hem=.08,mat='cloth',w=.40,arc=2.05,A=.026,folds=8,jag=0,rows=22,cols=56,y0=None,collar=0):
    k=s.H/1.8; bv=s.core(True); yn=(s.J['neck_01'][1]+.03*k) if y0 is None else y0; yb=hem*s.H; P=np.zeros((rows,cols,3)); ph=rng.uniform(0,6,3); c0=np.array([0,0,s.J['neck_01'][2]-.012*k])
    for i in range(rows):
        v=i/(rows-1); vs=S(0,.13,v); rx=.075+(.215-.075)*vs+(w-.215)*S(.12,1,v)*.9; rz=.075+(.125-.075)*vs+(.30-.125)*S(.12,1,v); y=yn-.055*vs*k+(yb-yn+.055*k)*S(.0,1,max(0,(v-.10)/.9))**.0*max(0,(v-.10)/.9); ac=arc-.55*S(.1,.6,v)
        for j in range(cols):
            u=-1+2*j/(cols-1); t=np.pi+u*ac; f=np.sin(u*folds*2+ph[0]+1.3*np.sin(u*4+ph[1]))+.4*np.sin(u*folds*4.3+ph[2]); d=np.array([np.sin(t)*rx,0,np.cos(t)*rz])*k; p=c0+d*(1+A/.2*f*S(.1,.6,v))+[0,y,0]; 
            if jag and i==rows-1: p[1]+=jag*(noise(np.array([[u*7,1.,1.]]),1.3)[0]-.4)
            h=bv.find_nearest(Vector(p)); q=np.array(h[0]);n=np.array(h[1]); sd=(p-q)@n; 
            if sd<.018*k: p=q+n*.018*k
            P[i,j]=p
    def wf(V):
        w=np.zeros((len(V),len(BONES))); y=V[:,1]; a,b,c=(s.J[x][1] for x in ('cape1','cape2','cape3')); t1=1-S(a-.12*k,a+.03*k,y); t2=1-S(b-.05*k,b+.16*k,y); t3=1-S(c-.05*k,c+.18*k,y); w[:,BI['spine_03']]=1-t1; w[:,BI['cape1']]=t1*(1-t2); w[:,BI['cape2']]=t2*(1-t3); w[:,BI['cape3']]=t3; return w
    s.grid(P,mat,col,wf,rim=.012*k)
def hood(s,col,mat='cloth',deep=.35,peak=.25):
    k=s.H/1.8; n,m=16,34; P=np.zeros((n,m,3)); h=s.hh*1.32
    for i in range(n):
        v=i/(n-1); ph=v*np.pi*.86
        for j in range(m):
            u=-1+2*j/(m-1); op=np.pi*(.80 if v<.75 else .80+.12*(v-.75)/.25); t=np.pi+u*op; r=np.sin(ph)**.8 if v<.6 else 1.0+.25*(v-.6); p=np.array([np.sin(t)*r*.88,np.cos(ph)*1.12-max(0,v-.75)*.5,np.cos(t)*r*1.0+deep*(abs(u)**6)*(np.sin(ph))]); p[2]-=peak*max(0,1-v*3.2); p[1]+=peak*.55*max(0,1-v*3.2); p*=1+.035*np.sin(u*9+v*5); P[i,j]=s.hc+p*h
    s.grid(P,mat,col,lambda V:(lambda t:sum((np.outer(a,np.eye(len(BONES))[BI[b]]) for a,b in ((t,'head'),(1-t,'neck_01')))))(S(s.hc[1]-s.hh*1.5,s.hc[1]-s.hh*.6,V[:,1])),rim=.012*k)
def mantle(s,col,mat='cloth',L=.16,A=.012,jag=0,w=1.): # pelerína přes ramena
    s.wear(lambda c,d:d in TORSO+UA+('neck_01',) and c[1]>s.J['spine_03'][1]+.10*s.H/1.8 and c[1]<s.J['neck_01'][1]+.03 and (d not in UA or np.linalg.norm(c-s.J['upperarm_l' if c[0]>0 else 'upperarm_r'])<L*s.H/1.8),mat,col,off=.036*w,fold=A,rim=.018)
def fur(s,col,n=130,L=.12,mat=None): # kožešina na ramenou
    p=s.parts[-1]; V=p['V']; i=rng.choice(len(V),n); s.collide(); s.hair(col,L=L,n=n,w=.05,cap=False,openface=False,roots=V[i],boneend='spine_03',segs=3,grav=.5,lift=.3,curl=.3); q=s.parts[-1]; q['W']=s.wt(q['V'])
prop=lambda s,y:s.J['prop']+np.array([0,y,0])
def staff(s,L0,L1,col='#5a4028',r=.018,knots=.012,crook=0):
    ys=np.linspace(-L0,L1,16); P=[prop(s,y)+np.array([np.sin(y*5)*.012,0,np.cos(y*4)*.01]) for y in ys]; s.tube(P,[r*(1.15-.25*i/15) for i in range(16)],'wood',col,'prop',bump=knots); return P[-1]
def flowers(s,y=.75,col='#f4eef2',n=9,r=.03):
    for i in range(n):
        a=i/n*2*np.pi; q=s.hc+s.hh*np.array([np.sin(a)*.80,y+.10*np.cos(a)*-1,np.cos(a)*.98])
        for l in range(6): t=l/6*2*np.pi; d=norm(np.array([np.sin(a),.5,np.cos(a)])); e=norm(np.cross(d,[0,1,0])); f=np.cross(d,e); o=e*np.cos(t)+f*np.sin(t); s.tube([q,q+o*r*.6+d*r*.4,q+o*r+d*r*.9],[r*.12,r*.34,r*.05],'cloth',col,'head',n=5,flat=.35)
        s.lathe([(0,.008),(r*.25,.004),(0,-.004)],'cloth','#d8b23a','head',c=q+norm(np.array([np.sin(a),.5,np.cos(a)]))*r*.35,n=6)
B={}
def hero(f): B[f.__name__]=f; return f
@hero
def krakonos():
    s=Hero('krakonos',M('male','old','max','average',head__head_rectangular=.6,nose__nose_volume_incr=.8,nose__nose_hump_incr=.7),1.98,grip='r',seed=3); pants(s,'#4a3a28','leather'); boots(s,'#33241a',.7); shirt(s,'#5c6040',fold=.01); dress(s,'#565a3b',hem=.36,flare=1.25,folds=11); belt(s,'#33220f',w=.045); s.skin('skin',skincol('#a9785c',brow='#c9c4b8')); s.eyes('#4a6a78')
    cloak(s,'#4c6238',hem=.07,A=.03); mantle(s,'#3b3527','leather',L=.15); fur(s,'#6b5a44',150,.13); s.hair('#c9c5ba',L=.30,n=90,curl=.25); s.beard('#d6d2c6',L=.42,n=110,w=.05)
    c=s.hc+[0,s.hh*.52,-.01]; s.lathe([(0,.21),(.03,.205),(.07,.16),(.088,.08),(.103,.02),(.112,.0),(.17,-.012),(.225,-.03),(.232,-.036),(.17,-.022),(.10,-.008)],'leather','#3a2c1c','head',c=c,n=28,tilt=-.12,bump=.03,sq=(1,1.08)); s.lathe([(.108,.035),(.117,.03),(.12,.004),(.112,.0)],'leather','#7a5a2a','head',c=c,n=28,tilt=-.12,sq=(1,1.08))
    s.tube([c+[.10,.02,-.02],c+[.14,.16,-.07],c+[.15,.30,-.17]],[.012,.026,.004],'cloth','#a8432c','head',n=6,flat=.18); t=staff(s,1.12,.78,r=.026,knots=.03); s.tube([t,t+[.04,.08,.03],t+[-.02,.15,.05],t+[-.08,.12,.0],t+[-.06,.04,-.03]],[.03,.034,.03,.02,.008],'wood','#5a4028','prop',bump=.02); return s
@hero
def vodnik():
    s=Hero('vodnik',M('male','old','average','average',head__head_oval=.8,nose__nose_point_down=.8,nose__nose_scale_vert_incr=.6,mouth__mouth_scale_horiz_incr=.6),1.78,seed=4); pants(s,'#5a4632'); boots(s,'#1f2a22',.5); shirt(s,'#2a7048',fold=.006); dress(s,'#27684a',y0=.02,hem=.27,flare=1.3,front=.14,folds=9,A=.02); belt(s,'#c9a24a',w=.02,buckle=None); s.skin('wet',skincol('#7f9f70',lip='#4f6a4a',cheek=.0,brow='#24402c')); s.eyes('#d8c23a',white='#cfd6a0')
    s.wear(lambda c,d:d in TORSO and abs(c[0])<.035 and c[2]>0 and c[1]<s.J['neck_01'][1]-.0,'cloth','#d8d2b4',off=.026,fold=.003,rim=.004); s.hair('#2c5a38',L=.42,n=120,curl=.1,w=.05); s.beard('#3a6a40',L=.13,n=34,w=.035,wide=.30)
    c=s.hc+[0,s.hh*.56,-.012]; s.lathe([(0,.225),(.095,.222),(.103,.215),(.098,.10),(.097,.03),(.10,.0),(.15,-.004),(.172,.012),(.176,.006),(.15,-.012),(.095,-.008)],'felt','#1b2420','head',c=c,n=30,tilt=-.10,sq=(1,1.1)); s.lathe([(.099,.055),(.107,.05),(.107,.008),(.10,.004)],'team','#ffffff','head',c=c,n=30,tilt=-.10,sq=(1,1.1))
    for i,(cl,x) in enumerate((('#b8402f',.07),('#d8c48a',.095),('#2f6aa8',.115))): s.tube([c+[x,.02,-.09],c+[x+.03,-.08,-.14],c+[x+.02,-.22,-.15],c+[x+.05,-.36-.05*i,-.17]],[.013,.017,.018,.016],'cloth',cl,'hair1',n=5,flat=.15)
    m=s.mouth+[.012,-.002,.02]; s.tube([m,m+[.02,-.02,.07],m+[.028,-.02,.11]],.0045,'wood','#2a1a10','head',n=6); s.lathe([(0,0),(.012,.0),(.017,.015),(.016,.035),(.011,.035),(.010,.02)],'wood','#6b3a20','head',c=m+[.028,-.03,.115],n=10); t=staff(s,.95,.62,'#4a3a2a',.017,.012); s.lathe([(0,-.05),(.036,-.03),(.05,.0),(.036,.034),(0,.05)],'glass','#6fd3ff','prop',c=t+[0,.05,0],n=14); return s
@hero
def rusalka():
    s=Hero('rusalka',M('female','young','average','min',head__head_oval=.7),1.72,grip='',seed=5); s.J_float=1; shirt(s,'#3f7f8c',sleeve=0,fold=.005,mat='silk'); dress(s,'#3c7a88','silk',y0=.045,hem=.03,flare=2.0,folds=15,A=.035,jag=.10,off=.012,back=.22); s.skin('wet',skincol('#a3ab98',lip='#8a5a62',cheek=.12,brow='#2c4a3a')); s.eyes('#2f9a8a'); dress(s,'#7fb0ae','silk',y0=.05,hem=.30,flare=1.7,folds=9,A=.03,jag=.12,off=.022,back=.1); belt(s,'#d8d2b0',y=.03,w=.014,buckle=None)
    s.hair('#2f4a34',L=.95,n=210,w=.06,grav=.75,curl=.22,segs=9); flowers(s,.62); s.collide(); return s
@hero
def mlok():
    s=Hero('mlok',M('male','young','max','max'),1.86,seed=6); k=s.H/1.8; sal=lambda V,q:np.where((V[:,2]>.06)[:,None]&(np.abs(V[:,0])<.12)[:,None],hx('#55524a'),hx('#23272c')); s.skin('salam',sal,keep=lambda c,d:d!='head' and c[1]<s.J['neck_01'][1]+.05); hc=s.J['head']+[0,.03,.05]
    a=np.linspace(0,2*np.pi,26,endpoint=False); P=[]; 
    for z,rx,ry,y in ((-.20,.02,.02,-.06),(-.15,.11,.09,-.04),(-.06,.155,.11,.0),(.04,.17,.105,.02),(.13,.168,.085,.015),(.21,.14,.062,.0),(.255,.09,.038,-.012),(.275,.02,.01,-.02)): P.append([[np.cos(t)*rx,y+np.sin(t)*ry*(1 if np.sin(t)>0 else .8)-(.016 if abs(np.sin(t))<.16 and z>.0 else 0),z] for t in a])
    s.grid(np.array(P)*k+hc,'salam',lambda V=None:0 if V is None else 0,s.one(26*8,'head'),closed=True) if 0 else s.grid(np.array(P)*k+hc,'salam','#23272c',s.one(26*8,'head'),closed=True)
    for x in (1,-1):
        s.lathe([(0,.042),(.022,.036),(.04,.012),(.038,-.02)],'eye','#e8b820','head',c=hc+np.array([x*.10,.085,.10])*k,n=14,R=rot([1,0,0],.6)@rot([0,0,1],-x*.7),var=0); s.box(hc+np.array([x*.122,.112,.122])*k,(.008,.03,.012),'eye','#0a0a08','head',R=rot([0,0,1],-x*.6)); 
        for j in range(3): b=hc+np.array([x*.135,.02-.05*j,-.09])*k; s.tube([b,b+np.array([x*.09,.05-.03*j,-.05])*k,b+np.array([x*.17,.04-.05*j,-.10])*k],[.02*k,.014*k,.003],'wet','#a8362c','head',n=6)
    T=[s.J['tail1']+[0,.02,.05],s.J['tail1'],(s.J['tail1']+s.J['tail2'])/2,s.J['tail2'],(s.J['tail2']+s.J['tail3'])/2,s.J['tail3'],s.J['tail3']+[0,-.06,-.22],s.J['tail3']+[0,-.05,-.42]]
    def tw(V):
        w=np.zeros((len(V),len(BONES))); z=-V[:,2]; a,b,c=(-s.J[x][2] for x in ('tail1','tail2','tail3')); t2=S(a+.05,b+.05,z);t3=S(b+.05,c+.05,z); w[:,BI['tail1']]=1-t2; w[:,BI['tail2']]=t2*(1-t3); w[:,BI['tail3']]=t3; return w
    s.tube(T,[.10,.125,.115,.10,.08,.06,.04,.008],'salam','#23272c',W=tw,n=12); dress(s,'#4a3a2a','leather',y0=-.01,hem=.38,flare=1.2,folds=8,A=.012,jag=.08); belt(s,'#2c2016',w=.05); s.wear(lambda c,d:d in ('clavicle_r','upperarm_r','spine_03') and c[0]<-.10 and c[1]>s.J['upperarm_r'][1]-.09,'metal','#6f7f8a',off=.04,fold=.008,rim=.02); s.wear(lambda c,d:d in LA,'leather','#3a2a1c',off=.02,fold=.004)
    s.tube([prop(s,-.18),prop(s,.1),prop(s,.45),prop(s,1.0),prop(s,1.35)],.022,'wood','#4a3826','prop',bump=.01); s.tube([prop(s,1.28),prop(s,1.42),prop(s,1.75),prop(s,1.98)],[.03,.075,.04,.002],'ice','#bfe6f5','prop',n=5,flat=.4,ao=False); s.tube([prop(s,-.18),prop(s,-.75)],.022,'wood','#4a3826','prop'); return s
@hero
def rarach():
    s=Hero('rarach',M('male','young','max','min',head__head_triangular=.9,chin__chin_triangle=1,nose__nose_point_down=.9,ears__l_ear_shape_pointed=1,ears__r_ear_shape_pointed=1) if os.path.exists(D+'targets/ears/l-ear-shape-pointed.target.gz') else M('male','young','max','min',head__head_triangular=.9,chin__chin_triangle=1,nose__nose_point_down=.9),1.7,grip='',seed=7); s.skin('lava',skincol('#34120e',lip='#2a0a08',cheek=0,brow='#1a0806',dark=.6)); s.eyes('#ffd060','glow','#ff9a2a'); 
    for x in (1,-1): b=s.hc+s.hh*np.array([x*.52,.72,.38]); s.tube([b-[0,.02,.02],b+[x*.03,.05,.02],b+[x*.075,.11,-.01],b+[x*.085,.18,-.07],b+[x*.06,.24,-.12]],[.027,.026,.02,.012,.002],'horn','#2c221c','head',n=9,bump=.006)
    dress(s,'#3a2620','cloth',y0=-.005,hem=.33,flare=1.25,folds=9,A=.018,jag=.12); belt(s,'#6a4a2a',w=.035); s.wear(lambda c,d:d in LA,'metal','#5a4636',off=.014,fold=.0,rim=.01); s.hair('#ff8a2a',L=.30,n=130,w=.05,grav=-.95,curl=.35,cap=False,openface=False,lift=.9); s.parts[-1]['mat']='ember'
    T=[s.J['tail1'],s.J['tail1']+[0,-.10,-.08],s.J['tail2'],s.J['tail3'],s.J['tail3']+[0,.10,-.12],s.J['tail3']+[0,.2,-.14]]
    s.tube(T,[.03,.026,.02,.015,.012,.003],'lava','#4a1610',W=lambda V:(lambda z:np.stack([z*0]*BI['tail1']+[1-S(.1,.25,z),S(.1,.25,z)*(1-S(.28,.42,z)),S(.28,.42,z)],1))(-V[:,2]),n=8); return s
@hero
def ohnivec():
    s=Hero('ohnivec',M('male','young','max','max',head__head_square=.8,chin__chin_width_incr=.8),2.0,seed=8); pants(s,'#2c2420','leather'); boots(s,'#1c1614',.75); s.skin('lava',skincol('#2e1e19',lip='#2a120c',cheek=0,brow='#140c08',dark=.5)); s.eyes('#ffd060','glow','#ff9a2a'); s.wear(lambda c,d:(d in TORSO+('pelvis',) and c[2]>-.0 and abs(c[0])<.13 and c[1]<s.J['spine_03'][1]+.13),'leather','#4a3020',off=.03,fold=.006,rim=.012); dress(s,'#46301f','leather',y0=.0,hem=.30,flare=1.18,front=None,folds=5,A=.010); belt(s,'#20160e',w=.055,buckle='#8a6a3a'); gloves(s,'#33241a',1.5)
    for sd,x in (('l',1),('r',-1)): s.wear(lambda c,d,sd=sd:d in ('clavicle_'+sd,'upperarm_'+sd) and c[1]>s.J['upperarm_'+sd][1]-.10 and abs(c[0])>.13,'metal','#4a4642',off=.045,fold=.004,rim=.02); 
    s.wear(lambda c,d:d in TORSO and abs(abs(c[0])-.085)<.022 and c[1]>s.J['spine_03'][1]+.05,'leather','#241910',off=.038,fold=0,rim=.01); s.beard('#ff7a1f',L=.26,n=90,w=.05); s.parts[-1]['mat']='ember'; s.hair('#ff8a2a',L=.16,n=80,w=.045,grav=-.6,curl=.4,cap=True,openface=False,lift=.8); s.parts[-1]['mat']='ember'
    s.tube([prop(s,-.30),prop(s,.2),prop(s,.72)],.021,'wood','#3f2a1a','prop',bump=.006); s.box(prop(s,.74),(.34,.17,.17),'metal','#5c5a58','prop',bev=.14); s.box(prop(s,.74)+[.18,0,0],(.03,.19,.19),'metal','#7a7672','prop',bev=.2); s.box(prop(s,.74)-[.18,0,0],(.03,.19,.19),'glow','#ff7a2a','prop',bev=.2); return s
@hero
def svetlonos():
    s=Hero('svetlonos',M('male','old','min','min'),1.86,seed=9); boots(s,'#2a2320',.7); shirt(s,'#4a4152',flare=.75,fold=.011); dress(s,'#5a4e66',y0=.02,hem=.045,flare=1.55,folds=13,A=.028,jag=.07); s.skin('skin',skincol('#6a5446',brows=0,dark=.7)); s.eyes('#ffe08a','glow','#ffc04a'); belt(s,'#6a4a2a',w=.02,buckle=None); mantle(s,'#3a3342',L=.17,A=.014); hood(s,'#3a3342',deep=.42,peak=.4); cloak(s,'#554a62',hem=.05,A=.03,jag=.10); t=staff(s,1.05,.95,'#4a3622',.019,.018)
    s.tube([t-[0,.02,0],t+[0,.06,.06],t+[0,.07,.16],t+[0,.02,.22]],[.017,.016,.013,.008],'wood','#4a3622','prop',bump=.006); c=t+[0,-.17,.22]
    for i in range(4): a=i*np.pi/2+.785; s.tube([c+[np.cos(a)*.052,-.01,np.sin(a)*.052],c+[np.cos(a)*.047,.13,np.sin(a)*.047]],.005,'metal','#6a5638','prop',n=5)
    s.lathe([(0,.205),(.01,.20),(.02,.17),(.072,.135),(.07,.125),(0,.13)],'metal','#6a5638','prop',c=c,n=12); s.lathe([(0,0),(.066,0),(.07,-.012),(.05,-.028),(0,-.03)],'metal','#6a5638','prop',c=c,n=12); s.lathe([(0,.0),(.022,.012),(.03,.04),(.018,.08),(0,.12)],'glow','#ffd070','prop',c=c,n=10,var=0); return s
@hero
def hejkal():
    s=Hero('hejkal',M('male','young','average','min',head__head_scale_vert_incr=.8,head__head_invertedtriangular=.6),2.02,grip='',seed=10); br=lambda V:V+norm(V-np.array([0,1,0])*V[:,1:2])*((noise(V*np.array([1,.25,1]),24)-.45)*.03)[:,None]; s.skin('bark',lambda V,q:np.where((noise(V,6)>.60)[:,None],hx('#4f5a2c'),hx('#5a4632')),shape=br); s.eyes('#d8ff7a','glow','#a8e04a'); k=1.1
    for x in (1,-1):
        b=s.hc+s.hh*np.array([x*.42,.86,.12]); m=[b-[0,.03,0],b+[x*.07,.12,-.02],b+[x*.17,.24,-.05],b+[x*.20,.40,-.02],b+[x*.15,.55,.03]]; s.tube(m,[.024,.021,.018,.013,.003],'horn','#8a7354','head',n=8,bump=.008)
        for i,d in ((1,[x*.03,.10,.12]),(2,[x*.16,.07,.05]),(3,[x*.13,.10,-.04]),(2,[x*-.02,.13,.10])): p=np.array(m[i]); s.tube([p,p+np.array(d)*.6,p+np.array(d)+[0,.05,0]],[.014,.010,.002],'horn','#8a7354','head',n=6,bump=.004)
    s.hair('#5f7a34',L=.42,n=150,w=.06,curl=.4); s.beard('#6a7f3c',L=.36,n=80,w=.05); u=np.unique([i for f in BG['body'] for i in f]); R=s.V[u[np.isin(s.dom[u],TORSO+UA)&(s.V[u][:,1]>s.J['upperarm_l'][1]-.06)]]; s.hair('#55702f',L=.26,n=170,w=.06,cap=False,openface=False,roots=R,boneend='spine_03',curl=.4,lift=.5); s.parts[-1]['W']=s.wt(s.parts[-1]['V']); R=s.V[u[(np.abs(s.V[u][:,1]-s.J['pelvis'][1]-.02)<.03)&np.isin(s.dom[u],('pelvis','spine_01')+TH)]]; s.hair('#5a6a30',L=.55,n=170,w=.075,cap=False,openface=False,roots=R,boneend='pelvis',curl=.3,lift=.35); q=s.parts[-1]; q['W']=s.wt(q['V']); s.wear(lambda c,d:d in LA,'cloth','#5a4a2c',off=.012,fold=.012,rim=.01); return s
@hero
def permonik():
    s=Hero('permonik',M('male','old','max','max',head__head_square=.7,nose__nose_volume_incr=1.,nose__nose_scale_horiz_incr=.9),1.8,seed=11); V=s.V
    # trpasličí proporce: kratší nohy, větší hlava
    kn=s.J['pelvis'][1]; f=lambda y:np.where(y<kn,y*.60,y-kn*.40); 
    def dw(P): P=np.array(P,float); q=P.copy(); q[...,1]=f(P[...,1]); q[...,0]*=1.12; q[...,2]*=1.12; return q
    hw=s.W[:,BI['head']][:,None]; hc0=dw(s.J['head']); s.V=dw(V); s.V=s.V*(1-hw)+((s.V-hc0)*1.28+hc0)*hw; s.J={b:dw(j) for b,j in s.J.items()}
    for g in ('helper-l-eye','helper-r-eye'): pass
    s.palm={a:dw(b) for a,b in s.palm.items()}; u=np.unique([i for q in BG['body'] for i in q]); hv=s.V[u[s.dom[u]=='head']]; s.hc=(hv.min(0)+hv.max(0))/2; s.hc[0]=0; s.hh=(hv[:,1].max()-hv[:,1].min())/2; s.eye=s.V[np.unique([i for q in BG['helper-l-eye'] for i in q])].mean(0); s.mouth=s.V[np.unique([i for q in BG['helper-upper-teeth'] for i in q])].mean(0); s.face=hv[:,2].max(); s.top=hv[:,1].max(); s.H=1.45; s.kd=KDTree(len(s.kv)); [s.kd.insert(Vector(s.V[i]),j) for j,i in enumerate(s.kv)]; s.kd.balance()
    pants(s,'#3c342a'); boots(s,'#2a1e14',.95); shirt(s,'#5a4a3a',fold=.009); dress(s,'#4c3a2a','leather',hem=.24,flare=1.12,folds=7,A=.012); belt(s,'#241810',w=.07,buckle='#c8a04a'); gloves(s,'#3a2a1c'); s.skin('skin',skincol('#b98264',cheek=.5,brow='#8a4a26')); s.eyes('#3a5a4a'); mantle(s,'#ffffff','team',L=.12); hood(s,'#ffffff','team',deep=.10,peak=.75); s.beard('#8f4a22',L=.42,n=130,w=.06,wide=.7)
    e=s.hc+[0,s.hh*.92,s.hh*1.28]; s.lathe([(0,.02),(.03,.02),(.034,.0),(.03,-.03),(0,-.03)],'metal','#8a6a3a','head',c=e,n=14,R=rot([1,0,0],1.3)); s.lathe([(0,.026),(.024,.022)],'glow','#ffe2a0','head',c=e+[0,.004,.014],n=12,R=rot([1,0,0],1.3),var=0); s.lathe([(0,.16),(.06,.15),(.085,.1),(.09,.0),(.06,-.05),(0,-.06)],'leather','#5a4026','spine_03',c=s.J['spine_03']+[0,-.02,-.24],n=14,sq=(1.5,.8),bump=.03)
    s.tube([prop(s,-.30),prop(s,.55)],.019,'wood','#5a4028','prop',bump=.008); p=prop(s,.52); s.tube([p+[0,-.10,-.34],p+[0,.0,-.18],p,p+[0,.0,.18],p+[0,-.10,.34]],[.004,.022,.03,.022,.004],'metal','#7c8288','prop',n=6); return s
@hero
def meluzina():
    s=Hero('meluzina',M('female','young','average','min',head__head_oval=.9),1.74,grip='',seed=12); shirt(s,'#8fa8a0',sleeve=1,flare=1.1,fold=.012); s.wear(lambda c,d:d in TORSO and c[1]<s.J['upperarm_l'][1]-.02,'leather','#2f5a58',off=.034,fold=.003,rim=.014); mantle(s,'#6f9c96','cloth',L=.13,A=.016,w=1.25); dress(s,'#98a69e','silk',y0=.05,hem=.02,flare=2.1,folds=17,A=.036,jag=.16,off=.012,back=.35); s.skin('skin',skincol('#c39c84',lip='#a85a56',brow='#b09468')); s.eyes('#4aa0a8'); belt(s,'#b8a468',y=.035,w=.013,buckle=None); cloak(s,'#a9cfc8',hem=.16,mat='silk',A=.035,jag=.22,arc=1.5); s.hair('#d8c79a',L=.80,n=210,w=.055,grav=.55,curl=.30,wind=[.1,-.75,-.75],segs=9); s.lathe([(.098,.012),(.102,.0),(.098,-.004)],'metal','#d8c27a','head',c=s.hc+[0,s.hh*.42,0],n=26,sq=(.86,1.06),tilt=-.15); return s
@hero
def polednice():
    s=Hero('polednice',M('female','old','average','min',head__head_diamond=.6,nose__nose_hump_incr=.6),1.76,seed=13); boots(s,'#4a3526',.4); shirt(s,'#b0a68f',flare=.35,fold=.009); dress(s,'#a3977d',y0=.02,hem=.10,flare=1.6,folds=13,A=.028,jag=.05); s.skin('skin',skincol('#a8795c',brow='#6a5a4a',dark=.55,cheek=.1)); s.eyes('#ffe9a0','glow','#ffd070'); s.wear(lambda c,d:d in TORSO and c[1]<s.J['spine_03'][1]+.12,'leather','#7a2f24',off=.026,fold=.004,rim=.012); dress(s,'#8f3527',y0=.015,hem=.20,flare=1.42,front=2.55,turn=np.pi,folds=5,A=.012,off=.035); belt(s,'#d0a850',w=.02,buckle=None); s.hair('#8f877a',L=.45,n=70,curl=.35,front=.02); hood(s,'#ffffff','team',deep=-.02,peak=.05)
    s.tube([prop(s,-.09),prop(s,.10)],.018,'wood','#5a3c24','prop'); a=np.linspace(-.3,3.5,16); s.tube([prop(s,.10)]+[prop(s,.36)+[0,-np.cos(t)*.25*(1),np.sin(t)*.25+.02] for t in a],[.012]+[.030*(1-.9*(i/15)**2) for i in range(16)],'steel','#b8c0c6','prop',n=6,flat=.16); return s
@hero
def bilapani():
    s=Hero('bilapani',M('female','young','average','min'),1.80,grip='',seed=14); shirt(s,'#9ba0b0',flare=.9,fold=.012); s.wear(lambda c,d:d in TORSO and c[1]<s.J['upperarm_l'][1]-.02,'cloth','#5d6788',off=.034,fold=.003,rim=.014); mantle(s,'#b4b8c8','cloth',L=.13,A=.016,w=1.25); dress(s,'#9da1ae','silk',y0=.04,hem=.015,flare=1.9,folds=17,A=.032,off=.012,back=.45); s.skin('skin',skincol('#b0aaac',lip='#9a6a70',brow='#7a7468',cheek=.1)); s.eyes('#7f93d8'); belt(s,'#c8b070',y=.02,w=.016,buckle='#d8c27a'); s.hair('#c8c4b8',L=.6,n=120,curl=.12,grav=.8); 
    k=1; c=s.hc+[0,s.hh*.70,-.005]; s.lathe([(.090,.028),(.094,.026),(.097,.0),(.092,-.004)],'gold','#d8b45a','head',c=c,n=28,sq=(.9,1.1),tilt=-.1); [s.tube([c+[np.sin(t)*.085,.02,np.cos(t)*.103],c+[np.sin(t)*.092,.085 if i%2 else .06,np.cos(t)*.112]],[.012,.002],'gold','#d8b45a','head',n=5) for i,t in enumerate(np.linspace(0,2*np.pi,12,endpoint=False))]
    cloak(s,'#a8acba',hem=.02,mat='veil',A=.03,arc=1.55,w=.36,y0=s.hc[1]+s.hh*.35); q=s.parts[-1]; t=S(s.J['neck_01'][1],s.hc[1],q['V'][:,1])[:,None]; q['W']=q['W']*(1-t)+s.one(len(t),'head')*t; [s.tube([s.J['spine_01']+[.13,.0,.10],s.J['spine_01']+[.14,-.10-.02*i,.12+.01*i]],.004,'metal','#c8b070','pelvis',n=5) for i in range(3)]; return s
# vojáci na linkách
def soldier(kind):
    s=Hero(kind,M('male','young','average','average'),1.75,seed=20); boots(s,'#2c2018',.8,lv=0,dec=.3); s.wear(isin(TH,CF,'pelvis'),'leather','#4a3c2c',off=.01,fold=.004,lv=0,dec=.3,rim=0,cover=('pelvis',)+TH+CF); s.wear(lambda c,d:d in TORSO+UA+LA+('neck_01',) and c[1]<s.J['neck_01'][1]+.02,'cloth' if kind=='mage' else 'mail','#55504a' if kind=='mage' else '#6a6c70',off=.014,fold=.004,lv=0,dec=.3,rim=0,cover=TORSO+UA+LA); s.cover|={'neck_01'}
    s.skin('skin',skincol('#b08468'),dec=.05); 
    if kind=='guard':
        s.wear(lambda c,d:d in TORSO+('pelvis',) and abs(c[0])<.19,'team','#ffffff',off=.028,fold=.004,lv=0,dec=.3,rim=.01); dress(s,'#ffffff','team',y0=.02,hem=.33,flare=1.2,folds=7,A=.014,rows=6,cols=26,rim=0); belt(s,'#2a1c10',w=.03); s.lathe([(0,.135),(.05,.12),(.09,.07),(.112,.0),(.116,-.04),(.15,-.05),(.152,-.056),(.11,-.05)],'metal','#80858a','head',c=s.hc+[0,s.hh*.42,0],n=16,sq=(.95,1.12)); s.wear(lambda c,d:d in ('clavicle_l','clavicle_r')+UA and c[1]>s.J['upperarm_r'][1]-.06 and abs(c[0])>.14,'metal','#7a7f84',off=.04,fold=0,lv=0,rim=.015)
        s.box(prop(s,.42),(.045,.62,.010),'steel','#c0c6cc','prop',bev=.4); s.box(prop(s,.09),(.17,.022,.03),'metal','#8a6a3a','prop'); s.tube([prop(s,-.09),prop(s,.09)],.014,'leather','#2a1c10','prop',n=6); c=s.J['lowerarm_l']*.45+s.J['hand_l']*.55+[.07,0,.02]; R=rot([0,0,1],-1.571)@np.eye(3); s.lathe([(0,.045),(.04,.040),(.06,.024),(.22,.012),(.235,.0),(.22,-.008),(0,-.004)],'team','#ffffff','lowerarm_l',c=c,n=18,R=rot([0,1,0],-.3)@rot([0,0,1],-1.571+.5)); s.lathe([(0,.058),(.035,.05),(.055,.026)],'metal','#80858a','lowerarm_l',c=c,n=12,R=rot([0,1,0],-.3)@rot([0,0,1],-1.571+.5))
    else:
        dress(s,'#ffffff','team',y0=.02,hem=.07,flare=1.5,folds=9,A=.022,rows=7,cols=30,rim=0); mantle(s,'#ffffff','team',L=.14); hood(s,'#3a342e',deep=.25,peak=.3); belt(s,'#2a1c10',w=.025); t=staff(s,1.0,.75,r=.017); s.lathe([(0,-.09),(.05,-.01),(.045,.03),(0,.12)],'teamglow','#ffffff','prop',c=t+[0,.08,0],n=6,var=0)
    return s
if __name__=='__main__':
    only=sys.argv[1:]
    for n,f in B.items():
        if not only or n in only: f().save(OUT+f'h_{n}.glb')
    for k in ('guard','mage'):
        if not only or k in only: soldier(k).save(OUT+f'c_{k}.glb',ao=16)
