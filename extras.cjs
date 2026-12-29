const {chromium}=require('playwright'),fs=require('fs');(async()=>{
let browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
let page=await browser.newPage({viewport:{width:960,height:540}})
page.on('pageerror',e=>console.error(e))
await page.addInitScript(()=>{window.requestAnimationFrame=f=>window.frame=f})
await page.goto(require('url').pathToFileURL('trail/dist/index.html').href)
await page.evaluate(()=>{document.querySelector('#buttons button').click()})
await page.evaluate(()=>{
let t=0,press=k=>onkeydown({key:k}),up=k=>onkeyup({key:k}),step=(n=1)=>{while(n--)frame(t+=60)}
let click=s=>{let b=[...document.querySelectorAll('article button')].find(b=>b.innerText===s);if(!b)throw Error(s+' '+document.body.innerText);b.click()}
let go=(k,n)=>{press(k);step(n);up(k);step();console.log(hint.innerText,nav.innerText)},use=()=>{step();press('e');up('e')},talk=()=>{use();click('Follow the clue');click('Continue')},solve=(...seq)=>{use();seq.forEach(click)}
step();press('Escape');click('Settings');for(let i=0;i<4;i++){let el=document.querySelector('select');el.selectedIndex=i;el.onchange({target:el});}click('Back');click('Controls');click('Back');click('Resume');go('d',10);go('w',94);if(!help.innerText.includes('Swimming'))throw Error(document.body.innerText);press('Escape');click('Save & exit');document.querySelectorAll('#buttons button')[1].click();click('Start over');step();if(!document.body.innerText.includes('Meera'))throw Error('restart')
})
console.log('PASS extras')
}finally{await browser.close()}})()
