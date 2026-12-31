import * as T from "three";
import {tiledRoof} from "./masonry.js";

// Sample both verges. Each site faces the road. Keep the navigable strip and
// intersections clear even where different roads cross at a shallow angle.
export function planWaysides(lanes,camps,height,trailDist,blocked){
  const sites=[],habitats=[],temples=[];
  let seed=319;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  for(const [x,z,u,v] of lanes){
    const length=Math.hypot(u-x,v-z), dx=(u-x)/length,dz=(v-z)/length;
    if(length<45)continue;
    const count=Math.ceil(length/42);
    for(let j=0;j<count;j++){
      const t=(j+.45+rand()*.1)*length/count;
      const X=x+t*dx,Z=z+t*dz;
      if(Math.abs(X)<110&&Math.abs(Z)<80 || height(X,Z)<.8 ||
        camps.some(a=>Math.hypot(a.x-X,a.z-Z)<(a.id>=33?43:31)))continue;
      const sign=rand()>.5?1:-1;
      if(!habitats.some(a=>Math.hypot(a.x-X,a.z-Z)<75)){
        const ax=X-dz*sign*5.8,az=Z+dx*sign*5.8;
        if(height(ax,az)>1.1&&!blocked(ax,az,1.1))
          habitats.push({x:ax,z:az,dx,dz,kind:Math.floor(rand()*8)});
      }
      const major=!temples.some(a=>Math.hypot(a.x-X,a.z-Z)<235);
      for(const [side,d] of [[sign,11],[-sign,11],[sign,7],[-sign,7]]){
        const a=X+dz*side*d,b=Z-dx*side*d;
        if(trailDist(a,b)<5.8 || sites.some(s=>Math.hypot(s.x-a,s.z-b)<24))continue;
        const y=height(a,b);
        if(y<.95)continue;
        const radius=d===11?3.65:1;
        const sample=[height(a+radius,b),height(a-radius,b),height(a,b+radius),height(a,b-radius)];
        const rise=Math.max(...sample,y)-Math.min(...sample,y);
        if(rise>(d===11?2.5:1.5)||blocked(a,b,radius+1))continue;
        let kind=d===7?"lamp":major?(rand()<.52?"tower":"sanctum"):rand()<.45?"rest":"lamp";
        if(kind==="rest")kind=["rest","well","flowers"][sites.length%3];
        const site={kind,x:a,z:b,y:Math.max(...sample,y)-.08,angle:Math.atan2(-dz*side,dx*side)};
        if(kind==="tower"||kind==="sanctum"){
          site.name=(kind==="tower"?"Lotus temple":"Hill temple")+" "+(temples.length+1);
          temples.push(site);
        }
        sites.push(site);break;
      }
    }
  }
  return {sites,habitats,temples};
}

