const {chromium}=require('playwright'),fs=require('fs');(async()=>{
let browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
let page=await browser.newPage({viewport:{width:960,height:540}})
page.on('console',m=>console.log(m.text()));page.on('pageerror',e=>console.error(e))
await page.addInitScript(()=>{window.requestAnimationFrame=f=>window.frame=f})
await page.goto(require('url').pathToFileURL('trail/dist/index.html').href)
await page.evaluate(()=>{document.querySelector('#buttons button').click()})
await page.evaluate(()=>{
let t=0,press=k=>onkeydown({key:k}),up=k=>onkeyup({key:k}),step=(n=1)=>{while(n--)frame(t+=60)}
let click=s=>{let b=[...document.querySelectorAll('article button')].find(b=>b.innerText===s);if(!b)throw Error(s+' '+document.body.innerText);b.click()}
let go=(k,n)=>{press(k);step(n);up(k);step();console.log(hint.innerText,nav.innerText)},use=()=>{step();press('e');up('e')},talk=()=>{use();click('Follow the clue');click('Continue')},solve=(...seq)=>{use();seq.forEach(click)}
step();go('w',27);talk()
go('d',8);go('w',48);use();step()
if(!help.innerText.includes('Sailing'))throw Error('boat '+document.body.innerText)
go('w',37);use();go('w',51);solve('Wave','Moon','Wave','Star');click('Continue')
go('w',37);use();go('w',38);use();go('w',87)
console.log(document.body.innerText);use();step();if(!help.innerText.includes('Stamina'))throw Error('mount '+document.body.innerText)
go('a',4);go('w',87);talk();go('a',26);go('w',14);solve('Cloud','Drop','River');click('Continue')
go('d',26);go('w',84);talk();go('a',3);go('w',29);solve('Dawn','Noon','Dusk')
if(!document.body.innerText.includes('A sea without gates'))throw Error(document.body.innerText)
click('Keep exploring');press('m');click('Return');press('i');click('Back');press('Escape');click('Save & exit');document.querySelector('#buttons button').click();step();if(!document.body.innerText.includes('Manuscript complete'))throw Error('save')
})
console.log('PASS')
}finally{await browser.close()}})()
