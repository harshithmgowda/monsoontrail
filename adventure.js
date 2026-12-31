import {createVoices} from "./systems/voices.js";
import {loadPack,yieldFrame,takeText,takeDataURL,takeBytes} from "./systems/assets.js";
import {settlements, eastRoads, buildDistricts} from "./systems/karnataka.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";
import { createExpansion, extraCamps, extraLanes, extraSeaLanes } from "./systems/expansion.js";
import { createStoryEngine, validateStory } from "./systems/story.js";
let pipeline, contactPass, aa, sharpPass, largeFrame = false, capturing = false;
let expansion, storyEngine, saveKey = "trail1", houseRoofs = [], fallMist = [], fallRainbow = null, boatSpeed = 0, boatYawVel = 0, horseSpeed = 0, horseBank = 0, horseTurnVel = 0, hitStop = 0, mouseDown = false, blocking = false, dodgeTimer = 0, dodgeAng = 0, shieldMesh, rippleRing, boatWake, splashTick = 0;
const LOAD_TIPS = [
  "Hold Right Click to aim precisely (ADS) — headshots deal critical damage with the bow.",
  "Hold X or B to raise your brass-rimmed dhal shield and block 75% of incoming damage.",
  "Press J to review 18 story missions across Malabar Coast, Sahyadri, and Vijayanagara.",
  "Steer boats with W/S thrust & reverse and A/D rudder — press E near piers to dock.",
  "Ride straight east along the Royal Highway through Agricultural Village to the Royal Palace.",
];
let loadTipIdx = 0, loadSlideIdx = 0, loadSlideTimer = null, loadStartAt = performance.now(), loadDismissed = false;
function dismissLoader() {
  if (loadDismissed) return;
  loadDismissed = true;
  if (loadSlideTimer) { clearInterval(loadSlideTimer); loadSlideTimer = null; }
  const ld = document.getElementById("loader");
  if (ld) ld.classList.add("done");
}
function startLoadSlides() {
  // Slide rotation begins immediately via inline script in index.html while game.js downloads.
}
startLoadSlides();
function setLoad(pct, text) {
  const f = document.getElementById("loadFill");
  const pEl = document.getElementById("loadPct");
  const tEl = document.getElementById("loadText");
  const tipEl = document.getElementById("loadTip");
  const skEl = document.getElementById("loadSkip");
  const ld = document.getElementById("loader");
  if (f) f.style.width = Math.min(100, Math.max(0, pct)) + "%";
  if (pEl) pEl.textContent = Math.round(pct) + "%";
  if (tEl && text) tEl.textContent = text;
  if (tipEl && pct > 20 && pct % 25 < 15) tipEl.textContent = LOAD_TIPS[++loadTipIdx % LOAD_TIPS.length];
  if (ld && pct >= 100) {
    if (skEl) skEl.hidden = false;
    ld.onclick = dismissLoader;
    window.addEventListener("keydown", dismissLoader, { once: true });
    // Let players enjoy the smooth dual-image cross-fade (skippable immediately via click/key).
    const waitMs = Math.max(1500, 4800 - (performance.now() - loadStartAt));
    setTimeout(dismissLoader, waitMs);
  }
}
function initPipeline() {
  if (pipeline) return;
  pipeline = new EffectComposer(renderer);
  for (let rt of [pipeline.renderTarget1, pipeline.renderTarget2]) {
    rt.depthTexture = new T.DepthTexture(rt.width, rt.height);
  }
  pipeline.addPass(new RenderPass(scene, cam));
  // Screen-Space Ambient Occlusion (SSAO) + Ray-Marched Contact Shadows (SSCS) + Screen-Space Reflections (SSR) + 1-Bounce GI tint.
  // Honest WebGL2 approximation — NOT native hardware RTX ray tracing.
  contactPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        zTex: { value: null },
        invProj: { value: new T.Matrix4() },
        proj: { value: new T.Matrix4() },
        sunDirView: { value: new T.Vector3(0.4, 0.7, 0.5) },
        rainWet: { value: 0.35 },
        viewUp: { value: new T.Vector3() },
        ssrOn: { value: 1.0 },
        time: { value: 0 },
        pixel: { value: new T.Vector2() },
      },
      vertexShader: `varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
      varying vec2 uv0;
      uniform sampler2D tDiffuse,zTex;
      uniform mat4 invProj,proj;
      uniform vec3 sunDirView, viewUp;
      uniform float rainWet,ssrOn,time;
      uniform vec2 pixel;
      vec3 pointAt(vec2 uv){
        vec4 q=invProj*vec4(uv*2.-1.,texture2D(zTex,uv).r*2.-1.,1.);
        return q.xyz/max(.0001,q.w);
      }
      vec2 toUv(vec3 vp){
        vec4 q=proj*vec4(vp,1.);
        return (q.xy/max(.0001,q.w))*.5+.5;
      }
      void main(){
        vec3 c=texture2D(tDiffuse,uv0).rgb;
        vec3 p=pointAt(uv0);
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        float validN=step(.5,dot(n,n));
        if(p.z>-72. && p.z<-.4 && validN>.5){
          float distFade=1.-smoothstep(32.,72.,-p.z);
          // 1) Depth-buffer SSAO + subtle 1-bounce warm GI color bleed
          vec2 radius=vec2(1./invProj[0][0],1./invProj[1][1])*.42/max(2.,-p.z);
          float a=6.283185*fract(dot(mod(gl_FragCoord.xy,4.),vec2(.25,.5625)));
          vec2 d=vec2(cos(a),sin(a));
          float occ=0.;
          vec3 bounce=vec3(0.);
          for(int i=0;i<16;i++){
            float f=(float(i)+.5)/16.;
            vec2 suv=clamp(uv0+d*(1.4*pixel+radius*f*f),vec2(.005),vec2(.995));
            vec3 v=pointAt(suv)-p;
            float r=length(v);
            float w=max(0.,(dot(n,v)-.003)/max(.001,r)-.09)*(1.-smoothstep(.08,1.1,r));
            occ+=w;
            bounce+=texture2D(tDiffuse,suv).rgb*w;
            d=mat2(-.73737,.67549,-.67549,-.73737)*d;
          }
          c*=exp(-occ*.26*distFade);
          c+=min(bounce*(.028*distFade),vec3(.11));

          if(ssrOn>.5){
            // 2) Ray-Marched Screen-Space Contact Shadows toward live sun direction
            float cShad=0.;
            vec3 sDir=normalize(sunDirView);
            for(int i=1;i<=8;i++){
              float t=float(i)*.095;
              vec3 sp=p+sDir*t;
              vec2 suv=toUv(sp);
              if(suv.x<.01||suv.x>.99||suv.y<.01||suv.y>.99) break;
              vec3 hp=pointAt(suv);
              float dz=hp.z-sp.z;
              if(dz>.025 && dz<.48){ cShad=1.; break; }
            }
            c*=mix(1.,.74,cShad*distFade*.85);

            // 3) Ray-Marched Screen-Space Reflections on wet/upward/grazing surfaces (SSR)
            vec3 vDir=normalize(-p);
            float ndotv=max(0.,dot(n,vDir));
            float fresnel=pow(1.-ndotv,3.2);
            float flatUp=smoothstep(.55,.94,dot(n,viewUp));
            float reflMask=clamp(fresnel*flatUp*rainWet*1.15,0.,.42)*distFade;
            if(reflMask>.015){
              vec3 rDir=reflect(-vDir,n);
              vec3 rp=p+n*.06;
              float stepLen=.36;
              vec3 reflCol=vec3(0.);
              float hit=0.;
              for(int i=0;i<14;i++){
                rp+=rDir*stepLen;
                stepLen*=1.28;
                vec2 ruv=toUv(rp);
                if(ruv.x<.02||ruv.x>.98||ruv.y<.02||ruv.y>.98) break;
                vec3 hp=pointAt(ruv);
                float diff=hp.z-rp.z;
                if(diff>.01 && diff<1.65){
                  float edge=smoothstep(.02,.14,ruv.x)*(1.-smoothstep(.86,.98,ruv.x))*smoothstep(.02,.14,ruv.y)*(1.-smoothstep(.86,.98,ruv.y));
                  reflCol=texture2D(tDiffuse,ruv).rgb;
                  hit=edge;
                  break;
                }
              }
              c=mix(c,reflCol,hit*reflMask);
            }
          }
        }
        float y=dot(c,vec3(.2126,.7152,.0722));
        // True cinema linear HDR vibrancy (removes legacy 24% desaturation wash!)
        // Boost muted midtones but preserve vivid red cloth and specular highlights.
        float chroma=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
        c=mix(vec3(y),c,1.+.14*(1.-smoothstep(.03,.45,chroma)));
        // Subtle filmic shadow-to-highlight color split (cool teal shadows vs warm amber sunlight)
        c*=mix(vec3(.92,.98,1.045),vec3(1.045,1.01,.94),smoothstep(.035,.72,y));
        // Gentle cinema S-curve contrast without crushing foliage or temple relief
        c=max(vec3(0.),c);
        c=mix(c,c*c*(3.-2.*clamp(c,0.,1.)),.11*(1.-smoothstep(.68,1.,y)));
        // Subtle temporal film grain / dither to eliminate 8-bit sky & fog banding
        float gn=fract(sin(dot(gl_FragCoord.xy+fract(time*.37)*97.1,vec2(12.9898,78.233)))*43758.5453)-.5;
        c+=gn*.0012*smoothstep(.002,.10,y);
        gl_FragColor=vec4(c,1.);
      }`,
    });
    contactPass.material.depthTest = contactPass.material.depthWrite = false;
    pipeline.addPass(contactPass);
    pipeline.addPass(
      new UnrealBloomPass(
        new T.Vector2(innerWidth, innerHeight),
        0.105,
        0.30,
        1.12,
      ),
    );
    pipeline.addPass(new OutputPass());
    aa = new ShaderPass(FXAAShader);
    pipeline.addPass(aa);
    // Browser-compatible Contrast-Adaptive Sharpening (CAS) — NOT native DLSS.
    sharpPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        resolution: { value: new T.Vector2(1 / 1280, 1 / 720) },
        amount: { value: 0.34 },
      },
      vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 resolution;
        uniform float amount;
        varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          vec3 n = texture2D(tDiffuse, vUv + vec2(0., resolution.y)).rgb;
          vec3 s = texture2D(tDiffuse, vUv - vec2(0., resolution.y)).rgb;
          vec3 e = texture2D(tDiffuse, vUv + vec2(resolution.x, 0.)).rgb;
          vec3 w = texture2D(tDiffuse, vUv - vec2(resolution.x, 0.)).rgb;
          vec3 mn = min(c, min(min(n, s), min(e, w)));
          vec3 mx = max(c, max(max(n, s), max(e, w)));
          float contrast = clamp(1.0 - max(mx.r - mn.r, max(mx.g - mn.g, mx.b - mn.b)), 0.0, 1.0);
          vec3 blur = (n + s + e + w) * 0.25;
          vec3 hi = c - blur;
          // Soft-clamped Contrast-Adaptive Sharpening prevents bright halo ringing
          hi = clamp(hi, vec3(-0.14), vec3(0.14));
          vec3 outC = clamp(c + hi * amount * (0.45 + 0.55 * contrast), 0.0, 1.0);
          gl_FragColor = vec4(outC, 1.0);
        }`,
    });
    pipeline.addPass(sharpPass);
}
function present() {
  if (prefs.grade !== 2 || largeFrame) return renderer.render(scene, cam);
  if (!pipeline) initPipeline();
  cam.updateMatrixWorld();
  contactPass.uniforms.viewUp.value.set(0,1,0).transformDirection(cam.matrixWorldInverse);
  let buf = pipeline.readBuffer;
  contactPass.uniforms.zTex.value = buf.depthTexture;
  contactPass.uniforms.invProj.value.copy(cam.projectionMatrixInverse);
  contactPass.uniforms.proj.value.copy(cam.projectionMatrix);
  if (typeof sun !== "undefined" && sun) {
    contactPass.uniforms.sunDirView.value
      .copy(sun.position)
      .sub(sun.target.position)
      .normalize()
      .transformDirection(cam.matrixWorldInverse);
  }
  contactPass.uniforms.rainWet.value =
    typeof rainfall === "number" ? Math.min(1, .115 + rainfall * .885) : 0.34;
  contactPass.uniforms.ssrOn.value = (prefs.ssr ?? quality >= 1) ? 1.0 : 0.0;
  contactPass.uniforms.time.value = typeof time === "number" ? time : 0;
  contactPass.uniforms.pixel.value.set(1 / buf.width, 1 / buf.height);
  aa.uniforms.resolution.value.copy(contactPass.uniforms.pixel.value);
  sharpPass.uniforms.resolution.value.copy(contactPass.uniforms.pixel.value);
  sharpPass.uniforms.amount.value = [0.28, 0.46, 0.58, 0.68][quality] ?? 0.54;
  pipeline.render();
}
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { Water } from "three/examples/jsm/objects/Water.js";
const scanned = [],
  realPlots = [],
  materials = [],
  textures = [];
let tidal, skylight;
let leafTex,
  archTex = {},
  scrollAmount = 0, lastScroll = -Infinity, scrollLatch = 0,
  ambGain,
  natureTimer = null;
import {loadScenery,placeScenery} from "./systems/scenery.js";
import {festivalRoads} from "./systems/market.js";
let updateScenery=()=>{},updateFestival=()=>{};
async function landscape() {
  const humusURL = takeDataURL("field/opt/forest_ground_04-Diffuse.webp");
  const humusNor = takeDataURL("field/opt/forest_ground_04-nor_gl.webp");
  const humusARM = takeDataURL("field/opt/forest_ground_04-arm.webp");
  const mudURL = takeDataURL("field/opt/brown_mud_leaves_01-Diffuse.webp");
  const mudNor = takeDataURL("field/opt/brown_mud_leaves_01-nor_gl.webp");
  const mudARM = takeDataURL("field/opt/brown_mud_leaves_01-arm.webp");
  const leafAtlasURL = takeDataURL("field/opt/leaf_atlas.webp");
  const roofDiffURL = takeDataURL("field/opt/roof_diff.webp");
  const roofNorURL = takeDataURL("field/opt/roof_nor.webp");
  const roofRoughURL = takeDataURL("field/opt/roof_rough.webp");
  const plasterDiffURL = takeDataURL("field/opt/plaster_diff.webp");
  const plasterNorURL = takeDataURL("field/opt/plaster_nor.webp");
  const plasterRoughURL = takeDataURL("field/opt/plaster_rough.webp");
  const stoneDiffURL = takeDataURL("field/opt/stone_diff.webp");
  const stoneNorURL = takeDataURL("field/opt/stone_nor.webp");
  const stoneRoughURL = takeDataURL("field/opt/stone_rough.webp");
  const woodDiffURL = takeDataURL("field/opt/wood_diff.webp");
  const woodNorURL = takeDataURL("field/opt/wood_nor.webp");
  const woodRoughURL = takeDataURL("field/opt/wood_rough.webp");
  const cliffDiff = takeDataURL("field/opt/cliff-Diffuse.webp");
  const cliffNor = takeDataURL("field/opt/cliff-nor_gl.webp");
  const cliffArm = takeDataURL("field/opt/cliff-arm.webp");
  const hdr = takeBytes("field/sky.hdr");
  const rockGLB = takeBytes("field/rock_moss_set_01.pack");
  const fernGLB = takeBytes("field/fern_02.pack");
  const treeGLB = takeBytes("field/island_tree_01.pack");
  const loadPBR = async (urls, rx, ry) => {
    const out = await Promise.all(
      urls.map(async (u, i) => {
        const t = await new T.TextureLoader().loadAsync(u);
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.repeat.set(rx, ry);
        t.anisotropy = 4;
        if (i === 0) t.colorSpace = T.SRGBColorSpace;
        return t;
      }),
    );
    return {
      map: out[0],
      normalMap: out[1],
      roughnessMap: out[2],
      // The architecture roughness files are single-channel, not occlusion maps.
    };
  };
  [archTex.roof, archTex.plaster, archTex.stone, archTex.wood] =
    await Promise.all([
      loadPBR([roofDiffURL, roofNorURL, roofRoughURL], 2.5, 2.5),
      loadPBR([plasterDiffURL, plasterNorURL, plasterRoughURL], 2, 1.5),
      loadPBR([stoneDiffURL, stoneNorURL, stoneRoughURL], 2.5, 2.5),
      loadPBR([woodDiffURL, woodNorURL, woodRoughURL], 2, 2),
    ]);
  leafTex = await new T.TextureLoader().loadAsync(leafAtlasURL);
  leafTex.colorSpace = T.SRGBColorSpace;
  leafTex.anisotropy = 4;
  let parsed = new HDRLoader().parse(hdr.buffer);
  skylight = new T.DataTexture(
    parsed.data,
    parsed.width,
    parsed.height,
    T.RGBAFormat,
    T.HalfFloatType,
  );
  skylight.mapping = T.EquirectangularReflectionMapping;
  skylight.flipY = true;
  skylight.needsUpdate = true;
  await Promise.all(
    [rockGLB, fernGLB, treeGLB].map(async (bytes, i) => {
      let { scene: obj } = await packed.parseAsync(bytes.buffer, "");
      obj.updateMatrixWorld();
      let arr = [];
      obj.traverse((o) => {
        if (!o.isMesh) return;
        let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
        geo.computeBoundingBox();
        arr.push([geo, o.material]);
      });
      let union = new T.Box3();
      arr.forEach(([g]) => union.union(g.boundingBox));
      for (let [g, mat] of arr) {
        let bounds = i === 2 ? union : g.boundingBox,
          center = bounds.getCenter(new T.Vector3()),
          s = 1 / max(0.001, bounds.max.y - bounds.min.y);
        g.translate(-center.x, -bounds.min.y, -center.z);
        g.scale(s, s, s);
        mat.side = T.DoubleSide;
        mat.roughness = i === 0 ? 0.86 : 0.82;
        mat.metalness = 0;
        const isLeaf = i === 2 && /leave|foliage|leaf/i.test(mat.name || "");
        if (isLeaf) {
          mat.map = leafTex;
          mat.alphaTest = 0.26;
          mat.transparent = false;
          mat.depthWrite = true;
          mat.color.setHex(0x88b454);
          mat.emissive.setHex(0x0b1a05);
          mat.roughness = 0.66;
        } else if (mat.transparent || mat.alphaTest) {
          mat.alphaTest = 0.38;
          mat.transparent = false;
        }
        if (i === 1 || i === 2) {
          mat.onBeforeCompile = (shader) => {
            shader.uniforms.windy = wetWind;
            shader.vertexShader =
              "uniform float windy;\n" +
              shader.vertexShader.replace(
                "#include <begin_vertex>",
                "#include <begin_vertex>\n float sway=position.y*position.y*(windy>0.?1.:1.); transformed.x+=.021*sway*sin(windy*1.5+instanceMatrix[3].x*0.7+position.z*2.6); transformed.z+=.012*sway*cos(windy*1.1+instanceMatrix[3].z*0.7);",
              );
            if (isLeaf) {
              shader.fragmentShader = shader.fragmentShader.replace(
                "#include <alphatest_fragment>",
                "#include <alphatest_fragment>\n diffuseColor.rgb*=1.18+0.12*sin(vViewPosition.y*0.3);",
              );
            } else {
              shader.fragmentShader = shader.fragmentShader.replace(
                "#include <alphatest_fragment>",
                "#include <alphatest_fragment>\n if(length(vViewPosition)<1.35)discard;",
              );
            }
          };
        }
      }
      scanned[i] = arr;
    }),
  );
  await Promise.all(
    [
      humusURL,
      humusNor,
      humusARM,
      mudURL,
      mudNor,
      mudARM,
      cliffDiff,
      cliffNor,
      cliffArm,
    ].map(async (url, i) => {
      let t = await new T.TextureLoader().loadAsync(url);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.anisotropy = 4;
      if (i % 3 === 0) t.colorSpace = T.SRGBColorSpace;
      textures[i] = t;
    }),
  );
}
const wetWind = { value: 0 };
function fieldwork() {
  Object.assign(bark,archTex.wood);
  scene.environment = skylight;
  scene.environmentIntensity = 0.28;
  let bins = {},
    s = 91,
    r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  function scatterOne(id, x, z, h) {
    let o = new T.Object3D();
    if (id !== 2 && villages.some(v=>abs(v.x-x)<3.1 && abs(v.z-z)<2.8)) return;
    o.position.set(x, height(x, z) - (id === 0 ? 0.17 * h : 0.04), z);
    o.scale.setScalar(h);
    o.rotation.y = r() * 6.28;
    o.updateMatrix();
    let parts = scanned[id],
      j = Math.floor(r() * parts.length);
    parts.forEach(([g, m], n) => {
      if (id !== 2 && n !== j) return;
      let k = [id, n, Math.floor(x / 30), Math.floor(z / 30)].join("/");
      (bins[k] ??= { id, g, m, list: [] }).list.push(o.matrix);
    });
  }
  for (let i = 0; i < 480; i++) {
    let x = -37 + r() * 150,
      z = r() * 109 - 54;
    if (
      road(x, z) < 2.6 ||
      height(x, z) < 1 ||
      blocked(x, z, 0.45) ||
      (x > 49 && abs(z) < 15)
    )
      continue;
    let type = i % 6 ? 1 : 0;
    scatterOne(type, x, z, type ? 0.44 + r() * 0.67 : 0.3 + r() * 0.62);
  }
  for (let [x, z, h] of [
    [-37, -9, 10],
    [-22, 14, 12],
    [-10, -16, 13],
    [7, 9, 11],
    [24, -18, 12],
    [51, -16, 15],
    [67, 15, 11],
    [77, -20, 13],
    [98, 20, 15],
    [-70, -5, 7],
  ])
    scatterOne(2, x, z, h);
  for (let i = 0; i < 26; i++) {
    let x = -38 + r() * 5,
      z = (i % 2 ? 1 : -1) * (5 + r() * 21);
    scatterOne(0, x, z, 0.41 + r());
  }
  for (let i = 0; i < 32; i++)
    scatterOne(
      1,
      -33 + r() * 14,
      (i % 2 ? 1 : -1) * (3.4 + r() * 1.4),
      0.36 + r() * 0.45,
    );
  for (let i = 0; i < 56; i++)
    scatterOne(
      1,
      44 + r() * 40,
      (i % 2 ? 1 : -1) * (3.4 + r() * 2.6),
      0.34 + r() * 0.5,
    );
  // Scatter the same scanned plants and rocks used along the temple road.
  const plot=(type,x,z,h)=>{
    if(height(x,z)<1 || blocked(x,z,.22) || trailDist(x,z)<3.6)return;
    scatterOne(type,x,z,h);
  };
  for(const a of camps.slice(8)){
    const radius=a.id>=33?34:a.id===26?58:22;
    for(let k=0;k<38;k++){
      const angle=k*2.39996, d=radius*(.56+r()*.53);
      plot(k%7?1:0,a.x+sin(angle)*d,a.z+cos(angle)*d,.32+r()*.56);
    }
    for(let k=0;k<3;k++){
      const angle=(k*2.1+a.id*.9);
      plot(2,a.x+sin(angle)*(radius+1),a.z+cos(angle)*(radius+1),8+r()*6);
    }
  }
  for(let x=167;x<1420;x+=5){
    const side=r()<.5?-1:1;
    plot(1,x,side*(5.6+r()*1.5),.32+r()*.48);
    if(x%35===2)plot(2,x,side*17,9+r()*5);
  }
  // Irregular banks of scanned undergrowth, leaving the central lane and doorways clear.
  for(const side of [-1,1]){
    for(let x=-33;x<35;x+=2.1+r()*2.8){
      const z=side*(3.18+r()*.48);
      if(blocked(x,z,.38)||villages.some(v=>abs(v.x-x)<1.35 && v.z*side>0 && abs(v.z)<10))continue;
      for(let j=-1;j<=1;j++)scatterOne(1,x+.54*j,z+side*r()*.35,j===0?.76+r()*.36:.26+r()*.27);
      scatterOne(0,x+.47,z-side*.39,.22+r()*.24);
    }
  }
  // Break up the open verges around the forest crossings with shaded approaches.
  for(const t of settlements.slice(12)){
    for(const side of [-1,1])for(const sign of [-1,1]){
      const x=t.x+side*35,z=t.z+sign*13;
      plot(2,x,z,10+r()*6);
      const ax=t.x+side*5.6,az=t.z+sign*(15+r()*3);
      scatterOne(2,ax,az,9+r()*4);
      obstacles.push({x:ax,z:az,r:.34,h:t.h+7});
      for(let j=0;j<8;j++)scatterOne(1,ax+sin(j)*.64,az+cos(j)*2.3,.42+r()*.52);
      for(let i=0;i<6;i++)plot(1,x+sin(i)*2,z+cos(i)*2,.45+r()*.66);
    }
  }
  for (let { id, g, m, list } of Object.values(bins)) {
    let isTreeLeaf = id === 2 && /leave|foliage|leaf/i.test(m?.name || "");
    let inst = new T.InstancedMesh(g, m, list.length);
    list.forEach((v, i) => inst.setMatrixAt(i, v));
    inst.computeBoundingSphere();
    inst.receiveShadow = true;
    inst.castShadow = id !== 1;
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    if (isTreeLeaf) inst.customDepthMaterial = new T.MeshDepthMaterial({
      depthPacking:T.RGBADepthPacking, map:leafTex, alphaTest:.48, side:T.DoubleSide
    });
    scene.add(inst);
    realPlots.push({ inst, id, n: list.length });
  }
  // Crisp 10-octave 512×512 periodic ocean wave normal map from height gradient
  const WN = 512,
    wh = new Float32Array(WN * WN);
  const octaves = [
    [2, 1, 0.30, 0],
    [1, -3, 0.22, 1.2],
    [3, 4, 0.15, 2.1],
    [-5, 2, 0.11, 3.7],
    [7, -6, 0.075, 0.9],
    [11, 9, 0.048, 4.2],
    [-13, -8, 0.034, 2.8],
    [17, 15, 0.024, 1.6],
    [-23, 19, 0.016, 0.5],
    [31, -27, 0.011, 3.1],
  ];
  for (let y = 0; y < WN; y++)
    for (let x = 0; x < WN; x++) {
      let u = (x / WN) * PI * 2,
        v = (y / WN) * PI * 2,
        val = 0;
      for (let [fx, fy, amp, ph] of octaves)
        val += amp * sin(u * fx + v * fy + ph);
      wh[y * WN + x] = val;
    }
  let normals = new Uint8Array(WN * WN * 4);
  for (let y = 0; y < WN; y++)
    for (let x = 0; x < WN; x++) {
      let dx = wh[y * WN + ((x + 1) % WN)] - wh[y * WN + ((x + WN - 1) % WN)];
      let dy = wh[((y + 1) % WN) * WN + x] - wh[((y + WN - 1) % WN) * WN + x];
      let nx = -dx * 2.2,
        ny = -dy * 2.2,
        nz = 1,
        il = 1 / Math.hypot(nx, ny, nz),
        i = 4 * (y * WN + x);
      normals[i] = Math.round((nx * il * 0.5 + 0.5) * 255);
      normals[i + 1] = Math.round((ny * il * 0.5 + 0.5) * 255);
      normals[i + 2] = Math.round((nz * il * 0.5 + 0.5) * 255);
      normals[i + 3] = 255;
    }
  let waves = new T.DataTexture(normals, WN, WN);
  waves.wrapS = waves.wrapT = T.RepeatWrapping;
  waves.minFilter = T.LinearMipmapLinearFilter;
  waves.magFilter = T.LinearFilter;
  waves.generateMipmaps = true;
  waves.needsUpdate = true;
  tidal = new Water(new T.PlaneGeometry(5800, 4600), {
    textureWidth: 1024,
    textureHeight: 1024,
    waterNormals: waves,
    sunDirection: new V(-1, 0.55, -0.4).normalize(),
    sunColor: 0xffe4ad,
    waterColor: 0x072d33,
    distortionScale: 1.12,
    fog: true,
  });
  // Deeper absorption on long sight lines. Keep the planar reflection and the sun glint.
  tidal.material.fragmentShader = tidal.material.fragmentShader
    .replace("vec3 outgoingLight = albedo;",`
      float haze = smoothstep(120.,510.,distance);
      vec3 body = waterColor*(.68+.4*max(0.,surfaceNormal.y)) + .10*diffuseLight;
      vec3 glint = reflectionSample*specularLight;
      vec3 outgoingLight = mix(body*getShadowMask(),
        reflectionSample*vec3(.48,.71,.82) + glint,.16+.74*reflectance);
      outgoingLight = mix(outgoingLight, albedo, haze*.56);`);
  tidal.rotation.x = -PI / 2;
  scene.add(tidal);
  // Extra lush foliage crowns on the hero island_tree_01 trunks so canopy reads full against the sky
  let canopyMat = new T.MeshStandardMaterial({
    map: crown,
    alphaTest: 0.36,
    side: T.DoubleSide,
    roughness: 0.76,
    color: 0x8db264,
  });
  canopyMat.onBeforeCompile = (sh) => {
    sh.uniforms.windy = wetWind;
    sh.vertexShader =
      "uniform float windy;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n transformed.x+=.045*sin(windy*1.4+instanceMatrix[3].x+position.y);",
      );
  };
  let canopyList = [],
    tmpO = new T.Object3D();
  for (let [tx, tz, th] of [
    [-37, -9, 10],
    [-22, 14, 12],
    [-10, -16, 13],
    [7, 9, 11],
    [24, -18, 12],
    [51, -16, 15],
    [67, 15, 11],
    [77, -20, 13],
    [98, 20, 15],
    [-70, -5, 7],
  ]) {
    let ty = height(tx, tz);
    for (let k = 0; k < 7; k++) {
      let ang = k * 0.9,
        rad = th * (k < 1 ? 0.06 : 0.18 + 0.06 * (k % 2));
      tmpO.position.set(
        tx + sin(ang) * rad,
        ty + th * (0.62 + 0.12 * ((k * 2) % 3) * 0.5),
        tz + cos(ang) * rad,
      );
      tmpO.rotation.set(((k % 3) - 1) * 0.25, ang, ((k % 2) - 0.5) * 0.2);
      let cs = th * (0.34 + 0.08 * (k % 3));
      tmpO.scale.set(cs, cs * 0.88, cs);
      tmpO.updateMatrix();
      canopyList.push(tmpO.matrix.clone());
    }
  }
  let cGeo = foldedFoliage(1);
  let cInst = new T.InstancedMesh(cGeo, canopyMat, canopyList.length);
  canopyList.forEach((m, i) => cInst.setMatrixAt(i, m));
  cInst.computeBoundingSphere();
  cInst.receiveShadow = true;
  cInst.castShadow = false;
  cInst.matrixAutoUpdate = false;
  cInst.updateMatrix();
  scene.add(cInst);
}
const _nightWaterColor = new T.Color(0x041222);
const _deepWaterColor = new T.Color(0x0b5356);
function nearWater(x, z, far) {
  if (x > 440 - far && x < 960 + far && z > 20 - far && z < 520 + far) return true;
  // River winds along x = 37 + 52*sin(z*0.009) + 24*sin(z*0.016) (width <= 9m),
  // coast along x = -40 - 108*sin(z*0.009) - 42*cos(z*0.023), islands have x < 0.
  const zMin = z - far, zMax = z + far;
  const steps = 6;
  const span = (zMax - zMin) / steps;
  for (let i = 0; i <= steps; i++) {
    const zz = zMin + i * span;
    const riverX = 37 + 52 * sin(zz * 0.009) + 24 * sin(zz * 0.016);
    if (x < riverX + 16 + far) return true;
    const coastX = -40 - 108 * sin(zz * 0.009) - 42 * cos(zz * 0.023);
    if (x < coastX + 16 + far) return true;
  }
  return false;
}
function detailTick() {
  wetWind.value = time;
  scene.environmentIntensity = (0.56 - 0.26 * night) * (1 - 0.28 * cloud);
  const canReflect = prefs.reflections !== false && abs(hero.position.y) < 14 && !p.vault;
  const waterClose = nearWater(p.x, p.z, cam.far);
  tidal.visible = canReflect && waterClose;
  water.visible = !tidal.visible && !p.vault && waterClose;
  if (tidal.visible) {
    tidal.material.uniforms.time.value = time * 0.42;
    tidal.material.uniforms.size.value = 3.4;
    tidal.material.uniforms.sunDirection.value
      .copy(sun.position)
      .sub(hero.position)
      .normalize();
    tidal.material.uniforms.sunColor.value
      .copy(sun.color)
      .multiplyScalar(clamp(1.85 - night * 1.25 - cloud * 0.65, 0.22, 1.95));
    tidal.material.uniforms.waterColor.value
      .copy(_deepWaterColor)
      .lerp(_nightWaterColor, night);
  }
  for (let { inst, id, n } of realPlots) {
    let d =
      inst.boundingSphere.center.distanceTo(cam.position) -
      inst.boundingSphere.radius;
    inst.visible =
      d <
      (id === 0 ? 72 : ([21, 20, 44][id] + quality * 8) * (prefs.reach || 1));
    inst.count = Math.ceil(n * (id === 1 ? prefs.cover || 1 : 1));
  }
}
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
const portraits = [];
const packed = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function heads() {
  const keys = [
    "field/arjun_smart.pack",
    "field/priya_casual.pack",
    "field/daniel_formal.pack",
    "field/aisha_formal.pack",
  ];
  await Promise.all(
    keys.map(async (key, i) => {
      const bytes = takeBytes(key);
      let { scene: s } = await packed.parseAsync(bytes.buffer, "");
      s.traverse((o) => {
        if (o.isMesh) {
          o.material.roughness = 0.56;
          o.material.metalness = 0.02;
          o.material.normalScale?.setScalar(1.15);
          if (o.material.emissive) {
            o.material.emissive.setHex(0x1f0c06);
            o.material.emissiveIntensity = 0.14;
          }
          o.castShadow = true;
          portraits[i] = o;
        }
      });
    }),
  );
}
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
const tiles = [],
  forest = [],
  villages = [],
  paths = [
    [63, 0, 63, -24],
    [63, -24, 98, -24],
    [98, -24, 116, -48],
    [-40,0,63,0],[63,0,71,0],[71,0,92,0],
    [92,0,94.7,-2.65],[94.7,-2.65,104,-2.65],[104,-2.65,110,0],
    [98,-24,110,-24],[110,-24,110,0],[110,0,110,24],
    [110,-24,146,0],[110,24,146,0],[110,0,146,0],
    [76,24,110,24],
    [-5,0,-5,15],[-5,15,-18,41],
    [-18, 41, 12, 63],
    [12, 63, 24, 48],
    [24, 48, 37, 48],
    [37, 48, 81, 48],
    [81, 48, 122, 31],
    [122, 31, 116, -48],
    [116, -48, 69, -63],
    [69, -63, 49, -35],
    [49,-35,61.5,-16],[61.5,-16,61.5,0],[61.5,0,63,0],
    [21, 0, 28, -13],
    [21, 0, 4, -29],
    [4, -29, -13, -61],
    [-13, -61, -29, -23],
    [-29,-23,-24.5,-16],[-24.5,-16,-24.5,0],[-24.5,0,-23,0],
    [15,0,20,16],[20,16,20,29],[20,29,12,63],
    [81,48,76,24],[76,24,78.5,17],[78.5,17,78.5,0],[78.5,0,71,0],
  ];
const pathSegments = paths.map(([a, b, c, f]) => ({
  a, b, dx: c - a, dz: f - b, len2: (c - a) ** 2 + (f - b) ** 2,
  left: Math.min(a, c), right: Math.max(a, c), top: Math.min(b, f), bottom: Math.max(b, f),
}));
function road(x, z) {
  let d2 = 999 * 999;
  for (let i = 0; i < pathSegments.length; i++) {
    const s = pathSegments[i];
    const ex = x < s.left ? s.left - x : x > s.right ? x - s.right : 0;
    const ez = z < s.top ? s.top - z : z > s.bottom ? z - s.bottom : 0;
    if (ex * ex + ez * ez >= d2) continue;
    const u = clamp(((x - s.a) * s.dx + (z - s.b) * s.dz) / s.len2, 0, 1);
    const rx = x - s.a - u * s.dx, rz = z - s.b - u * s.dz;
    const dist2 = rx * rx + rz * rz;
    if (dist2 < d2) d2 = dist2;
  }
  return Math.sqrt(d2);
}
function sheetsAsync(url, rects) {
  const list = rects.map(() => new T.Texture());
  return {
    list,
    ready: new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        rects.forEach(([x, y, w, h], i) => {
          let t = list[i],
            c = document.createElement("canvas");
          c.width = 512;
          c.height = 512;
          c.getContext("2d").drawImage(
            img,
            x * img.width,
            y * img.height,
            w * img.width,
            h * img.height,
            0,
            0,
            512,
            512,
          );
          t.image = c;
          t.colorSpace = T.SRGBColorSpace;
          t.wrapS = t.wrapT = T.RepeatWrapping;
          t.anisotropy = 4;
          t.needsUpdate = true;
        });
        resolve(list);
      };
      img.onerror = reject;
      img.src = url;
    }),
  };
}
let meadow, dirt, granite, linen, crown, reed, fern, horizon;
const wetSurface = { value: 0 };
function groundMat() {
  let m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    map: textures[0],
    normalMap: textures[1],
    roughnessMap: textures[2],
    normalScale: new T.Vector2(0.68, 0.68),
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.dirt = { value: textures[3] };
    s.uniforms.mudNormal = { value: textures[4] };
    s.uniforms.mudARM = { value: textures[5] };
    s.uniforms.cliff = { value: textures[6] };
    s.uniforms.cliffNormal = { value: textures[7] };
    s.uniforms.cliffPacked = { value: textures[8] };
    s.uniforms.wet = wetSurface;
    s.uniforms.waveT = wetWind;
    s.fragmentShader = "uniform float wet,waveT;\n" + s.fragmentShader;
    s.fragmentShader =
      "uniform sampler2D dirt,mudNormal,mudARM,cliff,cliffNormal,cliffPacked;\n" +
      s.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
vec2 uv=vWPos.xz*.285;
// Sample the same survey at two scales to break up obvious terrain repetition.
float patchiness = smoothstep(.14,.86,texture2D(mudARM,vWPos.xz*.042).r);
vec2 detailUV = mat2(.8,-.6,.6,.8)*uv*2.63;
vec3 soil=mix(texture2D(dirt,uv).rgb,texture2D(dirt,detailUV).rgb,.22*patchiness);
vec3 grass=texture2D(map,uv*.83).rgb;
float path=smoothstep(.05,.88,vColor.r+soil.r*.38-.11);
vec3 arm=mix(texture2D(roughnessMap,uv*.83).rgb,texture2D(mudARM,uv).rgb,path);
float macro=0.9+0.16*sin(vWPos.x*0.09+sin(vWPos.z*0.07))*cos(vWPos.z*0.11);
float steep=1.-smoothstep(.58,.963,vWNorm.y);
vec3 rockSpace=vWPos*.147;
vec3 blend=pow(abs(vWNorm),vec3(4.));
blend/=max(dot(blend,vec3(1.)),.001);
vec3 mineral=texture2D(cliff,rockSpace.zy).rgb*blend.x+texture2D(cliff,rockSpace.xz).rgb*blend.y+texture2D(cliff,rockSpace.xy).rgb*blend.z;
vec2 wallUV=vec2(rockSpace.x+rockSpace.z,rockSpace.y+.22*rockSpace.z);
vec3 detail=texture2D(cliff,wallUV*.28).rgb;
arm=mix(arm,texture2D(cliffPacked,wallUV).rgb,steep);
float shore=1.-smoothstep(.0,.72,vWPos.y);
vec2 wp=vWPos.xz;
// Procedural micro-detail grain (sand sparkle, damp soil pebbles & rock strata) for crisp close-up resolution
float microA=sin(wp.x*19.3+sin(wp.y*13.7))*cos(wp.y*17.9-wp.x*11.1);
float microB=sin(wp.x*43.1-wp.y*37.7)*cos(wp.x*29.3+wp.y*41.2);
float microGrain=0.92+(0.055*microA+0.032*microB)*(1.-smoothstep(2.,9.,length(vViewPosition)));
float pool=texture2D(mudARM,wp*.059).r*.55+texture2D(mudARM,wp*.19).g*.45;
float pockets=path*smoothstep(.64,.91,pool)*smoothstep(.94,.999,vWNorm.y);
float basin=texture2D(mudARM,wp*.342+vec2(.24,.71)).g;
float film=smoothstep(.59,.77,.5*basin+.5*pool-.17*soil.r)*pockets;
float wetEdge=max(max(wet*(.16+.29*path+.49*film),shore*.88),film*.31);
vec3 grassCol=grass*mix(vec3(.77,.85,.53),vec3(.63,.99,.59),patchiness)*macro*microGrain;
vec3 soilCol=soil*vec3(.94,.88,.83)*macro*microGrain;
// Continue the wheel ruts through the port and the temple avenue.
if(wp.x> -36. && wp.x<1420. && abs(wp.y)<5. && path>.05){
  float offset=.13*sin(wp.x*.33)+.18*sin(wp.x*.095)+.17*(detail.r-.45);
  float track=1.-smoothstep(.052,.24,abs(abs(wp.y-offset)-1.06));
  float worn=smoothstep(.0,.7,soil.r+.23);
  float rut=track*worn;
  float verge=smoothstep(1.7,4.2,abs(wp.y-offset));
  soilCol*=.93+.13*detail.r-.32*rut;
  soilCol=mix(soilCol,grassCol,verge*.38*detail.g);
  if(wp.x<90.) {
    float shade=.5+.25*sin(wp.x*1.6+detail.g*5.)+.25*sin(wp.y*3.7+wp.x*.42+microA);
    soilCol*=mix(vec3(.70,.75,.81),vec3(1.08,1.03,.96),smoothstep(.15,.78,shade));
    wetEdge=max(wetEdge,rut*(.22+.52*wet));
  }
  wetEdge=max(wetEdge,track*(.19+.53*wet));
}
vec3 rockCol=mineral*(.62+detail*2.55)*vec3(.92,.87,.80)*(0.90+0.12*sin(vWPos.y*6.2+microA*1.5));
vec3 baseCol=mix(grassCol,soilCol,path);
if(wp.x> -36. && wp.x<45.){
  float margin=smoothstep(1.95,3.9,abs(wp.y))*(1.-smoothstep(6.,10.,abs(wp.y)));
  baseCol*=1.-.39*margin;
}
baseCol=mix(baseCol,rockCol,steep*.86);
vec3 sandCol=vec3(.53,.405,.265)*(.59+.78*soil.r+.26*detail.g)*microGrain;
baseCol=mix(baseCol,sandCol,vColor.b);
// Animated lapping coastal surf foam hugging shoreline elevation
float surfWave=0.05+0.055*sin(wp.x*1.15+waveT*1.85+sin(wp.y*0.9)*1.3);
float foamEdge=(1.-smoothstep(.0,.18,abs(vWPos.y-surfWave)))*smoothstep(-0.14,0.03,vWPos.y);
diffuseColor.rgb=mix(baseCol*vColor.g*(1.-wetEdge*.46)*(.58+.42*arm.r),vec3(.92,.96,.95),foamEdge*(.48+.24*sin(wp.x*2.6-waveT*2.1)));
`,
        )
        .replace("#include <color_fragment>", "")
        .replace(
          "#include <normal_fragment_maps>",
          T.ShaderChunk.normal_fragment_maps.replace("mapN.xy *= normalScale;", "mapN.xy *= normalScale * (1.0-.91*film*wet);").replace(
            /texture2D\\?\( normalMap, vNormalMapUv \\?\)/g,
            "mix(mix(texture2D(normalMap,uv*.83),texture2D(mudNormal,uv),path),texture2D(cliffNormal,wallUV),steep)",
          ),
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "float roughnessFactor=mix(clamp(arm.g*(0.94+0.1*microA),.53,1.),.095,wetEdge);",
        );
    s.vertexShader =
      "varying vec3 vWPos; varying vec3 vWNorm;\n" +
      s.vertexShader.replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\n vec4 wpG=modelMatrix*vec4(transformed,1.); vWPos=wpG.xyz; vWNorm=normalize(mat3(modelMatrix)*objectNormal);",
      );
    s.fragmentShader =
      "varying vec3 vWPos; varying vec3 vWNorm;\n" + s.fragmentShader;
  };
  return m;
}
// Curved leaflets share one mesh per palm cluster. Instance scale controls the sweep.
function palmFrond(steps=36) {
  const xyz=[], rgb=[], indices=[];
  const matrixPoint = (x,y,z,light)=>{
    xyz.push(x,y,z);
    rgb.push(.21*light,.31*light,.065*light);
    return xyz.length/3-1;
  };
  const rib = u => sin(u*3.07)*.65-u*.55;
  function strip(l,r,f,g){ indices.push(l,r,f,r,g,f); }
  for(let j=0;j<steps;j++) {
    const u=j/steps,v=(j+1)/steps;
    let k=matrixPoint(-.013,rib(u),u*4.2,1.65);
    matrixPoint(.013,rib(u),u*4.2,1.55);
    matrixPoint(-.013,rib(v),v*4.2,1.5);
    matrixPoint(.013,rib(v),v*4.2,1.4);
    strip(k,k+1,k+2,k+3);
    if(u<.08)continue;
    for(const side of [-1,1]){
      const span=Math.pow(sin(PI*u),.55)*(.41+.044*sin(42*j+side));
      const tip=.65+u*.22;
      const tint=.8+.24*sin(j*17.5+side);
      const a=matrixPoint(0,rib(u),u*4.2,tint);
      matrixPoint(0,rib(v),v*4.2,tint);
      matrixPoint(span*.64*side,rib(u)-span*.06,u*4.2+tip*.21,tint*1.27);
      matrixPoint(span*.66*side,rib(u)-span*.08,v*4.2+tip*.22,tint*1.17);
      matrixPoint(span*side,rib(u)-span*(.56+.17*cos(j)),u*4.2+tip*.58,tint*.84);
      strip(a,a+1,a+2,a+3);
      indices.push(a+2,a+3,a+4);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Bow the leaf clusters away from the branch and tilt grass tips outwards.
function foldedFoliage(kind) {
  const tree=kind===1;
  const g=new T.PlaneGeometry(1,1,tree?5:2,tree?4:2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), t=y+.5;
    const depth=tree ? .32-.85*x*x-.6*y*y+.045*sin(11*x+6*y) : t*t*.31-.45*t*x*x;
    p.setXYZ(i,x,tree?y:t,depth);
  }
  g.computeVertexNormals();
  return g;
}

function scatter(fixed, block) {
  const trunk=new T.CylinderGeometry(.31,.53,1,10,8,true);
  const verts=trunk.attributes.position;
  for(let i=0;i<verts.count;i++){
    const t=verts.getY(i)+.5;
    const flare=1+.43*Math.exp(-14*t)+.045*sin(i*3.2);
    verts.setX(i,verts.getX(i)*flare+.49*sin(t*PI));
    verts.setZ(i,verts.getZ(i)*flare);
  }
  trunk.computeVertexNormals();
  const barkSkin=new T.MeshStandardMaterial({...archTex.wood,color:0x634637,roughness:.92});
  barkSkin.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",`
      #include <map_fragment>
      float ridge=fract(vMapUv.y*24.+sin(vMapUv.x*61.)*.118+diffuseColor.r*.8);
      diffuseColor.rgb*=.64+.45*smoothstep(.03,.2,ridge)-.24*smoothstep(.81,1.,ridge);
    `);
  };
  const sets = [[], [], [], []];
  function plant(i, x, y, z, w, h, a) {
    let o = new T.Object3D();
    o.position.set(x, y, z);
    o.scale.set(w, h, i ? w : 1);
    o.rotation.y = a;
    o.updateMatrix();
    sets[i].push(o.matrix);
  }
  for (let i = 0; i < 1250; i++) {
    let x = i < 7 ? -69 + R() * 7 - 3 : R() * 171 - 36,
      z = i < 7 ? (i % 2 ? 1 : -1) * (4 + R() * 3) : R() * 166 - 83;
    if (
      (x > 17 && x < 32 && z < 0 && z > -18) ||
      (abs(x + 13) < 7 && z < -56) ||
      road(x, z) < 3.6 ||
      abs(x - 37) < 6 ||
      (x > 54 && x < 107 && abs(z) < 19) ||
      [...targets, ...relics, ...obstacles, ...sites].some(
        (a) => hypot(x - a.x, z - a.z) < (a.r || 2) + 1.6,
      )
    )
      continue;
    let y = height(x, z),
      h = 4 + R() * 8;
    forest.push({ x, z });
    block(x, z, 0.32, h);
    mesh(fixed,trunk,barkSkin,x,y+h*.47,z,.46,h*1.07,.46).rotation.y=x+z;
    if (x < -14 || R() < 0.17) {
      for (let k = 0; k < 12; k++)
        plant(0, x, y + h, z, 1.2+.27*sin(k+x), 1.35 + R() * 1.4, k * 2.4+x);
    } else {
      for (let j = 0; j < 3; j++) {
        let a = j * 2.09;
        let limb = pole(
          fixed,
          brown,
          x + sin(a),
          y + h - 1,
          z + cos(a),
          0.2,
          3.7,
          0.2,
        );
        limb.rotation.set(0.68, a, 0, "YXZ");
        for (let k = 0; k < 3; k++)
          plant(
            1,
            x + sin(a) * 1.9,
            y + h + R(),
            z + cos(a) * 1.9,
            5 + R() * 2,
            5 + R() * 2,
            k * 1.05 + a,
          );
      }
    }
  }
  for (let i = 0; i < 12000; i++) {
    let x = R() * 166 - 34,
      z = R() * 162 - 81;
    if (road(x, z) < 1.9 || abs(x - 37) < 5 || (x > 70 && abs(z) < 6)) continue;
    let f = R() < 0.21,
      h = f ? 0.53 + R() : 0.24 + R() * 0.34;
    if (villages.some(v=>abs(v.x-x)<3.15 && abs(v.z-z)<2.85)) continue;
    for (let k = 0; k < 2; k++)
      plant(f ? 3 : 2, x, height(x, z) - 0.065, z, h * 1.6, h, k * 1.57 + i);
  }
  sets.forEach((arr, i) => {
    let geom = i ? foldedFoliage(i) : palmFrond();
    let mat = new T.MeshStandardMaterial({
      map: [null, crown, reed, fern][i],
      vertexColors: !i,
      side: T.DoubleSide,
      alphaTest: 0.41,
      roughness: 1,
      color: i === 2 ? 0xb5a873 : i ? 0xb6c492 : 0xc6dc9d,
    });
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <alphatest_fragment>",
        "#include <alphatest_fragment>\n if(length(vViewPosition)<2.15) discard;",
      );
      s.uniforms.wind = water.material.uniforms.t;
      s.vertexShader =
        "uniform float wind;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n transformed.x+=.043*sin(wind*1.7+instanceMatrix[3].x)*(position.y+position.z);",
        );
    };
    let bins = {};
    for (let m of arr)
      (bins[
        Math.floor(m.elements[12] / 32) + "," + Math.floor(m.elements[14] / 32)
      ] ??= []).push(m);
    for (let list of Object.values(bins)) {
      let inst = new T.InstancedMesh(geom, mat, list.length);
      list.forEach((m, j) => {
        if (!i) m.multiply(new T.Matrix4().makeRotationX(.38*sin(j*2.14)-.05));
        if(i===1)m.multiply(new T.Matrix4().makeRotationX(.5*sin(j*2.43)));
        inst.setMatrixAt(j, m);
      });
      inst.receiveShadow = true;
      scene.add(inst);
      inst.castShadow = i < 2;
      inst.matrixAutoUpdate = false;
      inst.updateMatrix();
      inst.computeBoundingSphere();
      tiles.push({ inst, i });
    }
  });
}

function form(parent, material, rows, fold = 0) {
  let g = new T.BufferGeometry(),
    v = [],
    uv = [],
    idx = [],
    n = 32;
  rows.forEach(([y, w, d, z = 0], r) => {
    for (let j = 0; j <= n; j++) {
      let a = (2 * PI * j) / n,
        k = 1 + fold * (sin(9 * a + y) + 0.35 * cos(15 * a - y * 4));
      v.push(sin(a) * w * k, y, cos(a) * d * k + z);
      uv.push(j / n, r / (rows.length - 1));
      if (j * r) {
        let i = r * (n + 1) + j;
        idx.push(i - n - 2, i - n - 1, i, i - n - 2, i, i - 1);
      }
    }
  });
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return mesh(parent, g, material, 0, 0, 0);
}
function tube(o, c, r, pts) {
  return mesh(
    o,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(pts.map((a) => new V(...a))),
      16,
      r,
      7,
      false,
    ),
    c,
    0,
    0,
    0,
  );
}
function bridgeY(x) {
  return T.MathUtils.lerp(
    height(30.5, 48),
    height(43.5, 48),
    clamp((x - 30.5) / 13, 0, 1),
  );
}
// Static buildings and streamed trees share an 8 m broad phase. Pad each
// cell by the normal query radius so a camera sweep needs one lookup.
const collisionCells=new Map();
let indexedCount=-1;
function indexColliders(){
  collisionCells.clear();
  for(const list of [obstacles,roadsides])for(const o of list){
    const w=(o.rx||o.r)+2, d=(o.rz||o.r)+2;
    for(let i=Math.floor((o.x-w)/8);i<=Math.floor((o.x+w)/8);i++)
      for(let j=Math.floor((o.z-d)/8);j<=Math.floor((o.z+d)/8);j++){
        const key=i*8192+j;
        let cell=collisionCells.get(key);
        if(!cell)collisionCells.set(key,cell=[]);
        cell.push(o);
      }
  }
  indexedCount=obstacles.length;
}
function blocked(x, z, r, y = -100) {
  if (p?.vault && abs(x - 310) < 14 && abs(z + 220) < 14)
    return (
      abs(x - 310) > 7.47 ||
      abs(z + 220) > 7.47 ||
      (abs(abs(x - 310) - 4) < 0.85 && abs(abs(z + 220) - 4) < 0.85)
    );
  if(indexedCount===obstacles.length && r<=2){
    const cell=collisionCells.get(Math.floor(x/8)*8192+Math.floor(z/8));
    if(!cell)return false;
    for(const o of cell){
      if(!(o.h>y))continue;
      const dx=o.x-x,dz=o.z-z;
      if(o.rx ? abs(dx)<o.rx+r && abs(dz)<o.rz+r : dx*dx+dz*dz<(o.r+r)**2)return true;
    }
    return false;
  }
  return (
    roadsides.some(
      (o) => o.h > y && (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2,
    ) ||
    obstacles.some(
      (o) =>
        o.h > y &&
        (o.rx
          ? abs(x - o.x) < o.rx + r && abs(z - o.z) < o.rz + r
          : (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + r) ** 2),
    )
  );
}
const sites = [
  { x: -18, z: 41, name: "Pepper Quay" },
  { x: 12, z: 63, name: "Hill refuge" },
  { x: 81, z: 48, name: "South gate" },
  { x: 116, z: -48, name: "Sun watch" },
  { x: -13, z: -61, name: "Banyan grove" },
  { x: 69, z: -63, name: "Cloud shrine" },
];
const foes = [],
  marks = [],
  gear = [],
  shots = [];
function expand(f, block) {
  for (let j = 0; j < 28; j++) {
    let x = 30.4 + j * 0.49;
    box(f, brown, x, bridgeY(x) - 0.16, 48, 0.49, 0.32, 5).rotation.z =
      Math.atan((bridgeY(43.5) - bridgeY(30.5)) / 13);
  }
  for (let [j, { x, z }] of sites.entries()) {
    let y = height(x, z);
    if (j === 2) {
      pole(f, 0xb99368, x, y + 1, z, 0.71, 2, 0.71);
      ball(f, gold, x, y + 2, z, 0.84, 0.84, 0.84);
    }
    if (j < 2 || j === 4) {
      let npc = person([0x863828, 0xc78832, 0, 0, 0x37594f][j]);
      const nx = j === 4 ? x - 2 : x, nz = j < 2 ? z + 1.85 : z;
      npc.position.set(nx, height(nx, nz), nz);
      actors.push(npc);
      block(nx, nz, 0.35, 2);
    }
    for (let i = 0; i < 5; i++) {
      let X = x + 10 * cos(i * 1.25),
        Z = z + 10 * sin(i * 1.25),
        Y = height(X, Z);
      if ((j === 4 && Z < -61) || road(X, Z) < 4.4) continue;
      if (j === 2 || j === 3 || j === 5) {
        for (let k = 0; k < 5; k++)
          box(f, 0xb99368, X, Y + k * 1.28, Z, 5 - k * 0.63, 1.4, 5 - k * 0.63);
        block(X, Z, 3, 8);
      } else {
        villages.push({ x: X, z: Z });
        block(X, Z, 3.3);
        box(f, cream, X, Y, Z, 4.6, 5, 4.3);
        mesh(
          f,
          new T.CylinderGeometry(0.6, 4.7, 2.3, 4).rotateY(PI / 4),
          0x913a21,
          X,
          Y + 3.6,
          Z,
        );
        box(f, brown, X, Y + 1, Z + 2.18, 1.25, 2.2, 0.15);
      }
    }
  }
  for (let i = -1; i <= 1; i++) {
    let x = -13 + i * 3,
      z = -70,
      o = group(scene, x, height(x, z), z);
    pole(o, brown, 0, 0.85, 0, 0.1, 1.8, 0.1);
    for (let n = 0; n < 4; n++)
      pole(
        o,
        n % 2 ? red : cream,
        0,
        1.6,
        n * 0.05,
        1.65 - 0.39 * n,
        0.08,
        1.65 - 0.39 * n,
      ).rotation.x = PI / 2;
    marks.push({ x, z, o, shield:true, id: i + 1 });
  }
  for (let i = 0; i < 3; i++) {
    let x = 78 + i * 3,
      z = 48 + i,
      o = person(0x4a2330);
    o.position.set(x, height(x, z), z);
    foes.push({ x, z, o, id: i, hp: 2 });
  }
  for (let s of [-1, 1])
    for (let i = 0; i < 12; i++) {
      let x = 74 + i * 1.66,
        z = s * 5.6;
      pole(f, 0xb99368, x, 4.4, z, 0.42, 5, 0.42);
      ball(f, gold, x, 7.45, z, 0.35, 0.73, 0.35);
    }
  // Timber landing jetty extending into Malabar surf toward Tide Isle
  for (let j = 0; j < 11; j++) {
    let jx = -38.5 - j * 0.72;
    box(f, 0x5c371d, jx, 0.36, 0, 0.64, 0.11, 2.75);
    if (j % 3 === 0)
      for (let s of [-1, 1])
        pole(f, 0x3b2212, jx, -0.35, s * 1.18, 0.2, 2.1, 0.2);
  }
  const spiceCols = [0xc93518, 0xdca11e, 0x3e4d23, 0x9b4b19];
  const awningCols = [0x9c281c, 0xc77d24, 0x26544d];
  for (let s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      let x = -30 + i * 3.6,
        z = s * 5.55,
        y = height(x, z);
      if (blocked(x, z, 0.65) || [-29, -20, -11].some((hx) => abs(x - hx) < 2.0)) continue;
      // Slatted wooden market table + corner bamboo posts + draped striped awning
      box(f, 0x623b20, x, y + 0.82, z, 1.85, 0.09, 1.02);
      box(f, 0x4b2c17, x, y + 0.42, z, 1.68, 0.76, 0.84);
      block(x, z, 0.86, 1.1);
      for (let px of [-0.88, 0.88])
        for (let pz of [-0.46, 0.46])
          pole(f, 0x7a5730, x + px, y + 1.15, z + pz, 0.075, 2.3, 0.075);
      box(f, awningCols[i % 3], x, y + 2.28, z, 2.15, 0.07, 1.38).rotation.x =
        s * 0.18;
      // Woven baskets with conical spice mounds (turmeric, chili, pepper, cardamom)
      for (let k = -1; k <= 1; k++) {
        let bx = x + k * 0.56;
        pole(f, 0x946b38, bx, y + 0.94, z, 0.44, 0.16, 0.44);
        mesh(
          f,
          new T.ConeGeometry(0.2, 0.24, 10),
          spiceCols[(i + k + 3) % 4],
          bx,
          y + 1.08,
          z,
        );
      }
      // Terracotta amphora beside stall + hanging market brass lantern
      ball(f, 0x9d4b2b, x + 1.05, y + 0.28, z + 0.15, 0.36, 0.48, 0.36);
      pole(f, 0x9d4b2b, x + 1.05, y + 0.56, z + 0.15, 0.16, 0.18, 0.16);
      if (i % 2 === 0) villageLamps.push({ x, y: y + 1.98, z: z - s * 0.38 });
    }
  // Bridge & temple gate warm flickering lamps
  for (let lx of [31.5, 42.5])
    for (let s of [-1, 1]) villageLamps.push({ x: lx, y: 6.1, z: s * 2.35 });
  for (let lx of [70, 78, 86, 93])
    for (let s of [-1, 1])
      villageLamps.push({ x: lx, y: height(lx, s * 4.5) + 3.2, z: s * 4.5 });
  villageLamps.push(
    { x: -39.2, y: 1.55, z: -1.18 },
    { x: -30.2, y: 2.02, z: 4.9 },
    { x: -69, y: 3.1, z: -1.8 },
    { x: 21, y: height(21, 0) + 2.8, z: 2.2 },
    { x: 310, y: camps[8].h + 3.4, z: -217 },
  );
}

let shadowMat,
  shade = [];
function contact(obj, w, h) {
  let c = document.createElement("canvas");
  c.width = c.height = 64;
  let a = c.getContext("2d"),
    g = a.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "#120b0599");
  g.addColorStop(1, "#130d0200");
  a.fillStyle = g;
  a.fillRect(0, 0, 64, 64);
  shadowMat ??= new T.MeshBasicMaterial({
    map: new T.CanvasTexture(c),
    depthWrite: false,
    transparent: true,
  });
  let sh = mesh(
    scene,
    new T.PlaneGeometry(w, h).rotateX(-PI / 2),
    shadowMat,
    0,
    0,
    0,
  );
  sh.castShadow = false;
  shade.push([obj, sh]);
}
const EMPTY_HANDS = 8;
let chart,
  view,
  cut,
  notice = "",
  until = 0,
  weapon = EMPTY_HANDS,
  nextHit = 0;
let chartCanvas = null, chartCtx = null, chartImg = null, chartRow = 0;
function terrainChartStep(maxRows = 680) {
  if (chart) return chart;
  if (!chartCanvas) {
    chartCanvas = document.createElement("canvas");
    chartCanvas.width = 1000;
    chartCanvas.height = 680;
    chartCtx = chartCanvas.getContext("2d");
    chartImg = chartCtx.createImageData(1000, 680);
    chartRow = 0;
  }
  const d = chartImg.data;
  const end = Math.min(680, chartRow + maxRows);
  for (let j = chartRow; j < end; j++) {
    const z = j / 4 - 85;
    const edgeY = Math.min(j, 679 - j);
    for (let i = 0; i < 1000; i++) {
      const x = i / 4 - 110;
      const y = height(x, z);
      const slope = clamp((y - height(x + 0.75, z + 0.75)) * 32, -46, 43);
      const stain =
        Math.sin(x * 0.045) * Math.cos(z * 0.041) * 5 +
        Math.sin((x + z) * 0.11) * 2.5 +
        (((i * 19 + j * 31) % 7) - 3) * 0.8;
      let r, g, b;
      if (y <= 0) {
        const wave = abs(y) < 1.0 || (abs(y) > 2.2 && abs(y) < 2.65) || (abs(y) > 4.2 && abs(y) < 4.55);
        r = (wave ? 71 : 36) + stain;
        g = (wave ? 115 : 80) + stain;
        b = (wave ? 117 : 87) + stain;
      } else if (y < 0.7) {
        r = 62; g = 41; b = 24;
      } else {
        const shade = slope + stain;
        const green = clamp((y-1.8)/6,0,1);
        r = 222 - green*62 + shade;
        g = 201 - green*37 + shade;
        b = 150 - green*44 + shade*.78;
        if (y > 2.5 && (y % 4) < 0.28) {
          r *= 0.78; g *= 0.74; b *= 0.68;
        }
      }
      const edge = Math.min(i, 999 - i, edgeY);
      const alpha = edge < 28 ? Math.round((edge / 28) * 255) : 255;
      const idx = (j * 1000 + i) * 4;
      d[idx] = r; d[idx + 1] = g; d[idx + 2] = b; d[idx + 3] = alpha;
    }
  }
  chartRow = end;
  if (chartRow < 680) return null;
  chartCtx.putImageData(chartImg, 0, 0);
  chartCtx.scale(4, 4);
  chartCtx.translate(110, 85);
  for (let t of forest) {
    chartCtx.fillStyle = "rgba(68,78,44,0.22)";
    chartCtx.beginPath();
    chartCtx.arc(t.x, t.z, 0.9, 0, 7);
    chartCtx.fill();
  }
  for (let [x, z, u, v] of paths) {
    chartCtx.beginPath();
    chartCtx.moveTo(x, z);
    chartCtx.lineTo(u, v);
    chartCtx.strokeStyle = "#3a2211";
    chartCtx.lineWidth = 1.65;
    chartCtx.stroke();
    chartCtx.strokeStyle = "#f2dfb0";
    chartCtx.lineWidth = 0.64;
    chartCtx.stroke();
  }
  for (let t of villages) {
    chartCtx.fillStyle = "#855131";
    chartCtx.fillRect(t.x - 1.7, t.z - 1.5, 3.4, 3);
  }
  chart = chartCanvas;
  chartImg = null;
  return chart;
}
function terrainChart() {
  return terrainChartStep(680);
}
const radar = document.getElementById("radar"),
  ink = radar.getContext("2d");
let lastDraw = -1,
  lastRoute = "",
  course = [],
  footstep = 0,
  miniTile,
  stamina = 100;
function pathTo(from, to) {
  let nearest = (v) => {
    let n = v.reduce((a, b) => (b.d < a.d ? b : a), { d: Infinity });
    return n.o;
  };
  let nodes = [],
    edges = [];
  function get(x, z) {
    let found = nodes.find((n) => n.x === x && n.z === z);
    if (found) return found;
    let n = { x, z, d: Infinity, links: [] };
    nodes.push(n);
    return n;
  }
  for (let [x, z, u, v] of [...paths, ...lanes]) {
    let a = get(x, z),
      b = get(u, v);
    edges.push([a, b]);
    a.links.push(b);
    b.links.push(a);
  }
  function snap(t) {
    let q = nearest(
      edges.map(([a, b]) => {
        let x = b.x - a.x,
          z = b.z - a.z,
          k = clamp(
            ((t.x - a.x) * x + (t.z - a.z) * z) / (x * x + z * z),
            0,
            1,
          ),
          o = { x: a.x + x * k, z: a.z + z * k, links: [a, b], d: Infinity };
        return { o, d: dist(o, t) };
      }),
    );
    for (let v of q.links) v.links.push(q);
    nodes.push(q);
    return q;
  }
  let start = snap(from),
    end = snap(to);
  if (
    start.links.some((x) => end.links.includes(x)) &&
    start.links.every((x) => end.links.includes(x))
  )
    return [start, end, to];
  start.d = 0;
  while (nodes.length) {
    nodes.sort((a, b) => b.d - a.d);
    let n = nodes.pop();
    if (n === end || !isFinite(n.d)) break;
    for (let b of n.links) {
      let d = n.d + dist(n, b);
      if (d < b.d) {
        b.d = d;
        b.prev = n;
      }
    }
  }
  let chain = [to];
  for (let n = end; n; n = n.prev) chain.unshift(n);
  if (!end.prev || dist(from, to) < 10) return [to];
  if (end.d + dist(from, start) + dist(end, to) > dist(from, to) * 8.0)
    return [to];
  return chain;
}
function updateRadar(goal, dt, moving, fast) {
  if (p.mode === "foot")
    stamina = clamp(stamina + dt * (moving && fast ? -6 : 8), 0, 100);
  if (time - lastDraw < 0.055 && time >= lastDraw) return;
  lastDraw = time;
  let range = p.mode === "foot" ? 38 : 57,
    scale = 132 / range,
    x = p.x,
    z = p.z;
  let key = [
    Math.round(x / 4),
    Math.round(z / 4),
    goal?.x,
    goal?.z,
    p.mode,
  ].join(":");
  if (lastRoute !== key) {
    lastRoute = key;
    course = goal ? pathTo(p, goal) : [];
  }
  let a = ink;
  a.resetTransform();
  a.clearRect(0, 0, 320, 320);
  a.translate(160, 160);
  function ring(radius, color, start, end, w) {
    a.strokeStyle = color;
    a.lineWidth = w;
    a.beginPath();
    a.arc(0, 0, radius, start, end);
    a.stroke();
  }
  a.fillStyle = "#110f0b";
  a.beginPath();
  a.arc(0, 0, 160, 0, 7);
  a.fill();
  ring(151, "#745d42", 0, PI * 2, 9);
  ring(151, "#ea5741", PI * 0.54, PI * (0.54 + (0.92 * p.hp) / 100), 8);
  ring(
    151,
    "#efd89d",
    -PI * 0.46,
    PI * (-0.46 + (0.92 * (p.mode === "horse" ? p.energy : stamina)) / 100),
    8,
  );
  ring(141, "#ddc591", 0, PI * 2, 2);
  a.save();
  a.beginPath();
  a.arc(0, 0, 138, 0, 7);
  a.clip();
  a.save();
  a.rotate(-yaw);
  a.scale(scale, scale);
  a.translate(-x, -z);
  let tx = Math.round(x / 50) * 50,
    tz = Math.round(z / 50) * 50;
  if (!miniTile || miniTile.x !== tx || miniTile.z !== tz) {
    let c = document.createElement("canvas");
    c.width = c.height = 200;
    let b = c.getContext("2d");
    for (let i = 0; i < 200; i += 2)
      for (let k = 0; k < 200; k += 2) {
        let h = height(tx + i - 100, tz + k - 100);
        b.fillStyle =
          h < 0
            ? abs(h) < 1.1 ? "#5a7477" : "#3e575a"
            : h < 0.65
              ? "#5e4327"
              : "hsl(38 38% " + clamp(79 - h * 0.62 + ((i * 7 + k * 11) % 4) - 1.5, 38, 82) + "%)";
        b.fillRect(i, k, 2, 2);
        if (h > 3 && (h % 4) < 0.28) {
          b.fillStyle = "rgba(56,36,18,0.28)";
          b.fillRect(i, k, 2, 2);
        }
      }
    miniTile = { x: tx, z: tz, c };
  }
  a.drawImage(miniTile.c, tx - 100, tz - 100);
  if (!chart) terrainChartStep(24);
  if (chart) a.drawImage(chart, -110, -85, 250, 170);
  for (let [u, v, w, h] of lanes) {
    a.beginPath();
    a.moveTo(u, v);
    a.lineTo(w, h);
    a.lineWidth = 2.0;
    a.strokeStyle = "#2b190c";
    a.stroke();
    a.lineWidth = 1.05;
    a.strokeStyle = "#eedaa8";
    a.stroke();
  }
  for (let b of obstacles) {
    if (b.r < 2 || dist(b, p) > range) continue;
    a.fillStyle = "#645039aa";
    a.fillRect(
      b.x - (b.rx || b.r),
      b.z - (b.rz || b.r),
      2 * (b.rx || b.r),
      2 * (b.rz || b.r),
    );
  }
  for (let b of roadsides)
    if (b.r > 2) {
      a.fillStyle = "#705238";
      a.fillRect(b.x - 3, b.z - 3, 6, 6);
    }
  if (p.vault) {
    a.fillStyle = "#a58b5f";
    a.fillRect(302, -228, 16, 16);
  }
  a.beginPath();
  a.moveTo(x, z);
  for (let n of course) a.lineTo(n.x, n.z);
  a.lineJoin = "round";
  a.strokeStyle = "#220a07";
  a.lineWidth = 6 / scale;
  a.stroke();
  a.strokeStyle = pin ? "#c8231d" : "#e3a62e";
  a.lineWidth = 3 / scale;
  a.stroke();
  a.restore();
  function dot(o, color, r, edge = false, diamond = false) {
    if (!o) return;
    let dx = o.x - x,
      dz = o.z - z,
      len = hypot(dx, dz),
      s = min(scale, 117 / max(0.01, len));
    if (len > range && !edge) return;
    a.save();
    a.translate(
      s * (dx * cos(yaw) + dz * sin(yaw)),
      s * (-dx * sin(yaw) + dz * cos(yaw)),
    );
    a.beginPath();
    if (diamond) {
      a.rotate(PI / 4);
      a.rect(-r, -r, 2 * r, 2 * r);
    } else a.arc(0, 0, r, 0, 7);
    a.fillStyle = color;
    a.fill();
    a.lineWidth = 2.4;
    a.strokeStyle = "#281e17";
    a.stroke();
    a.restore();
  }
  for (let t of residents) dot(t, "#fff7cf", 4);
  for (let t of actors) dot(t.position, "#fff7cf", 4);
  for (let t of foes) if (t.o.visible) dot(t, "#d83b30", 5);
  for (let pr of predators) if (pr.hp > 0) dot(pr, "#ff2b20", 5.5);
  for (let id of p.visited) dot(camps[id], "#326461", 5, false, true);
  dot(p.horse, "#bb8d5a", 5);
  dot(p.boat, "#a5e8ee", 5);
  dot(goalNow(), "#ffde52", 8, true, true);
  dot(pin, "#ff633b", 7, true, true);
  a.font = "bold 20px Georgia";
  a.textAlign = "center";
  a.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    let u = (i * PI) / 2 - yaw;
    a.strokeStyle = "#33281a";
    a.fillStyle = "#fff6d6";
    a.strokeText("NESW"[i], 126 * sin(u), -126 * cos(u) + 6);
    a.fillText("NESW"[i], 126 * sin(u), -126 * cos(u) + 6);
  }
  a.beginPath();
  a.moveTo(0, -16);
  a.lineTo(11, 12);
  a.lineTo(0, 7);
  a.lineTo(-11, 12);
  a.closePath();
  a.strokeStyle = "#201913";
  a.stroke();
  a.fillStyle = "#fff";
  a.fill();
  a.restore();
  $("coords").textContent = "X " + x.toFixed(1) + "   Z " + z.toFixed(1);
}

import {atlasUI,terrain,initAtlasTerrain,crest,compass} from "./systems/atlas.js";
function atlas() {
  panel(
    "Atlas of Bharat",
    atlasUI(),
    null,
  );
  $("veil").className = "atlas";
  document.querySelector("article > h2").remove();
  const current = storyEngine.getActiveHudMission();
  const mission = goalNow();
  let c = $("atlas"),
    a = c.getContext("2d");
  chart ??= terrainChart();
  let x = p.x,
    z = p.z,
    k = .2125,
    down;
  x=400;z=0;
  const pages=[atlas,()=>storyEngine.openJournal("missions"),inventory,character,()=>storyEngine.openJournal("discoveries")];
  const tabs=$("mapTabs").children;
  pages.forEach((fn,i)=>tabs[i+1].onclick=fn);
  tabs[0].onclick=pages[4];tabs[6].onclick=pages[1];
  $("exitMap").onclick=close;
  $("removePin").onclick=()=>{pin=null;lastRoute="";save();draw()};
  $("centerMap").onclick=()=>{x=p.x;z=p.z;k=6;draw()};
  $("atlasLegend").open=innerWidth>700 && innerHeight>500;
  function draw() {
    const w = clamp(Math.round(850*c.clientWidth / Math.max(1,c.clientHeight)), 320, 3300);
    if (c.width !== w) c.width = w;
    x = w/k >= 4800 ? 400 : clamp(x, -2000 + w/2/k, 2800 - w/2/k);
    z = k < .2125 ? 0 : clamp(z, -2000 + 425 / k, 2000 - 425 / k);
    a.setTransform(k, 0, 0, k, w/2 - x * k, 425 - z * k);
    a.fillStyle="#052531";
    a.fillRect(-16000,-16000,32000,32000);
    if(terrain.naturalWidth){
      // Register the illustration to the coast and island centres in world metres.
      const left=-2640, width=6200;
      a.drawImage(terrain,left,-2000,width,4000);
      for(const edge of [left,left+width]){
        a.save();a.translate(2*edge,0);a.scale(-1,1);
        a.drawImage(terrain,left,-2000,width,4000);a.restore();
      }
    }else{
      country??=worldChart();
      a.drawImage(country,-2000,-2000,4800,4000);
    }
    if(k>.9){
      a.save();a.globalAlpha=clamp((k-.9)/1.4,0,1);
      a.drawImage(chart,-110,-85,250,170);a.restore();
    }
    a.save();a.resetTransform();
    const mv=a.createRadialGradient(w/2,425,210,w/2,425,hypot(w/2,425));
    mv.addColorStop(0,"#00000000");mv.addColorStop(1,"#020c0f8a");
    a.fillStyle=mv;a.fillRect(0,0,w,850);
    a.restore();
    function label(s, u, v, size = 18, color = "#24150a", tracked = false, halo = "#f3e2b7d9") {
      a.textAlign = "center";
      a.font = (tracked ? "italic bold " : "bold ") + size / k + "px Georgia";
      a.lineWidth = (tracked ? 3.2 : 4.2) / k;
      a.strokeStyle = halo;
      if (tracked) {
        const up = s.toUpperCase();
        const gap = (size * 0.28) / k;
        const widths = [...up].map((ch) => a.measureText(ch).width);
        const total = widths.reduce((m, n) => m + n, 0) + gap * (up.length - 1);
        let cx = u - total / 2;
        for (let idx = 0; idx < up.length; idx++) {
          const ch = up[idx];
          const cw = widths[idx];
          if (ch !== " ") {
            a.strokeText(ch, cx + cw / 2, v);
            a.fillStyle = color;
            a.fillText(ch, cx + cw / 2, v);
          }
          cx += cw + gap;
        }
      } else {
        a.strokeText(s, u, v);
        a.fillStyle = color;
        a.fillText(s, u, v);
      }
    }
    // Render the route graph in world coordinates.
    a.save();
    for (let [u, v, w, h2] of lanes) {
      const isSea = seaLanes.some(
        (sl) => sl[0] === u && sl[1] === v && sl[2] === w && sl[3] === h2,
      );
      if(k<.65 && hypot(u-w,v-h2)<100)continue;
      a.beginPath();
      a.moveTo(u, v);
      a.lineTo(w, h2);
      a.setLineDash(isSea ? [9 / k, 8 / k] : []);
      a.strokeStyle = isSea ? "rgba(214,234,236,0.68)" : "#2c180b";
      a.lineWidth = (isSea ? 2.0 : 4.4) / k;
      a.stroke();
      if (!isSea) {
        a.strokeStyle = "#d1a16a";
        a.lineWidth = 2.0 / k;
        a.stroke();
      }
    }
    a.setLineDash([]);
    const routeGoal = pin || mission;
    $("mapKind").textContent = pin ? "Custom waypoint" : mission ? "Active route" : "Field journal";
    $("mapName").textContent = pin ? pin.name || "Marked point" : mission?.label || mission?.name || current.title;
    $("mapTask").textContent = pin ? "Tracking your pin. Select Track mission to return to the story." : current.obj;
    $("mapDistance").textContent = "";
    if (routeGoal) {
      const pts = pathTo(p,routeGoal);
      let previous = p, meters = 0;
      a.beginPath(); a.moveTo(p.x,p.z);
      for (const q of pts) {
        a.lineTo(q.x,q.z);
        meters += dist(previous,q); previous = q;
      }
      a.lineJoin = a.lineCap = "round";
      a.lineWidth = 8/k; a.strokeStyle = "#2c160c"; a.stroke();
      a.shadowColor="#ff8200";a.shadowBlur=8;a.lineWidth=4/k; a.strokeStyle="#ffc43e"; a.stroke();
      $("mapDistance").textContent = (meters > 999 ? (meters/1000).toFixed(2)+" km" : Math.round(meters)+" m")+"  ·  Estimated route";
    }
    a.restore();
    const used = [[0,0,176,187],[w-75,505,w,690],[0,0,w,52],[w-420,788,w,850],[0,770,234,850]];
    for(const id of ["atlasLegend","routeBox"]){
      const r=$(id).getBoundingClientRect(),f=850/c.clientHeight;
      used.push([r.left*f,r.top*f,r.right*f,r.bottom*f]);
    }
    function reserve(u,v,dx,dy){
      const X=w/2+(u-x)*k,Y=425+(v-z)*k;
      if (X+dx<0 || X-dx>w || Y+dy<0 || Y-dy>850) return;
      used.push([X-dx,Y-dy,X+dx,Y+dy]);
    }
    function place(name,u,v,size=19,ink="#311909",paper="#f7e7b8",gap=20,loc=null){
      a.save();a.resetTransform();a.font="bold "+size+"px Georgia";
      const half=a.measureText(name).width/2+6;
      const X=w/2+(u-x)*k, Y=425+(v-z)*k;
      for(const dy of [-gap,gap,-gap-22,gap+22,-gap-45,gap+45]){
        const badge=loc && dy<0 && k<1;
        const extra=badge?25:0;
        const t=Y+dy-size*.55, b=Y+dy+size*.55;
        if (X-half<20 || X+half>w-20 || t-extra<20 || b>828 ||
          used.some(([l,top,r,bot])=>X-half<r && X+half>l && t-extra<bot && b>top)) continue;
        used.push([X-half,t-extra,X+half,b]);
        if(badge)crest(a,loc,X,t-10);
        a.strokeStyle="#9f7436";a.lineWidth=1.3;
        a.fillStyle=paper; a.beginPath();a.roundRect(X-half,t,2*half,b-t,3);a.fill();a.stroke();
        a.fillStyle=ink; a.textAlign="center";a.fillText(name,X,Y+dy+size*.34);break;
      }
      a.restore();
    }
    reserve(p.x,p.z,17,18);
    if (mission) reserve(mission.x,mission.z,15,15);
    if (pin) reserve(pin.x,pin.z,15,15);
    if (mission) place(mission.npc || mission.label || mission.name || "Mission", mission.x,mission.z,22,"#ffdc78","#241909f5",33);
    if (pin) place(pin.name || "Waypoint",pin.x,pin.z,20,"#ffddd0","#702e21",31);
    const points = [];
    for(const loc of camps.slice(8)){
      if (k<.72 && loc.id<33 && ![8,9,10,11,13,14,15,17,18,19,20,26,27,28,30].includes(loc.id)) continue;
      points.push([loc,p.visited.includes(loc.id)?"◆":"◇","#184937"]);
    }
    if(k>1.65){
      for(const loc of waysides.temples)points.push([loc,"✦","#70471b"]);
      for(const loc of sites) points.push([loc,"✦","#16544a"]);
      for(const [u,v,name] of [[-29,homeZ(),"Veer’s home"],[93,0,"Royal temple"],[36.8,-17,"Falls"],[37,0,"King’s Bridge"],[-69,0,"Tide Isle"],[-23,0,"Port market"],[37,48,"South crossing"]])
        points.push([{x:u,z:v,name},"✦","#70471b"]);
    }
    for(const [loc,symbol,color] of points){
      if (mission && hypot(loc.x-mission.x,loc.z-mission.z)*k<23) continue;
      if(k<.5 && loc.id===39)continue;
      label(symbol,loc.x,loc.z+6/k,23,"#ffe3a4",false,"#221607");
      reserve(loc.x,loc.z,10,11);
    }
    for(const [loc] of points) {
      if (mission && hypot(loc.x-mission.x,loc.z-mission.z)*k<23) continue;
      if (pin && pin.x===loc.x && pin.z===loc.z) continue;
      if(k<.5 && loc.id===39)continue;
      place(loc.name,loc.x,loc.z,k<1?15:19,"#241500","#fae9bfef",25,loc);
    }
    if(k<1){
      label("ARABIAN SEA",-1220,-636,18,"#c3dfde",true,"#102c30aa");
    } else if(k<8) {
      label("Arabian Sea",-82,35,20,"#d9f4ef",true,"#143235bb");
      place("MALABAR",-24,-33,20,"#3b2815","#fef1d582");
      place("SAHYADRI",9,32,20,"#3b2815","#fef1d582");
      place("VIJAYANAGARA",92,-32,20,"#3b2815","#fef1d582");
    }
    for (let [i, t] of [p.horse, p.boat].entries()) {
      if(k<1)continue;
      label("●", t.x, t.z, 24, "#186893");
      if (k >= 7) place(i ? "Boat" : "Horse", t.x, t.z);
    }
    if (expansion && k >= 2.4) {
      const mk = expansion.getMapMarkers();
      for (const b of mk.boats) label("⚓", b.x, b.z, 19, "#0c5e7d");
      for (const f of mk.fish) if (k >= 1.2) label("≈", f.x, f.z + 5 / k, 15, "#197e99");
      for (const cs of mk.campsites) if (k >= 1.2) label("▲", cs.x, cs.z, 14, "#d97706");
      for (const ch of mk.chests) if (k >= 1.5) label("▪", ch.x, ch.z, 16, "#b45309");
      for (const en of mk.enemies) label("●", en.x, en.z, 18, en.isGuard ? "#1d4ed8" : "#dc2626");
      for (const ob of mk.objects) label("◎", ob.x, ob.z, 22, "#eab308");
    }
    if (mission) {
      const nearby=Math.hypot(mission.x-p.x,mission.z-p.z)*k<24;
      a.save();
      a.shadowColor="#ff9700";a.shadowBlur=12;
      label("◆",mission.x,mission.z+(nearby?14:10)/k,nearby?54:37,"#ffd259",false,"#42200b");
      a.restore();
    }
    if (pin) label("✕", pin.x, pin.z + 9 / k, 31, "#ab2412");
    a.save();
    a.translate(p.x, p.z);
    a.rotate(yaw);
    label("▲", 0, 8 / k, 27, "#14345b",false,"#fff4cf");
    a.restore();
    a.resetTransform();
    compass(a);
    const units=[1,2,5,10,20,50,100,200,500,1000].find(d=>d*k>=120)||1000;
    const length=units*k;
    a.fillStyle="#090b09ed";a.strokeStyle="#c19758";a.lineWidth=1;
    a.beginPath();a.roundRect(16,783,length+46,47,5);a.fill();a.stroke();
    a.fillStyle="#ffe4ac";a.font="bold 14px Georgia";a.textAlign="center";
    a.fillRect(39,815,length,2);
    for(const f of [0,.5,1]){
      a.fillRect(39+length*f,811,2,9);
      a.fillText(f===0?"0":units*f>=1000?units*f/1000+" km":units*f+" m",39+length*f,806);
    }
  }
  const fitWorld = () => Math.min(c.width/4800,850/4000);
  function zoom(m, dx=0,dy=0) {
    const before = k;
    k = clamp(k*m,fitWorld(),28);
    x += dx*(1/before-1/k); z += dy*(1/before-1/k);
    draw();
  }
  c.onwheel = e => {
    e.preventDefault();
    e.stopPropagation();
    if(!e.deltaY)return;
    const delta=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?800:1);
    zoom(Math.pow(1.22,-clamp(delta/100,-1,1)),(e.offsetX/c.clientWidth-.5)*c.width,(e.offsetY/c.clientHeight-.5)*850);
  };
  c.oncontextmenu=e=>{e.preventDefault();$("removePin").click()};
  c.onpointercancel = () => down = null;
  c.onpointerdown = (e) => {
    if(e.button!==0)return;
    down = [e.clientX, e.clientY, x, z];
    c.setPointerCapture(e.pointerId);
  };
  c.onpointermove = (e) => {
    if (!down) return;
    let f = c.width / c.clientWidth / k;
    x = down[2] - (e.clientX - down[0]) * f;
    z = down[3] - (e.clientY - down[1]) * f;
    draw();
  };
  c.onpointerup = (e) => {
    if (down && hypot(e.clientX - down[0], e.clientY - down[1]) < 5) {
      let wx = clamp(
        x + ((e.offsetX / c.clientWidth - 0.5) * c.width) / k,
        -1998,
        2798,
      );
      let wz = clamp(
        z + ((e.offsetY / c.clientHeight - 0.5) * 850) / k,
        -1998,
        1998,
      );
      const snapCamp = camps.reduce((nearest, cm) => {
        const d = hypot(cm.x-wx,cm.z-wz);
        if (d*k>16 || (nearest && d>=hypot(nearest.x-wx,nearest.z-wz))) return nearest;
        return cm;
      }, null);
      pin = snapCamp
        ? { x: snapCamp.x, z: snapCamp.z, name: snapCamp.name }
        : { x: wx, z: wz };
      lastRoute = "";
      save();
    }
    down = null;
    draw();
  };
  for (let [s, f] of [
    [
      "World",
      () => {
        k = fitWorld();
        x = 400; z = 0;
        draw();
      },
    ],
    ["Travel", travel],
    ["Show route", () => {
      const dest = pin || mission || p;
      x = (p.x+dest.x)/2; z = (p.z+dest.z)/2;
      k = clamp(Math.min(c.width/(abs(p.x-dest.x)+16), 760/(abs(p.z-dest.z)+14))*.76,fitWorld(),19);
      draw();
    }],
    ["−", () => zoom(0.75)],
    ["+", () => zoom(1.4)],
    [
      "Locate me",
      () => {
        x = p.x;
        z = p.z;
        k = 13;
        draw();
      },
    ],
    [
      "Track mission",
      () => {
        pin = null;
        save();
        close();
      },
    ],
    ["Villages", () => directory(atlas)],
    ["Return", close],
  ])
    button(s, f, "−+".includes(s) ? $("zoomKeys") : $("mapbar"));
  if(!terrain.naturalWidth)terrain.addEventListener("load",()=>{if(c.isConnected)draw()},{once:true});
  if(innerWidth/innerHeight<1.4)k=Math.min(.2125,850*c.clientWidth/c.clientHeight/4800);
  draw();
  const watch = new ResizeObserver(() => {
    if (c.isConnected && !$("veil").hidden) draw();
    else watch.disconnect();
  });
  watch.observe(c);
}
function progress() {
  panel(
    "Progress",
    "<p>Story missions · " + p.story.completedMissions.length + " / " + storyEngine.MISSIONS.length + "<br>Chart fragments · " +
      p.story.fragments.length +
      " / 3<br>Relics · " +
      p.loot.length +
      " / 3<br>Places found · " +
      p.found.length +
      " / 6<br>Travel destinations · " +
      p.visited.length +
      " / " + camps.length +
      "<br>Side quests · " +
      Object.values(p.missions || {}).filter((v) => v === 2).length +
      " / 10<br>Treasure chests · " +
      (p.chests?.length || 0) +
      " / 5<br>Villagers rescued · " +
      (p.rescued || 0) +
      " · Fish caught · " +
      (p.fishCaught || 0) +
      "<br>Active bounty · " +
      (p.bounty || 0) +
      "<br>Ivory Fort archive · " +
      (p.cipher ? "Solved" : "Unopened") +
      "<br>Silver · " +
      p.silver +
      "</p><p>" +
      jobs
        .map(
          (t, i) => t + " · " + ["Available", "Active", "Complete"][p.jobs[i]],
        )
        .join("<br>") +
      "</p>",
    pause,
  );
  if (!p.cipher)
    button("Track Ivory Fort", () => {
      pin = camps[8];
      save();
      close();
    });
  if (p.saddle)
    document
      .querySelector("article")
      .insertAdjacentHTML(
        "beforeend",
        "<p>Trail saddle equipped · Quicker acceleration and braking</p>",
      );
  else if (p.silver >= 30)
    button("Trail saddle · Faster starts and stops · 30 silver", () => {
      p.saddle = true;
      p.silver -= 30;
      save();
      progress();
    });
}
function story() {
  panel(
    "The sea without gates",
    "<p>A royal order has cut the hill villages off from the coast. Recover the chart that lets their pilots sail without a royal escort.</p><p>" +
      places
        .map((a, i) => (p.step >= i * 2 + 2 ? "✓ " : "") + a[2] + " · " + a[11])
        .join("<br>") +
      "</p><p>" +
      objective() +
      "</p>",
    null,
  );
  button("Track story", () => {
    pin = null;
    close();
  });
  button("Back", pause);
}
let residents = [],
  honorUntil = 0,
  night = 0,
  rainfall = 0,
  cloud = 0,
  weather = "Clear",
  dawn = 0;
function rank() {
  return p.honor < -60
    ? "Distrusted"
    : p.honor < -20
      ? "Dishonorable"
      : p.honor <= 20
        ? "Neutral"
        : p.honor <= 60
          ? "Respected"
          : "Honorable";
}
function honor(amount, name) {
  p.honor = clamp(p.honor + amount, -100, 100);
  let town = p.x < 0 ? "Malabar" : p.x < 54 ? "Sahyadri" : "Vijayanagara";
  p.repute[town] = clamp((p.repute[town] || 0) + amount, -100, 100);
  p.bonds[name] = (p.bonds[name] || 0) + amount;
  honorUntil = time + 4;
  $("standing").innerHTML =
    "<div>" +
    name +
    " · " +
    (amount > 0 ? "+" : "") +
    amount +
    " · " +
    rank() +
    '</div><meter value="' +
    p.honor +
    '" min="-100" max="100"></meter>';
  $("standing").hidden = false;
  save();
}
function character() {
  panel(
    "Character",
    "<p>Honor " +
      p.honor +
      " · " +
      rank() +
      "<br>Vitality " +
      p.hp +
      " · Silver " +
      p.silver +
      "<br>Unlimited gallop · " +
      (p.saddle ? "Trail" : "Standard") +
      " saddle</p><p>" +
      Object.entries({ ...p.bonds, ...p.repute })
        .map(([n, v]) => n + " " + v)
        .join(" · ") +
      "</p>",
    null,
  );
  for (let [name, c] of [
    ["Vermilion", 0xbc3211],
    ["Indigo", 0x143566],
    ["Saffron", 0xd17e16],
  ])
    button(name + " riding cloth", () => {
      p.tint = c;
      save();
      close();
    });
  button("Back", pause);
}
function slots() {
  panel("Travel records", "<p>Manual saves stay in this browser.</p>", null);
  for (let i = 1; i <= 3; i++) {
    let k = "monsoonSlot" + i,
      data = JSON.parse(localStorage[k] || "null");
    let put = () => {
      save();
      localStorage[k] = localStorage[saveKey];
      slots();
    };
    button("Save in slot " + i, () => {
      if (!data) return put();
      panel("Replace slot " + i + "?", "", null);
      button("Replace", put);
      button("Cancel", slots);
    });
    if (data)
      button(
        "Load " +
          i +
          " · " +
          (data.story ? data.story.completedMissions.length + "/18 missions" : Math.floor(data.step / 2) + "/3 pages") + " · " +
          data.honor +
          " honor",
        () => {
          saveKey = data.story?.mode === "freeroam" ? "trail1_freeroam" : data.story?.mode === "demo" ? "trail1_demo" : "trail1";
          localStorage[saveKey] = localStorage[k];
          start(true);
        },
      );
  }
  button("Back", pause);
}
import {makeHerdAnimal} from "./systems/herds.js";
import {planWaysides,buildWaysides} from "./systems/waysides.js";
let waysides,updateWaysides,createRoadAnimal;
const wildlife = [], herds=[];
const roadsideAnimals=[];
function populateTrails(){
  for(const kind of ["deer","deer","deer","elephant","peacock","monkey","butterfly","butterfly"]){
    const grazes=kind==="deer"||kind==="elephant";
    const members=[];
    for(let j=0;j<(kind==="peacock"?1:2);j++){
      const i=roadsideAnimals.length*3+j;
      if(grazes)addGrazer(kind==="elephant",380+j*3,14,i);
      else createRoadAnimal(kind,380,14,i);
      const a=(grazes?herds:wildlife).at(-1);
      a.parked=true;a.o.visible=false;
      members.push(a);
    }
    roadsideAnimals.push({members,grazes,site:null});
  }
}
let habitatX=Infinity,habitatZ=Infinity;
function updateHabitats(){
  if(hypot(p.x-habitatX,p.z-habitatZ)<5)return;
  habitatX=p.x;habitatZ=p.z;
  for(const [i,pool] of roadsideAnimals.entries()){
    if(pool.site && dist(p,pool.site)<85)continue;
    const site=waysides.habitats.find(a=>a.kind===i && abs(a.x-p.x)<80 && dist(p,a)<80);
    pool.site=site;
    for(const [j,a] of pool.members.entries()){
      a.parked=true;a.o.visible=false;
      if(!site)continue;
      const x=site.x+site.dx*j*3,z=site.z+site.dz*j*3;
      if(blocked(x,z,a.radius||.4)||floor(x,z)<.45)continue;
      a.parked=false;a.x=x;a.z=z;
      if(pool.grazes)Object.assign(a,{hx:x,hz:z,pace:0,avoid:0});
      a.o.position.set(x,floor(x,z),z);
    }
  }
}
function addGrazer(big,x,z,i) {
  const o=group(), radius=big?.84:.27;
  for(let n=1;n<=72 && (blocked(x,z,radius)||floor(x,z)<.2);n++){
    x+=sin(n*2.4)*Math.sqrt(n)*.9;
    z+=cos(n*2.4)*Math.sqrt(n)*.9;
  }
  makeHerdAnimal(o,big,i);
  o.visible=false;
  o.rotation.y=i*2.2;
  o.position.set(x,floor(x,z),z);
  herds.push({big,x,z,hx:x,hz:z,o,radius,i,pace:0,avoid:0});
  if(big)contact(o,2.8,4.4);
  else deer.push(o);
}
function herdClear(x,z,r,ignore){
  for(const other of herds){
    if(other===ignore || !other.o.visible)continue;
    const dx=x-other.x,dz=z-other.z;
    if(abs(dx)>3 || abs(dz)>3) continue;
    const radius=r+other.radius;
    if(dx*dx+dz*dz<radius*radius)return false;
  }
  return true;
}
function herdTick(dt){
  for(const a of herds){
    if(a.parked)continue;
    const {o,big,i,hx,hz,radius}=a, d=dist(p,a);
    o.visible=!p.vault && d<76;
    if(!o.visible)continue;
    const t=time*.23+i*2.15, flee=d<(big?4:8);
    const dx=flee?a.x-p.x:hx+sin(t)*4-a.x;
    const dz=flee?a.z-p.z:hz+cos(t*.87)*4-a.z;
    const angle=time<a.avoid?a.escape:atan2(dx,dz);
    const diff=atan2(sin(angle-o.rotation.y),cos(angle-o.rotation.y));
    const turn=dt*(big?1:4.7);
    o.rotation.y+=clamp(diff,-turn,turn);
    const vx=sin(o.rotation.y),vz=cos(o.rotation.y);
    const target=abs(diff)>1.2?0:flee?(big?1.7:5.4):min(hypot(dx,dz),big?.82:1.25);
    a.pace=T.MathUtils.damp(a.pace,target,big?2:6,dt);
    const dxStep=vx*a.pace*dt,dzStep=vz*a.pace*dt;
    if((d<radius+1.2 && dxStep*(a.x-p.x)+dzStep*(a.z-p.z)<0) ||
       !herdClear(a.x+dxStep,a.z+dzStep,radius,a) ||
       !animalStep(a,dxStep,dzStep,radius)){
      a.pace=0;
      if(time>=a.avoid){a.avoid=time+(big?2.8:1);a.escape=o.rotation.y+1.85;}
    }
    o.position.set(a.x,floor(a.x,a.z),a.z);
    const r=big?.98:.37;
    const slope=Math.atan2(floor(a.x+vx*r,a.z+vz*r)-floor(a.x-vx*r,a.z-vz*r),2*r);
    o.walk(a.pace*dt,a.pace,time,clamp(slope,-.38,.38));
  }
}
function animals() {
  function create(kind, x, z, i) {
    if(kind==="elephant")return addGrazer(true,x,z,i);
    const o=group(), limbs=[], wing=[], blue=0x145080, plume=0x126555;
    let tail;
    if (kind === "monkey") {
      ball(o, brown, 0, 0.52, 0, 0.275, 0.433, 0.57);
      ball(o, 0x775239, 0, 0.85, 0.187, 0.348, 0.339, 0.31);
      ball(o, skin, 0, 0.816, 0.309, 0.231, 0.182, 0.16);
      tail = tube(o, brown, 0.024, [
        [0, 0.5, -0.18],
        [0, 0.81, -0.61],
        [0, 1.15, -0.78],
        [0, 1.28, -0.54],
      ]);
      for (let s of [-1, 1]) {
        ball(o, hair, s * 0.064, 0.879, 0.332, 0.043, 0.045, 0.04);
        ball(o, skin, s * 0.16, 0.85, 0.19, 0.077, 0.13, 0.073);
        for (let t of [-1, 1]) {
          let l = group(o, s * 0.115, 0.55, t * 0.19);
          limbs.push(l);
          tube(l, brown, 0.05, [
            [0, 0, 0],
            [0, -0.24, -0.08 * t],
            [0, -0.5, 0],
            [0, -0.518, 0.112],
          ]);
        }
      }
    }
    if (kind === "peacock") {
      ball(o, plume, 0, 0.45, 0, 0.285, 0.31, 0.59);
      tube(o, blue, 0.072, [
        [0, 0.46, 0.15],
        [0, 0.72, 0.22],
        [0, 0.93, 0.22],
      ]);
      ball(o, blue, 0, 0.91, 0.229, 0.18, 0.162, 0.222);
      ball(o, gold, 0, 0.9, 0.36, 0.068, 0.057, 0.145);
      tail = group(o, 0, 0.44, -0.18);
      for (let n = -8; n <= 8; n++) {
        let f = group(tail);
        f.rotation.z = n * 0.148;
        ball(f, plume, 0, 0.65, 0, 0.186, 1.3, 0.044);
        ball(f, gold, 0, 1.17, 0.02, 0.134, 0.185, 0.028);
        ball(f, blue, 0, 1.18, 0.04, 0.092, 0.13, 0.02);
      }
      for (let s of [-1, 1]) {
        let l = group(o, s * 0.061, 0.4, 0);
        pole(l, brown, 0, -0.21, 0, 0.025, 0.39, 0.028);
        limbs.push(l);
      }
    }
    if (kind === "butterfly") {
      for (let s of [-1, 1]) {
        let w = group(o);
        wing.push(w);
        ball(
          w,
          i % 2 ? 0xffbe33 : 0x439de0,
          s * 0.073,
          0,
          0,
          0.165,
          0.018,
          0.147,
        );
      }
    }
    if (kind === "fish") {
      ball(o, 0xd69b48, 0, 0, 0, 0.134, 0.17, 0.47);
      tail = ball(o, 0xcf6726, 0, 0, -0.24, 0.066, 0.215, 0.156);
    }
    wildlife.push({ o, kind, x, z, i, limbs, tail, wing });
  }
  createRoadAnimal=create;
  for(const t of settlements){
    create("peacock",t.x+16,t.z-5,1);
    create("monkey",t.x-20,t.z+5,2);
    create("butterfly",t.x+7,t.z+4,3);
  }
  for(const [x,z] of [[405,14],[600,-14],[1600,-313],[1970,13],[2180,355],[2466,-160],[1510,244],[1689,-120]]){
    create("elephant",x,z,0);
    create("elephant",x+5,z+5,1);
    create("peacock",x-7,z-4,2);
  }
  for (let i = 0; i < 3; i++) {
    create("elephant", 8 + i * 6, 32, i);
    create("peacock", 67 + i * 5, -14, i);
    create("monkey", -11 + i * 3, -9, i);
  }
  for (let i = 0; i < 15; i++) {
    create("butterfly", i * 5 - 31, 3 * sin(i), i);
    create("fish", -48 - 3 * sin(i), 6 * cos(i), i);
  }
}
function spawnPredators() {
  function makeCat(kind, x, z, i) {
    const o = animalRig(kind);
    contact(o, 1.35, 2.05);
    o.rotation.order="YXZ";
    predators.push({
      o,
      kind,
      x,
      z,
      hx: x,
      hz: z,
      hp: 3,

      i,
      isPred: true, pace:0, kx:0, kz:0,
      alert: false,
      stun: 0,
      strike: 0,
      roarAt: 0,
      respawn: 0,
    });
  }
  // 4 Bengal Tigers (Sahyadri forest, Banyan grove, Falls ridge, Copper village trail)
  [
    [-6, -34],
    [-34, -46],
    [14, -22],
    [118, 12],
  ].forEach(([x, z], i) => makeCat("tiger", x, z, i));
  // 3 Asiatic Lions (Vijayanagara savannah, Sun watch plateau, South gate plains)
  [
    [104, -30],
    [92, 42],
    [142, -8],
  ].forEach(([x, z], i) => makeCat("lion", x, z, i + 4));
}
function resetCat(c) {
  Object.assign(c,{hp:3,x:c.hx,z:c.hz,alert:false,pace:0,windup:0,stun:0,strike:0,kx:0,kz:0,roarAt:0});
  c.o.rotation.set(0,0,0,"YXZ");
  c.o.visible=false;
}
function animalStep(c,dx,dz,r) {
  const x=c.x+dx,z=c.z+dz,h=floor(x,z);
  if(h<.12 || abs(h-floor(c.x,c.z))>.26 || blocked(x,z,r)) return false;
  c.x=x; c.z=z;
  return true;
}
function predatorsTick(dt) {
  for (const c of predators) {
    const {o,kind}=c, tiger=kind==="tiger";
    if(c.hp<=0 && time>c.respawn && hypot(p.x-c.hx,p.z-c.hz)>35) resetCat(c);
    const d=dist(c,p);
    o.visible=!p.vault && d<78 && (c.hp>0 || time-c.fallStart<16);
    if(!o.visible) { c.windup=0; continue; }
    if(abs(c.kx)+abs(c.kz)>.01){
      const decay=Math.exp(-6*dt);
      animalStep(c,c.kx*(1-decay)/6,c.kz*(1-decay)/6,.5);
      c.kx*=decay; c.kz*=decay;
    }
    if(c.hp<=0){
      const t=clamp((time-c.fallStart)/.85,0,1);
      const fall=t*t*(3-2*t);
      o.rotation.x=0;
      o.rotation.z=(c.i%2?1:-1)*fall*1.51;
      o.position.set(c.x,floor(c.x,c.z)+.29*fall,c.z);
      if(t<1) o.animate("idle",3,dt);
      continue;
    }
    const hunt=d<20 && !cut && p.mode!=="boat";
    if(hunt && !c.alert && time>c.roarAt){
      c.roarAt=time+12;
      roarSfx(!tiger);
      say((tiger?"Bengal tiger":"Asiatic lion")+" nearby · G to dodge");
    }
    c.alert=hunt;
    const t=time*.28+c.i*1.9;
    const dx=(hunt?p.x:c.hx+sin(t)*7.5)-c.x, dz=(hunt?p.z:c.hz+cos(t*.9)*6.5)-c.z;
    const ang=atan2(dx,dz);
    if(!hunt || time<c.stun) c.windup=0;
    let lift=0,leap=false;
    o.rotation.x=0;
    if(c.windup){
      const u=time-c.windup;
      if(u<.38){
        lift=-.08*sin(PI*u/.38);
      }else if(u<.73){
        leap=true;
        lift=.33*sin(PI*(u-.38)/.35);
        o.rotation.x=-.15*cos(PI*(u-.38)/.35);
        const step=min(dt*5.5,max(0,d-1));
        animalStep(c,step*sin(o.rotation.y),step*cos(o.rotation.y),.52);
        if(!c.hit && dist(c,p)<1.62 && cos(ang-o.rotation.y)>.48 &&
          abs(floor(c.x,c.z)-floor(p.x,p.z))<1.15 &&
          !blocked((c.x+p.x)/2,(c.z+p.z)/2,.22)){
          c.hit=true;
          damagePlayer(p.mode==="horse"?9:14,(tiger?"Tiger":"Lion")+" lunge");
        }
      }else c.windup=0;
    }else if(time>=c.stun && time>c.strike-.68){
      const turn=atan2(sin(ang-o.rotation.y),cos(ang-o.rotation.y));
      o.rotation.y+=clamp(turn,-5*dt,5*dt);
      if(hunt && d<2.65 && time>=c.strike && abs(turn)<.35){
        c.windup=time; c.strike=time+1.85; c.pace=0; c.hit=false;
        roarSfx(!tiger);
      }else{
        const target=abs(turn)>1.1 ? 0 : hunt ? (d<2.4?0:tiger?5.2:4.6) : min(1.65,hypot(dx,dz));
        c.pace=T.MathUtils.damp(c.pace,target,7,dt);
        const step=c.pace*dt;
        if(!animalStep(c,step*sin(o.rotation.y),step*cos(o.rotation.y),.52)) c.pace=0;
      }
    }
    o.position.set(c.x,floor(c.x,c.z)+lift,c.z);
    if(leap && tiger) o.animate("attack",.52,dt);
    else if(leap || c.pace>2) o.animate("run",.54,dt);
    else if(c.pace>.15) o.animate("walk",1.05,dt);
    else o.animate("idle",3.2,dt);
  }
}
function wildlifeTick() {
  for (let a of wildlife) {
    if(a.parked)continue;
    let { o, x, z, i, kind, limbs, tail, wing } = a,
      d = dist(a, p);
    o.visible = d < 66;
    if (!o.visible) continue;
    let fear = clamp(1 - d / 10, 0, 1),
      t = time * .55 + i * 2.44;
    let X = x + sin(t) * 2.85 + (x - p.x) * fear,
      Z = z + cos(t) * 2.85 + (z - p.z) * fear,
      Y = height(X, Z);
    o.position.set(
      X,
      kind === "fish"
        ? -0.056 + 0.051 * sin(t * 7)
        : kind === "butterfly"
          ? Y + 1.2 + 0.48 * sin(t * 4)
          : Y,
      Z,
    );
    o.rotation.y = t + PI / 2;
    limbs.forEach(
      (l, k) =>
        (l.rotation.x =
          sin(t * 10 + (k === 0 || k === 3 ? PI : 0)) *
          0.45),
    );

    if (tail)
      tail.rotation.x =
        kind === "peacock"
          ? -0.34 - 1.03 * abs(sin(t * 0.51))
          : 0.22 * sin(7 * t);
    wing.forEach((w, j) => (w.rotation.z = sin(time * 31 + i) * (j ? 1 : -1)));
  }
}

let vaultLight,
  vault,
  portraitKey,
  hitShake = 0,
  hitFlash = 0,
  lockedTarget = null,
  aiming = false,
  comboDir = 0,
  templeGate = null,
  templeLight = null,
  sanctumBeam = null,
  prayedAt = -999,
  rainGain,
  musicGain,
  musicTimer = null,
  slashVfx = [],
  godRays = [],
  predators = [],
  relicBeacons = [],
  villageLamps = [], districtLamps = [],
  lanternPool = [],
  houseWindows = [],
  rainSplash,
  dustMotes,
  shoreFoam,
  _weaveTex;
function getWeave() {
  if (_weaveTex) return _weaveTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const a = c.getContext("2d");
  a.fillStyle = "#e8e3d8";
  a.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 2) {
    a.fillStyle = i % 4 ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.09)";
    a.fillRect(0, i, 128, 1);
    a.fillRect(i, 0, 1, 128);
  }
  _weaveTex = new T.CanvasTexture(c);
  _weaveTex.wrapS = _weaveTex.wrapT = T.RepeatWrapping;
  _weaveTex.repeat.set(3, 3);
  _weaveTex.colorSpace = T.SRGBColorSpace;
  return _weaveTex;
}
function ruins() {
  let { x, z, h } = camps[8];
  vault = group(scene, x, h - 9, z);
  const cutStone = new T.MeshStandardMaterial({
    map: granite,
    color: 0xd3bd91,
  });
  box(vault, cutStone, 0, -0.16, 0, 17, 0.32, 17);
  box(vault, cutStone, 0, 5.6, 0, 17, 0.42, 17);
  for (let i of [-1, 1]) {
    box(vault, cutStone, i * 8, 2.6, 0, 0.45, 5.6, 16);
    box(vault, cutStone, 0, 2.6, i * 8, 16, 5.6, 0.42);
    for (let j of [-1, 1])
      for (let k = 0; k < 9; k++)
        box(
          vault,
          cutStone,
          i * 4,
          k * 0.64,
          j * 4,
          k % 3 ? 1 : 1.44,
          0.65,
          k % 3 ? 1 : 1.44,
        );
  }
  for (let n = 0; n < 6; n++)
    box(vault, cutStone, 0, n * 0.23, -5, 4 - n * 0.35, 0.24, 2.5 - n * 0.16);
  mesh(vault, new T.TorusGeometry(1, 0.073, 12, 48), gold, 0, 2.35, -5);
  for (let j = 0; j < 12; j++)
    mesh(
      vault,
      new T.OctahedronGeometry(0.13),
      gold,
      sin((j * PI) / 6),
      2.35 + cos((j * PI) / 6),
      -5,
    );
  vaultLight = new T.PointLight(0xffab56, 32, 17);
  vaultLight.position.set(0, 3.55, -3);
  vault.add(vaultLight);
}
function secretTick() {
  vault.visible = !!p.vault;
  let c = camps[8];
  if (p.vault) {
    rain.visible = false;
    vaultLight.intensity = 41 + sin(time * 3);
    updateMarkup("objective",
      "<small>Ivory Fort · The cipher vault</small>" +
      (p.cipher ? "Return to the south stair" : "Read the northern dial"));
    if (p.z < c.z - 2.5)
      focus = [
        "Read the inscription",
        () => {
          panel(
            "A debt in stars",
            "<p>“A pair of ships left in darkness. The first followed the crown. The second found the coast by the single fixed light.”</p>",
            null,
          );
          button("Follow the North Star", () => {
            if (!p.cipher) {
              p.cipher = true;
              p.silver += 45;
              honor(18, "Keepers of the vault");
            }
            close();
            say("Archive protected · Star seal recovered");
          });
          button("Follow the royal standard", () => {
            close();
            say("The rings turn back into darkness");
          });
        },
      ];
    if (p.z > c.z + 3)
      focus = [
        "Ascend to Ivory Fort",
        () => {
          p.vault = false;
          p.z = c.z + 2;
          save();
        },
      ];
  } else if (dist(c, p) < 3 && p.mode === "foot")
    focus = [
      "Descend to the archive",
      () => {
        p.vault = true;
        p.x = c.x;
        p.z = c.z + 4;
        yaw = 0;
        pitch = 0.17;
        save();
      },
    ];
}

function neighbors() {
  animals();
  spawnPredators();
  ruins();
  for (let [name, color, x, z, goalX, goalZ, line, town] of [
    ...camps
      .slice(21,33)
      .map((a, i) => [
        ["Kuttan", "Sarasu", "Madhavan", "Chellan", "Bhim", "Padma", "Vikram", "Surya", "Devika", "Raghav", "Bala", "Nandini"][i],
        i % 2 ? 0x3f6152 : 0x8f4e28,
        a.x + (a.id === 23 ? -5 : 4),
        a.z + (a.id >= 25 && a.id <= 28 ? 10.5 : 4),
        a.x + (a.id === 23 ? 5 : -4),
        a.z + (a.id >= 25 && a.id <= 28 ? 10.5 : -4),
        [
          "The sea tide brings silver sardines before dawn. Walk west to the pier if you wish to fish.",
          "Shade grows sweeter beneath the coconut palms and banana leaves along this lane.",
          "Few captains know the hidden estuary passage. Follow the lamps east to our jetty.",
          "From here the boats ride the broad river down toward the southern crossings.",
          "Our rice paddies shine like mirrors after the rains. The Royal Highway runs straight east to the capital.",
          "Welcome to Vijayanagara. The stepped kalyani tank holds water through the driest summer.",
          "Beyond these crimson domes lies the seat of the royal court. Mind your honor before the guards.",
          "Spice caravans travel day and night along the eastern highway from dawn till dusk.",
          "Cold winds cut through the mountain pass. Watch the ridges for Ghat bandits.",
          "The Hill Fortress overlooks every valley north of the capital.",
          "Keep your blade ready — raiders gather behind those timber palisades.",
          "During the lantern festival our prayers rise across the entire valley.",
        ][i],
      ]),
    ...camps
      .slice(8, 21)
      .map((a, i) => [
        [
          "Giri",
          "Mala",
          "Hari",
          "Manju",
          "Kavi",
          "Lakshmi",
          "Balu",
          "Sumi",
          "Velan",
          "Radha",
          "Sethu",
          "Jaya",
          "Devan",
        ][i],
        i % 2 ? 0x37594f : 0x717429,
        a.x - 6,
        a.z + 4,
        a.x + 6,
        a.z - 4,
        [
          "The stone ring below this fort is aligned to a star. Take the stair by the central plinth.",
          "We plant the lower terraces last. A second flood would carry away the seedlings.",
          "I can draw the old road from memory, but I have never walked it alone.",
          "The seal of the court was stamped into the clay before sunrise.",
          "Follow the wind bells. The mist makes a liar of your eyes.",
          "Red stone holds the heat of the day. Rest here after sunset.",
          "Lotus fibres take a season to gather and a day to spin.",
          "A bent branch marks the safe side of the ridge.",
          "The copper we trade was once temple lamps.",
          "Keep the first leaves for the hill families.",
          "A shell can tell you which reef a boat has crossed.",
          "Our divers carry a knot for every fathom.",
          "We feed the beacon on moonless nights.",
        ][i],
      ]),
    [
      "Anila",
      0x863828,
      -25,
      -3,
      -14,
      -3,
      "My mother counted ships by the smell of pepper. I count them by the debts they leave.",
    ],
    [
      "Ravi",
      0x335549,
      -18,
      3.98,
      -6,
      3.98,
      "My loom has been quiet since the toll gates closed.",
    ],
    [
      "Nila",
      0x37594f,
      9,
      -3,
      17,
      -3,
      "Listen before you cross. The river will tell you when the ridge has rain.",
    ],
    [
      "Mani",
      0x955122,
      54,
      2.8,
      65,
      2.8,
      "Three generations of my family cut this stone. Only the youngest learned to read it.",
    ],
    [
      "Leela",
      0x7b2943,
      67,
      -2,
      77,
      -2,
      "I keep a second register of the stars for anyone who cannot enter the court.",
    ],
    ["Savitri",0x863828,187,4,206,4,"The hearth is just off the road. Rest there before the next climb."],
    ["Kiran",0x717429,279,-4,266,-4,"Past the farms, look for the beehives at Honnegrove."],
    ["Kusuma",0x37594f,562,4,580,4,"The north and south streets both take you around the capital gates."],
    ["Harsha",0x99432b,789,-4,772,-4,"Take either fork before the palace. The road joins again behind the domes."],
    ["Hemant",0x717429,632,-4,632,-32,"The northern street goes past the tank. Turn east at the last row of tiled houses."],
    ["Kavitha",0x37594f,720,36,641,36,"We sell flowers along the south arcade. Both end streets lead back to the royal road."],
    ["Ramu",0x99432b,720,-36,641,-36,"You can ride around the palace on either side. Both roads meet beyond its walls."],
    ...settlements.flatMap(a=>[
      [a.first,[0xe88621,0x99432b,0x7b2943,0x934815,0x37594f,0x863828,0xe88621][a.id-33] ?? 0x37594f,a.x,a.z-2.6,a.x+14,a.z-6,a.tale,a],
      [a.second,[0x22666a,0x37594f,0x717429,0x863828,0x794028,0x22666a,0x965e27][a.id-33] ?? 0x934815,a.x-13,a.z+6,a.x+12,a.z+5,a.news,a],
    ]),
  ]) {
    let o = person(color);
    residents.push({
      name,
      o,
      x,
      z,
      home: { x, z },
      work: { x: goalX, z: goalZ },
      line, town,
      state: "Market",
      wait: 0,
    });
    o.position.set(x, height(x, z), z);
  }
}
function markTown({x,z,name}) {
  pin={x,z,name};
  lastRoute="";
  save();
  close();
  say("Route marked · "+name);
}
// Stable camp IDs keep deliveries compatible with existing saves.
const consignments=[
  [40,45,"shuttles","The flood took the loom shuttles. We fired clay replacements overnight.","The looms can sing again. The first cloth is for the potters."],
  [45,46,"silk wraps","Our seed keepers need these wraps before the next rain.","Not a single seed got wet. Take your share."],
  [46,50,"heirloom seed","Carry this seed east. The last flood ruined their nursery.","My mother thought we had lost this variety forever."],
  [43,48,"beeswax","The lamp makers need this wax for a new mould.","Tonight every doorstep will have a lamp."],
  [48,47,"clay lamps","Take these lamps north for the honey gatherers. They return after dark.","We will mark the forest path with your lights."],
  [33,49,"a stone seal","Please take this seal to the banner makers. It bears the mark of our guild.","Now we can stamp the banners in time for the procession."],
];
function deliveryChoices(t){
  const active=consignments.find(([from])=>from===p.parcel);
  if(active){
    const [from,to,cargo,,thanks]=active;
    if(t.id!==to)button("Track "+cargo+" · "+camps[to].name,()=>markTown(camps[to]));
    else button("Deliver "+cargo+" · +25 silver",()=>{
      if(p.parcel!==from)return;
      p.parcel=null;
      p.promises["delivery"+from]=true;
      p.silver+=25;
      honor(3,t.name);
      if(pin?.name===t.name){pin=null;lastRoute="";}
      save();
      panel(t.name+" · Delivery complete","<p>"+thanks+"</p><p>+25 silver · +3 honor</p>",null);
      button("Continue",close);
    });
    return;
  }
  const job=consignments.find(([from])=>from===t.id && !p.promises["delivery"+from]);
  if(!job)return;
  const [from,to,cargo,request]=job;
  button("Courier work · "+camps[to].name,()=>{
    panel("Carry "+cargo,"<p>"+request+"</p><p>Speak to either resident in "+camps[to].name+" · 25 silver and 3 honor</p>",null);
    button("Accept delivery",()=>{p.parcel=from;markTown(camps[to]);});
    button("Maybe later",close);
  });
}
function directory(back) {
  panel("Village roads","<p>Choose a route to follow. Reach the village centre to unlock caravan travel.</p>",null);
  for(const t of settlements) button(t.name+" · "+t.trade+" · "+Math.round(dist(p,t))+" m",()=>markTown(t));
  const order=consignments.find(([from])=>from===p.parcel) || consignments.find(([from])=>!p.promises["delivery"+from]);
  if(order){
    const active=p.parcel===order[0],dest=camps[order[active?1:0]];
    button((active?"Deliver "+order[2]:"Courier work")+" · "+dest.name,()=>markTown(dest));
  }
  button("Veer’s home · Rest",()=>markTown({x:-27.75,z:homeZ()+2.85,name:"Veer’s home"}));
  button("Back",back);
}
function greet(a) {
  if(a.town){
    const t=a.town;
    const speak=(question,answer)=>{
      panel(a.name+" · "+t.name,"<p>Veer — "+question+"</p><p>"+answer+"</p>",null);
      portrait(a.o);
      const replay=()=>voices.play([["Veer",question],[a.name,answer]]);
      replay();
      button("What do you do here?",()=>speak("Tell me about "+t.trade.toLowerCase()+".",a.line));
      button("Any news?",()=>speak("What have you heard?",(a.name===t.first?t.second:t.first)+" told me this — “"+(a.name===t.first?t.news:t.tale)+"”"));
      button("Show me the roads",()=>directory(()=>greet(a)));
      deliveryChoices(t);
      button("Farewell",close);
      if(voices.enabled()) button("Replay voices",replay);
    };
    speak("May I stop for a moment?",p.bonds[a.name]?"Back again, Veer? Sit awhile.":"Welcome to "+t.name+". My name is "+a.name+".");
    p.bonds[a.name]=1;
    save();
    return;
  }
  let n = a.name,
    trust = p.bonds[n] || 0,
    cost =
      (p.honor > 20 ? 4 : p.honor < -20 ? 16 : 9) +
      (p.repute[
        a.home.x < 0 ? "Malabar" : a.home.x < 54 ? "Sahyadri" : "Vijayanagara"
      ] < 0
        ? 3
        : 0);
  let greeting =
    trust > 0
      ? "I remember what you did for us."
      : trust < 0
        ? "You still owe me an explanation."
        : p.honor > 20
          ? "The pilots speak well of you."
          : p.honor < -20
            ? "I shall keep an eye on my purse."
            : "You’re new to this road.";
  panel(
    n + " · " + a.state,
    "<p>" +
      greeting +
      " " +
      a.line +
      (p.promises[n] ? "" : " I lost a seal here. Is that mine in your hand?") +
      "</p><p>" +
      p.silver +
      " silver · " +
      rank() +
      "</p>",
    null,
  );
  portrait(a.o);
  const greetingLine=document.querySelector("article p").textContent;
  const replay=()=>voices.play([[n,greetingLine]]);
  replay();
  if (!p.promises[n]) {
    button("Return the lost seal", () => {
      p.promises[n] = "returned";
      p.silver += 8;
      honor(18, n);
      close();
    });
    button("Deny finding it and keep 20 silver", () => {
      p.promises[n] = "kept";
      p.silver += 20;
      honor(-28, n);
      close();
    });
  }
  if (p.honor >= 21 && !p.letter && !p.promises.courier)
    button("Take a letter to another village", () => {
      p.letter = n;
      pin = sites[1];
      save();
      close();
    });
  if (p.letter === n)
    button("Break the delivery promise", () => {
      p.letter = null;
      pin = null;
      p.promises.courier = "broken";
      honor(-21, n);
      close();
    });
  button("Food and arrows · " + cost + " silver", () => {
    p.hp = 100;
    p.arrows += 10;
    p.silver -= cost;
    save();
    close();
  }).disabled = p.silver < cost;
  if (!p.promises["purse" + n])
    button("Take the merchant’s purse", () => {
      p.promises["purse" + n] = true;
      p.silver += 12;
      honor(-19, n);
      close();
    });
  button("Leave", close);
  if(voices.enabled()) button("Replay voice",replay);
}
let updateDistricts, lastTurn="";
function community(dt) {
  updateDistricts(p,quality);
  updateScenery(p,quality);
  updateFestival(p,time,quality);
  $("standing").hidden = time > honorUntil;
  for (let a of residents) {
    let d = dist(a, p),
      o = a.o;
    if (d > 55 || p.vault) {
      o.visible = false;
      continue;
    }
    if (a.dead) {
      o.visible = true;
      o.rotation.x = 1.48;
      o.position.set(a.x, floor(a.x, a.z) + 0.14, a.z);
      continue;
    }
    if (time < (a.stun || 0)) {
      o.visible = true;
      o.rotation.x = 0.2;
      o.position.set(a.x, floor(a.x, a.z), a.z);
      o.pose(time, 0, false);
      continue;
    }
    if (a.state === "Fleeing" && time < (a.fleeUntil || 0)) {
      o.visible = true;
      o.position.set(a.x, floor(a.x, a.z), a.z);
      o.talking = false;
      o.pose(time, 0.96, false);
      continue;
    }
    o.rotation.x = 0;
    let rest = night > 0.55 || rainfall > 0.52,
      target = rest || a.returning ? a.home : a.work;
    let gap = dist(a, target),
      moving = false;
    if (d < 3) {
      a.state = "Talking";
      o.rotation.y = atan2(p.x - a.x, p.z - a.z);
      // Never hijack E from horses, boats, Story targets, or when player isn't facing the villager!
      const toX = (a.x - p.x) / max(0.01, d), toZ = (a.z - p.z) / max(0.01, d);
      const facing = toX * sin(yaw) + toZ * -cos(yaw);
      if (!focus && p.mode === "foot" && !blocking && facing > 0.45)
        focus = ["Speak to " + a.name, () => greet(a)];
    } else if (gap < 0.32 || a.wait > time) {
      a.state = rest
        ? rainfall > 0.52
          ? "Sheltering"
          : "Resting"
        : a.returning
          ? "Market"
          : "Working";
      if (a.wait <= time) {
        a.wait = time + 4;
        a.returning = !a.returning;
      }
    } else {
      a.state = rest ? "Returning home" : "Walking";
      if (a.goal !== target || !a.route || time > a.replan) {
        a.route = npcRoute(a, target);
        a.replan = time + 3;
        a.goal = target;
      }
      while (a.route.length > 1 && dist(a, a.route[0]) < 0.45) a.route.shift();
      let node = a.route[0] || target;
      let dir = atan2(node.x - a.x, node.z - a.z);
      for (let d of [0, 0.56, -0.56, 1.15, -1.15, 1.6]) {
        let x = a.x + sin(dir + d) * dt * 1.36,
          z = a.z + cos(dir + d) * dt * 1.36;
        if (!blocked(x, z, 0.24) && height(x, z) > 0) {
          a.x = x;
          a.z = z;
          o.rotation.y = dir + d;
          moving = true;
          break;
        }
      }
    }
    o.position.set(a.x, floor(a.x, a.z), a.z);
    o.talking = a.state === "Talking";
    o.pose(time, moving ? 0.64 : 0, false);
  }
  if (p.letter && dist(sites[1], p) < 3)
    focus = [
      "Deliver the letter",
      () => {
        let n = p.letter;
        p.letter = null;
        p.promises.courier = "kept";
        p.silver += 25;
        pin = null;
        honor(25, n);
        close();
      },
    ];
}
function clockText() {
  const minutes = Math.floor((time + (p.clockOffset || 0) + 240) * 3) % 1440;
  return [Math.floor(minutes/60), minutes%60].map(n=>String(n).padStart(2,"0")).join(":");
}
function homeZ(){ return villages.find(v => v.x === -29 && v.z < 0).z; }
// Waiting advances the sky without fast-forwarding combat or quest timers.
function restUntil(target) {
  const wait = (target + 480 - (time+(p.clockOffset||0))%480)%480;
  p.clockOffset = (p.clockOffset||0) + (wait || 480);
  p.hp = stamina = 100;
}
function restAtHome() {
  panel("Veer’s home", "<p>" + clockText() + " · " + weather + "</p><p>Rest on the woven mat to recover health and stamina. Your journey will be saved when you wake.</p>", null);
  for (const [name,hour] of [["Dawn",6],["Noon",12],["Evening",18],["Night",22]]) {
    button(name+" · "+hour+":00",()=>{
      restUntil((hour*20+240)%480);
      save();
      close();
      say(name+" · Fully rested");
    });
  }
  button("Leave",close);
}
const _fogBase = new T.Color(0xaec6db),
  _fogDawn = new T.Color(0xeaa45d),
  _fogCloud = new T.Color(0x8899a6),
  _fogNight = new T.Color(0x283442),
  _fogFlash = new T.Color(0xc8dcff),
  _sunBase = new T.Color(0xffe3b2),
  _sunDawn = new T.Color(0xff8c36),
  _sunNight = new T.Color(0xa6bdd6),
  _skyBase = new T.Color(0xd0e2fb),
  _skyNight = new T.Color(0xb2c5da),
  _splashObj = new T.Object3D(),
  _lampBest = Array.from({ length: 6 }, () => ({ l: null, d: Infinity }));
let allLamps = null;
function weatherTick(h, swim, sail) {
  const solar = time + (p.clockOffset || 0);
  let cycle = (solar * 2 * PI) / 480,
    day = cos(cycle),
    storm = 0.5 + 0.5 * sin(solar * 0.038 - 1.43);
  rainfall = clamp((storm - 0.5) * 2, 0, 1);
  cloud = clamp((storm - 0.16) * 1.6, 0, 1);
  night = clamp((0.18 - day) * 2.4, 0, 1);
  dawn = max(0, 1 - abs(day) * 4);
  let fog = clamp((h - 15) / 55, 0, 1);
  weather =
    storm > 0.943
      ? "Thunderstorm"
      : rainfall > 0.53
        ? "Heavy rain"
        : rainfall > 0.02
          ? "Light rain"
          : cloud > 0.5
            ? "Overcast"
            : fog > 0.4
              ? "Mountain fog"
              : dawn > 0.5
                ? "Mist"
                : "Clear";
  let light = (1 - 0.68 * night) * (1 - 0.35 * cloud);
  wetSurface.value = rainfall;
  clumpMaterial.emissiveIntensity=.34*(1-night)+.025;
  rain.visible = !p.vault && rainfall > 0.01;
  rain.material.opacity = rainfall * 0.24;
  rain.position.set(p.x, h - 4 - ((time * 14) % 4), p.z);
  water.material.uniforms.t.value = time;
  water.material.uniforms.light.value = light;
  scene.fog.density = 0.0029 + 0.0068 * rainfall + 0.0052 * dawn + 0.0042 * fog;
  scene.fog.color
    .copy(_fogBase)
    .lerp(_fogDawn, dawn * 0.65)
    .lerp(_fogCloud, cloud * 0.75)
    .lerp(_fogNight, night);
  // Warm cinematic golden-hour raking key light vs crisp atmospheric sky bounce
  sun.intensity =
    (4.35 - 3.35 * night) * (1 - 0.62 * cloud) +
    (storm > 0.94 && time % 8.5 < 0.12 ? 5.8 : 0);
  sun.color
    .copy(_sunBase)
    .lerp(_sunDawn, dawn * 0.85)
    .lerp(_sunNight, night);
  sun.position.set(
    p.x - 36 * cos(cycle) + 8,
    h + 13 + 15 * abs(day),
    p.z - 22 - 16 * sin(cycle),
  );
  sun.target.position.copy(hero.position);
  if (stars?.material?.uniforms?.sunDir) {
    stars.material.uniforms.sunDir.value
      .copy(sun.position)
      .sub(hero.position)
      .normalize();
  }
  sky.intensity = 1.04 * light + 0.72 * night;
  sky.color.copy(_skyBase).lerp(_skyNight, night);
  // Modulate volumetric god rays softly with daylight & fog
  godRays.forEach((gr, gi) => {
    gr.visible = !p.vault && night < 0.55 && rainfall < 0.35;
    gr.material.opacity =
      (0.043 + 0.014 * sin(time * 0.4 + gi)) *
      (1 - night * 1.8) *
      (1 - rainfall * 2.2);
  });
  // Animate warm village oil lamps, window glow, spinning astrolabe beacons, shoreline surf, dust/fireflies & rain ripples
  const glowLvl = clamp(night + dawn * 0.45 + rainfall * 0.45, 0, 1);
  for (let wm of houseWindows) wm.emissiveIntensity = glowLvl * 1.45;
  if (lanternPool.length && (villageLamps.length || districtLamps.length)) {
    const totalLamps = villageLamps.length + districtLamps.length;
    if (!allLamps || allLamps.length !== totalLamps) {
      allLamps = villageLamps.concat(districtLamps);
    }
    const maxN = lanternPool.length;
    for (let i = 0; i < maxN; i++) { _lampBest[i].l = null; _lampBest[i].d = 2400; }
    if (glowLvl >= 0.08) {
      for (let k = 0; k < allLamps.length; k++) {
        const l = allLamps[k];
        const dx = l.x - p.x, dz = l.z - p.z;
        if (dx > 50 || dx < -50 || dz > 50 || dz < -50) continue;
        const d2 = dx * dx + dz * dz;
        if (d2 >= _lampBest[maxN - 1].d) continue;
        let pos = maxN - 1;
        while (pos > 0 && d2 < _lampBest[pos - 1].d) {
          _lampBest[pos].l = _lampBest[pos - 1].l;
          _lampBest[pos].d = _lampBest[pos - 1].d;
          pos--;
        }
        _lampBest[pos].l = l;
        _lampBest[pos].d = d2;
      }
    }
    for (let i = 0; i < maxN; i++) {
      const pl = lanternPool[i], it = _lampBest[i].l;
      if (!it || glowLvl < 0.08) {
        pl.intensity = 0;
        continue;
      }
      pl.position.set(it.x, it.y, it.z);
      pl.intensity = (14 + 3 * sin(time * 9 + i * 2.1)) * glowLvl;
    }
  }
  if(!p.vault){
    const turn = abs(p.z)<6 && (abs(p.x-632)<7 || abs(p.x-728)<7) ? "Vijayanagara · North to the tank · South to the arcade"
      : abs(p.z)<6 && abs(p.x-988)<9 ? "Palace fork · Either side rejoins the eastern highway"
      : abs(p.x-110)<6 && abs(p.z)<6 ? "Royal Highway · East to the capital · Outer lanes north and south" : "";
    if(turn && turn!==lastTurn) say(turn);
    lastTurn=turn;
  }
  if (templeGate && !p.vault) {
    const td = hypot(p.x - templeGate.x, p.z - templeGate.z);
    const wantOpen = td < 20 ? 1 : 0;
    templeGate.open = T.MathUtils.damp(
      templeGate.open,
      wantOpen,
      p.mode==="horse" ? 4 : 1.8,
      frameStep,
    );
    templeGate.left.rotation.y = -templeGate.open * 1.42;
    templeGate.right.rotation.y = templeGate.open * 1.42;
    if (wantOpen && !templeGate.belled) {
      templeGate.belled = true;
      chime(261.63);
      setTimeout(() => chime(392.0), 420);
      setTimeout(() => chime(523.25), 900);
      say("East road · Keep left of the shrine to reach the highway");
    } else if (td > 28) templeGate.belled = false;
    if (templeLight)
      templeLight.intensity = templeGate.open * (7.8 + 0.65 * sin(time * 4.5));
    if (sanctumBeam)
      sanctumBeam.material.opacity =
        templeGate.open * (0.048 + 0.006 * sin(time * 2.2));
    if (!focus && td < 9.5 && p.mode === "foot") {
      focus = [
        "Offer prayer",
        () => {
          if (time - prayedAt < 25) return say("You feel calm and blessed");
          prayedAt = time;
          p.hp = 100;
          p.energy = 100;
          stamina = 100;
          honor(10, "Royal temple");
          chime(261.63);
          setTimeout(() => chime(329.63), 300);
          setTimeout(() => chime(523.25), 650);
          say("Blessing received · Vitality & stamina restored (+10 honor)");
          save();
        },
      ];
    }
  }
  relicBeacons.forEach((o, i) => {
    if (i % 3 === 0) o.rotation.y = time * 0.65;
    else if (i % 3 === 1) o.rotation.z = time * 0.9;
    else o.position.y = 1.78 + 0.06 * sin(time * 2.5);
  });
  if (shoreFoam) {
    shoreFoam.visible = !p.vault;
    shoreFoam.children[0].position.x = -40.2 + 0.45 * sin(time * 1.4);
    shoreFoam.children[1].scale.setScalar(1 + 0.025 * sin(time * 1.6));
  }
  if (rainSplash) {
    rainSplash.visible = !p.vault && rainfall > 0.14;
    if (rainSplash.visible) {
      for (let i = 0; i < 64; i++) {
        let ph = (time * 1.85 + i * 0.37) % 1;
        let rx = p.x + sin(i * 19.3) * 10,
          rz = p.z + cos(i * 27.1) * 10;
        let ry = floor(rx, rz) + 0.05;
        _splashObj.position.set(rx, ry, rz);
        _splashObj.scale.setScalar(0.35 + ph * 1.6);
        _splashObj.updateMatrix();
        rainSplash.setMatrixAt(i, _splashObj.matrix);
      }
      rainSplash.instanceMatrix.needsUpdate = true;
      rainSplash.material.opacity = rainfall * 0.17;
    }
  }
  if (dustMotes) {
    dustMotes.visible = !p.vault;
    dustMotes.position.set(
      p.x + 0.8 * sin(time * 0.25),
      h + 0.15 * sin(time * 0.6),
      p.z + 0.8 * cos(time * 0.2),
    );
    dustMotes.rotation.y = time * 0.03;
    const isFF = night > 0.35 || dawn > 0.55;
    dustMotes.material.color.setHex(isFF ? 0xcaff70 : 0xffe096);
    dustMotes.material.opacity =
      (isFF ? 0.4 + 0.15 * sin(time * 3) : 0.16) * (1 - rainfall * 0.96);
  }
  if (portraitKey) portraitKey.intensity = 0;
  // Lightning sky flash during peak thunderstorms
  if (storm > 0.94 && time % 8.5 < 0.14)
    scene.fog.color.lerp(_fogFlash, 0.32);
  // Calm coastal surf whisper ONLY near the beach/sea; quiet gentle breeze inland (no harsh rain static/waterfall roar!)
  const coastal = clamp((-28 - p.x) / 18, 0, 1);
  ambient.frequency.value =
    105 + coastal * 125 + (swim || sail ? 85 : 0) + 22 * sin(time * 0.45);
  if (ambGain)
    ambGain.gain.value =
      0.014 +
      coastal * (0.055 + 0.025 * sin(time * 0.7)) +
      (swim || sail ? 0.035 : 0);
  if (rainGain) rainGain.gain.value = 0;
  if (fallRainbow) {
    fallRainbow.visible = !p.vault && night < 0.35 && rainfall < 0.45;
    fallRainbow.material.opacity = clamp(0.14 * (1 - night * 2.5) * (1 - rainfall * 1.8), 0, 0.14);
  }
  if (time % 7 < frameStep) {
    if (p.x > 55) chime(523);
    save();
  }
  if (storm > 0.94 && time % 8.5 < frameStep) thunder();
}

function pause() {
  if (storyEngine?.isCutsceneActive()) {
    storyEngine.skipCutscene();
    if (storyEngine.isOverlayOpen()) return;
  }
  if (cut) skip();
  storyEngine?.closeOverlay();
  save();
  const current = storyEngine.getActiveHudMission();
  const count = p.story.completedMissions.length;
  const total = storyEngine.MISSIONS.length;
  const region = regions[p.x < 0 ? 0 : p.x < 54 ? 1 : 2];
  const full = !!document.fullscreenElement;
  panel("The Monsoon Trail", `
    <header class="pauseTitle"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor">
      <circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="21" stroke-dasharray="1 3"/>
      <path d="M32 1L38 26 63 32 38 38 32 63 26 38 1 32 26 26Z M13 13L51 51 M13 51L51 13 M32 1V63 M1 32H63"/>
      <circle cx="32" cy="32" r="5" fill="#e7c782"/></svg>
      <div><small>Echoes of Bharat</small><h2>The Monsoon Trail</h2></div></header>
    <nav id="pauseList"></nav><div id="pauseTools"></div>
    <aside id="pauseField"><small>◆ &nbsp; ${region} &nbsp; / &nbsp; ${weather}</small>
      <h2>${current.title}</h2><p>${current.obj}</p>
      <div class="pauseProgress"><i style="width:${100*count/total}%"></i></div>
      <div class="pauseStats">${count} / ${total} missions &nbsp; · &nbsp; ${p.silver} silver &nbsp; · &nbsp; ${p.honor} honor</div>
      <div class="pauseDev">Developer · Harshith Gowda M · 8088824558 · harshithm140@gmail.com</div>
    </aside>`, null);
  $("veil").className = "paused";
  document.querySelector("article > h2").remove();
  const choices = [
    ["Resume", close, "Esc", "M6 4L20 12 6 20Z"],
    ["World map", atlas, "M", "M2 5L9 2 15 5 22 2V19L15 22 9 19 2 22Z M9 2V19 M15 5V22"],
    ["Story chapters", () => storyEngine.openChapters(), "", "M2 4Q7 2 12 6Q17 2 22 4V20Q17 18 12 21Q7 18 2 20Z M12 6V21"],
    ["Journal", () => storyEngine.openJournal(), "J", "M5 3H20V21H5Z M8 3V21 M11 8H17 M11 12H16"],
    ["Side quests", () => expansion.missionsMenu(pause), "", "M12 2L21 12 12 22 3 12Z M12 8V13 M12 15V16"],
    ["Player", character, "", "M16 7A4 4 0 1 1 8 7A4 4 0 1 1 16 7 M4 21Q4 14 12 14Q20 14 20 21Z"],
    ["Progress", progress, "", "M2 20H22 M5 17V12H8V17 M11 17V7H14V17 M17 17V3H20V17"],
    ["Settings", () => settings(pause), "", "M2 7H8 M12 7H22 M8 4H12V10H8Z M2 17H13 M17 17H22 M13 14H17V20H13Z"],
    ["Help & controls", () => controls(pause), "", "M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12 M9 9C9 4 17 6 15 10L12 13V14 M12 17V18"]
  ];
  for (const [title, fn, key, path] of choices) {
    const el = button("", fn, $("pauseList"));
    el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${path}"/></svg>${title}${key ? "<kbd>"+key+"</kbd>" : ""}`;
  }
  for (const [title, fn] of [
    ["Inventory", inventory], ["Save slots", slots],
    ["Achievements", () => storyEngine.openAchievements()], ["Photo mode", () => storyEngine.togglePhotoMode()],
    [full ? "Exit full screen" : "Full screen", () => { toggleFull(); close(); }],
    ["Checkpoint", () => { close(); storyEngine.restartCheckpoint(); }],
    ["Main menu", () => {save(); menu();}]
  ]) button(title, fn, $("pauseTools"));
  $("pauseList").firstElementChild.focus({preventScroll:true});
}

const jobs = ["A sack of pepper", "The grove trial", "Raid at South Gate"],
  weapons = [
    "Bow",
    "Talwar",
    "Spear",
    "Lantern",
    "Compass",
    "Astrolabe",
    "Whistle",
    "Fireflies",
    "Bare hands",
  ];
function say(s) {
  notice = s;
  until = time + 2.5;
}
function task(i) {
  let j = p.jobs[i],
    at = sites[i === 0 ? (j ? 1 : 0) : i === 1 ? 4 : 2];
  let done =
    i === 0 ? j : i === 1 ? p.hits.length === 3 : p.defeated.length === 3;
  let desc = [
    "The bridge toll has doubled. Will you carry my pepper up to the hill refuge? The south path is still open.",
    "Our pilots train here before the storms. Face north and shoot all three painted shields. Use 1 and F. Turn with the arrow keys.",
    "The toll collectors have taken the south road. Drive off the three raiders. Use 1, 2 or 3 to equip a weapon and F to attack.",
  ][i];
  panel(
    jobs[i],
    "<p>" +
      ["Devi, spice merchant", "Ila, archery teacher", "Gate inscription"][i] +
      " · " +
      at.name +
      "</p><p>" +
      (j === 2
        ? "Your work here is done."
        : done
          ? [
              "The pepper made it through. Our growers can pay for the next voyage.",
              "A steady hand. Take these arrows and my silver.",
              "The road is clear. You recover the stolen tolls.",
            ][i]
          : desc) +
      "</p>",
    null,
  );
  if (j !== 2)
    button(done ? "Claim 30 silver" : j ? "Continue" : "Accept", () => {
      if (done) {
        say("Reward · +30 silver and 8 arrows");
        p.jobs[i] = 2;
        if(i===1)for(const m of marks)m.o.visible=true;
        honor(22, ["Pepper Quay", "Banyan grove", "South gate"][i]);
        p.silver += 30;
        p.arrows += 8;
        p.hp = 100;
        pin = null;
        tone(720, 0.7);
      } else {
        p.jobs[i] = 1;
        pin = i === 0 ? sites[1] : null;
      }
      save();
      close();
    });
  button("Leave", close);
}
function objective() {
  if (p.step === 3 && !p.waterSeal) return "Read the flood mark at the falls";
  if (p.step === 5 && !p.lens) return "Recover the lens at Sun watch";
  return targets[p.step]
    ? (p.step % 2 ? "Solve the " : "Meet ") + targets[p.step].name
    : "Manuscript complete";
}
const flood = { x: 23, z: -15, name: "Flood mark" },
  lens = { ...sites[3] };
function goalNow() {
  const obj = storyEngine?.currentObjective();
  return obj && obj.type !== "journal" ? obj : legacyGoal();
}
function legacyGoal() {
  if (p.story?.activeMissionId || p.story?.completedMissions.length || p.story?.mode === "freeroam") return null;
  return p.step === 3 && !p.waterSeal
    ? flood
    : p.step === 5 && !p.lens
      ? lens
      : targets[p.step];
}
function equipment() {
  for (let o of [hero, ...actors, ...deer]) contact(o, 1.12, 0.91);
  contact(horse, 1.57, 2.68);
  let bow = group(hero.hand),
    blade = group(hero.hand),
    spear = group(hero.hand);
  gear.push(bow, blade, spear);
  const steelMat = new T.MeshStandardMaterial({
    color: 0xdde3e8,
    metalness: 0.94,
    roughness: 0.16,
  });
  const brassW = new T.MeshStandardMaterial({
    color: 0xdca846,
    metalness: 0.88,
    roughness: 0.24,
  });
  const leatherW = new T.MeshStandardMaterial({
    color: 0x3c2112,
    roughness: 0.62,
  });
  const hornMat = new T.MeshStandardMaterial({
    color: 0x4b2914,
    roughness: 0.44,
    metalness: 0.06,
  });
  // Recurve composite Indian bow with siyah tips, leather grip & taut string
  tube(bow, hornMat, 0.017, [
    [0, -0.96, 0.08],
    [0, -0.82, 0.16],
    [0, -0.62, 0.24],
    [0, -0.29, 0.26],
    [0, 0.04, 0.24],
    [0, 0.24, 0.16],
    [0, 0.38, 0.08],
  ]);
  pole(bow, leatherW, 0, -0.29, 0.26, 0.046, 0.17, 0.046);
  pole(bow, brassW, 0, -0.2, 0.255, 0.042, 0.02, 0.042);
  pole(bow, brassW, 0, -0.38, 0.255, 0.042, 0.02, 0.042);
  // The grip, not the centre of the bow mesh, belongs at the hand socket.
  for(const part of bow.children) part.position.add(new V(0,.29,-.26));
  const strings=[-1,1].map(()=>pole(bow,cream,0,0,0,.005,1,.005));
  const nock=pole(bow,0xb59358,.025,0,0,.016,.86,.016);
  nock.rotation.x=PI/2;
  let draw=0;
  bow.userData.animateDraw=dt=>{
    draw=T.MathUtils.damp(draw,aiming && p.arrows && time>=nextHit-.18 ? 1 : 0,16,dt);
    const pull=.38*draw;
    strings.forEach((s,i)=>{
      s.position.set(0,(i?1:-1)*.335,-.18-pull/2);
      s.rotation.x=(i?1:-1)*atan2(pull,.67);
      s.scale.y=hypot(.67,pull);
    });
    nock.visible=draw>.1;
    nock.position.z=.25-pull;
  };
  // Forged curved steel Talwar (thin beveled ExtrudeGeometry + katori disc guard + knuckle bow + pommel!)
  const bShape = new T.Shape();
  bShape.moveTo(0, 0);
  bShape.quadraticCurveTo(0.032, 0.34, 0.095, 0.68);
  bShape.quadraticCurveTo(0.118, 0.82, 0.142, 0.92);
  bShape.quadraticCurveTo(0.082, 0.81, 0.048, 0.68);
  bShape.quadraticCurveTo(-0.005, 0.34, -0.038, 0);
  bShape.closePath();
  const talGeo = new T.ExtrudeGeometry(bShape, {
    depth: 0.005,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.0025,
    bevelSegments: 2,
    curveSegments: 20,
  });
  talGeo.translate(0, 0, -0.0025);
  const tBlade = mesh(blade, talGeo, steelMat, 0, -0.06, 0.04);
  tBlade.rotation.set(-0.98, PI / 2, 0);
  pole(blade, leatherW, 0, -0.02, 0.01, 0.034, 0.145, 0.044).rotation.x = 0.58;
  pole(blade, brassW, 0, -0.075, 0.05, 0.092, 0.018, 0.092).rotation.x = 0.58;
  pole(blade, brassW, 0, 0.045, -0.028, 0.078, 0.014, 0.078).rotation.x = 0.58;
  tube(blade, brassW, 0.007, [
    [0, -0.07, 0.09],
    [0, -0.02, 0.12],
    [0, 0.035, 0.07],
    [0, 0.045, 0.005],
  ]);
  // Crafted leaf-bladed Spear with iron butt-cap, brass collar & crimson tassel
  const shMat = new T.MeshStandardMaterial({
    color: 0x57341a,
    roughness: 0.66,
  });
  pole(spear, shMat, 0, -0.25, 0.1, 0.032, 2.28, 0.032).rotation.x = -0.65;
  pole(spear, brassW, 0, -1.05, 0.68, 0.042, 0.09, 0.042).rotation.x = -0.65;
  const sShape = new T.Shape();
  sShape.moveTo(0, 0);
  sShape.quadraticCurveTo(0.052, 0.1, 0, 0.36);
  sShape.quadraticCurveTo(-0.052, 0.1, 0, 0);
  const sGeo = new T.ExtrudeGeometry(sShape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  sGeo.translate(0, 0, -0.003);
  mesh(spear, sGeo, steelMat, 0, -1.08, 0.7).rotation.set(PI - 0.65, PI / 2, 0);
  const tas = mesh(
    spear,
    new T.ConeGeometry(0.042, 0.2, 8),
    new T.MeshStandardMaterial({ color: 0x9e2119, roughness: 0.9 }),
    0,
    -0.98,
    0.63,
  );
  tas.rotation.x = -0.65;
  // Carved stepped stone mantapa altars & rotating dual-ring brass astrolabe beacons for Flood mark & Sun watch lens
  const altarStone = new T.MeshStandardMaterial({
    map: granite,
    color: 0xbda886,
    roughness: 0.84,
  });
  for (let a of [flood, lens]) {
    let y = height(a.x, a.z),
      ag = group(scene, a.x, y, a.z);
    box(ag, altarStone, 0, 0.16, 0, 1.55, 0.32, 1.55);
    box(ag, altarStone, 0, 0.44, 0, 1.18, 0.26, 1.18);
    pole(ag, altarStone, 0, 0.92, 0, 0.72, 0.74, 0.72);
    box(ag, altarStone, 0, 1.3, 0, 0.96, 0.14, 0.96);
    const orb = new T.Mesh(
      new T.OctahedronGeometry(0.14),
      new T.MeshStandardMaterial({
        color: 0xffdf88,
        emissive: 0xff9922,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      }),
    );
    orb.position.set(0, 1.78, 0);
    ag.add(orb);
    const r1 = mesh(
      ag,
      new T.TorusGeometry(0.42, 0.045, 10, 36),
      brassW,
      0,
      1.78,
      0,
    );
    const r2 = mesh(
      ag,
      new T.TorusGeometry(0.32, 0.028, 8, 28),
      brassW,
      0,
      1.78,
      0,
    );
    r2.rotation.x = 0.7;
    relicBeacons.push(r1, r2, orb);
  }
}
function spawnSlashVfx() {
  const geo = new T.RingGeometry(0.65, 1.48, 22, 1, -1.15, 2.3);
  const mat = new T.MeshBasicMaterial({
    color: weapon === 2 ? 0xffe4a8 : 0xeef5ff,
    transparent: true,
    opacity: 0.72,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const m = new T.Mesh(geo, mat);
  m.position.set(
    p.x + sin(yaw) * 0.9,
    hero.position.y + 1.25,
    p.z - cos(yaw) * 0.9,
  );
  m.rotation.set(
    PI / 2 - (weapon === 2 ? 0.12 : comboDir ? 0.42 : -0.28),
    comboDir ? 0.25 : -0.25,
    -yaw + PI / 2,
  );
  scene.add(m);
  slashVfx.push({ m, life: 0.22, max: 0.22 });
}
function spawnHitSparks(pos, color = 0xffcb66) {
  const geo = new T.BufferGeometry();
  const arr = new Float32Array(12 * 3);
  for (let i = 0; i < 12; i++) {
    arr[i * 3] = pos.x;
    arr[i * 3 + 1] = pos.y + 1.1;
    arr[i * 3 + 2] = pos.z;
  }
  geo.setAttribute("position", new T.BufferAttribute(arr, 3));
  const vels = Array.from(
    { length: 12 },
    () =>
      new V(
        (Math.random() - 0.5) * 4.5,
        1.2 + Math.random() * 3.2,
        (Math.random() - 0.5) * 4.5,
      ),
  );
  const pts = new T.Points(
    geo,
    new T.PointsMaterial({
      map: dustMotes?.material?.map || null,
      color,
      size: 0.34,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(pts);
  slashVfx.push({ pts, vels, life: 0.36, max: 0.36 });
}
function damagePlayer(dmg, label = "Strike") {
  if (dodgeTimer > 0 || storyEngine?.isDefeatedOpen?.()) {
    if (dodgeTimer > 0) say("Dodged!");
    return;
  }
  let actual = dmg;
  if (blocking && p.mode !== "boat") {
    actual = max(1, Math.floor(dmg * 0.25));
    hitShake = 0.25;
    spawnHitSparks(hero.position, 0xffd566);
    sfxWeapon(1);
    say("Blocked! · -" + actual + " vitality");
  } else {
    hitShake = max(hitShake, 0.72);
    tone(65, 0.35);
  }
  p.hp = max(0, p.hp - actual);
  if (!blocking) say(label + " · " + p.hp + " vitality");
  if (!p.hp) {
    blocking = false;
    dodgeTimer = 0;
    if (storyEngine?.onPlayerDefeated?.(label)) return;
    p.x = p.x > 40 ? 57 : -26;
    p.z = 0;
    p.mode = "foot";
    p.hp = 100;
    save();
    say("Travelers carried you to safety");
  }
}
function findTarget(range) {
  let candidate = null,
    score = 999;
  const pool = [...marks, ...foes, ...predators.filter((pr) => pr.hp > 0), ...(expansion ? expansion.getCombatTargets() : [])];
  const proj = new V(),
    camDir = new V();
  cam.getWorldDirection(camDir);
  for (let a of pool) {
    if (!a.o.visible) continue;
    if(a.shield ? weapon!==0 : !a.hp && !a.isPred)continue;
    let d = dist(p, a);
    if (d > range) continue;
    let ty = a.o.position.y + (a.shield ? 1.6 : a.isPred ? 0.68 : 1.15);
    proj.set(a.x, ty, a.z);
    // Reject targets behind camera
    if (proj.clone().sub(cam.position).dot(camDir) < 0.2) continue;
    if (weapon === 0) {
      // True center-screen NDC crosshair projection for Bow (works identically in shoulder, ADS & wide view!)
      proj.project(cam);
      const rad = hypot(proj.x*cam.aspect, proj.y);
      const dxH = a.x - p.x,
        dzH = a.z - p.z;
      const hipOk =
        !aiming &&
        dxH * sin(yaw) - dzH * cos(yaw) > 0 &&
        abs(dxH * cos(yaw) + dzH * sin(yaw)) < 0.85 + d * 0.11;
      // A shield near the camera may span much more than the reticle.
      const maxRad = aiming ? (a.shield ? .07+2.1/(d+2) : .18) : .34;
      if ((abs(proj.z) > 1 || rad > maxRad) && !hipOk) continue;
      let blockedRay = false;
      for (let u = 0.3; u < d - 0.35; u += 0.4) {
        let f = u / d,
          lx = p.x + (a.x - p.x) * f,
          lz = p.z + (a.z - p.z) * f;
        let lh = hero.position.y + 1.45 + (ty - (hero.position.y + 1.45)) * f;
        if (blocked(lx, lz, 0.04, lh) || lh < height(lx, lz)) {
          blockedRay = true;
          break;
        }
      }
      if (blockedRay) continue;
      const sc = rad + d * 0.0025;
      if (sc < score) {
        candidate = a;
        score = sc;
        // Detect headshot if aiming right near upper head!
        const headP = new V(
          a.x,
          a.o.position.y + (a.isPred ? 0.92 : 1.62),
          a.z,
        ).project(cam);
        candidate._crit = !a.shield && aiming && hypot(headP.x*cam.aspect, headP.y) < 0.095;
      }
    } else {
      // Generous responsive melee cone for Talwar & Spear (forward direction + screen check)
      let dx = a.x - p.x,
        dz = a.z - p.z;
      let fwd = dx * sin(yaw) - dz * cos(yaw);
      let off = abs(dx * cos(yaw) + dz * sin(yaw));
      if (fwd < -0.15 || off > 1.35 + d * 0.55) continue;
      let obstructed=false;
      for(let u=.18;u<d-.1;u+=.18){
        const t=u/d;
        if(blocked(p.x+dx*t,p.z+dz*t,.07,T.MathUtils.lerp(hero.position.y+1.25,ty,t))){
          obstructed=true; break;
        }
      }
      if(obstructed) continue;
      const sc = d * 0.5 + off;
      if (sc < score) {
        candidate = a;
        score = sc;
        candidate._crit = false;
      }
    }
  }
  return candidate;
}
let bufferedStrike=0;
function attack() {
  if (cut || wheel || blocking || keys.x || keys.b || dodgeTimer>0 || !active || storyEngine?.isPhotoMode()) return;
  if(time<nextHit){
    if(nextHit-time<.15) bufferedStrike=nextHit+.09;
    return;
  }
  bufferedStrike=0;
  if (p.mode === "boat" || floor(p.x, p.z) < -0.45)
    return say("Leave the boat or water to use weapons");
  if (!weapon && !p.arrows) return say("R · Craft more arrows");
  nextHit = time + [0.46, 0.38, 0.62][weapon];
  action = time + 0.55;
  attackUntil = time + 0.48;
  if(p.mode==="foot") hero.rotation.y = PI - yaw;
  const firedWith=weapon;
  let range = [44, 3.1, 4.5][weapon];
  let candidate = findTarget(range);
  function impact(a, crit = false) {
    if (!a?.o.visible || (a.isPred && a.hp <= 0)) return;
    const dmg = (firedWith === 2 ? 2 : 1) * (crit ? 2 : 1);
    hitShake = crit ? 1.1 : firedWith === 2 ? 0.9 : 0.6;
    hitFlash = crit ? 0.36 : 0.26;
    hitStop = firedWith ? (crit ? 0.055 : 0.036) : 0.015;
    sfxWeapon(firedWith ? 1 : 0);
    spawnHitSparks(
      a.o.position,
      crit ? 0xffe866 : a.isPred || a.hp ? 0xff7043 : 0xffe082,
    );
    if (a.isRes && expansion) {
      expansion.hitResident(a._resident, dmg);
      return;
    } else if (a.alive !== undefined && expansion) {
      expansion.hitCustomEnemy(a, dmg);
      return;
    } else if (a.isPred) {
      a.hp -= dmg;
      a.stun = time + 0.6;
      a.alert = true;
      // Subtle knockback impulse on hit
      const kx = a.x - p.x,
        kz = a.z - p.z,
        kl = max(0.01, hypot(kx, kz));
      a.kx = kx / kl * 4;
      a.kz = kz / kl * 4;
      a.windup = 0;
      a.pace = 0;
      if (a.hp <= 0) {
        a.fallStart = time;
        a.fallUntil = time + 0.85;
        a.respawn = time + 90;
        p.silver += 25;
        honor(5, a.kind === "tiger" ? "Forest hunters" : "Savanna watch");
        say(
          (crit ? "Critical! " : "") +
            (a.kind === "tiger" ? "Bengal tiger" : "Asiatic lion") +
            " defeated · +25 silver",
        );
      } else
        say(
          (crit ? "Critical headshot! " : "") +
            (a.kind === "tiger" ? "Tiger" : "Lion") +
            " · " +
            a.hp +
            " HP left",
        );
    } else if (a.shield) {
      if(p.jobs[1]!==1){
        say(p.jobs[1]===0 ? "Practice hit · Speak to Ila to start the trial" : "Practice hit");
        return;
      }
      a.o.visible = false;
      p.hits.push(a.id);
      say(
        p.hits.length === 3
          ? "Return to Ila for your reward"
          : "Shield struck · " + p.hits.length + " / 3",
      );
    } else {
      a.hp -= dmg;
      a.stun = time + 0.55;
      if (a.hp <= 0) {
        a.fallStart = time;
        a.fallUntil = time + 0.55;
        p.defeated.push(a.id);
        p.silver += 5;
        say(
          (crit ? "Critical! " : "") +
            (p.defeated.length === 3
              ? "Road cleared · Inspect the gate marker"
              : "Raider defeated · +5 silver"),
        );
      } else say((crit ? "Critical hit! " : "Hit · ") + "Raider staggered");
    }
    save();
  }
  sfxWeapon(weapon ? 1 : 0);
  if (weapon) {
    comboDir = 1 - comboDir;
    spawnSlashVfx();
    // Subtle forward melee lunge on foot
    if (
      p.mode === "foot" &&
      !blocked(p.x + sin(yaw) * 0.45, p.z - cos(yaw) * 0.45, 0.34)
    ) {
      p.x += sin(yaw) * 0.25;
      p.z -= cos(yaw) * 0.25;
    }
    impact(candidate, false);
  } else {
    p.arrows--;
    save();
    const isCrit = !!candidate?._crit;
    const origin = new V(p.x,hero.position.y+(keys.control && p.mode==="foot" ? 1.01 : 1.45),p.z);
    if(aiming){
      const hand=hero.hand.getWorldPosition(new V());
      if(hand.distanceTo(origin)<1.1 && !blocked(hand.x,hand.z,.06,hand.y))origin.copy(hand);
    }
    let o = group(scene,origin.x,origin.y,origin.z);
    pole(o, aiming ? 0xffe296 : 0x9b6b3a, 0, 0, 0, 0.022, 0.98, 0.022);
    const tip = new T.Mesh(new T.ConeGeometry(0.038, 0.14, 6), new T.MeshStandardMaterial({ color: 0xe6edf2, metalness: 0.92, roughness: 0.2 }));
    tip.position.y = 0.54; o.add(tip);
    const fletch = new T.Mesh(new T.BoxGeometry(0.09, 0.18, 0.015), new T.MeshBasicMaterial({ color: 0xc93822 }));
    fletch.position.y = -0.4; o.add(fletch);
    // Exact camera-center world direction ray when free-aiming, pinpoint lock when over target!
    const aimDir = new V();
    cam.getWorldDirection(aimDir);
    let endpoint=cam.position.clone().addScaledVector(aimDir,44+cam.position.distanceTo(origin));
    if(candidate){
      const aimHeight=candidate.shield ? 1.6 : candidate.isPred ? (isCrit ? .92 : .65) : (isCrit?1.62:1.24);
      endpoint.set(candidate.x,candidate.o.position.y+aimHeight,candidate.z);
    } else {
      // Converge on the first surface under the crosshair, even in shoulder view.
      for(let d=cam.position.distanceTo(origin);d<48;d+=.2){
        const point=cam.position.clone().addScaledVector(aimDir,d);
        if(point.distanceTo(origin)>44)break;
        if(point.y<=surface(point.x,point.z) || blocked(point.x,point.z,.04,point.y)){
          endpoint=point;
          break;
        }
      }
    }
    const spd=aiming?56:44;
    const v=endpoint.sub(origin);
    const life=Math.max(.03,v.length()/spd);
    const gravity=5.6;
    v.multiplyScalar(1/(life*spd));
    v.y+=gravity*life/(2*spd);
    o.quaternion.setFromUnitVectors(new V(0, 1, 0), v);
    shots.push({
      o,
      v,
      spd,
      life,
      grav:gravity,
      hitAny: (tgt) => impact(tgt, isCrit && tgt.o===candidate?.o),
    });
  }
}
function discardArrow(s){
  scene.remove(s.o);
  // The shaft uses shared pole resources. Only the tip and flights are unique.
  for(const child of s.o.children.slice(1)){
    child.geometry.dispose();
    child.material.dispose();
  }
}
function adventure(dt) {
  for (let [o, s] of shade) {
    if(!o.visible){s.visible=false;continue;}
    let { x, z } = o.position;
    s.position.set(x, floor(x, z) + 0.042, z);
    s.visible = s.position.y > 0;
    s.rotation.z = Math.atan((floor(x + 0.3, z) - floor(x - 0.3, z)) / 0.6);
    s.rotation.x = -Math.atan((floor(x, z + 0.3) - floor(x, z - 0.3)) / 0.6);
  }
  gear.forEach(
    (o, i) =>
      (o.visible =
        !blocking && i === weapon && p.mode !== "boat" && floor(p.x, p.z) > -0.45),
  );
  if (gear[0].visible) gear[0].userData.animateDraw(dt);
  for (let sv of [...slashVfx]) {
    sv.life -= dt;
    if (sv.m) {
      sv.m.material.opacity = max(0, (sv.life / sv.max) * 0.72);
      sv.m.scale.setScalar(1 + (1 - sv.life / sv.max) * 0.35);
      if (sv.life <= 0) {
        scene.remove(sv.m);
        sv.m.geometry.dispose();
        slashVfx.splice(slashVfx.indexOf(sv), 1);
      }
    } else if (sv.pts) {
      const pa = sv.pts.geometry.attributes.position;
      for (let i = 0; i < sv.vels.length; i++) {
        sv.vels[i].y -= dt * 9.8;
        pa.setXYZ(
          i,
          pa.getX(i) + sv.vels[i].x * dt,
          pa.getY(i) + sv.vels[i].y * dt,
          pa.getZ(i) + sv.vels[i].z * dt,
        );
      }
      pa.needsUpdate = true;
      sv.pts.material.opacity = max(0, sv.life / sv.max);
      if (sv.life <= 0) {
        scene.remove(sv.pts);
        sv.pts.geometry.dispose();
        slashVfx.splice(slashVfx.indexOf(sv), 1);
      }
    }
  }
  for (let s of [...shots]) {
    const elapsed=min(dt,s.life);
    // Midpoint integration keeps aimed shots consistent across frame rates.
    const halfDrop=s.grav*elapsed/(2*s.spd);
    if (s.grav) {
      s.v.y -= halfDrop;
      s.o.quaternion.setFromUnitVectors(
        new V(0, 1, 0),
        s.v.clone().normalize(),
      );
    }
    // Sample the whole flight segment in order, including obstructions between frames.
    const distance=s.spd*elapsed;
    const steps=max(1,Math.ceil(distance/.16));
    const pool=[...marks,...foes,...predators.filter(pr=>pr.hp>0),...(expansion?.getCombatTargets()||[])];
    let stopped=false;
    for(let n=0;n<steps && !stopped;n++){
      const q=s.o.position.addScaledVector(s.v,distance/steps);
      if(q.y<surface(q.x,q.z) || blocked(q.x,q.z,.05,q.y)){
        stopped=true;
        break;
      }
      for(const target of pool){
        if(!target.o?.visible || target.dead || target.alive===false || target.fallUntil>time) continue;
        if(target.shield){
          const dy=q.y-target.o.position.y-1.6;
          if(abs(q.z-target.z)>.28 || (q.x-target.x)**2+dy*dy>.86**2)continue;
          s.hitAny(target);
          stopped=true;
          break;
        }
        if(!target.hp && !target.isPred && !target.isRes)continue;
        const radius=target.isPred ? .83 : .54;
        if((q.x-target.x)**2+(q.z-target.z)**2>radius*radius) continue;
        const dy=q.y-target.o.position.y;
        if(dy<-.1 || dy>(target.isPred?1.48:2.1)) continue;
        s.hitAny(target);
        stopped=true;
        break;
      }
    }
    s.v.y-=halfDrop;
    s.life-=dt;
    if(stopped || s.life<=0){
      discardArrow(s);
      shots.splice(shots.indexOf(s), 1);
    }
  }
  for (let a of foes) {
    if (a.fallUntil) {
      if (time < a.fallUntil) {
        const prog = clamp((time - a.fallStart) / 0.45, 0, 1);
        a.o.visible = true;
        a.o.rotation.x = prog * 1.48;
        a.o.position.y = height(a.x, a.z) + prog * 0.14;
      } else { a.o.visible = false; a.fallUntil = 0; }
      continue;
    }
    if (!a.o.visible) continue;
    a.o.rotation.x = 0;
    let d = dist(a, p);
    a.o.pose(time * 9, d < 17 ? 0.87 : 0.05, false);
    if (d < 17 && d > 0.01 && time > (a.stun || 0) && !cut) {
      a.o.rotation.y = atan2(p.x - a.x, p.z - a.z);
      if (d > 1.6) {
        let x = a.x + ((p.x - a.x) * dt * 2.25) / d,
          z = a.z + ((p.z - a.z) * dt * 2.25) / d;
        if (!blocked(x, z, 0.4)) {
          a.x = x;
          a.z = z;
        }
      } else if (time > (a.strike || 0)) {
        a.strike = time + 1.55;
        damagePlayer(9, "Raider strike");
      }
    }
    a.o.hand.rotation.x = time > (a.strike || 0) - 1.22 ? -0.4 : -1.6;
    a.o.position.set(a.x, height(a.x, a.z), a.z);
  }
  for (let [i, t] of sites.entries())
    if (dist(p, t) < 6 && !p.found.includes(i)) {
      p.found.push(i);
      p.silver += 5;
      say(t.name + " discovered · +5 silver");
      save();
    }
  let site = sites.findIndex((t) => dist(t, p) < 3.35);
  if (site === 0 || (site === 1 && p.jobs[0] === 1) || site === 4 || site === 2)
    focus = [
      [
        "Pepper merchant",
        "Deliver pepper",
        "Gate marker",
        "",
        "Archery teacher",
      ][site],
      () => task(site === 4 ? 1 : site === 2 ? 2 : 0),
    ];
  if (site === 1 && p.jobs[0] !== 1)
    focus = [
      "Hill healer",
      () => {
        p.hp = 100;
        say("Vitality restored");
      },
    ];
  if (site === 5)
    focus = [
      "Rest at Cloud shrine",
      () => {
        p.hp = 100;
        p.energy = 100;
        say("Health and stamina restored");
      },
    ];
  if (site === 3 && (p.step !== 5 || p.lens))
    focus = [
      "Study the sun table",
      () => say("A brass lens points toward the royal temple"),
    ];
  let t = legacyGoal();
  if ((t === flood || t === lens) && dist(p, t) < 3.3)
    focus = [
      t.name,
      () => {
        let water = t === flood;
        p[water ? "waterSeal" : "lens"] = true;
        p.silver += 10;
        save();
        panel(
          water ? "The flood mark" : "The missing lens",
          "<p>" +
            (water
              ? "Three marks cut into the rock show how water crosses the hills. Kannan’s mother carved a cloud above a drop, and a river below. Turn the sluice beside you."
              : "Inside the watchtower dial you find a polished lens. Through it the king’s seal becomes a constellation. Return to the court clock with the lens.") +
            "</p><p>+10 silver</p>",
        );
      },
    ];
  if (pin && dist(pin, p) < 2) {
    pin = null;
    say("Waypoint reached");
  }
  $("kit").textContent =
    "♥ " +
    p.hp +
    "   ·   " +
    weapons[weapon] +
    (!weapon ? "  × " + p.arrows : "") +
    (blocking ? " · Guard · " : weapon===EMPTY_HANDS ? " · " : weapon<3 ? (time<nextHit ? " · Recovering · " : !weapon && !p.arrows ? " · R Craft arrows · " : " · F Attack · ") : " · F Use · ") +
    rank() +
    " " +
    p.honor;
  $("note").textContent =
    time < until
      ? notice
      : p.jobs[1] === 1 && dist(p, sites[4]) < 16
        ? "Archery · " + p.hits.length + " / 3 · Face north"
        : p.jobs[2] !== 2 && dist(p, sites[2]) < 18
          ? "South Gate · " + p.defeated.length + " / 3 raiders driven off"
          : "";
}
function cinema() {
  let s = p.step,
    t = targets[s];
  if (
    !cut &&
    t &&
    t === legacyGoal() &&
    !p.seen.includes(s) &&
    dist(t, p) < (s % 2 ? 9 : 6)
  ) {
    p.seen.push(s);
    cut = { start: time, s, t };
    keys = {};
    focus = null;
    save();
  }
  if (!cut || !cut.t) return;
  hero.visible = true;
  let u = (time - cut.start) / 5.4;
  if (u >= 1) return skip();
  let { x, z } = cut.t,
    y = height(x, z);
  let frames = [
    [6, 3, 2, -2, 1.8, 0],
    [9, 5, -4, 0, 1, 0],
    [-8, 5, 5, 2, 2, -5],
    [-4, 6, 8, 5, 3, -6],
    [-9, 5, -2, 16, 5, 1],
    [-9, 5, 2, 14, 8, 0],
  ];
  let [a, b, c, d, e, f] = frames[cut.s];
  cam.position.set(x + a * (1 - 0.36 * u), y + b - 1.5 * u, z + c + 2 * u);
  cam.lookAt(x + d, y + e, z + f);
  $("hud").hidden = true;
  $("film").hidden = false;
  $("film").innerHTML =
    "<small>" +
    regions[cut.s >> 1] +
    "</small><p>" +
    [
      "Meera  •  “The king has chained the harbour. He forgot the tide.”",
      "“Mother used to count the waves here. She was reading a clock.”",
      "Kannan  •  “Every ship waits for rain that falls a hundred hills away.”",
      "“The notches line up. These gates once told the pilots when to leave.”",
      "Revati  •  “They took the lens east, beyond the court. Find it before dusk.”",
      "“One shadow. Three pages. A route no king could close.”",
    ][cut.s] +
    "</p><small>Space · Skip</small>";
}
function skip() {
  cut = null;
  $("film").hidden = true;
  $("hud").hidden = false;
  keys = {};
}

const $ = (id) => document.getElementById(id),
  { sin, cos, PI, abs, max, min, hypot, atan2 } = Math,
  V = T.Vector3,
  clamp = (x, a, b) => max(a, min(x, b)),
  dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
let seed = 73,
  R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(58, 1, 0.08, 360),
  sun = new T.DirectionalLight(0xffdb99, 3),
  sky = new T.HemisphereLight(0xfff5dd, 0x928565, 1.6);
// The scene is an identity root. Hidden top-level rigs and districts are
// refreshed on their first visible frame, before either shadows or color draw.
scene.updateMatrixWorld=function(force){
  if(this.matrixAutoUpdate)this.updateMatrix();
  if(this.matrixWorldNeedsUpdate||force){
    if(this.matrixWorldAutoUpdate)this.matrixWorld.copy(this.matrix);
    this.matrixWorldNeedsUpdate=false;
    force=true;
  }
  for(const child of this.children){
    if(child.visible)child.updateMatrixWorld(force);
  }
};
let renderer,
  hero,
  horse,
  boat,
  water,
  rain,
  trees,
  stars,
  time = 0,
  phase = 0,
  yaw = -PI / 2,
  pitch = 0.26,
  p,
  focus,
  active = false,
  keys = {},
  drag = false,
  vol = 0.45,
  quality = 1,
  ctx,
  ambient,
  gain;
const regions = [
    "Malabar Coast",
    "Sahyadri Wild Frontier",
    "Echoes of Vijayanagara",
  ],
  places = [
    [
      -34,
      2.1,
      "Meera",
      "Harbour pilot",
      "Find the tide dial on the island. Read the voyage in order. The moon lifts the tide, the wave carries the boat, the star brings it home.",
      "Why hide a chart?",
      "A king wanted to own the sea. Our pilots split the chart so no fleet could seize every harbour.",
      -69,
      0,
      "Tide dial",
      ["Moon", "Wave", "Star"],
      "The tide table",
    ],
    [
      21,
      2.85,
      "Kannan",
      "Forest keeper",
      "The sluice beside the falls remembers the path of rain. A cloud sheds a drop. The drop joins the river.",
      "Who built the sluice?",
      "My grandmother and the other canal keepers. Merchants paid in pepper for a safe crossing.",
      28,
      -13,
      "Stone sluice",
      ["Cloud", "Drop", "River"],
      "The flood calendar",
    ],
    [
      68,
      2.85,
      "Revati",
      "Court astronomer",
      "Set the courtyard clock to a day in the city. Dawn opens the gate, noon erases the shadow, dusk lights the lamps.",
      "Where is the last page?",
      "Look inside the bronze clock. A navigator would know how to open it.",
      82,
      2.7,
      "Solar clock",
      ["Dawn", "Noon", "Dusk"],
      "The star register",
    ],
  ];
const targets = places.flatMap(([x, z, name, , , , , a, b, n]) => [
    { x, z, name },
    { x: a, z: b, name: n },
  ]),
  relics = [
    { x: -69, z: 6, name: "Pearl seal" },
    { x: 12, z: 16, name: "Copper tusk" },
    { x: 92, z: -14, name: "Jade lotus" },
  ];
const fresh = () => ({
  x: -26,
  z: 0,
  step: 0,
  loot: [],
  mode: "foot",
  horse: { x: -22, z: 2 },
  boat: { x: -44, z: 0 },
  energy: 100,
  lootedNpcs: [],
  missions: {},
  killedNpcs: [],
  bounty: 0,
  chests: [],
  rescued: 0,
  fishCaught: 0,
  raceBest: 0,
  mState: {},
});
const safeLoad = (key) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    return obj && typeof obj === "object" ? obj : null;
  } catch { return null; }
};
const save = () => {
  if (!p) return;
  try { localStorage.setItem(saveKey, JSON.stringify({ ...p, yaw, time, pin, weapon })); } catch {}
};
function button(title, fn, parent = document.querySelector("article")) {
  let b = document.createElement("button");
  b.textContent = title;
  b.onclick = () => {
    audio();
    fn();
  };
  parent.append(b);
  return b;
}
let speaker;
function releaseSpeaker() {
  voices.stop();
  if (speaker) {
    speaker.talking = false;
    if (portraitKey) portraitKey.intensity = 0;
    speaker = null;
    hero.visible = true;
    $("hud").hidden = false;
  }
}
function portrait(o) {
  $("hud").hidden = true;
  speaker = o;
  $("veil").className = "portrait";
}
function clearInput() {
  keys = {};
  bufferedStrike=0;
  setAim(false);
  mouseDown = blocking = drag = wheel = false;
  panX = panY = 0;
  focus = null;
  $("wheel").hidden = true;
}
function close() {
  releaseSpeaker();
  $("veil").className = "";
  focus = null;
  $("veil").hidden = true;
  $("hint").style.visibility = "visible";
  active = $("cover").hidden;
  if (active) lock();
  keys = {};
  drag = false;
}
function panel(title, body = "", back = close) {
  releaseSpeaker();
  $("veil").className = "";
  active = false;
  clearInput();
  aiming = false;
  wheel = false;
  $("wheel").hidden = true;
  if (document.pointerLockElement) {
    wasLocked = false;
    document.exitPointerLock();
  }
  keys = {};
  $("veil").hidden = false;
  $("hint").style.visibility = "hidden";
  if ($("reticle")) $("reticle").className = "off";
  document.querySelector("article").innerHTML = "<h2>" + title + "</h2>" + body;
  if (back) button("Back", back);
}
function menu() {
  active = false;
  storyEngine?.closeOverlay();
  $("cover").classList.add("rendered");
  $("cover").hidden = false;
  $("hud").hidden = true;
  close();
  let box = $("buttons");
  box.innerHTML = "";
  let saved = !!safeLoad("trail1");
  const ensureEngine = () => {
    start(saved, true);
    storyEngine?.resetStory();
  };
  const contBtn = button("Continue Story", () => {
    saveKey = "trail1";
    start(true);
    const st = storyEngine?.ensure().story;
    if (st && !st.activeMissionId && st.completedMissions.length < storyEngine.MISSIONS.length) storyEngine?.openChapters();
  }, box);
  if (!saved) { contBtn.disabled = true; contBtn.title = "Begin a new story to create a save"; }

  button("New Story", () => {
    saveKey = "trail1";
    const begin = () => {
      start(false);
      storyEngine?.startMission("c1_m1");
    };
    if (saved) {
      panel("Begin a new story?", "<p>This replaces your current story autosave. Free Roam progress is kept separate.</p>", null);
      button("Start Chapter I", begin);
      button("Cancel", close);
    } else begin();
  }, box);

  button("Story Chapters", () => {
    saveKey = "trail1";
    ensureEngine();
    storyEngine?.openChapters();
  }, box);

  button("Free Roam", () => {
    saveKey = "trail1_freeroam";
    const hasFr = !!safeLoad("trail1_freeroam");
    start(hasFr);
    const st = storyEngine?.ensure().story;
    if (st) { st.mode = "freeroam"; st.activeMissionId = null; }
    storyEngine?.clearBeacons();
    say("Free Roam · Explore freely · P Photo Mode · J Journal");
  }, box);

  button("Demo Experience", () => {
    saveKey = "trail1_demo";
    start(false);
    storyEngine?.startMission("c1_m1", { demo: true });
  }, box);

  button("Achievements", () => {
    saveKey = "trail1";
    ensureEngine();
    storyEngine?.openAchievements();
  }, box);

  button("Settings", () => settings(close), box);
  button("Credits", () => panel(
    "Credits",
    "<p><b>Developer</b><br>Harshith Gowda M<br>📞 <a href='tel:8088824558' style='color:#ffe299'>8088824558</a> &nbsp;·&nbsp; ✉ <a href='mailto:harshithm140@gmail.com' style='color:#ffe299'>harshithm140@gmail.com</a></p><p><b>The Monsoon Trail: Echoes of Bharat</b><br>Original Story Mode, Chapters, Journal, Dialogue & Mission Engine<br><br>Wildfire Games · Horse, tiger and lion · CC BY-SA 3.0<br>Microsoft Rocketbox via Avatar Studio · MIT<br>Poly Haven (terrain, stone, wood, plaster, foliage) · CC0<br>Quaternius · Character rigs & motion · CC0<br>Three.js · MIT · Cinzel · SIL OFL</p>",
    close,
  ), box);
}
const keyRow=(key,label)=>'<span><kbd>'+key+'</kbd> '+label+'</span>';
function controls(back) {
  const sections=[
    ["Explore",[["W A S D","Move"],["Shift","Sprint or gallop"],["C","Walk"],["Space","Jump or skip scene"],["Ctrl","Crouch"],["E","Talk, interact or mount"],["H","Call horse"],["E at home","Rest until dawn, noon, evening or night"],["W S / A D","Boat speed / turn"]]],
    ["Bow & combat",[["1 2 3","Bow, talwar, spear"],["0","Put weapon away"],["Scroll","Cycle weapons"],["Right mouse","Hold to aim"],["Z","Toggle aim"],["Left mouse / F","Fire or attack"],["R","Refill arrows"],["X / B","Hold to block"],["G","Dodge"],["Q","Hold for equipment"]]],
    ["Menus & camera",[["M","World map"],["J","Mission journal"],["Tab / I","Satchel"],["Mouse / ↑ ↓ ← →","Look and aim"],["V","Change camera"],["P","Photo mode"],["K","Controls"],["Esc","Pause or go back"]]],
  ];
  panel("Controls",'<div id="keyGuide">'+sections.map(([title,items])=>
    '<section><h3>'+title+'</h3>'+items.map(([key,label])=>keyRow(key,label)).join("")+'</section>').join("")+
    '</div><p>Equip the bow with 1. Hold right mouse or press Z, aim at a target, then left-click or press F. A red ring means target lock. Hold fire to repeat. Scroll to switch weapons.</p><p>Keep left of the shrine for the east passage or ride the outer temple lanes. Progress saves on this device.</p>',back);
}
let lastHelp="";
function showKeys(ride,sail,swim){
  const state=sail?"boat":swim?"swim":ride?"ride":"foot";
  const id=state+weapon+aiming+blocking+!!p.arrows;
  if(lastHelp===id)return;
  lastHelp=id;
  const actions=sail?[["W S","Speed"],["A D","Turn"],["E","Dock"]]:
    swim?[["WASD","Swim"],["Shift","Fast swim"]]:
    blocking?[["X / B","Guard"],["G","Dodge"]]:
    weapon===EMPTY_HANDS?[["1","Bow"],["2","Talwar"],["3","Spear"],["Scroll","Switch"]]:
    weapon===0?[["1","Bow"],["RMB / Z",aiming?"Exit aim":"Aim"],["LMB / F","Fire"],["R","Refill"]]:
    [["1 2 3","Weapons"],["F",weapon<3?"Attack":"Use"],["X","Block"],["G","Dodge"]];
  if(!sail && !swim && weapon!==EMPTY_HANDS) actions.push(["0","Put away"]);
  $("help").innerHTML='<div>'+actions.map(a=>keyRow(...a)).join("")+'</div><div>'+
    [[ride?"E":"Q",ride?"Dismount":"Gear"],["M","Map"],["J","Journal"],["Tab","Bag"],["K","Controls"],["Esc","Pause"]].map(a=>keyRow(...a)).join("")+'</div>';
}
function settings(back) {
  panel(
    "Settings",
    "<label>Graphics<select id=q><option>Low</option><option>Medium</option><option>High</option><option>Ultra · up to native 8K</option></select></label><small id=renderSize></small><label>Volume<input type=range id=v min=0 max=1 step=.01 value=" +
      vol +
      "></label><label>Dialogue voices<input type=checkbox id=voicesOn></label><label>Voice volume<input id=voiceLevel type=range min=0 max=1 step=.05></label><button id=voiceSample>Preview Veer and Meera</button><small id=voiceStatus role=status></small><label>Sensitivity<input id=mouse type=range min=1 max=10 step=.1></label><label>Camera distance<input id=distance type=range min=3 max=8 step=.25></label><label>Show FPS<input id=rate type=checkbox></label>",
    back,
  );
  visualOptions();
  resize();
  const toggle=$("voicesOn"), level=$("voiceLevel"), sample=$("voiceSample"), status=$("voiceStatus");
  toggle.checked=prefs.voices;
  toggle.disabled=!voices.supported;
  level.value=prefs.speechVolume;
  function syncVoices(){
    voices.stop();
    level.disabled=!voices.supported || !toggle.checked;
    sample.disabled=level.disabled || !vol || !Number(level.value);
    status.textContent=!voices.supported ? "Speech unavailable · Subtitles are on" :
      sample.disabled ? "Voices muted · Subtitles are on" : voices.description();
  }
  toggle.onchange=()=>{prefs.voices=toggle.checked;syncVoices();remember()};
  level.oninput=()=>{prefs.speechVolume=+level.value;syncVoices();remember()};
  sample.onclick=()=>voices.play([["Veer","What else do you know of his disappearance?"],["Meera","He sailed west with two sealed brass cylinders. Only one merchant at Pepper Quay still remembers their mark."]],
    (name,text)=>status.textContent=name+" — "+text,
    ok=>status.textContent=ok?"Preview complete":"Speech unavailable · Check your device’s English voices");
  syncVoices();
  $("q").selectedIndex = quality;
  $("q").onchange = (e) => {
    quality = e.target.selectedIndex;
    preset();
    settings(back);
    remember();
  };
  $("v").oninput = (e) => {
    volume(+e.target.value);
    syncVoices();
    remember();
  };
  $("distance").value = prefs.range || 4.5;
  $("distance").oninput = (e) => {
    prefs.range = +e.target.value;
    remember();
  };
  $("mouse").value = prefs.look;
  $("mouse").oninput = (e) => {
    prefs.look = +e.target.value;
    remember();
  };
  for (let [id, k] of [
    ["rate", "fps"],
  ]) {
    $(id).checked = prefs[k];
    $(id).onchange = (e) => {
      prefs[k] = e.target.checked;
      remember();
    };
  }
}
function inventory() {
  panel(
    "Travel satchel",
    "<p>Vitality " +
      p.hp +
      " / 100 · " +
      p.silver +
      " silver<br>" +
      weapons[weapon] +
      " · " +
      p.arrows +
      " arrows</p><p>Manuscript · " +
      Math.floor(p.step / 2) +
      " / 3<br>" +
      places
        .filter((_, i) => p.step >= 2 * i + 2)
        .map((a) => a[11])
        .join(" · ") +
      "</p><p>Relics · " +
      p.loot.length +
      " / 3<br>" +
      p.loot.join(" · ") +
      "</p><p>" +
      (p.step % 2
        ? places[p.step >> 1][4]
        : targets[p.step]
          ? "Speak to " + targets[p.step].name
          : "The shared chart is complete.") +
      "</p>",
  );
}
let pin;
function finish() {
  panel(
    "A sea without gates",
    "<p>The three pages overlap. The stars mark the sailing season, the floods tell when to cross the hills, and the tides open the harbour.</p><p>" +
      (p.honor < -20
        ? "The pilots refuse your seal. Meera entrusts the chart to the village council. Your name disappears from their register."
        : p.honor > 60
          ? "The pilots elect you keeper of the chart. You open a school where every fishing family can learn to read the stars."
          : "You carry a copy to every village. When the court closes the royal road, a hundred small boats are already under sail.") +
      "</p><p>Echoes of Bharat · " +
      p.loot.length +
      " of 3 relics</p>",
    null,
  );
  button("Keep exploring", close);
  button("Replay adventure", () => start(false));
  button("Main menu", menu);
}
function advance() {
  p.step++;
  if (p.step % 2 === 0) honor(8, regions[p.step / 2 - 1]);
  p.silver += 15;
  pin = null;
  save();
  tone(740, 1);
  if (p.step === 6) return finish();
  if (p.step === 2 || p.step === 4) yaw = PI / 2;
  panel(
    p.step % 2 ? targets[p.step].name : places[(p.step >> 1) - 1][11],
    "<p>" +
      (p.step === 1
        ? "Head west to the island. Board the sailboat with E or swim across."
        : p.step === 2
          ? "Return east to the beach. A horse waits beyond the pilot. Follow the trail to Kannan."
          : p.step === 4
            ? "Cross the eastern bridge and seek Revati at the temple."
            : (p.step === 5
                ? "Ride northeast to Sun watch for the missing lens. "
                : p.step === 3
                  ? "Read the flood mark beside the waterfall. "
                  : "") + places[p.step >> 1][4]) +
      "</p>",
    null,
  );
  button("Continue", close);
}
function mission(seq = [], error = false) {
  let a = places[p.step >> 1];
  if (!(p.step % 2)) {
    panel(a[2] + " · " + a[3], "<p>" + a[4] + "</p>", null);
    portrait(actors[3 + (p.step >> 1)]);
    voices.play([[a[2],a[4]]]);
    button(a[5], () => {
      panel(a[2], "<p>Veer — "+a[5]+"</p><p>" + a[6] + "</p>", null);
      portrait(actors[3 + (p.step >> 1)]);
      voices.play([["Veer",a[5]],[a[2],a[6]]]);
      button("Accept the task", advance);
    });
    button("Follow the clue", advance);
    button("Leave", close);
  } else {
    panel(
      a[9],
      "<p>" +
        a[4] +
        "</p><p>" +
        (error
          ? "The lock resets. Try again."
          : seq.join(" ◆ ") || "Choose the three symbols in order.") +
        "</p>",
      null,
    );
    for (let i of [2, 0, 1])
      button(a[10][i], () => {
        tone(320 + i * 90, 0.3);
        if (i !== seq.length) return mission([], true);
        if (i === 2) return advance();
        mission([...seq, a[10][i]]);
      }).disabled = seq.includes(a[10][i]);
    button("Leave", close);
  }
}
function volume(v) {
  vol = v;
  if (!v) voices.stop();
  if (gain) gain.gain.value = v;
  $("sound").lastChild.textContent = v ? "SOUND ON" : "SOUND OFF";
}
function audio() {
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  gain = ctx.createGain();
  gain.connect(ctx.destination);
  volume(vol);
  // Ultra-soft peaceful breeze/ocean bed (waterfall roar REMOVED — calm & barely-there inland!)
  let b = ctx.createBuffer(1, 132300, 44100),
    d = b.getChannelData(0),
    lp = 0;
  for (let i = 0; i < d.length; i++) {
    lp = lp * 0.992 + (Math.random() * 2 - 1) * 0.008;
    d[i] = lp * 3.2;
  }
  let s = ctx.createBufferSource();
  s.buffer = b;
  s.loop = true;
  ambient = ctx.createBiquadFilter();
  ambient.type = "lowpass";
  ambient.frequency.value = 140;
  ambGain = ctx.createGain();
  ambGain.gain.value = 0.04;
  s.connect(ambient).connect(ambGain).connect(gain);
  s.start();
  // Rain static-hiss buffer intentionally removed — replaced with peaceful leaf/water raindrop plinks in startNature()!
  rainGain = null;
  startNature();
  startMusic();
}
// Peaceful morning birdsong, distant koel calls & quiet dusk crickets (zero harsh static/waterfall roar!)
function startNature() {
  if (natureTimer || !ctx) return;
  function birdChirp(baseF, notes) {
    if (!ctx || ctx.state !== "running") return;
    let t = ctx.currentTime + 0.05;
    notes.forEach(([mul, dur, gap]) => {
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(baseF * mul, t);
      o.frequency.exponentialRampToValueAtTime(
        baseF * mul * 1.14,
        t + dur * 0.55,
      );
      o.frequency.exponentialRampToValueAtTime(baseF * mul * 0.94, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.022, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(gain);
      o.start(t);
      o.stop(t + dur + 0.04);
      t += dur + gap;
    });
  }
  function cricket() {
    if (!ctx || ctx.state !== "running") return;
    let t = ctx.currentTime + 0.05;
    for (let i = 0; i < 4; i++) {
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = 3950 + Math.random() * 250;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.006, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      o.connect(g).connect(gain);
      o.start(t);
      o.stop(t + 0.06);
      t += 0.085;
    }
  }
  function rainDrop() {
    if (!ctx || ctx.state !== "running") return;
    let t = ctx.currentTime + Math.random() * 0.65;
    const count = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const f = 520 + Math.random() * 780;
      const dur = 0.055 + Math.random() * 0.045;
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 1.45, t + dur * 0.65);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.009 + Math.random() * 0.006, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(gain);
      o.start(t);
      o.stop(t + dur + 0.02);
      t += 0.14 + Math.random() * 0.36;
    }
  }
  natureTimer = setInterval(() => {
    if (
      !ctx ||
      ctx.state !== "running" ||
      typeof p === "undefined" ||
      !p ||
      p.vault
    )
      return;
    if (rainfall > 0.12) {
      if (Math.random() < 0.72) rainDrop();
    } else if (night > 0.35) {
      if (Math.random() < 0.65) cricket();
    } else if (rainfall < 0.35) {
      if (Math.random() < 0.55)
        birdChirp(1850 + Math.random() * 800, [
          [1, 0.11, 0.06],
          [1.18, 0.15, 0.12],
          [0.95, 0.12, 0],
        ]);
      else if (Math.random() < 0.25)
        birdChirp(620 + Math.random() * 140, [
          [1, 0.24, 0.18],
          [1.26, 0.32, 0],
        ]); // Soft distant Indian koel!
    }
  }, 2400);
}
function startMusic() {
  if (musicTimer || !ctx) return;
  musicGain = ctx.createGain();
  // Rain on the Lotus Pond — original six-beat phrases in D major pentatonic.
  const beat = .94, tonic = 146.832;
  const hz = n => tonic * 2 ** (n/12);
  musicGain.gain.value = 0;
  musicGain.connect(gain);
  const room = ctx.createGain();
  room.connect(musicGain);
  // Two quiet, filtered reflections let notes fade into the landscape.
  for (const [seconds,pan] of [[.31,-.48],[.51,.48]]) {
    const delay=ctx.createDelay(), filter=ctx.createBiquadFilter();
    const wet=ctx.createGain(), side=ctx.createStereoPanner();
    delay.delayTime.value=seconds;
    filter.frequency.value=1250;
    wet.gain.value=.115;
    side.pan.value=pan;
    room.connect(delay).connect(filter).connect(wet).connect(side).connect(musicGain);
  }
  const wave = partials => ctx.createPeriodicWave(new Float32Array(partials.length),new Float32Array(partials));
  const reed=wave([0,1,.15,.055,.012]), string=wave([0,1,.39,.17,.09,.035,.014]);
  function voice(shape,n,t,duration,peak,attack,pan){
    const o=ctx.createOscillator(), env=ctx.createGain(), side=ctx.createStereoPanner();
    o.setPeriodicWave(shape);
    o.frequency.value=hz(n);
    side.pan.value=pan;
    env.gain.setValueAtTime(0,t);
    env.gain.linearRampToValueAtTime(peak,t+attack);
    if(shape===reed){
      o.detune.setValueAtTime(-24,t);
      o.detune.linearRampToValueAtTime(0,t+.17);
      for(let i=1;i*.11<duration-.18;i++)
        o.detune.linearRampToValueAtTime(4*Math.sin(i*2.85),t+.17+i*.11);
      env.gain.linearRampToValueAtTime(peak*.74,t+duration*.62);
    }
    env.gain.exponentialRampToValueAtTime(.0001,t+duration);
    o.connect(env).connect(side).connect(room);
    o.start(t);o.stop(t+duration+.02);
  }
  // A slow tonic and fifth under the answering string and flute lines.
  for(const [n,level] of [[-12,.023],[-5,.012],[0,.016]]){
    const o=ctx.createOscillator(), env=ctx.createGain();
    o.frequency.value=hz(n);
    env.gain.value=level;
    o.connect(env).connect(room);
    o.start();
  }
  const strings=[[0,7,16],[4,9,12],[2,7,14],[0,9,16],[7,12,21],[4,12,19],[2,9,14],[0,7,12]];
  // [beat, semitones above D3, duration in beats]. Leave space for birds and rain.
  const phrases=[
    [[1,16,1.7],[3,19,1],[4,14,2]],
    [[.5,12,2.5],[3.5,9,1.7]],
    [],[[0,9,1.3],[1.5,12,1.2],[3,16,2.8]],
    [[1,21,1.6],[3,19,2.7]],[],
    [[0,16,1.4],[1.5,14,1.6],[3.5,9,1.8]],
    [[0,7,1.5],[2,12,3.4]]
  ];
  let bar=0,next=ctx.currentTime+.08,volume=-1;
  function schedule(){
    if(ctx.state!=="running")return;
    const now=ctx.currentTime;
    const target=speaker || cut || storyEngine?.isOverlayOpen() ? .16 : .56;
    if(volume!==target){
      musicGain.gain.setTargetAtTime(target,now,target<volume?.12:.65);
      volume=target;
    }
    if(next>now+.45)return;
    next=Math.max(next,now+.04);
    const index=bar%8, notes=strings[index];
    notes.forEach((n,i)=>voice(string,n,next+beat*[0,2,4.5][i],3.9,[.067,.044,.032][i],.045,i===1?.28:-.23));
    const melody=phrases[(index+(Math.floor(bar/8)%2)*4)%8];
    for(const [offset,n,length] of melody)
      voice(reed,n,next+offset*beat,length*beat,.043,.23,.09);
    next+=6*beat;
    bar++;
  }
  schedule();
  musicTimer=setInterval(schedule,120);
}
function roarSfx(isLion = false) {
  if (!ctx || !gain) return;
  const nowT = ctx.currentTime,
    dur = isLion ? 1.35 : 1.05;
  const buf = ctx.createBuffer(
      1,
      Math.floor(ctx.sampleRate * dur),
      ctx.sampleRate,
    ),
    d = buf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < d.length; i++) {
    const u = i / d.length;
    const env = Math.sin(Math.min(1, u * 5) * 1.57) * Math.pow(1 - u, 0.9);
    const grit = Math.sin(u * (isLion ? 260 : 340) + Math.sin(u * 40) * 2.5);
    lp = lp * 0.85 + (Math.random() * 2 - 1) * 0.15;
    d[i] = (grit * 0.45 + lp * 1.2) * env;
  }
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.setValueAtTime(isLion ? 240 : 320, nowT);
  f.frequency.exponentialRampToValueAtTime(isLion ? 110 : 145, nowT + dur);
  f.Q.value = 1.6;
  const g = ctx.createGain();
  g.gain.value = 0.28;
  s.connect(f).connect(g).connect(gain);
  s.start(nowT);
}
function chime(f = 523) {
  if (!ctx) return;
  [1, 2.02, 3.01].forEach((m, i) => {
    let o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = f * m;
    g.gain.setValueAtTime(0.055 / (i + 1), ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(
      0.0001,
      ctx.currentTime + 2.4 - i * 0.5,
    );
    o.connect(g).connect(gain);
    o.start();
    o.stop(ctx.currentTime + 2.5);
  });
}
function thunder() {
  if (!ctx) return;
  let len = ctx.sampleRate * 2.6,
    buf = ctx.createBuffer(1, len, ctx.sampleRate),
    d = buf.getChannelData(0),
    lp = 0;
  for (let i = 0; i < len; i++) {
    lp = lp * 0.96 + (Math.random() * 2 - 1) * 0.04;
    let env =
      Math.sin(Math.min(1, i / (ctx.sampleRate * 0.35)) * 1.57) *
      Math.pow(1 - i / len, 1.45);
    d[i] = lp * env * 2.2;
  }
  let s = ctx.createBufferSource();
  s.buffer = buf;
  let f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 145;
  s.connect(f).connect(gain);
  s.start();
}
function sfxWeapon(kind) {
  if (!ctx) return;
  if (kind === 0) {
    let o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(210, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(72, ctx.currentTime + 0.14);
    g.gain.setValueAtTime(0.16, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    o.connect(g).connect(gain);
    o.start();
    o.stop(ctx.currentTime + 0.2);
  } else {
    [420, 760, 1180].forEach((fr, i) => {
      let o = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(fr, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(
        fr * 0.65,
        ctx.currentTime + 0.16,
      );
      g.gain.setValueAtTime(0.045 / (i + 1), ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      let f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 1600;
      o.connect(f).connect(g).connect(gain);
      o.start();
      o.stop(ctx.currentTime + 0.2);
    });
  }
}
function tone(f, t) {
  if (!ctx) return;
  let s = ctx.createOscillator(),
    g = ctx.createGain();
  s.frequency.value = f;
  g.gain.value = 0.15;
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t);
  s.connect(g).connect(gain);
  s.start();
  s.stop(ctx.currentTime + t);
}
$("sound").onclick = () => {
  audio();
  volume(vol ? 0 : 0.45);
  remember();
};
function toggleFull(e) {
  e?.stopPropagation?.();
  const el = document.documentElement;
  const isFull = document.fullscreenElement || document.webkitFullscreenElement;
  try {
    if (isFull) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
    else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {});
  } catch {}
}
function syncFullUI() {
  const isFull = !!(document.fullscreenElement || document.webkitFullscreenElement);
  const label = isFull ? "EXIT FULLSCREEN" : "FULLSCREEN";
  const tip = isFull ? "Exit fullscreen" : "Enter fullscreen";
  const hf = document.getElementById("hudFull");
  if (hf) hf.textContent = isFull ? "⤓" : "⛶";
  const fBtn = document.getElementById("full");
  if (fBtn) {
    fBtn.title = tip;
    fBtn.setAttribute("aria-label", tip);
    const sp = fBtn.querySelector("span");
    if (sp) sp.textContent = " " + label;
  }
  const lf = document.getElementById("loadFull");
  if (lf) {
    lf.title = tip;
    const sp = lf.querySelector("span");
    if (sp) sp.textContent = label;
  }
  const mf = document.getElementById("menuFull");
  if (mf) mf.textContent = isFull ? "Exit Fullscreen" : "Fullscreen";
}
$("full").onclick = toggleFull;
const _lf = document.getElementById("loadFull");
if (_lf) _lf.onclick = toggleFull;

const group = (parent = scene, x = 0, y = 0, z = 0) => {
  let o = new T.Group();
  parent.add(o);
  o.position.set(x, y, z);
  return o;
};
const birds = [],
  deer = [],
  foam = [];
let action = 0;
const mats = {},
  geos = {},
  obstacles = [],
  items = [],
  actors = [];
function mesh(parent, g, c, x, y, z, w = 1, h = 1, d = 1) {
  let m = new T.Mesh(
    g,
    typeof c === "object"
      ? c
      : (mats[c] ??= new T.MeshStandardMaterial({ color: c })),
  );
  parent.add(m);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const shape =
    (g) =>
    (a, c, ...r) =>
      mesh(a, g, c, ...r),
  box = shape(new T.BoxGeometry()),
  ball = shape(new T.SphereGeometry(0.5, 16, 12)),
  pole = shape(new T.CylinderGeometry(0.5, 0.5, 1, 12)),
  rock = shape(new T.DodecahedronGeometry(0.5, 1));
const brown = 0x63371e,
  gold = 0xe4ab47,
  red = 0xba3720,
  hair = 0x211915,
  skin = 0x874929,
  cream = 0xf1d5a0;
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneRig } from "three/examples/jsm/utils/SkeletonUtils.js";
let models,
  animations,
  frameStep = 0.016,
  altitude = 0,
  vertical = 0,
  attackUntil = 0;
const personBodyCache = new Map();
const personMatCache = new Map();
const readFloats = (s) =>
  new Float32Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
function decodeAnimations(tracks) {
  return Object.fromEntries(
    Object.entries(tracks).map(([name, list]) => [
      name,
      new T.AnimationClip(
        name,
        -1,
        list.map(
          ([bone, q, t, data]) =>
            new (q ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack)(
              bone + (q ? ".quaternion" : ".position"),
              readFloats(t),
              readFloats(data),
            ),
        ),
      ),
    ]),
  );
}
async function loadPeople() {
  setLoad(10, "Downloading core textures & character rigs…");
  // Kick off secondary chunk downloads in parallel right away so network overlaps CPU parsing.
  const secondaryPromise = Promise.all([
    loadPack("tex-ground"),
    loadPack("tex-arch"),
    loadPack("sky"),
    loadPack("head-arjun"),
    loadPack("head-priya"),
    loadPack("head-daniel"),
    loadPack("head-aisha"),
  ]);
  const tertiaryPromise = Promise.all([
    loadPack("flora-tree1"),
    loadPack("flora-tree2"),
    loadPack("flora-rocks"),
    loadPack("scenery-props"),
    loadPack("fauna-horse"),
    loadPack("fauna-cats"),
  ]);
  await Promise.all([loadPack("tex-core"), loadPack("chars-base")]);
  setLoad(20, "Decoding base textures & animations…");
  const groundSet = sheetsAsync(takeDataURL("earth.webp"), [
    [0, 0, 0.496, 0.496],
    [0.504, 0, 0.496, 0.496],
    [0, 0.505, 0.496, 0.495],
    [0.505, 0.505, 0.495, 0.495],
  ]);
  [meadow, dirt, granite, linen] = groundSet.list;
  const treeSet = sheetsAsync(takeDataURL("plants.webp"), [
    [0.455, 0, 0.545, 0.51],
    [0, 0.54, 0.48, 0.46],
    [0.48, 0.54, 0.52, 0.46],
  ]);
  [crown, reed, fern] = treeSet.list;
  horizon = new T.TextureLoader().load(takeDataURL("hills.webp"));
  horizon.wrapS = T.MirroredRepeatWrapping;
  initAtlasTerrain(takeDataURL("atlas.webp"));
  await Promise.all([groundSet.ready, treeSet.ready]);
  await yieldFrame();
  animations = decodeAnimations(JSON.parse(takeText("assets/clips.json")));
  await yieldFrame();
  setLoad(30, "Loading rigged human skeletons…");
  const loader = new GLTFLoader();
  const baseKeys = [
    "assets/Male.json",
    "assets/Female.json",
    "assets/SimpleParted.json",
    "assets/Long.json",
    "assets/Beard.json",
  ];
  models = [];
  for (const key of baseKeys) {
    models.push((await loader.parseAsync(takeText(key), "")).scene);
    await yieldFrame();
  }
  setLoad(44, "Loading high-res Rocketbox faces, PBR terrain & wildlife…");
  await secondaryPromise;
  await heads();
  setLoad(58, "Loaded Rocketbox PBR avatars…");
  await yieldFrame();
  await tertiaryPromise;
  await landscape();
  await yieldFrame();
  const sceneryFiles = [
    "field/island_tree_02.pack",
    "field/periwinkle_plant.pack",
    "field/grass_medium_01.pack",
    "field/rock_moss_set_02.pack",
    "field/tree_stump_01.pack",
    "field/wicker_basket_01.pack",
    "field/bananas.pack",
    "field/brass_pot_01.pack",
  ].map((k) => takeBytes(k));
  await loadScenery(T, packed, sceneryFiles);
  setLoad(74, "Loaded PBR textures, sky HDR & foliage…");
  await yieldFrame();
  await loadFauna();
  setLoad(86, "Loaded animated Marwari horse, tiger & lion…");
  await yieldFrame();
  setLoad(91, "Preparing villages, roads and audio…");
  start(false, true);
  await yieldFrame();
  // Pre-build the radar terrain chart in small yielded slices so frame 1 never stalls.
  setLoad(94, "Charting coastal & highland topography…");
  while (!chart) {
    terrainChartStep(48);
    await yieldFrame();
  }
  // Hide distant settlements/scenery before the first opening render & warm up shaders.
  updateDistricts?.({ x: 54, z: 3, vault: false }, quality);
  updateScenery?.({ x: 54, z: 3, vault: false }, quality);
  updateFestival?.({ x: 54, z: 3, vault: false }, 0, quality);
  updateWaysides?.({ x: 54, z: 3, vault: false }, quality);
  if (prefs.grade === 2 && !largeFrame && !pipeline) initPipeline();
  setLoad(97, "Compiling shaders…");
  await yieldFrame();
  // Warm up the exact render target used in gameplay so entering Play doesn't recompile shaders.
  if (pipeline) {
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(pipeline.renderTarget1);
    if (renderer.compileAsync) {
      try { await renderer.compileAsync(scene, cam); } catch {}
    } else {
      renderer.compile(scene, cam);
    }
    renderer.setRenderTarget(prevRT);
  }
  await yieldFrame();
  if (renderer.compileAsync) {
    try { await renderer.compileAsync(scene, cam); } catch {}
  } else {
    renderer.compile(scene, cam);
  }
  menu();
  setLoad(100, "Ready!");
}
function person(color) {
  let root = group(),
    player = color === 0x187079,
    f = [0xe88621, 0x7b2943, 0x863828, 0x37594f].includes(color),
    model = cloneRig(models[+f]);
  root.add(model);
  model.updateMatrixWorld();
  let bone = (n) => model.getObjectByName(n),
    head = bone("Head"),
    pelvis = bone("pelvis"),
    chest = bone("spine_03");
  model.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    m.castShadow = true;
    m.frustumCulled = false;
    if (!/superhero/i.test(m.name)) {
      m.visible = false;
      return;
    }
    const bodyKey = (f ? "F" : "M") + ":" + color + ":" + m.name;
    let cachedBody = personBodyCache.get(bodyKey);
    if (!cachedBody) {
      let g = m.geometry.clone(),
        pos = g.attributes.position,
        normal = g.attributes.normal,
        colors = [],
        cloth = [],
        c = new T.Color();
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i),
          h = y / (f ? 1.766 : 1.81),
          w = abs(x),
          exposed =
            (h > 0.864 && w < 0.063) || (w > (f ? 0.567 : 0.64) && h > 0.6),
          pad = 0;
        if (exposed) c.set(0xffffff);
        else {
          let boot = h < 0.21,
            pants = h < 0.531,
            belt = h < 0.588 && !pants;
          pad = boot ? 0.014 : pants ? 0.033 : belt ? 0.036 : 0.026;
          if (w > 0.29) pad = 0.018;
          pad += 0.006 * sin(y * 92 + x * 48 + z * 38);
          c.set(boot ? 0x40291e : pants ? 0xb99f79 : belt ? 0x613116 : color);
          if (
            abs(h - 0.55) < 0.008 ||
            abs(h - 0.212) < 0.006 ||
            (abs(w - 0.54) < 0.009 && h > 0.64)
          )
            c.set(0xe7ad49);
          pos.setXYZ(
            i,
            x + normal.getX(i) * pad,
            y + normal.getY(i) * pad,
            z + normal.getZ(i) * pad,
          );
        }
        colors.push(c.r, c.g, c.b);
        cloth.push(exposed ? 0 : 1, x * 2.5 + z * 1.1, y * 2.1);
      }
      // Preserve real smooth shoulders & collarbones; trim upper neck cleanly so Rocketbox head seats flush with zero spike!
      const keep = [];
      const ix = g.index.array;
      for (let k = 0; k < ix.length; k += 3) {
        let a = ix[k],
          b = ix[k + 1],
          d = ix[k + 2];
        let my = (pos.getY(a) + pos.getY(b) + pos.getY(d)) / 3;
        let mx = abs((pos.getX(a) + pos.getX(b) + pos.getX(d)) / 3);
        if (my > (f ? 1.54 : 1.581) && mx < 0.09) continue;
        if (my > (f ? 1.575 : 1.635)) continue;
        keep.push(a, b, d);
      }
      g.setIndex(keep);
      g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      g.setAttribute("tailor", new T.Float32BufferAttribute(cloth, 3));
      const mat = m.material.clone();
      mat.vertexColors = true;
      mat.roughness = 0.72;
      mat.metalness = 0.03;
      mat.customProgramCacheKey = () => "monsoon_person_cloth";
      mat.onBeforeCompile = (s) => {
        s.uniforms.fiber = { value: linen };
        s.vertexShader =
          "attribute vec3 tailor; varying vec3 cloth;\n" +
          s.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n cloth=tailor;",
          );
        s.fragmentShader =
          "uniform sampler2D fiber; varying vec3 cloth;\n" +
          s.fragmentShader.replace(
            "#include <map_fragment>",
            "vec3 skinTex=texture2D(map,vMapUv).rgb;float weave=texture2D(fiber,cloth.yz).g;float folds=sin(cloth.z*34.+sin(cloth.y*15.)*2.+cloth.y*5.);float trim=abs(fract(cloth.z*10.)-.5);float seam=(1.-smoothstep(.025,.078,trim))*smoothstep(.8,1.15,cloth.z);diffuseColor.rgb*=mix(skinTex,vec3((.33+weave*2.65)*(.94+.12*folds-.052*seam)),smoothstep(.12,.85,cloth.x));",
          );
      };
      cachedBody = { geo: g, mat };
      personBodyCache.set(bodyKey, cachedBody);
    }
    m.geometry = cachedBody.geo;
    m.material = cachedBody.mat;
  });
  const identity = player
    ? 0
    : f
      ? color === 0xe88621 || color === 0x37594f
        ? 1
        : 3
      : color === 0x717429
        ? 0
        : 2;
  const face = portraits[identity].clone();
  face.geometry.computeBoundingBox();
  // Measure real cylindrical neck-ring centroid (for aisha_formal, 0..0.22 is her chest V-tip, neck is 0.30..0.44!)
  const fp = face.geometry.attributes.position,
    fb = face.geometry.boundingBox,
    fh = fb.max.y - fb.min.y;
  const loFrac = identity === 3 ? 0.3 : 0.0,
    hiFrac = identity === 3 ? 0.44 : 0.14;
  let bX = 0,
    bZ = 0,
    bN = 0;
  for (let vi = 0; vi < fp.count; vi++) {
    const fy = fp.getY(vi);
    if (fy >= fb.min.y + fh * loFrac && fy <= fb.min.y + fh * hiFrac) {
      bX += fp.getX(vi);
      bZ += fp.getZ(vi);
      bN++;
    }
  }
  bX = bN ? bX / bN : 0;
  bZ = bN ? bZ / bN : 0;
  const targetH = identity === 1 ? 0.365 : identity === 3 ? 0.388 : identity === 0 ? 0.335 : 0.325;
  const scale = targetH / fh;
  face.scale.setScalar(scale);
  face.position.set(
    -bX * scale,
    (f ? 1.762 : identity === 0 ? 1.816 : 1.824) - fb.max.y * scale,
    (f ? -0.026 : identity === 0 ? -0.026 : -0.018) - bZ * scale,
  );
  model.add(face);
  model.updateMatrixWorld();
  head.attach(face);
  root.face = face;
  function anchor(b, y) {
    let child = group(model, 0, y);
    model.updateMatrixWorld();
    b.attach(child);
    return child;
  }
  root.body = anchor(chest, f ? 0.925 : 0.96);
  root.hand = group(bone("hand_r"), 0, 0.056, 0);
  root.hand.rotation.z = PI;
  let waist = anchor(pelvis, f ? 0.89 : 0.945);
  const coatKey = "coat:" + (player ? "P" : color);
  let coat = personMatCache.get(coatKey);
  if (!coat) {
    coat = new T.MeshStandardMaterial({
      color: player ? 0xffffff : color,
      map: player ? linen : getWeave(),
      roughness: 0.84,
      side: T.DoubleSide,
    });
    personMatCache.set(coatKey, coat);
  }
  form(
    waist,
    coat,
    [
      [-0.26, 0.3, 0.26],
      [-0.215, 0.29, 0.255],
      [-0.04, 0.265, 0.238],
      [0.135, 0.205, 0.19],
    ],
    0.047,
  );
  for (let y of [-0.232, -0.208])
    pole(waist, gold, 0, y, 0, 0.611, 0.009, 0.535);
  for (let i = 0; i < 5; i++) {
    let sash = pole(
      waist,
      i === 1 ? 0xe9b949 : 0xa65521,
      0,
      0.05 + i * 0.023,
      0,
      0.509 - i * 0.012,
      0.031,
      0.436 - i * 0.009,
    );
    sash.rotation.z = 0.056 * sin(i * 1.8);
  }
  // Clean body-hugging collar trim band + subtle diagonal royal silk sash resting on torso (zero floating bib!)
  let wrap = anchor(chest, f ? 1.455 : 1.495);
  const shawlColor = player ? 0xbc3211 : f ? 0x8f2419 : 0x7d2317;
  const shawlKey = "shawl:" + shawlColor;
  let shawlMat = personMatCache.get(shawlKey);
  if (!shawlMat) {
    shawlMat = new T.MeshStandardMaterial({
      color: shawlColor,
      map: getWeave(),
      roughness: 0.86,
      side: T.DoubleSide,
    });
    personMatCache.set(shawlKey, shawlMat);
  }
  let goldTrim = personMatCache.get("goldTrim");
  if (!goldTrim) {
    goldTrim = new T.MeshStandardMaterial({
      color: gold,
      metalness: 0.86,
      roughness: 0.26,
    });
    personMatCache.set("goldTrim", goldTrim);
  }
  // Sleek snug collar trim hugging the real neckline (flush thin gold trim on hero, zero thick floating ring!)
  const collarY = identity === 3 ? 0.028 : f ? 0.038 : player ? 0.032 : 0.054,
    cRx = identity === 3 ? 0.064 : f ? 0.061 : player ? 0.072 : 0.075,
    cRz = identity === 3 ? 0.06 : f ? 0.057 : player ? 0.068 : 0.071;
  tube(
    wrap,
    player ? goldTrim : shawlMat,
    player ? 0.0085 : f ? 0.011 : 0.013,
    Array.from({ length: 22 }, (_, i) => {
      let a = (i * PI * 2) / 21;
      return [
        cRx * cos(a),
        collarY - 0.01 * sin(a),
        cRz * sin(a) - (f ? 0.022 : 0.016),
      ];
    }),
  );
  // A folded cloth neckline bridges the independent head rig and tunic.
  form(wrap, shawlMat, [
    [-.025,.127,.097,-.012],[.006,.142,.124,-.012],
    [.024,.137,.115,-.014],[collarY+.008,cRx+.02,cRz+.016,-.016]
  ],.018);
  if (!player) {
    tube(
      wrap,
      goldTrim,
      0.0045,
      Array.from({ length: 22 }, (_, i) => {
        let a = (i * PI * 2) / 21;
        return [
          (cRx + 0.018) * cos(a),
          collarY - 0.008 * sin(a) - 0.01,
          (cRz + 0.018) * sin(a) - (f ? 0.022 : 0.014),
        ];
      }),
    );
  }
  if (!f && !player) {
    tube(wrap, shawlMat, 0.02, [
      [-0.145, 0.02, -0.02],
      [-0.11, -0.07, 0.135],
      [0.03, -0.24, 0.155],
      [0.145, -0.33, 0.095],
    ]);
    tube(wrap, goldTrim, 0.005, [
      [-0.142, 0.025, -0.006],
      [-0.106, -0.066, 0.151],
      [0.032, -0.236, 0.172],
      [0.14, -0.325, 0.11],
    ]);
  }
  // GPU vertex-shader fluttering crimson-gold royal cape (matches loading_art.jpg & loading_art_2.jpg!)
  const uCape = { value: new T.Vector3(0, 0, 0) };
  let capeOpts = {
    color: 0x801b0e,
    map: getWeave(),
    roughness: 0.72,
    side: T.DoubleSide,
  };
  if (player) {
    // Organic flared silk cape texture with vertical folds, subtle royal border & alpha-trimmed edges (zero stiff rectangle!)
    const cc = document.createElement("canvas"); cc.width = 1024; cc.height = 1024;
    const ca = cc.getContext("2d");
    ca.scale(4,4);
    ca.save();
    ca.beginPath();
    ca.moveTo(74, 0);
    ca.lineTo(182, 0);
    ca.quadraticCurveTo(212, 130, 244, 244);
    ca.quadraticCurveTo(192, 232, 168, 252);
    ca.quadraticCurveTo(128, 238, 88, 252);
    ca.quadraticCurveTo(64, 232, 12, 244);
    ca.quadraticCurveTo(44, 130, 74, 0);
    ca.closePath();
    ca.clip();
    const gSilk = ca.createLinearGradient(0, 0, 256, 0);
    gSilk.addColorStop(0, "#751610");
    gSilk.addColorStop(0.22, "#ae2616");
    gSilk.addColorStop(0.38, "#6e130c");
    gSilk.addColorStop(0.54, "#be2e1a");
    gSilk.addColorStop(0.7, "#6e130c");
    gSilk.addColorStop(0.86, "#aa2415");
    gSilk.addColorStop(1, "#66120c");
    ca.fillStyle = gSilk; ca.fillRect(0, 0, 256, 256);
    // Warm golden embroidered trim running right along the hem & side edges
    ca.strokeStyle = "#e6b450"; ca.lineWidth = 7;
    ca.beginPath();
    ca.moveTo(14, 236); ca.quadraticCurveTo(66, 224, 88, 244);
    ca.quadraticCurveTo(128, 230, 168, 244); ca.quadraticCurveTo(190, 224, 242, 236);
    ca.stroke();
    // Gold thread, paired vines and a row of hand-drawn lotus motifs.
    ca.lineWidth = .85;
    for (const side of [-1,1]){
      for (const gap of [0,3.5]) {
        ca.beginPath();ca.moveTo(128+side*(49-gap),0);
        ca.quadraticCurveTo(128+side*(80-gap),136,128+side*(109-gap),237);ca.stroke();
      }
    }
    for(let x=42;x<=216;x+=21.5) {
      ca.save();ca.translate(x,223);
      for(let j=-2;j<=2;j++){
        ca.save();ca.rotate(j*.51);ca.beginPath();ca.moveTo(0,0);
        ca.quadraticCurveTo(-3.2,-4,0,-10);ca.quadraticCurveTo(3.2,-4,0,0);ca.stroke();ca.restore();
      }
      ca.restore();
    }
    for(let y=0;y<1024;y++){
      ca.fillStyle=y%4===0?"#ffcb7217":"#1d080828";
      ca.fillRect(0,y*.25,256,.1);
    }
    ca.restore();
    const cTex = new T.CanvasTexture(cc); cTex.colorSpace = T.SRGBColorSpace; cTex.anisotropy=8;
    const ec = document.createElement("canvas"); ec.width = 256; ec.height = 256;
    const ea = ec.getContext("2d");
    ea.fillStyle = "#000"; ea.fillRect(0, 0, 256, 256);
    ea.strokeStyle = "#7a5216"; ea.lineWidth = 6;
    ea.beginPath();
    ea.moveTo(14, 236); ea.quadraticCurveTo(66, 224, 88, 244);
    ea.quadraticCurveTo(128, 230, 168, 244); ea.quadraticCurveTo(190, 224, 242, 236);
    ea.stroke();
    const eTex = new T.CanvasTexture(ec); eTex.colorSpace = T.SRGBColorSpace;
    capeOpts = {
      color: 0xffffff,
      map: cTex,
      alphaTest: 0.4,
      transparent: false,
      emissive: 0xffffff,
      emissiveMap: eTex,
      emissiveIntensity: 0.075,
      roughness: 0.82,
      metalness: 0.1,
      side: T.DoubleSide,
    };
  }
  const capeMat = new T.MeshStandardMaterial(capeOpts);
  capeMat.customProgramCacheKey = () => "monsoon_cape";
  capeMat.onBeforeCompile = (sh) => {
    sh.uniforms.uCape = uCape;
    sh.vertexShader =
      "uniform vec3 uCape;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n float vC=clamp(-position.y,0.,1.2); float spd=uCape.y; float rd=uCape.z; float tC=uCape.x; transformed.z-=vC*(.18+spd*.44+rd*.44)+.065*vC*sin(tC*(3.9+spd*3.2)+position.y*6.2+position.x*9.); transformed.x+=vC*(.12*sin(tC*2.9+position.y*4.2)+rd*.09*sin(tC*1.9)); transformed.y+=rd*.14*vC*vC; transformed.z+=.03*vC*cos(position.x*14.);",
      );
  };
  let cape = mesh(
    wrap,
    new T.PlaneGeometry(player ? 0.62 : 0.28, player ? 1.08 : 0.92, player ? 54 : 16, 22).translate(player ? 0.03 : 0.06, player ? -0.54 : -0.46, player ? -0.22 : -0.145),
    capeMat,
    0,
    0,
    0,
  );
  {
    const pos = cape.geometry.attributes.position;
    for (let i=0;i<pos.count;i++) {
      const x=pos.getX(i), y=pos.getY(i);
      pos.setZ(i,pos.getZ(i)+.016*sin(x*52+y*1.7)+.007*sin(x*91-y*2.4));
    }
    cape.geometry.computeVertexNormals();
  }
  cape.userData.uCape = uCape;
  root.cape = cape;
  let mix = new T.AnimationMixer(model),
    current,
    actions = {},
    rideApplied = false,
    savedLegs = [];
  let footSaved = [];
  root.applyFeetSlope = (ang) => {
    if (abs(ang) < 0.01) return;
    for (let n of ["foot_l", "foot_r"]) {
      const fb = bone(n);
      if (fb) {
        footSaved.push([fb, fb.quaternion.clone()]);
        fb.rotateX(ang);
      }
    }
  };
  // Invisible rigs do not need a full skeleton traversal each render.
  const updateRig=root.updateMatrixWorld;
  root.updateMatrixWorld=function(force){
    if(this.visible)updateRig.call(this,force);
  };
  root.pose = (u, s, ride) => {
    if (footSaved.length) {
      footSaved.forEach(([b, q]) => b.quaternion.copy(q));
      footSaved.length = 0;
    }
    if (rideApplied) {
      savedLegs.forEach(([b, q]) => b.quaternion.copy(q));
      savedLegs.length = 0;
      rideApplied = false;
    }
    if (!player && dist(root.position, p) > 52) {
      root.visible = false;
      return;
    }
    if (!player) root.visible = true;
    let moving = s > 0.18,
      swimming = player && p.mode === "foot" && floor(p.x, p.z) < -0.55;
    let name =
      player && time < action && time > attackUntil && !ride && !moving
        ? "Interact"
        : ride
          ? "Sitting_Idle_Loop"
          : swimming
            ? moving
              ? "Swim_Fwd_Loop"
              : "Swim_Idle_Loop"
            : player && altitude > 0.03
              ? "Jump_Loop"
              : player && keys.control
                ? moving
                  ? "Crouch_Fwd_Loop"
                  : "Crouch_Idle_Loop"
                : player && attackUntil > time
                  ? weapon === 1 || weapon === 2
                    ? "Sword_Attack"
                    : "Punch_Jab"
                  : moving
                    ? !player || keys.c
                      ? "Walk_Loop"
                      : keys.shift
                        ? "Sprint_Loop"
                        : "Jog_Fwd_Loop"
                    : root.talking
                      ? "Idle_Talking_Loop"
                      : "Idle_Loop";
    let a = (actions[name] ??= mix.clipAction(animations[name]));
    if (current !== a) {
      current?.fadeOut(0.16);
      a.reset().play();
      if (current) a.fadeIn(0.16);
      current = a;
    }
    a.timeScale =
      name === "Jog_Fwd_Loop"
        ? 1.18
        : name === "Sprint_Loop"
          ? 1.1
          : name === "Walk_Loop"
            ? 1.06
            : 1;
    mix.update(frameStep);
    let sec = performance.now() * 0.001,
      blink = max(0, cos(sec * 1.65 + identity)) ** 170;
    for (let [key, index] of Object.entries(face.morphTargetDictionary)) {
      face.morphTargetInfluences[index] = key.includes("eyeBlink")
        ? blink
        : key === "jawOpen"
          ? root.talking
            ? 0.18 + 0.16 * sin(sec * 19)
            : 0.01
          : key.includes("Smile")
            ? root.talking && p.honor >= 0
              ? 0.28
              : 0.04
            : key === "browInnerUp"
              ? 0.14 + 0.09 * sin(sec * 3)
              : 0;
    }
    if (swimming && head) {
      model.position.y = 0;
      model.updateMatrixWorld(true);
      const hPos = head.getWorldPosition(new V());
      const desired = (moving ? 0.34 : 0.42) + 0.05 * sin(time * 3.1);
      model.position.y += clamp(desired - hPos.y, -0.3, 1.45);
      model.position.z = 0;
    } else if (!ride) {
      model.position.y = 0;
      model.position.z = 0;
    }
    const handling=player && !swimming && !blocking && weapon<3 && !cut;
    if (ride || handling) {
      if(ride){
      model.position.y = 0.898 - pelvis.position.y;
      // Neutralize the sitting clip's backward hip translation in rider space.
      model.position.z = 0;
      model.position.z = -root.worldToLocal(pelvis.getWorldPosition(new V())).z;
      }
      const invRoot = root.getWorldQuaternion(new T.Quaternion());
      function align(part, end, x, y, z) {
        const b = bone(part),
          tip = bone(end);
        if (!b || !tip) return;
        savedLegs.push([b, b.quaternion.clone()]);
        const target = new V(x, y, z)
          .normalize()
          .applyQuaternion(invRoot)
          .applyQuaternion(
            b.parent.getWorldQuaternion(new T.Quaternion()).invert(),
          );
        const current = tip.position
          .clone()
          .normalize()
          .applyQuaternion(b.quaternion);
        b.quaternion.premultiply(
          new T.Quaternion().setFromUnitVectors(current, target),
        );
      }
      if(ride) for (let side of ["l", "r"]) {
        let s = side === "l" ? 1 : -1;
        align("thigh_" + side, "calf_" + side, 0.27 * s, -0.19, 0.274);
        align("calf_" + side, "foot_" + side, 0.026 * s, -0.435, -0.13);
        align("foot_" + side, "ball_" + side, 0.038 * s, -0.055, 0.17);
        if(handling && (side==="r" || (!weapon && aiming)))continue;
        align("upperarm_" + side, "lowerarm_" + side, 0.046 * s, -0.24, 0.12);
        align("lowerarm_" + side, "hand_" + side, -0.125 * s, -0.105, 0.214);
      }
      if(handling){
        const strike=clamp(1-(attackUntil-time)/.48,0,1);
        const reach=sin(strike*PI);
        const raised=aiming || attackUntil>time;
        if(weapon===0 && raised){
          align("upperarm_r","lowerarm_r",-.13,-.06,.31);
          align("lowerarm_r","hand_r",.05,.045,.29);
          align("upperarm_l","lowerarm_l",.12,-.10,.20);
          align("lowerarm_l","hand_l",-.32,.12,-.06+reach*.23);
        }else if(weapon===2 && raised){
          align("upperarm_r","lowerarm_r",-.13,-.25,.03+.37*reach);
          align("lowerarm_r","hand_r",.04,.12,.27);
        }else if(ride || (weapon!==1 && !raised)){
          align("upperarm_r","lowerarm_r",-.12,-.26,.04);
          align("lowerarm_r","hand_r",-.055,-.12,.26);
        }
        // Keep the grip on the animated palm without inheriting wrist roll.
        const held=gear[weapon];
        if(held){
          const grip=root.hand.getWorldQuaternion(new T.Quaternion()).invert().multiply(invRoot);
          const angle=weapon===0 ? (raised ? pitch*.55 : .26)
            : weapon===2 ? (raised ? -.92 : -2.65)
            : (raised ? 1.62+reach*.55 : 2.85);
          held.quaternion.copy(grip).multiply(new T.Quaternion().setFromEuler(
            new T.Euler(angle,0,weapon===0 ? (raised ? -.11 : .55) : .17)
          ));
        }
      }
      rideApplied = true;
    } else model.position.set(0, 0, 0);
    cape.userData.uCape.value.set(time, s, ride ? 1 : 0);
  };
  return root;
}

const faunaLibrary = {};
async function loadFauna() {
  const entries = [
    ["horse", "field/horse.pack"],
    ["tiger", "field/tiger.pack"],
    ["lion", "field/lion.pack"],
  ];
  await Promise.all(
    entries.map(async ([kind, key]) => {
      const data = takeBytes(key);
      const asset = await packed.parseAsync(data.buffer, "");
        asset.scene.traverse((m) => {
          if (!m.isMesh) return;
          const mat = m.material;
          mat.map.anisotropy = 4;
          mat.roughness = 0.72;
          if (mat.name === "horse_bay_01") mat.color.setHex(0xb89e90);
          if (mat.name === "animal_tiger") mat.color.setHex(0xe8d6b9);
          if (mat.name === "animal_lion") mat.color.setHex(0xd1b28d);
          m.frustumCulled = false;
        });
        faunaLibrary[kind] = asset;
      },
    ),
  );
}
function animalRig(kind) {
  const asset = faunaLibrary[kind],
    o = group(),
    slopeFrame = group(o),
    axis = group(slopeFrame),
    model = cloneRig(asset.scene);
  axis.add(model);
  axis.rotation.x = -PI / 2;
  axis.scale.setScalar({ horse: 0.395, lion: 0.389, tiger: 0.415 }[kind]);
  if (kind === "horse") axis.position.z = -0.244;
  model.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    if (m.material.name === "blanket_maur_01") o.cloth = m;
  });
  const mixer = new T.AnimationMixer(model),
    actions = {};
  for (let clip of asset.animations)
    actions[clip.name] = mixer.clipAction(clip);
  let last;
  o.animate = (clip, period, dt) => {
    // Fit the fore and rear contact planes to the actual ground without moving
    // the actor's collision center. Limit the angle on ledges and bridges.
    const mount = kind === "horse",
      groundAt = mount ? floor : height,
      r = mount ? 0.63 : 0.54;
    const { x, z } = o.position,
      dx = r * sin(o.rotation.y),
      dz = r * cos(o.rotation.y);
    const front = groundAt(x + dx, z + dz),
      back = groundAt(x - dx, z - dz);
    const gradient = clamp(Math.atan2(front - back, 2 * r), -0.54, 0.54);
    const bank = clamp(
      Math.atan2(groundAt(x + dz, z - dx) - groundAt(x - dz, z + dx), 2 * r),
      -0.2,
      0.2,
    );
    slopeFrame.rotation.x = T.MathUtils.damp(
      slopeFrame.rotation.x,
      -gradient,
      15,
      dt,
    );
    slopeFrame.rotation.z = T.MathUtils.damp(
      slopeFrame.rotation.z,
      bank,
      14,
      dt,
    );
    slopeFrame.position.y = T.MathUtils.damp(
      slopeFrame.position.y,
      clamp(0.5 * (front + back) - o.position.y, -0.06, 0.11),
      12,
      dt,
    );
    const a = actions[clip];
    if (last !== a) {
      a.reset().play();
      if (last) {
        last.fadeOut(0.16);
        a.fadeIn(0.16);
      }
      last = a;
    }
    a.timeScale = a.getClip().duration / period;
    mixer.update(dt);
  };
  return o;
}
const _seatTmp = new V();
function mount() {
  const horse = animalRig("horse");
  const anchor = horse.getObjectByName("prop_rider");
  horse.seatHeight = () => {
    if (!anchor) return 0.68;
    const pos = horse.worldToLocal(anchor.getWorldPosition(_seatTmp));
    return clamp(pos.y - 0.79, 0.57, 0.9);
  };
  contact(horse, 1.28, 2.54);
  horse.pose = (stride) => {
    const gait =
      stride < 0.05
        ? "idle"
        : abs(horseSpeed) < 4
          ? "walk"
          : abs(horseSpeed) > 10
            ? "run"
            : "trot";
    horse.animate(
      gait,
      { idle: 3.8, walk: 0.9, trot: 0.54, run: 0.39 }[gait],
      frameStep,
    );
  };
  return horse;
}

function ship() {
  let o = group();
  const hullMat = new T.MeshStandardMaterial({
    color: 0x4b2a16,
    map: granite,
    roughness: 0.78,
  });
  const deckMat = new T.MeshStandardMaterial({
    color: 0x764928,
    roughness: 0.85,
  });
  const brassB = new T.MeshStandardMaterial({
    color: 0xdca444,
    metalness: 0.85,
    roughness: 0.28,
  });
  // Curved teak hull loft with raised graceful prow & stern
  const hHull = form(o, hullMat, [
    [-3.1, 0.04, 0.08, 0.55],
    [-2.5, 0.34, 0.26, 0.18],
    [-1.4, 0.74, 0.46, 0],
    [0, 0.94, 0.52, -0.02],
    [1.4, 0.78, 0.46, 0],
    [2.5, 0.38, 0.28, 0.22],
    [3.15, 0.05, 0.08, 0.72],
  ]);
  hHull.rotation.x = PI / 2;
  hHull.position.y = 0.02;
  // Dark interior deck, thwarts (rowing benches), gunwales, rudder & prow finial
  box(o, deckMat, 0, 0.36, 0, 1.32, 0.08, 3.8);
  for (let zt of [-1.2, -0.2, 0.9])
    box(o, hullMat, 0, 0.5, zt, 1.56, 0.09, 0.32);
  for (let s of [-1, 1]) box(o, hullMat, s * 0.76, 0.52, 0, 0.12, 0.22, 4.3);
  box(o, hullMat, 0, 0.05, -2.95, 0.1, 0.85, 0.55);
  ball(o, brassB, 0, 0.82, 3.12, 0.16, 0.2, 0.16);
  // Mast, yardarm, stays/rigging & bow lantern
  pole(o, hullMat, 0, 2.95, 0.75, 0.11, 5.5, 0.11);
  tube(o, 0x3b2a1e, 0.014, [
    [0, 5.5, 0.75],
    [0, 0.85, 2.95],
  ]);
  tube(o, 0x3b2a1e, 0.012, [
    [0, 5.5, 0.75],
    [-0.72, 0.6, -1.6],
  ]);
  tube(o, 0x3b2a1e, 0.012, [
    [0, 5.5, 0.75],
    [0.72, 0.6, -1.6],
  ]);
  const yard = pole(o, hullMat, -0.65, 3.7, 0.55, 0.055, 4.9, 0.055);
  yard.rotation.set(0.24, 0, 0.54);
  // Curved billowing lateen sail
  const sg = new T.PlaneGeometry(3.2, 3.8, 12, 12);
  const sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    let x = sp.getX(i),
      y = sp.getY(i),
      u = (x + 1.6) / 3.2,
      v = (y + 1.9) / 3.8;
    // Taper to triangular lateen sail with natural wind belly
    let tx = x * (1 - v * 0.88);
    let tz = 0.52 * sin(u * PI) * sin(v * PI) + (1 - v) * 0.12;
    sp.setXYZ(i, tx - 0.95 + v * 0.9, y + 3.45, tz + 0.55);
  }
  sg.computeVertexNormals();
  mesh(
    o,
    sg,
    new T.MeshStandardMaterial({
      color: 0xf2dfc0,
      map: getWeave(),
      roughness: 0.88,
      side: T.DoubleSide,
    }),
    0,
    0,
    0,
  );
  // Warm bow brass lantern glow
  const bl = new T.Mesh(
    new T.SphereGeometry(0.09, 8, 8),
    new T.MeshBasicMaterial({ color: 0xffd27a }),
  );
  bl.position.set(0, 1.05, 2.7);
  o.add(bl);
  return o;
}
const kingsDeck = 4.95;
function heart(x, z) {
  const ground = riverTerrain(x,z);
  // Grade both banks to the planks, across the full rideable width.
  const dx = abs(x-37), south = abs(z-48)<6, lateral = south ? abs(z-48) : abs(z);
  if (dx<6 || dx>=12 || lateral>=6) return ground;
  const approach = south ? clamp((dx-6.5)/5.5,0,1) : T.MathUtils.smoothstep(dx,6.75,12);
  const blend = (1-approach) *
                (1-T.MathUtils.smoothstep(lateral,2.55,6));
  const deck = south ? riverTerrain(x<37?30.5:43.5,48) : kingsDeck;
  return T.MathUtils.lerp(ground,deck,blend);
}
function riverTerrain(x, z) {
  let island = 10 - hypot(x + 69, z),
    coast =
      x +
      40 +
      clamp((abs(z) - 10) / 25, 0, 1) * (6 * sin(z * 0.14) + 3 * cos(z * 0.31));
  if (coast < 4) return max(-5, min(1.55, max(island, coast) * 0.42));
  let h =
    1.68 +
    min(1, (coast - 4) / 20) *
      max(0, 1 - abs(x - 19) / 51) *
      (5 + min(1, abs(z) / 25) * (3 + 2 * sin(x * 0.28) + 2 * cos(z * 0.34)));
  h +=
    clamp((abs(z) - 17) / 27, 0, 1) *
      clamp((x + 36) / 30, 0, 1) *
      (8 +
        4 * sin(x * 0.11) +
        4 * cos(z * 0.137) +
        2 * cos(0.21 * x + 0.19 * z)) +
    clamp((x - 103) / 25, 0, 1) * (9 + 5 * cos(z * 0.17));
  h = T.MathUtils.lerp(h, 8, clamp((12 - hypot(x + 13, z + 65)) / 5, 0, 1));
  for (let i of [0, 1, 2, 3, 5]) {
    let site = sites[i],
      d = (x - site.x) ** 2 + (z - site.z) ** 2;
    if (d < 324)
      h = T.MathUtils.lerp(
        h,
        [7, 10, 11, 14, 0, 12][i],
        clamp((18 - Math.sqrt(d)) / 8, 0, 1),
      );
  }
  let bend =
    clamp((abs(z) - 8) / 24, 0, 1) *
    clamp((abs(z - 48) - 5) / 14, 0, 1) *
    5 *
    sin(z * 0.12);
  if(x>103 && abs(z)<39){
    const ramp=clamp((x-103)/43,0,1);
    h=T.MathUtils.lerp(h,1.68+3.9*ramp,clamp((39-abs(z))/13,0,1));
  }
  return h - max(0, 1 - abs(x - 37 - bend) / 6) * (h + 2);
}
function floor(x, z) {
  if (x > -114 && x < -93 && abs(z-125)<1.46 && p?.mode !== "boat") return max(.63,surface(x,z));
  if (p?.vault && abs(x - 310) < 11 && abs(z + 220) < 11) return camps[8].h - 9;
  if (abs(x - 37) < 6.5 && abs(z - 48) < 2.5) return bridgeY(x);
  return abs(x - 37) < 6.5 && abs(z) < 2.4
    ? kingsDeck
    : surface(x, z);
}
function surface(x, z) {
  if (abs(x) < 144 && abs(z) < 96) return height(x, z);
  let X = 3 * Math.floor(x / 3),
    Z = 3 * Math.floor(z / 3),
    u = (x - X) / 3,
    v = (z - Z) / 3;
  let a = height(X, Z),
    b = height(X + 3, Z),
    c = height(X, Z + 3),
    d = height(X + 3, Z + 3);
  return u + v < 1
    ? a + (b - a) * u + (c - a) * v
    : d + (b - d) * (1 - v) + (c - d) * (1 - u);
}
function noise() {
  let c = document.createElement("canvas");
  c.width = c.height = 512;
  let a = c.getContext("2d");
  a.fillStyle = "#ccc";
  a.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 47000; i++) {
    let w = R() ** 5 * 11 + 1;
    a.fillStyle = R() > 0.5 ? "#fff3" : "#170c0622";
    a.fillRect(R() * 512, R() * 512, w, w * 0.65);
  }
  let t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
const camps = [
  [-26, 0, "Port market"],
  [63, 0, "Royal road"],
  ...sites.map((s) => [s.x, s.z, s.name]),
  [310, -220, "Ivory Fort"],
  [580, -710, "Rain terraces"],
  [920, -420, "Kingswell"],
  [1500, -1230, "Eastern citadel"],
  [1270, 170, "Wind gate"],
  [1800, 900, "Red palace"],
  [910, 740, "Lotus fields"],
  [460, 1340, "High pass"],
  [220, 450, "Copper village"],
  [170, -1530, "Tea hills"],
  [-610, 430, "Conch haven"],
  [-1310, -340, "Pearl island"],
  [-1450, 1240, "Beacon isle"],
].map(([x, z, name], id) => ({ x, z, name, id })).concat(extraCamps, settlements);
const seaLanes = [
  [-40, 0, -610, 430],
  [-610, 430, -1450, 1240],
  [-40, 0, -1310, -340],
  [-1310, -340, -610, 430],
  [-1310, -340, -1450, 1240],
  ...extraSeaLanes,
];
const lanes = [
  [116, -48, 310, -220],
  [122, 31, 220, 450],
  [81, 48, 220, 450],
  [69, -63, 310, -220],
  [-13, -61, 170, -1530],
  [310, -220, 580, -710],
  [580, -710, 920, -420],
  [920, -420, 310, -220],
  [580, -710, 170, -1530],
  [920, -420, 1500, -1230],
  [1500, -1230, 1270, 170],
  [920, -420, 1270, 170],
  [1540, 480, 1540, 570],
  [1540, 570, 1800, 900],
  [1800, 900, 910, 740],
  [910, 740, 460, 1340],
  [460, 1340, 220, 450],
  [220, 450, 910, 740],
  [220, 450, 310, -220],
  [12, 63, 220, 450],
  [116, -48, 122, 31],
  ...extraLanes.filter(([a,b,c,d])=>!(a===360 && b===0 && c===680 && d===0)),
  ...eastRoads,
  ...seaLanes,
];
// The widest road query used by a terrain tile is 9 units. Only test
// segments whose bounds intersect the tile expanded by that amount.
const roadSegments=lanes.map(([a,b,c,f])=>({
  a,b,dx:c-a,dz:f-b,len2:(c-a)**2+(f-b)**2,
  left:min(a,c),right:max(a,c),top:min(b,f),bottom:max(b,f)
}));
function trailDist(x, z, segments=roadSegments) {
  // The east edge of the temple overlaps the first streamed terrain tile.
  // Respect local roads there as well as the long-distance route network.
  let d = abs(x)<155 && abs(z)<105 ? road(x,z)**2 : Infinity;
  for (const {a,b,dx,dz,len2} of segments) {
    const u = clamp(((x - a) * dx + (z - b) * dz) / len2, 0, 1);
    d = min(d, (x - a - u * dx) ** 2 + (z - b - u * dz) ** 2);
  }
  return Math.sqrt(d);
}
function wild(x, z) {
  let shore = x + 40 + 108 * sin(z * 0.009) + 42 * cos(z * 0.023);
  if (x < 0) {
    for (let i = 18; i < camps.length; i++) {
      if (i > 20 && i !== 23) continue;
      let a = camps[i];
      const rad = i === 23 ? 38 : 143;
      const wob = i === 23 ? 6 : 22;
      shore = max(
        shore,
        rad + wob * cos(z * 0.061) - Math.sqrt((x - a.x) ** 2 + (z - a.z) ** 2),
      );
    }
  }
  let mountain = (1 + cos(x * 0.007 + z * 0.004)) * 0.5,
    fold =
      sin(x * 0.024) +
      sin(z * 0.028) +
      0.45 * sin(x * 0.056 - z * 0.037) +
      0.1 * cos(x * 0.16 + z * 0.123);
  let h = min(shore * 0.32, 11 + mountain * (51 + fold * 13) + fold * 3);
  let river = abs(x - 37 - 52 * sin(z * 0.009) - 24 * sin(z * 0.016));
  if (x > -65) h = min(h, (river - 9) * 0.63);
  if (x > 450 && x < 950 && z > 30 && z < 510)
    h = min(h, (hypot(x - 714, z - 264) - 106 + 13 * sin(z * 0.043)) * 0.34);
  return max(-7, h);
}
for (let a of camps.slice(8)) {
  if (a.id === 23) a.h = 4.2;
  else if (a.id === 21) a.h = max(wild(a.x, a.z), 2.8);
  else if (a.id === 24) a.h = max(min(wild(a.x, a.z), 6.2), 4.0);
  else if (a.id === 39 || (a.id >= 25 && a.id <= 28)) a.h = 5.2;
  else if (a.id >= 33 && a.id < 40) a.h = plateau(a.x,a.z);
  else a.h = max(wild(a.x, a.z), a.id === 8 ? 23 : 4);
}
function plateau(x,z) {
  return 17 + 5*sin(x*.009 + 1.2*cos(z*.017)) + 4*cos(z*.013 - sin(x*.021))
    + 2*sin(x*.032 + z*.024) + 1.4*cos(x*.05 - z*.033);
}
const outerCamps = camps.slice(8);
// Interpolate along the new trade roads, with flat landings at the endpoints.
// Bound each blend to a corridor so the surrounding ridges retain their relief.
const tradeGrades=eastRoads.flatMap(([x,z,u,v])=>{
  const a=outerCamps.find(t=>t.x===x && t.z===z);
  const b=outerCamps.find(t=>t.x===u && t.z===v);
  if(!(a?.id>=45 || b?.id>=45))return [];
  const len=hypot(u-x,v-z);
  return [{x,z,dx:(u-x)/len,dz:(v-z)/len,len,start:a?.h??T.MathUtils.lerp(wild(x,z),plateau(x,z),.76),
    end:b?.h??T.MathUtils.lerp(wild(u,v),plateau(u,v),.76),left:min(x,u)-64,right:max(x,u)+64,
    top:min(z,v)-64,bottom:max(z,v)+64}];
});
function height(x, z) {
  let edge = max(abs(x) - 144, abs(z) - 96);
  if (edge <= 0) return heart(x, z);
  let h = wild(x, z);
  // Smooth straight East-West Royal Highway grading outside core heart(x,z)
  if (x > 120 && x < 1480 && abs(z) < 65) {
    const hwBlend = clamp((65 - abs(z)) / 49, 0, 1) * clamp((1480 - x) / 60, 0, 1) * clamp((x - 120) / 40, 0, 1);
    const hwY = 5.2 + 0.65 * sin(x * 0.004);
    h = T.MathUtils.lerp(h, hwY, hwBlend * hwBlend * (3 - 2 * hwBlend));
  }
  if (edge < 80) h = T.MathUtils.lerp(heart(x, z), h, edge / 80);
  // Blend rolling farmland into the eastern foothills, keeping grades rideable.
  if(x>1170 && abs(z)<1260){
    const mix = clamp((x-1170)/230,0,1)*clamp((1260-abs(z))/450,0,1);
    h = T.MathUtils.lerp(h,plateau(x,z),mix*mix*(3-2*mix));
  }
  if(x>590 && x<770 && abs(z)<84){
    const k=clamp((90-abs(x-680))/26,0,1)*clamp((84-abs(z))/22,0,1);
    h=T.MathUtils.lerp(h,5.2,k*k*(3-2*k));
  }
  if(abs(x-1030)<69 && abs(z)<54){
    const k=clamp((69-abs(x-1030))/21,0,1)*clamp((54-abs(z))/21,0,1);
    h=T.MathUtils.lerp(h,5.2,k*k*(3-2*k));
  }
  if(z>650 || z< -260)for(const g of tradeGrades){
    if(x<g.left || x>g.right || z<g.top || z>g.bottom)continue;
    const along=clamp((x-g.x)*g.dx+(z-g.z)*g.dz,0,g.len);
    const lateral=hypot(x-g.x-g.dx*along,z-g.z-g.dz*along);
    const w=clamp((64-lateral)/48,0,1);
    const t=clamp((along-46)/max(1,g.len-92),0,1);
    const grade=g.start+(g.end-g.start)*t*t*(3-2*t);
    h=T.MathUtils.lerp(h,grade,w*w*(3-2*w));
  }
  for (let a of outerCamps) {
    const rMax = a.id>=33 ? 76 : a.id === 21 ? 22 : a.id === 23 ? 32 : 50;
    const rSpan = a.id === 21 ? 10 : a.id === 23 ? 14 : 23;
    if (abs(x - a.x) > rMax || abs(z - a.z) > rMax) continue;
    h = T.MathUtils.lerp(
      h,
      a.h,
      clamp((rMax - hypot(x - a.x, z - a.z)) / rSpan, 0, 1),
    );
  }
  return h;
}
const travelRingGeometry=new T.TorusGeometry(.55,.055,8,24);
const chunks = new Map(),
  roadsides = [],
  trunk = forestTrunk(),
  bark = new T.MeshStandardMaterial({ color: 0x503725 });
// Bake forks into a single instanced mesh so a forest needs no extra branch draws.
function forestTrunk(){
  const main=new T.CylinderGeometry(.155,.47,1,9,6,true);
  const pos=main.attributes.position;
  for(let i=0;i<pos.count;i++){
    const h=pos.getY(i)+.5;
    pos.setX(i,pos.getX(i)+.26*sin(h*5));
    pos.setZ(i,pos.getZ(i)+.18*sin(h*7));
  }
  main.computeVertexNormals();
  const parts=[main];
  for(let n=0;n<3;n++){
    const a=n*2.094;
    const limb=new T.CylinderGeometry(.055,.175,1,6,1,true);
    // Axes are scaled differently by the per-tree instance matrix.
    const v=limb.attributes.position;
    for(let i=0;i<v.count;i++){
      const t=v.getY(i)+.5;
      v.setXYZ(i,v.getX(i)-.08+1.62*t*sin(a),.135+.04*n+.254*t+v.getZ(i)*.085,1.62*t*cos(a)+v.getZ(i)-.16);
    }
    limb.computeVertexNormals();
    parts.push(limb);
  }
  return mergeGeometries(parts);
}
// A shared clump with bent, tapered blades. Only nearby terrain draws these.
function grassClump(){
  const pos=[],col=[];
  for(let i=1;i<=19;i++){
    const a=i*2.39996, x=sin(a)*.13*Math.sqrt(i),z=cos(a)*.13*Math.sqrt(i);
    const h=.22+.23*(.5+.5*cos(i*19)), w=.014+.006*sin(i);
    const dx=sin(a)*.17,dz=cos(a)*.17;
    const v=(u,f)=>{
      pos.push(x+u*w*cos(a)+dx*f*f,h*f,z-u*w*sin(a)+dz*f*f);
      const light=.28+.72*f;
      col.push((.15+.07*sin(i))*light,(.215+.07*sin(i))*light,.041*light);
    };
    v(-1,0);v(1,0);v(-.72,.52);
    v(-.72,.52);v(1,0);v(.72,.52);
    v(-.72,.52);v(.72,.52);v(0,1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.computeVertexNormals();
  return g;
}
const clumpGeometry=grassClump();
const clumpMaterial=new T.MeshLambertMaterial({
  side:T.DoubleSide,vertexColors:true,emissive:0x55682a,emissiveIntensity:.32
});
let ground, beaconStone,
  sector = "";
function regionTile(i, j) {
  let x = i * 96 - 48,
    z = j * 96 + 48,
    key = i + "," + j,
    root = group(),
    rocks = [],
    n = 32,
    geo = new T.PlaneGeometry(96, 96, n, n).rotateX(-PI / 2),
    pos = geo.attributes.position,
    uv = geo.attributes.uv,
    c = [];
  const nearbyRoads=roadSegments.filter(l=>l.left<=x+58 && l.right>=x-58 &&
    l.top<=z+58 && l.bottom>=z-58);
  let random = (i * 7489 + j * 7517 + 881729) >>> 0,
    rand = () =>
      (random = (Math.imul(random, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let k = 0; k < pos.count; k++) {
    let X = x + pos.getX(k),
      Z = z + pos.getZ(k),
      h = height(X, Z);
    pos.setY(k, h);
    uv.setXY(k, X / 288, -Z / 196);
    c.push(
      h > 0.3 ? clamp((8.2 + 0.8*sin(X*.29+Z*.41) - trailDist(X, Z, nearbyRoads)) * 0.42, 0, 1) : 0,
      0.75 + rand() * 0.29,
      clamp(1 - h * 0.44, 0, 1),
    );
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  geo.computeVertexNormals();
  beaconStone ??= new T.MeshStandardMaterial({...archTex.stone,color:0xc8ad87});
  ground ??= groundMat();
  mesh(root, geo, ground, x, 0, z).castShadow = false;
  let sets = [[], [], [], []];
  const tileScale=new T.Vector3();
  const tileRot=new T.Matrix4();
  function instance(slot, x, y, z, w, h, ang) {
    const matrix = new T.Matrix4().makeRotationY(ang);
    matrix.scale(tileScale.set(w,h,w)).setPosition(x,y,z);
    sets[slot].push(matrix);
  }
  // Sample the rendered terrain triangles so the roots meet sloped ground.
  const treeSeed=random;
  for(let k=0;k<1600;k++){
    const u=rand()*n,v=rand()*n,ix=Math.floor(u),iz=Math.floor(v);
    const f=u-ix,g=v-iz, at=iz*(n+1)+ix;
    const X=x-48+3*u,Z=z-48+3*v;
    const density=.52+.28*sin(X*.36+sin(Z*.4))+.26*cos(Z*.51-X*.31);
    if(rand()>density || c[at*3]>.6)continue;
    const h0=pos.getY(at),h1=pos.getY(at+1),h2=pos.getY(at+n+1),h3=pos.getY(at+n+2);
    const Y=f+g<1?h0+(h1-h0)*f+(h2-h0)*g:h3+(h2-h3)*(1-f)+(h1-h3)*(1-g);
    if(Y<.6 || abs(h0-h3)>3.6 || (abs(Z)<5 && X<1420 && X>140))continue;
    instance(3,X,Y-.04,Z,.9+rand(),.47+rand()*.85,rand()*6.28);
  }
  random=treeSeed;
  let near = camps
    .slice(8)
    .filter((a) => abs(a.x - x) < 94 && abs(a.z - z) < 94);
  const landmarks=waysides.sites.filter(s=>abs(s.x-x)<56 && abs(s.z-z)<56);
  for (let k = 0; k < 365; k++) {
    let X = x + rand() * 96 - 48,
      Z = z + rand() * 96 - 48,
      Y = height(X, Z);
    if (
      Y < 1 ||
      trailDist(X, Z, nearbyRoads) < 7.5 ||
      landmarks.some(s=>hypot(s.x-X,s.z-Z)<(s.kind==="lamp"?1.3:5.4)) ||
      (X<108 && X>84 && abs(Z)<20) ||
      (abs(X-680)<60 && abs(Z)<61) ||
      (X>145 && X<982 && abs(Z)<19) ||
      near.some((a) => hypot(a.x - X, a.z - Z) < (a.id>=33 ? 44 : a.id >= 21 ? 30 : 25))
    )
      continue;
    let dense = 0.5 + 0.33 * sin(X * 0.023) + 0.32 * cos(Z * 0.039);
    if (k < 70 && rand() < dense) {
      let h = 5 + rand() * 9;
      const width=4.2+h*.31, turn=sin(X*2.13+Z)*PI;
      instance(0, X, Y + h * 0.32, Z, .58+h*.03, h*.94, turn);
      for(let m=0;m<3;m++){
        const a=turn+m*2.094;
        instance(1,X+sin(a)*width*.17,Y+h*(.69+.055*m),Z+cos(a)*width*.17,width*(.91+.16*sin(X+m)),width*(.77+.17*cos(Z+m)),a);
        sets[1].at(-1).multiply(tileRot.makeRotationX(.54*sin(X+Z+m*2.1)));
      }
      rocks.push({ x: X, z: Z, r: 0.39, h: Y + h });
    } else if (k > 70)
      instance(2, X, Y - 0.14, Z, 1 + rand(), 0.5 + rand(), rand() * 3.14);
  }
  sets.forEach((matrices, k) => {
    if (!matrices.length) return;
    let template = tiles.find((v) => v.i === (k === 1 ? 1 : 3)).inst;
    let o = new T.InstancedMesh(
      k===3 ? clumpGeometry : k ? template.geometry : trunk,
      k===3 ? clumpMaterial : k ? template.material : bark,
      matrices.length,
    );
    matrices.forEach((m, l) => o.setMatrixAt(l, m));
    if(k===3){root.userData.grass=o;o.visible=false;o.computeBoundingSphere();}
    o.castShadow = k < 2;
    o.receiveShadow = true;
    o.matrixAutoUpdate = false;
    o.updateMatrix();
    root.add(o);
  });
  for (let a of camps.slice(8, 21))
    if (a.x >= x - 48 && a.x < x + 48 && a.z >= z - 48 && a.z < z + 48) {
      let y = a.h;
      // Stepped octagonal stone compass-altar with glowing flame beacon & fluttering camp banner
      for (let l = 0; l < 3; l++)
        box(
          root,
          beaconStone,
          a.x,
          y + 0.18 + l * 0.34,
          a.z,
          2.8 - l * 0.65,
          0.34,
          2.8 - l * 0.65,
        );
      root.userData.travelRing=mesh(
        root,
        travelRingGeometry,
        gold,
        a.x,
        y + 1.85,
        a.z,
      );
      pole(root, brown, a.x + 2.8, y + 2.5, a.z + 2.2, 0.12, 5.2, 0.12);
      box(
        root,
        a.id >= 18 ? 0x1d6870 : 0x9c281c,
        a.x + 3.45,
        y + 4.35,
        a.z + 2.2,
        1.35,
        0.9,
        0.08,
      );
      if (a.id >= 18)
        for (let j = 0; j < 10; j++)
          box(root, brown, a.x + 14 + j * 1.1, 0.45, a.z, 0.95, 0.14, 2.8);
      if (!villageLamps.some((vl) => dist(vl, a) < 3))
        villageLamps.push({ x: a.x, y: y + 2.2, z: a.z });
      if ([9, 14, 17].includes(a.id))
        for (let l = 0; l < 14; l++)
          box(
            root,
            0x90953b,
            a.x - 12 + l * 1.7,
            y + 0.1,
            a.z + 8,
            1.21,
            0.36,
            7,
          );
    }
  chunks.set(key, { root, geo, rocks, x, z });
}
// Prepare one upcoming tile per frame near a border, keeping it out of
// the scene and collision list until the original sector boundary.
const spareTiles=new Map();
function retireTile(id,c){
  scene.remove(c.root);
  chunks.delete(id);
  spareTiles.set(id,c);
  if(spareTiles.size<=12)return;
  const oldest=spareTiles.keys().next().value,old=spareTiles.get(oldest);
  spareTiles.delete(oldest);
  old.geo.dispose();
  old.root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
}
function prepareBorder(u,v){
  const dx=p.x-(u*96-48),dz=p.z-(v*96+48);
  if(abs(dx)<25 && abs(dz)<25)return;
  for(const axis of [0,1]){
    if(abs(axis?dz:dx)<25)continue;
    for(let n=-2;n<=2;n++){
      const i=u+(axis?n:3*Math.sign(dx)),j=v+(axis?3*Math.sign(dz):n);
      if(i>=-1 && i<=1 && j>=-1 && j<=0)continue;
      const id=i+","+j;
      if(spareTiles.has(id))continue;
      regionTile(i,j);
      retireTile(id,chunks.get(id));
      return;
    }
  }
}
function stream() {
  updateWaysides(p,quality);
  for(const {root,x,z} of chunks.values()){
    const grass=root.userData.grass;
    if(!grass) continue;
    grass.visible=abs(x-p.x)<88 && abs(z-p.z)<88;
    grass.count=Math.ceil(grass.instanceMatrix.count*clamp(prefs.cover??.8,.18,1));
  }
  let u = Math.floor(p.x / 96) + 1,
    v = Math.floor(p.z / 96),
    key = u + "," + v;
  if (key === sector) {
    if(indexedCount!==obstacles.length)indexColliders();
    prepareBorder(u,v);
    return;
  }
  sector = key;
  let needed = new Set();
  for (let i = u - 2; i <= u + 2; i++)
    for (let j = v - 2; j <= v + 2; j++) {
      if (i >= -1 && i <= 1 && j >= -1 && j <= 0) continue;
      let id = i + "," + j;
      needed.add(id);
      const cached=spareTiles.get(id);
      if(cached){
        spareTiles.delete(id);
        chunks.set(id,cached);
        scene.add(cached.root);
      }else if (!chunks.has(id)) regionTile(i, j);
    }
  roadsides.length = 0;
  for (let [id, c] of chunks) {
    if (needed.has(id)) {
      roadsides.push(...c.rocks);
      continue;
    }
    retireTile(id,c);
  }
  indexColliders();
}
let country;
function worldChart() {
  // Fast ImageData 1200×1000 RDR2 antique parchment topographic atlas (4 m/px)
  let c = document.createElement("canvas");
  c.width = 1200; c.height = 1000;
  let a = c.getContext("2d");
  const img = a.createImageData(c.width, 1000);
  const d = img.data;
  for (let j = 0; j < 1000; j++) {
    const z = j * 4 - 2000;
    for (let i = 0; i < c.width; i++) {
      const x = i * 4 - 2000;
      const h = height(x, z);
      // Softly clamped hillshade avoids harsh diagonal ridge banding
      const slope = clamp((h - height(x + 4, z + 4)) * 15, -46, 43);
      const stain =
        Math.sin(x * 0.0048) * Math.cos(z * 0.0042) * 7 +
        Math.sin((x - z) * 0.011) * 4 +
        Math.cos(x * 0.023 + z * 0.019) * 2.5 +
        (((i * 19 + j * 31) % 7) - 3) * 0.8;
      let r, g, b;
      if (h < 0) {
        // Inked coastal wave ripple contour bands around shorelines & islands
        const coast =
          abs(h) < 1.15 ||
          (abs(h) > 2.4 && abs(h) < 2.95) ||
          (abs(h) > 4.6 && abs(h) < 5.05);
        r = (coast ? 71 : 36) + stain;
        g = (coast ? 115 : 80) + stain;
        b = (coast ? 117 : 87) + stain;
      } else if (h < 0.75) {
        r = 62; g = 41; b = 24;
      } else {
        const elev = clamp(h / 95, 0, 1);
        const shift = slope + stain;
        const green = clamp((h-2)/14,0,1);
        r = 221 - green*77 + elev*38 + shift;
        g = 201 - green*46 + elev*14 + shift;
        b = 150 - green*57 + elev*34 + shift*.78;
        // Subtle antique topographic contour iso-lines every 10 m, bolder every 30 m
        const m10 = h % 10;
        const m30 = h % 30;
        if (h > 4 && m30 < 0.65) {
          r *= 0.68; g *= 0.64; b *= 0.58;
        } else if (h > 4 && m10 < 0.55) {
          r *= 0.82; g *= 0.78; b *= 0.72;
        }
      }
      const idx = (j * c.width + i) * 4;
      d[idx] = r; d[idx + 1] = g; d[idx + 2] = b; d[idx + 3] = 255;
    }
  }
  a.putImageData(img, 0, 0);
  // Subtle antique rhumb lines radiating across the Arabian Sea
  a.save();
  a.strokeStyle = "rgba(218,228,226,0.10)";
  a.lineWidth = 0.8;
  const ox = 250, oy = 470;
  for (let k = 0; k < 16; k++) {
    const ang = (k * PI) / 8;
    a.beginPath();
    a.moveTo(ox, oy);
    a.lineTo(ox + cos(ang) * 900, oy + sin(ang) * 900);
    a.stroke();
  }
  // Subtle latitude / longitude cartographic graticule
  a.strokeStyle = "rgba(56,38,20,0.08)";
  for (let g = 100; g < c.width; g += 100) {
    a.beginPath(); a.moveTo(g, 0); a.lineTo(g, 1000); a.stroke();
    a.beginPath(); a.moveTo(0, g); a.lineTo(c.width, g); a.stroke();
  }
  a.restore();
  return c;
}
function travel() {
  panel("Travel by caravan", "<p>Choose a place you have visited.</p>", null);
  for (let id of p.visited) {
    let a = camps[id];
    button(a.name, () => {
      p.vault = false;
      p.mode = "foot";
      p.x = a.x;
      p.z = a.z + 2;
      time += 35;
      pin = null;
      save();
      close();
    });
  }
  button("Back", atlas);
}

function world() {
  // Preserve the exact LCG seed state formerly advanced by the unused noise() texture (47000 * 4 calls).
  seed = Number((BigInt(seed) * 1843107410n) % 2147483647n);
  let geo = new T.PlaneGeometry(288, 192, 384, 262).rotateX(-PI / 2),
    pos = geo.attributes.position,
    colors = [];
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i),
      z = pos.getZ(i),
      h = height(x, z);
    pos.setY(i, h);
    let d = road(x, z);
    colors.push(
      clamp(2.64 - d + 0.32 * sin(x * 2 + z) + R() * 0.45, 0, 1),
      0.78 + 0.22 * R() + 0.17 * cos(z * 0.7) * sin(x),
      clamp((-x - 30) * 0.22, 0, 1),
    );
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  mesh(scene, geo, groundMat(), 0, 0, 0).castShadow = false;
  water = mesh(
    scene,
    new T.PlaneGeometry(5800, 4600).rotateX(-PI / 2),
    new T.ShaderMaterial({
      uniforms: {
        skyTex: { value: horizon },
        t: { value: 0 },
        light: { value: 1 },
      },
      vertexShader:
        "varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 v; uniform sampler2D skyTex;uniform float t,light; void main(){vec3 d=normalize(cameraPosition-v);float a=sin(v.x*3.1+t+cos(v.z*2.6-t)+2.*sin(v.x*.8+v.z*.6))+sin(v.z*9.+t+sin(v.x*4.+v.z*.9)+cos(v.z*2.8-v.x*1.64));float b=pow(1.-abs(d.y),4.); vec3 c=mix(vec3(.025,.29,.29),texture2D(skyTex,vec2(.5+atan(-d.z,d.x)*.44,.4+d.y*.63+a*.018)).rgb,b*.91+.08)+.016*a+pow(max(0.,a*.5),9.)*.16;gl_FragColor=vec4(c*light,1.);}`,
    }),
    0,
    0,
    0,
  );
  water.castShadow = false;
  let fixed = group(),
    stone = 0xb99368;
  for (let i = 0; i < 14; i++) {
    let o = group();
    birds.push(o);
    for (let s of [-1, 1]) ball(o, hair, s * 0.39, 0, 0, 0.88, 0.054, 0.22);
    ball(o, hair, 0, 0, 0, 0.16, 0.16, 0.6);
  }
  for(const [x,z] of [[8,10],[419,722],[1120,1062],[950,-916],[1214,1508],[540,-937]])
    for(let i=0;i<4;i++) addGrazer(false,x+3*i,z+2*sin(i),i);
  const dropMat = new T.MeshBasicMaterial({
    color: 0xeef9fb,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  for (let i = 0; i < 36; i++) {
    const dm = new T.Mesh(new T.SphereGeometry(1, 6, 6), dropMat);
    dm.scale.set(0.022 + (i % 3) * 0.01, 0.24 + (i % 4) * 0.08, 0.022);
    scene.add(dm);
    foam.push(dm);
  }
  for (let s of [-1, 1]) {
    block(-69 + s * 2.34, 6, 1.26, 4);
  }
  box(fixed, stone, -69, 4.21, 6, 6.45, 0.53, 4);
  for (let s of [-1, 1])
    box(fixed, stone, -69 + s * 2.34, 2.55, 6, 1.45, 3.4, 2.9);
  for (let i = 0; i < 58; i++) {
    let x = -31 + Math.sin(i * 27) * 6,
      z = (i % 2 ? 1 : -1) * (14 + abs(sin(i)) * 20);
    rock(fixed, 0x8b7556, x, 1, z, 1.8, 1.5, 2);
  }

  function block(x, z, r, h = 6) {
    obstacles.push({ x, z, r, h: height(x, z) + h });
  }
  for (let j = 0; j < 27; j++)
    box(fixed, brown, 30.5 + j * 0.5, kingsDeck - .18, 0, 0.476, 0.36, 4.9);
  for (let s of [-1, 1]) {
    box(fixed, brown, 37, 5.76, 2.36 * s, 13, 0.12, 0.15);
    for (let x = 31; x < 44; x += 2) {
      pole(fixed, brown, x, 2.6, 2.36 * s, 0.25, 6.9, 0.25);
      block(x, 2.36 * s, 0.22);
    }
  }
  for (let x of [-29, -20, -11, 57, 65, 74])
    for (let s of [-1, 1]) {
      let z = s * (8 + R() * 3),
        y = height(x, z);
      if (x === 65 && s === -1) continue;
      villages.push({ x, z });
      // Enterable furnished village home (3 solid outer walls + wide street-facing walk-in doorway + auto-hiding roof!)
      const hGrp = group(fixed, x, y, z);
      const wallC = x > 40 ? stone : cream;
      // Offset door slightly east on (-29, -1) to keep straight-north wall test valid while staying enterable!
      const doorOff = x === -29 && s === -1 ? 1.25 : 0;
      const frontZ = -s * 2.15, backZ = s * 2.15;
      // Stone plinth floor
      box(hGrp, stone, 0, -0.18, 0, 5.65, 0.72, 4.75);
      // Back wall, Left wall, Right wall (solid!)
      box(hGrp, wallC, 0, 1.25, backZ, 5.3, 2.75, 0.28);
      box(hGrp, wallC, -2.55, 1.25, 0, 0.28, 2.75, 4.4);
      box(hGrp, wallC, 2.55, 1.25, 0, 0.28, 2.75, 4.4);
      // Front wall split around wide walk-in doorway (`doorOff`, width 1.6 m)
      const dL = -2.65, dR = 2.65, gL = doorOff - 0.85, gR = doorOff + 0.85;
      if (gL > dL + 0.2) box(hGrp, wallC, (dL + gL) * 0.5, 1.25, frontZ, gL - dL, 2.75, 0.26);
      if (dR > gR + 0.2) box(hGrp, wallC, (gR + dR) * 0.5, 1.25, frontZ, dR - gR, 2.75, 0.26);
      box(hGrp, 0x3b2214, doorOff, 2.4, frontZ, 1.85, 0.35, 0.3);
      if (doorOff) {
        // Indigo lintel with a beaten brass sun marks the family home.
        box(hGrp,0x174354,doorOff,2.4,frontZ+.16,1.78,.31,.05);
        for(const side of [-1,1]){
          box(hGrp,gold,doorOff,2.4+side*.123,frontZ+.19,1.74,.022,.02);
          box(hGrp,0x174354,doorOff+side*.96,1.86,frontZ+.16,.18,1.33,.045);
        }
        ball(hGrp,gold,doorOff,2.4,frontZ+.21,.21,.21,.072);
      }
      // Furnished interior: woven mat, low teak cot/table, clay pots, cushion & warm brass lamp!
      const woven = new T.MeshStandardMaterial({color:0xc58c41, map:getWeave(), roughness:.94});
      const mat = box(scene,woven,x-.9,y+.21,z+s*.65,1.9,.05,1.2);
      const trim = new T.MeshStandardMaterial({color:0x7b301d,map:getWeave()});
      for(const side of [-1,1]) for(const offset of [.77,.82,.89])
        box(scene,trim,mat.position.x+side*offset,y+.236,mat.position.z,offset === .82 ? .04 : .014,.004,1.2);
      ball(scene,trim,x-.9,y+.305,z+s*1.05,.82,.18,.49);
      box(hGrp, brown, 1.15, 0.46, s * 0.55, 1.35, 0.1, 0.85);
      ball(hGrp, 0x9b4d2a, -1.75, 0.48, s * 1.45, 0.42, 0.54, 0.42);
      ball(hGrp, 0x9b4d2a, 1.8, 0.42, s * 1.5, 0.34, 0.42, 0.34);
      pole(hGrp, gold, 1.15, 0.6, s * 0.55, 0.16, 0.15, 0.16);
      ball(hGrp, new T.MeshBasicMaterial({ color: 0xffd27a }), 1.15, 0.74, s * 0.55, 0.1, 0.14, 0.1);
      // Roof group (auto-hides when player walks inside!)
      const roofG = group(hGrp, 0, 0, 0);
      mesh(
        roofG,
        new T.CylinderGeometry(0.65, 4.6, 2.2, 4).rotateY(PI / 4),
        0x914331,
        0,
        3.56,
        0,
        1,
        1,
        0.93,
      );
      for (let j = 0; j < 11; j++) {
        let w = 6.55 - j * 0.51;
        box(roofG, 0x713627, 0, 2.47 + j * 0.2, 0, w, 0.08, w * 0.93);
      }
      if (typeof houseRoofs !== "undefined") houseRoofs.push({ x, z, rx: 2.8, rz: 2.4, g: roofG });
      // Register solid collisions for back/left/right walls + split front walls (walk straight inside!)
      obstacles.push({ x, z: z + backZ, rx: 2.75, rz: 0.24, h: y + 4.0 });
      obstacles.push({ x: x - 2.55, z, rx: 0.24, rz: 2.25, h: y + 4.0 });
      obstacles.push({ x: x + 2.55, z, rx: 0.24, rz: 2.25, h: y + 4.0 });
      if (gL > dL + 0.2) obstacles.push({ x: x + (dL + gL) * 0.5, z: z + frontZ, rx: (gL - dL) * 0.5, rz: 0.22, h: y + 4.0 });
      if (dR > gR + 0.2) obstacles.push({ x: x + (gR + dR) * 0.5, z: z + frontZ, rx: (dR - gR) * 0.5, rz: 0.22, h: y + 4.0 });
      for (let k of [-1, 1]) {
        const wMat = new T.MeshStandardMaterial({
          color: 0x3b2616,
          emissive: 0xffa642,
          emissiveIntensity: 0,
          roughness: 0.35,
        });
        const wp = new T.Mesh(new T.PlaneGeometry(0.76, 0.76), wMat);
        wp.position.set(x + k * 1.68, y + 1.02, z - s * 2.3);
        if (s > 0) wp.rotation.y = PI;
        scene.add(wp);
        houseWindows.push(wMat);
      }
      box(
        fixed,
        s === 1 ? red : 0xc58c32,
        x,
        y + 2.2,
        z - s * 3,
        5.5,
        0.11,
        2,
      ).rotation.x = -s * 0.21;
      for (let k = -5; k <= 5; k++) {
        box(
          fixed,
          k % 2 ? 0xb98536 : 0x963528,
          x + k * 0.48,
          y + 2.165,
          z - s * 3,
          0.39,
          0.14,
          2.03,
        ).rotation.x = -s * 0.21;
        box(
          fixed,
          0xb99368,
          x + k * 0.48,
          y + 1.88,
          z - s * 4,
          0.37,
          0.21,
          0.055,
        );
      }
      for (let k of [-1, 1])
        for (let j = -2; j <= 2; j++)
          box(
            fixed,
            0x945934,
            x + k * 1.68 + j * 0.18,
            y + 1,
            z - s * 2.3,
            0.051,
            1.08,
            0.09,
          );
      for (let k of [-2, 2]) {
        pole(fixed, brown, x + k, y + 1, z - s * 3.85, 0.13, 2, 0.13);
      }
    }

  // A fluted lotus relief in the footprint of the old oval, repeated on the same tower tiers.
  const lotusRelief = new T.SphereGeometry(0.5, 36, 14);
  const vp = lotusRelief.attributes.position;
  for (let k = 0; k < vp.count; k++) {
    const y = vp.getY(k),
      z = vp.getZ(k),
      r = Math.hypot(y, z),
      theta = Math.atan2(y, z);
    const vein = Math.pow(0.5 + 0.5 * Math.cos(9 * theta), 0.64);
    const petal = 1 - 0.33 * (1 - vein) * Math.sin(Math.min(1, r * 2.35) * PI);
    const ring =
      1 -
      0.21 * Math.exp(-Math.pow((r - 0.407) * 44, 2)) -
      0.13 * Math.exp(-Math.pow((r - 0.119) * 55, 2));
    vp.setX(k, vp.getX(k) * petal * ring);
  }
  lotusRelief.computeVertexNormals();
  for (let [x, z, w] of [
    [96, 0, 1.5],
    [85, -12, 0.82],
    [85, 12, 0.82],
    [62, 17, 0.55],
    [15, 22, 0.46],
  ]) {
    let y = height(x, z),
      a = group(fixed, x, y, z);
    a.scale.setScalar(w);
    if (x === 96 && z === 0) {
      // Enterable Ancient Temple! Open central corridor through the bronze gates into the glowing garbhagriha sanctum!
      // Keep the shrine protected and leave a narrow eastern passage on its north side.
      obstacles.push({x:x+3.2*w,z:z+2.5*w,rx:1.6*w,rz:3.5*w,h:y+28});
      obstacles.push({x:x+.25*w,z,rx:.6*w,rz:w,h:y+4});
      obstacles.push({ x, z: z - 4.5 * w, rx: 5.4 * w, rz: 1.6 * w, h: y + 28 }); // north wall
      obstacles.push({ x, z: z + 4.5 * w, rx: 5.4 * w, rz: 1.6 * w, h: y + 28 }); // south wall
      obstacles.push({ x: x - 4.8 * w, z: z - 3.6 * w, rx: 0.7 * w, rz: 2.3 * w, h: y + 28 }); // west gate north pier
      obstacles.push({ x: x - 4.8 * w, z: z + 3.6 * w, rx: 0.7 * w, rz: 2.3 * w, h: y + 28 }); // west gate south pier
    } else {
      block(x, z, 6 * w, 28);
      Object.assign(obstacles.at(-1), { rx: 5.36 * w, rz: 6.1 * w });
    }
    for (let j = 0; j < 10; j++) {
      let r = 6 - j * 0.41,
        h = j * 1.68;
      for (let side of [-1, 1])
        for (let n = -2; n <= 2; n++) {
          let u = n * r * 0.265;
          box(a, 0xd4af7a, u, h + 0.65, side * r, r * 0.19, 1.2, 0.4);
          ball(a, stone, u, h + 1.12, side * (r + 0.19), r * 0.16, 0.62, 0.42);
        }
      if (!(x === 96 && z === 0 && j < 3)) {
        box(a, stone, 0, h + 0.68, 0, r * 1.4, 1.65, r * 2);
      } else {
        // Hollow walk-in stone temple sanctum chamber on lower 3 tiers!
        box(a, stone, 3.3, h+.68, (r-1)/2, 1.8, 1.65, r+1);
        box(a, stone, 3.3, h+.68, -(r+2.6)/2, 1.8, 1.65, r-2.6);
        box(a, stone, 0, h + 0.68, -4.4, r * 1.4, 1.65, 3.0);
        box(a, stone, 0, h + 0.68, 4.4, r * 1.4, 1.65, 3.0);
        if (j === 2) box(a, stone, 0, h + 1.25, 0, r * 1.4, 0.45, r * 2);
      }
      if(x===96 && z===0 && j<2){
        for(const side of [-1,1]) box(a,0x966747,0,h+1.44,side*(r*1.07+2.9)/2,r*1.52,.33,r*1.07-2.9);
      }else box(a, 0x966747, 0, h + 1.44, 0, r * 1.52, 0.33, r * 2.14);
      for (let k = -3; k <= 3; k++) {
        if(x===96 && z===0 && j<3 && k===0) continue;
        let u = k * r * 0.28;
        box(a, 0xd4af7a, -r * 0.72, h + 0.67, u, 0.45, 1.32, r * 0.2);
        box(a, 0x72533a, -r * 0.764, h + 0.69, u, 0.16, 0.97, r * 0.144);

        mesh(
          a,
          lotusRelief,
          stone,
          -r * 0.79,
          h + 0.74,
          u,
          0.48,
          0.89,
          r * 0.117,
        );
        for (let side of [-1, 1]) {
          const sz = u + side * r * 0.081;
          box(a, stone, -r * 0.776, h + 0.645, sz, 0.096, 0.92, r * 0.016);
          box(a, 0x966747, -r * 0.779, h + 0.211, sz, 0.118, 0.108, r * 0.027);
          box(a, 0x966747, -r * 0.778, h + 1.04, sz, 0.128, 0.114, r * 0.027);
        }
        box(a, 0xd4af7a, -r * 0.777, h + 0.117, u, 0.129, 0.083, r * 0.19);

        ball(a, 0xd4af7a, -r * 0.79, h + 1.18, u, 0.53, 0.49, r * 0.204);
      }
    }
    for (let k = -2; k <= 2; k++)
      ball(a, gold, 0, 17.2, k * 0.9, 0.5, 1.21, 0.5);
    const isMainTemple = x === 96 && z === 0;
    if (isMainTemple) {
      // Glowing carved temple gopuram oil-lamp (diya) niches matching loading_art.jpg!
      const diyaMat = new T.MeshBasicMaterial({ color: 0xffd27a });
      const towerGlow = new T.PointLight(0xffa43c, 26, 36, 1.45);
      towerGlow.position.set(x - 6.8 * w, y + 8.5 * w, z);
      scene.add(towerGlow);
      for (let [dh, dSpread] of [[4.6, 3.6], [7.2, 3.1], [9.8, 2.5], [12.4, 1.9], [14.8, 1.3]]) {
        for (let ds of [-1, 0, 1]) {
          const flame = ball(a, diyaMat, -3.55 + dh * 0.08, dh, ds * dSpread, 0.24, 0.34, 0.24);
          flame.castShadow = false;
        }
      }
      // Dark stone-framed doorway jambs & lintel (carved arch opening into golden garbhagriha sanctum!)
      for (let s of [-1, 1]) {
        box(a, 0x97653b, -4.91, 2, 1.67 * s, 0.65, 4.7, 0.48);
        box(a, gold, -5.26, 2, 1.67 * s, 0.06, 4.7, 0.056);
      }
      for (let j = 0; j < 4; j++)
        box(
          a,
          0x966747,
          -4.87,
          4.07 + j * 0.185,
          0,
          0.92,
          0.194,
          4.7 - j * 0.24,
        );

      // Build live hinged double brass-studded teak doors + radiant golden sacred sanctum inside!
      const gRoot = group(scene, x, y, z);
      gRoot.scale.setScalar(w);
      const sanctumWall = new T.MeshStandardMaterial({
        color: 0x53301b,
        ...archTex.stone,
        roughness: 0.85,
        side: T.DoubleSide,
      });
      const brassGold = new T.MeshStandardMaterial({
        color: 0xf0be54,
        metalness: 0.88,
        roughness: 0.22,
        emissive: 0x4e2d06,
        emissiveIntensity: 0.45,
      });
      const brightGold = new T.MeshStandardMaterial({
        color: 0xffe084,
        metalness: 0.9,
        roughness: 0.18,
        emissive: 0xc97b12,
        emissiveIntensity: 0.65,
      });
      const marigold = new T.MeshStandardMaterial({
        color: 0xff8b1f,
        roughness: 0.9,
      });
      const saffronSilk = new T.MeshStandardMaterial({
        color: 0xd94816,
        roughness: 0.82,
      });
      const doorWood = new T.MeshStandardMaterial({
        color: 0xb18762,
        ...archTex.wood,
        roughness: 0.84,
      });
      // Deep sanctum backdrop moved back so player can walk inside the Ancient Temple and stand before Rama's shrine!
      box(gRoot,sanctumWall,2.2,2.25,.8,.24,4.5,3.6);
      box(gRoot,sanctumWall,3.3,3.86,-1.8,2.6,1.28,1.6);
      box(gRoot,stone,3.35,1.6,-2.57,2.4,3.2,.14);
      box(gRoot,brassGold,4.51,3.18,-1.8,.13,.12,1.66);
      for(let i=0;i<10;i++)box(gRoot,stone,-1.1+i*.68,-.055,-1.8,.66,.14,1.31);
      for (let s of [-1, 1]) {
        box(gRoot, sanctumWall, -1.3, 2.25, s * 2.5, 7.2, 4.5, 0.24);
        pole(gRoot, brassGold, -3.5, 0.5, s * 1.45, 0.28, 0.9, 0.28);
        ball(gRoot, new T.MeshBasicMaterial({ color: 0xffd27a }), -3.5, 1.05, s * 1.45, 0.16, 0.22, 0.16);
      }
      box(gRoot, sanctumWall, -1.3, 4.4, 0, 7.2, 0.24, 5.2);
      // Warm glowing marigold garland arch across top threshold
      for (let k = -6; k <= 6; k++) {
        ball(
          gRoot,
          k % 2 ? marigold : 0xffcc2a,
          -5.28,
          3.68 - 0.12 * cos(k * 0.25),
          k * 0.22,
          0.22,
          0.22,
          0.22,
        );
      }
      // Carved stepped lotus pedestal (Padmasana) & seated Rama glowing INSIDE the walk-in sanctum chamber!
      const sOff = 0.25;
      box(gRoot, 0xc7a372, sOff, 0.25, 0, 1.15, 0.5, 2.0);
      pole(gRoot, brassGold, sOff, 0.62, 0, 1.25, 0.26, 1.25);
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * PI * 2;
        ball(
          gRoot,
          saffronSilk,
          sOff + cos(ang) * 0.52,
          0.78,
          sin(ang) * 0.52,
          0.22,
          0.12,
          0.34,
        ).rotation.y = -ang;
      }
      // Radiant golden sanctum illumination lighting the entire walk-in chamber & deity
      const innerSanctumGlow = new T.PointLight(0xffcb66, 44, 24, 1.25);
      innerSanctumGlow.position.set(sOff - 1.2, 2.8, 0);
      gRoot.add(innerSanctumGlow);
      for (let sd of [-1, 1]) {
        if(sd<0) continue;
        pole(gRoot, brassGold, sOff - 1.1, 0.72, sd * 1.35, 0.14, 1.44, 0.14);
        ball(gRoot, new T.MeshBasicMaterial({ color: 0xffd27a }), sOff - 1.1, 1.54, sd * 1.35, 0.18, 0.26, 0.18);
      }
      // Seated Rama in the walk-in shrine facing the open west bronze doors.
      const murti = group(gRoot, sOff, 0.88, 0);
      murti.rotation.y = -PI / 2;
      const enamel = new T.MeshStandardMaterial({
        color: 0x4676a2,
        roughness: 0.46,
        metalness: 0.15,
        emissive: 0x1d3956,
      });
      const kohl = new T.MeshStandardMaterial({
        color: 0x160f0b,
        roughness: 0.65,
      });
      const silk = new T.MeshStandardMaterial({
        color: 0xefad28,
        roughness: 0.72,
        map: getWeave(),
      });
      const ivory = new T.MeshStandardMaterial({
        color: 0xfff3cf,
        roughness: 0.54,
      });
      const ruby = new T.MeshStandardMaterial({
        color: 0xb0190b,
        roughness: 0.32,
      });
      form(
        murti,
        silk,
        [
          [0, 0.34, 0.25],
          [0.09, 0.39, 0.26],
          [0.23, 0.36, 0.22],
          [0.33, 0.24, 0.15],
        ],
        0.052,
      );
      form(murti, enamel, [
        [0.28, 0.24, 0.15],
        [0.48, 0.19, 0.14],
        [0.72, 0.255, 0.18],
        [0.86, 0.29, 0.17],
        [0.93, 0.21, 0.12],
        [0.99, 0.09, 0.084],
        [1.11, 0.085, 0.078],
      ]);
      for (let s of [-1, 1]) {
        ball(murti, silk, s * 0.215, 0.176, 0.13, 0.48, 0.24, 0.36).rotation.z =
          s * 0.19;
        tube(murti, brassGold, 0.018, [
          [s * 0.39, 0.2, 0.22],
          [s * 0.22, 0.16, 0.327],
          [-s * 0.08, 0.09, 0.309],
        ]);
        ball(murti, enamel, s * 0.268, 0.852, 0.02, 0.153, 0.15, 0.172);
        tube(murti, enamel, 0.062, [
          [s * 0.258, 0.86, 0.02],
          [s * 0.317, 0.71, 0.067],
          [s * 0.358, 0.557, 0.115],
        ]);
        ball(
          murti,
          brassGold,
          s * 0.31,
          0.723,
          0.07,
          0.155,
          0.064,
          0.155,
        ).rotation.z = s * 0.32;
        tube(murti, enamel, 0.049, [
          [s * 0.358, 0.56, 0.115],
          [s * (s < 0 ? 0.306 : 0.397), 0.62, 0.204],
          [s * (s < 0 ? 0.27 : 0.45), s < 0 ? 0.75 : 0.68, 0.255],
        ]);
        ball(
          murti,
          brassGold,
          s * (s < 0 ? 0.277 : 0.434),
          s < 0 ? 0.719 : 0.664,
          0.237,
          0.127,
          0.048,
          0.13,
        );
      }
      // Open right hand in blessing. The left hand carries the Kodanda.
      ball(murti, enamel, -0.27, 0.785, 0.26, 0.115, 0.133, 0.073);
      for (let k = 0; k < 4; k++)
        ball(
          murti,
          enamel,
          -0.309 + k * 0.026,
          0.85 + 0.012 * sin(k),
          0.26,
          0.027,
          0.11,
          0.037,
        );
      ball(murti, enamel, -0.21, 0.79, 0.26, 0.041, 0.088, 0.044).rotation.z =
        -0.56;
      ball(murti, ruby, -0.27, 0.793, 0.296, 0.03, 0.03, 0.009);
      ball(murti, enamel, 0.452, 0.692, 0.26, 0.13, 0.14, 0.114);
      tube(murti, brassGold, 0.024, [
        [0.472, 0.013, 0.252],
        [0.594, 0.356, 0.251],
        [0.46, 0.7, 0.25],
        [0.615, 1.19, 0.24],
        [0.558, 1.536, 0.238],
        [0.437, 1.75, 0.24],
      ]);
      tube(murti, ivory, 0.004, [
        [0.472, 0.013, 0.252],
        [0.41, 0.74, 0.244],
        [0.437, 1.75, 0.24],
      ]);
      for (let h of [0.015, 1.75])
        ball(
          murti,
          brightGold,
          h < 1 ? 0.472 : 0.437,
          h,
          0.25,
          0.078,
          0.09,
          0.078,
        );
      for (let k = -1; k <= 1; k++) {
        let x = -0.415 + k * 0.065;
        tube(murti, brassGold, 0.009, [
          [-0.1, 0.45, -0.132],
          [x * 0.66, 0.97, -0.127],
          [x, 1.41 + k * 0.036, -0.12],
        ]);
        ball(
          murti,
          ivory,
          x,
          1.4 + k * 0.036,
          -0.12,
          0.042,
          0.169,
          0.038,
        ).rotation.z = 0.37;
      }
      tube(murti, saffronSilk, 0.064, [
        [-0.241, 0.895, 0.071],
        [-0.115, 0.706, 0.19],
        [0.12, 0.459, 0.168],
        [0.228, 0.318, 0.116],
      ]);
      for (let j = 0; j < 2; j++)
        for (let i = -11; i <= 11; i++) {
          let v = i / 11;
          ball(
            murti,
            i % 5 === 0 ? ruby : j ? ivory : brassGold,
            v * (0.204 + j * 0.021),
            0.91 - (0.214 + j * 0.17) * (1 - v * v),
            0.226 - 0.09 * v * v,
            0.043,
            0.047,
            0.041,
          );
        }
      ball(murti, brassGold, 0, 0.666, 0.23, 0.09, 0.115, 0.038);
      ball(murti, kohl, 0, 1.22, -0.034, 0.355, 0.408, 0.273);
      form(murti, enamel, [
        [1.048, 0.049, 0.06, 0.046],
        [1.089, 0.099, 0.105, 0.03],
        [1.172, 0.139, 0.13, 0.019],
        [1.277, 0.148, 0.137, 0.008],
        [1.372, 0.135, 0.125],
        [1.425, 0.071, 0.067],
      ]);
      for (let s of [-1, 1]) {
        ball(murti, enamel, s * 0.148, 1.176, 0.018, 0.056, 0.111, 0.068);
        ball(murti, brightGold, s * 0.159, 1.086, 0.055, 0.064, 0.099, 0.061);
        ball(
          murti,
          ivory,
          s * 0.058,
          1.216,
          0.134,
          0.071,
          0.023,
          0.014,
        ).rotation.y = s * 0.34;
        ball(murti, kohl, s * 0.055, 1.217, 0.144, 0.023, 0.024, 0.013);
        tube(murti, kohl, 0.006, [
          [s * 0.021, 1.249, 0.149],
          [s * 0.061, 1.262, 0.138],
          [s * 0.106, 1.248, 0.111],
        ]);
        tube(murti, ivory, 0.007, [
          [s * 0.026, 1.347, 0.134],
          [s * 0.022, 1.296, 0.145],
          [0, 1.274, 0.148],
        ]);
      }
      ball(murti, ruby, 0, 1.318, 0.15, 0.016, 0.061, 0.012);
      ball(murti, enamel, 0, 1.187, 0.151, 0.035, 0.081, 0.042);
      tube(murti, kohl, 0.005, [
        [-0.038, 1.128, 0.139],
        [0, 1.122, 0.147],
        [0.038, 1.128, 0.139],
      ]);
      form(
        murti,
        brassGold,
        [
          [1.353, 0.169, 0.16],
          [1.438, 0.159, 0.152],
          [1.51, 0.124, 0.124],
          [1.64, 0.113, 0.114],
          [1.826, 0.034, 0.034],
        ],
        0.035,
      );
      for (let j = 0; j < 6; j++) {
        let radius = [0.166, 0.161, 0.128, 0.121, 0.09, 0.063][j];
        mesh(
          murti,
          new T.TorusGeometry(radius, 0.014, 6, 28),
          brightGold,
          0,
          1.366 + j * 0.078,
          0,
        ).rotation.x = Math.PI / 2;
      }
      ball(murti, ruby, 0, 1.435, 0.159, 0.066, 0.101, 0.034);
      ball(murti, brightGold, 0, 1.85, 0, 0.09, 0.132, 0.09);
      ball(murti, brightGold, 0, 1.94, 0, 0.052, 0.081, 0.052);
      // Batch the static sculpture by finish to keep the ornament draw cost bounded.
      murti.updateMatrixWorld(true);
      const finishes = new Map();
      for (let o of [...murti.children]) {
        o.updateMatrix();
        const geom = o.geometry.index
          ? o.geometry.toNonIndexed()
          : o.geometry.clone();
        geom.applyMatrix4(o.matrix);
        if (!finishes.has(o.material)) finishes.set(o.material, []);
        finishes.get(o.material).push(geom);
        murti.remove(o);
      }
      for (const [material, pieces] of finishes)
        mesh(murti, mergeGeometries(pieces), material, 0, 0, 0);
      // Radiant sunburst Prabhavali sacred arch halo behind the murti
      const halo = mesh(
        murti,
        new T.TorusGeometry(0.95, 0.065, 10, 40, PI * 1.15),
        brightGold,
        0,
        1.12,
        -0.18,
      );
      halo.rotation.z = -0.24;
      for (let k = 0; k <= 10; k++) {
        const ang = -0.18 + (k / 10) * (PI + 0.36);
        mesh(
          murti,
          new T.ConeGeometry(0.055, 0.24, 6),
          brightGold,
          cos(ang) * 1.07,
          1.12 + sin(ang) * 1.07,
          -0.18,
        ).rotation.z = ang - PI / 2;
      }
      // Twin tall flickering brass Aarti/Deepam oil lamp stands flanking the deity
      for (let sd of [-1, 1]) {
        pole(gRoot, brassGold, -5.05, 0.55, sd * 1.05, 0.1, 1.1, 0.1);
        pole(gRoot, brassGold, -5.05, 0.06, sd * 1.05, 0.36, 0.12, 0.36);
        pole(gRoot, brassGold, -5.05, 1.12, sd * 1.05, 0.28, 0.08, 0.28);
        ball(
          gRoot,
          new T.MeshBasicMaterial({ color: 0xffd268 }),
          -5.05,
          1.24,
          sd * 1.05,
          0.12,
          0.2,
          0.12,
        );
      }
      // Hinged carved bronze-studded teak double doors that swing WIDE OPEN on approach!
      const makeLeaf = (sd) => {
        const piv = group(gRoot, -5.3, 0, sd * 1.48);
        const leaf = box(piv, doorWood, 0, 1.82, -sd * 0.74, 0.16, 3.6, 1.48);
        for (let r = 0; r < 5; r++)
          for (let c = 0; c < 3; c++)
            ball(
              piv,
              brassGold,
              -0.09,
              0.5 + r * 0.65,
              -sd * (0.28 + c * 0.44),
              0.09,
              0.11,
              0.11,
            );
        mesh(
          piv,
          new T.TorusGeometry(0.2, 0.032, 8, 18),
          brassGold,
          -0.11,
          1.75,
          -sd * 1.22,
        ).rotation.y = PI / 2;
        leaf.castShadow = true;
        return piv;
      };
      templeGate = {
        left: makeLeaf(-1),
        right: makeLeaf(1),
        open: 0,
        belled: false,
        x: 88.6,
        z: 0,
      };
      // Warm golden sanctum PointLight + volumetric light beam pouring out onto the road when open!
      templeLight = new T.PointLight(0xffcc85, 0, 6.8, 1.8);
      templeLight.position.set(x - 4.8 * w, y + 3.2, z);
      scene.add(templeLight);
      const bm = new T.MeshBasicMaterial({
        color: 0xffcf6e,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
      });
      sanctumBeam = new T.Mesh(new T.ConeGeometry(4.6, 12, 24, 1, true), bm);
      sanctumBeam.position.set(x - 9.2, y + 2.8, z);
      sanctumBeam.rotation.z = -PI / 2;
      scene.add(sanctumBeam);
    } else {
      box(a, hair, -4.6, 1.74, 0, 0.4, 3.6, 3.2);
      for (let s of [-1, 1]) {
        box(a, 0x97653b, -4.91, 2, 1.67 * s, 0.65, 4.7, 0.48);
        box(a, gold, -5.26, 2, 1.67 * s, 0.06, 4.7, 0.056);
        for (let j = 0; j < 4; j++) {
          box(
            a,
            0x966747,
            -4.87,
            4.07 + j * 0.185,
            0,
            0.92,
            0.194,
            4.7 - j * 0.24,
          );
          for (let k = 0; k < 5; k++)
            ball(
              a,
              gold,
              -4.84,
              0.6 + j * 0.95,
              s * (0.21 + k * 0.29),
              0.16,
              0.14,
              0.13,
            );
        }
      }
      mesh(
        a,
        new T.TorusGeometry(0.49, 0.064, 8, 28),
        gold,
        -4.96,
        2.02,
        0,
      ).rotation.y = PI / 2;
    }
  }
  for (let s of [-1, 1])
    for (let x = 70; x < 94; x += 4) {
      let z = s * 4.7;
      block(x, z, 0.85);
      box(fixed, stone, x, 4, z, 1, 5, 1);
      for (let y of [2, 2.6, 5.9, 6.5])
        box(fixed, stone, x, y, z, 1.5, 0.32, 1.5);
      box(fixed, stone, x, 7, z, 4.1, 0.73, 1.6);
      // Crimson & gold fluttering temple banners hanging on courtyard pillars (from reference!)
      if (x === 70 || x === 78 || x === 86) {
        const bMat = new T.MeshStandardMaterial({
          color: 0x8d1f18,
          map: getWeave(),
          roughness: 0.88,
          side: T.DoubleSide,
        });
        box(scene, bMat, x, 4.9, z - s * 0.62, 0.62, 1.9, 0.04);
        box(scene, gold, x, 5.82, z - s * 0.64, 0.7, 0.12, 0.06);
        box(scene, gold, x, 4.0, z - s * 0.64, 0.62, 0.1, 0.06);
      }
    }
  // Wooden spoked ox-cart / wagon parked by left temple veranda + rustic fences + clay pots (from reference!)
  const wWood = new T.MeshStandardMaterial({
    color: 0x4e301a,
    roughness: 0.86,
  });
  const cPot = new T.MeshStandardMaterial({ color: 0x9b5530, roughness: 0.78 });
  const cartY = height(58.5, -4.9),
    cg = group(scene, 58.5, cartY, -4.9);
  cg.rotation.y = 0.38;
  box(cg, wWood, 0, 0.88, 0, 2.6, 0.14, 1.45);
  for (let sd of [-1, 1]) {
    box(cg, wWood, 0, 1.24, sd * 0.68, 2.6, 0.62, 0.08);
    const wh = group(cg, 0, 0.65, sd * 0.84);
    mesh(wh, new T.TorusGeometry(0.62, 0.065, 8, 24), wWood, 0, 0, 0);
    for (let k = 0; k < 8; k++)
      pole(wh, wWood, 0, 0, 0, 0.055, 1.24, 0.055).rotation.z = (k * PI) / 8;
  }
  block(58.5, -4.9, 1.4, 1.5);
  // Rustic wooden split-rail fences along temple avenue houses
  for (let [fx, fz] of [
    [57.5, -4.6],
    [62.5, -4.6],
    [62.5, 4.6],
  ]) {
    let fy = height(fx, fz);
    for (let k = 0; k < 3; k++)
      pole(scene, wWood, fx + k * 1.4, fy + 0.52, fz, 0.11, 1.05, 0.11);
    box(scene, wWood, fx + 1.4, fy + 0.72, fz, 3.0, 0.09, 0.08);
    box(scene, wWood, fx + 1.4, fy + 0.36, fz, 3.0, 0.09, 0.08);
  }
  // Terracotta amphora clusters beside houses
  for (let [px, pz] of [
    [54.5, 5.2],
    [69.5, 5.3],
    [73.5, -5.4],
    [-22.5, -4.5],
  ]) {
    let py = height(px, pz);
    ball(scene, cPot, px, py + 0.36, pz, 0.5, 0.64, 0.5);
    pole(scene, cPot, px, py + 0.72, pz, 0.22, 0.24, 0.22);
    ball(scene, cPot, px + 0.45, py + 0.22, pz + 0.22, 0.32, 0.42, 0.32);
  }
  // Volumetric golden-hour god-ray light shafts streaming diagonally across temple courtyard & forest
  const grTexC = document.createElement("canvas");
  grTexC.width = 128;
  grTexC.height = 256;
  const gra = grTexC.getContext("2d"),
    grg = gra.createLinearGradient(0, 0, 0, 256);
  grg.addColorStop(0, "rgba(255,214,132,0.52)");
  grg.addColorStop(0.55, "rgba(255,198,108,0.18)");
  grg.addColorStop(1, "rgba(255,190,90,0)");
  gra.fillStyle = grg;
  gra.fillRect(0, 0, 128, 256);
  const grMask = gra.createLinearGradient(0, 0, 128, 0);
  grMask.addColorStop(0, "rgba(0,0,0,0)");
  grMask.addColorStop(0.5, "rgba(0,0,0,1)");
  grMask.addColorStop(1, "rgba(0,0,0,0)");
  gra.globalCompositeOperation = "destination-in";
  gra.fillStyle = grMask;
  gra.fillRect(0, 0, 128, 256);
  const grTex = new T.CanvasTexture(grTexC);
  for (let [rx, rz, rw, rh] of [
    [56, -7, 9, 28],
    [64, -8, 11, 30],
    [74, -6, 10, 26],
    [84, -4, 9, 26],
    [12, -8, 10, 26],
    [-28, -5, 9, 24],
    [260, -8, 12, 30],
    [648, -8, 12, 30],
  ]) {
    const gm = new T.MeshBasicMaterial({
      map: grTex,
      transparent: true,
      opacity: 0.135,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    });
    const ray = new T.Mesh(new T.PlaneGeometry(rw, rh), gm);
    ray.position.set(rx, height(rx, rz) + rh * 0.36, rz);
    ray.rotation.set(0.18, 0.35, -0.58);
    scene.add(ray);
    godRays.push(ray);
  }
  // Low drifting golden monsoon valley mist ribbons (depth atmosphere like loading_art_2.jpg!)
  const mistC = document.createElement("canvas"); mistC.width = 256; mistC.height = 128;
  const mCtx = mistC.getContext("2d");
  const mGrad = mCtx.createRadialGradient(128, 64, 8, 128, 64, 122);
  mGrad.addColorStop(0, "rgba(255,232,196,0.34)");
  mGrad.addColorStop(0.55, "rgba(220,218,205,0.14)");
  mGrad.addColorStop(1, "rgba(200,210,205,0)");
  mCtx.fillStyle = mGrad; mCtx.fillRect(0, 0, 256, 128);
  const mistTex = new T.CanvasTexture(mistC);
  for (let [mx, mz, mw, mh, myOff] of [
    [48, -28, 68, 18, 5], [92, -32, 74, 22, 7], [-55, 42, 78, 20, 4],
    [22, 36, 70, 18, 6], [280, -34, 96, 26, 8], [670, -40, 110, 28, 9],
  ]) {
    const mm = new T.Mesh(
      new T.PlaneGeometry(mw, mh),
      new T.MeshBasicMaterial({ map: mistTex, transparent: true, opacity: 0.42, depthWrite: false, side: T.DoubleSide }),
    );
    mm.position.set(mx, height(mx, mz) + myOff, mz);
    mm.rotation.y = 0.25;
    scene.add(mm);
    godRays.push(mm);
  }

  for (let i = 0; i < 5; i++) {
    let o = ship();
    o.position.set(-54 - i * 6, 0, (i % 2 ? 1 : -1) * (16 + R() * 17));
    o.rotation.y = i;
    o.scale.setScalar(1.7);
  }
  for (let i = 0; i < 45; i++) {
    let x = 23 + R() * 17,
      z = -24 - R() * 12;
    rock(fixed, 0x59604a, x, 7, z, 8, 10 + R() * 16, 9);
    block(x, z, 3, 14);
  }
  // Realistic multi-layered Sahyadri parabolic waterfall (PBR craggy basalt cliff, mossy boulders, lacy twin-stream cascades & boiling plunge pool!)
  const cliffPbr = new T.MeshStandardMaterial({
    color: 0x5c5b52,
    map: textures[6],
    normalMap: textures[7],
    roughnessMap: textures[8],
    roughness: 0.56,
    metalness: 0.04,
    normalScale: new T.Vector2(1.4, 1.4),
  });
  const wetCliffPbr = new T.MeshStandardMaterial({
    color: 0x3b403c,
    map: textures[6],
    normalMap: textures[7],
    roughnessMap: textures[8],
    roughness: 0.28,
    metalness: 0.08,
    normalScale: new T.Vector2(1.6, 1.6),
  });
  const mossCapPbr = new T.MeshStandardMaterial({
    color: 0x4b5d3e,
    map: textures[6],
    normalMap: textures[7],
    roughness: 0.85,
    normalScale: new T.Vector2(1.1, 1.1),
  });
  function cragGeo(seed, rad, sx, sy, sz) {
    const g = new T.IcosahedronGeometry(rad, 3);
    const pa = g.attributes.position;
    for (let k = 0; k < pa.count; k++) {
      const vx = pa.getX(k), vy = pa.getY(k), vz = pa.getZ(k);
      const n = 0.84 + 0.16 * sin(vx * 1.45 + seed) * cos(vy * 1.35 - seed * 0.6) + 0.09 * sin(vz * 2.4 + vx * 1.7);
      pa.setXYZ(k, vx * sx * n, vy * sy * n, vz * sz * n);
    }
    g.computeVertexNormals();
    return g;
  }
  function addCrag(mat, seed, x, y, z, rad, sx, sy, sz, ry = 0) {
    const m = new T.Mesh(cragGeo(seed, rad, sx, sy, sz), mat);
    m.position.set(x, y, z);
    m.rotation.set((seed % 3) * 0.12 - 0.12, ry, ((seed * 7) % 3) * 0.08 - 0.08);
    m.castShadow = true;
    m.receiveShadow = true;
    fixed.add(m);
  }
  // Rugged PBR dark wet basalt gorge wall set cleanly behind the falling sheet (zero clipping!)
  addCrag(wetCliffPbr, 1.2, 36.8, 6.2, -23.9, 4.6, 1.85, 2.15, 0.82, 0.15);
  // Left & right stepped mossy rock banks organically framing the falls (no smooth grey cones or flat box bar!)
  addCrag(cliffPbr, 2.4, 31.3, 5.2, -20.5, 3.2, 1.15, 1.85, 1.05, 0.5);
  addCrag(cliffPbr, 3.1, 32.1, 10.6, -21.2, 2.6, 1.1, 1.25, 0.98, -0.3);
  addCrag(mossCapPbr, 4.0, 32.5, 13.6, -21.3, 2.2, 1.2, 0.65, 0.95, 0.4);
  addCrag(cliffPbr, 5.2, 42.3, 5.0, -20.3, 3.4, 1.18, 1.85, 1.05, -0.4);
  addCrag(cliffPbr, 6.3, 41.4, 10.8, -21.0, 2.7, 1.1, 1.25, 0.98, 0.6);
  addCrag(mossCapPbr, 7.1, 41.0, 13.7, -21.1, 2.25, 1.25, 0.62, 0.95, -0.2);
  // Natural stepped crest rocks shaping the lip where river pours over
  addCrag(wetCliffPbr, 8.2, 34.1, 13.4, -20.9, 1.5, 1.1, 0.52, 0.85, 0.1);
  addCrag(wetCliffPbr, 9.4, 39.5, 13.3, -20.8, 1.6, 1.1, 0.5, 0.9, -0.2);
  addCrag(mossCapPbr, 10.1, 36.8, 13.9, -22.5, 2.2, 1.7, 0.58, 0.95, 0.0);
  // Recessed dark wet basalt back-ledge behind the upper stream (no rock egg poking through cascade!)
  addCrag(wetCliffPbr, 11.7, 36.8, 7.6, -22.2, 1.35, 1.4, 0.9, 0.75, 0.35);
  // Plunge-pool foreground wet boulders grounding the base into the river
  for (let [bx, by, bz, br, bs] of [
    [32.9, 0.7, -16.8, 1.35, 1.1],
    [33.8, 0.3, -15.6, 0.9, 0.8],
    [40.6, 0.8, -16.5, 1.4, 1.15],
    [39.4, 0.35, -15.4, 0.95, 0.85],
    [36.9, 0.25, -18.2, 1.05, 0.75],
  ])
    addCrag(wetCliffPbr, bx * 0.7 + bz, bx, by, bz, br, bs, 0.72, bs, bx);
  // Build curved parabolic falling water sheet ribbon
  function makeFallGeo(wTop, wBot, hFall, zStart, zThrow, bulge) {
    const segX = 36, segY = 48;
    const geo = new T.BufferGeometry();
    const pos = [], uvs = [], idx = [];
    for (let j = 0; j <= segY; j++) {
      const v = j / segY; // 0 = crest lip, 1 = plunge impact
      const y = hFall * (1 - Math.pow(v, 1.42)) - 0.12;
      const z = zStart + zThrow * Math.pow(v, 1.26);
      const w = wTop + (wBot - wTop) * Math.pow(v, 0.9);
      for (let i = 0; i <= segX; i++) {
        const u = i / segX;
        const arch = Math.sin(u * PI) * bulge * (0.25 + 0.75 * v);
        const ripple = Math.sin(u * PI * 7.0 + v * 5.0) * 0.08 * v;
        pos.push(36.8 + (u - 0.5) * w, y, z + arch + ripple);
        uvs.push(u, v);
      }
    }
    for (let j = 0; j < segY; j++)
      for (let i = 0; i < segX; i++) {
        const a = j * (segX + 1) + i, b = a + 1, c = a + segX + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  const fallShader = (speedY, scaleU, thresholdLo, opacityBase, tint) =>
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: {
        t: water.material.uniforms.t,
        uSpeed: { value: speedY },
        uScaleU: { value: scaleU },
        uLo: { value: thresholdLo },
        uOp: { value: opacityBase },
        uTint: { value: new T.Color(tint) },
      },
      vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
        uniform float t, uSpeed, uScaleU, uLo, uOp;
        uniform vec3 uTint;
        varying vec2 vUv; varying vec3 vN;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p){
          vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
        }
        float fbm(vec2 p){ float s=0.,a=.5; for(int k=0;k<4;k++){ s+=a*noise(p); p*=2.06; a*=.5; } return s; }
        void main(){
          float u = vUv.x, v = vUv.y;
          // High-contrast vertical falling water filaments so dark wet basalt shows through between ribbons!
          vec2 sv = vec2(u * uScaleU, v * 3.8 - t * uSpeed);
          float s1 = fbm(sv + vec2(0.0, sin(u * 21.0) * 0.18));
          float s2 = fbm(sv * vec2(2.6, 1.9) + vec2(3.7, -t * uSpeed * 0.62));
          float streak = s1 * 0.58 + s2 * 0.42;
          // Natural lacy curtain variation across the full parabolic cascade width
          float splitMask = 1.0;
          float edgeIrreg = smoothstep(0.0, 0.16 + 0.08 * s1, u) * smoothstep(0.0, 0.16 + 0.08 * s2, 1.0 - u);
          float topFade = smoothstep(0.0, 0.06, v);
          float impact = smoothstep(0.74, 1.0, v);
          float crest = 1.0 - smoothstep(0.0, 0.14, v);
          float filament = smoothstep(uLo, 0.86, streak + impact * 0.28 + crest * 0.18);
          float whiteFoam = smoothstep(0.42, 0.88, streak + impact * 0.36 + crest * 0.16);
          vec3 deepCol = uTint * (0.48 + 0.52 * abs(vN.z));
          vec3 waterCol = mix(deepCol, vec3(0.91, 0.97, 0.98), whiteFoam * 0.82);
          float alpha = uOp * edgeIrreg * topFade * splitMask * (0.14 + 0.86 * filament);
          gl_FragColor = vec4(waterCol, clamp(alpha, 0.0, 0.88));
        }`,
    });
  // Layer A: translucent deep teal-sapphire falling glass core (lets wet basalt peek through!)
  const fallCore = new T.Mesh(makeFallGeo(4.8, 6.2, 13.7, -19.6, 2.85, 0.28), fallShader(1.6, 12.0, 0.20, 0.68, 0x0f5564));
  fallCore.castShadow = false;
  scene.add(fallCore);
  // Layer B: high-contrast lacy cascading twin ribbons
  const fallMain = new T.Mesh(makeFallGeo(5.0, 6.8, 13.8, -19.3, 3.05, 0.44), fallShader(2.45, 20.0, 0.34, 0.78, 0x5caab3));
  fallMain.castShadow = false;
  scene.add(fallMain);
  // Layer C: delicate whitewater spray outer filaments
  const fallVeil = new T.Mesh(makeFallGeo(5.2, 7.3, 13.6, -18.95, 3.35, 0.58), fallShader(3.05, 29.0, 0.48, 0.50, 0xe4f6f8));
  fallVeil.castShadow = false;
  scene.add(fallVeil);
  // Churning aerated whitewater plunge pool boil with concentric outward foam rings
  const poolMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { t: water.material.uniforms.t },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      uniform float t; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
      void main(){
        vec2 c = vUv * 2.0 - 1.0;
        float r = length(c);
        if(r > 1.0) discard;
        float ang = atan(c.y, c.x);
        float swirl = noise(vec2(r * 8.0 - t * 1.5, ang * 3.5 + sin(t * 0.4)));
        float rings = 0.5 + 0.5 * sin(r * 24.0 - t * 4.4 + swirl * 3.2);
        float coreBoil = 1.0 - smoothstep(0.0, 0.42, r);
        float fade = 1.0 - smoothstep(0.30, 1.0, r);
        float foam = clamp(coreBoil * 0.85 + rings * swirl * fade * 0.65, 0.0, 1.0);
        vec3 col = mix(vec3(0.09, 0.42, 0.48), vec3(0.92, 0.98, 0.99), smoothstep(0.28, 0.80, foam));
        gl_FragColor = vec4(col, foam * fade * 0.82);
      }`,
  });
  const poolDisc = new T.Mesh(new T.CircleGeometry(5.8, 48).rotateX(-PI / 2), poolMat);
  poolDisc.position.set(36.8, 0.09, -16.4);
  poolDisc.castShadow = false;
  scene.add(poolDisc);
  // Subtle sunlit rainbow shimmer arc across the waterfall spray mist
  const rbCanvas = document.createElement("canvas");
  rbCanvas.width = 256; rbCanvas.height = 128;
  const rba = rbCanvas.getContext("2d");
  const rbg = rba.createRadialGradient(128, 128, 66, 128, 128, 118);
  rbg.addColorStop(0, "rgba(255,0,0,0)");
  rbg.addColorStop(0.2, "rgba(110,140,255,0.42)");
  rbg.addColorStop(0.36, "rgba(70,220,235,0.46)");
  rbg.addColorStop(0.52, "rgba(110,240,120,0.44)");
  rbg.addColorStop(0.68, "rgba(255,220,90,0.48)");
  rbg.addColorStop(0.84, "rgba(255,115,85,0.44)");
  rbg.addColorStop(1, "rgba(255,0,0,0)");
  rba.fillStyle = rbg;
  rba.fillRect(0, 0, 256, 128);
  fallRainbow = new T.Mesh(
    new T.PlaneGeometry(8.6, 4.3),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(rbCanvas),
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    }),
  );
  fallRainbow.position.set(36.8, 2.9, -14.9);
  fallRainbow.castShadow = false;
  scene.add(fallRainbow);
  expand(fixed, block);
  scatter(fixed, block);
  targets.forEach(({ x, z }, i) => {
    let y = height(x, z);
    if (i % 2) {
      for (let j = 0; j < 5; j++)
        pole(
          fixed,
          j % 2 ? gold : stone,
          x,
          y + 0.16 + j * 0.28,
          z,
          2.18 - j * 0.31,
          0.3,
          2.18 - j * 0.31,
        );
      let ring = mesh(
        fixed,
        new T.TorusGeometry(0.63, 0.07, 10, 32),
        gold,
        x,
        y + 2,
        z,
      );
      ring.rotation.y = PI / 2;
      ball(fixed, gold, x, y + 2, z, 0.35, 0.35, 0.35);
      block(x, z, 0.88);
    } else {
      let a = person([0xe88621, 0x717429, 0x7b2943][i / 2]);
      a.position.set(x, y, z);
      a.rotation.y = i ? -PI / 2 : PI / 2;
      actors.push(a);
      block(x, z, 0.38, 1.9);
    }
  });
  for (let a of relics)
    items.push(
      mesh(
        scene,
        new T.OctahedronGeometry(0.36),
        new T.MeshStandardMaterial({ color: gold, emissive: 0xaa6611 }),
        a.x,
        height(a.x, a.z) + 1,
        a.z,
      ),
    );
  // Keep roofs outside the static batch so entering a house really hides the roof.
  fixed.updateMatrixWorld();
  for (const house of houseRoofs) {
    scene.attach(house.g);
    house.g.traverse(o => {
      if (!o.isMesh) return;
      o.material = Object.assign(o.material.clone(), archTex.roof);
      o.material.color.setHex(0xbe8975);
    });
  }
  let batches = {};
  fixed.traverse((o) => {
    if (o.isMesh) {
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      (batches[o.material.uuid] ??= { mat: o.material, parts: [] }).parts.push(
        g,
      );
    }
  });
  scene.remove(fixed);
  let stoneTex = noise();
  stoneTex.repeat.set(2, 2);

  Object.values(batches).forEach(({ mat, parts }) => {
    // Keep small batches together. Split heavy, opaque batches spatially so
    // the camera and shadow frusta can reject whole streets behind them.
    const groups=new Map();
    if(!mat.transparent && parts.length>6 &&
        parts.reduce((n,g)=>n+g.attributes.position.count,0)>24000){
      for(const part of parts){
        part.computeBoundingBox();
        const {min:lo,max:hi}=part.boundingBox;
        const key=Math.floor((lo.x+hi.x)/72)*1024+Math.floor((lo.z+hi.z+36)/72);
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(part);
      }
    }else groups.set(0,parts);
    function bake(groupParts){
      const geom = mergeGeometries(groupParts);
      // Project surfaces at a consistent world scale, including stone insets.
      const pos = geom.attributes.position,
        nor = geom.attributes.normal,
        uv = geom.attributes.uv;
      if (pos && nor && uv) {
        for (let i = 0; i < pos.count; i++) {
          let px = pos.getX(i),
            py = pos.getY(i),
            pz = pos.getZ(i);
          let nx = abs(nor.getX(i)),
            ny = abs(nor.getY(i)),
            nz = abs(nor.getZ(i));
          if (ny > nx && ny > nz) uv.setXY(i, px * 0.19, pz * 0.19);
          else if (nx > nz) uv.setXY(i, pz * 0.28, py * 0.28);
          else uv.setXY(i, px * 0.28, py * 0.28);
        }
        uv.needsUpdate = true;
      }
      geom.computeBoundingSphere();
      const batch=mesh(scene,geom,mat,0,0,0);
      batch.updateMatrix();
      batch.matrixAutoUpdate=false;
    }
    if (
      mat === mats[0x914331] ||
      mat === mats[0x713627] ||
      mat === mats[0x963528] ||
      mat === mats[0x913a21]
    ) {
      mat = Object.assign(mat.clone(), archTex.roof);
      mat.color.setHex(0xcdae9b);
      mat.roughness = 0.88;
      mat.normalScale.set(1.15, 1.15);
    } else if (mat === mats[cream] || mat === mats[0xf1d5a0]) {
      mat = Object.assign(mat.clone(), archTex.plaster);
      mat.color.setHex(0xf2e6cf);
      mat.roughness = 0.92;
      mat.normalScale.set(0.95, 0.95);
    } else if (
      mat === mats[stone] ||
      mat === mats[0x966747] ||
      mat === mats[0xd4af7a] ||
      mat === mats[0xb99368] ||
      mat === mats[0x72533a]
    ) {
      const stoneColor =
        mat === mats[0xd4af7a]
          ? 0xcab299
          : mat === mats[0x72533a]
            ? 0x74604a
            : mat === mats[0x966747]
              ? 0x937558
              : 0xb59e84;
      mat = Object.assign(mat.clone(), archTex.stone);
      mat.color.setHex(stoneColor);
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.sill = { value: height(96, 0) };
        sh.vertexShader =
          "varying vec3 masonry;\n" +
          sh.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n masonry=position;",
          );
        sh.fragmentShader =
          "varying vec3 masonry; uniform float sill;\n" +
          sh.fragmentShader.replace(
            "#include <map_fragment>",
            `
        // Prevent the overlapping central relief from showing through the recess.
        if(abs(masonry.z)<2.1 && masonry.x>87.87 && masonry.x<89.55 && masonry.y<sill+5.55 && masonry.y>sill)discard;
        #include <map_fragment>
        vec2 face=vec2(masonry.x+masonry.z,masonry.y)*.137;
        vec3 wear=texture2D(map,face).rgb;
        vec2 slab=face*vec2(6.,11.);
        slab.x+=.5*mod(floor(slab.y),2.);
        vec2 edge=abs(fract(slab)-.5);
        float joint=smoothstep(.484,.50,max(edge.x,edge.y))*(1.-smoothstep(.01,.12,fwidth(slab.y)));
        diffuseColor.rgb*=(.65+1.43*wear)*(1.-.38*joint);
        `,
          );
      };
      mat.roughness = 0.9;
      mat.normalScale.set(1.25, 1.25);
    } else if (
      mat === mats[brown] ||
      mat === mats[0x623b20] ||
      mat === mats[0x4b2c17] ||
      mat === mats[0x5c371d] ||
      mat === mats[0x3b2212] ||
      mat === mats[0x7a5730]
    ) {
      mat = Object.assign(mat.clone(), archTex.wood);
      mat.color.setHex(0xb88b68);
      mat.roughness = 0.84;
      mat.normalScale.set(1.1, 1.1);
    } else {
      mat = mat.clone();
      mat.map = stoneTex;
      if (mat.color.getHex() === gold) {
        mat.metalness = 0.69;
        mat.roughness = 0.39;
      }
    }
    mat.needsUpdate = true;
    for(const groupParts of groups.values())bake(groupParts);
  });
  hero = person(0x187079);
  // Iconic flowing crimson-gold royal cape matching loading_art.jpg & loading_art_2.jpg!
  hero.cape.visible = true;
  const scabMat = new T.MeshStandardMaterial({
    color: 0x652716,
    map: getWeave(),
    roughness: 0.68,
  });
  const scabbard = group(hero.body, 0.14, 0.16, -0.21);
  scabbard.rotation.set(0.18, 0, -0.62);
  pole(scabbard, scabMat, 0, 0, 0, 0.056, 0.92, 0.036);
  pole(scabbard, gold, 0, 0.44, 0, 0.064, 0.06, 0.044);
  pole(scabbard, gold, 0, -0.45, 0, 0.046, 0.07, 0.032);
  hero.scabbardMat = scabMat;
  // Diagonal leather baldric strap across chest & back
  tube(
    hero.body,
    new T.MeshStandardMaterial({ color: 0x3b2112, roughness: 0.55 }),
    0.018,
    [
      [-0.17, 0.52, -0.04],
      [-0.02, 0.34, 0.16],
      [0.17, 0.14, 0.04],
      [0.06, 0.08, -0.18],
    ],
  );
  let quiver = group(hero.body, -0.14, 0.26, -0.24);
  quiver.rotation.z = 0.46;
  pole(quiver, brown, 0, 0, 0, 0.122, 0.52, 0.122);
  for (let h of [-0.24, -0.21, 0.22, 0.26])
    pole(quiver, gold, 0, h, 0, 0.127, 0.016, 0.127);
  for (let j = 0; j < 5; j++) {
    let a = group(quiver, (j - 2) * 0.018, 0.27, 0);
    a.rotation.z = (2 - j) * 0.061;
    pole(a, cream, 0, 0.094, 0, 0.01, 0.31, 0.01);
    ball(a, 0x85401d, 0, 0.207, 0, 0.028, 0.08, 0.018);
  }
  boat = ship();
  horse = mount();
  equipment();
  updateDistricts = buildDistricts(T,scene,archTex,obstacles,height,{camps,trailDist,houseWindows,lamps:districtLamps,weave:getWeave()});
  neighbors();
  // Round brass-rimmed Indian shield (dhal) for active block (hold X / B)
  shieldMesh = group(hero.body, -0.38, 0.22, 0.22);
  const dhalRim = new T.Mesh(new T.CylinderGeometry(0.32, 0.3, 0.055, 20).rotateX(PI / 2), new T.MeshStandardMaterial({ color: 0xc9963e, metalness: 0.78, roughness: 0.32 }));
  const dhalCore = new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 0.07, 18).rotateX(PI / 2), new T.MeshStandardMaterial({ color: 0x4d1d14, roughness: 0.52 }));
  const dhalBoss = new T.Mesh(new T.SphereGeometry(0.065, 10, 8), gold);
  dhalBoss.position.z = 0.04;
  shieldMesh.add(dhalRim, dhalCore, dhalBoss);
  shieldMesh.visible = false;
  // Water ripple ring for wading / swimming
  rippleRing = new T.Mesh(
    new T.RingGeometry(0.45, 0.62, 28).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.45, depthWrite: false, side: T.DoubleSide }),
  );
  rippleRing.visible = false;
  scene.add(rippleRing);
  // Subtle foam wake behind sailing boat
  boatWake = new T.Mesh(
    new T.PlaneGeometry(1.7, 5.2).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.32, depthWrite: false, side: T.DoubleSide }),
  );
  boatWake.position.set(0, 0.05, -3.4);
  boatWake.visible = false;
  boat.add(boatWake);
  expansion = createExpansion({
    T, scene, group, box, pole, ball, mesh, tube, form,
    floor, height, blocked, dist, say, panel, button, close, save,
    honor, chime, tone, sfxWeapon, spawnHitSparks, roarSfx,
    person, ship, camps, residents,
    getP: () => p,
    setFocus: (f) => { if (!focus) focus = f; },
    setPin: (v) => { pin = v; lastRoute = ""; },
    clearRoute: () => { lastRoute = ""; },
    setCut: (v) => { cut = v; },
    getTime: () => time,
    getYaw: () => yaw,
    setYaw: (v) => { yaw = v; },
    getCam: () => cam,
    getNight: () => night,
    getCloud: () => cloud,
    getRain: () => rainfall,
    setTimeOfDay: restUntil,
    getKeys: () => keys,
    isActive: () => active,
    triggerEnding: () => menu(),
    resetPlayerSafe: () => { p.x = -26; p.z = 0; p.mode = "foot"; p.hp = 100; save(); },
    getArchTex: () => archTex,
    getWeave,
    getGranite: () => granite,
    getCrown: () => crown, palmFrond,
    brown, cream, gold, red,
    addBoxObstacle: (x, z, rx, rz, h) => obstacles.push({ x, z, rx, rz, h }),
    damagePlayer,
  });
  expansion.buildWorld();
  storyEngine = createStoryEngine({
    T, scene, group, floor, height, dist, say, panel, button, close, save,
    honor, chime, tone, person, makeMount:mount, woodMaps:archTex.wood, weave:getWeave(),
    takePhoto,
    homeZ: homeZ(),
    getYaw: () => yaw,
    clearInput,
    freeze() {
      active = false;
      clearInput();
      $("hud").hidden = true;
      if (document.pointerLockElement) document.exitPointerLock();
    },
    voices,
    setTalking(value) { if (speaker) speaker.talking = value; },
    frameSpeaker(o) {
      o.rotation.y = atan2(p.x - o.position.x, p.z - o.position.z);
      speaker = o;
    },
    getP: () => p,
    setFocus: (f) => { focus = f; },
    setPin: (v) => { pin = v; lastRoute = ""; },
    getTime: () => time,
    getCam: () => cam,
    setCut: (v) => {
      cut = v;
      if (!v && !storyEngine?.isOverlayOpen()) lock();
    },
    setMode: (m) => {
      p.mode = m;
      if (m === "boat" || m === "horse") Object.assign(p[m], {x:p.x, z:p.z});
    },
    isActive: () => active,
    openSettings: () => settings(close),
    openWorldMap: atlas,
    openPause: pause,
    returnToMenu: menu,
    openSideQuests: () => expansion?.missionsMenu(close),
    resumeIfInGame: () => {
      releaseSpeaker();
      $("hint").style.visibility = "visible";
      if ($("cover").hidden && $("veil").hidden) {
        active = true;
        $("hud").hidden = false;
      }
    },
    toggleFull,
    getActors: () => actors,
    getResidentByName: (nm) => residents.find((r) => r.name === nm),
    setHeroTransform: (hx, hz, hyaw) => {
      p.vault = false;
      clearInput();
      boatSpeed = boatYawVel = horseSpeed = horseBank = horseTurnVel = speed = 0;
      altitude = vertical = 0;
      p.x = hx; p.z = hz; yaw = hyaw;
      hero.position.set(hx, floor(hx, hz), hz);
      hero.visible = true;
      for (const hr of houseRoofs) hr.g.visible = abs(hx-hr.x)>=hr.rx || abs(hz-hr.z)>=hr.rz;
      hero.rotation.y = PI - hyaw;
      eyeSmooth = -100;
    },
    getGameState: () => ({ active, quality, saveKey,forward:!!keys.w }),
    onJournalOpen: () => {},
  });
  let drops = [];
  for (let i = 0; i < 950; i++) {
    let x = R() * 36 - 18,
      y = R() * 22,
      z = R() * 36 - 18;
    drops.push(x, y, z, x + 0.22, y + 0.88, z + 0.08);
  }
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(drops, 3));
  rain = new T.LineSegments(
    g,
    new T.LineBasicMaterial({
      color: 0xcceeff,
      transparent: true,
      opacity: 0.36,
    }),
  );
  scene.add(rain);
  let dome = mesh(
    scene,
    new T.SphereGeometry(280, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: {
        skyTex: { value: horizon },
        light: water.material.uniforms.light,
        t: water.material.uniforms.t,
        sunDir: { value: new V(-0.7, 0.35, -0.4).normalize() },
      },
      vertexShader:
        "varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `
      varying vec3 v;
      uniform sampler2D skyTex;
      uniform float light,t;
      uniform vec3 sunDir;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
      }
      float fbm(vec2 p){
        float s=0.,a=.5;
        for(int k=0;k<4;k++){s+=a*noise(p);p*=2.04;a*=.5;}
        return s;
      }
      void main(){
        vec3 d=normalize(v);
        vec3 tex=texture2D(skyTex,vec2(.5+abs(atan(d.z,-d.x))*.44+.06*sin(t*.012)*smoothstep(.07,.45,d.y),.39+d.y*1.03)).rgb;
        float n=smoothstep(.12,.6,-cos(t*.01309));
        // Rayleigh-like golden-horizon to crisp sapphire-zenith atmospheric gradient
        float hFade=1.-smoothstep(.0,.32,max(0.,d.y));
        vec3 zenith=vec3(.065,.235,.49);
        vec3 horiz=vec3(.69,.72,.67);
        vec3 atmo=mix(zenith,horiz,pow(hFade,1.55));
        vec3 c=mix(pow(tex,vec3(1.6))*vec3(1.02,1.,.97),atmo,.47);
        // Mie scattering sun corona + crisp golden solar disc
        float sDot=max(0.,dot(d,normalize(sunDir)));
        c+=vec3(1.0,.72,.34)*pow(sDot,7.)*.48*(1.-n);
        c+=vec3(1.25,.94,.62)*(pow(sDot,500.)*.46+smoothstep(.99976,.99994,sDot)*3.5)*(1.-n);
        // Drifting volumetric-style rim-lit monsoon cumulus clouds (visible low on the horizon!)
        if(d.y>.018){
          vec2 cuv=d.xz/(d.y+.14)*1.35+vec2(t*.006,-t*.004);
          float cl=fbm(cuv);
          float clDensity=smoothstep(.42,.72,cl)*smoothstep(.018,.14,d.y);
          float clRim=smoothstep(.40,.62,fbm(cuv+normalize(sunDir.xz+.001)*.08));
          vec3 clLit=mix(vec3(.62,.70,.79),vec3(1.22,.96,.72),pow(sDot,1.8)*.55+.45*clRim);
          vec3 clCol=mix(clLit*mix(.88,1.08,1.-clRim),vec3(.09,.12,.18),n);
          c=mix(c,clCol,clDensity*.72);
        }
        // Crisp night moon & subtle twinkling stars
        c=mix(c,c*vec3(.36,.44,.54)+vec3(.58,.80,1.)*2.6*smoothstep(.9982,.9992,dot(d,normalize(vec3(.78,.35,-.38)))),n);
        if(n>.1 && d.y>.12){
          vec2 sp=floor(d.xz/(d.y+.02)*180.);
          float st=smoothstep(.994,.999,hash(sp))*(.55+.45*sin(t*2.4+hash(sp+7.)*6.28));
          c+=vec3(.92,.96,1.)*st*n*smoothstep(.12,.38,d.y);
        }
        gl_FragColor=vec4(mix(c*light,vec3(.04,.055,.07),n*(1.-smoothstep(.01,.22,d.y))*.72),1.);
      }`,
    }),
    0,
    0,
    0,
  );
  dome.castShadow = false;
  stars = dome;
  fieldwork();
  const markets=camps.slice(8).filter(a=>a.id!==31);
  updateFestival=festivalRoads(T,scene,archTex.wood,getWeave(),markets,height,blocked,districtLamps);
  updateScenery=placeScenery(T,scene,height,markets,blocked,obstacles);
  waysides=planWaysides(lanes.filter(l=>!seaLanes.includes(l)),camps,height,trailDist,blocked);
  updateWaysides=buildWaysides(scene,archTex,obstacles,waysides,getWeave());
  populateTrails();
  // Create hanging brass lamp posts & pooled dynamic PointLights (closest 6 glow real-time!)
  const lIron = new T.MeshStandardMaterial({
    color: 0x2a241e,
    roughness: 0.55,
    metalness: 0.8,
  });
  const lFlame = new T.MeshBasicMaterial({ color: 0xffc668 });
  for (let lp of villageLamps) {
    const g = group(scene, lp.x, lp.y, lp.z);
    pole(g, lIron, 0, 0.12, 0, 0.04, 0.25, 0.04);
    mesh(g, new T.OctahedronGeometry(0.11), lFlame, 0, -0.05, 0);
    pole(g, lIron, 0, -0.17, 0, 0.16, 0.04, 0.16);
    lp.flame = g.children[1];
  }
  for (let i = 0; i < 6; i++) {
    const pl = new T.PointLight(0xff9f44, 0, 18, 1.8);
    scene.add(pl);
    lanternPool.push(pl);
  }
  // Billowing volumetric waterfall plunge-pool mist clouds (animated rising & expanding in update())
  const mc = document.createElement("canvas");
  mc.width = mc.height = 128;
  const ma = mc.getContext("2d"),
    mg = ma.createRadialGradient(64, 64, 6, 64, 64, 60);
  mg.addColorStop(0, "rgba(240,250,255,0.48)");
  mg.addColorStop(0.55, "rgba(225,244,250,0.18)");
  mg.addColorStop(1, "rgba(235,248,255,0)");
  ma.fillStyle = mg;
  ma.fillRect(0, 0, 128, 128);
  const mistTex2 = new T.CanvasTexture(mc);
  fallMist = [];
  for (let i = 0; i < 28; i++) {
    const sm = new T.SpriteMaterial({
      map: mistTex2,
      transparent: true,
      depthWrite: false,
      opacity: 0.34,
    });
    const sp = new T.Sprite(sm);
    const seed = {
      sp,
      sm,
      phase: i / 28,
      xOff: (R() - 0.5) * 7.2,
      zOff: (R() - 0.5) * 2.8,
      spd: 0.16 + R() * 0.12,
      baseScale: 3.4 + R() * 2.8,
    };
    sp.position.set(36.8 + seed.xOff, 1.0 + R() * 3.0, -16.5 + seed.zOff);
    sp.scale.setScalar(seed.baseScale);
    scene.add(sp);
    fallMist.push(seed);
  }
  // Expanding ground raindrop ripple rings around player
  const rGeo = new T.RingGeometry(0.12, 0.132, 22).rotateX(-PI / 2);
  rainSplash = new T.InstancedMesh(
    rGeo,
    new T.MeshBasicMaterial({
      color: 0x9ec8e8,
      transparent: true,
      opacity: 0.17,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    64,
  );
  rainSplash.frustumCulled = false;
  rainSplash.visible = false;
  scene.add(rainSplash);
  // Floating golden monsoon dust motes by day / soft glowing round bokeh fireflies at dusk & night
  const dc = document.createElement("canvas");
  dc.width = dc.height = 32;
  const da = dc.getContext("2d"),
    dg = da.createRadialGradient(16, 16, 1, 16, 16, 15);
  dg.addColorStop(0, "rgba(255,255,255,1)");
  dg.addColorStop(0.35, "rgba(255,244,200,0.6)");
  dg.addColorStop(1, "rgba(255,230,150,0)");
  da.fillStyle = dg;
  da.fillRect(0, 0, 32, 32);
  const dPos = new Float32Array(150 * 3);
  for (let i = 0; i < 150; i++) {
    dPos[i * 3] = (R() - 0.5) * 30;
    dPos[i * 3 + 1] = 0.7 + R() * 5.8;
    dPos[i * 3 + 2] = (R() - 0.5) * 30;
  }
  const dGeo = new T.BufferGeometry();
  dGeo.setAttribute("position", new T.BufferAttribute(dPos, 3));
  dustMotes = new T.Points(
    dGeo,
    new T.PointsMaterial({
      map: new T.CanvasTexture(dc),
      color: 0xffe49c,
      size: 0.22,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  dustMotes.frustumCulled = false;
  scene.add(dustMotes);
  // Animated shoreline surf foam ribbons along Malabar coast & Tide Isle
  const fc = document.createElement("canvas");
  fc.width = 256;
  fc.height = 64;
  const fa = fc.getContext("2d");
  const fg = fa.createLinearGradient(0, 0, 0, 64);
  fg.addColorStop(0, "rgba(255,255,255,0)");
  fg.addColorStop(0.45, "rgba(235,248,246,0.52)");
  fg.addColorStop(0.6, "rgba(255,255,255,0.68)");
  fg.addColorStop(1, "rgba(255,255,255,0)");
  fa.fillStyle = fg;
  fa.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 220; i++) {
    fa.fillStyle = "rgba(255,255,255,0.35)";
    fa.fillRect(R() * 256, 18 + R() * 30, 8 + R() * 18, 2 + R() * 3);
  }
  const fTex = new T.CanvasTexture(fc);
  fTex.wrapS = T.RepeatWrapping;
  fTex.repeat.set(14, 1);
  const fMat = new T.MeshBasicMaterial({
    map: fTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: T.DoubleSide,
  });
  shoreFoam = group(scene);
  const coastRibbon = mesh(
    shoreFoam,
    new T.PlaneGeometry(140, 2.4).rotateX(-PI / 2),
    fMat,
    -40.0,
    0.04,
    0,
  );
  coastRibbon.rotation.y = PI / 2;
  coastRibbon.castShadow = false;
  fMat.opacity = 0.28;
  const isleRing = mesh(
    shoreFoam,
    new T.RingGeometry(9.0, 10.1, 48).rotateX(-PI / 2),
    new T.MeshBasicMaterial({
      color: 0xe6f8f4,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
    -69,
    0.04,
    0,
  );
  isleRing.castShadow = false;
  // Reflective golden sunset puddles on muddy coastal & temple roads (matching reference images!)
  const pc = document.createElement("canvas");
  pc.width = pc.height = 128;
  const pa = pc.getContext("2d");
  const pg2 = pa.createRadialGradient(64, 64, 6, 64, 64, 58);
  pg2.addColorStop(0, "rgba(255,255,255,0.88)");
  pg2.addColorStop(0.5, "rgba(255,255,255,0.55)");
  pg2.addColorStop(0.8, "rgba(255,255,255,0.14)");
  pg2.addColorStop(1, "rgba(255,255,255,0)");
  pa.fillStyle = pg2;
  pa.fillRect(0, 0, 128, 128);
  pa.globalCompositeOperation = "destination-in";
  pa.beginPath();
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * PI * 2,
      r = 42 + 8 * sin(a * 5) + 5 * cos(a * 9) + 3 * sin(a * 13);
    if (!k) pa.moveTo(64 + cos(a) * r, 64 + sin(a) * r);
    else pa.lineTo(64 + cos(a) * r, 64 + sin(a) * r);
  }
  pa.closePath();
  pa.fillStyle = "#fff";
  pa.fill();
  const pudAlpha = new T.CanvasTexture(pc);
  const pudMat = new T.MeshStandardMaterial({
    color: 0xa89274,
    alphaMap: pudAlpha,
    roughness: 0.06,
    metalness: 0.42,
    transparent: true,
    opacity: 0.50,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (let [px, pz, pw, pd, rot] of [
    [-29.5, 1.2, 4.2, 2.3, 0.3],
    [-32.8, -0.9, 3.1, 1.9, -0.4],
    [-25.5, 2.1, 2.8, 1.4, 0.6],
    [49.0, 1.8, 3.8, 1.8, 0.15],
    [53.2, 0.4, 3.2, 1.4, -0.35],
    [60.8, 1.6, 2.9, 1.3, 0.4],
  ]) {
    const pg = new T.CircleGeometry(1, 24).rotateX(-PI / 2);
    pg.scale(pw * 0.5, 1, pd * 0.5);
    const pm = new T.Mesh(pg, pudMat);
    pm.position.set(px, floor(px, pz) + 0.032, pz);
    pm.rotation.y = rot;
    scene.add(pm);
  }
  // Soft warm portrait light for NPC dialogue close-ups
  portraitKey = new T.PointLight(0xffdfb0, 0, 8, 1.5);
  scene.add(portraitKey);
  scene.add(sun, sun.target, sky);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -32,
    right: 32,
    top: 32,
    bottom: -32,
    near: 0.5,
    far: 120,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.04;
  sun.shadow.bias = -0.00025;
  scene.fog = new T.FogExp2(0xf4cf96, 0.012);
  scene.background = scene.fog.color;
}
// Export the frozen world in 16 camera frusta. Reuse one planar reflection across tile edges.
async function takePhoto(ultra, progress) {
  if (capturing) return;
  const src = renderer.domElement, photo = document.createElement("canvas");
  const ctx = photo.getContext("2d", {alpha:false});
  const beforeWater = tidal.onBeforeRender;
  const still = document.createElement("canvas");
  const oldShadows = renderer.shadowMap.autoUpdate;
  try {
    capturing = true;
    present();
    photo.width = ultra ? 7680 : src.width;
    photo.height = ultra ? 4320 : src.height;
    ctx.filter = src.style.filter || "none";
    if (!ultra) ctx.drawImage(src,0,0);
    else {
      still.width = src.width;
      still.height = src.height;
      still.getContext("2d").drawImage(src,0,0);
      still.style.filter = src.style.filter;
      src.after(still);
      // Rendering a single giant floating point composer would overload many browsers.
      // Use the renderer's direct lighting and MSAA with the current scene materials.
      const lens = cam.clone();
      const tw = 1920, th = 1080;
      renderer.setDrawingBufferSize(tw,th,1);
      renderer.shadowMap.autoUpdate = false;
      tidal.onBeforeRender = () => {};
      for (let j=0;j<4;j++) for (let i=0;i<4;i++) {
        progress(j*4+i+1);
        await new Promise(resolve => requestAnimationFrame(resolve));
        lens.setViewOffset(7680,4320,i*tw,j*th,tw,th);
        renderer.render(scene,lens);
        if (renderer.getContext().isContextLost()) throw Error("Graphics memory exhausted");
        ctx.drawImage(src,i*tw,j*th);
      }
    }
    const blob = await new Promise(resolve => photo.toBlob(resolve,"image/png"));
    if (!blob) throw Error("PNG encoding failed");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "monsoon-trail-"+photo.width+"x"+photo.height+".png";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  } finally {
    renderer.shadowMap.autoUpdate = oldShadows;
    tidal.onBeforeRender = beforeWater;
    capturing = false;
    photo.width = 1;
    still.remove();
    resize();
    present();
  }
}
function resize() {
  if (!renderer || capturing) return;
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  const dpr = [0.85, min(devicePixelRatio,1.25), clamp(devicePixelRatio,1,2), max(devicePixelRatio,1.5)][quality] || 1;
  const limit = min(renderer.capabilities.maxTextureSize, renderer.getContext().getParameter(renderer.getContext().MAX_RENDERBUFFER_SIZE));
  const budget = quality === 3 ? 7680*4320 : quality === 2 ? 3840*2160 : 2560*1440;
  const ratio = min(dpr * (quality === 0 ? resScale : 1), limit / max(innerWidth,innerHeight),
    7680 / max(innerWidth,innerHeight), Math.sqrt(budget / (innerWidth*innerHeight)));
  renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio);
  const canvas = renderer.domElement;
  largeFrame = canvas.width*canvas.height > 3840*2160;
  if (pipeline) {
    // Avoid allocating a second full set of HDR buffers above 4K.
    pipeline.setPixelRatio(1);
    pipeline.setSize(largeFrame ? 1 : canvas.width,largeFrame ? 1 : canvas.height);
  }
  if ($("renderSize")) $("renderSize").textContent = canvas.width+" × "+canvas.height+
    (largeFrame ? " · Direct render" : " · Gameplay")+" · P for 8K photos";
  const wantShadowSize = [1024, 2048, 2048, 4096][quality] ?? 2048;
  if (sun.shadow.mapSize.x !== wantShadowSize) {
    sun.shadow.mapSize.set(wantShadowSize, wantShadowSize);
    sun.shadow.map?.dispose?.();
    sun.shadow.map = null;
  }
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.00018;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.01;
  renderer.shadowMap.enabled = prefs.shade > 0;
  renderer.shadowMap.type =
    prefs.shade === 2 ? T.PCFShadowMap : T.PCFSoftShadowMap;
  renderer.toneMapping =
    prefs.grade === 0 ? T.NoToneMapping : T.ACESFilmicToneMapping;
  renderer.domElement.style.filter =
    prefs.grade === 2 ? "contrast(1.035) saturate(1.09)" : "saturate(1.12)";
  const maxAniso = Math.min(16, renderer.capabilities?.getMaxAnisotropy?.() || 8);
  const wantAniso = Math.min(maxAniso, prefs.surface || 8);
  for (let t of [...textures, ...Object.values(archTex).flatMap(Object.values)])
    if (t && t.anisotropy !== wantAniso) {
      t.anisotropy = wantAniso;
      t.needsUpdate = true;
    }
  for (let { inst, i } of tiles)
    if (i > 1) inst.count = Math.ceil(inst.instanceMatrix.count * prefs.cover);
  cam.far = 300 + prefs.reach * 70;
  cam.updateProjectionMatrix();
}
function start(resume, demo = false) {
  p = {
    repute: {},
    honor: 0,
    bonds: {},
    promises: {},
    tint: 0xbc3211,
    visited: [],
    explored: {},
    seen: [],
    jobs: [0, 0, 0],
    hits: [],
    defeated: [],
    found: [],
    hp: 100,
    silver: 0,
    arrows: 16,
    ...(resume ? (safeLoad(saveKey) || fresh()) : fresh()),
  };
  p.story = validateStory(p.story);
  yaw = p.yaw ?? -PI / 2;
  time = p.time || 0;
  p.energy = 100;
  p.tired = false;
  pin = null;
  pitch = 0.26;
  pin = p.pin || null;
  // Legacy saves used a custom pin for the campaign marker.
  if (pin?.name && p.story.activeMissionId && storyEngine?.MISSIONS.some(m =>
    m.id === p.story.activeMissionId && m.objectives.some(o => o.label === pin.name))) pin = null;
  // Always enter the world unarmed, including older saves with a drawn bow.
  weapon = EMPTY_HANDS;
  lastScroll = -Infinity;
  scrollLatch = 0;
  scrollAmount = 0;
  cut = null;
  $("film").hidden = true;
  until = nextHit = 0;
  shots.splice(0).forEach(discardArrow);
  bufferedStrike=0;
  altitude = vertical = attackUntil = panX = panY = 0;
  action = 0;
  speed = 0;
  if (!renderer) {
    renderer = new T.WebGLRenderer({ antialias: true });
    document.body.prepend(renderer.domElement);
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    world();
    resize();
    requestAnimationFrame(loop);
  }
  if (
    resume &&
    p.mode !== "boat" &&
    blocked(p.x, p.z, p.mode === "horse" ? 0.58 : 0.34)
  ) {
    let ox = p.x,
      oz = p.z;
    relocate: for (let r = 0.45; r <= 14; r += 0.45)
      for (let i = 0; i < 16; i++) {
        let x = ox + r * sin((i * PI) / 8),
          z = oz + r * cos((i * PI) / 8);
        if (!blocked(x, z, 0.64) && floor(x, z) > 0.05) {
          p.x = x;
          p.z = z;
          break relocate;
        }
      }
  }
  predators.forEach(resetCat);
  for (let m of marks) m.o.visible = p.jobs[1]!==1 || !p.hits.includes(m.id);
  for (let f of foes) {
    f.o.visible = !p.defeated.includes(f.id);
    f.stun = f.strike = 0;
    f.hp = 2;
    f.x = 78 + f.id * 3;
    f.z = 48 + f.id;
  }
  honorUntil = 0;
  hero.rotation.y = PI - yaw;
  if (demo) return;
  stamina = 100;
  lastDraw = -1;
  eyeSmooth = -100;
  for (let a of residents) {
    a.x = a.home.x;
    a.z = a.home.z;
    a.wait = 0;
    a.route = null;
    a.returning = false;
  }
  boatSpeed = boatYawVel = horseSpeed = horseBank = horseTurnVel = hitStop = dodgeTimer = 0;
  blocking = mouseDown = false;
  expansion?.resetRun();
  storyEngine?.resetStory();
  $("cover").hidden = true;
  $("hud").hidden = false;
  close();
  save();
}
let last = 0,
  speed = 0;
const _camCenter = new V(),
  _camRay = new V();
let eyeSmooth = -100,
  cameraArm = 5;
let shotTime = 0;
function opening(now) {
  if (now - shotTime < 65) return;
  shotTime = now;
  time = now * 0.001;
  let a = now * 0.00024;
  let x = 61.0,
    z = -0.2,
    y = height(x, z);
  hero.visible = true;
  hero.position.set(x, y + 0.66, z);
  hero.rotation.y = 2.45;
  frameStep = 0.05;
  hero.pose(time, 0, true);
  gear.forEach((g) => (g.visible = false));
  horse.visible = true;
  horse.position.set(x, y, z);
  horse.rotation.y = 2.45;
  horse.pose(0);
  hero.position.y = y + horse.seatHeight();
  boat.position.set(-44, 0, 0);
  for (let o of actors) o.pose(0, 0, false);
  for (let o of residents) o.o.visible = false;
  // Heroic 3/4 silhouette: rider & royal horse right-of-center framed before towering golden Vijayanagara temple
  cam.position.set(
    54.2 + 0.2 * sin(a),
    y + 2.1 + 0.08 * cos(a),
    3.4 + 0.2 * sin(a * 0.7),
  );
  cam.lookAt(59.6, y + 2.3, -0.6);
  // Dramatic golden-hour sunrise vs cool monsoon slate-teal contrast matching loading_art.jpg!
  sky.color.setHex(0xb4d0d2);
  sky.groundColor.setHex(0x4c3f2b);
  sky.intensity = 0.96;
  sun.color.setHex(0xffd082);
  sun.intensity = 4.35;
  sun.position.set(82, 22, -20);
  sun.target.position.set(60, 2, -1);
  stars.position.copy(cam.position);
  rain.visible = false;
  vault.visible = false;
  tidal.visible = false;
  water.visible = true;
  water.material.uniforms.t.value = time;
  water.material.uniforms.light.value = 1;
  scene.fog.color.set(0xd2a973);
  scene.fog.density = 0.0115;
  wetWind.value = time;
  hero.cape.visible = true;
  if (hero.cape.userData?.uCape) hero.cape.userData.uCape.value.set(time * 1.4, 0.55, 1.0);
  if (dustMotes) {
    dustMotes.visible = true;
    dustMotes.position.set(60, 0, -1);
    dustMotes.material.color.setHex(0xffe19b);
    dustMotes.material.opacity = 0.44;
  }
  for (let { inst, i } of tiles)
    inst.visible =
      inst.boundingSphere.center.distanceTo(cam.position) <
      inst.boundingSphere.radius + 60;
  for (let { inst, id } of realPlots)
    inst.visible =
      inst.boundingSphere.center.distanceTo(cam.position) <
      inst.boundingSphere.radius + 55;
  renderer.render(scene, cam);
}
function visualOptions() {
  let host = document.querySelector("article");
  for (let [key, title, labels, values] of [
    ["cover", "Vegetation", ["Sparse", "Normal", "Dense"], [0.36, 0.7, 1]],
    ["reach", "View distance", ["Near", "Normal", "Far"], [0.65, 1, 1.6]],
    ["shade", "Shadows", ["Off", "Soft", "Sharp"], [0, 1, 2]],
    ["surface", "Texture Sharpness", ["Low", "Medium", "High (8x)", "Ultra (16x)"], [1, 4, 8, 16]],
    [
      "grade",
      "Post-processing",
      ["Natural", "Filmic", "Filmic + SSAO + CAS"],
      [0, 1, 2],
    ],
    ["reflections", "Water", ["Sky", "Planar"], [false, true]],
    ["camMode", "Camera view", ["Wide", "RDR2 Near", "Close Shoulder"], [0, 1, 2]],
    ["ssr", "Ray-marched SSR + Shadows", ["Off", "On"], [false, true]],
  ]) {
    let label = document.createElement("label"),
      sel = document.createElement("select");
    label.textContent = title;
    sel.id = "opt-" + key;
    labels.forEach((str, i) => sel.add(new Option(str, "" + i)));
    const curVal = prefs[key];
    let idx = values.indexOf(curVal);
    if (idx < 0) {
      if (key === "surface") idx = values.indexOf(8);
      else if (key === "camMode") idx = prefs.shoulder ? 1 : 1;
      else if (key === "ssr") idx = quality > 0 ? 1 : 0;
      else idx = 0;
      prefs[key] = values[idx];
    }
    sel.selectedIndex = idx;
    sel.onchange = () => {
      prefs[key] = values[sel.selectedIndex];
      if (key === "camMode") prefs.shoulder = prefs.camMode > 0;
      remember();
      resize();
    };
    label.append(sel);
    host.insertBefore(label, host.querySelector("button:last-child"));
  }
}
function preset() {
  let n = quality;
  Object.assign(prefs, {
    cover: [0.36, 0.7, 1, 1][n],
    reach: [0.65, 1, 1, 1.6][n],
    shade: [0, 1, 2, 2][n],
    surface: [1, 4, 8, 16][n],
    grade: [0, 2, 2, 2][n],
    reflections: n > 0,
    ssr: n > 0,
  });
}
function npcRoute(a, target) {
  let open = [{ x: a.x, z: a.z, cost: 0, score: 0 }],
    seen = new Set(),
    out = [];
  for (let i = 0; open.length && i < 260; i++) {
    open.sort((u, v) => v.score - u.score);
    let q = open.pop(),
      key = Math.round(q.x) + "," + Math.round(q.z);
    if (seen.has(key)) continue;
    seen.add(key);
    if (dist(q, target) < 1) {
      out.push(target);
      while (q.last) {
        out.push(q);
        q = q.last;
      }
      return out.reverse();
    }
    for (let [dx, dz] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ]) {
      let x = q.x + dx,
        z = q.z + dz;
      if (
        blocked(x, z, 0.38) ||
        blocked(q.x + dx * 0.5, q.z + dz * 0.5, 0.3) ||
        floor(x, z) < 0.1
      )
        continue;
      let cost = q.cost + hypot(dx, dz);
      open.push({ x, z, last: q, cost, score: cost + dist({ x, z }, target) });
    }
  }
  return [target];
}

// The shrine occupies the centre of the temple. Follow the paved dogleg
// only while the rider is looking along the road and not manually steering.
function templeLane(x) {
  return -2.65*T.MathUtils.smoothstep(x,90.7,94.7)*(1-T.MathUtils.smoothstep(x,104,110));
}
function updateMarkup(id,html){
  const node=$(id);
  if(id==="objective"){
    const unread=p.story?.journalUnread;
    html+='<div class="journalHint"><kbd>J</kbd> Journal'+(unread?' · New entry':'')+'</div>';
  }
  if(node.lastMarkup!==html){
    node.innerHTML=html;
    node.lastMarkup=html;
  }
}
function loop(now) {
  requestAnimationFrame(loop);
  let dt = min(0.067, (now - last) / 1000);
  last = now;
  if (!active) {
    if (storyEngine?.isOverlayOpen() && !speaker) return;
    if (!$("cover").hidden) {
      opening(now);
      return;
    }
    if (speaker) {
      frameStep = dt;

      speaker.pose(0, 0, false);
      let w = speaker.position,
        y = w.y + 1.54,
        angle = speaker.rotation.y + 0.27;
      hero.visible = false;
      cam.position.set(
        w.x + 0.98 * sin(angle),
        y + 0.08,
        w.z + 0.98 * cos(angle),
      );
      if (storyEngine?.isOverlayOpen()) {
        cam.position.set(w.x+1.32*sin(angle), y+.08, w.z+1.32*cos(angle));
        cam.lookAt(w.x, y-.285, w.z);
      } else cam.lookAt(w.x + 0.32 * cos(angle), y - 0.06, w.z - 0.32 * sin(angle));
      if (portraitKey) {
        portraitKey.position.set(
          w.x + 1.1 * sin(angle + 0.75),
          y + 0.45,
          w.z + 1.1 * cos(angle + 0.75),
        );
        portraitKey.intensity = 2.1;
      }
      stars.position.copy(cam.position);
      present();
    } else if (portraitKey) portraitKey.intensity = 0;
    return;
  }
  if (wheel || storyEngine?.isVideo() || storyEngine?.isPhotoMode() || capturing) return;
  if (storyEngine?.isCutsceneActive()) {
    // Hold gameplay, combat and triggers during the camera move. Advance only the film clock and scenery.
    time += dt;
    stream();
    frameStep = dt;
    hero.pose(time,0,p.mode === "horse");
    weatherTick(hero.position.y,false,false);
    storyEngine.directCamera();
    stars.position.copy(cam.position);
    detailTick();
    present();
    return;
  }
  let damp = 1 - Math.exp(-dt * 19);
  yaw += panX * damp;
  pitch += panY * damp;
  panX *= 1 - damp;
  panY *= 1 - damp;
  vertical -= dt * 14;
  altitude = max(0, altitude + vertical * dt);
  if (!altitude) vertical = 0;
  stream();
  p.explored[Math.floor(p.x / 125) + "," + Math.floor(p.z / 125)] = 1;
  for (let a of camps)
    if (dist(a, p) < 9 && !p.visited.includes(a.id)) {
      p.visited.push(a.id);
      say(a.name + " · Travel unlocked");
      save();
    }
  frameStep = dt;
  time += dt;
  birds.forEach((o, i) => {
    let u = i * 1.34 + time * 0.24;
    o.position.set(-48 + 18 * sin(u), 9 + i * 0.52 + sin(u * 3), 16 * cos(u));
    o.rotation.y = u + PI / 2;
    o.children[0].rotation.z = 0.44 * sin(time * 5 + i);
    o.children[1].rotation.z = -o.children[0].rotation.z;
  });
  updateHabitats();
  herdTick(dt);
  foam.forEach((o, i) => {
    const v = ((i * 0.13 + time * 0.85) % 1);
    const u = ((i * 0.37) % 1) - 0.5;
    const width = 4.6 + 2.8 * Math.pow(v, 0.9);
    o.position.set(
      36.8 + u * width,
      13.6 * (1 - Math.pow(v, 1.42)) - 0.1,
      -19.25 + 3.45 * Math.pow(v, 1.28) + 0.38 * sin(u * PI * 2),
    );
  });
  for (const m of fallMist) {
    const life = (m.phase + time * m.spd) % 1;
    m.sp.position.set(
      36.8 + m.xOff * (0.7 + life * 0.65) + sin(time * 0.7 + m.phase * 6.28) * 0.65,
      0.7 + life * 5.6,
      -16.4 + m.zOff + life * 3.4,
    );
    m.sp.scale.setScalar(m.baseScale * (0.65 + life * 1.45));
    m.sm.opacity = Math.sin(life * PI) * 0.22;
  }
  if (hitStop > 0) { hitStop = max(0, hitStop - dt); dt *= 0.18; }

  let ride = p.mode === "horse",
    sail = p.mode === "boat",
    yPre = floor(p.x, p.z),
    wading = !sail && !ride && yPre < 0.04 && yPre >= -0.55,
    swim = !sail && !ride && yPre < -0.55;
  yaw += dt * (aiming ? .68:1.96) * ((keys.arrowright || 0) - (keys.arrowleft || 0));
  pitch = clamp(
    pitch + dt * (aiming ? .54 : 1) * ((keys.arrowdown || 0) - (keys.arrowup || 0)),
    -.85,
    .95,
  );
  if (cut) keys = {};
  blocking = !!(keys.x || keys.b) && !sail && !swim && !cut && dodgeTimer <= 0;
  if (dodgeTimer > 0) dodgeTimer = max(0, dodgeTimer - dt);
  if ((mouseDown || keys.f || bufferedStrike>time) && time>=nextHit && !sail && !swim && weapon<3 && (weapon || p.arrows)) attack();
  let a = (keys.w || 0) - (keys.s || 0),
    b = (keys.d || 0) - (keys.a || 0),
    moving = a || b,
    dir = yaw + atan2(b, a),
    fast = keys.shift && (ride || stamina > 2) && !blocking;
  if (swim) {
    stamina = clamp(stamina + dt * (moving && fast ? -14 : 7), 0, 100);
  }
  speed += (moving ? 1 - speed : -speed) * min(1, dt * (ride ? 6.5 : 13));
  let targetSpd = swim
    ? fast
      ? 4.4
      : stamina < 4
        ? 1.9
        : 2.9
    : sail
      ? 9
      : ride
        ? fast
          ? 15
          : keys.c
            ? 3
            : 8
        : blocking
          ? 2.2
          : wading
            ? fast
              ? 4.8
              : 2.8
            : keys.c || keys.control
              ? 1.75
              : fast
                ? 7
                : 4;
  let v = dt * speed * targetSpd;
  if (ride) {
    const desired = a > 0 ? targetSpd : a < 0 ? -3 : 0;
    const braking = desired * horseSpeed <= 0 || abs(desired) < abs(horseSpeed);
    const change = dt * (p.saddle ? 1.2 : 1) * (braking ? 16 : desired < 0 ? 5 : 11);
    horseSpeed += clamp(desired - horseSpeed, -change, change);
  } else {
    horseSpeed = 0;
  }
  function valid(x, z) {
    if (p.vault)
      return (
        abs(x - 310) < 7.35 &&
        abs(z + 220) < 7.35 &&
        !(abs(abs(x - 310) - 4) < 0.94 && abs(abs(z + 220) - 4) < 0.94) &&
        z > -224.1
      );
    const market=p.story?.market;
    if(p.story?.activeMissionId==="c1_m1" && market && !market.outcome &&
      (market.stage==="choice" || market.stage==="rescue" || market.stage==="escort") &&
      abs(x+16)<(ride?1.8:1.52) && abs(z-2.65)<(ride?1.32:1.07))return false;
    let y = floor(x, z);
    return (
      !(ride && abs(x - 37) < 6.45 && abs(abs(z - 48) - 2.44) < 0.32) &&
      x > -1999 && x < 2799 &&
      abs(z) < 1999 &&
      (!sail || y < -0.22) &&
      (!ride || (y >= -0.3 && abs(y-floor(p.x,p.z)) < .28)) &&
      !(abs(x - 37) < 6.45 && abs(abs(z) - 2.4) < 0.35) &&
      (sail || herdClear(x,z,ride?.55:.3) || !herdClear(p.x,p.z,ride?.55:.3)) &&
      !blocked(x, z, ride ? 0.58 : sail ? 0.72 : 0.34)
    );
  }
  let ox = p.x,
    oz = p.z;
  if (dodgeTimer > 0 && !ride && !sail && !cut) {
    const dv = dt * 8.6;
    const n = Math.ceil(dv / 0.18);
    for (let i = 0; i < n; i++) {
      if (valid(p.x + (dv * sin(dodgeAng)) / n, p.z)) p.x += (dv * sin(dodgeAng)) / n;
      if (valid(p.x, p.z - (dv * cos(dodgeAng)) / n)) p.z -= (dv * cos(dodgeAng)) / n;
    }
  } else if (sail) {
    // Realistic rudder steering + smooth forward/reverse thrust + crisp dock coast!
    const thrust = a * (keys.shift ? 11.4 : 9.0);
    boatSpeed += (thrust - boatSpeed) * min(1, dt * (a ? 10.5 : 8.5));
    boatYawVel += (-b * (a < 0 ? -1.4 : 1.75) - boatYawVel) * min(1, dt * 6);
    if (b) {
      // Smoothly turn boat & gently glide sideways when stationary with pure A/D (keeps docks/routes crisp)
      hero.rotation.y += boatYawVel * dt;
      if (!a) {
        const lat = dt * 3.6 * b;
        const lx = sin(yaw + PI / 2) * lat, lz = -cos(yaw + PI / 2) * lat;
        if (valid(p.x + lx, p.z)) p.x += lx;
        if (valid(p.x, p.z + lz)) p.z += lz;
      }
    }
    if (a) {
      const targetAngle = PI - yaw;
      hero.rotation.y += atan2(sin(targetAngle - hero.rotation.y), cos(targetAngle - hero.rotation.y)) * min(1, dt * 3.6);
    }
    const moveDist = abs(boatSpeed) * dt;
    if (moveDist > 0.001) {
      const heading = PI - hero.rotation.y;
      const sx = boatSpeed * dt * sin(heading), sz = -boatSpeed * dt * cos(heading);
      const n = Math.max(1, Math.ceil(moveDist / 0.18));
      let hitShore = false;
      for (let i = 0; i < n; i++) {
        if (valid(p.x + sx / n, p.z)) p.x += sx / n; else hitShore = true;
        if (valid(p.x, p.z + sz / n)) p.z += sz / n; else hitShore = true;
      }
      if (hitShore) boatSpeed *= 0.45;
    }
    v = hypot(p.x - ox, p.z - oz);
  } else if (ride) {
    // True forward-only horseback steering — ZERO sideways crab-sliding!
    if (b) {
      // Smoothly turn the horse's nose on A/D and lean gently into the turn
      horseTurnVel += (-b * (horseSpeed < -.1 ? -1.85 : 2.3 - .055 * horseSpeed) - horseTurnVel) * min(1, dt * 9);
      hero.rotation.y += horseTurnVel * dt;
      yaw -= horseTurnVel * dt;
      horseBank += (clamp(-b * horseSpeed * .008, -0.12, 0.12) - horseBank) * min(1, dt * 8);
    } else if (a > 0) {
      // Follow camera heading smoothly when riding straight forward (W only)
      horseTurnVel *= max(0, 1 - dt * 10);
      let targetAngle = PI - yaw;
      const east = Math.sign(sin(yaw));
      const follow = p.x>80 && p.x<115 && abs(p.z)<3.35 && abs(cos(yaw))<.32;
      if(follow){
        const lane=templeLane(p.x+east*1.2);
        targetAngle=atan2(east*1.2,clamp(lane-p.z,-1.6,1.6));
      }
      const diff = atan2(sin(targetAngle - hero.rotation.y), cos(targetAngle - hero.rotation.y));
      hero.rotation.y += diff * (follow ? 1-Math.exp(-24*dt) : min(1,dt*6.5));
      horseBank += (clamp(-diff * 0.22, -0.11, 0.11) - horseBank) * min(1, dt * 8);
    } else {
      horseTurnVel *= max(0, 1 - dt * 10);
      horseBank *= max(0, 1 - dt * 8);
    }
    const hMove = horseSpeed * dt;
    if (abs(hMove) > 0.0005) {
      const heading = PI - hero.rotation.y;
      const dxH = hMove * sin(heading), dzH = -hMove * cos(heading);
      const n = Math.max(1, Math.ceil(abs(hMove) / 0.18));
      for (let i = 0; i < n; i++) {
        if (valid(p.x + dxH / n, p.z)) p.x += dxH / n;
        if (valid(p.x, p.z + dzH / n)) p.z += dzH / n;
      }
    }
  } else if (moving) {
    let n = Math.max(1, Math.ceil(v / 0.18));
    for (let i = 0; i < n; i++) {
      if (valid(p.x + (v * sin(dir)) / n, p.z)) p.x += (v * sin(dir)) / n;
      if (valid(p.x, p.z - (v * cos(dir)) / n)) p.z -= (v * cos(dir)) / n;
    }
    let angle = PI - dir;
    let diff = atan2(sin(angle - hero.rotation.y), cos(angle - hero.rotation.y));
    hero.rotation.y += diff * min(1, dt * 12);
  }
  if(!ride && !sail && !swim && (aiming || time<attackUntil) && !cut) hero.rotation.y=PI-yaw;
  v = hypot(p.x - ox, p.z - oz);
  // Keep momentum when brushing a wall. Repeatedly multiplying speed
  // by the sliding fraction made shallow glancing contacts stall the rider.
  if (ride && dt > 0 && v < abs(horseSpeed)*dt*.12)
    horseSpeed = Math.sign(horseSpeed)*v/dt;
  let y = floor(p.x, p.z),
    h = sail
      ? 0.46 + 0.065 * sin(time * 2)
      : ride
        ? y + 0.68 + 0.042 * speed * sin(phase * 2)
        : swim
          ? -0.35 + (keys[" "] ? 0.18 : 0) + 0.05 * sin(time * 3.1)
          : y + altitude;
  if (ride || sail) Object.assign(p[p.mode], { x: p.x, z: p.z });
  horse.position.set(p.horse.x, floor(p.horse.x, p.horse.z), p.horse.z);
  boat.position.set(p.boat.x, 0.065 * sin(time * 2), p.boat.z);
  if (ride) {
    horse.rotation.y = hero.rotation.y;
    // animalRig already fits the hooves to the slope.
    horse.rotation.order = "YXZ";
    horse.rotation.z = horseBank;
  } else {
    horse.rotation.x *= max(0, 1 - dt * 6);
    horse.rotation.z *= max(0, 1 - dt * 6);
  }
  if (sail) {
    boat.rotation.y = hero.rotation.y;
    boat.rotation.x = 0.038 * sin(time * 1.9) - clamp(boatSpeed * 0.008, -0.08, 0.08);
    boat.rotation.z = 0.048 * cos(time * 1.45) + clamp(boatYawVel * 0.05, -0.1, 0.1);
    if (boatWake) {
      boatWake.visible = abs(boatSpeed) > 0.35 || moving;
      boatWake.material.opacity = clamp(abs(boatSpeed) * 0.04, 0.08, 0.38);
      boatWake.scale.set(0.85 + 0.12 * sin(time * 7), 1, 0.7 + clamp(abs(boatSpeed) * 0.1, 0, 1));
    }
  } else if (boatWake) {
    boatWake.visible = false;
  }
  if (rippleRing) {
    if (wading || swim) {
      rippleRing.visible = true;
      const pulse = (time * (moving ? 1.8 : 0.85)) % 1;
      rippleRing.position.set(p.x, 0.06, p.z);
      rippleRing.scale.setScalar(0.65 + pulse * (moving ? 1.75 : 1.05));
      rippleRing.material.opacity = (1 - pulse) * (moving ? 0.56 : 0.32);
      if (moving && time > splashTick) {
        splashTick = time + 0.42;
        tone(swim ? 210 : 155, 0.09);
      }
    } else rippleRing.visible = false;
  }
  if (shieldMesh) shieldMesh.visible = blocking;
  let prev = phase;
  phase += v * (ride ? 1.23 : 2.55);
  if (moving && !sail && !wading && !swim && Math.floor(prev / PI) !== Math.floor(phase / PI))
    tone(ride ? 83 : 110, 0.107);
  hero.rotation.x = dodgeTimer > 0 ? Math.sin((dodgeTimer / 0.42) * PI) * 0.95 : 0;
  hero.position.set(p.x, h + 0.013 * sin(time * 3), p.z);
  hero.pose(phase, sail || v < 0.0001 ? 0 : speed, ride);
  // Apply terrain slope tilt cleanly via saved base quaternions so feet NEVER accumulate rotation / dance!
  if (!sail && !swim && !ride && !altitude && !moving) {
    let slope = clamp(
      (floor(
        p.x + 0.28 * sin(hero.rotation.y),
        p.z + 0.28 * cos(hero.rotation.y),
      ) -
        floor(
          p.x - 0.28 * sin(hero.rotation.y),
          p.z - 0.28 * cos(hero.rotation.y),
        )) /
        0.56,
      -0.28,
      0.28,
    );
    hero.applyFeetSlope?.(-0.32 * slope);
  }
  horse.cloth.material.color.set(p.tint);
  // Keep custom embroidered cape colors radiant instead of overwriting with flat solid tint
  if (!hero.cape.material.emissiveMap) hero.cape.material.color.set(p.tint);
  if (hero.scabbardMat) hero.scabbardMat.color.set(p.tint).multiplyScalar(0.29);
  horse.pose(ride ? abs(horseSpeed) : 0);
  if (ride) {
    // Lock protagonist EXACTLY onto the horse's tilted saddle anchor (zero sideways slip!)
    horse.updateMatrixWorld(true);
    const sAnchor = horse.getObjectByName("prop_rider");
    if (sAnchor) {
      const sw = sAnchor.getWorldPosition(_seatTmp);
      hero.position.set(sw.x, y + horse.seatHeight(), sw.z);
    } else {
      hero.position.y = y + horse.seatHeight();
    }
    hero.rotation.x = horse.rotation.x * 0.62;
    hero.rotation.z = horse.rotation.z * 0.85;
  } else {
    hero.rotation.z *= max(0, 1 - dt * 10);
  }
  actors.forEach((o, i) => {
    if (dist(o.position, p) < 4)
      o.rotation.y = atan2(p.x - o.position.x, p.z - o.position.z);
    o.pose(time, 0.06, false);
  });
  items.forEach((o, i) => {
    o.visible = !p.loot.includes(relics[i].name);
    o.rotation.y = time;
  });
  let t = legacyGoal(),
    near = relics.find((o) => dist(o, p) < 2 && !p.loot.includes(o.name));
  focus = near
    ? [
        "Collect " + near.name,
        () => {
          p.loot.push(near.name);
          tone(960, 1);
          save();
        },
      ]
    : t && dist(p, t) < 3.1
      ? [(p.step % 2 ? "Inspect · " : "Speak to ") + t.name, mission]
      : ride || sail
        ? [
            sail ? "Dock / Disembark" : "Dismount",
            () => {
              const wasSail = p.mode === "boat";
              p.mode = "foot";
              boatSpeed = 0;
              boatYawVel = 0;
              horseSpeed = 0;
              let landed = false;
              const prefAng = PI - hero.rotation.y;
              for (const rad of [2.0, 3.0, 3.8]) {
                for (let k = 0; k < 16; k++) {
                  const sign = k % 2 ? -1 : 1;
                  const stepIdx = Math.ceil(k / 2);
                  const ang = prefAng + sign * (stepIdx / 8) * PI;
                  const tx = p.x + sin(ang) * rad, tz = p.z - cos(ang) * rad;
                  if (floor(tx, tz) > -0.15 && !blocked(tx, tz, 0.36)) {
                    p.x = tx; p.z = tz; landed = true; break;
                  }
                }
                if (landed) break;
              }
              if (!landed && wasSail) {
                for (const [dx, dz] of [[0, 2.2], [0, -2.2], [2.2, 0], [-2.2, 0]]) {
                  if (!blocked(p.x + dx, p.z + dz, 0.36)) { p.x += dx; p.z += dz; break; }
                }
              }
            },
          ]
        : !swim && dist(p, p.horse) < 3
          ? [
              "Mount horse",
              () => {
                p.mode = "horse";
                p.x = p.horse.x;
                p.z = p.horse.z;
              },
            ]
          : dist(p, p.boat) < 4.5
            ? [
                "Board sailboat",
                () => {
                  p.mode = "boat";
                  p.x = p.boat.x;
                  p.z = p.boat.z;
                },
              ]
            : null;
  adventure(dt);
  community(dt);
  wildlifeTick();
  predatorsTick(dt);
  toolsTick(dt, now);
  secretTick();
  // Auto-hide core village house roofs when player steps inside so camera stays completely clear!
  for (const hr of houseRoofs) {
    const inside = abs(p.x - hr.x) < hr.rx && abs(p.z - hr.z) < hr.rz && p.mode === "foot";
    hr.g.visible = !inside;
  }
  expansion?.tick(dt);
  storyEngine?.tick(dt);
  if (!cut && p.mode==="foot" && abs(p.x+29)<2.34 && abs(p.z-homeZ())<1.95 &&
      (!focus || /mount horse/i.test(focus[0]))) focus=["Rest at home",restAtHome];
  if ($("bounty")) {
    const bVal = p.bounty || 0;
    $("bounty").hidden = bVal <= 0;
    if (bVal > 0) $("bounty").textContent = "WANTED · " + bVal + " silver";
  }
  let goal = p.vault ? { x: 310, z: p.cipher ? -214 : -225 } : pin || goalNow(),
    delta = goal ? atan2(goal.x - p.x, p.z - goal.z) - yaw : 0;
  updateRadar(goal, dt, moving, fast);
  const compassHTML =
    ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
      ((Math.round((yaw * 4) / PI) % 8) + 8) % 8
    ] +
    (goal
      ? '<div style="color:#ffdb84"><span style="display:inline-block;transform:rotate(' +
        delta +
        'rad)">▲</span> ◆ ' +
        Math.round(dist(goal, p)) +
        " m</div>"
      : "");
  updateMarkup("nav",compassHTML);
  if (!p.vault) {
    const sm = storyEngine?.getActiveHudMission();
    const missionHTML = sm
      ? "<small>" + regions[p.x < 0 ? 0 : p.x < 54 ? 1 : 2] + (sm.total ? " · " + sm.step + "/" + sm.total : "") + "</small>" + sm.title + "<div style='font:12px Georgia;color:#e8d8b6;margin-top:2px'>" + sm.obj + "</div>" + (sm.optional ? "<div class='optHud'>◇ " + (sm.live ? "" : "Optional · ") + sm.optional + "</div>" : "")
      : "<small>" + regions[p.x < 0 ? 0 : p.x < 54 ? 1 : 2] + "</small>" + (pin ? "Custom marker" : objective());
    updateMarkup("objective",missionHTML);
  }
  $("hint").textContent = focus ? "E   ·   " + focus[0] : "";
  showKeys(ride,sail,swim);
  if (ride) $("kit").textContent += " · " + Math.round(v/max(.001,dt)*3.6) + " km/h";
  else if (swim||wading) $("kit").textContent += " · Stamina " + Math.ceil(stamina) + "%";
  weatherTick(h, swim, sail);
  let eyeY = swim ? max(1.05, h + 1.85) : h + (keys.control ? 0.99 : 1.42);
  eyeSmooth =
    abs(eyeSmooth - eyeY) > 1.7
      ? eyeY
      : T.MathUtils.damp(eyeSmooth, eyeY, 16, dt);
  const camMode = prefs.camMode ?? (prefs.shoulder ? 1 : 1);
  const useShoulder = camMode > 0 || aiming;
  const center = _camCenter.set(p.x, eyeSmooth, p.z);
  const ray = _camRay.set(-sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  let length = aiming
      ? 2.25
      : ride || sail
        ? (camMode === 2 ? 3.2 : camMode === 1 ? 4.35 : 6.0)
        : camMode === 2
          ? 2.0
          : camMode === 1
            ? 2.78
            : prefs.range || 4.6;
  const shOff = aiming ? 0.7 : camMode === 2 ? 0.56 : 0.44;
  if (
    useShoulder &&
    !blocked(
      center.x + shOff * cos(yaw),
      center.z + shOff * sin(yaw),
      0.3,
      center.y,
    )
  ) {
    center.x += shOff * cos(yaw);
    center.z += shOff * sin(yaw);
  }
  for (let i = 0.45; i < length; i += 0.2) {
    let x = center.x + ray.x * i,
      z = center.z + ray.z * i,
      y = center.y + ray.y * i;
    if (y < floor(x, z) + 0.16 || blocked(x, z, 0.22, y)) {
      length = max(0.38, i - 0.2);
      break;
    }
  }
  const targetFov = cut
    ? 50
    : aiming
      ? 41
      : ride && fast
        ? 64
        : weapon === 0 && prefs.shoulder && !ride
          ? 51
          : 58;
  if (abs(cam.fov - targetFov) > 0.05) {
    cam.fov = T.MathUtils.damp(cam.fov, targetFov, 8, dt);
    cam.updateProjectionMatrix();
  }
  cameraArm = min(length, T.MathUtils.damp(cameraArm, length, 7, dt));
  length = cameraArm;
  hero.visible = length > 1.16 || !!cut;
  const shake =
    hitShake > 0 ? (hitShake = max(0, hitShake - dt * 2.5)) * 0.12 : 0;
  cam.position.copy(center).addScaledVector(ray, length);
  if (shake) {
    cam.position.x += (Math.random() - 0.5) * shake;
    cam.position.y += (Math.random() - 0.5) * shake;
  }
  cam.lookAt(center);
  cam.updateMatrixWorld();
  const ret = $("reticle"),
    aimInf = $("aiminfo");
  if (ret) {
    if (hitFlash > 0) hitFlash = max(0, hitFlash - dt);
    lockedTarget =
      active && !cut && !wheel && weapon < 3 && p.mode !== "boat"
        ? findTarget([44, 3.1, 4.5][weapon])
        : null;
    const showRet =
      !cut && !wheel && active && (aiming || mouseDown || hitFlash > 0) && p.mode !== "boat";
    ret.className = !showRet
      ? "off"
      : (aiming ? "ads " : "") +
        (lockedTarget ? "locked" : !moving || keys.control ? "tight" : "") +
        (hitFlash > 0 ? " hit" : "");
    if (aimInf) {
      if (showRet && lockedTarget) {
        const lbl = lockedTarget.isPred
          ? lockedTarget.kind === "tiger"
            ? "Bengal Tiger"
            : "Asiatic Lion"
          : lockedTarget.isRes
            ? lockedTarget.labelName || "Villager"
            : lockedTarget.isGuard
              ? "Guard"
              : lockedTarget.isBoss
                ? "Commander"
                : lockedTarget.kind === "bandit"
                  ? "Bandit"
                  : lockedTarget.hp
                    ? "Raider"
                    : "Shield Target";
        const maxHp = lockedTarget.maxHp || (lockedTarget.isPred ? 3 : lockedTarget.hp ? 2 : 1);
        const curHp = lockedTarget.hp || 1;
        aimInf.innerHTML =
          lbl +
          (lockedTarget._crit ? " · CRIT" : "") +
          '<div class="pips">' +
          Array.from(
            { length: maxHp },
            (_, i) => '<i class="' + (i < curHp ? "" : "off") + '"></i>',
          ).join("") +
          "</div>";
        aimInf.hidden = false;
      } else aimInf.hidden = true;
    }
  }
  // Chunk meshes are in world coordinates. Hide the marker only along the camera arm.
  for(const {root} of chunks.values()){
    const ring=root.userData.travelRing;
    if(!ring)continue;
    const pos=ring.position, dx=pos.x-center.x, dz=pos.z-center.z;
    const along=dx*ray.x+dz*ray.z;
    ring.visible=!(along>0 && along<length+.7 && abs(dx*ray.z-dz*ray.x)<.94 &&
      abs(pos.y-center.y-along*ray.y)<1.25);
  }
  horse.visible = ride || horse.position.distanceTo(cam.position) > 2.1;
  cinema();
  storyEngine?.directCamera();
  stars.position.copy(cam.position);
  detailTick();
  for (let { inst, i } of tiles)
    inst.visible =
      inst.boundingSphere.center.distanceTo(cam.position) <
      inst.boundingSphere.radius +
        ((i < 2 ? 95 : 27) + quality * 12) * prefs.reach;
  present();
}
let wasLocked = false;
let prefs = {
    voices:true,
    speechVolume:1,
    look: 3.3,
    cover: 1,
    reach: 1,
    shade: 2,
    surface: 8,
    grade: 2,
    reflections: true,
    camMode: 1,
    ssr: true,
    shoulder: true,
    fps: true,
    ...JSON.parse(localStorage.monsoonPrefs || "{}"),
  },
  wheel = false,
  chosen = 0,
  dx = 0,
  dy = 0,
  panX = 0,
  panY = 0,
  lantern,
  glow,
  lockPending = false,
  frameCount = 0,
  startFrame = 0,
  fps = 0,
  resScale = 1;
const voices=createVoices(
  ()=>({enabled:prefs.voices,level:Math.min(1,vol*1.8)*prefs.speechVolume}),
  name=>{if(speaker)speaker.talking=!!name && name!=="Veer"}
);
const remember = () =>
  (localStorage.monsoonPrefs = JSON.stringify({ ...prefs, quality, vol }));
function lock() {
  if (
    !active || storyEngine?.isPhotoMode() || storyEngine?.isCutsceneActive() ||
    document.pointerLockElement ||
    lockPending ||
    !navigator.userActivation.isActive
  )
    return;
  lockPending = true;
  try {
    renderer.domElement.requestPointerLock()?.catch(() => {
      lockPending = false;
    });
  } catch {
    lockPending = false;
  }
}
document.addEventListener("pointerlockerror", () => (lockPending = false));
document.addEventListener("pointerlockchange", () => {
  lockPending = false;
  if (document.pointerLockElement) {
    wasLocked = true;
    if (!active || storyEngine?.isPhotoMode() || storyEngine?.isCutsceneActive()) {
      wasLocked = false;
      document.exitPointerLock();
    }
  } else if (wasLocked) {
    wasLocked = false;
    if (
      active &&
      $("veil").hidden &&
      !storyEngine?.isOverlayOpen?.() &&
      !storyEngine?.isCutsceneActive?.() &&
      !storyEngine?.isPhotoMode?.()
    )
      pause();
  }
});
function equip(n) {
  weapon = (n + weapons.length) % weapons.length;
  bufferedStrike=0;
  mouseDown=false;
  keys.f=0;
  setAim(false);
  attackUntil=action=0;
  say(weapons[weapon]+(weapon===0?" · "+p.arrows+" arrows":""));
  tone(260 + weapon * 30, 0.09);
  save();
}
const wStats = [
  ["DMG 1", "RNG 44m", "Ranged precision · auto-lock"],
  ["DMG 1", "RNG 3.1m", "Fast curved steel blade"],
  ["DMG 2", "RNG 4.5m", "Heavy reach · staggers beasts"],
  ["LIGHT", "18m", "Warm oil lantern for night"],
  ["ATLAS", "WORLD", "Plot golden GPS route"],
  ["RELIC", "TRACK", "Mark nearest hidden relic"],
  ["MOUNT", "CALL", "Whistle for your bay horse"],
  ["TRIAL", "90s", "Timed firefly trail chase"],
  ["0", "UNARMED", "Move to a slot to equip"],
];
function choose() {
  const ang = chosen * 45;
  const st = wStats[chosen];
  $("wheel").innerHTML =
    (chosen===EMPTY_HANDS ? "" : '<div class="wedge" style="background:conic-gradient(from ' +
    (ang - 22.5) +
    'deg,rgba(242,190,82,0.28) 0deg,rgba(242,190,82,0.28) 45deg,transparent 45deg)"></div>') +
    '<div class="wcenter"><strong>' +
    weapons[chosen] +
    "</strong><small>" +
    st[2] +
    '</small><div><span class="wstat">' +
    st[0] +
    '</span><span class="wstat">' +
    st[1] +
    '</span></div><small style="opacity:.65;margin-top:.5em">Release Q or click to equip</small></div>' +
    weapons.slice(0,EMPTY_HANDS)
      .map((w, i) => {
        const sub =
          i === 0
            ? "× " + p.arrows
            : i === 3
              ? p.flame
                ? "LIT"
                : "OFF"
              : i === 5
                ? p.loot.length + "/3"
                : "";
        return (
          '<span data-w="' +
          i +
          '" class="' +
          (chosen === i ? "sel" : "") +
          '" style="left:' +
          (50 + 36.5 * sin((i * PI) / 4)) +
          "%;top:" +
          (50 - 36.5 * cos((i * PI) / 4)) +
          '%">' +
          ["➶", "⚔", "↟", "☼", "✥", "◈", "♘", "✧"][i] +
          "<small>" +
          w +
          (sub ? " " + sub : "") +
          "</small></span>"
        );
      })
      .join("");
  $("wheel")
    .querySelectorAll("span[data-w]")
    .forEach((el) => {
      el.onpointerenter = () => {
        if(chosen===+el.dataset.w)return;
        chosen = +el.dataset.w;
        choose();
      };
      el.onclick = () => {
        chosen = +el.dataset.w;
        wheel = false;
        $("wheel").hidden = true;
        equip(chosen);
      };
    });
}
function callHorse() {
  if (p.vault || p.mode !== "foot" || floor(p.x, p.z) < 0)
    return say("Call from dry land on foot");
  for (let i = 0; i < 18; i++) {
    let ang = yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35;
    let rad = i < 12 ? 2.85 : 3.9;
    let x = p.x + rad * sin(ang),
      z = p.z - rad * cos(ang);
    if (floor(x, z) > 0.12 && !blocked(x, z, 1.15)) {
      p.horse = { x, z };
      tone(1400, 0.45);
      save();
      return say("Your horse has arrived");
    }
  }
  say("Find an open space");
}
function useItem() {
  if (weapon===EMPTY_HANDS) return say("1 Bow · 2 Talwar · 3 Spear");
  if (weapon < 3) {
    attack();
    return;
  }
  if (weapon === 3) {
    p.flame = !p.flame;
    say(p.flame ? "Lantern lit" : "Lantern out");
  }
  if (weapon === 4) atlas();
  if (weapon === 5) {
    let a = relics
      .filter((t) => !p.loot.includes(t.name))
      .sort((a, b) => dist(p, a) - dist(p, b))[0];
    if (a) {
      pin = a;
      say("Astrolabe · " + a.name + " marked");
    } else say("Every relic recovered");
  }
  if (weapon === 6) callHorse();
  if (weapon === 7) {
    if (!p.trial) {
      p.trial = { start: time, i: 0 };
      say("Follow the three fireflies in 90 seconds");
    } else {
      delete p.trial;
      pin = null;
      say("Firefly chase cancelled");
    }
  }
  save();
}
let firefly;
function toolsTick(dt, now) {
  if (!lantern) {
    lantern = new T.PointLight(0xff993b, 0, 15);
    scene.add(lantern);
    glow = ball(
      hero.hand,
      new T.MeshBasicMaterial({ color: 0xffca60 }),
      0,
      -0.17,
      0,
      0.13,
      0.22,
      0.13,
    );
    firefly = mesh(
      scene,
      new T.OctahedronGeometry(0.32),
      new T.MeshBasicMaterial({ color: 0xffde66 }),
      0,
      0,
      0,
    );
  }
  lantern.position.copy(hero.position);
  lantern.position.y += 1.55;
  lantern.intensity = p.flame ? 13 + sin(time * 13) : 0;
  glow.visible = !!p.flame;
  firefly.visible = !!p.trial;
  if (p.trial) {
    let t = [
      [-8, 0],
      [12, 0],
      [27, 0],
    ][p.trial.i];
    pin = { x: t[0], z: t[1] };
    firefly.position.set(
      pin.x,
      floor(pin.x, pin.z) + 1.4 + 0.25 * sin(time * 4),
      pin.z,
    );
    if (time - p.trial.start > 90) {
      delete p.trial;
      pin = null;
      say("Fireflies vanished · Try again");
    } else if (dist(pin, p) < 2.6) {
      tone(880, 0.6);
      if (++p.trial.i === 3) {
        p.silver += 20;
        delete p.trial;
        pin = null;
        say("Firefly chase complete · +20 silver");
        save();
      }
    }
  }

  frameCount++;
  if (now - startFrame > 1500) {
    fps = Math.round((1000 * frameCount) / (now - startFrame));
    frameCount = 0;
    startFrame = now;
    let scale =
      quality > 0 || time < 5
        ? 1
        : clamp(resScale + (fps < 28 ? -0.1 : fps > 46 ? 0.1 : 0), 0.78, 1);
    if (scale !== resScale) {
      resScale = scale;
      resize();
    }
  }
  $("meter").textContent =
    clockText() + " · " + weather + " · " + (prefs.fps ? fps + " FPS · " : "") +
    (document.pointerLockElement ? "Mouse captured" : "Mouse look · WASD to move");
}
onresize = resize;
oncontextmenu = (e) => {
  if (active) e.preventDefault();
};
let preAimPitch=null;
function setAim(value){
  if(value===aiming)return;
  if(value && (weapon>2 || p.mode==="boat" || floor(p.x,p.z)<-.45))return;
  if(value && weapon===0){
    preAimPitch=pitch;
    if(pitch>.15)pitch=.01;
    panY=0;
  }else if(!value && preAimPitch!=null){
    pitch=preAimPitch;
    preAimPitch=null;
    panY=0;
  }
  aiming=value;
}
// Pointer events only signal the first button down and last button up.
// Mouse events also report a left click while right-click is held.
onmousedown = (e) => {
  if (!active || storyEngine?.isPhotoMode() || cut || wheel || e.target !== renderer.domElement) return;
  if (e.button === 2 && weapon<3 && p.mode!=="boat") {
    setAim(true);
    lock();
    return;
  }
  if (weapon===EMPTY_HANDS) {drag=true;lock();return;}
  if (e.button===0 && (document.pointerLockElement || aiming || weapon===0)) {
    if(!document.pointerLockElement) lock();
    mouseDown = true;
    useItem();
  } else {
    drag = true;
    lock();
  }
};
onmouseup = (e) => {
  if (e.button === 2) setAim(false);
  if (e.button === 0) mouseDown = false;
  drag = false;
};
onpointermove = (e) => {
  if (!active || storyEngine?.isPhotoMode() || cut) return;
  if (wheel) {
    let rx = document.pointerLockElement
      ? (dx += e.movementX)
      : e.clientX - innerWidth / 2;
    let ry = document.pointerLockElement
      ? (dy += e.movementY)
      : e.clientY - innerHeight / 2;
    if (hypot(rx, ry) > 18) {
      const next = (Math.round((atan2(rx, -ry) * 4) / PI) + 8) % 8;
      if (next !== chosen) {
        chosen = next;
        choose();
      }
    }
    return;
  }
  // Automatic video endings can outlast the browser's activation window.
  // Use ordinary mouse motion until the next gameplay gesture can capture it.
  if (storyEngine?.isOverlayOpen() || !$("veil").hidden) return;
  const overWorld = e.pointerType==="mouse" && e.target===renderer.domElement;
  if (document.pointerLockElement || drag || aiming || overWorld) {
    const sens = aiming ? 0.52 : 1.0;
    panX += e.movementX * prefs.look * 0.001 * sens;
    panY += e.movementY * prefs.look * 0.001 * sens;
  }
};
onwheel = (e) => {
  if (!active || cut || storyEngine?.isPhotoMode() || storyEngine?.isOverlayOpen() ||
      !$("veil").hidden || e.ctrlKey || e.metaKey || !e.deltaY || abs(e.deltaX||0)>abs(e.deltaY)) return;
  // Trackpads send bursts of small pixel deltas, mice also report lines or pages.
  const now=performance.now(), direction=Math.sign(e.deltaY);
  if(now-lastScroll>135 || direction!==Math.sign(scrollAmount || scrollLatch)){
    scrollAmount=scrollLatch=0;
  }
  lastScroll=now;
  // Ignore inertial tails until the swipe ends. Full mouse notches stay responsive.
  if(scrollLatch && !e.deltaMode && abs(e.deltaY)<80)return;
  scrollAmount+=e.deltaY*(e.deltaMode===1?40:e.deltaMode===2?800:1);
  if(abs(scrollAmount)<36)return;
  scrollLatch=direction;
  scrollAmount=0;
  if(wheel){
    chosen=chosen===EMPTY_HANDS ? (direction>0?0:7) : (chosen+direction+8)%8;
    choose();
    return;
  }
  // Keep the view clear. Only holding Q opens the radial menu.
  equip(weapon>=3 ? (direction>0?0:2) : (weapon+direction+3)%3);
};
onkeydown = (e) => {
  let k = e.key.toLowerCase();
  if (active && [" ", "tab", "control"].includes(k)) e.preventDefault?.();
  if (e.repeat || capturing || storyEngine?.isLoading()) return;
  if (storyEngine?.isCutsceneActive() && active) {
    if (k === " ") storyEngine.skipCutscene();
    if (k === "escape") pause();
    return;
  }
  if (storyEngine?.isOverlayOpen()) {
    if (storyEngine.isDefeatedOpen?.()) return;
    if (k === "escape" || k === "j") storyEngine.closeOverlay();
    return;
  }
  if (cut && active) {
    if (k === " ") skip();
    if (k === "escape") pause();
    return;
  }
  if (!active) {
    if($("veil").className==="atlas" && !$("veil").hidden && (k==="q"||k==="e")){
      $("mapTabs").children[k==="q"?0:6].click();return;
    }
    if(k==="k" && $("keyGuide") && !$("veil").hidden)return close();
    if ($("veil").className === "paused" && !$("veil").hidden) {
      if (k === "m") return atlas();
      if (k === "j") return storyEngine.openJournal();
      if (k === "arrowdown" || k === "arrowup") {
        e.preventDefault();
        const items = [...document.querySelectorAll(".paused button")];
        items[(items.indexOf(document.activeElement)+(k==="arrowup"?-1:1)+items.length)%items.length].focus();
        return;
      }
    }
    if (
      (k === "m" && $("veil").className === "atlas") ||
      ((k === "escape" || k === "e") && !$("veil").hidden && $("veil").className === "portrait") ||
      (k === "escape" && !$("veil").hidden)
    )
      close();
    return;
  }
  if (k === "p") { storyEngine?.togglePhotoMode(); return; }
  if (storyEngine?.isPhotoMode()) { if (k === "escape") storyEngine.togglePhotoMode(); return; }
  if (k === "escape") return pause();
  if (wheel) return;
  if(k==="k")return controls(close);
  if (e.isTrusted && ["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"].includes(k)) lock();
  keys[k] = 1;
  if (k === "z") setAim(!aiming);
  if (k === "q") {
    setAim(false);
    mouseDown=false;
    scrollAmount=scrollLatch=0;
    wheel = true;
    chosen = weapon;
    dx = dy = 0;
    $("wheel").hidden = false;
    choose();
    return;
  }
  if (k==="0") equip(EMPTY_HANDS);
  if ("123".includes(k) && k.length === 1) equip(+k - 1);
  if (
    k === " " &&
    p.mode === "foot" &&
    floor(p.x, p.z) > -0.2 &&
    !altitude &&
    !keys.control
  )
    vertical = 5.6;
  if (k === "f") useItem();
  if (k === "h") callHorse();
  if (k === "v") {
    const cur = prefs.camMode ?? (prefs.shoulder ? 1 : 1);
    prefs.camMode = (cur + 1) % 3;
    prefs.shoulder = prefs.camMode > 0;
    say("Camera · " + ["Wide", "RDR2 Near", "Close Shoulder"][prefs.camMode]);
    remember();
  }
  if (k === "r" && p.arrows < 16) {
    p.arrows = 16;
    save();
    say("Quiver replenished");
  }
  if (k === "j") storyEngine ? storyEngine.openJournal("story") : expansion?.missionsMenu(close);
  if (k === "g" && p.mode === "foot" && !cut && dodgeTimer <= 0 && stamina >= 18) {
    stamina -= 18;
    dodgeTimer = 0.42;
    dodgeAng = yaw + atan2((keys.d || 0) - (keys.a || 0), (keys.w || 0) - (keys.s || 0) || 1);
    tone(145, 0.14);
  }
  if (k === "m") atlas();
  if (k === "i" || k === "tab") inventory();
  if (k === "e" && focus && $("veil").hidden && !storyEngine?.isOverlayOpen()) {
    action = time + 0.68;
    focus[1]();
    focus = null;
    save();
  }
};
onkeyup = (e) => {
  let k = e.key.toLowerCase();
  keys[k] = 0;
  if (k === "q" && wheel) {
    wheel = false;
    $("wheel").hidden = true;
    equip(chosen);
  }
};
onblur = () => {
  if (
    active &&
    $("veil").hidden &&
    !storyEngine?.isOverlayOpen?.() &&
    !storyEngine?.isCutsceneActive?.() &&
    !storyEngine?.isPhotoMode?.()
  )
    pause();
};
quality = prefs.quality ?? 2;
vol = prefs.vol ?? 0.45;
const hudFull = button("⛶", toggleFull, $("tools"));
hudFull.id = "hudFull";
hudFull.title = "Toggle fullscreen";
hudFull.setAttribute("aria-label", "Toggle fullscreen");
document.addEventListener("fullscreenchange", syncFullUI);
document.addEventListener("webkitfullscreenchange", syncFullUI);
syncFullUI();
const helpButton=button("K · Controls",()=>controls(close),$("tools"));
helpButton.id="openKeys";
button("Ⅱ", pause, $("tools"));
$("buttons").textContent = "Loading journey…";
loadPeople().catch((e) => {
  console.error(e);
  $("buttons").textContent = "Character loading failed. Reload the page.";
});

