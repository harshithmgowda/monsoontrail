import {tiledRoof,contactMaterial,frontage,watchtower} from "./masonry.js";
// A compressed, fictional circuit. IDs are persisted in the travel register.
export const settlements = [
  [1680,-300,"Hampi","Shilpa","Nagesh","The chariot","My father cut those wheels. As a girl I kept waiting for the chariot to leave. Now I watch travellers come to it.","I sell limes to the carvers. They pay me in little stone birds."],
  [1540,480,"Beluru","Channa","Mallige","Star court","Walk around the star. At every turn another edge catches the sun. That is how I teach my apprentices to see.","I practise my steps between the pillars before the flower sellers arrive."],
  [1880,340,"Halebidu","Vani","Keshava","Twin sanctums","When my brother and I were small we would each take a shrine and race to count the elephants.","Look at the lowest band of carving. That is where the youngest hands learnt to cut stone."],
  [2120,-300,"Kempu Hatti","Ranga","Suma","Potters’ yard","Tap a fired pot with your nail. A clean ring means it will keep your water all the way to Hampi.","I carry straw along the north road. The potters pack it between their jars."],
  [2480,0,"Santepura","Indira","Basava","Cloth market","A trader brought indigo through the rain. His whole caravan arrived with blue feet.","I trade two lengths of cotton for a jar of ghee. Three if the roads flood."],
  [2270,340,"Hasiru","Uma","Gowda","Millet fields","We leave the outside rows for the birds. They find the worms before we do.","The elephants follow the tree line. I wait for the last calf before I take the cart out."],
  [500,0,"Honnegrove","Tara","Muthu","Forest apiary","Listen for the bees before you gather honey. When the pitch rises, put down the basket.","The road forks beyond the palace. Ask the stonecutters at Hampi which tools they carry."],
  [460,740,"Kumbara","Padma","Ravi","Clay kilns","My mother marks the pots with a crescent. Look for it when you buy water at High Pass.","Take the south track for High Pass. I bring back red clay from the bend."],
  [1170,1080,"Neelapura","Leela","Hari","Indigo yard","The yarn comes out green. Only the air can turn it blue.","Our cloth leaves by the east road. The palace buys whole bolts before the rains."],
  [1170,1480,"Ragihalli","Sarasu","Somu","Finger millet","A good head of ragi curls like a sleeping hand.","Follow the north road for the dye yards. You will smell them before you see them."],
  [920,-950,"Jenumane","Nila","Mani","Wild honey","When the hill flowers open, the honey turns almost white.","Take wax to the potters in the west. They use it to seal the jars."],
  [580,-950,"Mannuru","Radha","Deva","Water jars","We bury the water jars up to their necks to keep the water cool.","The honey sellers are due from the east. My children have been watching the road all day."],
  [460,1040,"Reshmehalli","Vasanti","Giri","Silk loom","Hold this thread up against the sky. The red turns gold at dusk.","A weaver at High Pass once wove a whole monsoon into a sari. The hem was silver rain."],
  [780,1480,"Tenekere","Belli","Kiran","Seed granary","My grandmother stored these seeds in ash. They sprouted after three dry years.","The southern track leads to Ragihalli. Listen for the sound of the threshing sticks."],
  [1200,-950,"Kadujenu","Megha","Linga","Forest wax","A single hive gave us enough wax to light the whole lane on festival night.","Leave the comb near the trunk alone. That is where the next swarm begins."],
  [920,-680,"Mannina Kote","Girija","Bhima","Lamp kiln","We shape the lip of every lamp by hand so the wick never slips.","You can tell when the kiln is ready by the colour of the smoke."],
  [1680,-520,"Arasikere","Sumati","Veena","Banner looms","See the empty spaces between the birds? That is how the wind gets through.","The carvers in Hampi use our cloth to lift the dust from the stone."],
  [1490,1080,"Akki Bayalu","Chitra","Dinu","Rice terraces","We share our first sheaf with the cranes. They guard the rest from beetles.","The palace cooks came for rice and stayed for the songs."],
].map(([x,z,name,first,second,trade,tale,news],i)=>({x,z,name,first,second,trade,tale,news,id:33+i}));

