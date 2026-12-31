import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
// The festival shares the existing port, road, character rigs and world clock.
export function marketScene(api){
  const {T,scene,floor,group}=api;
  const fair=group(scene,-22,0,0), cart=group(scene,-16,floor(-16,2.65),2.65);
  const wood=new T.MeshStandardMaterial({...api.woodMaps,color:0xa97549,roughness:.85});
  const brass=new T.MeshStandardMaterial({color:0xe3a949,metalness:.55});
  const ember=new T.MeshBasicMaterial({color:0xffcf73,toneMapped:false});
  const cube=new T.BoxGeometry(), orb=new T.SphereGeometry(1,10,7);
  function part(parent,geo,mat,x,y,z,w=1,h=1,d=1){
    const m=new T.Mesh(geo,mat);
    m.position.set(x,y,z);m.scale.set(w,h,d);
    m.castShadow=m.receiveShadow=mat!==ember;
    parent.add(m);
    return m;
  }
  const flags=decorateLane(api,fair,{wood,brass,ember,cube,orb},5,-10,(x,z)=>floor(x-22,z));
  const bed=group(cart,0,.5,0);
  bed.rotation.x=-.53;
  for(let j=-2;j<=2;j++)part(bed,cube,wood,0,0,j*.25,2.5,.12,.23);
  for(const side of [-1,1]){
    part(bed,cube,wood,1.38,.12,side*.48,2,.09,.09);
    const wheel=group(bed,0,0,side*.75);
    part(wheel,new T.TorusGeometry(.59,.067,6,22),wood,0,0,0);
    for(let i=0;i<5;i++)part(wheel,cube,wood,0,0,0,1.14,.052,.05).rotation.z=i*Math.PI/5;
    part(wheel,orb,brass,0,0,0,.13,.13,.14);
  }
  // Bound jute bundles with folded ends and coir lashings.
  const jute=new T.MeshStandardMaterial({color:0xb68b5a,map:api.weave,roughness:1});
  const cord=new T.MeshStandardMaterial({color:0x4c3422,roughness:1});
  const tie=new T.TorusGeometry(.25,.018,5,16);
  for(let i=0;i<4;i++){
    const sack=group(bed,-.89+i*.53,.26,-.06);
    sack.rotation.y=.08*Math.sin(i*5);
    part(sack,orb,jute,0,0,0,.295,.264,.55);
    for(const z of [-.21,.21])part(sack,tie,cord,0,0,z,1.08,.99,1);
    part(sack,cube,jute,0,0,.54,.24,.09,.1);
  }
  // Bake rigid parts in bed space, preserving the tilt animation and materials.
  bed.updateWorldMatrix(true,true);
  const inverse=bed.matrixWorld.clone().invert(),parts=new Map();
  bed.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
    if(!parts.has(o.material))parts.set(o.material,[]);
    parts.get(o.material).push(g);
  });
  bed.clear();
  for(const [material,pieces] of parts)part(bed,mergeGeometries(pieces),material,0,0,0);
  const shadow=new T.MeshBasicMaterial({transparent:true,opacity:.32,depthWrite:false,color:0x291605});
  part(cart,orb,shadow,0,.035,0,1.62,.035,.96).castShadow=false;
  let mare,rider,vendor;
  const seal=part(scene,new T.TorusGeometry(.22,.055,8,20),brass,0,0,0);
  const hide=()=>{
    cart.visible=seal.visible=false;
    if(mare)mare.visible=rider.visible=false;
    if(vendor)vendor.visible=false;
  };
  hide();
  return function update(p,state,time,dt){
    fair.visible=!p.vault && Math.hypot(p.x+22,p.z)<105;
    if(fair.visible)flags.forEach((o,i)=>o.position.x=.04*Math.sin(time*2.8+i));
    hide();
    if(!state)return;
    const stage=state.stage;
    cart.visible=fair.visible && stage!=="chase" && stage!=="lost";
    bed.rotation.x=T.MathUtils.damp(bed.rotation.x,stage==="escort"?-.1:-.53,6,dt);
    if(stage==="choice" || stage==="rescue" || stage==="escort"){
      vendor??=api.person(0xe88621);
      vendor.visible=true;vendor.cape.visible=false;
      const x=state.vx??-16.9,z=state.vz??1.22;
      vendor.position.set(x,floor(x,z)-(stage==="escort"?0:.20),z);
      vendor.rotation.y=Math.atan2(p.x-x,p.z-z);
      vendor.pose(time,stage==="escort"&&Math.hypot(p.x-x,p.z-z)>1.4 ? .8 : 0,false);
      if(stage!=="escort")vendor.rotation.x=.24;
      else vendor.rotation.x=0;
    }
    if(stage==="chase" || stage==="choice"){
      mare??=api.makeMount();
      rider??=api.person(0x863828);
      const x=state.x??-11,y=floor(x,0);
      mare.visible=rider.visible=true;rider.cape.visible=false;
      mare.position.set(x,y,0);mare.rotation.y=Math.PI/2;
      mare.animate(stage==="chase"?"run":"idle",stage==="chase" ? .49 : 3,dt);
      rider.position.set(x,y+mare.seatHeight(),0);
      rider.rotation.y=Math.PI/2;
      rider.pose(time,0,true);
    }
    if(stage==="lost"){
      seal.visible=true;
      seal.position.set(64,floor(64,0)+.65+.06*Math.sin(time*3),0);
      seal.rotation.y=time;
    }
  };
}

