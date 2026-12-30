// A compressed, fictional circuit. IDs are persisted in the travel register.
export const settlements = [
  [1680,-300,"Hampi","Shilpa","Nagesh","The chariot","My father cut those wheels. As a girl I kept waiting for the chariot to leave. Now I watch travellers come to it.","I sell limes to the carvers. They pay me in little stone birds."],
  [1540,480,"Beluru","Channa","Mallige","Star court","Walk around the star. At every turn another edge catches the sun. That is how I teach my apprentices to see.","I practise my steps between the pillars before the flower sellers arrive."],
  [1880,340,"Halebidu","Vani","Keshava","Twin sanctums","When my brother and I were small we would each take a shrine and race to count the elephants.","Look at the lowest band of carving. That is where the youngest hands learnt to cut stone."],
  [2120,-300,"Kempu Hatti","Ranga","Suma","Potters’ yard","Tap a fired pot with your nail. A clean ring means it will keep your water all the way to Hampi.","I carry straw along the north road. The potters pack it between their jars."],
  [2480,0,"Santepura","Indira","Basava","Cloth market","A trader brought indigo through the rain. His whole caravan arrived with blue feet.","I trade two lengths of cotton for a jar of ghee. Three if the roads flood."],
  [2270,340,"Hasiru","Uma","Gowda","Millet fields","We leave the outside rows for the birds. They find the worms before we do.","The elephants follow the tree line. I wait for the last calf before I take the cart out."],
  [500,0,"Honnegrove","Tara","Muthu","Forest apiary","Listen for the bees before you gather honey. When the pitch rises, put down the basket.","The road forks beyond the palace. Ask the stonecutters at Hampi which tools they carry."],
].map(([x,z,name,first,second,trade,tale,news],i)=>({x,z,name,first,second,trade,tale,news,id:33+i}));

// Shared junctions are deliberately split for the route planner.
export const eastRoads=[];
function road(...points){
  for(let i=1;i<points.length;i++) eastRoads.push([...points[i-1],...points[i]]);
}
road([1420,0],[1540,0],[1680,0],[1880,0],[2120,0],[2270,0],[2480,0]);
road([1500,-1230],[1680,-670],[1680,-300],[1680,0]);
road([1680,-300],[2120,-300],[2480,-300],[2480,0],[2480,340],[2270,340],[1880,340],[1880,480],[1540,480],[1540,0]);
road([2120,-300],[2120,0]);
road([1880,0],[1880,340]);
road([2270,0],[2270,340]);
road([1270,170],[1270,480],[1540,480]);
road([1880,480],[1880,760],[1800,900]);
road([360,0],[500,0],[680,0]);

export function buildDistricts(T,scene,archTex,obstacles){
  const box=new T.BoxGeometry(), roof=new T.CylinderGeometry(.19,.71,1,4).rotateY(Math.PI/4),
    round=new T.CylinderGeometry(.5,.5,1,12), orb=new T.SphereGeometry(.5,12,8),
    wheel=new T.CylinderGeometry(.5,.5,1,24).rotateX(Math.PI/2);
  const types={stone:box,wood:box,plaster:box,roof,column:round,jar:orb,wheel,cloth:box,fruit:orb};
  const materials={};
  for(const key in types) materials[key]=new T.MeshStandardMaterial({
    roughness:.86,...archTex[({column:'stone',wheel:'stone',jar:'plaster'})[key]||key]
  });
  const groups=settlements.map((town,index)=>{
    const group=new T.Group(), batches={}, obj=new T.Object3D();
    group.position.set(town.x,town.h,town.z);
    scene.add(group);
    function part(type,x,y,z,w,h,d,color,angle=0,roll=0){
      obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(0,angle,roll);obj.updateMatrix();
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
    function home(x,z,i){
      const s=Math.sign(z),h=3.2+(i%3)*.32;
      solid(x,z,3.4,3,h);
      part('stone',x,.21,z,7,.54,6.3,stone);
      part('plaster',x,h/2,z,6.8,h,6,[0xffefc4,0xe8b882,0xbcd5ce][i%3]);
      part('roof',x,h+.99,z,8,2.1,7.7,i%2?0xb26541:0xe69c68);
      part('wood',x,1.32,z-s*3.04,1.42,2.55,.15,0x603423);
      for(const side of [-1,1]){
        const u=x+side*2.2;
        part('wood',u,1.87,z-s*3.04,1.24,1.22,.15,0x392318);
        for(let k=-1;k<=1;k++)part('wood',u+k*.38,1.87,z-s*3.15,.08,1.28,.12,timber);
        part('wood',x+side*2.85,1.32,z-s*5,.14,2.65,.14,timber);
        solid(x+side*2.85,z-s*5,.09,.09,2.65);
      }
      const color=silk[i%5];
      part('cloth',x,2.67,z-s*4,6.2,.12,2.55,color);
      for(let n=-5;n<=5;n++)part('cloth',x+n*.55,2.51,z-s*5.24,.54,.26,.08,n%2?color:0xffd185);
      if(i%2){
        part('wood',x,.45,z-s*4.8,3.7,.9,.86,timber);
        solid(x,z-s*4.8,1.85,.44,.93);
        for(let k=-1;k<=1;k++){
          part('column',x+k,.96,z-s*4.8,.85,.15,.85,0xcd9550);
          part('fruit',x+k,1.06,z-s*4.8,.76,.35,.76,[0xeeb439,0x9c2815,0x758e32][k+1]);
        }
      }else part('jar',x+1.45,.52,z-s*3.85,.82,1.1,.82,0xd5804c);
    }
    for(let j=0;j<3;j++){
      home(11+j*9,-14,index+j);
      home(-11-j*9,14,index+j+1);
      if(index!==1) home(11+j*9,14,index+j+2);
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
      for(let i=0;i<6;i++)for(let j=0;j<5;j++){
        const x=-11-i*3.6,z=-11-j*3.6;
        if(index===3){
          part('jar',x,.57,z,1,1.22,1,0xd57441);
          part('column',x,1.12,z,.65,.2,.65,0xaf6838);
          solid(x,z,.48,.48,1.25);
        }else if(index===4){
          part('wood',x,1.3,z,.12,2.6,.12,timber);
          part('cloth',x+1.6,1.64,z,3.15,1.92,.07,silk[(i+j)%5]);
          solid(x+1.6,z,1.66,.08,2.6);
        }else if(index===5){
          for(let k=0;k<8;k++)part('fruit',x+k*.42,.47,z,.45,1.2,.55,0xbab648);
        }else{
          part('wood',x,.68,z,.94,1.44,.94,0xd7984f);
          part('roof',x,1.62,z,1.32,.48,1.32,0x9d492a);
          solid(x,z,.48,.48,1.44);
        }
      }
    }
    for(const [key,items] of Object.entries(batches)){
      const mesh=new T.InstancedMesh(types[key],materials[key],items.length);
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }
    return group;
  });
  return p=>groups.forEach(g=>{g.visible=!p.vault && Math.hypot(g.position.x-p.x,g.position.z-p.z)<260});
}
