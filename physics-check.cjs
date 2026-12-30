const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");
(async () => {
  const b=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
  const errors=[];
  const fs=require("node:fs"),base="preview/physics-"+process.pid;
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
    // Instrument a separate in-memory build. No debug hooks in the preview.
    const code=(process.argv.includes("--baseline") ? require("node:child_process").execFileSync("git",["show","1fc91cd:adventure.js"],{encoding:"utf8",maxBuffer:4000000}) : fs.readFileSync("adventure.js","utf8"))+`
      window.probe={get p(){return p},get time(){return time},get speed(){return horseSpeed},
        homeZ,herds,predators,settlements,clockText,blocked, floor,get sky(){return [night,weather]},
        place(x,z,angle=0){p.x=x;p.z=z;yaw=angle;hero.rotation.y=Math.PI-angle;horseSpeed=0;},
        cat(c){resetCat(c);c.x=p.x;c.z=p.z-2;c.o.rotation.y=0;},
        step(n){while(n--){time+=.03;predatorsTick(.03)}},
        show(o){return [o.position.x,o.position.y,o.position.z,o.visible]},
        counters(){const {calls,triangles}=renderer.info.render;return {calls,triangles}},
        noDraw(){renderer.render=()=>{}}
      };`;
    const bundle=require("esbuild").buildSync({stdin:{contents:code,resolveDir:process.cwd()},bundle:true,write:false,minify:true,loader:{".webp":"dataurl",".pack":"binary",".hdr":"binary",".jpg":"dataurl"}});
    fs.writeFileSync(base+".js",bundle.outputFiles[0].contents);
    fs.writeFileSync(base+".html",fs.readFileSync("preview/index.html","utf8").replace("game.js?v=", "physics-"+process.pid+".js?v="));
    await page.goto(pathToFileURL(base+".html").href);
    await page.waitForSelector("#buttons button",{state:"attached"});
    const enter=async(x,z,yaw=0,mode="foot")=>{
      await page.evaluate(({x,z,yaw,mode})=>{
        localStorage.trail1_freeroam=JSON.stringify({step:0,jobs:[0,1,0],loot:[],story:{mode:"freeroam"},mode,horse:{x:498,z:10},boat:{x:-44,z:0},energy:100,x,z,yaw});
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
    if(process.argv.includes("--graphics")){
      await enter(75,0,Math.PI/2,"horse");
      for(const x of [75,-23,144]){
        console.log(x,await page.evaluate(x=>{
          probe.place(x,0,Math.PI/2);tick(3);return probe.counters();
        },x));
        await shot("render-"+x+(process.argv.includes("--baseline")?"-before":""));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(process.argv.includes("--bench")){
      await enter(-30,0,Math.PI/2,"horse");
      console.log(await run(`(()=>{
        probe.noDraw();
        onkeydown({key:"w"});onkeydown({key:"shift"});
        const runs=[];
        for(let i=0;i<4;i++){
          probe.place(-30,0,Math.PI/2);
          const ms=[];
          for(let j=0;j<210;j++){
            const t=performance.now();tick();ms.push(performance.now()-t);
          }
          ms.sort((a,b)=>a-b);
          runs.push([Math.round(probe.p.x),Math.round(ms.reduce((a,b)=>a+b)),ms[105],ms[199],ms[209]]);
        }
        return runs;
      })()`));
      assert.deepEqual(errors,[]);
      return;
    }
    if(process.argv.includes("--roads")){
      await enter(54,0,Math.PI/2,"horse");
      await run("probe.noDraw()");
      for(const [x,z,sign] of [[-31,0,1],[116,0,-1],[54,1,1],[116,-1,-1],[54,-1,1],[116,1,-1]]){
        const result=await page.evaluate(({x,z,sign})=>{
          probe.place(x,z,sign*Math.PI/2);
          onkeydown({key:"w"});onkeydown({key:"shift"});
          for(let i=0;i<230 && (sign>0?probe.p.x<115:probe.p.x>-30);i++)tick();
          onkeyup({key:"w"});onkeyup({key:"shift"});
          return [probe.p.x,probe.p.z,probe.speed];
        },{x,z,sign});
        console.log(x,z,result);
        assert(sign>0?result[0]>=115:result[0]<=-30);
        assert(await run("probe.p.mode==='horse'"));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if(process.argv.includes("--bridges")){
      await enter(25,0,Math.PI/2,"horse");
      const results=await run(`(()=>{
        const q=probe,results=[];
        q.noDraw();
        for(const z of [0,48]) {
          for(const offset of [0,-1.2,1.2])for(const sign of [1,-1])for(const key of ["shift","c"]){
            q.place(37-12*sign,z+offset,sign*Math.PI/2);
            onkeydown({key:"w"});onkeydown({key});
            for(let i=0;i<195 && sign*(q.p.x-37)<10;i++) tick();
            onkeyup({key:"w"});onkeyup({key});
            results.push({z,offset,sign,key,x:q.p.x,mode:q.p.mode});
          }
        }
        return results;
      })()`);
      console.table(results.filter(r=>r.sign*(r.x-37)<10 || r.mode!=="horse"));
      for(const {sign,x,mode} of results)assert(sign*(x-37)>=10 && mode==="horse");
      assert.deepEqual(errors,[]);
      console.log(results.length,"mounted bridge crossings passed");
      return;
    }
    await enter(-27.75,-8);
    await run("window.q=probe;q.place(-28.5,q.homeZ());q.p.hp=37;tick(2)");
    console.log("home",await run("[q.homeZ(),hint.textContent]"));
    await shot("home");
    await run("key('e')");
    assert.match(await run("document.querySelector('article').innerText"),/Night/i);
    await run("document.querySelectorAll('article button')[3].click();tick()");
    assert.equal((await saved()).hp,100);
    assert.match(await run("q.clockText()"),/^22:/);
    assert(await run("q.sky[0]>.9"));
    await leave();
    await run("buttons.children[3].click()");
    await page.waitForTimeout(1100);
    await run("document.querySelector('#loader')?.click();tick(2)");
    assert.match(await run("q.clockText()"),/^22:/);
    for(const [i,h] of [[0,"06"],[2,"18"],[1,"12"]]){
      await run("key('e');document.querySelectorAll('article button')["+i+"].click();tick()");
      assert.equal(await run("q.clockText().slice(0,2)"),h);
      console.log(h,await run("q.sky"));
    }
    assert.match(await run("q.clockText()"),/^12:/);
    await leave();
    await enter(408,22);
    await shot("elephants");
    await run("q.place(11,17);tick(3)");
    await shot("chital");
    await run("q.place(460,768);tick(3)");
    await shot("potters");
    await run("q.noDraw()");
    for(const t of await run("q.settlements.slice(-5).map(({name,x,z})=>({name,x,z}))")){
      const pass=await page.evaluate(({x,z})=>{
        q.place(x,z+20);q.p.mode="horse";onkeydown({key:"w"});onkeydown({key:"shift"});tick(45);onkeyup({key:"w"});onkeyup({key:"shift"});
        return [q.p.z-z,q.speed,q.p.energy];
      },t);
      console.log(t.name,pass);
      assert(pass[0]<-4);
    }
    await run("q.place(920,-923,Math.PI);onkeydown({key:'w'});onkeydown({key:'shift'});tick(235)");
    console.log("gallop",await run("[q.speed,q.p.z,q.p.energy]"));
    assert.equal(await run("q.speed"),15);
    await run("onkeyup({key:'w'});tick(2)");
    assert(await run("q.speed>0 && q.speed<15"));
    await run("onkeyup({key:'shift'});tick(20)");
    assert.equal(await run("q.speed"),0);
    await run("onkeydown({key:'s'});tick(15);onkeyup({key:'s'})");
    assert.equal(await run("q.speed"),-3);
    await run("q.p.mode='foot';q.place(460,740)");
    for(const i of [0,4]){
      await run("window.cat=q.predators["+i+"];q.cat(cat);q.p.hp=100;q.step(10)");
      assert.equal(await run("q.p.hp"),100);
      await run("q.step(14)");
      assert.equal(await run("q.p.hp"),86);
      await run("key('3');key('f');tick(14);key('f');tick(4);q.step(36)");
      console.log("cat",await run("[cat.kind,cat.hp,cat.o.rotation.z]"));
      assert(await run("cat.hp<=0 && Math.abs(cat.o.rotation.z)>1.4"));
      await run("q.step(560)");
      assert.equal(await run("cat.o.visible"),false);
    }
    assert.deepEqual(errors,[]);
    console.log("Physics checks passed");
  } finally {await b.close();for(const ext of [".js",".html"])if(fs.existsSync(base+ext))fs.unlinkSync(base+ext)}
})().catch(e=>{console.error(e);process.exitCode=1});
