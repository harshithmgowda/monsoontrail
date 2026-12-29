const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    let errors = [];
    let page = await browser.newPage({
      viewport: { width: 1440, height: 810 },
    });
    page.on(
      "pageerror",
      (e) => console.log("page error", e.message) || errors.push(e.message),
    );
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(-500));
    });
    await page.addInitScript(() => {
      window.requestAnimationFrame = (f) => (window.frame = f);
    });
    await page.goto(require("url").pathToFileURL("preview/index.html").href);
    await page.waitForSelector("#buttons button", { timeout: 60000 });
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
      await page.evaluate(code);
      console.log(
        file || "test",
        (await page.locator("body").innerText())
          .replace(/\n/g, " ")
          .slice(0, 170),
      );
      if (file) await page.screenshot({ path: file + ".jpg" });
    };

    await run(
      'spawn(49,0,Math.PI/2,0,{mode:"horse",time:12,seen:[0,1,2,3,4,5]});tick(14)',
      "mounted",
    );
    await run('move("arrowright",13);tick(4)', "profile");
    await run('move("arrowleft",13);move("w",12)', "trot");
    await run(
      'onkeydown({key:"Shift"});move("w",9);onkeyup({key:"Shift"})',
      "run",
    );
    await run(
      "spawn(-6,-29,0,2,{time:5,seen:[0,1,2,3,4,5]});tick(20)",
      "tiger",
    );
    await run(
      'spawn(142,-2,-1.1,2,{time:10,seen:[0,1,2,3,4,5]});move("arrowdown",4);tick(15)',
      "lion",
    );
    await run(
      'spawn(82,1.9,Math.PI/2,0,{mode:"horse",time:12,seen:[0,1,2,3,4,5]});tick(32)',
      "rama",
    );
    await run(
      'spawn(118,7,Math.PI+1.28,2,{time:15,seen:[0,1,2,3,4,5]});move("arrowdown",6);tick(12)',
      "tiger2",
    );
    await run(
      'spawn(175,108,1.1,2,{time:6,mode:"horse",seen:[0,1,2,3,4,5]});tick(12)',
      "hills",
    );
    await run(
      'spawn(102,-34,1.48,2,{time:6,seen:[0,1,2,3,4,5]});move("arrowdown",3);tick(15)',
      "lion2",
    );
    await run(
      'spawn(14,-18,1.19,2,{time:12,seen:[0,1,2,3,4,5]});move("arrowdown",3);tick(11)',
      "cat",
    );
    await run(
      'spawn(49,0,Math.PI/2,0,{mode:"horse",time:27,seen:[0,1,2,3,4,5]});onkeydown({key:"c"});move("w",16);onkeyup({key:"c"})',
      "walk",
    );
    if (errors.length) throw Error(errors.join("\n"));
  } finally {
    await browser.close();
  }
})();
