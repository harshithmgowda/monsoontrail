// Run every objective through the production browser UI. Seed positions to skip travel time.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const {pathToFileURL}=require("node:url");
(async()=>{
 const {MISSIONS}=await import('./systems/story.js');
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
  const page=await browser.newPage({viewport:{width:800,height:500}});
  const errors=[];
  page.setDefaultTimeout(90000);
  page.on("pageerror",e=>{errors.push(e.message); console.error(e)});
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(-400))});
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame;
    let loop, time=0;
    window.requestAnimationFrame=f=>{
      if(!loop) loop=f;
      if(f!==loop) return raf(f);
    };
    window.tick=()=>loop(time+=60);
    window.key=k=>{onkeydown({key:k,preventDefault(){}});onkeyup({key:k})};
    window.state=()=>JSON.parse(localStorage.trail1);
    localStorage.monsoonPrefs=JSON.stringify({quality:0,grade:0,reflections:false,shade:0,cover:.36,reach:.65});
  });
  await page.goto(pathToFileURL("preview/index.html").href);
  await page.waitForSelector("#buttons button",{state:"attached"});
  await page.evaluate(()=>{loader.click();buttons.children[1].click()});
  const seen=[];
  for(const m of MISSIONS) {
    await page.waitForTimeout(800);
    const mainObjs = m.objectives.filter(o => !o.optional);
    for(const obj of mainObjs) {
      const result=await page.evaluate(o=>{
        const skip=()=>{if(!film.hidden||document.querySelector("#cutVideo video[src]")) key(" ")};
        skip();
        key("Escape");
        pauseTools.lastElementChild.click();
        const s=state();
        // Home coordinates depend on generated layout.
        s.x=o.x;s.z=o.homeOffset==null?o.z:-9+o.homeOffset;
        localStorage.trail1=JSON.stringify(s);
        buttons.children[0].click();
        tick();
        if(o.type==="journal"){key("j");jnRead.click()}
        else if(!["reach","discover"].includes(o.type)){
          if(!hint.textContent)throw Error(o.id+" no focus at "+state().x+","+state().z);
          key("e");
          if(o.type==="talk"){
            for(let i=0;!document.querySelector(".dlgChoice:not(:disabled)")&&i<6;i++)dlgFoot.firstElementChild.click();
            document.querySelector(".dlgChoice:not(:disabled)").click();dlgFoot.firstElementChild.click();
          }
          if(o.type==="puzzle"){
            const pick=n=>[...document.querySelectorAll(".pzBtns button")].find(el=>el.textContent===n).click();
            pick(o.puzzle.order[1]);
            if(!document.querySelector(".pzErr")) throw Error("Puzzle accepted wrong order");
            o.puzzle.order.forEach(pick);
          }
          if(o.type==="decision") document.querySelector('[data-end="scholar"]').click();
          if(o.type==="dedication") document.querySelector('[data-ded="villages"]').click();
        }
        const clip=document.querySelector("#cutVideo video[src]")?.getAttribute('src') || (!film.hidden ? "engine:"+o.id:null);
        skip();
        if(o.id==="c1m1_explore")document.querySelectorAll("article button")[2].click();
        return {s:state().story,clip,hint:hint.textContent};
      },obj);
      if(result.clip)seen.push(result.clip);
      assert(result.s.completedObjectives[m.id]?.includes(obj.id),obj.id+" "+result.hint);
    }
    console.log(m.id,m.title,"OK");
    if(m.id==="c5_m3") await page.evaluate(()=>endCh6.click());
    else if(m!==MISSIONS.at(-1)) await page.evaluate(()=>mcNext.click());
  }
  const s=await page.evaluate(()=>state().story);
  console.log(s.completedMissions.length,s.fragments,s.ending,s.dedication,Object.keys(s.relationships||{}).length,seen);
  assert.equal(s.completedMissions.length,21);
  assert.equal(s.fragments.length,3);
  assert.equal(s.ending,"scholar");
  assert.equal(s.dedication,"villages");
  assert(s.achievements.shared_road,"shared_road achievement missing");
  assert(s.achievements.complete_journey,"complete_journey achievement missing");
  assert((s.relationships?.Devendra||0)>0,"Devendra relationship not tracked");
  assert((s.relationships?.Shilpa||0)>0,"Shilpa relationship not tracked");
  assert((s.relationships?.Indira||0)>0,"Indira relationship not tracked");
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
