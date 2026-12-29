const { chromium } = require("playwright");
(async () => {
  let browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    let page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.setDefaultTimeout(50000);
    let err = [];
    page.on("pageerror", (e) => err.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") err.push(m.text());
    });
    await page.goto(require("url").pathToFileURL("preview/index.html").href);
    await page.getByText("New Game").click();
    await page.waitForTimeout(900);
    console.log(
      "lock",
      await page.evaluate(() => !!document.pointerLockElement),
    );
    await page.mouse.move(590, 220);
    await page.keyboard.down("d");
    await page.waitForTimeout(600);
    await page.keyboard.up("d");
    await page.keyboard.press("Space");
    await page.waitForTimeout(210);
    await page.screenshot({ path: "jump.jpg" });
    await page.keyboard.down("Control");
    await page.waitForTimeout(1200);
    await page.screenshot({ path: "crouch.jpg" });
    await page.keyboard.up("Control");
    await page.keyboard.down("q");
    await page.mouse.move(690, 320);
    await page.screenshot({ path: "wheel.jpg" });
    await page.keyboard.up("q");
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(350);
    console.log(await page.locator("#kit").innerText());
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    console.log(
      "pause",
      await page.locator("#veil").isVisible(),
      "lock released",
      await page.evaluate(() => !document.pointerLockElement),
    );
    await page.getByText("Resume", { exact: true }).click();
    await page.keyboard.press("Tab");
    await page.waitForTimeout(300);
    console.log("bag", await page.locator("article h2").textContent());
    await page.keyboard.press("Escape");
    console.log(
      await page.evaluate(async () => {
        const g = document.querySelector("canvas").getContext("webgl2"),
          r = g.getExtension("WEBGL_debug_renderer_info");
        let t = performance.now(),
          n = 0;
        while (performance.now() - t < 4000) {
          await new Promise(requestAnimationFrame);
          n++;
        }
        return [
          g.getParameter(r.UNMASKED_RENDERER_WEBGL),
          (n * 1000) / (performance.now() - t),
          g.drawingBufferWidth,
          g.drawingBufferHeight,
        ];
      }),
    );
    console.log("errors", err.slice(0, 2));
    if (err.length) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
