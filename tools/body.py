"""Stavebnice postav: tělo a kostra z MakeHuman (CC0), oblečení, vlasy a zbraně vytvořené v kódu, výstup GLB."""
import bpy, bmesh, numpy as np, json, gzip, struct, os
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from mathutils import Vector
D='/tmp/as/mpfb/src/mpfb/data/'
rng=np.random.default_rng(1)
def _obj():
    V=[];G={};c=None
    for l in open(D+'3dobjs/base.obj'):
        if l[:2]=='v ': V.append([float(x) for x in l.split()[1:4]])
        elif l[:2]=='g ': c=l.split()[1]; G.setdefault(c,[])
        elif l[:2]=='f ': G[c].append([int(x.split('/')[0])-1 for x in l.split()[1:]])
    return np.array(V),G
BV,BG=_obj(); RIG=json.load(open(D+'rigs/standard/rig.game_engine.json')); RIG=RIG.get('bones',RIG); WG=json.load(open(D+'rigs/standard/weights.game_engine.json'))['weights']
BONES=['pelvis','spine_01','spine_02','spine_03','neck_01','head','clavicle_l','upperarm_l','lowerarm_l','hand_l','clavicle_r','upperarm_r','lowerarm_r','hand_r','thigh_l','calf_l','foot_l','thigh_r','calf_r','foot_r','cape1','cape2','cape3','hair1','prop','tail1','tail2','tail3']
PAR={'pelvis':None,'spine_01':'pelvis','spine_02':'spine_01','spine_03':'spine_02','neck_01':'spine_03','head':'neck_01','cape1':'spine_03','cape2':'cape1','cape3':'cape2','hair1':'head','prop':'hand_r','tail1':'pelvis','tail2':'tail1','tail3':'tail2'}
for s in 'lr': PAR.update({f'clavicle_{s}':'spine_03',f'upperarm_{s}':f'clavicle_{s}',f'lowerarm_{s}':f'upperarm_{s}',f'hand_{s}':f'lowerarm_{s}',f'thigh_{s}':'pelvis',f'calf_{s}':f'thigh_{s}',f'foot_{s}':f'calf_{s}'})
BI={b:i for i,b in enumerate(BONES)}
def target(n):
    d=np.zeros_like(BV)
    for l in gzip.open(D+'targets/'+n+'.target.gz','rt'):
        p=l.split()
        if len(p)==4 and p[0][0]!='#': d[int(p[0])]=[float(x) for x in p[1:]]
    return d
def hx(c): c=c.lstrip('#'); return np.array([int(c[i:i+2],16)/255 for i in (0,2,4)])
def lin(c): return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def norm(v): return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-9)
def rot(axis,a):
    x,y,z=norm(np.array(axis,float)); c,s=np.cos(a),np.sin(a); C=1-c
    return np.array([[c+x*x*C,x*y*C-z*s,x*z*C+y*s],[y*x*C+z*s,c+y*y*C,y*z*C-x*s],[z*x*C-y*s,z*y*C+x*s,c+z*z*C]])
_L=rng.uniform(0,1,(32,32,32))
def noise(p,s=1.):
    p=np.asarray(p)*s+100; i=np.floor(p).astype(int); f=p-i; f=f*f*(3-2*f); r=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1): r=r+_L[(i[...,0]+a)&31,(i[...,1]+b)&31,(i[...,2]+c)&31]*(f[...,0] if a else 1-f[...,0])*(f[...,1] if b else 1-f[...,1])*(f[...,2] if c else 1-f[...,2])
    return r
