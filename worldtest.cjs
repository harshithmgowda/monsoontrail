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
      if (file) await page.screenshot({ path: file + ".jpg" });
    };
    await run('spawn(-25,-1.5,0);tick(6);key("e");tick(12)', "talk");
    await run(
      'click("Return the lost seal");tick();key("Escape");click("Save slots");click("Save in slot 1");click("Load 1 · 0/3 pages · 18 honor");tick()',
    );
    if (
      !(await page.evaluate(() => JSON.parse(localStorage.trail1).honor === 18))
    )
      throw Error("honor");
    await run("spawn(310,-218,0,0,{visited:[0]});tick(5)", "fort");
    await run('key("m");click("World")', "country");
    await run('click("Travel");click("Port market");tick()');
    if (!(await page.evaluate(() => JSON.parse(localStorage.trail1).x === -26)))
      throw Error("travel");
    await run(
      'spawn(184,-70,1.57,0,{mode:"horse",time:226});move("w",270);key("Escape")',
      "night",
    );
    console.log(
      "eastward test",
      await page.evaluate(() => JSON.parse(localStorage.trail1).x),
    );
    await run("spawn(710,265,0);tick(5)", "lake");
    await run(
      'spawn(-25,-1.5,0);tick(6);key("e");click("Deny finding it and keep 20 silver");tick();key("Escape")',
    );
    if (
      !(await page.evaluate(
        () => JSON.parse(localStorage.trail1).honor === -28,
      ))
    )
      throw Error("dishonest choice");
    await run('spawn(310,-218,0);key("e");tick();move("w",29)', "vault");
    await run(
      'key("e");click("Follow the North Star");tick();move("s",30);key("e");tick()',
    );
    if (
      !(await page.evaluate(() => {
        let p = JSON.parse(localStorage.trail1);
        return !p.vault && p.cipher;
      }))
    )
      throw Error("archive");
    await run("spawn(3,24,Math.PI*.82,2);tick(3)", "herd");
    await run(
      'spawn(64,0,1.57,4,{time:235});key("h");tick(3);key("Escape");click("Character");click("Indigo riding cloth");tick()',
      "moon",
    );
    await run(
      'key("Escape");click("Save & exit");document.querySelector("#buttons button").click();tick()',
    );
    console.log("PASS honor, travel, saves");
  } finally {
    await browser.close();
  }
})();
