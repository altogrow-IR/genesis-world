import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { measure } from "./measure.mjs";
const mass = execFileSync(
  process.execPath,
  ["--import", "tsx", "run.ts", "mass", "0", "1000", "2", "1", "500", "--save"],
  { maxBuffer: 4 * 1024 * 1024 },
);
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(readFileSync("GENESIS-WORLD.html"));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.waitForSelector("#map canvas");
  await page.locator('[title="保存"]').click();
  await page.getByText("保存しました").waitFor();
  await page.locator('[title="100倍速"]').click();
  await page.waitForFunction(
    () => !document.querySelector(".date b").textContent.startsWith("1 "),
  );
  console.log(
    "single HTML over HTTP WebGL, IndexedDB, Worker OK",
    await page.locator(".date b").innerText(),
    errors,
  );
  await page.locator('[title="停止"]').click();
  await page.locator('[title="設定"]').click();
  await page.locator("input[type=file]").setInputFiles({
    name: "mass.sav",
    mimeType: "application/octet-stream",
    buffer: mass,
  });
  await page.waitForSelector("aside", { state: "hidden" });
  await page.waitForFunction(() => localStorage.active === "mass");
  await page.waitForTimeout(4500);
  const result = await measure(page);
  console.log("初期1000人・500棟 960x600 x1", result);
  assert.ok(result.frames > 0);
  await page.locator('[title="停止"]').click();
  await page.screenshot({ path: "evidence/mass.png" });
  await page.locator('[title="設定"]').click();
  await page.getByText("開発者モード OFF").click();
  const info = await page.locator("pre").innerText();
  console.log(info);
  assert.match(info, /住民 1\d{3} 棟数 5\d{2}/);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
