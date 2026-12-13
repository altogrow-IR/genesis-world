// This browser context is disposable. Backup recovery is tested only on its own IndexedDB.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
const bytes = readFileSync("GENESIS-WORLD.html");
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(bytes);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1040, height: 780 },
  hasTouch: true,
});
page.setDefaultTimeout(45000);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(String(e));
  console.log(String(e));
});
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const text = (s) => page.getByText(s, { exact: true }).first();
const button = (s) =>
  page.getByRole("button", { name: s, exact: true }).first();
const click = async (s) => button(s).click();
const shot = async (name) => {
  await page.mouse.move(400, 70);
  await page.waitForTimeout(450);
  await page.screenshot({ path: "evidence/" + name + ".png" });
};
const close = () => page.locator("[title=閉じる]").click();
try {
  await page.addInitScript(() => {
    localStorage.graphics = "2";
  });
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.waitForSelector("#map canvas");
  await page.locator("[title=停止]").click();
  await click("建築");
  await click("街道と橋");
  await page.getByText(/から道を敷く/).click();
  await page.touchscreen.tap(360, 500);
  await page.getByText("街道が開通しました", { exact: true }).waitFor();
  console.log("街道をタッチで建設 OK");
  await click("研究");
  await page.locator(".rs-era button").last().click();
  await page.locator(".rs-topics button").last().click();
  await shot("research");
  await click("優先する");
  await page.getByText("研究方針を変更しました").waitFor();
  await close();
  await click("文明");
  await click("政治と外交");
  await shot("politics");
  await page.locator(".politics-envoy").click();
  await page.getByText("政策を決定しました").waitFor();
  console.log("研究・使節 OK");
  await close();
  await click("経済");
  await click("市場と雇用");
  await shot("market");
  await click("雇用");
  await page.locator(".gw-job").first().waitFor();
  await click("取引");
  await close();
  await click("神の力");
  await click("隕石");
  await page.touchscreen.tap(385, 435);
  await page.getByText("実行しました").waitFor();
  await shot("meteor");
  await page.locator("[title=設定]").click();
  await page.locator('input[aria-label="music"]').fill("36");
  await click("再生中");
  await click("消音中");
  await page.locator("input[type=file]").setInputFiles("fixtures/legacy.sav");
  await page.waitForSelector("aside", { state: "hidden" });
  await page.locator("[title=停止]").click();
  await page.locator("[title=保存]").click();
  await text("保存しました").waitFor();
  await page.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const q = indexedDB.open("genesis");
      q.onsuccess = () => {
        const db = q.result,
          tx = db.transaction("worlds", "readwrite");
        const store = tx.objectStore("worlds"),
          get = store.get("春の島");
        get.onsuccess = () => {
          if (!get.result?.backup) {
            reject(Error("予備世代なし"));
            return;
          }
          store.put({ ...get.result, data: "corrupt" }, "春の島");
        };
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  });
  await page.reload();
  await page.getByText("予備のセーブから復旧しました").waitFor();
  await page.locator("[title=設定]").click();
  await page.getByText(/ワールド.*春の島/).waitFor();
  assert.equal(
    await page.locator('input[aria-label="music"]').inputValue(),
    "36",
  );
  console.log(
    "HTML単体版　市場・雇用・隕石・音量保持・v1移行・IndexedDB予備復旧 OK",
  );
  await close();
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.locator("[title=停止]").click();
  await page.getByRole("button", { name: "研究", exact: true }).tap();
  assert.ok(
    await page
      .locator("aside")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await shot("tablet");
  console.log("タブレット幅 タップと研究画面 OK");
  await close();
  // Finish a pinch with the second finger held still. It must not be a tap.
  await click("神の力");
  await click("資源の追加");
  const distance = () =>
    page
      .locator(".tag")
      .evaluateAll((els) =>
        Math.abs(parseFloat(els[0].style.left) - parseFloat(els[1].style.left)),
      );
  const before = await distance();
  const session = await page.context().newCDPSession(page);
  const touch = (type, x) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x
        ? [
            { x, y: 460, id: 1 },
            { x: 452, y: 460, id: 2 },
          ]
        : [],
    });
  await touch("touchStart", 316);
  await touch("touchMove", 290);
  await touch("touchMove", 250);
  await touch("touchEnd");
  await page.waitForTimeout(1000);
  const after = await distance();
  assert.ok(after > before * 1.1);
  assert.match(await page.locator(".notice").innerText(), /資源の追加/);
  console.log(
    "ピンチ拡大",
    +(after / before).toFixed(2),
    "倍　地図ツール誤発動なし",
  );
  assert.deepEqual(errors, []);
} catch (e) {
  await shot("feature-debug").catch(() => {});
  console.error(errors);
  throw e;
} finally {
  await browser.close();
  server.close();
}
