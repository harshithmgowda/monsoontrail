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
      localStorage.monsoonPrefs=JSON.stringify({quality:1,grade:1,cover:.72,shade:1,reach:1,reflections:false,fps:false});
    });
    const run=(s)=>page.evaluate(s);
    const shot=async s=>{await page.waitForTimeout(820);await page.screenshot({path:"review-"+s+".jpg",quality:92})};
    await page.goto(pathToFileURL("preview/index.html").href);
    await page.waitForSelector("#buttons button",{state:"attached"});
    const enter=async(x,z,yaw=0,mode="foot")=>{
      await page.evaluate(({x,z,yaw,mode})=>{
        localStorage.trail1_freeroam=JSON.stringify({step:0,loot:[],story:{mode:"freeroam"},mode,horse:{x:498,z:10},boat:{x:-44,z:0},energy:100,x,z,yaw});
        buttons.children[3].click();
      },{x,z,yaw,mode});
      await page.waitForTimeout(1100);
      await run("document.querySelector('#loader')?.click();tick(2)");
    };
    const leave=()=>run("key('Escape');pauseTools.lastElementChild.click()");
    if(process.argv.includes("--courier")){
      const press=async label=>page.locator("article button").filter({hasText:label}).first().evaluate(el=>el.click(),undefined,{timeout:6000});
      const state=()=>run("JSON.parse(localStorage.trail1_freeroam)");
      await enter(460,740);
      await run("key('e');tick()");
      await press("Courier work");
      await press("Accept delivery");
      const parcel=await state();
      assert.equal(parcel.parcel,40);
      assert.equal(parcel.pin.name,"Reshmehalli");
      await leave();
      // Simulate the travel leg by restoring the saved character at the destination.
      await page.evaluate(s=>{
        localStorage.trail1_freeroam=JSON.stringify({...s,x:460,z:1040});
        buttons.children[3].click();
      },parcel);
      await page.waitForTimeout(1100);
      await run("tick(3);key('e');tick()");
      await press("Deliver shuttles");
      await press("Continue");
      const delivered=await state();
      assert.equal(delivered.parcel,null);
      assert.equal(delivered.silver,parcel.silver+25);
      assert.equal(delivered.honor,parcel.honor+3);
      assert(delivered.promises.delivery40);
      await leave();
      for(const [x,z,name] of [[460,1040,"silk"],[780,1480,"seed"],[1200,-950,"wax"],[920,-680,"kiln"],[1680,-520,"loom"],[1490,1080,"rice"]]){
        await enter(x,z,0);
        assert.match(await run("hint.textContent"),/Speak/,name);
        await shot("forest-"+name);
        await leave();
      }
      await enter(460,890,0,"horse");
      await shot("shaded-road");
      await leave();
      await enter(460,988,0,"horse");
      await run("onkeydown({key:'w'});tick(24);onkeyup({key:'w'});tick();key('Escape')");
      const ride=await state();
      assert(ride.z<984 && ride.mode==="horse");
      await run("pauseTools.lastElementChild.click()");
      await enter(-28,0,1.57);
      await shot("festival-lane");
      assert.deepEqual(errors,[]);
      console.log("Six village interactions, restored delivery and reward OK");
      return;
    }
    await enter(1680,-300);
    console.log(await run("[hint.textContent,objective.textContent,JSON.parse(localStorage.trail1_freeroam).visited]"));
    await shot("hampi-town");
    assert.match(await run("hint.textContent"),/Speak/);
    await run("key('e');tick();document.querySelector('article button').click()");
    await shot("village-talk");
    assert.match(await run("document.querySelector('article').textContent"),/chariot/i);
    await run("document.querySelectorAll('article button')[2].click();document.querySelectorAll('article button')[1].click();tick();key('m')");
    assert.equal(await run('mapName.textContent'),'Beluru');
    await run('mapbar.children[0].click()');
    await shot("east-map");
    await run("mapbar.children[5].click();document.querySelectorAll('article button')[2].click();tick()");
    assert.equal(await run("JSON.parse(localStorage.trail1_freeroam).pin.name"),"Halebidu");
    await leave();
    for(const [x,z,angle,name] of [[1663,-304,0,"chariot"],[1522,479,0,"beluru"],[1862,339,0,"halebidu"],[2480,0,0,"market"],[2120,-300,0,"potters"],[2270,340,0,"millet"],[500,0,0,"grove"]]){
      await enter(x,z,angle);
      await shot(name);
      if(["market","potters","millet","grove"].includes(name)) assert.match(await run("hint.textContent"),/Speak/);
      await leave();
    }
    await enter(1998,0,Math.PI/2,"horse");
    await run("onkeydown({key:'w'});tick(22);onkeyup({key:'w'});tick();key('Escape')");
    const save=await run('JSON.parse(localStorage.trail1_freeroam)');
    console.log("riding", save.x,save.mode);
    assert(save.x>2000 && save.mode==="horse");
    assert.deepEqual(errors,[]);
    console.log("Villages, conversation, directions, map, riding OK");
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
