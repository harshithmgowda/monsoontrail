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
        localStorage.trail1_freeroam=JSON.stringify({step:0,jobs:[0,0,0],loot:[],story:{mode:"freeroam"},mode,horse:{x:498,z:10},boat:{x:-44,z:0},energy:100,x,z,yaw});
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
    await run("key('1');tick(2)");
    const mouse=async(button,down)=>page.mouse[down?'down':'up']({button});
    await page.mouse.move(560,315);
    await mouse('right',true);
    await run("tick(10)");
    await shot("bow-aim");
    console.log("aim",await run("[reticle.className,aiminfo.innerText,document.pointerLockElement?.tagName]"));
    await mouse('left',true);
    await mouse('left',false);
    await run("tick(6)");
    console.log("shot",await run("[kit.innerText,note.innerText,reticle.className]"));
    assert.equal((await saved()).arrows,15);
    assert.match(await run("note.innerText"),/Practice/);
    assert.equal((await saved()).hits.length,0);
    await mouse('right',false);
    await run("key('r');tick();key('z');tick(6)");
    assert.match(await run("reticle.className"),/ads/);
    await run("key('f');tick(6)");
    assert.equal((await saved()).arrows,15);
    await run("key('z');tick();key('k')");
    await shot("guide");
    assert(await run("!!document.querySelector('#keyGuide')"));
    await run("key('k');tick()");
    await page.setViewportSize({width:960,height:540});
    await run("tick()");
    await shot("keys");
    assert(await page.locator('#help').isVisible());
    await run("key('e');document.querySelector('article button').click();tick();key('z');tick(5)");
    assert.equal((await saved()).jobs[1],1);
    await run("key('f');tick(10)");
    assert.deepEqual((await saved()).hits,[1]);
    await run("onkeydown({key:'arrowleft'});tick(10);onkeyup({key:'arrowleft'});key('f');tick(10)");
    assert.deepEqual((await saved()).hits,[1,0]);
    await run("onkeydown({key:'arrowright'});tick(16);onkeyup({key:'arrowright'});key('f');tick(10)");
    console.log('Trial shields',(await saved()).hits);
    assert.deepEqual((await saved()).hits,[1,0,2]);
    await run("key('z');key('e');document.querySelector('article button').click();tick()");
    assert.equal((await saved()).jobs[1],2);
    assert.deepEqual(errors,[]);
    console.log("Mouse and keyboard archery, practice and control guide OK");
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
