// Inspect the exact packaged binary glTF clips in Chrome, independently of the game clock.
const {chromium}=require('playwright'),esbuild=require('esbuild');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const page=await browser.newPage()
 const src=`
 import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
 import {AnimationMixer,Vector3,Box3} from 'three'
 import horse from './field/horse.pack'
 import tiger from './field/tiger.pack'
 import lion from './field/lion.pack'
 window.validateRigs=async()=>{
  const report=[]
  for(const [kind,data] of Object.entries({horse,tiger,lion})){
   const gltf=await new GLTFLoader().parseAsync(data.buffer,'')
   const root=gltf.scene, mixer=new AnimationMixer(root),parts=[]
   root.traverse(mesh=>{if(!mesh.isSkinnedMesh)return
      parts.push(mesh)
      if(!mesh.material.map.image.width)throw Error('Texture unavailable '+kind)
      let weights=mesh.geometry.attributes.skinWeight.array
      for(let i=0;i<weights.length;i+=4){
        const sum=weights[i]+weights[i+1]+weights[i+2]+weights[i+3]
        if(!Number.isFinite(sum)||Math.abs(sum-1)>.001)throw Error('Invalid weights '+kind)
      }
   })
   if(parts.length!==(kind==='horse'?5:1))throw Error('Mesh count '+kind)
   if(gltf.animations.length!==(kind==='lion'?3:4))throw Error('Clip count '+kind)
   for(let clip of gltf.animations){
    mixer.stopAllAction()
    mixer.clipAction(clip).reset().play()
    const bounds=new Box3(),p=new Vector3(),first=[]
    let motion=0
    for(let i=0;i<12;i++){
     mixer.setTime(clip.duration*i/12)
     root.updateMatrixWorld(true)
     for(const m of parts){
      for(let n=0;n<m.geometry.attributes.position.count;n+=5){
       m.getVertexPosition(n,p)
       if(!Number.isFinite(p.lengthSq()))throw Error(kind+' invalid deformation')
       bounds.expandByPoint(p)
       if(m===parts[0]){
        if(i===0)first[n]=p.clone()
        else motion=Math.max(motion,p.distanceTo(first[n]))
       }
      }
     }
    }
    const size=bounds.getSize(new Vector3())
    if(motion<.001||size.length()>17)throw Error(kind+' '+clip.name+' deformation out of bounds '+motion+' / '+size.length())
    report.push(['PASS',kind,clip.name,'peak sample displacement',motion.toFixed(3),'source units'].join(' '))
   }
  }
  return report
 }`
 let out=await esbuild.build({stdin:{contents:src,resolveDir:process.cwd()},bundle:true,minify:true,write:false,loader:{'.pack':'binary'}})
 await page.addScriptTag({content:out.outputFiles[0].text})
 console.log((await page.evaluate(()=>validateRigs())).join('\n'))
 } finally{await browser.close()}
})()
