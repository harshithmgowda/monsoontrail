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
    if(process.argv.includes("--look"))await page.addInitScript(()=>{
      HTMLCanvasElement.prototype.requestPointerLock=()=>Promise.reject(new Error("Capture unavailable"));
    });
    await page.goto(pathToFileURL("preview/index.html").href);
    await page.waitForSelector("#buttons button",{state:"attached"});
    await run("document.querySelector('#buttons button:nth-child(2)').click()");
    await page.waitForTimeout(1100);
    await run("document.querySelector('#loader').click()");
    assert(await run("!!document.querySelector('#cutVideo video')"));
    console.log("prologue",await run("document.querySelector('video').readyState"));
    if(process.argv.includes("--skip")){
      await run("key(' ');tick(2)");
      assert(await run("!document.querySelector('#cutVideo.on') && !hud.hidden"));
      assert.match(await run("objective.textContent"),/Traveller/);
      assert.deepEqual(errors,[]);
      console.log("Space skipped prologue");
      return;
    }
    await run(`(()=>{
      const view=document.querySelector('#cutVideo'),video=view.querySelector('video');
      video.addEventListener("ended",()=>window.endAt=performance.now());
      new MutationObserver(()=>{if(!view.classList.contains("on"))window.hold=performance.now()-window.endAt}).observe(view,{attributes:true,attributeFilter:["class"]});
      video.playbackRate=8;
    })()`);
    await page.waitForFunction(()=>document.querySelector("#cutVideo video")?.ended,null,{timeout:20000,polling:100});
    await page.waitForTimeout(1000);
    assert.match(await run("document.querySelector('.cvSkip').textContent"),/Continue/);
    assert.match(await run("document.querySelector('.cvCap').innerText"),/Raghav/);
    await shot("prologue-end");
    await page.waitForFunction(()=>!document.querySelector("#cutVideo.on"),null,{timeout:4500,polling:50});
    const hold=await run("window.hold");
    console.log("Caption held (ms)",hold);
    assert(hold>=2900 && hold<4200);
    await run("tick(2)");
    assert.match(await run("kit.textContent"),/Bare hands/);
    await shot("unarmed");
    assert(await page.locator("#objective .journalHint").isVisible());
    assert.match(await run("objective.textContent"),/J Journal/);
    if(process.argv.includes("--look")){
      assert(await run("!document.pointerLockElement"));
      await page.mouse.move(420,320);
      await run("tick(5)");
      const before=await run("nav.innerHTML");
      await page.mouse.move(745,320,{steps:5});
      await run("tick(5)");
      assert.notEqual(await run("nav.innerHTML"),before);
      await run("key('j')");
      assert(await page.locator("#storyUI").isVisible());
      assert.deepEqual(errors,[]);
      console.log("Mouse look before click and J journal passed");
      return;
    }
    await run("window.scrollGear=(deltaY)=>window.dispatchEvent(new WheelEvent('wheel',{deltaY}));scrollGear(2);tick()");
    assert.match(await run("kit.textContent"),/Bare hands/);
    await run("for(let i=0;i<25;i++)scrollGear(6);tick()");
    assert.match(await run("kit.textContent"),/Bow/);
    assert(await run("wheel.hidden"));
    await run("scrollGear(-100);tick()");
    assert.match(await run("kit.textContent"),/Spear/);
    await run("key('0');tick();onkeydown({key:'q'});scrollGear(100);onkeyup({key:'q'});tick()");
    assert.match(await run("kit.textContent"),/Bow/);
    await run("key('0');tick();key('Escape')");
    console.log("Prologue hold, bare hands, scroll and Q passed");
    await shot("pause");
    await run("key('m')");
    await shot("map");
    await run("atlas.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:100}));atlas.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:-100}))");
    assert.equal(await run("JSON.parse(localStorage.trail1).weapon"),8);
    assert.equal(await run("mapName.textContent"),"Village Square");
    await page.locator('#atlas').click({position:{x:240,y:180},force:true});
    assert.equal(await run("mapKind.textContent"),"Custom waypoint");
    await run("mapbar.children[0].click()");
    await shot("world");
    await run("mapbar.children[2].click();mapbar.children[4].click()");
    assert.equal(await run("JSON.parse(localStorage.trail1).pin"),null);
    await run("onkeydown({key:'w'});tick(14);onkeyup({key:'w'});tick()");
    console.log(await run("[objective.innerText,hint.textContent]"));
    assert(await run("!film.hidden"));
    await shot("alarm");
    await run("key(' ')");
    await shot("lantern-choice");
    const miss=process.argv.includes("--miss");
    const choice=(miss || process.argv.includes("--chase"))?0:process.argv.includes("--rescue")?1:2;
    await run("document.querySelectorAll('article button')["+choice+"].click();tick()");
    if(choice!==2){
      const walk=n=>run("onkeydown({key:'w'});tick("+n+");onkeyup({key:'w'});tick()");
      if(miss){
        await run("tick(145)");
        assert.match(await run("objective.innerText"),/Recover the seal/);
        await run("onkeydown({key:'shift'});onkeydown({key:'w'});tick(99);onkeyup({key:'w'});onkeyup({key:'shift'});tick(17)");
        console.log(await run("[hint.textContent,kit.textContent]"));
        await run("key('e');tick()");
        assert.equal(await run("JSON.parse(localStorage.trail1).story.market.outcome"),"recovered");
        assert.deepEqual(errors,[]);
        return;
      }
      if(!choice){
        await run("onkeydown({key:'shift'});onkeydown({key:'w'});tick(14)");
        await shot("chase");
        await run("tick(78);onkeyup({key:'w'});onkeyup({key:'shift'});tick()");
      }else{
        await walk(33);
        await shot("rescue");
        await run("key('e');tick()");
        await walk(78);
      }
      assert(await run("!film.hidden"));
      await run("key(' ');tick(2)");
      const state=await run("JSON.parse(localStorage.trail1)");
      console.log(state.story.market,state.silver,state.honor,await run("objective.innerText"));
      assert.equal(state.story.market.outcome,choice?"rescued":"caught");
      if(!choice)assert(state.saddle);
      assert.deepEqual(errors,[]);
      return;
    }
    await shot("play");
    await run("key('e');tick()");
    await shot("conversation");
    assert(await run("!!document.getElementById('dlgSkipBtn')"));
    await run("dlgSkipBtn.click();tick();key('e');tick();key('j')");
    await shot("letter");
    await run("jnRead.click()");
    assert(await run("!!document.getElementById('mcNext')"));
    await run("mcNext.click()");
    await page.waitForTimeout(1250);
    await run("tick()");
    await shot("cinema");
    await run("key(' ');onkeydown({key:'w'});tick(45);onkeyup({key:'w'});tick();key('Escape')");
    console.log("home",await run("[JSON.parse(localStorage.trail1).z,objective.innerText,hint.textContent]"));
    assert(await run("JSON.parse(localStorage.trail1).story.completedObjectives.c1_m2.includes('c1m2_enter')"));
    await run("pauseTools.lastElementChild.click();document.querySelector('#buttons button').click();tick()");
    assert.match(await run("objective.textContent"),/compass keepsake/);
    await run("key('e');tick();onkeydown({key:'a'});tick(6);onkeyup({key:'a'});tick();key('e');tick()");
    console.log("clue",await run("[hint.textContent,film.textContent,JSON.parse(localStorage.trail1).x]"));
    assert(await run("!film.hidden"));
    await shot("discovery");
    await run("key(' ');tick();key('e')");
    assert(await run("!!document.querySelector('#mcTrail')"));
    const position=await run("JSON.parse(localStorage.trail1).x");
    await run("mcTrail.click()");
    await page.waitForTimeout(950);
    assert.equal(await run("JSON.parse(localStorage.trail1).x"),position);
    await run("key(' ');tick();key('Escape');pauseTools.children[5].click()");
    await page.waitForTimeout(950);
    await run("tick()");
    assert.match(await run("objective.textContent"),/Elder Meera/);
    assert.deepEqual(errors,[]);
    console.log("Story, map, checkpoint restore OK");
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