export function buildWaysides(scene,tex,obstacles,plan,weave){
  const box=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,12),
    cap=new T.SphereGeometry(.5,12,8),roof=tiledRoof(T);
  const surface=(maps,color)=>new T.MeshStandardMaterial({...maps,color,roughness:.82});
  const stone=surface(tex.stone,0xffe9cb),dark=surface(tex.stone,0x847264),
    beam=surface(tex.wood,0xa36b44),tile=surface(tex.roof,0xca805a),
    gold=new T.MeshStandardMaterial({color:0xe7a343,metalness:.58,roughness:.38}),
    silk=surface({},0x9f2318),flame=new T.MeshBasicMaterial({color:0xffcf63});
  tile.vertexColors=true;
  silk.map=weave;
  const saffron=surface({map:weave},0xffac29),teal=surface({map:weave},0x16867c);
  const pennant=new T.BufferGeometry();
  pennant.setAttribute("position",new T.Float32BufferAttribute([-.16,0,0,.16,0,0,0,-.45,.09],3));
  pennant.setAttribute("uv",new T.Float32BufferAttribute([0,1,1,1,.5,0],2));
  pennant.computeVertexNormals();
  for(const mat of [saffron,teal,silk])mat.side=T.DoubleSide;
  const templates=new Map();
  function make(kind){
    const root=new T.Group(),batches=new Map(),obj=new T.Object3D();
    function add(mat,x,y,z,w,h,d,geo=box){
      const key=mat.uuid+geo.uuid;
      if(!batches.has(key))batches.set(key,{mat,geo,items:[]});
      obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.updateMatrix();
      batches.get(key).items.push(obj.matrix.clone());
    }
    function diya(x,y,z){
      add(gold,x,y,z,.46,.13,.46,round);
      add(flame,x,y+.18,z,.13,.32,.13,cap);
    }
    if(kind==="well"){
      add(dark,0,-1.23,0,4.5,3,4.5,round);
      add(stone,0,.38,0,4.68,.25,4.68,round);
      add(dark,0,.92,0,3.2,.92,3.2,round);
      add(stone,0,1.35,0,3.55,.22,3.55,round);
      add(surface({},0x244548),0,1.47,0,2.94,.03,2.94,round);
      for(const s of [-1,1]){
        add(beam,s*1.6,2,0,.23,3.3,.23);
        add(gold,s*1.6,3.45,0,.31,.14,.31);
      }
      add(beam,0,3.67,0,3.96,.25,.3);
      add(beam,0,2.92,0,.046,1.44,.046);
      add(gold,0,2.03,0,.54,.54,.54,round);
      add(tile,0,4.29,0,4.8,1.18,3.5,roof);
    }else if(kind==="flowers"){
      add(dark,0,-1.23,0,5,3,3.45);
      add(beam,0,.88,.54,4.45,1.28,1.43);
      const blooms=[0xff9a18,0xbd253c,0xfad857,0xffead0].map(c=>surface({},c));
      for(let i=0;i<4;i++){
        const x=i*1.07-1.59;
        add(gold,x,1.58,.54,.96,.18,.96,round);
        for(let j=0;j<28;j++){
          const d=.385*Math.sqrt(j/28),a=j*2.4;
          add(blooms[i],x+d*Math.sin(a),1.98-d*.87,.54+d*Math.cos(a),.2,.22,.2,cap);
        }
      }
      for(const s of [-1,1]){
        add(beam,s*2.29,1.88,0,.17,3.4,.17);
        for(let i=0;i<13;i++)add(blooms[i%3],s*2.29,3.2-i*.13,.12,.18,.2,.18,cap);
      }
      add(silk,0,3.54,0,5.5,.14,3.94);
      for(let j=-8;j<=8;j++)add(j%2?gold:silk,j*.32,3.4,1.95,.32,.28,.09);
    }else if(kind==="lamp"){
      add(dark,0,-.56,0,.85,2,.85);
      add(stone,0,1.34,0,.38,2,.38,round);
      for(const y of [.46,.65,1.95,2.27])add(gold,0,y,0,.67,.11,.67,round);
      diya(0,2.43,0);
      add(beam,0,2.98,0,1.24,.15,1.24);
      for(const s of [-1,1])add(beam,s*.4,2.57,0,.075,.8,.075);
      add(tile,0,3.33,0,1.54,.64,1.54,roof);
    }else{
      const rest=kind==="rest";
      add(dark,0,-1.18,0,6.4,3,5.4);
      for(let i=0;i<5;i++)add(stone,0,.18-i*.46,0,6.58,.075,5.59);
      add(stone,0,.44,0,6.7,.32,5.7);
      // Extend the risers into the ground on hillside plots.
      for(let i=0;i<8;i++)add(dark,0,-1.29+i*.09,4.98-i*.29,3,1.14+i*.18,.38);
      for(const s of [-1,1])for(const z of [-2.1,2.1]){
        const x=s*2.52;
        add(stone,x,2.28,z,.49,3.4,.49,round);
        for(const y of [.83,1.12,3.55,3.86])add(dark,x,y,z,.77,.22,.77);
        add(gold,x,1.32,z,.51,.1,.51,round);
      }
      add(beam,0,4,0,6.2,.36,5.3);
      if(rest){
        add(tile,0,5,0,7.5,1.96,6.6,roof);
        for(const s of [-1,1]){
          add(beam,s*2.42,.89,0,.79,.61,3.5);
          add(silk,s*2.43,1.25,0,.82,.12,3.44);
        }
        diya(0,1,-1.85);
        add(beam,0,.81,-1.85,.64,.4,.64);
      }else{
        add(dark,0,2.29,-.98,4.9,3.4,2.6);
        add(beam,0,2.04,.35,1.87,2.85,.15);
        for(const s of [-1,1]){
          add(stone,s*1.16,2.13,.48,.34,3.06,.44);
          add(silk,s*1.99,2.56,.47,.69,2.26,.09);
          add(gold,s*1.99,1.5,.53,.7,.09,.04);
          add(gold,s*.44,2.12,.45,.18,.18,.15,cap);
          add(dark,s*1.8,1.02,2,.42,.86,.42,round);
          diya(s*1.8,1.51,2);
        }
        add(stone,0,3.75,.49,3,.36,.67);
        const levels=kind==="tower"?6:3;
        for(let i=0;i<levels;i++){
          const w=6.25-i*.73,y=4.38+i*.96;
          add(dark,0,y,0,w+.55,.28,w+.12);
          add(gold,0,y+.1,0,w+.58,.043,w+.16);
          add(stone,0,y+.52,0,w,.88,w-.48);
          for(const s of [-1,1])for(let j=-Math.floor(w*.39);j<=Math.floor(w*.39);j++){
            add(dark,j,y+.54,s*(w-.44)/2,.53,.66,.13);
            add(stone,j,y+.54,s*(w-.25)/2,.27,.46,.17,cap);
            add(dark,s*w/2,y+.54,j,.13,.65,.5);
          }
        }
        const y=4.38+levels*.96;
        if(levels===3)add(tile,0,y+.62,0,5.6,1.64,5.4,roof);
        else add(dark,0,y,0,3,.29,2.75);
        for(const s of [-1,0,1])add(gold,s*.9,y+(levels===3?1.64:.43),0,.39,.82,.39,cap);
      }
    }
    if(kind!=="lamp"){
      const small=kind==="well"||kind==="flowers";
      const h=small?3.46:3.88,z=kind==="well"?1.58:kind==="flowers"?2.03:2.64;
      const span=small?5:7;
      add(beam,0,h,z,span*.7,.05,.05);
      for(let j=-span;j<=span;j++){
        if(Math.abs(j)===span-1){
          add(gold,j*.34,h-.11,z,.045,.23,.045);
          add(flame,j*.34,h-.42,z,.24,.44,.24,round);
          for(const sign of [-1,1])add(gold,j*.34,h-.42+sign*.23,z,.34,.07,.34,round);
        }else add([silk,saffron,teal][(j+span)%3],j*.34,h,z,1,1,1,pennant);
      }
    }
    for(const {mat,geo,items} of batches.values()){
      const m=new T.InstancedMesh(geo,mat,items.length);
      items.forEach((matrix,i)=>m.setMatrixAt(i,matrix));
      m.castShadow=m.receiveShadow=mat!==flame;
      root.add(m);
    }
    return root;
  }
  for(const a of plan.sites){
    obstacles.push({x:a.x,z:a.z,r:a.kind==="lamp"?.53:a.kind==="well"?2.29:a.kind==="flowers"?2.86:3.95,h:a.y+(a.kind==="lamp"?3.6:a.kind==="rest"?6.1:a.name?11.5:5)});
    if(!templates.has(a.kind))templates.set(a.kind,make(a.kind));
  }
  // Share meshes by distance instead of keeping hundreds of invisible buildings.
  const pools=new Map();
  let lastX=Infinity,lastZ=Infinity,lastQuality;
  return (p,q)=>{
    if(Math.hypot(lastX-p.x,lastZ-p.z)<6&&q===lastQuality)return;
    lastX=p.x;lastZ=p.z;lastQuality=q;
    for(const pool of pools.values())pool.used=0;
    for(const a of plan.sites){
      const range=(a.name?170:a.kind==="rest"?98:66)+q*18;
      if(Math.abs(a.x-p.x)>range||Math.hypot(a.x-p.x,a.z-p.z)>range)continue;
      if(!pools.has(a.kind))pools.set(a.kind,{used:0,objects:[]});
      const pool=pools.get(a.kind),i=pool.used++;
      if(!pool.objects[i]){
        const obj=templates.get(a.kind).clone();
        obj.matrixAutoUpdate=false;
        scene.add(obj);pool.objects.push(obj);
      }
      const obj=pool.objects[i];
      obj.visible=true;
      if(obj.userData.site!==a){
        obj.userData.site=a;
        obj.position.set(a.x,a.y,a.z);obj.rotation.y=a.angle;
        obj.updateMatrix();
        obj.updateMatrixWorld(true);
      }
    }
    for(const pool of pools.values())for(let i=pool.used;i<pool.objects.length;i++)pool.objects[i].visible=false;
  };
}