// Shared junctions are deliberately split for the route planner.
export const eastRoads=[];
function road(...points){
  for(let i=1;i<points.length;i++) eastRoads.push([...points[i-1],...points[i]]);
}
road([1420,0],[1540,0],[1680,0],[1880,0],[2120,0],[2270,0],[2480,0]);
road([1500,-1230],[1680,-670],[1680,-520],[1680,-300],[1680,0]);
road([1680,-300],[2120,-300],[2480,-300],[2480,0],[2480,340],[2270,340],[1880,340],[1880,480],[1540,480],[1540,0]);
road([2120,-300],[2120,0]);
road([1880,0],[1880,340]);
road([2270,0],[2270,340]);
road([1270,170],[1270,480],[1540,480]);
road([1880,480],[1880,760],[1800,900]);
road([220,450],[220,740],[460,740],[910,740],[910,1080],[1170,1080],[1490,1080],[1800,1080],[1800,900]);
road([460,740],[460,1040],[460,1340],[460,1480],[780,1480],[1170,1480],[1170,1080]);
road([580,-710],[580,-950],[920,-950],[920,-680],[920,-420]);
road([920,-950],[1200,-950],[1500,-950],[1500,-1230]);
road([360,0],[500,0],[632,0],[680,0]);

export function buildDistricts(T,scene,archTex,obstacles,height,{camps,trailDist,houseWindows,lamps,weave}){
  // Rows share materials and instance batches with the village houses.
  const streets=[];
  for(const side of [-1,1]){
    for(const x of [645,655,665,695,705,715]){
      streets.push([x,side*53]);
      if(x!==665 && x!==695) streets.push([x,side*21]);
    }
  }
  const blocks=[{x:680,z:0,h:5.2,streets}];
  for(const x of [191,277,421,569,787,875,950]){
    const streets=[];
    for(const [i,offset] of [-15,-5,5,15].entries()){
      const u=x+offset;
      const side=i%2===0?1:-1;
      streets.push([u,side*11]);
      if(i===1 || i===2)streets.push([u,-side*11]);
    }
    blocks.push({x,z:0,h:height(x,0),streets});
  }
  // Match the positions of the old circular camps and preserve their approach roads.
  for(const a of camps.slice(8,21)){
    const ring=[];
    for(let i=0;i<10;i++){
      const theta=i*Math.PI/5, dx=17*Math.sin(theta), dz=17*Math.cos(theta);
      if(trailDist(a.x+dx,a.z+dz)<4) continue;
      ring.push({dx,dz,theta,i});
    }
    blocks.push({...a,ring,fort:[8,11,13,20].includes(a.id)});
  }
  const box=new T.BoxGeometry(), roof=tiledRoof(T),
    round=new T.CylinderGeometry(.5,.5,1,12), orb=new T.SphereGeometry(.5,12,8),
    wheel=new T.CylinderGeometry(.5,.5,1,24).rotateX(Math.PI/2);
  const types={spice:new T.ConeGeometry(.5,1,18),stone:box,wood:box,plaster:box,roof,column:round,jar:orb,wheel,cloth:box,fruit:orb,window:box,brass:orb,shade:new T.PlaneGeometry().rotateX(-Math.PI/2)};
  const materials={};
  for(const key in types) materials[key]=new T.MeshStandardMaterial({
    roughness:.86,...archTex[({column:'stone',wheel:'stone',jar:'plaster'})[key]||key]
  });
  materials.roof.vertexColors=true;
  materials.cloth.map=weave;
  materials.brass.metalness=.7;
  materials.brass.roughness=.35;
  materials.shade=contactMaterial(T);
  materials.window.emissive.setHex(0xff9b40);
  materials.window.emissiveIntensity=0;
  houseWindows.push(materials.window);
  const groups=settlements.concat(blocks).map((town,index)=>{
    const group=new T.Group(), batches={}, obj=new T.Object3D();
    group.position.set(town.x,town.h,town.z);
    group.updateMatrix();
    group.visible=false;
    group.matrixAutoUpdate=false;
    scene.add(group);
    let placement=null;
    function part(type,x,y,z,w,h,d,color,angle=0,roll=0,tilt=0){
      obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(tilt,angle,roll);obj.updateMatrix();
      if(placement)obj.matrix.premultiply(placement);
      (batches[type]??=[]).push([obj.matrix.clone(),new T.Color(color)]);
    }
    function solid(x,z,rx,rz,h){
      obstacles.push({x:town.x+x,z:town.z+z,rx,rz,h:town.h+h});
    }
    const sandstone=0xefd1a0, basalt=0x878484, timber=0x875336;
    const stone=index===1||index===2?basalt:sandstone;
    const silk=[0xc64122,0xe2992b,0x18807a,0x99334a,0x35477e];
    function pillar(x,z,h){
      part('column',x,h/2,z,.62,h,.62,stone);
      for(const y of [.22,.53,h-.49,h-.17])
        part('stone',x,y,z,1,.26,1,stone);
      solid(x,z,.47,.47,h);
    }
    function building(x,z,angle,scale,variant,fort=false){
      placement=new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(scale,scale,scale)).setPosition(x,0,z);
      if(fort)watchtower(part);
      else {
        frontage(part,variant,town.id>=18 && town.id<=20);
        const pos=new T.Vector3(-2.29,2.15,4.83).applyMatrix4(placement).add(group.position);
        lamps.push({x:pos.x,y:pos.y,z:pos.z});
      }
      placement=null;
    }
    function home(x,z,i){
      const s=Math.sign(z);
      building(x,z,s>0?Math.PI:0,1,i);
      solid(x,z,3.4,3,5.8);
      for(const side of [-1,1])solid(x+side*2.85,z-s*5,.1,.1,2.85);
      if(i%2)solid(x,z-s*4.8,1.85,.44,.93);
    }
    if(town.id>=45)for(const side of [-1,1])for(const sign of [-1,1]){
      part('shade',side*5.6,.04,sign*16.5,4,1,7,0xffffff);
    }
    if(town.ring){
      for(const {dx,dz,theta,i} of town.ring){
        building(dx,dz,theta+Math.PI,town.fort?1:.72,town.id+i,town.fort);
        obstacles.push({x:town.x+dx,z:town.z+dz,r:3.85,h:town.h+(town.fort?8.5:4.4)});
      }
    }else if(town.streets){
      town.streets.forEach(([x,z],i)=>home(x-town.x,z,index+i));
    }else{
    for(let j=0;j<3;j++){
      home(11+j*9,-14,index+j);
      home(-11-j*9,14,index+j+1);
      if(index!==1) home(11+j*9,14,index+j+2);
    }
    // A paved market crossing with inlaid borders and shaded pottery stalls.
    if(town.id>=40 && town.id!==46 && town.id!==50){
      for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
        const rim=Math.max(Math.abs(i),Math.abs(j))===4;
        part("stone",i*1.37,-.063,j*1.37,1.35,.17,1.35,rim?0x95664c:[0xc5a886,0xc4ab8f,0xb19678][Math.abs(i+7*j)%3]);
      }
      for(const side of [-1,1]){
        for(let i=5;i<=21;i++){
          for(const edge of [-1,1]){
            part("stone",edge*3.6,.006,side*i*1.36,.28,.044,1.32,0xa7875e);
            part("stone",side*i*1.36,.006,edge*3.6,1.32,.044,.28,0xa7875e);
          }
        }
        for(const x of [10,19,28]){
          const z=side*8;
          part("wood",x,.55,z,3.4,1,1.2,timber);
          solid(x,z,1.7,.6,1.2);
          part("shade",x,.036,z,5,1,3,0xffffff);
          for(const s of [-1,1])part("wood",x+s*1.57,1.35,z,.1,2.7,.1,timber);
          part("cloth",x,2.65,z,3.86,.12,2.35,silk[(index+x)%5],0,0,-side*.16);
          // Festival valance and shallow brass trays of turmeric, chilli and herbs.
          for(let j=-7;j<=7;j++){
            part("cloth",x+j*.25,2.38,z-side*1.12,.245,.21,.06,j%3?silk[(index+x)%5]:0xf4bd4a);
          }
          for(let j=-2;j<=2;j++){
            const u=x+j*.57;
            part("column",u,1.12,z,.54,.16,.54,0xaf7330);
            part("spice",u,1.36,z,.51,.35,.51,[0xd54b18,0xf4a817,0xa92611,0x798036,0xe4b969][j+2]);
          }
        }
      }
    }
    // Verge gardens, low stone edging and oil lamps leave both road axes open.
    for(const side of [-1,1]){
      for(const sign of [-1,1]){
        const X=sign*7.6,Z=side*8.2;
        part('column',X,.72,Z,.32,1.5,.32,stone);
        part('column',X,1.48,Z,.75,.16,.75,0xa06d32);
        part('fruit',X,1.71,Z,.19,.39,.19,0xffbe4a);
        solid(X,Z,.24,.24,1.62);
        for(let row=0;row<3;row++){
          const u=sign*(12+row*8.8),v=side*21;
          part('stone',u,.2,v,6,.44,1.35,stone);
          solid(u,v,3,.68,.44);
          for(let n=0;n<16;n++){
            const x=u-2.7+n*.36;
            part('fruit',x,.64,v,.82,.78,.95,n%2?0x44551f:0x566529);
            part('fruit',x,1+.14*Math.sin(n*7),v+.3*Math.sin(n),.27,.24,.25,n%3?0xf29c29:0xbd3115);
          }
        }
      }
      for(let i=0;i<28;i++){
        const X=side*(7+Math.sin(i*3.6)*.6),Z=(i<14?-1:1)*(10+i%14*1.62);
        for(let j=-2;j<=2;j++)
          part('fruit',X+j*.14,.27,Z,.17,.58+.28*Math.cos(i+j),.26,(i+j)%2?0x6a7c35:0x43552a,i,j*.48);
      }
    }
    if(index<3){
      for(let i=0;i<15;i++)for(let j=0;j<12;j++)
        part('stone',-32+i*1.85,-.051,-26+j*1.8,1.83,.16,1.78,[0xc7ae90,0xb79c7d,0xcfb599][(i*17+j*j)%3]);
    }
    if(index===0){
      // Chariot court, paired arcades and a receding stepped gateway.
      for(const z of [-9,-24]){
        for(let x=-29;x<=-9;x+=4)if(x!==-17||z!==-9)pillar(x,z,4);
        part('stone',-19,4.25,z,22,.58,1.55,stone);
      }
      for(const z of [-20,-13])pillar(-29,z,6);
      for(let j=0;j<8;j++){
        part('stone',-29,6.5+j*1.18,-16.5,6-j*.48,1.2,11-j*.99,stone);
        part('stone',-29,7+j*1.18,-16.5,6.6-j*.48,.34,11.6-j*.99,0xd79d67);
        for(let n=-4+j*.5;n<=4-j*.5;n++)part('column',-26+j*.24,6.44+j*1.18,-16.5+n,.45,1,.45,stone);
      }
      solid(-17,-16.5,2.75,2.05,5);
      part('stone',-17,1.25,-16.5,5.4,1.55,3.4,stone);
      for(const s of [-1,1])for(const t of [-1,1]){
        part('wheel',-17+s*1.58,.96,-16.5+t*1.78,1.92,1.92,.48,0xc89060);
        part('wheel',-17+s*1.58,.96,-16.5+t*2.05,.66,.66,.19,stone);
        for(let spoke=0;spoke<8;spoke++){
          const theta=spoke*Math.PI/4;
          part('stone',-17+s*1.58+.57*Math.cos(theta),.96+.57*Math.sin(theta),-16.5+t*2.03,.65,.085,.09,stone,0,theta);
        }
        part('column',-17+s*1.9,3.1,-16.5+t*1.15,.45,2.3,.45,stone);
      }
      for(let t of [-1,1]){
        part('stone',-17,2.08,-16.5+t*1.22,5,.26,1,0xffdfaf);
        for(let j=-3;j<=3;j++)part('jar',-17+j*.61,1.83,-16.5+t*1.69,.38,.42,.4,stone);
      }
      for(let j=0;j<4;j++)part('stone',-17,4.2+j*.38,-16.5,5.5-j,.4,3.8-j*.74,stone);
    }else if(index<=2){
      for(const x of index===1?[-18]:[-24,-12]){
        const z=-19;
        solid(x,z,5.6,5.6,10);
        solid(x,z+6.3,1.58,1.45,1.65);
        for(let j=0;j<13;j++){
          const width=j<4?8.8-j*.32:j===4?6.6:8.7-(j-5)*.86;
          const y=j<4?.22+j*.42:j===4?3.3:5.25+(j-5)*.59;
          for(let t=0;t<3;t++)part('stone',x,y,z,width,j===4?3.4:.47,width,j%2?stone:0xafa694,t*Math.PI/6);
        }
        for(let step=0;step<6;step++){
          part('stone',x,1.45-step*.255,z+5+step*.51,3.15,.33,.63,stone);
        }
        for(let n=0;n<24;n++){
          const a=n*Math.PI/12;
          part('column',x+4.36*Math.sin(a),3.35,z+4.36*Math.cos(a),.58,3.47,.58,stone);
          part('jar',x+4.95*Math.sin(a),1.08,z+4.95*Math.cos(a),.72,.54,.72,0xb7aa99);
        }
        part('fruit',x,10.2,z,1,1.65,1,0xf5b849);
        part('wood',x,3,z+4.75,1.92,3.2,.24,0x33201b);
        for(const s of [-1,1])pillar(x+s*2,-11,4.75);
        part('stone',x,4.9,-11,6,.48,3,stone);
      }
    }else{
      const craft=3+(index-3)%4;
      if(town.id>=45){
        // Workshops have a roofed working bay, field villages an open threshing yard.
        const field=craft===5;
        for(const x of [-30,-20,-10]){
          for(const z of [-30,-8]){
            part("wood",x,field?.64:2,z,.22,field?1.28:4,.22,timber);
            solid(x,z,.13,.13,field?1.28:4);
          }
        }
        if(field){
          for(const z of [-30,-8])for(const h of [.48,1.06])part("wood",-20,h,z,20,.13,.12,timber);
          for(const z of [-30,-8])solid(-20,z,10,.12,1.15);
        }else{
          for(const x of [-25,-15]){
            part("roof",x,4,-19,10.5,2.55,23.4,0xac6843);
            for(const z of [-30,-8])part("wood",x,3.87,z,10.5,.32,.31,timber);
          }
        }
      }
      for(let i=0;i<6;i++)for(let j=0;j<5;j++){
        const x=-11-i*3.6,z=-11-j*3.6;
        if(craft===3){
          part('jar',x,.57,z,1,1.22,1,0xd57441);
          part('column',x,1.12,z,.65,.2,.65,0xaf6838);
          solid(x,z,.48,.48,1.25);
        }else if(craft===4){
          part('wood',x,1.3,z,.12,2.6,.12,timber);
          part('cloth',x+1.6,1.64,z,3.15,1.92,.07,silk[(i+j)%5]);
          solid(x+1.6,z,1.66,.08,2.6);
        }else if(craft===5){
          for(let k=0;k<8;k++)part('fruit',x+k*.42,.47,z,.45,1.2,.55,0xbab648);
        }else{
          part('wood',x,.68,z,.94,1.44,.94,0xd7984f);
          part('roof',x,1.62,z,1.32,.48,1.32,0x9d492a);
          solid(x,z,.48,.48,1.44);
        }
      }
    }
    }
    for(const [key,items] of Object.entries(batches)){
      const mesh=new T.InstancedMesh(types[key],materials[key],items.length);
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
      mesh.castShadow=mesh.receiveShadow=key!=="shade";
      if(key==="shade")mesh.renderOrder=2;
      mesh.matrixAutoUpdate=false;
      mesh.updateMatrix();
      mesh.userData.isDetail=key==="spice"||key==="fruit"||key==="jar"||key==="brass"||key==="shade";
      group.add(mesh);
    }
    group.updateMatrixWorld(true);
    return group;
  });
  let lastX=Infinity,lastZ=Infinity,lastQ=-1,lastV=null;
  return (p,quality)=>{
    if(Math.hypot(p.x-lastX,p.z-lastZ)<1 && quality===lastQ && !!p.vault===lastV)return;
    lastX=p.x;lastZ=p.z;lastQ=quality;lastV=!!p.vault;
    for(let i=0;i<groups.length;i++){
      const g=groups[i];
      const distance=Math.hypot(g.position.x-p.x,g.position.z-p.z);
      g.visible=!p.vault && distance<260;
      if(!g.visible)continue;
      const showDetail=distance<95+quality*22;
      for(const child of g.children){
        const detail=child.userData.isDetail;
        child.visible=!detail || showDetail;
      }
    }
  };
}