// Share the port's textile, flower and lantern construction across settlements.
function decorateLane(api,fair,{wood,brass,ember,cube,orb},count,start,groundAt){
  const {T}=api;
  const batches=new Map(), temp=new T.Object3D();
  function instance(mat,x,y,z,w,h,d,roll=0){
    if(!batches.has(mat))batches.set(mat,[]);
    temp.position.set(x,y,z);temp.scale.set(w,h,d);temp.rotation.z=roll;temp.updateMatrix();
    batches.get(mat).push(temp.matrix.clone());
  }
  const cloth=[0xb62c1e,0xf19a26,0x18786c,0xf9c756].map(color=>new T.MeshStandardMaterial({color,map:api.weave,side:T.DoubleSide,roughness:.87}));
  const flagGeo=new T.BufferGeometry();
  flagGeo.setAttribute("position",new T.Float32BufferAttribute([0,0,-.5,0,0,.5,.12,-.39,0,.16,-1,0],3));
  flagGeo.setIndex([0,1,2,0,2,3,2,1,3]);
  flagGeo.setAttribute("uv",new T.Float32BufferAttribute([0,1,1,1,.5,.61,.5,0],2));
  flagGeo.computeVertexNormals();
  // Warm halos share one depth-tested sprite texture, with the brass cage still visible.
  const glow=document.createElement("canvas");
  glow.width=glow.height=64;
  const ctx=glow.getContext("2d"), falloff=ctx.createRadialGradient(32,32,0,32,32,32);
  falloff.addColorStop(0,"#ffe4ac");
  falloff.addColorStop(.23,"#ffa53777");
  falloff.addColorStop(1,"#ff741000");
  ctx.fillStyle=falloff;
  ctx.fillRect(0,0,64,64);
  const glowMat=new T.SpriteMaterial({map:new T.CanvasTexture(glow),transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,opacity:.58});
  const flowers=[0xeb8019,0xb32912,0xffbf36].map(color=>new T.MeshStandardMaterial({color,roughness:.96}));
  const lantern=new T.CylinderGeometry(.78,.78,1,8);
  for(let i=0;i<count;i++){
    const x=start+i*5.6,y=groundAt(x,0)+5.15;
    for(const side of [-1,1]){
      const z=side*4.25, ground=groundAt(x,z);
      instance(wood,x,(y+ground-.36)/2,z,.16,y-ground+.36,.16);
      for(const h of [.23,.86,2.86,3.36]){
        instance(wood,x,ground+h,z,.24,.17,.24);
        instance(brass,x,ground+h+.1,z,.25,.038,.25);
      }
      // Garlands hang between the festival uprights, outside the riding lane.
      if(i<count-1)for(let n=0;n<51;n++){
        const u=n/50;
        const top=y*(1-u)+(groundAt(x+5.6,0)+5.15)*u;
        const sag=.55+.68*Math.sin(Math.PI*u);
        const mat=flowers[Math.floor(n/4+i)%3];
        instance(mat,x+5.6*u,top-sag,z,.15,.15,.14);
        if(n%10===5)for(let j=1;j<=3;j++)instance(mat,x+5.6*u,top-sag-.1*j,z,.11,.125,.11);
      }
      instance(brass,x,y,z,.17,.21,.17);
    }
    for(let j=0;j<23;j++){
      const z=(j-11)*.37,h=y-.85+.047*z*z;
      instance(wood,x,h,z,.026,.026,.39);
      if(j%6===5){
        instance(wood,x,h-.085,z,.025,.17,.025);
        instance(ember,x,h-.39,z,.21,.44,.21);
        const halo=new T.Sprite(glowMat);
        halo.position.set(x,h-.39,z);
        halo.scale.setScalar(1.65);
        fair.add(halo);
        for(let n=0;n<6;n++){
          const a=n*Math.PI/3;
          instance(brass,x+.17*Math.cos(a),h-.39,z+.17*Math.sin(a),.019,.46,.019);
        }
        instance(brass,x,h-.39,z,.349,.014,.349);
        for(const side of [-1,1])instance(brass,x,h-.39+.23*side,z,.375,.055,.375);
      }else instance(cloth[(i+j)%4],x,h,z,1,.48+.13*Math.sin(j*2),.33);
    }
  }
  const flags=[];
  for(const [mat,matrices] of batches){
    const flag=cloth.includes(mat);
    const m=new T.InstancedMesh(flag?flagGeo:mat===ember?lantern:flowers.includes(mat)?orb:cube,mat,matrices.length);
    matrices.forEach((a,i)=>m.setMatrixAt(i,a));
    m.receiveShadow=mat!==ember;
    fair.add(m);
    if(flag){m.userData.flag=true;flags.push(m);}
  }
  return flags;
}

