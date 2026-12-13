import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { preview } from "vite";
import assert from "node:assert/strict";
const save = execFileSync(
  process.execPath,
  ["--import", "tsx", "run.ts", "系譜", "170", "20", "2", "1", "0", "--save"],
  { maxBuffer: 8 * 1024 * 1024 },
);
const w = JSON.parse(save.toString().split("\n")[1]);
const p = w.people.find(
  (x) =>
    x.c === 0 &&
    !x.dead &&
    x.age < 52 &&
    x.mate >= 0 &&
    x.parents.length &&
    x.parents.every((j) => w.people[j].parents.length === 2) &&
    x.kids.length >= 2 &&
    x.kids.length <= 4,
);
assert.ok(p);
const server = await preview({ preview: { port: 4173, strictPort: true } });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1220, height: 860 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.setDefaultTimeout(60000);
  await page.addInitScript(() => {
    localStorage.graphics = "1";
  });
  await page.goto("http://localhost:4173");
  await page.waitForSelector("#map canvas");
  await page.locator("[title=設定]").click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "family.sav",
      mimeType: "application/octet-stream",
      buffer: save,
    });
  await page.waitForSelector("aside", { state: "hidden" });
  await page.locator("[title=停止]").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "evidence/future.png" });
  console.log(
    "170年経過時の保存から復元",
    w.civs.map((a) => a.level),
    "技術",
    w.houses.length,
    "棟",
  );
  await page.getByRole("button", { name: "住民", exact: true }).click();
  await page.locator("[aria-label=住民を検索]").fill(p.name + " " + p.id);
  await page.locator(".item").first().click();
  await page.getByText("家系図", { exact: true }).click();
  await page.mouse.move(380, 500);
  await page.waitForTimeout(500);
  assert.equal(await page.locator(".generation").count(), 4);
  assert.ok((await page.locator(".generation path").count()) >= 8);
  await page.screenshot({ path: "evidence/family.png" });
  await page.locator(".generation").nth(1).locator("button").first().click();
  await page
    .locator(".lineage-head strong")
    .filter({ hasText: "#" + p.parents[0] })
    .waitFor();
  console.log("家系図4世代　本人から親への移動", p.id, p.parents[0], "OK");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
