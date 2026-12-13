import { measure } from "./measure.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { preview } from "vite";
const server = await preview({ preview: { port: 4173, strictPort: true } });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const click = (selector) =>
    page.locator(selector).first().click({ timeout: 45000 });
  const shot = (name) =>
    page.screenshot({ path: "evidence/" + name + ".png", timeout: 60000 });
  const close = () => click('[title="閉じる"]');
  const fps = () => measure(page);
  await page.goto("http://localhost:4173");
  await page.waitForSelector("#map canvas", { timeout: 45000 });
  await page.waitForTimeout(600);
  await shot("game");
  await page.waitForTimeout(3000);
  console.log("1440x900", await fps());
  await click('[title="停止"]');
  await click("nav button:nth-child(3)");
  await click(".item");
  await shot("citizen");
  await click('aside button:has-text("家系図")');
  await close();
  await click("nav button:first-child");
  await click('aside button:has-text("資源の追加")');
  await page.mouse.click(610, 440);
  await page.getByText("実行しました").waitFor();
  console.log("神の力 OK");
  await click('[title="保存"]');
  await page.getByText("保存しました").waitFor();
  const food = await page.locator(".resources button:nth-child(2)").innerText();
  await page.reload();
  await page.waitForFunction(
    () =>
      document.querySelector(".resources button:nth-child(2)")?.innerText !==
        undefined &&
      Number(
        document
          .querySelector(".resources button:nth-child(2)")
          .innerText.replace(/[^0-9]/g, ""),
      ) > 130,
  );
  await page.waitForSelector("#map canvas");
  await click('[title="停止"]');
  console.log(
    "保存と再開",
    food,
    await page.locator(".resources button:nth-child(2)").innerText(),
  );
  assert.ok(
    Number(
      (
        await page.locator(".resources button:nth-child(2)").innerText()
      ).replace(/\D/g, ""),
    ) > 130,
  );
  await click('[title="100倍速"]');
  await page.waitForTimeout(3700);
  await click('[title="停止"]');
  await page.waitForTimeout(400);
  console.log("100倍速後", await page.locator(".date b").innerText());
  await click("nav button:nth-child(6)");
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  await shot("economy");
  await close();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000);
  await shot("phone");
  await page.waitForTimeout(1500);
  assert.ok(
    await page
      .locator(".resources button")
      .evaluateAll((els) =>
        els.every((el) => el.scrollHeight <= el.clientHeight),
      ),
  );
  console.log("390x844 paused", await fps());
  await click('[title="1倍速"]');
  console.log("390x844 x1", await fps());
  await click('[title="設定"]');
  await click('aside button:has-text("ワールド作成")');
  await page.locator("input").fill("New Seed");
  await click('aside button:has-text("チャレンジ")');
  await click('aside button:has-text("創造する")');
  await page.getByText(/神力 100/).waitFor();
  console.log("challenge OK", errors);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