export function festivalRoads(T,scene,woodMaps,weave,sites,height,blocked,lamps){
  const wood=new T.MeshStandardMaterial({...woodMaps,color:0xa97549,roughness:.85});
  const brass=new T.MeshStandardMaterial({color:0xe3a949,metalness:.55});
  const ember=new T.MeshBasicMaterial({color:0xffcf73,toneMapped:false});
  const props={wood,brass,ember,cube:new T.BoxGeometry(),orb:new T.SphereGeometry(1,7,5)};
  const template=new T.Group(),spots=[],pool=[];
  decorateLane({T,weave},template,props,3,-5.6,()=>0);
  function avenue(x,z,angle){
    const c=Math.cos(angle),s=Math.sin(angle);
    const y=height(x,z);
    if(y<.5)return;
    for(const u of [-5.6,0,5.6])for(const v of [-4.25,4.25]){
      const X=x+c*u+s*v,Z=z-s*u+c*v;
      if(Math.abs(height(X,Z)-y)>.32||blocked(X,Z,.16))return;
    }
    spots.push({x,y,z,angle});
    for(const u of [-5.6,0,5.6])lamps.push({x:x+c*u,y:y+3.81,z:z-s*u});
  }
  for(const t of sites){
    // Leave the centre of each crossing clear for carts and quest actors.
    const axis=t.id>=33?Math.PI/2:0;
    for(const sign of [-1,1]){
      const before=spots.length;
      for(const a of [axis,Math.PI/2-axis]){
        avenue(t.x+sign*13*Math.cos(a),t.z-sign*13*Math.sin(a),a);
        if(spots.length>before)break;
      }
    }
  }
  return (p,time,quality)=>{
    let count=0;
    if(!p.vault)for(const a of spots){
      const d=Math.hypot(p.x-a.x,p.z-a.z);
      if(d>77+quality*17)continue;
      if(!pool[count]){
        const lane=template.clone();
        lane.matrixAutoUpdate=false;
        scene.add(lane);pool.push(lane);
      }
      const lane=pool[count++];
      lane.visible=true;
      if(lane.userData.spot!==a){
        lane.userData.spot=a;
        lane.position.set(a.x,a.y,a.z);
        lane.rotation.y=a.angle;
        lane.updateMatrix();
        lane.updateMatrixWorld(true);
      }
      for(const [i,child] of lane.children.entries()){
        if(child.userData.flag)child.position.x=.04*Math.sin(time*2.8+i);
        if(child.isSprite)child.visible=d<42;
      }
    }
    for(let i=count;i<pool.length;i++)pool[i].visible=false;
  };
}
