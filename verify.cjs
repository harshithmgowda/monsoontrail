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
      console.log(m.text().slice(-300));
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
    await page.evaluate(() => {
      let go = (k, n) => {
          for (let i = 0; i < n; i++) {
            onkeydown({ key: k });
            tick();
            if (!film.hidden) key(" ");
          }
          onkeyup({ key: k });
          tick();
          key("Escape");
          let p = JSON.parse(localStorage.trail1);
          console.log(p.x.toFixed(1), p.z.toFixed(1), p.mode, hint.textContent);
          click("Resume");
          tick();
        },
        use = () => {
          tick();
          key("e");
        },
        talk = () => {
          use();
          click("Follow the clue");
          click("Continue");
        },
        solve = (...seq) => {
          use();
          seq.forEach(click);
        };
      go("w", 27);
      talk();
      go("d", 8);
      go("w", 48);
      use();
      tick();
      go("w", 37);
      use();
      go("w", 51);
      solve("Wave", "Moon", "Wave", "Star");
      click("Continue");
      go("w", 37);
      use();
      go("w", 38);
      use();
      go("w", 87);
      use();
      go("a", 4);
      go("w", 87);
      talk();
      go("a", 26);
      go("w", 7);
      use();
      click("Back");
      go("w", 8);
      solve("Cloud", "Drop", "River");
      click("Continue");
      go("d", 26);
      go("w", 84);
      talk();
      go("s", 8);
      go("a", 51);
      go("w", 73);
      for (let i = 0; i < 13; i++) {
        go("w", 3);
        go("a", 4);
      }
      use();
      click("Back");
      for (let i = 0; i < 13; i++) {
        go("d", 4);
        go("s", 3);
      }
      go("s", 73);
      go("d", 46);
      go("w", 38);
      solve("Dawn", "Noon", "Dusk");
      if (!document.body.innerText.includes("A sea without gates"))
        throw Error("Ending missing");
      click("Keep exploring");
      key("Escape");
      click("Save & exit");
      document.querySelector("#buttons button").click();
      tick();
      let saved = JSON.parse(localStorage.trail1);
      if (
        saved.step !== 6 ||
        saved.seen.length !== 6 ||
        !saved.lens ||
        !saved.waterSeal ||
        !objective.innerText.includes("Manuscript complete")
      )
        throw Error("Resume failure");
      console.log("PASS journey, six scenes, ending, resume");
    });
  } finally {
    await browser.close();
  }
})();
