const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    let page = await browser.newPage({
      viewport: { width: 1080, height: 640 },
    });
    page.setDefaultTimeout(50000);
    page.on("pageerror", (e) => {process.exitCode=1; console.error("ERROR",e)});
    page.on("console", (m) => {
      if (m.type()==="error") process.exitCode=1;
      if (m.type() === "error") console.log(m.text().slice(-300));
    });
    await page.addInitScript(() => {
      window.requestAnimationFrame = (f) => (window.frame = f);
    });
    await page.goto(require("url").pathToFileURL("preview/index.html").href);
    await page.waitForSelector("#buttons button");
    await page.evaluate(() => {
      let t = 0;
      window.key = (k) => {
        onkeydown({ key: k });
        onkeyup({ key: k });
      };
      window.move = (k, n) => {
        onkeydown({ key: k });
        tick(n);
        onkeyup({ key: k });
        tick();
      };
      window.tick = (n = 1) => {
        while (n--) frame((t += 60));
      };
      window.click = (s) => {
        let b = [...document.querySelectorAll("article button")].find(
          (b) => b.innerText.toLowerCase() === s.toLowerCase(),
        );
        if (!b) throw Error(s + " " + document.body.innerText);
        b.click();
      };
      window.spawn = (x, z, yaw, step = 0, extras = {}) => {
        if (!cover.hidden) document.querySelector("#buttons button").click();
        if (!film.hidden) key(" ");
        if (!veil.hidden) key("Escape");
        key("Escape");
        click("Save & exit");
        localStorage.trail1 = JSON.stringify({
          x,
          z,
          yaw,
          step,
          mode: "foot",
          loot: [],
          horse: { x: -22, z: 2 },
          boat: { x: -44, z: 0 },
          energy: 100,
          ...extras,
        });
        document.querySelector("#buttons button").click();
        tick();
      };
      document.querySelector("#buttons button").click();
      tick();
    });
    let run = async (code, file) => {
      let r = await page.evaluate(code);
      console.log(
        file || "test",
        (await page.locator("body").innerText())
          .replace(/\n/g, " ")
          .slice(0, 170),
      );
      if (file === "pause") await page.waitForTimeout(400);
      if (file) await page.screenshot({ path: file + ".jpg" });
    };
    await run('key("m")', "atlas");
    let bounds = await page.locator("#atlas").boundingBox();
    await page.mouse.move(bounds.x + 340, bounds.y + 140);
    await page.mouse.wheel(0, -190);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 260, bounds.y + 140, { steps: 4 });
    await page.mouse.up();
    await page.mouse.click(bounds.x + 220, bounds.y + 180);
    if (!(await page.evaluate(() => JSON.parse(localStorage.trail1).pin)))
      throw Error("Pin missing");
    await run(
      'click("Locate me");click("+");click("Track mission");key("Escape")',
      "pause",
    );
    for (let item of ["Help", "Inventory", "Journal", "Settings", "Progress"])
      await page.evaluate((i) => {
        click(i);
        key("Escape");
        key("Escape");
      }, item);
    await run('key("Escape");move("w",17)', "movie");
    await run(
      'key(" ");move("w",13);key("e");click("Follow the clue");click("Continue");move("d",8);move("w",48);key("e");tick()',
    );
    await run("spawn(48,0,Math.PI/2,4)", "temple");
    await run('spawn(4,0,Math.PI/2,2,{mode:"horse"})', "forest");
    await run("spawn(23,-13,0,3,{seen:[3]})", "falls");
    await run(
      'key("e");click("Back");move("d",16);if(!film.hidden)key(" ");tick()',
    );
    await run('spawn(116,-47,0,5);key("e");click("Back");tick()');
    await run(
      'spawn(80,0,Math.PI/2,5,{lens:true});key(" ");tick();key("e");click("Dawn");click("Noon");click("Dusk")',
    );
    await run(
      'spawn(-13,-60,0);key("e");click("Accept");tick();key("f");tick(12)',
      "range",
    );
    await run(
      'move("a",13);key("f");tick(12);move("d",26);key("f");tick(12);move("a",13);key("e")',
    );
    await run('click("Claim 30 silver");tick()');
    await run(
      'spawn(-18,40,0);key("e");click("Accept");tick();key("Escape");click("Save & exit");document.querySelector("#buttons button").click();tick()',
    );
    await run(
      'spawn(12,62,0,0,{jobs:[1,0,0]});key("e");click("Claim 30 silver");tick()',
    );
    await run('spawn(76,48,Math.PI/2);key("3");key("f");tick(3)', "fight");
    await run(
      'key("2");tick(14);key("f");tick(9);key("f");tick(10);key("f");tick(10);key("f");tick(10);key("f");tick();key("Escape");click("Progress")',
    );
    await run(
      'spawn(79,48,0,0,{defeated:[0,1,2]});key("e");click("Claim 30 silver");tick()',
    );
    await run("spawn(-50,3,0);tick(10)");
    await run(
      'spawn(30,48,Math.PI/2,2,{mode:"horse"});move("w",58);key("Escape")',
    );
    if ((await page.evaluate(() => JSON.parse(localStorage.trail1).x)) < 44)
      throw Error("bridge");
    await run('key("Escape");spawn(-29,-2,0);move("w",35);key("Escape")');
    let col = await page.evaluate(() => JSON.parse(localStorage.trail1));
    if (col.z < -7) throw Error("wall collision");
    await run('key("Escape");move("s",15);key("Escape")');
    if ((await page.evaluate(() => JSON.parse(localStorage.trail1).z)) <= col.z)
      throw Error("stuck");
    await run('key("Escape");spawn(-29,-9,0);key("Escape")');
    if (
      (await page.evaluate(() =>
        Math.hypot(
          JSON.parse(localStorage.trail1).x + 29,
          JSON.parse(localStorage.trail1).z + 9,
        ),
      )) < 1
    )
      throw Error("old save recovery");
    await run('key("Escape");spawn(-30,0,-1.57);tick(95)');
    if (!(await page.evaluate(() => film.hidden))) throw Error("scene timeout");
    await run(
      'spawn(50,0,1.57,4,{silver:40});key("Escape");click("Progress");click("Buy trail saddle · 30 silver")',
    );
    if (!(await page.evaluate(() => JSON.parse(localStorage.trail1).saddle)))
      throw Error("upgrade");
    await run(
      'key("Escape");key("Escape");click("Settings");for(let i=0;i<4;i++){let el=document.querySelector("select");el.selectedIndex=i;el.onchange({target:el})}click("Back");click("Resume");tick()',
    );
    console.log("PASS additional controls and fixtures");
  } finally {
    await browser.close();
  }
})();
