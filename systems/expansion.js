import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
// systems/expansion.js
// Modular open-world expansion for The Monsoon Trail: Echoes of Bharat
// Adds 12 connected settlements, straight highways, furnished enterable pavilions,
// banana/coconut/rice paddies, water buffalo herds, extra boats, fishing, campsites,
// horse race, treasure chests, festival sky lanterns, volumetric cloud layer,
// killable non-essential NPCs with witness panic/bounty/guards, and all 10 playable story missions.

export const extraCamps = [
  [-88, 125, "Fishing village"],
  [4, 225, "Coconut plantations"],
  [-260, 290, "Hidden river settlement"],
  [63, 195, "Riverside village"],
  [360, 0, "Agricultural village"],
  [680, 0, "Vijayanagara capital"],
  [1020, 0, "Royal palace"],
  [1420, 0, "Eastern trade route"],
  [310, -480, "Mountain pass"],
  [125, -820, "Hill fortress"],
  [520, -210, "Bandit hideout"],
  [640, -140, "Festival square"],
].map(([x, z, name], idx) => ({ x, z, name, id: 21 + idx }));

// Straight continuous highways + winding mountain passes + branching routes
export const extraLanes = [
  // Straight East-West Royal Highway (uninterrupted flat riding road!)
  [146,0,360,0],
  [360, 0, 680, 0],
  [680,0,728,0],[728,0,988,0],[988,0,1020,0],[1072,0,1420,0],
  ...[-1,1].flatMap(s=>[
    [632,0,632,40*s],[632,40*s,680,40*s],[680,40*s,728,40*s],[728,40*s,728,0],
    [988,0,1008,26*s],[1008,26*s,1054,26*s],[1054,26*s,1072,0],
  ]),
  [1420, 0, 1800, 900],
  // Coastal & Plantation Road
  [-26, 0, -88, 125],
  [-88, 125, 4, 225],
  [4, 225, 63, 195],
  // Straight South Riverside Road from King's Bridge
  [63, 0, 63, 195],
  [63, 195, 220, 450],
  // Branching Highland / Capital / Festival / Bandit connections
  [360, 0, 310, -220],
  [360, 0, 520, -210],
  [520, -210, 640, -140],
  [640,-140,680,-40],
  [680,40,910,740],
  [728,-40,920,-420],
  [1054,26,1270,170],
  [310, -220, 310, -480],
  [310, -480, 125, -820],
  [125, -820, 170, -1530],
  [310, -480, 580, -710],
  [1420, 0, 1500, -1230],
];

// Boat estuary & island routes
export const extraSeaLanes = [
  [-116, 125, -212, 290],
  [-260, 290, -610, 430],
  [-44, 0, -116, 125],
];

export const MISSION_DEFS = [
  { id: "m_merchant", title: "The Missing Merchant", giver: "Port Market", reward: 45, honor: 15, desc: "Investigate a vanished spice merchant, follow 3 forest clues south, and rescue him from ambushers." },
  { id: "m_ghats", title: "Shadows of the Ghats", giver: "Mountain Pass", reward: 55, honor: 18, desc: "Ride north to Mountain Pass, inspect 3 signal fires, and defeat the Ghat bandit leader." },
  { id: "m_river", title: "The River of Secrets", giver: "Fishing Village", reward: 50, honor: 12, desc: "Board a wooden boat and sail to the Hidden River Settlement to recover the smuggler's chart." },
  { id: "m_temple", title: "The Temple Guardian", giver: "Royal Temple", reward: 65, honor: 24, desc: "Protect the Ancient Temple courtyard from 2 waves of raiding bandits (6 enemies)." },
  { id: "m_caravan", title: "The Forgotten Caravan", giver: "Agricultural Village", reward: 70, honor: 22, desc: "Escort a merchant safely down the straight Royal Highway to Vijayanagara Capital." },
  { id: "m_rescue", title: "The Monsoon Rescue", giver: "Fishing Village", reward: 60, honor: 28, desc: "Swim through flooded coastal waters west of Fishing Village and rescue 3 stranded villagers." },
  { id: "m_message", title: "The Royal Message", giver: "Riverside Village", reward: 65, honor: 16, desc: "Ride a timed relay across Riverside Village, Agricultural Village, and the Royal Palace." },
  { id: "m_siege", title: "Siege of the Eastern Fort", giver: "Hill Fortress", reward: 95, honor: 25, desc: "Storm the Hill Fortress battlements, defeat the commander and guards, and raise the royal banner." },
  { id: "m_manuscript", title: "The Lost Manuscript", giver: "Meera · Malabar Coast", reward: 100, honor: 25, desc: "Unite the three sea-chart pages across Tide Isle, Sahyadri Falls, and Vijayanagara Clock." },
  { id: "m_finale", title: "Echoes of Bharat", giver: "Royal Palace", reward: 150, honor: 35, desc: "Trigger the cinematic finale shaped by your honor, rescues, alliances, and deeds." },
];

