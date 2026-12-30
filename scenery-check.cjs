const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");
(async () => {
  const b=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
  const errors=[];
  try {
    const page=await b.newPage({viewport:{width:1120,height:630}});
    page.setDefaultTimeout(120000);
    page.on("pageerror",e=>{errors.push(e.message); console.error(e)});
    page.on("console",m=>{if(m.type()==="error"){errors.push(m.text());console.error(m.text().slice(-400))}});
    await page.addInitScript(()=>{
      // Advance the game loop on demand. Allow browser UI and videos to run normally.
      const raf=requestAnimationFrame;
      let now=0, loop;
      window.requestAnimationFrame = f => {
        if(!loop) loop=f;
        if(f!==loop) return raf(f);
      };
      window.tick=(n=1)=>{while(n--) loop(now+=60)};
      window.key=k=>{onkeydown({key:k,preventDefault(){}});onkeyup({key:k})};
      localStorage.monsoonPrefs=JSON.stringify({quality:1,grade:1,cover:.8,shade:1,reach:1,reflections:false,fps:false});
    });
    const run=(s)=>page.evaluate(s);
    const shot=async s=>{await page.waitForTimeout(820);await page.screenshot({path:"review-"+s+".jpg",quality:92})};
    await page.goto(pathToFileURL("preview/index.html").href);
    await page.waitForSelector("#buttons button",{state:"attached"});
    const enter=async(x,z,yaw=0,mode="foot")=>{
      await page.evaluate(({x,z,yaw,mode})=>{
        localStorage.trail1_freeroam=JSON.stringify({step:0,time:window.hour||0,loot:[],story:{mode:"freeroam"},mode,horse:{x:498,z:10},boat:{x:-44,z:0},energy:100,x,z,yaw});
        buttons.children[3].click();
      },{x,z,yaw,mode});
      await page.waitForTimeout(1100);
      await run("document.querySelector('#loader')?.click();tick(2)");
    };
    const leave=()=>run("key('Escape');pauseTools.lastElementChild.click()");
    for(const [name,x,z,yaw,t] of [
      ["royal-road",173,1,1.52,10],
      ["terraces",580,-713,0,10],
      ["lookout",310,-222,0,10],
      ["fort-tower",310,-222,-.67,10],
      ["capital",640,40,1.87,10],
      ["hampi-market",1689,-301,.57,10],
      ["island",-1310,-343,0,10],
      ["dusk",173,1,1.52,190],
    ]){
      await page.evaluate(n=>window.hour=n,t);
      await enter(x,z,yaw);
      await run("tick(3)");
      await shot(name);
      console.log(name,await run("kit.textContent"));
      await leave();
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
