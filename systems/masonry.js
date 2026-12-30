// One shared hipped roof. Each course projects beyond the next one, leaving
// a shallow shadow line. Orient texture rows along the eaves on all four faces.
export function tiledRoof(T) {
  const position=[], uv=[], color=[];
  function point(side,x,y,z,u,v,tint){
    const a=side*Math.PI/2;
    position.push(x*Math.cos(a)+z*Math.sin(a),y,z*Math.cos(a)-x*Math.sin(a));
    uv.push(u,v);
    color.push(tint,tint,tint);
  }
  for(let side=0;side<4;side++){
    const end=side%2;
    for(let row=0;row<11;row++){
      const t=row/11, next=(row+1)/11;
      function edge(q,sign,lip){
        const half=.5-q*(end?.49:.34);
        const depth=.5-q*(end?.34:.49);
        return [sign*(half+lip),q-.5,depth+lip,.5+sign*half,.45*q];
      }
      const lo=edge(t,-1,.007), ro=edge(t,1,.007), li=edge(t,-1,0), ri=edge(t,1,0);
      const hi=edge(next,-1,0), hr=edge(next,1,0);
      for(const p of [lo,ro,hr,lo,hr,hi]) point(side,...p,.94+Math.sin(row*8+side)*.055);
      li[1]-=.028;ri[1]-=.028;
      li[4]-=.017;ri[4]-=.017;
      for(const p of [li,ri,ro,li,ro,lo]) point(side,...p,.48);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(position,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setAttribute("color",new T.Float32BufferAttribute(color,3));
  geo.computeVertexNormals();
  return geo;
}

export function contactMaterial(T){
  const pixels=new Uint8Array(64*64*4);
  for(let y=0;y<64;y++) for(let x=0;x<64;x++){
    const at=(y*64+x)*4;
    const d=Math.hypot(Math.max(0,Math.abs(x-31.5)-16),Math.max(0,Math.abs(y-31.5)-16));
    pixels.set([255,255,255,Math.round(188*Math.max(0,1-d/15)**2)],at);
  }
  const map=new T.DataTexture(pixels,64,64);
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  return new T.MeshBasicMaterial({map,color:0x271706,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
}

// The caller batches all parts by material. The frontage faces local +Z.
export function frontage(part,variant,coastal){
  const timber=0x885737, dark=0x4b2e1d, clay=0xd58152;
  const h=3.05+(variant%4)*.19;
  const wall=[0xf1dcb0,0xfdebcf,0xd2b294,0xc1cec0,0xdfbb84][variant%5];
  const roof=[0xe69770,0xba7050,0xd88158,0xbc7456][variant%4];
  const trim=[0x694435,0x446460,0x763c29,0x845230][variant%4];
  const trading=variant%2===1;
  part('shade',0,.038,.32,11.4,.01,11.5,0xffffff);
  part('stone',0,-.27,0,7,1.24,6.3,0xc6ac91);
  part('plaster',0,h/2,0,6.8,h,6,wall);
  part('stone',0,.38,0,6.96,.16,6.17,0x8c7052);
  part('wood',0,h-.16,0,7.04,.24,6.32,dark);
  part('wood',0,h-.02,0,7.9,.15,7.46,timber);
  const rise=coastal?2.52:1.93+.14*(variant%3);
  part('roof',0,h+rise/2,0,8,rise,7.6,roof);
  part('column',0,h+rise,0,.24,2.84,.24,0xbc6948,0,Math.PI/2);
  for(let i=-5;i<=5;i++){
    for(const side of [-1,1])
      part('wood',i*.68,h-.17,side*3.39,.11,.15,.84,timber);
  }
  for(const dir of [-1,1]){
    for(const side of [-1,1]){
      part('wood',side*3.34,h/2,dir*2.96,.23,h,.22,timber);
      part('wood',side*2.18,1.84,dir*3.04,1.36,1.39,.14,dark);
      part('window',side*2.18,1.84,dir*3.122,1.14,1.13,.04,0x281d12);
      for(const k of [-1,0,1])part('wood',side*2.18+k*.26,1.84,dir*3.18,.055,1.2,.07,timber);
      part('wood',side*2.18,1.22,dir*3.16,1.53,.11,.25,timber);
    }
    part('wood',dir*3.43,1.78,0,.14,1.58,1.65,dark);
    for(let j=-3;j<=3;j++)part('wood',dir*3.53,1.78+j*.19,0,.16,.12,1.47,trim);
    part('wood',dir*3.58,2.68,0,.64,.12,2.03,timber,0,-dir*.24);
    part('wood',dir*.79,1.41,3.16,.17,2.54,.25,timber);
    part('wood',dir*.35,1.42,3.065,.68,2.39,.13,trim);
    for(let k=0;k<3;k++)part('wood',dir*.35,.61+.72*k,3.16,.54,.56,.07,timber);
    part('brass',dir*.15,1.37,3.23,.09,.09,.09,0xe3b865);
    part('wood',dir*2.85,1.43,5,.155,2.86,.155,timber);
    part('stone',dir*2.85,.20,5,.36,.41,.36,0xc9b197);
    part('wood',dir*2.54,2.43,5,.12,.98,.12,timber,0,dir*.72);
  }
  part('wood',0,2.65,3.16,1.92,.21,.28,dark);
  part('wood',0,2.76,5,6.36,.18,.19,timber);
  const cloth=[0x903825,0xb46e33,0x34615f,0x8c473c,0xa18258][variant%5];
  part('cloth',0,2.94,4.05,6.43,.084,2.55,cloth,0,0,.18);
  for(let i=-6;i<=6;i++){
    part('cloth',i*.49,2.61,5.29,.492,.21+.045*Math.cos(i*1.3),.06,cloth);
    part('cloth',i*.49,2.54+.02*Math.sin(i),5.324,.491,.037,.02,0xe6c99b);
  }
  part('wood',-2.29,2.51,4.83,.08,.48,.08,dark);
  part('window',-2.29,2.15,4.83,.21,.31,.21,0xd1a058);
  for(const y of [1.98,2.32])part('wood',-2.29,y,4.83,.29,.065,.29,dark);
  if(trading){
    part('wood',0,.43,4.8,3.7,.85,.86,timber);
    for(let i=-6;i<=6;i++)part('wood',i*.27,.45,5.25,.251,.8,.065,i%3?timber:dark);
    part('wood',0,.9,4.8,3.92,.12,1.04,0xb58253);
    part('shade',0,.05,4.8,5.26,.01,2.4,0xffffff);
    for(let k=-1;k<=1;k++){
      part('column',k,1.03,4.8,.83,.17,.83,0xc19665);
      for(let j=0;j<10;j++){
        const r=.10*Math.sqrt(j);
        part('fruit',k+r*Math.sin(j*2.4),1.3-r*.55,4.8+r*Math.cos(j*2.4),.23,.22,.23,[0xecad35,0xa73e24,0x91a441][(k+variant)%3]);
      }
    }
  }else{
    for(let i=0;i<3;i++)part('stone',0,.11+i*.08,3.86-i*.31,2.38-i*.12,.21,.42,0xcab18b);
    for(let k=0;k<2;k++){
      const x=1.38+k*.73,y=k?.32:.47;
      part('jar',x,y,3.9,y*1.7,y*2,y*1.7,clay);
      part('column',x,y*1.94,3.9,y,.13,y,clay);
      part('column',x,y*1.94+.067,3.9,y*.77,.016,y*.77,dark);
    }
  }
}

export function watchtower(part){
  part('shade',0,.04,0,10,.01,10,0xffffff);
  part('stone',0,3.42,0,5.75,7.2,5.75,0xcbac86);
  for(const y of [.4,.9,4.35,6.72,7.24])part('stone',0,y,0,6.18,.28,6.18,0x967456);
  for(let side=0;side<4;side++){
    const a=side*Math.PI/2;
    const front=(type,x,y,z,w,h,d,tint)=>part(type,x*Math.cos(a)+z*Math.sin(a),y,z*Math.cos(a)-x*Math.sin(a),w,h,d,tint,a);
    for(let i=-2;i<=2;i++){
      front('stone',i*1.27,7.86,2.84,.83,1.01,.59,0xc9a981);
      front('stone',i*1.27,8.38,2.84,.92,.16,.71,0x947052);
      front('stone',i*1.27,6.28,2.94,.34,.66,.46,0xb48f6a);
    }
    for(const k of [-1,0,1]){
      front('wood',k*1.56,5.3,2.89,.27,1.02,.08,0x33231a);
      front('stone',k*1.56,5.9,2.95,.72,.13,.29,0x96724e);
    }
    front('wood',0,1.65,2.9,1.95,3.3,.18,0x523823);
    for(const dir of [-1,1])front('column',dir*1.23,1.82,3.05,.48,3.64,.48,0xb3906c);
    front('stone',0,3.57,3.01,3.38,.37,.68,0x96724e);
  }
}
