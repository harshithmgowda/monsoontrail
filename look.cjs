const {chromium}=require('playwright');(async()=>{let browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});try{let page=await browser.newPage({viewport:{width:960,height:540}});page.on('pageerror',e=>console.log(e));page.on('console',m=>console.log(m.text().slice(-500)));await page.goto(require('url').pathToFileURL('preview/index.html').href);await page.waitForSelector("#buttons button");await page.waitForTimeout(1500);await page.screenshot({path:'newmenu.jpg'});await page.getByText('New Game').click();await page.waitForTimeout(1800);await page.screenshot({path:'newplay.jpg'});console.log(await page.locator('body').innerText())}finally{await browser.close()}})()



