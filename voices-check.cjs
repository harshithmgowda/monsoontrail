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
    await page.addInitScript(()=>{
      window.events=[];
      const speak=speechSynthesis.speak.bind(speechSynthesis);
      speechSynthesis.speak=u=>{
        const data=[u.text,u.voice?.name,u.pitch,u.volume];
        events.push(["requested",...data]);
        for(const event of ["start","end","error"])u.addEventListener(event,e=>events.push([event,...data,e.error]));
        speak(u);
      };
    });
    await page.goto(pathToFileURL("preview/index.html").href);
    await page.waitForSelector("#buttons button",{state:"attached"});
    await run("buttons.children[6].click()");
    await run("voicesOn.click()");
    assert.equal(await run("JSON.parse(localStorage.monsoonPrefs).voices"),false);
    assert(await run("voiceSample.disabled"));
    await run("voicesOn.click();voiceLevel.value='.8';voiceLevel.oninput();voiceSample.click()");
    await page.waitForFunction(()=>events.filter(e=>e[0]==="end").length===2,null,{polling:120,timeout:20000});
    console.log("preview",await run("[voiceStatus.textContent,events.length]"));
    assert.equal(await run("events.filter(e=>e[0]==='end').length"),2);
    await run("document.querySelector('article button:last-child').click()");
    await run("localStorage.trail1_freeroam=JSON.stringify({x:1680,z:-300,yaw:0,mode:'foot',horse:{x:498,z:10},boat:{x:-44,z:0},energy:100,step:0,loot:[],story:{mode:'freeroam'}});buttons.children[3].click()");
    await page.waitForTimeout(1200);
    await run("document.querySelector('#loader')?.click();tick(2);key('e');tick()");
    await page.waitForFunction(()=>events.some(e=>e[0]==="start" && e[1].startsWith("Welcome to Hampi")),null,{polling:120,timeout:20000});
    assert(await run("events.some(e=>e[0]==='end' && e[1].startsWith('May I stop'))"));
    console.log("Hampi greeting and answer OK");
    await run("document.querySelectorAll('article button')[3].click();tick();key('Escape');pauseTools.lastElementChild.click();buttons.children[1].click()");

    await page.waitForTimeout(1200);
    await run("document.querySelector('#loader').click();key(' ');tick();onkeydown({key:'w'});tick(14);onkeyup({key:'w'});tick();key('e');tick()");
    assert(await run("!!document.getElementById('dlgReplayBtn')"));
    await page.waitForTimeout(700);
    await run("dlgFoot.firstElementChild.click()");
    await page.waitForTimeout(900);
    await run("dlgReplayBtn.click()");
    await page.waitForTimeout(600);
    await run("dlgFoot.firstElementChild.click();dlgFoot.firstElementChild.click();document.querySelector('.dlgChoice').click()");
    await page.waitForFunction(()=>events.some(e=>e[0]==="start" && e[1].startsWith("Then take")),null,{polling:120,timeout:20000});
    console.log("Spoken lines",await run("events.filter(e=>e[0]==='start').map(e=>e[1].slice(0,18))"));
    assert(await run("events.some(e=>e[0]==='start' && e[1].startsWith('I buried'))"));
    assert(await run("events.some(e=>e[0]==='start' && e[1].startsWith('Then take'))"));
    assert(!await run("events.some(e=>e[1].includes('Honor'))"));
    await run("dlgSkipBtn.click();tick()");
    await page.waitForTimeout(250);
    assert(!await run("speechSynthesis.speaking"));
    assert.deepEqual(errors,[]);
    console.log("Voice settings, live playback, replay, choices and skip OK");
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
