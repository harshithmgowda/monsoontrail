const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    let errors = [];
    let page = await browser.newPage({
      viewport: { width: 1600, height: 900 },
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(-500));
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

    for (let [name, x, z, yaw, mode, t] of [
      ["entrance", 45, 0, Math.PI / 2, "horse", 10],
      ["shrine", 82.1, 1.4, Math.PI / 2, "horse", 10],
      ["devotion", 85, 0.75, Math.PI / 2, "foot", 12],
      ["village", -24, 0, Math.PI / 2, "horse", 8],
      ["river", 37, 0, 0, "horse", 8],
      ["storm", 218, 74, 1.57, "horse", 235],
    ])
      await run(
        `spawn(${x},${z},${yaw},0,{time:${t},mode:"${mode}",seen:[0,1,2,3,4,5]});tick(32)`,
        name,
      );
    if (errors.length) throw Error(errors.join("\n"));
  } finally {
    await browser.close();
  }
})();
