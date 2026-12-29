from pathlib import Path
import xml.etree.ElementTree as ET, numpy as np, json, struct
from scipy.spatial.transform import Rotation
from PIL import Image
from io import BytesIO
def read(name):
    f=next(Path('raw').glob('*__'+name+'.dae'))
    d=ET.parse(f)
    for e in d.iter(): e.tag=e.tag.split('}')[-1]
    return d
def vals(t):return np.fromstring(t,sep=' ')
def mat(t):return vals(t).reshape(4,4)
def nodeInfo(d):
    parents={c:n for n in d.iter() for c in n}
    nodes=d.findall(".//visual_scene//node[@type='JOINT']")
    names=[n.get('sid') for n in nodes]
    local=[mat(n.findtext('matrix')) for n in nodes]
    par=[nodes.index(parents[n]) if parents[n] in nodes else -1 for n in nodes]
    return names,local,par
def world(local,par):
    w=[]
    for m,i in zip(local,par): w.append(w[i]@m if i>=0 else m)
    return np.array(w)
def source(d,el,semantic):
    item=el.find("input[@semantic='"+semantic+"']")
    src=d.find(".//source[@id='"+item.get('source')[1:]+"']")
    if semantic=='JOINT':return src[0].text.split()
    return vals(src[0].text).reshape(-1,int(src.find('technique_common/accessor').get('stride','1')))