export function createExpansion(api) {
  const {
    T, scene, group, box, pole, ball, mesh, tube, form,
    floor, height, blocked, dist, say, panel, button, close, save,
    honor, chime, tone, sfxWeapon, spawnHitSparks, roarSfx,
    person, ship, camps, residents, getP, setFocus, setPin, clearRoute,
    setCut, getTime, getYaw, setYaw, getCam, getNight, getCloud, getRain,
    setTimeOfDay, getKeys, isActive, triggerEnding, resetPlayerSafe,
    getArchTex, getWeave, getGranite, getCrown, brown, cream, gold, red,
  } = api;

  const { sin, cos, PI, abs, max, min, hypot, atan2 } = Math;
  const clamp = (v, lo, hi) => max(lo, min(hi, v));

  const state = {
    guards: [],
    mEnemies: [],
    mObjects: [],
    buffaloes: [],
    extraBoats: [],
    campsites: [],
    chests: [],
    fishSpots: [],
    skyLanterns: [],
    clouds: [],
    raceRings: [],
    caravanNpc: null,
    missionTimer: 0,
    fishState: null,
    raceState: null,
    bountyCool: 0,
    built: false,
    ambushCooldown: 20,
    activeM: null,
    cinemaCut: null,
    activeExtraBoat: null,
  };

  function ensureSave() {
    const p = getP();
    p.missions ??= {};
    p.killedNpcs ??= [];
    p.lootedNpcs ??= [];
    p.bounty ??= 0;
    p.chests ??= [];
    p.rescued ??= 0;
    p.fishCaught ??= 0;
    p.raceBest ??= 0;
    p.mState ??= {};
    if (p.step >= 6) p.missions.m_manuscript = 2;
    else if (p.step > 0 && !p.missions.m_manuscript) p.missions.m_manuscript = 1;
    return p;
  }

  // ---- Helper: realistic arching coconut palm frond texture + banana cluster ----
  let _frondMat = null;
  function getFrondMat() {
    if (_frondMat) return _frondMat;
    const fc = document.createElement("canvas"); fc.width = 128; fc.height = 256;
    const fa = fc.getContext("2d");
    fa.clearRect(0, 0, 128, 256);
    fa.strokeStyle = "#3f6e27"; fa.lineWidth = 6;
    fa.beginPath(); fa.moveTo(64, 256); fa.lineTo(64, 14); fa.stroke();
    for (let y = 24; y < 236; y += 11) {
      const span = 56 * Math.sin(((y - 12) / 236) * PI);
      fa.strokeStyle = y % 22 ? "#2f6422" : "#447c2b";
      fa.lineWidth = 6.5;
      fa.beginPath(); fa.moveTo(64, y); fa.quadraticCurveTo(64 - span * 0.6, y - 6, 64 - span, y + 10); fa.stroke();
      fa.beginPath(); fa.moveTo(64, y); fa.quadraticCurveTo(64 + span * 0.6, y - 6, 64 + span, y + 10); fa.stroke();
    }
    const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace;
    _frondMat = new T.MeshStandardMaterial({ map: ft, alphaTest: 0.25, roughness: 0.72, side: T.DoubleSide });
    return _frondMat;
  }
  const palmBlade=api.palmFrond(18);
  const frondSkin=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.73});
  const palmBark=new T.MeshStandardMaterial({...api.getArchTex().wood,color:0x957156,roughness:.91});
  function addPalm(parent, x, y, z, h = 7.5) {
    const lean = sin(x * 0.3 + z * 0.2) * 0.85;
    tube(parent,palmBark,.19,[[x,y-.3,z],[x+lean*.32,y+h*.52,z],[x+lean,y+h,z]]);
    for (let k=0;k<10;k++) {
      const frond=new T.Mesh(palmBlade,frondSkin);
      frond.position.set(x+lean,y+h,z);
      frond.scale.set(1.18,1.75,.78+.11*sin(k+z));
      frond.rotation.set(.4*sin(k*2.45),k*2.4+x*.17,0,"YXZ");
      frond.receiveShadow=true;
      parent.add(frond);
    }
  }
  // A raised midrib, rolled margins and a drooping tip on each banana blade.
  // Fine lateral veins run outwards from a pale central rib.
  const veins=document.createElement("canvas");
  veins.width=256;veins.height=512;
  const ink=veins.getContext("2d");
  ink.fillStyle="#bbc396";ink.fillRect(0,0,256,512);
  for(let row=-2;row<600;row+=2){
    for(const side of [-1,1]){
      ink.strokeStyle=sin(row*19+side)>.12?"#fffbd75a":"#182e114f";
      ink.beginPath();ink.moveTo(128,row);
      ink.quadraticCurveTo(128+side*80,row-18,128+side*132,row-52+sin(row)*3);
      ink.stroke();
    }
  }
  ink.fillStyle="#fff3bb";ink.fillRect(126,0,4,512);
  const skin=new T.CanvasTexture(veins);
  skin.colorSpace=T.SRGBColorSpace;
  const bananaSkin=new T.MeshStandardMaterial({map:skin,bumpMap:skin,bumpScale:.008,vertexColors:true,side:T.DoubleSide,roughness:.54});
  const blade=new T.PlaneGeometry(1,1,8,24);
  const bp=blade.attributes.position, shades=[];
  for(let i=0;i<bp.count;i++){
    const t=bp.getY(i)+.5, w=bp.getX(i);
    const width=Math.pow(Math.sin(PI*t),.57)*(.68+.045*sin(i*72));
    bp.setXYZ(i,w*width,1.1*sin(t*2.9)-.63*w*w*width+.025*sin(i*17),t*2.1);
    const light=(w===0?1.65:1)+.18*sin(i*1.27);
    shades.push(.105*light,.235*light,.032*light);
  }
  blade.setAttribute("color",new T.Float32BufferAttribute(shades,3));
  blade.computeVertexNormals();
  const stalk=new T.MeshStandardMaterial({color:0x52612a});
  function addBanana(parent,x,y,z) {
    pole(parent,stalk,x,y+.95,z,.18,1.9,.18);
    for(let k=0;k<7;k++){
      const lm=new T.Mesh(blade,bananaSkin);
      lm.position.set(x,y+1.86,z);
      lm.rotation.set(.54*sin(k*1.36),k*2.4+x,.2*cos(k),"YXZ");
      lm.castShadow=lm.receiveShadow=true;
      parent.add(lm);
    }
  }

  // ---- Build Enterable Furnished Indian Pavilion / Cottage ----
  function addEnterableHouse(x, z, wallColor = 0xe9dbc2, roofColor = 0x8b3a24) {
    const y = floor(x, z);
    const g = group(scene, x, y, z);
    const tex = getArchTex();
    const wMat = new T.MeshStandardMaterial({ color: wallColor, ...(tex.plaster || {}), roughness: 0.92, side: T.DoubleSide });
    const rMat = new T.MeshStandardMaterial({ color: roofColor, ...(tex.roof || {}), roughness: 0.86, side: T.DoubleSide });
    const tMat = new T.MeshStandardMaterial({ color: 0x5a361e, ...(tex.wood || {}), roughness: 0.84 });
    const matMat = new T.MeshStandardMaterial({ color: 0xc28a45, roughness: 0.9 });
    // Raised stone plinth floor extending downward into terrain so corners never float
    box(g, 0x8a7558, 0, -0.45, 0, 6.4, 1.38, 5.4);
    // Back wall + left/right walls (open wide south doorway!)
    box(g, wMat, 0, 1.75, -2.35, 6.0, 3.1, 0.26);
    box(g, wMat, -2.85, 1.75, 0, 0.26, 3.1, 4.9);
    box(g, wMat, 2.85, 1.75, 0, 0.26, 3.1, 4.9);
    // Front pillars flanking wide open walk-in entrance
    for (let sx of [-2.85, -1.25, 1.25, 2.85]) pole(g, tMat, sx, 1.75, 2.35, 0.2, 3.1, 0.2);
    box(g, tMat, 0, 3.25, 2.35, 6.0, 0.26, 0.26);
    // Pitched tiled roof lifted cleanly above camera sightline when standing inside
    const roof = new T.Mesh(new T.CylinderGeometry(0.5, 5.0, 2.0, 4).rotateY(PI / 4), rMat);
    roof.position.set(0, 4.45, 0); roof.scale.set(1.12, 1, 0.96); roof.castShadow = true; g.add(roof);
    // Furnished interior: woven mat, low teak table, terracotta pots, wooden cot & warm brass lamp!
    box(g, matMat, -1.1, 0.27, -0.7, 2.1, 0.05, 1.3);
    box(g, tMat, 1.3, 0.55, -0.6, 1.5, 0.1, 0.95);
    for (let lx of [-0.6, 0.6]) for (let lz of [-0.35, 0.35]) pole(g, tMat, 1.3 + lx, 0.38, -0.6 + lz, 0.08, 0.32, 0.08);
    ball(g, 0x9b4d2a, -1.8, 0.52, -1.6, 0.45, 0.58, 0.45);
    ball(g, 0x9b4d2a, 1.9, 0.45, -1.7, 0.36, 0.44, 0.36);
    box(g, 0x8a2c1c, -1.1, 0.34, -1.15, 0.7, 0.14, 0.38); // pillow
    pole(g, 0xdaa648, 1.3, 0.68, -0.6, 0.18, 0.16, 0.18);
    ball(g, new T.MeshBasicMaterial({ color: 0xffcf70 }), 1.3, 0.84, -0.6, 0.1, 0.14, 0.1);
    const lgt = new T.PointLight(0xffb55a, 14, 14, 1.6); lgt.position.set(1.3, 1.95, -0.4); g.add(lgt);
    batchStatic(g, 32, new Set([roof]));
    state.roofs ??= [];
    state.roofs.push({ x, z, rx: 3.6, rz: 3.2, mesh: roof });
    // Collide ONLY with the 3 solid walls so player can freely walk in/out!
    api.addBoxObstacle(x, z - 2.35, 3.0, 0.25, y + 3.5);
    api.addBoxObstacle(x - 2.85, z, 0.25, 2.5, y + 3.5);
    api.addBoxObstacle(x + 2.85, z, 0.25, 2.5, y + 3.5);
  }

  // ---- Build Volumetric Animated Cloud Layer ----
  function buildClouds() {
    const cc = document.createElement("canvas"); cc.width = 256; cc.height = 128;
    const ca = cc.getContext("2d");
    for (let [cx, cy, rx, ry, al] of [[128, 72, 92, 34, 0.42], [74, 78, 52, 24, 0.34], [182, 76, 56, 26, 0.36], [116, 50, 54, 28, 0.32], [156, 54, 48, 22, 0.28]]) {
      const gr = ca.createRadialGradient(cx, cy, 4, cx, cy, rx);
      gr.addColorStop(0, `rgba(255,248,236,${al})`);
      gr.addColorStop(1, "rgba(255,244,225,0)");
      ca.fillStyle = gr; ca.beginPath(); ca.ellipse(cx, cy, rx, ry, 0, 0, PI * 2); ca.fill();
    }
    const cTex = new T.CanvasTexture(cc);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * PI * 2 + (i % 3) * 0.14;
      const rad = 110 + (i % 4) * 42;
      const mat = new T.MeshBasicMaterial({ map: cTex, transparent: true, opacity: 0.45, depthWrite: false, side: T.DoubleSide, fog: false });
      const cm = new T.Mesh(new T.PlaneGeometry(68 + (i % 3) * 28, 28 + (i % 2) * 14), mat);
      cm.position.set(cos(a) * rad, 58 + (i % 3) * 16, sin(a) * rad);
      cm.lookAt(0, 50, 0);
      scene.add(cm);
      state.clouds.push({ m: cm, a, rad, y: cm.position.y, spd: 0.008 + (i % 5) * 0.002 });
    }
  }

  // ---- Build Indian Water Buffalo Herd ----
  function buildBuffaloes() {
    const bodyMat = new T.MeshStandardMaterial({ color: 0x2a2726, roughness: 0.78 });
    const hornMat = new T.MeshStandardMaterial({ color: 0x4b433b, roughness: 0.48 });
    const spots = [[338, 10], [346, 12], [352, -10], [378, 11], [54, 178], [72, 206]];
    spots.forEach(([x, z], i) => {
      const o = group(scene, x, height(x, z), z);
      const barrel = form(o, bodyMat, [[-0.95, 0.12, 0.18], [-0.65, 0.42, 0.46], [0, 0.46, 0.52], [0.65, 0.42, 0.48], [0.92, 0.24, 0.28]]);
      barrel.rotation.x = PI / 2; barrel.position.y = 0.92;
      const hd = group(o, 0, 1.04, 1.02);
      ball(hd, bodyMat, 0, 0, 0, 0.42, 0.36, 0.58);
      for (let sd of [-1, 1]) {
        tube(hd, hornMat, 0.042, [[sd * 0.16, 0.12, -0.05], [sd * 0.42, 0.22, -0.22], [sd * 0.36, 0.42, -0.45]]);
      }
      const legs = [];
      for (let sd of [-1, 1]) for (let ft of [-1, 1]) {
        const hip = group(o, sd * 0.26, 0.85, ft * 0.58);
        pole(hip, bodyMat, 0, -0.42, 0, 0.16, 0.84, 0.16);
        legs.push(hip);
      }
      const tail = pole(o, bodyMat, 0, 0.65, -0.96, 0.05, 0.68, 0.05);
      tail.rotation.x = 0.2;
      state.buffaloes.push({ o, hx: x, hz: z, x, z, legs, tail, hd, i });
    });
  }

  // ---- Build Rich New Settlements, Rice Paddies, Plantations, Capital, Palace, Campsites, Boats, Chests & Interiors ----
  // Preserve each plant's geometry, material and transform. Cluster locally
  // so leaves on the far side of a grove can still be frustum culled.
  function batchPlants(parent){
    const batches=new Map();
    for(const m of parent.children){
      if(!m.isMesh || m.material.transparent)continue;
      const key=[m.geometry.id,m.material.id,m.castShadow,m.receiveShadow,
        Math.floor(m.position.x/12),Math.floor(m.position.z/12)].join("/");
      if(!batches.has(key))batches.set(key,[]);
      batches.get(key).push(m);
    }
    for(const list of batches.values()){
      if(list.length<2)continue;
      const source=list[0];
      const batch=new T.InstancedMesh(source.geometry,source.material,list.length);
      batch.castShadow=source.castShadow;
      batch.receiveShadow=source.receiveShadow;
      list.forEach((m,i)=>{
        m.updateMatrix();
        batch.setMatrixAt(i,m.matrix);
        parent.remove(m);
      });
      batch.matrixAutoUpdate=false;
      batch.updateMatrix();
      batch.computeBoundingSphere();
      parent.add(batch);
    }
    // Merge unique static TubeGeometry palm trunks per 48m cell with identical material & triangles.
    const tubeBatches=new Map();
    for(const m of parent.children){
      if(!m.isMesh || m.isInstancedMesh || m.geometry.type!=="TubeGeometry" || m.material.transparent)continue;
      const bb=m.geometry.boundingBox || (m.geometry.computeBoundingBox(),m.geometry.boundingBox);
      const cx=(bb.min.x+bb.max.x)*0.5, cz=(bb.min.z+bb.max.z)*0.5;
      const key=[m.material.id,m.castShadow,m.receiveShadow,Math.floor(cx/48),Math.floor(cz/48)].join("/");
      if(!tubeBatches.has(key))tubeBatches.set(key,[]);
      tubeBatches.get(key).push(m);
    }
    for(const list of tubeBatches.values()){
      if(list.length<2)continue;
      const parts=list.map(m=>{
        m.updateMatrix();
        const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
        return g.applyMatrix4(m.matrix);
      });
      const merged=mergeGeometries(parts);
      if(!merged)continue;
      const src=list[0];
      const out=new T.Mesh(merged,src.material);
      out.castShadow=src.castShadow;
      out.receiveShadow=src.receiveShadow;
      out.matrixAutoUpdate=false;
      out.updateMatrix();
      merged.computeBoundingSphere();
      list.forEach(m=>parent.remove(m));
      parent.add(out);
    }
  }
  function batchStatic(parent, cellSize = 48, exclude = null){
    const batches=new Map();
    for(const m of parent.children){
      if(!m.isMesh || m.isInstancedMesh || m.material.transparent || (exclude && exclude.has(m)))continue;
      const key=[m.geometry.id,m.material.id,m.castShadow,m.receiveShadow,
        Math.floor(m.position.x/cellSize),Math.floor(m.position.z/cellSize)].join("/");
      if(!batches.has(key))batches.set(key,[]);
      batches.get(key).push(m);
    }
    for(const list of batches.values()){
      if(list.length<2)continue;
      const source=list[0];
      const batch=new T.InstancedMesh(source.geometry,source.material,list.length);
      batch.castShadow=source.castShadow;
      batch.receiveShadow=source.receiveShadow;
      list.forEach((m,i)=>{
        m.updateMatrix();
        batch.setMatrixAt(i,m.matrix);
        parent.remove(m);
      });
      batch.matrixAutoUpdate=false;
      batch.updateMatrix();
      batch.computeBoundingSphere();
      parent.add(batch);
    }
    for(const m of parent.children){
      if(m.isMesh && !m.isLight){
        m.updateMatrix();
        m.matrixAutoUpdate=false;
      }
    }
    parent.updateMatrix();
    parent.matrixAutoUpdate=false;
    parent.updateMatrixWorld(true);
  }
  function buildWorld() {
    if (state.built) return;
    state.built = true;
    const tex = getArchTex();
    const stoneM = new T.MeshStandardMaterial({ color: 0xcab08a, ...(tex.stone || {}), roughness: 0.9 });
    const darkStone = new T.MeshStandardMaterial({ color: 0x7b6550, ...(tex.stone || {}), roughness: 0.92 });
    const palaceRed = new T.MeshStandardMaterial({ color: 0x9c4932, ...(tex.stone || {}), roughness: 0.86 });
    const woodM = new T.MeshStandardMaterial({ color: 0x8b6039, ...(tex.wood || {}), roughness: 0.82 });
    const plasterM = new T.MeshStandardMaterial({ color: 0xe6d6bc, ...(tex.plaster || {}), roughness: 0.92 });
    const roofM = new T.MeshStandardMaterial({ color: 0x9e3f28, ...(tex.roof || {}), roughness: 0.86 });
    const paddyMat = new T.MeshStandardMaterial({ color: 0x267d50, roughness: 0.12, metalness: 0.55 });
    const nc = document.createElement("canvas"); nc.width = nc.height = 128;
    const na = nc.getContext("2d");
    na.strokeStyle = "rgba(182,162,126,0.92)"; na.lineWidth = 3;
    for (let i = -128; i < 256; i += 14) {
      na.beginPath(); na.moveTo(i, 0); na.lineTo(i + 128, 128); na.stroke();
      na.beginPath(); na.moveTo(i + 128, 0); na.lineTo(i, 128); na.stroke();
    }
    const netTex = new T.CanvasTexture(nc); netTex.wrapS = netTex.wrapT = T.RepeatWrapping; netTex.repeat.set(2, 1);
    const netMat = new T.MeshStandardMaterial({ map: netTex, alphaTest: 0.15, roughness: 0.95, side: T.DoubleSide, transparent: true });
    const fireMat = new T.MeshBasicMaterial({ color: 0xffaa33 });

    // Feathered wheel-tracked dirt highway texture so straight Royal Highway blends organically into grass!
    const rc = document.createElement("canvas"); rc.width = 512; rc.height = 128;
    const ra = rc.getContext("2d");
    const rg = ra.createLinearGradient(0, 0, 0, 128);
    rg.addColorStop(0, "rgba(130,96,58,0)");
    rg.addColorStop(0.18, "rgba(146,108,66,0.72)");
    rg.addColorStop(0.32, "rgba(112,78,42,0.88)");
    rg.addColorStop(0.45, "rgba(156,120,76,0.82)");
    rg.addColorStop(0.55, "rgba(156,120,76,0.82)");
    rg.addColorStop(0.68, "rgba(112,78,42,0.88)");
    rg.addColorStop(0.82, "rgba(146,108,66,0.72)");
    rg.addColorStop(1, "rgba(130,96,58,0)");
    ra.fillStyle = rg; ra.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 900; i++) {
      ra.fillStyle = i % 2 ? "rgba(68,44,22,0.09)" : "rgba(218,188,136,0.08)";
      ra.beginPath();
      ra.ellipse((i * 113) % 512, 18 + ((i * 37) % 92), 6 + (i % 8), 2 + (i % 3), 0, 0, PI * 2);
      ra.fill();
    }
    const rTex = new T.CanvasTexture(rc);
    rTex.wrapS = T.RepeatWrapping; rTex.repeat.set(22, 1); rTex.colorSpace = T.SRGBColorSpace;
    const hwMat = new T.MeshStandardMaterial({
      map: rTex,
      opacity:.21,
      roughness: 0.76,
      metalness: 0.16,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const hwSegs = 512, hwX0 = 140, hwX1 = 1420, hwW = 10.6;
    const hwGeo = new T.BufferGeometry();
    const hwPos = [], hwUv = [], hwIdx = [];
    for (let i = 0; i <= hwSegs; i++) {
      const f = i / hwSegs, rx = hwX0 + (hwX1 - hwX0) * f, ry = height(rx, 0) + 0.06;
      hwPos.push(rx, ry, -hwW / 2, rx, ry, hwW / 2);
      hwUv.push(f, 0, f, 1);
      if (i < hwSegs) {
        const b = i * 2;
        hwIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    hwGeo.setAttribute("position", new T.Float32BufferAttribute(hwPos, 3));
    hwGeo.setAttribute("uv", new T.Float32BufferAttribute(hwUv, 2));
    hwGeo.setIndex(hwIdx);
    hwGeo.computeVertexNormals();
    const hwRibbon = new T.Mesh(hwGeo, hwMat);
    hwRibbon.receiveShadow = true;
    scene.add(hwRibbon);

    // Reflective rainwater puddles & mossy laterite stone curbs along straight Royal Highway (loading_art.jpg!)
    const pudC = document.createElement("canvas"); pudC.width = pudC.height = 128;
    const pa = pudC.getContext("2d");
    const pg = pa.createRadialGradient(64, 64, 6, 64, 64, 58);
    pg.addColorStop(0, "rgba(255,255,255,0.92)");
    pg.addColorStop(0.55, "rgba(255,255,255,0.45)");
    pg.addColorStop(1, "rgba(255,255,255,0)");
    pa.fillStyle = pg; pa.fillRect(0, 0, 128, 128);
    const pudTex = new T.CanvasTexture(pudC);
    const hwPudMat = new T.MeshStandardMaterial({
      color: 0xbaa88c,
      map: pudTex,
      transparent: true,
      opacity: 0.31,
      roughness: 0.08,
      metalness: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    for (let px = 175; px <= 1040; px += 38) {
      if(px>1020 && px<1050) continue;
      const pz = sin(px * 0.13) * 2.1;
      const pm = new T.Mesh(new T.PlaneGeometry(3.8 + (px % 2), 1.8 + (px % 2) * 0.4).rotateX(-PI / 2), hwPudMat);
      pm.position.set(px, height(px, pz) + 0.08, pz);
      pm.rotation.y = sin(px * 0.09) * 0.45;
      scene.add(pm);
    }
    const curbMat = new T.MeshStandardMaterial({ color: 0x6e4430, ...(tex.stone || {}), roughness: 0.9 });
    const staticWorld = group(scene);
    for (let cx = 165; cx <= 1020; cx += 42) {
      for (let side of [-1, 1]) {
        const cz = side * 5.45;
        const cy = height(cx, cz);
        box(staticWorld, curbMat, cx, cy + 0.12, cz, 2.2, 0.36, 0.55);
      }
    }

    // Lush botanical roadside flora (palms, banana groves, layered crossed fern shrubs & mossy boulders — NO round ball bushes!)
    const hibMat = new T.MeshBasicMaterial({ color: 0xd93025, side: T.DoubleSide });
    const mossRockMat = new T.MeshStandardMaterial({ color: 0x565a44, roughness: 0.94 });
    const floraGroup = group(scene);
    const shrubMat = getFrondMat();
    const sprig=new T.PlaneGeometry(1.15,1.35), petal=new T.CircleGeometry(.11,7);
    function addHibiscus(x, z) {
      const y = height(x, z);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * PI * 2 + x * 0.3;
        const leaf = new T.Mesh(sprig, shrubMat);
        leaf.position.set(x + cos(a) * 0.32, y + 0.42, z + sin(a) * 0.32);
        leaf.rotation.set(0.68, a, 0, "YXZ");
        floraGroup.add(leaf);
      }
      for (let k = 0; k < 3; k++) {
        const a = k * 2.1 + x;
        const bloom = new T.Mesh(petal, hibMat);
        bloom.position.set(x + cos(a) * 0.42, y + 0.56 + (k % 2) * 0.14, z + sin(a) * 0.4);
        bloom.rotation.set(-0.6, a, 0);
        floraGroup.add(bloom);
      }
    }
    // Also keep roadside boulders out of camera arc (z = ±11.5)
    for (let fx = 165; fx <= 1040; fx += 44) {
      for (let side of [-1, 1]) {
        const fz = side * (11.2 + (fx % 6));
        if (abs(fx - 360) < 34 || abs(fx - 680) < 38 || abs(fx - 1020) < 38) continue;
        if ((fx + side) % 2 === 0) addPalm(floraGroup, fx, height(fx, fz), fz, 7.6 + (fx % 4));
        else addBanana(floraGroup, fx, height(fx, fz), fz);
        addHibiscus(fx + 5, side * 9.8);
        ball(floraGroup, mossRockMat, fx - 5, height(fx - 5, side * 11.4) + 0.14, side * 11.4, 1.0, 0.42, 0.8);
      }
    }
    // Lush palms & hibiscus framing Fishing Village, Hidden River Settlement & Royal Palace approaches!
    for (let [lx, lz] of [[-78, 114], [-74, 134], [-92, 112], [-252, 276], [-268, 278], [-246, 304], [992, -11], [992, 11], [646, -12], [646, 12]]) {
      addPalm(floraGroup, lx, height(lx, lz), lz, 8.2);
      addHibiscus(lx + 2.4, lz + 1.8);
    }

    batchPlants(floraGroup);
    floraGroup.updateMatrix();
    floraGroup.matrixAutoUpdate = false;
    floraGroup.updateMatrixWorld(true);
    // Highway stone milestones every 100 m along the straight Royal Highway (east!)
    for (let mx = 160; mx <= 1360; mx += 100) {
      const my = height(mx, 0);
      box(staticWorld, stoneM, mx, my + 0.55, 6.2, 0.55, 1.1, 0.35);
      box(staticWorld, 0x9c281c, mx, my + 1.0, 6.2, 0.58, 0.22, 0.38);
      if (mx % 200 === 0) {
        pole(staticWorld, woodM, mx, my + 1.7, -6.2, 0.12, 3.4, 0.12);
        ball(staticWorld, fireMat, mx, my + 3.4, -6.2, 0.24, 0.28, 0.24);
      }
    }

    // 1. Fishing Village (-88, 125) — enterable furnished stilt huts, drying nets, pier & dockable boat
    {
      const [cx, cz] = [-88, 125];
      state.roofs ??= [];
      for (let i = 0; i < 4; i++) {
        const hx = cx + 8, hz = cz - 14 + i * 9, hy = height(hx, hz);
        // Back/left/right solid walls + wide west-facing open doorway into furnished interior!
        box(staticWorld, stoneM, hx, hy - 0.1, hz, 4.9, 1.25, 4.1);
        box(staticWorld, plasterM, hx + 2.2, hy + 1.85, hz, 0.24, 2.7, 3.8);
        box(staticWorld, plasterM, hx, hy + 1.85, hz - 1.8, 4.4, 2.7, 0.24);
        box(staticWorld, plasterM, hx, hy + 1.85, hz + 1.8, 4.4, 2.7, 0.24);
        box(staticWorld, woodM, hx - 2.2, hy + 1.85, hz - 1.25, 0.24, 2.7, 1.2);
        box(staticWorld, woodM, hx - 2.2, hy + 1.85, hz + 1.25, 0.24, 2.7, 1.2);
        box(staticWorld, 0xb88142, hx + 0.5, hy + 0.58, hz - 0.5, 1.7, 0.06, 1.1);
        ball(staticWorld, 0x9b4d2a, hx + 1.5, hy + 0.88, hz + 1.1, 0.42, 0.52, 0.42);
        ball(staticWorld, new T.MeshBasicMaterial({ color: 0xffd27a }), hx + 0.8, hy + 0.86, hz - 0.5, 0.12, 0.16, 0.12);
        const rf = new T.Mesh(new T.CylinderGeometry(0.5, 4.1, 1.6, 4).rotateY(PI / 4), roofM);
        rf.position.set(hx, hy + 3.9, hz); g_add(rf);
        state.roofs.push({ x: hx, z: hz, rx: 2.5, rz: 2.0, mesh: rf });
        api.addBoxObstacle(hx + 2.2, hz, 0.24, 2.0, hy + 4.5);
        api.addBoxObstacle(hx, hz - 1.8, 2.3, 0.24, hy + 4.5);
        api.addBoxObstacle(hx, hz + 1.8, 2.3, 0.24, hy + 4.5);
      }
      for (let j = 0; j < 2; j++) {
        const nx = cx - 4, nz = cz - 6 + j * 12, ny = height(nx, nz);
        pole(staticWorld, woodM, nx, ny + 1.2, nz - 2, 0.12, 2.4, 0.12);
        pole(staticWorld, woodM, nx, ny + 1.2, nz + 2, 0.12, 2.4, 0.12);
        const net = new T.Mesh(new T.PlaneGeometry(4, 1.8), netMat); net.position.set(nx, ny + 1.4, nz); net.rotation.y = PI / 2; scene.add(net);
      }
      // Coastal fishing pier extending west into open Arabian Sea water
      for (let j = 0; j < 18; j++) {
        const px = cx - 6 - j * 1.1;
        box(staticWorld, woodM, px, 0.55, cz, 1.05, 0.16, 3.0);
        if (j % 4 === 0) for (let sz of [-1.25, 1.25]) pole(staticWorld, woodM, px, -0.8, cz + sz, 0.2, 2.8, 0.2);
      }
      state.fishSpots.push({ x: -112, z: cz, name: "Fishing village pier" });
      addBoat(-116, 125);
    }
    function g_add(o) { scene.add(o); }

    // 2. Coconut Plantations (4, 225) — lush curved coconut palms & banana groves
    {
      const [cx, cz] = [4, 225], g = group(scene);
      for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) {
        const px = cx + r * 9 + (c % 2) * 3, pz = cz + c * 9;
        if (hypot(px - cx, pz - cz) < 5.5) continue;
        const py = height(px, pz);
        if (abs(r) <= 1 && abs(c) <= 1) addBanana(g, px, py, pz);
        else addPalm(g, px, py, pz, 7.5 + ((r + c) & 3) * 1.4);
      }
      batchPlants(g);
      g.updateMatrix();
      g.matrixAutoUpdate = false;
      g.updateMatrixWorld(true);
    }

    // 3. Hidden River Settlement (-260, 290) — enterable grounded island homes with furnished interiors!
    {
      const [cx, cz] = [-260, 290];
      state.roofs ??= [];
      for (let j = 0; j < 18; j++) {
        const px = cx + 26 + j * 1.2;
        box(staticWorld, woodM, px, 0.55, cz, 1.15, 0.16, 2.8);
        if (j % 4 === 0) for (let sz of [-1.15, 1.15]) pole(staticWorld, woodM, px, -0.8, cz + sz, 0.2, 2.8, 0.2);
      }
      for (let k = 0; k < 3; k++) {
        const hx = cx - 8 + k * 8, hz = cz - 9, hy = height(hx, hz);
        box(staticWorld, stoneM, hx, hy - 0.15, hz, 4.9, 1.3, 4.3);
        box(staticWorld, plasterM, hx, hy + 1.85, hz - 1.8, 4.4, 2.8, 0.24);
        box(staticWorld, plasterM, hx - 2.1, hy + 1.85, hz, 0.24, 2.8, 3.8);
        box(staticWorld, plasterM, hx + 2.1, hy + 1.85, hz, 0.24, 2.8, 3.8);
        box(staticWorld, plasterM, hx - 1.4, hy + 1.85, hz + 1.8, 1.45, 2.8, 0.24);
        box(staticWorld, plasterM, hx + 1.4, hy + 1.85, hz + 1.8, 1.45, 2.8, 0.24);
        box(staticWorld, 0xb88142, hx - 0.6, hy + 0.56, hz - 0.4, 1.7, 0.06, 1.1);
        ball(staticWorld, 0x9b4d2a, hx + 1.3, hy + 0.85, hz - 1.1, 0.4, 0.5, 0.4);
        ball(staticWorld, new T.MeshBasicMaterial({ color: 0xffd27a }), hx + 0.7, hy + 0.86, hz - 0.4, 0.12, 0.16, 0.12);
        const rf = new T.Mesh(new T.CylinderGeometry(0.4, 3.9, 1.65, 4).rotateY(PI / 4), roofM);
        rf.position.set(hx, hy + 3.95, hz); rf.castShadow = true; scene.add(rf);
        state.roofs.push({ x: hx, z: hz, rx: 2.3, rz: 2.0, mesh: rf });
        api.addBoxObstacle(hx, hz - 1.8, 2.3, 0.24, hy + 4);
        api.addBoxObstacle(hx - 2.1, hz, 0.24, 2.0, hy + 4);
        api.addBoxObstacle(hx + 2.1, hz, 0.24, 2.0, hy + 4);
      }
      addBoat(-212, 290);
    }

    // 4. Riverside Village (63, 195) — cottages, enterable pavilion, east river pier & boat!
    addEnterableHouse(63 - 10, 195 - 10);
    {
      for (let j = 0; j < 14; j++) {
        const px = 72 + j * 1.15;
        box(staticWorld, woodM, px, 0.55, 195, 1.1, 0.16, 2.8);
        if (j % 4 === 0) for (let sz of [-1.15, 1.15]) pole(staticWorld, woodM, px, -0.8, 195 + sz, 0.2, 2.8, 0.2);
      }
      state.fishSpots.push({ x: 86, z: 195, name: "Riverside dock" });
      addBoat(90, 195);
    }

    // 5. Agricultural Village (360, 0) — grounded terraced rice paddies & enterable house!
    {
      const [cx, cz] = [360, 0];
      for (let s of [-1, 1]) for (let k = 0; k < 4; k++) {
        const px = cx - 22 + k * 14, pz = cz + s * 22, py = height(px, pz);
        // Deep mud bund foundation buried into slope so edges never stick out!
        box(staticWorld, woodM, px, py - 0.55, pz, 12.6, 1.5, 10.6);
        const water = new T.Mesh(new T.PlaneGeometry(11.6, 9.6).rotateX(-PI / 2), paddyMat);
        water.position.set(px, py + 0.24, pz); scene.add(water);
      }
      addEnterableHouse(360, -14);
    }

    // 6. Vijayanagara Capital (680, 0) — grand walled city, colonnaded boulevard, stepped tank (Kalyani) & furnished pavilion!
    {
      const [cx, cz] = [680, 0], cy = height(cx, cz);
      for(const side of [-1,1]){
        for(const gate of [-24,24])api.addBoxObstacle(cx+gate,side*8.5,2.6,2.6,cy+10);
        for(let i=-2;i<=2;i++)api.addBoxObstacle(cx+i*9,side*8.5,.42,.42,cy+6.4);
      }
      // Monumental sandstone city gate arch straddling straight Royal Highway
      for (let s of [-1, 1]) {
        box(staticWorld, stoneM, cx - 24, cy + 5, cz + s * 8.5, 5.2, 10, 5.2);
        box(staticWorld, darkStone, cx - 24, cy + 10.5, cz + s * 8.5, 6.2, 1.4, 6.2);
        box(staticWorld, stoneM, cx + 24, cy + 5, cz + s * 8.5, 5.2, 10, 5.2);
      }
      box(staticWorld, stoneM, cx - 24, cy + 9.2, cz, 4.4, 2.2, 14);
      // Warm oil-lamp braziers lighting the monumental Vijayanagara Capital gate!
      for (let s of [-1, 1]) {
        pole(staticWorld, stoneM, cx - 26.8, cy + 1.1, cz + s * 6.0, 0.55, 2.2, 0.55);
        ball(staticWorld, fireMat, cx - 26.8, cy + 2.4, cz + s * 6.0, 0.34, 0.44, 0.34);
        const capL = new T.PointLight(0xffa438, 16, 22, 1.5); capL.position.set(cx - 26.8, cy + 2.9, cz + s * 6.0); scene.add(capL);
      }
      // Colonnaded royal boulevard
      for (let i = -2; i <= 2; i++) for (let s of [-1, 1]) {
        pole(staticWorld, stoneM, cx + i * 9, cy + 3.2, cz + s * 8.5, 0.8, 6.4, 0.8);
        box(staticWorld, 0x9c281c, cx + i * 9, cy + 4.8, cz + s * 7.9, 0.9, 2.2, 0.12);
      }
      // Stepped sacred water tank (Kalyani)
      for (let step = 0; step < 3; step++) box(staticWorld, darkStone, cx, cy - 0.1 - step * 0.4, cz - 24, 18 - step * 3, 0.4, 14 - step * 2.5);
      const pool = new T.Mesh(new T.PlaneGeometry(11, 8).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: 0x165e5d, roughness: 0.08, metalness: 0.72 }));
      pool.position.set(cx, cy - 0.7, cz - 24); scene.add(pool);
      addEnterableHouse(680, 18, 0xe8d9be, 0x8b331d);
    }

    // 7. Royal Palace (1020, 0) — grand sandstone palace with crimson domes & golden finials!
    {
      const [cx, cz] = [1020, 0], cy = height(cx, cz);
      box(staticWorld, palaceRed, cx + 14, cy + 5.5, cz, 18, 11, 32);
      box(staticWorld, stoneM, cx + 14, cy + 11.2, cz, 19.2, 1.4, 33.2);
      for (let dz of [-11, 0, 11]) {
        const dR = dz === 0 ? 6.2 : 3.8;
        ball(staticWorld, palaceRed, cx + 14, cy + 12.2 + dR * 0.4, cz + dz, dR * 1.4, dR * 1.25, dR * 1.4);
        pole(staticWorld, gold, cx + 14, cy + 12.2 + dR * 1.15, cz + dz, 0.25, 2.2, 0.25);
        ball(staticWorld, gold, cx + 14, cy + 12.2 + dR * 1.32, cz + dz, 0.55, 0.55, 0.55);
      }
      // Flanking palace turrets
      for (let s of [-1, 1]) {
        pole(staticWorld, stoneM, cx + 4, cy + 6.5, cz + s * 15, 3.6, 13, 3.6);
        ball(staticWorld, gold, cx + 4, cy + 13.8, cz + s * 15, 2.4, 1.8, 2.4);
      }
      // Royal Palace grand arched portal, cornices & sandstone banners (eye-level detail!)
      box(staticWorld, stoneM, cx + 4.9, cy + 0.45, cz, 2.2, 0.9, 10.5);
      box(staticWorld, new T.MeshStandardMaterial({ color: 0x3b1810, roughness: 0.9 }), cx + 4.9, cy + 3.2, cz, 0.5, 5.2, 5.6);
      box(staticWorld, gold, cx + 4.75, cy + 5.95, cz, 0.65, 0.4, 6.2);
      for (let s of [-1, 1]) {
        box(staticWorld, 0x9c281c, cx + 4.8, cy + 5.2, cz + s * 4.8, 0.2, 4.0, 1.3);
        pole(staticWorld, stoneM, cx + 4.8, cy + 4.2, cz + s * 7.5, 0.9, 8.4, 0.9);
      }
      box(staticWorld, stoneM, cx + 4.9, cy + 7.2, cz, 0.8, 0.6, 32.5);
      api.addBoxObstacle(cx + 14, cz, 9.2, 16, cy + 18);
    }

    // 8. Eastern Trade Route (1420, 0), Mountain Pass (310, -480), Hill Fortress (125, -820), Bandit Hideout (520, -210)
    {
      // Hill Fortress battlements with solid collisions (open south gateway)
      const [fx, fz] = [125, -820], fy = height(fx, fz);
      for (let s of [-1, 1]) {
        box(staticWorld, darkStone, fx, fy + 3.2, fz - 14, 28, 6.4, 2.2);
        box(staticWorld, darkStone, fx + s * 9, fy + 3.2, fz + 14, 10, 6.4, 2.2);
        box(staticWorld, darkStone, fx + s * 14, fy + 3.2, fz, 2.2, 6.4, 26);
        for (let b = -10; b <= 10; b += 4) box(staticWorld, stoneM, fx + b, fy + 6.8, fz + s * 14, 1.6, 1.3, 2.3);
        api.addBoxObstacle(fx + s * 14, fz, 1.3, 13.2, fy + 7.5);
        api.addBoxObstacle(fx + s * 9, fz + 14, 5.2, 1.3, fy + 7.5);
      }
      api.addBoxObstacle(fx, fz - 14, 14.2, 1.3, fy + 7.5);
      // Warm gate braziers flanking open Hill Fortress south entry
      for (let s of [-1, 1]) {
        pole(staticWorld, stoneM, fx + s * 4.2, fy + 1.1, fz + 15.2, 0.55, 2.2, 0.55);
        ball(staticWorld, fireMat, fx + s * 4.2, fy + 2.4, fz + 15.2, 0.36, 0.48, 0.36);
        const fp = new T.PointLight(0xff9b33, 18, 22, 1.6); fp.position.set(fx + s * 4.2, fy + 2.8, fz + 15.6); scene.add(fp);
      }
      // Bandit Hideout palisade + red tents
      const [bx, bz] = [520, -210], by = height(bx, bz);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * PI * 2;
        if (abs(sin(a)) < 0.25 && cos(a) < 0) continue; // entry gap
        pole(staticWorld, woodM, bx + cos(a) * 14, by + 1.8, bz + sin(a) * 14, 0.55, 3.6, 0.55);
      }
      for (let t of [[-5, -4], [6, 3]]) {
        const tent = new T.Mesh(new T.ConeGeometry(2.6, 2.8, 4), new T.MeshStandardMaterial({ color: 0x7c1f19, roughness: 0.9 }));
        tent.position.set(bx + t[0], height(bx + t[0], bz + t[1]) + 1.4, bz + t[1]); staticWorld.add(tent);
      }
    }

    // 9. Festival Square (640, -140) — glowing marigold arches, warm pool light & floating sky lanterns!
    {
      const [fx, fz] = [640, -140], fy = height(fx, fz);
      const festGlow = new T.PointLight(0xffb84d, 28, 36, 1.4); festGlow.position.set(fx, fy + 4.8, fz); scene.add(festGlow);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * PI * 2, px = fx + cos(a) * 11, pz = fz + sin(a) * 11;
        pole(staticWorld, woodM, px, fy + 2.5, pz, 0.22, 5, 0.22);
        ball(staticWorld, new T.MeshBasicMaterial({ color: 0xffc65a }), px, fy + 4.9, pz, 0.48, 0.58, 0.48);
        const na = ((k + 1) / 8) * PI * 2;
        tube(staticWorld, 0xe87c1e, 0.11, [
          [px, fy + 4.5, pz],
          [(px + fx + cos(na) * 11) * 0.5, fy + 3.6, (pz + fz + sin(na) * 11) * 0.5],
          [fx + cos(na) * 11, fy + 4.5, fz + sin(na) * 11],
        ]);
      }
      for (let k = 0; k < 18; k++) {
        const lm = new T.Mesh(new T.CylinderGeometry(0.32, 0.22, 0.64, 8), new T.MeshBasicMaterial({ color: 0xffd06e }));
        const sx = fx + (sin(k * 7.3) * 16), sz = fz + (cos(k * 5.1) * 16), sy = fy + 4 + (k % 6) * 4;
        lm.position.set(sx, sy, sz); scene.add(lm);
        state.skyLanterns.push({ m: lm, bx: sx, bz: sz, by: fy + 3, phase: k * 1.1 });
      }
    }
    batchStatic(staticWorld, 48);

    // 10. Enterable furnished pavilion at Port Market too (walk right inside!)
    addEnterableHouse(-14, -13, 0xf2e4cc, 0x913c24);

    // 11. Roadside Campsites (rest/heal/change time of day!)
    [[14, 4], [190, -5.6], [505, 6], [850, -6], [310, -350], [-24, 65]].forEach(([x, z], i) => {
      const y = height(x, z), g = group(scene, x, y, z);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * PI * 2;
        ball(g, darkStone, cos(a) * 0.55, 0.12, sin(a) * 0.55, 0.26, 0.22, 0.26);
      }
      pole(g, woodM, 0, 0.14, 0, 0.14, 0.9, 0.14).rotation.set(0, 0.4, 1.3);
      pole(g, woodM, 0, 0.14, 0, 0.14, 0.9, 0.14).rotation.set(0, -0.4, 1.3);
      const fl = new T.Mesh(new T.ConeGeometry(0.28, 0.65, 6), fireMat); fl.position.set(0, 0.35, 0); g.add(fl);
      const pl = new T.PointLight(0xff8c2a, 10, 14, 1.8); pl.position.set(0, 0.9, 0); g.add(pl);
      state.campsites.push({ x, z, fl, pl, i });
    });

    // 12. Hidden Treasure Chests (5 rewarding world discoveries!)
    [[6, 228], [-262, 286], [522, -206], [1032, -16], [130, -818]].forEach(([x, z], i) => {
      const y = height(x, z), g = group(scene, x, y, z);
      box(g, woodM, 0, 0.32, 0, 1.05, 0.62, 0.68);
      box(g, gold, 0, 0.38, 0.35, 0.22, 0.22, 0.06);
      box(g, gold, 0, 0.64, 0, 1.08, 0.08, 0.72);
      state.chests.push({ x, z, g, id: "chest_" + i });
    });

    // 13. Extra Horse Race Checkpoint Rings along the straight Royal Highway (360..660)!
    for (let i = 0; i < 5; i++) {
      const rx = 390 + i * 62, rz = 0, ry = height(rx, rz);
      const rMesh = new T.Mesh(new T.TorusGeometry(2.6, 0.18, 10, 32), new T.MeshBasicMaterial({ color: 0xffd552, transparent: true, opacity: 0.85 }));
      rMesh.position.set(rx, ry + 3.0, rz); rMesh.rotation.y = PI / 2; rMesh.visible = false; scene.add(rMesh);
      state.raceRings.push({ x: rx, z: rz, m: rMesh });
    }

    // 14. Additional Fishing spots on Port Market pier & Inland Lake shore
    state.fishSpots.push({ x: -45, z: 0, name: "Port Market pier" }, { x: 710, z: 162, name: "Inland lake shore" });

    // 15. Dockable inland lake boat (outer island boats are accessible via piers)
    addBoat(710, 180);

    // 16. Clouds & Buffalo Herds!
    buildClouds();
    buildBuffaloes();
  }

  function addBoat(x, z) {
    const b = ship();
    b.position.set(x, 0.06, z);
    scene.add(b);
    state.extraBoats.push({ x, z, o: b });
  }

  // ---- Dynamic Enemy/Guard Spawner for Missions & Crime Response ----
  function spawnFighter(kind, x, z, hp = 3, isBoss = false) {
    const color = kind === "guard" ? 0x1e4a7a : isBoss ? 0x260c12 : 0x5d1820;
    const o = person(color);
    if (isBoss) o.scale.setScalar(1.12);
    o.position.set(x, floor(x, z), z);
    scene.add(o);
    const f = { x, z, hx: x, hz: z, o, hp, maxHp: hp, kind, isBoss, isGuard: kind === "guard", stun: 0, strike: 0, alive: true };
    if (kind === "guard") state.guards.push(f);
    else state.mEnemies.push(f);
    return f;
  }

  function clearMissionEntities() {
    state.mEnemies.forEach(e => scene.remove(e.o));
    state.mEnemies.length = 0;
    state.mObjects.forEach(o => scene.remove(o.m));
    state.mObjects.length = 0;
    if (state.caravanNpc) { scene.remove(state.caravanNpc.o); state.caravanNpc = null; }
  }

  function addMarkerObj(x, z, color = 0xffcf52, label = "Clue") {
    const y = floor(x, z);
    const m = group(scene, x, y, z);
    const orb = new T.Mesh(new T.OctahedronGeometry(0.42), new T.MeshBasicMaterial({ color }));
    orb.position.set(0, 1.4, 0); m.add(orb);
    const beam = new T.Mesh(new T.CylinderGeometry(0.08, 0.35, 7, 10, 1, true), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false, side: T.DoubleSide }));
    beam.position.set(0, 3.5, 0); m.add(beam);
    const entry = { x, z, m, orb, label, done: false };
    state.mObjects.push(entry);
    return entry;
  }

  // ---- Start any of the 10 Story Missions ----
  function startMission(id) {
    const p = ensureSave();
    if (p.missions[id] === 2 && id !== "m_finale") return say("Mission already completed");
    clearMissionEntities();
    state.activeM = id;
    p.missions[id] = 1;
    state.missionTimer = 0;
    const def = MISSION_DEFS.find(d => d.id === id);

    if (id === "m_merchant") {
      // 3 forest clues leading south from Port Market toward Deep Forest ambush!
      addMarkerObj(-32, 36, 0xffd552, "Spilled pepper sack");
      addMarkerObj(-26, 68, 0xffd552, "Broken cart wheel");
      addMarkerObj(-18, 96, 0xffd552, "Tied merchant");
      spawnFighter("bandit", -15, 94, 2);
      spawnFighter("bandit", -21, 98, 2);
      setPin({ x: -32, z: 36, name: "Forest clue" });
    } else if (id === "m_ghats") {
      addMarkerObj(310, -340, 0xff7733, "Signal fire 1");
      addMarkerObj(310, -410, 0xff7733, "Signal fire 2");
      addMarkerObj(310, -475, 0xff7733, "Bandit camp fire");
      spawnFighter("bandit", 315, -478, 4, true);
      spawnFighter("bandit", 304, -474, 2);
      setPin({ x: 310, z: -340, name: "Ghat signal" });
    } else if (id === "m_river") {
      addMarkerObj(-260, 290, 0x52e0ff, "Smuggler's chart");
      setPin({ x: -260, z: 290, name: "Hidden River Settlement" });
    } else if (id === "m_temple") {
      // 2 waves of temple raiders!
      p.mState.templeWave = 1;
      for (let i = 0; i < 3; i++) spawnFighter("bandit", 72 + i * 3, -5 + i * 4, 2);
      setPin({ x: 80, z: 0, name: "Ancient Temple" });
    } else if (id === "m_caravan") {
      const npcO = person(0xc78832);
      npcO.position.set(360, floor(360, 2), 2); scene.add(npcO);
      state.caravanNpc = { o: npcO, x: 360, z: 2, hp: 5 };
      spawnFighter("bandit", 470, 3, 2);
      spawnFighter("bandit", 560, -2, 2);
      spawnFighter("bandit", 620, 2, 2);
      setPin({ x: 360, z: 2, name: "Caravan master" });
    } else if (id === "m_rescue") {
      // 3 stranded villagers bobbing visibly at the surface west of Fishing Village!
      for (let [rx, rz] of [[-120, 134], [-132, 120], [-128, 146]]) {
        const vo = person(0x37594f);
        vo.position.set(rx, -0.35, rz); scene.add(vo);
        state.mObjects.push({ x: rx, z: rz, m: vo, label: "Rescue villager", done: false, swimRescue: true });
      }
      state.missionTimer = 150;
      setPin({ x: -120, z: 134, name: "Flooded villagers" });
    } else if (id === "m_message") {
      p.mState.msgIdx = 0;
      state.missionTimer = 160;
      setPin({ x: 63, z: 195, name: "Riverside Village" });
    } else if (id === "m_siege") {
      spawnFighter("bandit", 125, -808, 2);
      spawnFighter("bandit", 118, -818, 2);
      spawnFighter("bandit", 132, -818, 2);
      spawnFighter("bandit", 125, -822, 5, true);
      addMarkerObj(125, -825, 0xffd552, "Royal banner");
      setPin({ x: 125, z: -820, name: "Hill Fortress" });
    } else if (id === "m_manuscript") {
      setPin(null);
      say("Follow the gold diamond to recover all 3 chart pages");
      close(); save(); return;
    } else if (id === "m_finale") {
      startFinaleCutscene();
      close(); save(); return;
    }
    chime(392);
    say(def.title + " started · Follow the golden route");
    clearRoute();
    save();
    close();
  }

  function completeMission(id) {
    const p = ensureSave();
    const def = MISSION_DEFS.find(d => d.id === id);
    if (!def || p.missions[id] === 2) return;
    p.missions[id] = 2;
    p.silver += def.reward;
    honor(def.honor, def.title);
    clearMissionEntities();
    state.activeM = null;
    state.missionTimer = 0;
    setPin(null);
    chime(523.25); setTimeout(() => chime(659.25), 350);
    say(def.title + " complete · +" + def.reward + " silver");
    save();
  }

  function startFinaleCutscene() {
    const p = ensureSave();
    const doneCount = Object.values(p.missions).filter(v => v === 2).length;
    const endingText =
      p.bounty > 50 || p.honor < -20
        ? "Though the roads are open, the villages speak of your blade in hushed tones. The council seals the court registers behind locked doors."
        : p.honor >= 60 && doneCount >= 5
          ? "From Malabar's surf to the Royal Palace of Vijayanagara, every village rings its bells. You stand as Guardian of Bharat's free roads."
          : "The royal chains are broken. Boats cross the estuary, caravans ride the great highway, and lanterns burn warmly at every village gate.";
    p.missions.m_finale = 2;
    state.cinemaCut = { start: getTime(), text: endingText, doneCount };
    panel(
      "Echoes of Bharat — Finale",
      `<p>${endingText}</p><p>Missions completed: ${doneCount} / 10 · Honor: ${p.honor} · Villagers rescued: ${p.rescued || 0} · Bounty: ${p.bounty || 0}</p>`,
      null
    );
    button("Continue exploring", () => { state.cinemaCut = null; close(); });
    button("Main menu", () => { state.cinemaCut = null; triggerEnding(); });
  }

  // ---- NPC Attack / Killable Civilian / Witness / Crime / Guard System ----
  function hitResident(a, dmg) {
    const p = ensureSave();
    const essential = ["Meera", "Kannan", "Revati"].includes(a.name);
    if (essential) {
      say(a.name + " steps back · Essential story character");
      return true;
    }
    a.hp = (a.hp ?? 3) - dmg;
    a.stun = getTime() + 0.95;
    a.wait = getTime() + 6;
    const pNow = getP();
    const kx = a.x - pNow.x, kz = a.z - pNow.z, kl = max(0.01, hypot(kx, kz));
    if (!blocked(a.x + (kx / kl) * 0.55, a.z + (kz / kl) * 0.55, 0.35)) {
      a.x += (kx / kl) * 0.55; a.z += (kz / kl) * 0.55;
    }
    spawnHitSparks(a.o.position, 0xff7043);
    sfxWeapon(1);
    if (a.hp <= 0) {
      // Non-graphic defeat: gently collapse and leave unlooted pouch so player can choose to Rob (−20 honor)!
      a.dead = true;
      a.looted = false;
      a.state = "Fallen";
      a.o.rotation.x = 1.48;
      a.o.position.y = floor(a.x, a.z) + 0.14;
      if (!p.killedNpcs.includes(a.name)) p.killedNpcs.push(a.name);
      p.bounty = (p.bounty || 0) + 25;
      state.bountyCool = 14;
      honor(-35, "Crime witness");
      say(a.name + " defeated · Approach & press E to rob · Bounty " + p.bounty);
      alertWitnessesAndGuards(a.x, a.z);
    } else {
      a.state = "Fleeing";
      a.fleeUntil = getTime() + 18;
      p.bounty = (p.bounty || 0) + 10;
      state.bountyCool = 10;
      honor(-12, a.name);
      say(a.name + " · " + a.hp + " HP left · Bounty " + p.bounty);
      alertWitnessesAndGuards(a.x, a.z);
    }
    save();
    return true;
  }

  function alertWitnessesAndGuards(cx, cz) {
    for (let r of residents) {
      if (!r.dead && dist(r, { x: cx, z: cz }) < 28) {
        r.state = "Fleeing";
        r.fleeUntil = getTime() + 18;
      }
    }
    if (state.guards.filter(g => g.alive).length < 3) {
      for (let i = 0; i < 2; i++) {
        const a = i * 2.2 + 0.8;
        const gx = cx + cos(a) * 16, gz = cz + sin(a) * 16;
        if (!blocked(gx, gz, 0.5) && floor(gx, gz) > 0.1) spawnFighter("guard", gx, gz, 3, false);
      }
      say("Guards are investigating the crime!");
    }
  }

  function hitCustomEnemy(e, dmg) {
    e.hp -= dmg;
    e.stun = getTime() + 0.65;
    const pNow = getP();
    const kx = e.x - pNow.x, kz = e.z - pNow.z, kl = max(0.01, hypot(kx, kz));
    if (!blocked(e.x + (kx / kl) * 0.6, e.z + (kz / kl) * 0.6, 0.45)) {
      e.x += (kx / kl) * 0.6; e.z += (kz / kl) * 0.6;
    }
    spawnHitSparks(e.o.position, e.isBoss ? 0xffe466 : 0xff7043);
    sfxWeapon(1);
    if (e.hp <= 0) {
      e.alive = false;
      e.fallStart = getTime();
      e.fallUntil = getTime() + 0.65;
      const p = ensureSave();
      p.silver += e.isBoss ? 35 : 8;
      say((e.isGuard ? "Guard" : e.isBoss ? "Commander" : "Bandit") + " defeated · +" + (e.isBoss ? 35 : 8) + " silver");
      if (state.activeM === "m_temple" && state.mEnemies.every(m => !m.alive)) {
        if ((p.mState.templeWave || 1) === 1) {
          p.mState.templeWave = 2;
          for (let i = 0; i < 3; i++) spawnFighter("bandit", 70 + i * 4, -6 + i * 5, 2);
          say("Wave 2 incoming! Defend the Ancient Temple!");
        } else completeMission("m_temple");
      }
      save();
    } else say((e.isGuard ? "Guard" : e.isBoss ? "Commander" : "Bandit") + " · " + e.hp + " HP left");
  }

  // ---- Missions Journal Panel (`J` / Pause → Missions) ----
  function missionsMenu(back = close) {
    const p = ensureSave();
    const rows = MISSION_DEFS.map((m) => {
      const st = p.missions[m.id] || 0;
      const tag = st === 2 ? "✓ Done" : st === 1 ? "◆ Active" : "○ Start";
      return `<div style="border-bottom:1px solid #c99d5644;padding:8px 0;text-align:left"><strong style="color:${st === 2 ? "#7be3a0" : st === 1 ? "#ffd55c" : "#f5e3be"}">${tag} · ${m.title}</strong><br><small style="color:#d4c3a0">${m.giver} · +${m.reward} silver · +${m.honor} honor</small><div style="font:14px Georgia;color:#e6dcc6;margin-top:2px">${m.desc}</div></div>`;
    }).join("");
    panel("Story Missions (10)", `<div style="max-height:46vh;overflow:auto;padding-right:6px">${rows}</div><p style="font:14px Georgia">Bounty: ${p.bounty || 0} · Villagers rescued: ${p.rescued || 0} · Fish caught: ${p.fishCaught || 0}</p>`, null);
    for (let m of MISSION_DEFS) {
      if ((p.missions[m.id] || 0) !== 2) {
        button((p.missions[m.id] === 1 ? "Track: " : "Play: ") + m.title, () => startMission(m.id));
      }
    }
    if ((p.bounty || 0) > 0) {
      button("Pay bounty to clear wanted status (" + p.bounty + " silver)", () => {
        if (p.silver < p.bounty) return say("Not enough silver to pay bounty");
        p.silver -= p.bounty; p.bounty = 0; state.guards.forEach(g => scene.remove(g.o)); state.guards.length = 0;
        say("Bounty paid · Guards stand down"); save(); missionsMenu(back);
      });
    }
    button("Back", back);
  }

  // ---- Campsite Rest Menu ----
  function campsiteMenu() {
    panel("Roadside Campsite", "<p>Rest by the fire to restore vitality and stamina, or wait until another hour.</p>", null);
    const p = getP();
    for (let [lbl, t] of [["Rest until Dawn", 360], ["Rest until Noon", 0], ["Rest until Dusk", 120], ["Rest until Night", 240]]) {
      button(lbl, () => {
        p.hp = 100; p.energy = 100; setTimeOfDay(t);
        say("Rested · Vitality & stamina restored"); save(); close();
      });
    }
    button("Leave", close);
  }

  // ---- Fishing Minigame ----
  function tryFish(spot) {
    const p = ensureSave();
    if (!state.fishState) {
      state.fishState = { start: getTime(), biteAt: getTime() + 2.2 + Math.random() * 2.5, spot };
      chime(440);
      say("Line cast at " + spot.name + " · Press E when it tugs!");
    } else if (getTime() >= state.fishState.biteAt && getTime() < state.fishState.biteAt + 3.0) {
      p.silver += 12; p.hp = min(100, p.hp + 20); p.fishCaught++;
      chime(660); say("Fresh catch! +12 silver & +20 vitality");
      state.fishState = null; save();
    } else if (getTime() < state.fishState.biteAt) {
      say("Too early — wait for the tug!");
    } else {
      say("The fish slipped away — cast again");
      state.fishState = null;
    }
  }

  // ---- Horse Race Activity (straight Royal Highway!) ----
  function startHorseRace() {
    state.raceState = { idx: 0, start: getTime(), limit: 45 };
    state.raceRings.forEach((r, i) => (r.m.visible = i === 0));
    setPin({ x: state.raceRings[0].x, z: 0, name: "Race Ring 1" });
    say("Royal Highway Horse Race! Gallop through 5 rings in 45s!");
  }

  // ---- Per-frame Tick ----
  function tick(dt) {
    const p = ensureSave();
    const t = getTime();
    const night = getNight(), cloud = getCloud(), rain = getRain();

    // Animate volumetric drifting clouds
    state.clouds.forEach((c) => {
      c.a += dt * c.spd;
      c.m.position.set(p.x + cos(c.a) * c.rad, c.y, p.z + sin(c.a) * c.rad);
      c.m.lookAt(p.x, c.y - 12, p.z);
      c.m.material.opacity = clamp((0.36 + cloud * 0.28) * (1 - night * 0.72), 0.08, 0.62);
    });

    // Auto-hide pavilion roof when player steps inside so interior stays crystal clear!
    if (state.roofs) {
      for (const rf of state.roofs) {
        const inside = abs(p.x - rf.x) < rf.rx && abs(p.z - rf.z) < rf.rz && p.mode === "foot";
        rf.mesh.visible = !inside;
      }
    }

    // Festival sky lanterns drifting softly upward
    state.skyLanterns.forEach((l) => {
      l.m.position.y = l.by + ((t * 0.9 + l.phase * 3) % 24);
      l.m.position.x = l.bx + sin(t * 0.4 + l.phase) * 2.2;
      l.m.visible = !p.vault && dist({ x: l.bx, z: l.bz }, p) < 120;
    });

    // Campfire flicker
    state.campsites.forEach((c) => {
      const d = dist(c, p);
      c.fl.visible = d < 95;
      c.pl.intensity = d < 40 ? 9 + 3 * sin(t * 11 + c.i) : 0;
      if (d < 3.6 && p.mode === "foot") setFocus(["Rest by fire", campsiteMenu]);
    });

    // Buffalo herds AI (graze, walk, flee if player sprints close)
    state.buffaloes.forEach((b) => {
      const d = dist(b, p);
      b.o.visible = !p.vault && d < 110;
      if (!b.o.visible) return;
      const fear = d < 8 ? 1 : 0;
      const ang = fear ? atan2(b.x - p.x, b.z - p.z) : t * 0.22 + b.i * 1.4;
      const tx = fear ? b.x + sin(ang) * dt * 3.2 : b.hx + sin(ang) * 7;
      const tz = fear ? b.z + cos(ang) * dt * 3.2 : b.hz + cos(ang * 0.8) * 6;
      if (!blocked(tx, tz, 0.75) && height(tx, tz) > 0.2) {
        b.o.rotation.y = atan2(tx - b.x, tz - b.z);
        b.x += (tx - b.x) * (fear ? 1 : dt * 0.6);
        b.z += (tz - b.z) * (fear ? 1 : dt * 0.6);
      }
      b.o.position.set(b.x, height(b.x, b.z), b.z);
      b.legs.forEach((l, k) => (l.rotation.x = sin(t * (fear ? 8 : 2.6) + (k === 0 || k === 3 ? PI : 0)) * (fear ? 0.35 : 0.14)));
      b.hd.rotation.x = fear ? 0 : 0.38 + 0.1 * sin(t * 1.2 + b.i);
    });

    // Extra dockable boats (board seamlessly & restore previous boat when switching!)
    state.extraBoats.forEach((eb) => {
      if (state.activeExtraBoat === eb) {
        if (p.mode !== "boat" && dist(p.boat, eb) > 8) {
          state.activeExtraBoat = null;
        } else {
          eb.o.visible = false;
          return;
        }
      }
      eb.o.position.y = 0.06 * sin(t * 2 + eb.x);
      eb.o.visible = !p.vault && dist(eb, p) < 180;
      if (eb.o.visible && p.mode === "foot" && dist(eb, p) < 6.0) {
        setFocus(["Board boat", () => {
          state.activeExtraBoat = eb;
          p.boat = { x: eb.x, z: eb.z };
          p.mode = "boat"; p.x = eb.x; p.z = eb.z;
          eb.o.visible = false;
          say("Sailing · W/S forward/reverse · A/D steer · E dock");
        }]);
      }
    });

    // Treasure chests
    state.chests.forEach((ch) => {
      ch.g.visible = !p.chests.includes(ch.id);
      if (ch.g.visible && dist(ch, p) < 3.4) {
        setFocus(["Open treasure chest", () => {
          p.chests.push(ch.id); p.silver += 35; honor(4, "Explorer");
          chime(659); say("Treasure discovered! +35 silver"); save();
        }]);
      }
    });

    // Fishing spots
    state.fishSpots.forEach((sp) => {
      if (p.mode === "foot" && dist(sp, p) < 4.5) {
        setFocus([state.fishState ? "Reel in line" : "Fish (" + sp.name + ")", () => tryFish(sp)]);
      }
    });
    if (state.fishState && t >= state.fishState.biteAt && t < state.fishState.biteAt + 0.2) {
      tone(780, 0.25); say("Tug on the line! Press E now!");
    }

    // Horse Race prompt & rings
    if (!state.raceState && dist(p, { x: 360, z: 0 }) < 8 && p.mode === "horse") {
      setFocus(["Start Royal Highway Horse Race", startHorseRace]);
    }
    if (state.raceState) {
      const elapsed = t - state.raceState.start;
      const cur = state.raceRings[state.raceState.idx];
      if (cur) cur.m.rotation.x = sin(t * 2) * 0.1;
      if (elapsed > state.raceState.limit) {
        say("Horse race time expired! Try again at Agricultural Village");
        state.raceRings.forEach(r => (r.m.visible = false)); state.raceState = null;
      } else if (cur && dist(p, cur) < 4.8) {
        cur.m.visible = false; chime(523 + state.raceState.idx * 55);
        state.raceState.idx++;
        if (state.raceState.idx >= state.raceRings.length) {
          p.silver += 60; honor(10, "Royal stables");
          say("Race won in " + elapsed.toFixed(1) + "s! +60 silver");
          state.raceState = null; save();
        } else {
          state.raceRings[state.raceState.idx].m.visible = true;
          setPin({ x: state.raceRings[state.raceState.idx].x, z: 0, name: "Race Ring" });
        }
      }
    }

    // ---- Mission Objects & Active Mission Logic ----
    state.mObjects.forEach((o) => {
      if (o.done) return;
      if (o.orb) o.orb.rotation.y = t * 2.2;
      if (dist(o, p) < (o.swimRescue ? 4.5 : 3.5)) {
        if (o.swimRescue) {
          o.done = true; o.m.visible = false; p.rescued++;
          chime(587); say("Villager rescued! (" + p.rescued + " total)");
          if (state.mObjects.every(x => x.done)) completeMission("m_rescue");
        } else {
          setFocus(["Inspect · " + o.label, () => {
            o.done = true; o.m.visible = false; chime(494);
            say(o.label + " checked");
            if (state.activeM === "m_river") completeMission("m_river");
            if (state.activeM === "m_merchant" && state.mObjects.every(x => x.done) && state.mEnemies.every(e => !e.alive)) completeMission("m_merchant");
            if (state.activeM === "m_siege" && state.mEnemies.every(e => !e.alive)) completeMission("m_siege");
          }]);
        }
      }
    });

    // Mission 5: Forgotten Caravan escort movement along straight Royal Highway!
    if (state.activeM === "m_caravan" && state.caravanNpc) {
      const c = state.caravanNpc;
      if (dist(c, p) < 16 && c.x < 672) {
        c.x += dt * 3.8;
        c.o.rotation.y = PI / 2;
        c.o.pose(t, 0.72, false);
      } else c.o.pose(t, 0, false);
      c.o.position.set(c.x, floor(c.x, c.z), c.z);
      if (c.x >= 670 && state.mEnemies.every(e => !e.alive)) completeMission("m_caravan");
    }

    // Mission 7: Royal Message timed mounted courier checkpoints
    if (state.activeM === "m_message") {
      state.missionTimer -= dt;
      const pts = [[63, 195, "Riverside Village"], [360, 0, "Agricultural Village"], [1010, 0, "Royal Palace"]];
      const cur = pts[p.mState.msgIdx || 0];
      if (state.missionTimer <= 0) {
        say("Royal Message expired! Retry from Missions (J)");
        state.activeM = null; setPin(null);
      } else if (cur && dist(p, { x: cur[0], z: cur[1] }) < 10) {
        p.mState.msgIdx = (p.mState.msgIdx || 0) + 1; chime(523);
        if (p.mState.msgIdx >= pts.length) completeMission("m_message");
        else { const nx = pts[p.mState.msgIdx]; setPin({ x: nx[0], z: nx[1], name: nx[2] }); say("Delivered! Ride to " + nx[2]); }
      }
    }

    // Check kill-all completion for m_ghats / m_merchant / m_siege
    if (state.activeM === "m_ghats" && state.mEnemies.every(e => !e.alive) && state.mObjects.every(o => o.done)) completeMission("m_ghats");
    if (state.activeM === "m_merchant" && state.mEnemies.every(e => !e.alive) && state.mObjects.every(o => o.done)) completeMission("m_merchant");
    if (state.activeM === "m_siege" && state.mEnemies.every(e => !e.alive) && state.mObjects.every(o => o.done)) completeMission("m_siege");

    // ---- Mission Enemies & Crime Guards AI ----
    const allFighters = [...state.mEnemies, ...state.guards];
    for (let f of allFighters) {
      if (!f.alive) {
        if (f.fallUntil && t < f.fallUntil) {
          const prog = clamp((t - f.fallStart) / 0.45, 0, 1);
          f.o.rotation.x = prog * 1.48;
          f.o.position.y = floor(f.x, f.z) + prog * 0.14;
          f.o.visible = true;
        } else if (f.fallUntil) {
          f.o.visible = false;
          f.fallUntil = 0;
        }
        continue;
      }
      f.o.rotation.x = 0;
      const d = dist(f, p);
      if (d > 75) { f.o.visible = false; continue; }
      f.o.visible = true;
      f.o.position.set(f.x, floor(f.x, f.z), f.z);
      if (t < f.stun) { f.o.pose(t, 0, false); continue; }
      const aggro = f.isGuard ? (p.bounty > 0 && d < 32) : d < 24;
      if (aggro && !p.vault) {
        const ang = atan2(p.x - f.x, p.z - f.z);
        f.o.rotation.y = ang;
        if (d > 2.0) {
          const spd = f.isGuard ? 3.5 : f.isBoss ? 3.2 : 2.8;
          const nx = f.x + sin(ang) * dt * spd, nz = f.z + cos(ang) * dt * spd;
          if (!blocked(nx, nz, 0.45) && floor(nx, nz) > 0.1) { f.x = nx; f.z = nz; }
          f.o.pose(t, 0.85, false);
        } else {
          f.o.pose(t, 0, false);
          if (t > f.strike) {
            f.strike = t + 1.45;
            api.damagePlayer(f.isBoss ? 14 : f.isGuard ? 10 : 8, f.isGuard ? "Guard strike" : f.isBoss ? "Commander strike" : "Bandit strike");
          }
        }
      } else f.o.pose(t, 0, false);
    }

    // Cool down wanted status when hiding far from guards
    if (p.bounty > 0 && state.guards.every(g => !g.alive || dist(g, p) > 45)) {
      state.bountyCool -= dt;
      if (state.bountyCool <= 0) {
        state.guards.forEach(g => scene.remove(g.o));
        state.guards.length = 0;
        p.bounty = max(0, p.bounty - 15);
        state.bountyCool = 14;
        if (p.bounty === 0) say("Wanted status cleared");
      }
    }

    // Random roadside encounters on the long straight Royal Highway!
    state.ambushCooldown -= dt;
    if (!state.activeM && state.ambushCooldown <= 0 && p.x > 210 && p.x < 920 && abs(p.z) < 16 && p.mode !== "boat") {
      state.ambushCooldown = 75;
      spawnFighter("bandit", p.x + 22, p.z + 4, 2);
      spawnFighter("bandit", p.x + 25, p.z - 4, 2);
      say("Roadside ambush! Bandits block the Royal Highway!");
    }

    // Rob defeated civilian NPCs (reduces Honor & raises Bounty!)
    for (let r of residents) {
      if (r.dead) {
        r.o.rotation.x = 1.48;
        r.o.position.y = floor(r.x, r.z) + 0.14;
        if (!r.looted && !p.lootedNpcs.includes(r.name) && p.mode === "foot" && dist(r, p) < 3.6) {
          setFocus(["Rob " + r.name + " (−20 honor)", () => {
            r.looted = true;
            if (!p.lootedNpcs.includes(r.name)) p.lootedNpcs.push(r.name);
            const amt = 24;
            p.silver += amt;
            p.bounty = (p.bounty || 0) + 10;
            honor(-20, "Robbed " + r.name);
            chime(587);
            say("Robbed " + r.name + " · +" + amt + " silver · −20 honor");
            save();
          }]);
        }
        continue;
      }
      if (t < (r.stun || 0)) { r.o.rotation.x = 0.22; continue; }
      r.o.rotation.x = 0;
      if (r.state === "Fleeing" && t < (r.fleeUntil || 0)) {
        const ang = atan2(r.x - p.x, r.z - p.z);
        const nx = r.x + sin(ang) * dt * 2.5, nz = r.z + cos(ang) * dt * 2.5;
        if (!blocked(nx, nz, 0.3) && floor(nx, nz) > 0.1) { r.x = nx; r.z = nz; r.o.rotation.y = ang; }
      }
    }
  }

  // Expose targetable NPCs, guards & mission bandits to RDR2 combat lock-on!
  function getCombatTargets() {
    return [
      ...state.mEnemies.filter(e => e.alive),
      ...state.guards.filter(g => g.alive),
      ...residents.filter(r => !r.dead && !["Meera", "Kannan", "Revati"].includes(r.name)).map(r => ({ ...r, _resident: r, isRes: true, labelName: r.name, maxHp: 3, hp: r.hp ?? 3 })),
    ];
  }

  function resetRun() {
    const p = ensureSave();
    clearMissionEntities();
    state.guards.forEach(g => scene.remove(g.o));
    state.guards.length = 0;
    state.raceRings.forEach(r => (r.m.visible = false));
    state.raceState = null;
    state.fishState = null;
    state.activeM = null;
    state.activeExtraBoat = null;
    state.cinemaCut = null;
    state.missionTimer = 0;
    for (const r of residents) {
      r.dead = p.killedNpcs.includes(r.name);
      r.looted = p.lootedNpcs.includes(r.name);
      r.hp = r.dead ? 0 : 3;
      r.fleeUntil = 0;
      r.o.rotation.x = r.dead ? 1.48 : 0;
      if (r.dead) { r.state = "Fallen"; r.o.position.y = floor(r.x, r.z) + 0.14; }
    }
  }

  function getMapMarkers() {
    return {
      enemies: [...state.mEnemies, ...state.guards].filter(f => f.alive).map(f => ({ x: f.x, z: f.z, isGuard: f.isGuard })),
      boats: state.extraBoats.map(b => ({ x: b.x, z: b.z })),
      fish: state.fishSpots,
      campsites: state.campsites,
      chests: state.chests.filter(c => !getP().chests?.includes(c.id)),
      objects: state.mObjects.filter(o => !o.done),
    };
  }

  return {
    state,
    buildWorld,
    tick,
    resetRun,
    getMapMarkers,
    missionsMenu,
    startMission,
    hitResident,
    hitCustomEnemy,
    getCombatTargets,
    ensureSave,
  };
}