class Hero:
    def __init__(s,name,T,H=1.8,grip='r',seed=1):
        global rng; rng=np.random.default_rng(seed); s.name=name; V=BV.copy()
        for t,w in T.items(): V+=target(t)*w
        bod=np.unique([i for f in BG['body'] for i in f]); lo=V[bod,1].min(); hi=V[bod,1].max(); V[:,1]-=lo; V*=H/(hi-lo); s.V=V; s.H=H
        J={}
        for b,d in RIG.items():
            for e in ('head','tail'):
                q=d[e]; st=q['strategy']; vi=np.unique([i for f in BG[q['cube_name']] for i in f]) if st=='CUBE' else (q['vertex_indices'] if 'vertex_indices' in q else [q['vertex_index']]); J[(b,e)]=V[vi].mean(0)
        s.JJ=J; n=len(V); full={b:np.zeros(n) for b in RIG}
        for b,l in WG.items():
            for i,w in l: 
                if i<n: full[b][i]=w
        for sd in 'lr': s._curl(full,sd,1.15 if sd in grip else .38)
        W=np.zeros((n,len(BONES)))
        for b,w in full.items():
            t=b
            if t in ('Root',): t='pelvis'
            if any(t.startswith(k) for k in ('index','middle','ring','pinky','thumb')): t='hand_'+t[-1]
            if t.startswith('ball'): t='foot_'+t[-1]
            W[:,BI[t]]+=w
        W[W.sum(1)<1e-3,BI['head']]=1; s.W=W/W.sum(1,keepdims=True); s.dom=np.array(BONES)[s.W.argmax(1)]
        s.J={b:s.JJ[(b,'head')] for b in BONES if (b,'head') in s.JJ}; h=s.J; s.top=V[bod,1].max(); s.sole=0
        hv=V[bod[s.dom[bod]=='head']]; s.hc=(hv.min(0)+hv.max(0))/2; s.hc[0]=0; s.hh=(hv[:,1].max()-hv[:,1].min())/2; gc=lambda g:V[np.unique([i for f in BG[g] for i in f])].mean(0); s.eye=gc('helper-l-eye'); s.mouth=gc('helper-upper-teeth'); s.face=hv[:,2].max()
        b0=h['spine_03']+np.array([0,.08*H,-.075*H]); s.J['cape1']=b0; s.J['cape2']=np.array([0,h['pelvis'][1]+.03*H,b0[2]-.02*H]); s.J['cape3']=np.array([0,h['calf_l'][1]+.06*H,b0[2]-.05*H]); s.J['hair1']=s.hc+np.array([0,-s.hh*.6,-s.hh*.8])
        s.J['tail1']=h['pelvis']+np.array([0,-.01*H,-.07*H]); s.J['tail2']=s.J['tail1']+np.array([0,-.09*H,-.16*H]); s.J['tail3']=s.J['tail2']+np.array([0,-.08*H,-.2*H])
        s.J['prop']=s.palm['r']; s.parts=[]; s.cover=set(); s.kd=None
        kv=np.where(s.W.sum(1)>.5)[0]; use=np.unique([i for g in ('body','helper-tights') for f in BG[g] for i in f]); s.kv=use; s.kd=KDTree(len(use)); [s.kd.insert(Vector(V[i]),k) for k,i in enumerate(use)]; s.kd.balance()
        s.col=None
    def _curl(s,full,sd,a):
        V=s.V; J=s.JJ; h=J[('hand_'+sd,'head')]; pn=np.cross(J[('index_01_'+sd,'head')]-J[('pinky_01_'+sd,'head')],J[('middle_01_'+sd,'head')]-h); pn=norm(pn); 
        th=J[('thumb_03_'+sd,'head')]-J[('middle_01_'+sd,'head')]; pn=pn*(1 if np.dot(pn,th)>0 else -1); mid=(h+J[('middle_01_'+sd,'head')]*2)/3; s.palm=getattr(s,'palm',{}); s.palm[sd]=mid+pn*.027*s.H/1.8
        for f in ('index','middle','ring','pinky','thumb'):
            for k in (1,2,3):
                b=f'{f}_0{k}_{sd}'; o=J[(b,'head')].copy(); d=J[(b,'tail')]-o; ax=np.cross(d,pn); ang=a*(1. if f!='thumb' else .42)*(1.0 if k<3 else .7); R=rot(ax,ang); w=sum(full[f'{f}_0{q}_{sd}'] for q in range(k,4))[:,None]; V[:]=V*(1-w)+((V-o)@R.T+o)*w
                for q in range(k,4):
                    for e in ('head','tail'): J[(f'{f}_0{q}_{sd}',e)]=(J[(f'{f}_0{q}_{sd}',e)]-o)@R.T+o
    def region(s,b): return s.dom==b
    def wt(s,P,only=None): # váhy podle nejbližšího místa na těle
        out=np.zeros((len(P),len(BONES)))
        for i,p in enumerate(P):
            r=s.kd.find_n(Vector(p),5); d=np.array([x[2] for x in r]); w=1/(d+1e-4)**2; w/=w.sum()
            for (co,k,_),q in zip(r,w): out[i]+=s.W[s.kv[k]]*q
        return out
    def one(s,n,b): w=np.zeros((n,len(BONES))); w[:,BI[b]]=1; return w
    def add(s,V,F,mat,col,W,uv=None,ao=True,var=.12):
        V=np.asarray(V,float); T=[]; 
        for f in F: T+=[[f[0],f[i],f[i+1]] for i in range(1,len(f)-1)]
        c=np.broadcast_to(hx(col) if isinstance(col,str) else np.asarray(col,float),(len(V),3)).copy(); 
        if var: c*=(1-var+2*var*(noise(V,14)*.5+noise(V,37)*.5))[:,None]
        s.parts.append(dict(V=V,F=np.array(T,int),mat=mat,c=c,W=W,uv=uv,ao=ao)); return s.parts[-1]
    # ── plocha z pomocné sítě
    def _sub(s,V,F,lv=1,smooth=True,rim=0,dec=None):
        me=bpy.data.meshes.new('t'); me.from_pydata([tuple(v) for v in V],[],[tuple(int(i) for i in f) for f in F]); ob=bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(ob)
        if lv: m=ob.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=lv; m.boundary_smooth='PRESERVE_CORNERS'
        if rim: m=ob.modifiers.new('r','SOLIDIFY'); m.thickness=rim; m.offset=-1; m.use_rim=True; m.use_rim_only=True
        if dec: m=ob.modifiers.new('d','DECIMATE'); m.ratio=dec
        e=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=e.to_mesh(); O=np.array([v.co[:] for v in q.vertices]); P=[list(p.vertices) for p in q.polygons]; e.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return O,P
    def vn(s,V,F):
        N=np.zeros_like(V); 
        for f in F: n=np.cross(V[f[1]]-V[f[0]],V[f[2]]-V[f[0]]); 
        T=np.array([[f[0],f[i],f[i+1]] for f in F for i in range(1,len(f)-1)]); n=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); [np.add.at(N,T[:,k],n) for k in range(3)]; return norm(N)
    def wear(s,mask,mat,col,off=.012,fold=.006,lv=1,src='helper-tights',shape=None,rim=.02,dec=.5,cover=(),var=.12,ff=7.,keepW=False):
        """oblečení: vybere část pomocné sítě, odsadí ji od těla a přidá záhyby"""
        F=[f for f in BG[src] if mask(s.V[f].mean(0),s.dom[f[0]])]; u=np.unique([i for f in F for i in f]); m={i:k for k,i in enumerate(u)}; V=s.V[u].copy(); F=[[m[i] for i in f] for f in F]; k=s.H/1.8
        V,F=s._sub(V,F,lv); N=s.vn(V,F); q=V/k; fo=np.abs(noise(q*np.array([1,.45,1]),ff)-.5)*2+.6*np.abs(noise(q*np.array([1,.7,1]),ff*2.3)-.5)*2; V=V+N*k*(off+fold*(fo[:,None]*2-1)); 
        if shape is not None: V=shape(V)
        if rim: V,F=s._sub(V,F,0,rim=rim*k)
        if dec and (lv or dec<.5): V,F=s._sub(V,F,0,dec=dec)
        s.cover|=set(cover); return s.add(V,F,mat,col,s.wt(V),var=var)
    def skin(s,mat,col,cover=None,shape=None,dec=.55,keep=None):
        cv=s.cover if cover is None else cover; F=[f for f in BG['body'] if not all(s.dom[i] in cv for i in f) and (keep is None or keep(s.V[f].mean(0),s.dom[f[0]]))]; u=np.unique([i for f in F for i in f]); m={i:k for k,i in enumerate(u)}; V=s.V[u].copy(); F=[[m[i] for i in f] for f in F]; W=s.W[u]
        c=col(V,s) if callable(col) else col
        if shape is not None: V=shape(V)
        if dec: V,F=s._sub(V,F,0,dec=dec); W=s.wt(V); c=col(V,s) if callable(col) else col
        return s.add(V,F,mat,c,W,var=.05)
    def eyes(s,iris='#5a4630',mat='eye',white='#cfc6b8',r=.36):
        for g,sg in (('helper-l-eye',1),('helper-r-eye',-1)):
            F=BG[g]; u=np.unique([i for f in F for i in f]); V=s.V[u]; m={i:k for k,i in enumerate(u)}; c=V.mean(0); rd=np.linalg.norm(V-c,axis=1).max(); d=norm(V-c); f=d[:,2]; C=np.where((f>1-r*.42)[:,None],np.where((f>.985)[:,None],[.02,.02,.02],hx(iris)),hx(white)); s.add(V,[[m[i] for i in f] for f in F],mat,C,s.one(len(V),'head'),ao=False,var=0)
    # ── tvary
    def grid(s,P,mat,col,W,closed=False,rim=0,var=.12,uv=None,double=False):
        n,m=P.shape[:2]; V=P.reshape(-1,3); F=[[i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j] for i in range(n-1) for j in range(m if closed else m-1)]
        N=s.vn(V,F).reshape(n,m,3); C=P.mean(1,keepdims=True); 
        if ((P-C)*N).sum()<0: F=[f[::-1] for f in F]
        if rim: V,F=s._sub(V,F,0,rim=rim); W=W if callable(W) else s.wt(V)
        return s.add(V,F,mat,col,W(V) if callable(W) else W,uv=uv,var=var)
    def lathe(s,prof,mat,col,bone,c=(0,0,0),n=20,tilt=0,sq=(1,1),bump=0,var=.1,R=None):
        a=np.linspace(0,2*np.pi,n,endpoint=False); P=np.array([[[np.sin(t)*r*sq[0],y,np.cos(t)*r*sq[1]] for t in a] for r,y in prof]); 
        if bump: P+=(noise(P,9)[...,None]-.5)*bump
        if tilt: P=P@rot([1,0,0],tilt).T
        if R is not None: P=P@R.T
        P=P+np.asarray(c); return s.grid(P,mat,col,s.one(P.shape[0]*n,bone),closed=True,var=var)
    def tube(s,pts,rad,mat,col,bone=None,n=7,flat=1,W=None,var=.12,bump=0,ao=True):
        pts=np.array(pts,float); T=norm(np.gradient(pts,axis=0)); up=np.array([0,1,0]) if abs(T[0][1])<.9 else np.array([1,0,0]); u=norm(np.cross(T[0],up)); R=[]
        for i,p in enumerate(pts): u=norm(u-T[i]*np.dot(u,T[i])); w=np.cross(T[i],u); r=rad[i] if hasattr(rad,'__len__') else rad; R.append([p+(u*np.cos(a)*flat+w*np.sin(a))*r for a in np.linspace(0,2*np.pi,n,endpoint=False)])
        P=np.array(R); 
        if bump: P+=(noise(P,22)[...,None]-.5)*bump
        P=np.concatenate([np.repeat(pts[:1,None],n,1),P,np.repeat(pts[-1:,None],n,1)]); return s.grid(P,mat,col,s.one(P.shape[0]*n,bone) if W is None else W(P.reshape(-1,3)),closed=True,var=var)
    def box(s,c,sz,mat,col,bone,R=None,bev=.15,var=.1):
        me=bmesh.new(); bmesh.ops.create_cube(me,size=1.); bmesh.ops.scale(me,vec=Vector(sz),verts=me.verts); bmesh.ops.bevel(me,geom=me.edges[:],offset=min(sz)*bev,segments=1,affect='EDGES'); me.verts.index_update(); V=np.array([v.co[:] for v in me.verts]); F=[[v.index for v in f.verts] for f in me.faces]; me.free(); 
        if R is not None: V=V@R.T
        return s.add(V+np.asarray(c),F,mat,col,s.one(len(V),bone),var=var)
    # ── vlasy a vousy z pásků
    def collide(s):
        V=[];F=[];o=0
        for p in s.parts:
            if p['mat'] in ('hair','ember','glow','eye') or p['W'][:,BI['prop']].max()>.5: continue
            V.append(p['V']);F.append(p['F']+o);o+=len(p['V'])
        V=np.concatenate(V);F=np.concatenate(F); s.bvh=BVHTree.FromPolygons([tuple(v) for v in V],[tuple(int(i) for i in f) for f in F]); return s.bvh
    def core(s,limbs=False): # tělo bez rukou, podle něj se tvarují sukně a pláště
        ok=set(('pelvis','spine_01','spine_02','spine_03','neck_01','head','clavicle_l','clavicle_r','thigh_l','thigh_r','calf_l','calf_r')+(('upperarm_l','upperarm_r') if limbs else ())); F=[f for g in ('helper-tights','body') for f in BG[g] if all(s.dom[i] in ok for i in f)]; return BVHTree.FromPolygons([tuple(v) for v in s.V],[tuple(f) for f in F])
    def scalp(s,front=.08,lo=-9):
        u=np.unique([i for f in BG['body'] for i in f]); q=(s.V[u]-s.hc)/s.hh; N=norm(q); return u[(s.dom[u]=='head')&(q[:,1]*1.-q[:,2]*.82>front)&(np.abs(q[:,0])<1.2)&(q[:,1]>lo)]
    def hair(s,col,L=.5,n=150,w=.055,front=.08,grav=.9,curl=.12,cap=True,wind=None,segs=7,roots=None,dirv=None,boneend='hair1',tip=.45,marg=.009,lift=.10,openface=True):
        k=s.H/1.8; n=int(n*1.75); w=w*.62; bv=s.collide(); 
        if cap:
            sc=set(s.scalp(front-.05)); F=[f for f in BG['body'] if all(i in sc for i in f)]; u=np.unique([i for f in F for i in f]); m={i:j for j,i in enumerate(u)}; V=s.V[u]; F=[[m[i] for i in f] for f in F]; V=V+s.vn(V,F)*.008*k; s.add(V,F,'hairbase',hx(col)*.55,s.one(len(V),'head'))
        R=s.V[s.scalp(front)] if roots is None else roots; R=R[rng.choice(len(R),n,replace=n>len(R))]; V=[];F=[];U=[];W=[];C=[]
        for r in R:
            o=norm(r-s.hc) if dirv is None else norm(np.array(dirv)+rng.normal(0,.18,3)); p=r+o*.006*k; d=norm(o*lift+np.array([0,-.15,-.25])*(dirv is None)+rng.normal(0,.12,3)); l=L*k*rng.uniform(.75,1.1)/segs; ww=w*k*rng.uniform(.7,1.2); ph=rng.uniform(0,6); d[1]=min(d[1],-.05) if grav>0 else d[1]; colm=rng.uniform(.72,1.2); rk=rng.uniform(.8,1.8); uo=rng.integers(0,4)/4; b=len(V); g=np.array([0,-1.,0]) if wind is None else norm(np.array(wind))
            for i in range(segs+1):
                for sb in range(3 if i else 1):
                    if i: d=norm(d+(g*grav*(.5+(i-1)/segs)+np.array([np.sin(ph+i*1.4),0,np.cos(ph+i*1.4)])*curl*.5)/3); p=p+d*l/3
                    h=bv.find_nearest(Vector(p)); c=np.array(h[0]); nn=np.array(h[1]); sd=np.dot(p-c,nn); mg=marg*k*(1+i*.10)*rk
                    if sd<mg and np.linalg.norm(p-c)<.3*k: p=c+nn*mg; d=norm(d-nn*min(0,np.dot(d,nn)))
                    if openface:
                        q=(p-s.hc)/s.hh
                        if q[2]>.12 and q[1]<.62 and q[1]>-1.6 and abs(q[0])<.84: sx=np.sign(r[0]+1e-5); p[0]=s.hc[0]+sx*s.hh*(.84+.06*rk); 
                    fn=nn if np.linalg.norm(p-c)<.2*k else norm(p-np.array([0,p[1],s.hc[2]]))
                sdv=norm(np.cross(d,fn)); t=i/segs; q=ww*(1-tip*t**2)*.5; V+=[p-sdv*q,p+sdv*q]; U+=[[uo+.005,t],[uo+.245,t]]; C+=[hx(col)*colm*(.8+.35*t)]*2
                x=np.zeros(len(BONES)); e=np.clip((t*L-.12)/.4,0,1); x[BI['head']]=1-e; x[BI[boneend]]=e; W+=[x,x]
                if i<segs: F.append([b+i*2,b+i*2+1,b+i*2+3,b+i*2+2])
        s.add(V,F,'hair',np.array(C),np.array(W),uv=np.array(U),var=0)
    def beard(s,col,L=.35,n=70,w=.05,wide=.62,**kw):
        u=np.unique([i for f in BG['body'] for i in f]); q=(s.V[u]-s.hc)/s.hh; r=s.V[u[(s.dom[u]=='head')&(q[:,1]<-.28)&(q[:,1]>-.98)&(q[:,2]>.1-.0*q[:,0])&(np.abs(q[:,0])<wide)&(np.abs(q[:,1]+.42)+np.abs(q[:,0])*.6>.12)]]; s.hair(col,L=L,n=n,w=w,cap=False,roots=r,dirv=[0,-.55,1.0],boneend='head',lift=.4,grav=.9,openface=False,curl=.12,segs=5,**kw)
    # ── výstup
    def save(s,path,ao=28,scale=1.):
        V=np.concatenate([p['V'] for p in s.parts if p['ao']]);o=0;F=[]
        for p in s.parts:
            if p['ao']: F.append(p['F']+o);o+=len(p['V'])
        F=np.concatenate(F); bv=BVHTree.FromPolygons([tuple(v) for v in V],[tuple(int(i) for i in f) for f in F]); k=s.H/1.8; dirs=norm(np.random.default_rng(0).normal(0,1,(ao,3)))
        B=bytearray(); acc=[];bvw=[]
        def put(a,ct,ty,norm_=False,tgt=34962,mm=False):
            while len(B)%4: B.append(0)
            bvw.append(dict(buffer=0,byteOffset=len(B),byteLength=a.nbytes,**({'target':tgt} if tgt else {}))); B.extend(a.tobytes()); d=dict(bufferView=len(bvw)-1,componentType=ct,count=len(a) if ty!='SCALAR' else a.size,type=ty)
            if norm_: d['normalized']=True
            if mm: d['min']=[float(x) for x in a.min(0)];d['max']=[float(x) for x in a.max(0)]
            acc.append(d); return len(acc)-1
        bym={}
        for p in s.parts: bym.setdefault(p['mat'],[]).append(p)
        prims=[];mats=[];tri=0
        for m,ps in bym.items():
            Vs,Ns,Cs,Ws,Us,Fs=[],[],[],[],[],[];o=0
            for p in ps:
                v=p['V']; f=p['F']; N=s.vn(v,[list(x) for x in f]); c=p['c'].copy()
                if p['ao']:
                    a=np.zeros(len(v))
                    for i in range(len(v)):
                        n=N[i]; q=Vector(v[i]+n*.006*k); h=0;t=0
                        for d in dirs:
                            dt=d@n
                            if dt<0: d=-d;dt=-dt
                            t+=dt; r=bv.ray_cast(q,Vector(d),.35*k); h+=0 if r[0] is None else dt*(1-r[3]/(.35*k))
                        a[i]=1-h/t
                    if m in ('hair','ember'): a=.55+.45*a
                    c*=(.18+.82*np.clip(a*1.15,0,1)**1.3)[:,None]
                Vs.append(v);Ns.append(N);Cs.append(c);Ws.append(p['W']);Us.append(p['uv'] if p['uv'] is not None else np.zeros((len(v),2)));Fs.append(f+o);o+=len(v)
            v=np.concatenate(Vs)*scale;W=np.concatenate(Ws);ix=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,ix,1);w/=np.maximum(w.sum(1,keepdims=True),1e-9);w8=np.round(w*255).astype(int);w8[:,0]+=255-w8.sum(1); f=np.concatenate(Fs); tri+=len(f)
            c=lin(np.clip(np.concatenate(Cs),0,1)); N=np.concatenate(Ns); at=dict(POSITION=put(v.astype(np.float32),5126,'VEC3',mm=True),NORMAL=put(np.hstack([np.round(N*127),np.zeros((len(N),1))]).astype(np.int8).copy(),5120,'VEC3',True) if False else put(N.astype(np.float32),5126,'VEC3'),COLOR_0=put(np.hstack([np.round(c**.5*0+c*65535),np.full((len(c),1),65535)]).astype(np.uint16),5123,'VEC4',True),JOINTS_0=put(ix.astype(np.uint8),5121,'VEC4'),WEIGHTS_0=put(w8.astype(np.uint8),5121,'VEC4',True))
            if m in ('hair','ember'): at['TEXCOORD_0']=put(np.concatenate(Us).astype(np.float32),5126,'VEC2')
            prims.append(dict(attributes=at,indices=put(f.astype(np.uint32).reshape(-1),5125,'SCALAR',tgt=34963),material=len(mats))); mats.append(dict(name=m,doubleSided=True))
        nodes=[];J={b:np.asarray(s.J[b])*scale for b in BONES}
        for b in BONES: nodes.append(dict(name=b,translation=[float(x) for x in (J[b]-(J[PAR[b]] if PAR[b] else 0))],children=[BI[c] for c in BONES if PAR[c]==b]))
        for n in nodes:
            if not n['children']: del n['children']
        ib=np.zeros((len(BONES),16),np.float32)
        for i,b in enumerate(BONES): ib[i]=np.array([1,0,0,0,0,1,0,0,0,0,1,0,*(-J[b]),1])
        nodes.append(dict(name='mesh',mesh=0,skin=0)); g=dict(asset=dict(version='2.0',generator='Zivly tools/body.py; MakeHuman base mesh CC0'),scene=0,scenes=[dict(nodes=[0,len(nodes)-1])],nodes=nodes,meshes=[dict(primitives=prims)],materials=mats,skins=[dict(joints=list(range(len(BONES))),inverseBindMatrices=put(ib,5126,'MAT4',tgt=None),skeleton=0)],accessors=acc,bufferViews=bvw,buffers=[dict(byteLength=len(B))])
        j=json.dumps(g).encode(); j+=b' '*(-len(j)%4); 
        while len(B)%4: B.append(0)
        open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(B))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(B),0x004E4942)+bytes(B)); print(s.name,'tri',tri,'kB',(28+len(j)+len(B))>>10,'mats',list(bym))