def readGeo(name):
    d=read(name)
    mesh=d.find('.//geometry/mesh')
    f=next(n for n in mesh if n.tag in ['triangles','polylist'])
    pos=source(d,mesh.find('vertices'),'POSITION')
    uv=source(d,f,'TEXCOORD')[:,:2]
    idx=vals(f.findtext('p')).astype(int).reshape(-1,max(int(i.get('offset')) for i in f.findall('input'))+1)
    tris=[];k=0
    for n in (vals(f.findtext('vcount')).astype(int) if f.tag=='polylist' else [3]*(len(idx)//3)):
        for j in range(1,n-1):tris.append(idx[[k,k+j,k+j+1]])
        k+=n
    tris=np.array(tris)
    indices=tris[:,:,0]; uvs=uv[tris[:,:,2]];uvs[:,:,1]=1-uvs[:,:,1]
    skin=d.find('.//skin')
    B=mat(skin.findtext('bind_shape_matrix'))
    pos=pos@B[:3,:3].T+B[:3,3]
    if np.linalg.det(B[:3,:3])<0: indices=indices[:,::-1];uvs=uvs[:,::-1]
    j=skin.find('joints')
    jt=source(d,j,'JOINT');ib=source(d,j,'INV_BIND_MATRIX').reshape(-1,4,4)
    v=skin.find('vertex_weights')
    w=source(d,v,'WEIGHT').ravel();pairs=vals(v.findtext('v')).astype(int).reshape(-1,2)
    weights=np.zeros((len(pos),len(jt)));k=0
    for i,n in enumerate(vals(v.findtext('vcount')).astype(int)):
        for a,b in pairs[k:k+n]:
            if a>=0:weights[i,a]=w[b]
        k+=n
    return pos,indices,uvs,weights,jt,ib
# Loop surface refinement. Preserve UV discontinuities between islands.
def refine(v,w,faces,uv):
    adj=[set() for _ in v]
    edges={}
    out=[]; tex=[]
    for (a,b,c),(i,j,k) in zip(faces,uv):
        def split(a,b,c):
            adj[a].add(b);adj[b].add(a)
            edge=edges.setdefault(tuple(sorted((a,b))),[len(v)+len(edges)])
            edge.append(c)
            return edge[0]
        p,q,r=split(a,b,c),split(b,c,a),split(c,a,b)
        u,s,t=(i+j)*.5,(j+k)*.5,(k+i)*.5
        out.extend([[a,p,r],[p,b,q],[r,q,c],[p,q,r]])
        tex.extend([[i,u,t],[u,j,s],[t,s,k],[u,s,t]])
    data=np.c_[v,w]; res=np.zeros((len(edges)+len(v),data.shape[1]));locked=set()
    for (a,b),(i,*other) in edges.items():
        res[i]=(data[a]+data[b])*.5
        if len(other)==2:res[i]+=.11*(data[other[0]]+data[other[1]]-data[a]-data[b])
        else:locked.update((a,b))
    for i,near in enumerate(adj):
        res[i]=data[i]
        if near and i not in locked:res[i]+=.20*(data[list(near)].mean(0)-data[i])
    return res[:,:3],res[:,3:],np.array(out),np.array(tex)

def geometry(name,depth):
    v,f,uv,w,jt,ib=readGeo(name)
    for count in range(depth):v,w,f,uv=refine(v,w,f,uv)
    normal=np.zeros_like(v)
    a,b,c=v[f].transpose(1,0,2)
    n=np.cross(b-a,c-a)
    if np.sum(n*a)<0:
        f=f[:,::-1];uv=uv[:,::-1];n=-n
    for ix in f.T:np.add.at(normal,ix,n)
    normal/=np.maximum(1e-8,np.linalg.norm(normal,axis=1)[:,None])
    key,fi=np.unique(np.c_[f.reshape(-1),uv.reshape(-1,2)].round(6),axis=0,return_inverse=True)
    pick=key[:,0].astype(int);w=w[pick]
    joint=np.argsort(-w)[:,:4]; values=np.take_along_axis(w,joint,axis=1)
    values/=np.maximum(1e-8,values.sum(1)[:,None])
    return dict(POSITION=v[pick],NORMAL=normal[pick],TEXCOORD_0=key[:,1:],JOINTS_0=joint,WEIGHTS_0=values),fi.ravel(),jt,ib

def components(m):
    scale=np.linalg.norm(m[:3,:3],axis=0)
    if np.linalg.det(m[:3,:3])<0:scale[0]*=-1
    q=Rotation.from_matrix(m[:3,:3]/scale).as_quat()
    return m[:3,3],q,scale
def export(kind,parts,clips):
    buf=bytearray()
    obj=dict(asset=dict(version="2.0",generator="Monsoon Trail animal rig converter",copyright="Wildfire Games, CC BY-SA 3.0. See wildfire.txt"),scenes=[dict(nodes=[])],scene=0,bufferViews=[],accessors=[],nodes=[],skins=[],meshes=[],materials=[],textures=[],images=[],animations=[])
    def add(k,x):
        obj[k].append(x)
        return len(obj[k])-1
    def view(b):
        start=len(buf);buf.extend(b);buf.extend(bytes(-len(buf)%4))
        return add("bufferViews",dict(buffer=0,byteOffset=start,byteLength=len(b)))
    def acc(data,short=False):
        a=np.asarray(data,dtype='<u2' if short else '<f4').reshape(len(data),-1)
        assert np.isfinite(a).all()
        code={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4',16:'MAT4'}[a.shape[1]]
        if short:assert np.max(data)<65536
        kw=dict(min=a.min(0).tolist(),max=a.max(0).tolist()) if code in ['VEC3','SCALAR'] else {}
        return add('accessors',dict(bufferView=view(a.tobytes()),componentType=5123 if short else 5126,count=len(a),type=code,**kw))
    def texture(name):
        img=Image.open(next(Path('raw').glob('*__'+name+'.png')))
        b=BytesIO()
        if name=='hair_black':
            img.save(b,'PNG');mime='image/png'
        else:
            img.convert('RGB').save(b,'JPEG',quality=95,subsampling=0);mime='image/jpeg'
        return add('textures',dict(source=add('images',dict(bufferView=view(b.getvalue()),mimeType=mime))))
    names,L,P=nodeInfo(read(parts[0][0]))
    for name,m in zip(names,L):
        t,r,s=components(m)
        add('nodes',dict(name=name,translation=t.tolist(),rotation=r.tolist(),scale=s.tolist()))
    for i,parent in enumerate(P):
        if parent==-1:obj['scenes'][0]['nodes'].append(i)
        else:obj['nodes'][parent].setdefault('children',[]).append(i)
    for name,tex,depth in parts:
        attr,fi,jt,ib=geometry(name,depth)
        ids=[names.index(j) for j in jt]
        idx=add('skins',dict(joints=ids,inverseBindMatrices=acc(ib.transpose(0,2,1))))
        material=dict(name=tex,pbrMetallicRoughness=dict(metallicFactor=0.,roughnessFactor=.68,baseColorTexture=dict(index=texture(tex))),doubleSided=True)
        if tex=='hair_black':material.update(alphaMode='MASK',alphaCutoff=.27)
        if tex=='horse_bay_01':material.update(normalTexture=dict(index=texture('horse_norm'),scale=.6))
        primitive=dict(attributes={k:acc(v,k=='JOINTS_0') for k,v in attr.items()},indices=acc(fi,True),material=add('materials',material))
        geo=add('meshes',dict(name=name,primitives=[primitive]))
        obj['scenes'][0]['nodes'].append(add('nodes',dict(name=name,mesh=geo,skin=idx)))
        print(name,len(fi)//3)
    for label,path in clips.items():
        d=read(path)
        bones={n.get('id'):n.get('sid') for n in d.findall(".//visual_scene//node[@type='JOINT']")}
        anim=dict(name=label,channels=[],samplers=[])
        for ch in d.findall('.//channel'):
            bone=bones.get(ch.get('target').split('/')[0])
            if bone not in names: continue
            i=names.index(bone)
            sampler=d.find(".//sampler[@id='"+ch.get('source')[1:]+"']")
            times=source(d,sampler,'INPUT').ravel()
            xyz=source(d,sampler,'OUTPUT').reshape(-1,4,4)
            if kind=='tiger':xyz[:,:3,3]*=.82
            tracks=[np.array(x) for x in zip(*(components(m) for m in xyz))]
            for k in range(1,len(times)):
                if np.dot(tracks[1][k],tracks[1][k-1])<0: tracks[1][k]*=-1
            for key,track in zip(('translation','rotation','scale'),tracks):
                if np.allclose(track,obj['nodes'][i][key],atol=1e-5):continue
                take=[0,len(times)-1] if np.max(np.ptp(track,axis=0))<1e-5 else np.arange(len(times))
                anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=i,path=key)))
                anim['samplers'].append(dict(input=acc(times[take]-times[0]),output=acc(track[take])))
        print(label,len(anim['channels']),times[-1]-times[0])
        add('animations',anim)
    obj['buffers']=[dict(byteLength=len(buf))]
    text=json.dumps(obj,separators=(',',':')).encode()
    text+=b' '*(-len(text)%4)
    Path('field/'+kind+'.pack').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(text)+len(buf),len(text),b'JSON')+text+struct.pack('<I4s',len(buf),b'BIN\0')+buf)

export('horse',[('horse_marwari','horse_bay_01',2),('hair_mane_01','hair_black',0),('hair_tail_01','hair_black',0),('rein_01','head_straps',0),('blanket','blanket_maur_01',0)],dict(idle='horse_idle_01',walk='horse_walk',trot='horse_trot',run='horse_gallop'))
export('tiger',[('tiger','animal_tiger',2)],dict(idle='feline_idle_01',walk='feline_walk',run='feline_run',attack='feline_attack'))
export('lion',[('animal_lion','animal_lion',2)],dict(idle='lion_idle_01',walk='lion_walk',run='lion_run'))
