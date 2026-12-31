import tree from "../field/island_tree_02.pack";
import flowers from "../field/periwinkle_plant.pack";
import grass from "../field/grass_medium_01.pack";
import stone from "../field/rock_moss_set_02.pack";
import stump from "../field/tree_stump_01.pack";
import basket from "../field/wicker_basket_01.pack";
import fruit from "../field/bananas.pack";
import pot from "../field/brass_pot_01.pack";

// Poly Haven CC0, see preview/credits.txt. Keep quantized source vertices intact.
// The instance transforms include the glTF decoder scale and pivot.
const models=[];
export async function loadScenery(T,loader){
  await Promise.all([tree,flowers,grass,stone,stump,basket,fruit,pot].map(async(bytes,id)=>{
    const root=(await loader.parseAsync(bytes.buffer,"")).scene;
    root.updateMatrixWorld();
    const parts=models[id]=[];
    const full=new T.Box3().setFromObject(root);
    root.traverse(o=>{
      if(!o.isMesh)return;
      const box=id===0?full:new T.Box3().setFromObject(o);
      const size=box.getSize(new T.Vector3()),mid=box.getCenter(new T.Vector3());
      const transform=new T.Matrix4().makeTranslation(-mid.x,-box.min.y,-mid.z).multiply(o.matrixWorld);
      const unit=1/Math.max(.001,id===6?Math.max(size.x,size.z):size.y);
      transform.premultiply(new T.Matrix4().makeScale(unit,unit,unit));
      if(id<3){
        o.material.side=T.DoubleSide;
        o.material.shadowSide=T.DoubleSide;
        if(o.material.alphaTest)o.material.alphaTest=.41;
      }
      parts.push({geo:o.geometry,mat:o.material,transform});
    });
  }));
}
export function placeScenery(T,scene,height,settlements,blocked,obstacles){
  const zones=[];
  function zone(x,z,roadAxis){
    const group=new T.Group(), batches=new Map();
    group.position.set(x,0,z);
    scene.add(group);zones.push(group);
    let seed=913+Math.abs(x*137+z*17);
    const rnd=()=> (seed=seed*16807%2147483647)/2147483647;
    function put(id,u,v,s,offset=0){
      if(height(x+u,z+v)<.28)return;
      const parts=models[id],rotation=rnd()*Math.PI*2;
      const base=new T.Matrix4().makeRotationY(rotation).scale(new T.Vector3(s,s,s))
        .setPosition(u,height(x+u,z+v)+offset,v);
      const chosen=id===0?parts:[parts[Math.floor(rnd()*parts.length)]];
      for(const part of chosen){
        if(!batches.has(part))batches.set(part,{id,list:[]});
        batches.get(part).list.push(base.clone().multiply(part.transform));
      }
    }
    function verge(u,v){
      for(let j=0;j<12;j++){
        const a=u+2.6*(rnd()-.5),b=v+1.3*(rnd()-.5);
        if(!blocked(x+a,z+b,.14))put(j%4?2:1,a,b,.23+rnd()*.39,-.035);
      }
    }
    function wares(u,v){
      put(5,u,v,.36,-.015);
      put(6,u,v,.39,.26);
      put(7,u+.58,v,.48);
      put(7,u+.43,v+.38,.24);
    }
    if(roadAxis==="north"||roadAxis==="east"){
      const along=(u,v)=>roadAxis==="north"?[v,u]:[u,v];
      for(const side of [-1,1]){
        for(let i=-27;i<=27;i+=9){
          const [u,v]=along(i,side*(4.65+rnd()));
          verge(u,v);
          if(i%18===0)put(3,u,v,.3+rnd()*.48,-.14);
        }
        const [u,v]=along(side*12,side*7);
        put(0,u,v,11+rnd()*5,-.26);
        obstacles.push({x:x+u,z:z+v,r:.46,h:height(x+u,z+v)+9});
        put(4,u+1.2,v+1,.72,-.15);
      }
    }else if(x===-21&&z===0){
      for(const side of [-1,1]){
        for(let i=-12;i<=16;i+=4)verge(i,side*(3.12+rnd()*.48));
        for(const u of [-7,4,13])wares(u,side*3.93);
        put(0,side*9,side*9.5,13,-.24);
      }
    }else{
      for(const side of [-1,1]){
        if(!blocked(x+side*9,z+side*6.9,.5))wares(side*9,side*6.9);
        for(const i of [-18,-11,11,18])verge(i,side*4.95);
        if(roadAxis===null)continue;
        for(const sign of [-1,1]){
          verge(side*5.8,sign*13);
          verge(side*5.5,sign*23);
          const u=side*(10+rnd()*6),v=sign*34;
          put(0,u,v,10+rnd()*5,-.23);
          obstacles.push({x:x+u,z:z+v,r:.46,h:height(x+u,z+v)+8});
          put(4,u+2,v+1,.86,-.11);
          for(let j=0;j<4;j++)put(3,u+rnd()*4-2,v+rnd()*2,.29+rnd()*.54,-.16);
        }
      }
    }
    for(const [part,{id,list}] of batches){
      const mesh=new T.InstancedMesh(part.geo,part.mat,list.length);
      list.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.castShadow=id!==2 && id!==1;
      mesh.receiveShadow=true;
      mesh.userData.detail=id===1||id===2;
      mesh.userData.range=id===0?100:id===2||id===1?32:48;
      group.add(mesh);
    }
  }
  zone(-21,0);
  for(const t of settlements)zone(t.x,t.z,t.id>=45?undefined:null);
  for(const [x,z] of [[460,890],[460,1190],[920,-810],[920,-550],[1680,-410]])
    zone(x,z,"north");
  for(const [x,z] of [[620,1480],[960,1480],[1060,-950],[1350,-950],[1330,1080],[1650,1080]])
    zone(x,z,"east");
  return (p,quality)=>{
    for(const g of zones){
      const d=Math.hypot(g.position.x-p.x,g.position.z-p.z);
      g.visible=!p.vault&&d<155;
      if(g.visible)for(const m of g.children){
        m.visible=d<m.userData.range+quality*12;
        if(m.userData.detail)m.count=Math.ceil(m.instanceMatrix.count*(quality===0?.38:quality===1?.7:1));
      }
    }
  };
}
