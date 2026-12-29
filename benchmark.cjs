const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const page = await b.newPage({ viewport: { width: 1280, height: 720 } }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 450));
    });
    let t = Date.now();
    await page.goto(require("url").pathToFileURL("preview/index.html").href);
    await page.waitForSelector("#buttons button", { timeout: 60000 });
    console.log("Local menu ready (ms)", Date.now() - t);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: "menu-review.jpg" });
    await page
      .locator("#buttons")
      .getByText("New Game", { exact: true })
      .click();
    await page.waitForTimeout(900);
    let get = () =>
      page.evaluate(() => [
        coords.textContent,
        radar.toDataURL(),
        nav.textContent,
      ]);
    let before = await get();
    await page.keyboard.down("d");
    await page.waitForTimeout(720);
    await page.keyboard.up("d");
    let moved = await get();
    assert(before[0] !== moved[0] && before[1] !== moved[1]);
    await page.mouse.move(316, 275);
    await page.waitForTimeout(350);
    let turned = await get();
    assert(moved[1] !== turned[1]);
    await page.keyboard.press("m");
    await page.waitForTimeout(500);
    await page.locator("#atlas").click({ position: { x: 230, y: 150 } });
    await page.getByText("Return", { exact: true }).click();
    await page.waitForTimeout(420);
    assert(await page.evaluate(() => !!JSON.parse(localStorage.trail1).pin));
    console.log("PASS moving coordinates, minimap rotation and custom pin");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(450);
    await page.getByText("Save & exit", { exact: true }).click();
    await page
      .locator("#buttons")
      .getByText("New Game", { exact: true })
      .click();
    await page.getByText("Start over").click();
    for (let grade of ["Low", "Medium", "High", "Ultra"]) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      await page
        .locator("article")
        .getByText("Settings", { exact: true })
        .click();
      await page.locator("#q").selectOption({ label: grade });
      await page.getByText("Back", { exact: true }).click();
      await page.getByText("Resume", { exact: true }).click();
      await page.waitForTimeout(2100);
      console.log(
        grade,
        await page.evaluate(async () => {
          let c = document.querySelector("body > canvas"),
            g = c.getContext("webgl2"),
            n = 0,
            start = performance.now(),
            d = new Set();
          while (performance.now() - start < 4500) {
            await new Promise(requestAnimationFrame);
            d.add(c.width + "x" + c.height);
            n++;
          }
          return [
            Math.round((n * 1000) / (performance.now() - start)),
            [...d],
            meter.textContent,
            g.getParameter(
              g.getExtension("WEBGL_debug_renderer_info")
                .UNMASKED_RENDERER_WEBGL,
            ),
            hud.hidden,
            veil.hidden,
          ];
        }),
      );
      await page.screenshot({ path: grade + ".jpg" });
    }
    console.log("Console errors", errors.slice(0, 3));
    assert.equal(errors.length, 0);
  } finally {
    await b.close();
  }
})();
