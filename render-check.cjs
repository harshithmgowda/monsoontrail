const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try {
  const errors=[];
  const page=await b.newPage({viewport:{width:1152,height:648},acceptDownloads:true});
  page.setDefaultTimeout(170000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(-550))}});
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame;
    let loop, time=0;
    window.requestAnimationFrame=f=>{
      if(!loop)loop=f;
      if(f!==loop)return raf(f);
    };
    window.tick=()=>loop(time+=60);
    window.key=k=>{onkeydown({key:k,preventDefault(){}});onkeyup({key:k})};
    localStorage.monsoonPrefs=JSON.stringify({quality:2,fps:false});
  });
  const run=s=>page.evaluate(s);
  await page.goto(pathToFileURL("preview/index.html").href);
  await page.waitForSelector("#buttons button",{state:"attached"});
  await run("loader.click();document.querySelector('#buttons button:nth-child(4)').click();tick()");
  await page.waitForTimeout(900);
  await page.screenshot({path:'review-coast.jpg',quality:96});
  await run("key('Escape');pauseList.children[7].click();q.selectedIndex=3;q.dispatchEvent(new Event('change'));");
  console.log(await run("renderSize.textContent"));
  await run("key('Escape');tick();key('p')");
  assert(await run("!photoBar.hidden"));
  const download=page.waitForEvent('download',{timeout:290000});
  await run("phUltra.click()");
  const png=await download;
  const file=await png.path();
  const fs=require("node:fs"), buf=Buffer.alloc(24);
  const fd=fs.openSync(file,"r");fs.readSync(fd,buf);fs.closeSync(fd);
  assert.equal(buf.readUInt32BE(16),7680);assert.equal(buf.readUInt32BE(20),4320);
  console.log(png.suggestedFilename(),fs.statSync(file).size);
  await png.saveAs("review-8k.png");
  const photo=await b.newPage({viewport:{width:960,height:540}});
  await photo.goto(pathToFileURL("review-8k.png").href);
  await photo.screenshot({path:"review-photo.jpg",quality:94});
  await photo.close();
  await run("key('p');tick();key('Escape')");
  assert.equal(await run("veil.className"),'paused');
  assert.deepEqual(errors,[]);
  console.log('High, Ultra and 8K capture OK');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
