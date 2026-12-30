import * as T from "three";
const {sin,cos,PI}=Math;
const templates=new Map();
const sphere=new T.SphereGeometry(1,16,12);
const hide=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide});
// Reuse a single seeded hide texture across the head, legs, trunk and flanks.
function skinMaterial(){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext("2d");
  let seed=419;
  function rand(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
  const pixels=ctx.createImageData(512,512);
  for(let i=0;i<512*512;i++){
    const x=i%512,y=i>>9;
    const a=195+42*rand()+8*sin(.15*x+sin(y*.19))+7*sin(.21*y+sin(x*.06));
    pixels.data.set([a,a,a,255],4*i);
  }
  ctx.putImageData(pixels,0,0);
  for(let i=0;i<4900;i++){
    const x=rand()*512,y=rand()*512,w=rand()*35+5;
    ctx.strokeStyle="rgba(52,40,37,"+(.08+.22*rand())+")";
    ctx.lineWidth=.4+rand();
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo(x+w*.5,y+rand()*16-8,x+w,y+rand()*15-7);
    ctx.stroke();
  }
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.022,roughness:.96,vertexColors:true,side:T.DoubleSide});
}
let skin;
const mats=new Map();
function attach(parent,obj,x=0,y=0,z=0,name=""){
  parent.add(obj);
  obj.position.set(x,y,z);
  obj.name=name;
  return obj;
}
function oval(parent,c,x,y,z,w,h,d){
  if(!mats.has(c)) mats.set(c,new T.MeshStandardMaterial({color:c,roughness:c===0x160f08?.22:.85}));
  const o=attach(parent,new T.Mesh(sphere,mats.get(c)),x,y,z);
  o.scale.set(w,h,d);
  return o;
}
// Sweep elliptical sections along the local spine. Each row gives z, centre height, width and depth.
function shape(parent,rows,color,coat=""){
  const path=new T.CatmullRomCurve3(rows.map(([z,y,w])=>new T.Vector3(z,y,w)),false,"catmullrom");
  const depth=new T.CatmullRomCurve3(rows.map(r=>new T.Vector3(r[3],0,0)),false,"catmullrom");
  const n=coat?96:rows.length*3,m=coat?60:16;
  const pos=[],rgb=[],uv=[],indices=[],base=new T.Color(color),cream=new T.Color(0xffe2ad);
  for(let i=0;i<=n;i++){
    const t=i/n,{x:z,y,z:w}=path.getPoint(t),h=depth.getPoint(t).x;
    for(let j=0;j<m;j++){
      const a=2*PI*j/m, f=cos(a),scale=coat==="skin"?1+.003*sin(1.9*i+9*f+sin(8*a))+ .004*cos(5*a+4*t):1;
      pos.push(w*sin(a)*scale,y+h*f*scale,z);
      const c=base.clone().multiplyScalar(.86+.19*f+.06*sin(i*28+j*13));
      if(coat==="chital"){
        const row=Math.round(a*5);
        const spots=Math.hypot((a*5-row)*1.4,((z+1)*10+.2*sin(row*3+i*.04)+row*.5)%1-.5);
        if(f<-.55)c.lerp(cream,Math.min(.92,(-f-.55)*3));
        else if(f<.96 && f>-.32 && spots<.26)c.lerp(cream,.94);
        if(f>.97)c.multiplyScalar(.44);
      }
      rgb.push(c.r,c.g,c.b);
      uv.push(j/m*(coat==="skin"?3:1),t*(coat==="skin"?2:1));
      if(i<n){
        const k=i*m+j,l=i*m+(j+1)%m;
        indices.push(k,k+m,l,l,k+m,l+m);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  return attach(parent,new T.Mesh(g,color===0x796e64?(skin??=skinMaterial()):hide));
}
function limb(parent,rows,c){
  const o=shape(parent,rows,c);
  o.rotation.x=PI/2;
  return o;
}
function curve(root,c,r,points){
  const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
  const g=new T.TubeGeometry(path,22,r,8);
  const verts=g.attributes.position;
  for(let i=0;i<=22;i++){
    const center=path.getPointAt(i/22);
    for(let j=0;j<9;j++){
      const k=i*9+j,v=new T.Vector3().fromBufferAttribute(verts,k).lerp(center,(i/22)**1.7);
      verts.setXYZ(k,v.x,v.y,v.z);
    }
  }
  g.computeVertexNormals();
  return attach(root,new T.Mesh(g,new T.MeshStandardMaterial({color:c})));
}
function sculpt(big,stag){
  const root=new T.Group(), coat=big?0x796e64:0xb46a32, dark=0x37261e, eye=0x160f08;
  if(big){
    shape(root,[[-1.7,1.8,.01,.01],[-1.48,1.8,.52,.7],[-1,1.84,.81,1],[-.36,1.85,.91,.97],[.22,1.88,.9,.92],[.86,1.93,.79,1.01],[1.38,1.98,.6,.74],[1.65,2,.01,.02]],coat,"skin");
  }else{
    shape(root,[[-.64,.84,.01,.03],[-.56,.83,.14,.18],[-.38,.8,.21,.26],[-.14,.79,.18,.22],[.14,.77,.211,.25],[.4,.8,.2,.27],[.54,.84,.12,.17],[.59,.88,.01,.02]],coat,"chital");
    shape(root,[[.21,.9,.02,.01],[.4,.96,.165,.21],[.51,1.07,.14,.23],[.62,1.19,.11,.19],[.7,1.31,.08,.11],[.74,1.33,.01,.02]],coat);
  }
  const head=attach(root,new T.Group(),0,big?2.22:1.29,big?1.43:.65,"head");
  shape(head,big?[[-.51,.1,.02,.02],[-.19,.11,.56,.62],[.21,.12,.63,.72],[.58,.04,.53,.64],[.85,-.08,.34,.42],[.95,-.14,.01,.02]]:
    [[-.12,.04,.01,.01],[0,.045,.102,.13],[.12,.015,.11,.105],[.21,-.022,.072,.07],[.31,-.05,.059,.055],[.34,-.05,.01,.01]],coat);
  if(big){
    const trunk=attach(head,new T.Group(),0,.02,.71,"trunk");
    limb(trunk,[[-.18,0,.16,.16],[.21,.02,.29,.29],[.61,.11,.195,.19],[1,.09,.15,.15],[1.45,.02,.115,.115],[1.84,.15,.095,.095],[1.96,.36,.076,.072],[1.99,.4,.01,.01]],coat);
  }else oval(head,eye,0,-.04,.318,.061,.04,.038);
  const tail=attach(root,new T.Group(),0,big?2.24:.94,big?-1.54:-.56,"tail");
  curve(tail,big?coat:0xf3dfb7,big?.052:.047,[[0,0,0],[0,big?-.59:-.1,-.13],[0,big?-1.53:-.25,-.14]]);
  if(big)oval(tail,dark,0,-1.43,-.14,.06,.19,.05);
  for(const s of [-1,1]){
    oval(head,eye,s*(big?.505:.098),big?.065:.058,big?.59:.128,big?.046:.022,big?.038:.021,big?.052:.025);
    const ear=attach(head,new T.Group(),s*(big?.45:.068),big?.18:.127,0,"ear"+s);
    if(big){
      // Wide upper edge and a folded lower lobe, tapering behind the jaw.
      const flap=limb(ear,[[-.48,0,.035,.014],[-.39,.03,.31,.067],[-.17,.06,.456,.095],[.13,.01,.43,.094],[.39,-.04,.31,.073],[.65,-.14,.185,.057],[.82,-.23,.035,.016]],coat);
      flap.position.x=s*.334;
      flap.rotation.y=s*.21;
      oval(head,coat,s*.232,.517,.294,.302,.269,.314);
      oval(head,coat,s*.492,.129,.565,.079,.046,.103).rotation.z=-s*.3;
      oval(head,0x9c8d77,s*.507,.077,.628,.013,.012,.016);
    }else{
      oval(ear,coat,s*.068,.067,0,.05,.119,.029).rotation.z=-s*.79;
      oval(ear,0xe3b68c,s*.068,.067,.016,.032,.09,.017).rotation.z=-s*.79;
    }
    if(big)curve(head,0xf7e4bb,.093,[[s*.28,-.26,.46],[s*.37,-.59,.95],[s*.39,-.63,1.39],[s*.35,-.49,1.68]]);
    if(stag){
      curve(head,0x8b6746,.023,[[s*.049,.12,.065],[s*.1,.29,.02],[s*.18,.44,-.14],[s*.2,.59,-.12]]);
      curve(head,0xc69766,.015,[[s*.09,.25,.03],[s*.12,.32,.14],[s*.14,.41,.17]]);
      curve(head,0xc69766,.014,[[s*.165,.42,-.12],[s*.21,.49,-.06],[s*.26,.56,.012]]);
    }
    for(const end of [-1,1]){
      const leg=attach(root,new T.Group(),s*(big?.415:.123),big?1.64:.782,end*(big?.99:.37),"leg"+s+","+end);
      limb(leg,big?[[-.54,0,.03,.03],[-.2,0,.35,.42],[.37,0,.312,.34],[.86,-end*.07,.24,.24],[1,-end*.06,.18,.19]]:
        [[-.19,0,.018,.018],[.01,0,.092,.155],[.16,.012,.072,.1],[.36,-end*.056,.042,.045],[.42,-end*.05,.026,.03]],coat);
      const knee=attach(leg,new T.Group(),0,big?-.84:-.36,-end*(big?.07:.056),"knee");
      limb(knee,big?[[-.14,0,.19,.21],[.16,0,.254,.25],[.47,.04,.208,.227],[.73,.08,.265,.31],[.79,.08,.232,.27],[.8,.08,.01,.01]]:
        [[-.035,0,.03,.03],[.036,0,.04,.04],[.24,end*.04,.022,.025],[.349,end*.048,.03,.038],[.38,end*.05,.023,.02]],big?coat:0x88502c);
      if(big)for(let j=-1;j<=1;j++)oval(knee,0xb0a18b,j*.105,-.735,.365-.032*j*j,.045,.051,.023);
      else oval(knee,dark,0,-.381,end*.05+.018,.038,.041,.066);
    }
  }
  root.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true});
  return root;
}
export function makeHerdAnimal(root,big,i){
  const stag=!big && i%2===0,key=big?"elephant":stag?"stag":"doe";
  if(!templates.has(key))templates.set(key,sculpt(big,stag));
  const model=templates.get(key).clone();
  root.add(model);
  const legs=model.children.filter(o=>o.name.startsWith("leg"));
  const head=model.getObjectByName("head"),tail=model.getObjectByName("tail"), trunk=model.getObjectByName("trunk");
  const ears=head.children.filter(o=>o.name.startsWith("ear"));
  let phase=i;
  root.walk=(distance,pace,time,slope)=>{
    phase+=distance*(big?2.24:4.5);
    const weight=Math.min(1,pace/(big?.9:1.5));
    model.rotation.x=T.MathUtils.damp(model.rotation.x,-slope,9,Math.min(.06,distance/Math.max(.01,pace)));
    model.position.y=weight*(big?.025:.042)*Math.abs(sin(phase));
    legs.forEach((l,k)=>{
      const a=phase+(k===1||k===2?PI:0)+(big && k%2?.7:0);
      l.rotation.x=weight*(big?.22:.46)*sin(a);
      l.children[1].rotation.x=weight*(k%2?1:-1)*Math.max(0,cos(a))*(big?.25:.55);
    });
    head.rotation.x=.045*sin(time*1.5+i)+weight*.057*sin(phase*2);
    head.rotation.y=.138*sin(time*.85+i);
    tail.rotation.z=.34*sin(time*2.73+i);
    if(trunk)trunk.rotation.x=.18*sin(time*1.6+i);
    ears.forEach((e,j)=>e.rotation.y=(j?1:-1)*(.3+.25*sin(2.3*time+i)));
  };
}
