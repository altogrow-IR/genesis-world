import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  create,
  step,
  terrain,
  act,
  idx,
  challenge,
  daylight,
  temperature,
  live,
} from "./sim";
import { decode, encode, validate } from "./save";
import {
  marketStep,
  sellHarvest,
  tradeOffer,
  workPay,
  jobSlots,
} from "./economy";
import { newScience } from "./research";
import { channel } from "./nature";

it("前版の保存データを読み込み、新しい世界と同じ形式で再開できる", () => {
  const data = readFileSync("fixtures/legacy.sav", "utf8");
  const w = decode(data);
  const old = JSON.parse(data.split("\n")[1]);
  expect(w.v).toBe(2);
  expect(w.t).toBe(old.t);
  expect(w.civs.map((a) => a.stock)).toEqual(
    old.civs.map((a: { stock: number[] }) => a.stock),
  );
  expect(w.people.length).toBe(old.people.length);
  const m = Object.assign(terrain(w.seed), w.edits);
  for (let i = 0; i < 24; i++) step(w, m);
  expect(w.people.some((p) => p.contract)).toBe(true);
  expect(decode(encode(w))).toEqual(w);
});
it("公共調達・給与で国庫から住民へ移転し、契約がなければ支給しない", () => {
  const w = create(),
    p = w.people[0],
    a = w.civs[0];
  expect(workPay(w, p)).toBe(0);
  w.t = 1;
  marketStep(
    w,
    0,
    live(w).filter((p) => p.c === 0),
    w.houses.filter((b) => b.c === 0),
  );
  const worker = w.people.find((p) => p.contract)!;
  const start = worker.cash,
    bank = a.bank,
    stock = a.stock[1];
  const pay = workPay(w, worker);
  const proceeds = sellHarvest(w, worker, 1, 4);
  expect(pay).toBeGreaterThan(0);
  expect(proceeds).toBeGreaterThan(0);
  expect(a.bank).toBeCloseTo(bank - pay - proceeds);
  expect(worker.cash).toBeCloseTo(start + pay + proceeds);
  expect(a.stock[1]).toBe(stock + 4);
  validate(w);
});
it("全品目の在庫差が相場に反映され、交易に仕向地が付く", () => {
  const w = create();
  w.t = 1;
  for (const c of [0, 1]) {
    w.civs[c].stock.fill(c ? 0 : 1000);
    marketStep(
      w,
      c,
      live(w).filter((p) => p.c === c),
      w.houses.filter((b) => b.c === c),
    );
  }
  const [a, b] = w.civs;
  expect(a.market.prices.every((x, i) => x < b.market.prices[i])).toBe(true);
  expect(tradeOffer(w)).toMatchObject({ from: 0, to: 1 });
});
it("雇用定員が守られ、職場の水増し登録は拒否される", () => {
  const w = create("large", false, 220),
    m = terrain(w.seed);
  step(w, m);
  for (const b of w.houses)
    expect(w.civs[b.c].market.hires[b.i] ?? 0).toBeLessThanOrEqual(jobSlots(b));
  const [key] = Object.keys(w.civs[0].market.hires);
  w.civs[0].market.hires[+key]++;
  expect(() => validate(w)).toThrow();
});
it("灌漑は既存水面まで連続し、建物の基礎を削らない", () => {
  const w = create(),
    map = terrain(w.seed),
    i = idx(-15, 3),
    course = channel(w, map, i);
  expect(course.length).toBeGreaterThan(1);
  expect(act(w, map, 0, 4, i)).toBe("");
  expect(course.every((j) => map[j].kind === "河川" && map[j].y < 0)).toBe(
    true,
  );
  expect(w.houses.every((b) => map[b.i].y > 0)).toBe(true);
  expect(decode(encode(w)).edits).toEqual(w.edits);
});
it("1季の中でも日照と気温が変化し、農場の成長は豊穣で促進される", () => {
  const w = create(),
    m = terrain(w.seed),
    farm = w.houses.find((b) => b.k === 1)!;
  const sun = daylight(w),
    temp = temperature(w, m[farm.i]);
  w.t = 4;
  expect(daylight(w)).toBeLessThan(sun);
  expect(temperature(w, m[farm.i])).toBeLessThan(temp);
  act(w, m, 0, 6, farm.i);
  expect(farm.crop).toBe(1);
});
it("チャレンジには人口以外の条件があり、旧データの条件も維持", () => {
  const w = create("test", true, 150);
  w.civs.forEach((a) => {
    a.level = 28;
    a.science = newScience(28);
  });
  w.relation = 80;
  expect(challenge(w).every((g) => g.ok)).toBe(false);
  w.goal = "legacy";
  expect(challenge(w).every((g) => g.ok)).toBe(true);
  w.goal = "prosperity";
  for (let c = 0; c < 2; c++) w.houses.find((b) => b.c === c)!.lv = 2;
  expect(challenge(w).every((g) => g.ok)).toBe(true);
});

it("複数人で修復したとき、完成後に余分な木材を消費しない", () => {
  const w = create("workshop", false, 200, 1),
    m = terrain(w.seed);
  const a = w.civs[0];
  a.stock[1] = 9000;
  w.houses[0].hp = 99;
  for (const p of w.people) {
    p.hunger = 0;
    p.trait = 0;
    p.tired = 0;
  }
  step(w, m);
  expect(w.people.filter((p) => p.job === 3).length).toBeGreaterThan(1);
  expect(w.houses[0].hp).toBe(100);
  expect(a.stock[1]).toBe(8999);
  expect(w.people.filter((p) => p.action === "建築")).toHaveLength(1);
});

it(
  "100年チャレンジを正規の増築と資源費用で完走できる",
  { timeout: 30000 },
  async () => {
    const { upgrade } = await import("./sim");
    const w = create("Eden", true),
      m = terrain(w.seed);
    expect(upgrade(w, 0)).toContain("技術");
    let improved = 0;
    while (w.t < 2400) {
      for (const [c, a] of w.civs.entries()) {
        const j = w.houses.findIndex((b) => b.k === 4 && b.c === c);
        if (
          w.houses[j].lv === 1 &&
          a.level >= 4 &&
          a.stock[1] >= 20 &&
          w.houses[j].hp > 20
        ) {
          const wood = a.stock[1];
          expect(upgrade(w, j)).toBe("増築しました");
          expect(a.stock[1]).toBe(wood - 20);
          improved++;
        }
      }
      step(w, m);
    }
    console.log(w.result, w.events.at(-1)?.[1]);
    expect(improved).toBe(2);
    expect(w.result).toBe("挑戦成功！");
    expect(decode(encode(w)).result).toBe(w.result);
  },
);
