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
      localStorage.monsoonPrefs=JSON.stringify({quality:0,grade:0,cover:.36,shade:0,reach:.65,reflections:false,fps:false});
    });
    const run=(s)=>page.evaluate(s);
    const shot=async s=>{await page.waitForTimeout(820);await page.screenshot({path:"review-"+s+".jpg",quality:92})};
    await page.goto(pathToFileURL("preview/index.html").href);
    await page.waitForSelector("#buttons button",{state:"attached"});
    const enter=async(x,z,yaw=0,mode="foot")=>{
      await page.evaluate(({x,z,yaw,mode})=>{
        localStorage.trail1_freeroam=JSON.stringify({step:0,jobs:[0,1,0],loot:[],story:{mode:"freeroam"},mode,horse:{x:498,z:10},boat:{x:-44,z:0},energy:100,weapon:1,x,z,yaw});
        buttons.children[3].click();
      },{x,z,yaw,mode});
      await page.waitForTimeout(1100);
      await run("document.querySelector('#loader')?.click();tick(2)");
    };
    const leave=()=>run("key('Escape');pauseTools.lastElementChild.click()");
    const saved=()=>run("JSON.parse(localStorage.trail1_freeroam)");
    const travel=async n=>{
      await run("onkeydown({key:'w'});onkeydown({key:'shift'});tick("+n+");onkeyup({key:'w'});onkeyup({key:'shift'});key('Escape')");
      const pos=await saved();
      console.log("reached",pos.x,pos.z);
      await run("pauseTools.lastElementChild.click()");
      return pos;
    };
    await enter(-13,-61);
    assert.match(await run("kit.textContent"),/Bare hands/);
    await run("key('f');tick()");
    assert.equal(await run("kit.textContent.includes('Bare hands')"),true);
    await run("key('1');onkeydown({key:'x'});tick();key('f');onkeyup({key:'x'});tick()");
    assert.equal((await saved()).arrows,16);
    await run("key('f');key('3');tick(10)");
    console.log("arrow",(await saved()).hits,await run("kit.textContent"));
    assert.equal((await saved()).arrows,15);
    assert((await saved()).hits.includes(1));
    await run("onwheel({deltaY:1,deltaMode:1});tick()");
    assert.equal((await saved()).weapon,0);
    await run("key('r');key('2');tick();key('f');tick(3)");
    assert.equal((await saved()).arrows,16);
    assert.match(await run('kit.textContent'),/Talwar/);
    await leave();
    await enter(93.8,-2.65,Math.PI/2,"horse");
    await shot("east-door");
    assert((await travel(31)).x>104);
    await enter(632,0,0,"horse");
    await shot("city-turn");
    assert((await travel(43)).z < -18);
    await enter(641,40,Math.PI/2,"horse");
    await shot("arcade");
    assert((await travel(37)).x>656);
    await enter(170,0,Math.PI/2);
    await shot("homes");
    await run("key('1');tick()");
    await run("onmousedown({button:2,target:document.querySelector('body > canvas')});tick(10)");
    await shot("bow-draw");
    await run("onmouseup({button:2});key('3');tick(3)");
    await shot("spear");
    await run("key('2');tick(3)");
    await shot("talwar");
    assert.deepEqual(errors,[]);
    console.log("Weapons and streets OK");
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
