import { newScience } from "./research";
import { it, expect } from "vitest";
import {
  create,
  step,
  terrain,
  act,
  disaster,
  idx,
  build,
  live,
  type World,
} from "./sim";
import { encode, decode } from "./save";
function go(w: World, t: number) {
  const m = Object.assign(terrain(w.seed), w.edits);
  for (let i = 0; i < t; i++) step(w, m);
  return w;
}
function report(w: World) {
  const p = live(w),
    a = w.civs[0];
  return {
    pop: p.length,
    hp: p.length ? p.reduce((s, j) => s + j.hp, 0) / p.length : 0,
    price: a.price,
    food: a.stock[0],
    deaths: w.stats[0],
    migration: w.stats[1],
    farmers: p.filter((j) => j.job === 0).length,
    trade: a.trade,
    income: a.chart.at(-1)?.[4],
    tech: a.level,
    count: w.count,
    homes: w.houses.length,
    radius: a.radius,
    relation: w.relation,
    exchanges: w.exchanges,
  };
}
it("A 自然発展", { timeout: 30000 }, () => {
  const w = go(create("Eden", false, 20, 1), 2400);
  console.log(report(w));
  expect(w.civs[0].level).toBeGreaterThan(0);
  expect(w.houses.length).toBeGreaterThan(9);
  expect(w.count).toBeGreaterThan(1);
  encode(w);
});
it("B 食料危機", () => {
  const w = create(),
    control = go(create(), 48);
  w.harvest = 0;
  w.civs[1].stock[0] = 1000;
  go(w, 48);
  console.log(report(control), report(w));
  expect(w.civs[0].price).toBeGreaterThan(control.civs[0].price);
  expect(w.stats[0] + w.stats[1]).toBeGreaterThan(0);
});
it("C 技術による増産", () => {
  const w = create(),
    base = create();
  w.civs[0].level = 20;
  w.civs[0].science = newScience(20);
  go(w, 12);
  go(base, 12);
  console.log(report(base), report(w));
  expect(w.civs[0].stock[0]).toBeGreaterThan(base.civs[0].stock[0]);
});
it("D 被災・避難・復旧", () => {
  const w = create();
  disaster(w, 0, "地震");
  const hp = w.houses[0].hp;
  expect(w.civs[0].stock[0]).toBeLessThan(120);
  go(w, 1);
  expect(w.people[0].action).toBe("避難");
  go(w, 240);
  console.log("耐久", hp, w.houses[0].hp);
  expect(w.houses[0].hp).toBeGreaterThan(hp);
});
it("E 交易・外交・拡張", { timeout: 30000 }, () => {
  const w = go(create(), 2400);
  console.log(report(w));
  expect(w.exchanges).toBeGreaterThan(0);
  expect(w.civs[0].trade).toBeGreaterThan(0);
  expect(w.civs[0].radius).toBeGreaterThan(8);
  encode(w);
});
it("G 同じ操作で再現", () => {
  function sim() {
    const w = go(create(), 24);
    act(w, terrain(w.seed), 0, 9, idx(0, 0));
    return encode(go(w, 150));
  }
  expect(sim() === sim()).toBe(true);
});
it("H 保存再開・破損", () => {
  const s = encode(go(create(), 100));
  expect(() => decode(s + "a")).toThrow();
  expect(encode(go(decode(s), 500)) === encode(go(create(), 600))).toBe(true);
});
it("重複建築と神力の制限", () => {
  const w = create("Eden", true),
    m = terrain(w.seed);
  expect(build(w, m, 0, 0, w.houses[0].i)).toBeTruthy();
  for (let i = 0; i < 10; i++) act(w, m, 0, 9, 100);
  expect(act(w, m, 0, 9, 100)).toBeTruthy();
});
it("B2 局地的な欠乏と移住", () => {
  const w = create("haven", false, 100, 2);
  w.civs[0].stock[0] = 0;
  w.harvest = 0;
  go(w, 4);
  console.log("移住", w.stats[1]);
  expect(w.stats[1]).toBeGreaterThan(0);
  encode(w);
});
it("建築発注と資材の引き落とし", () => {
  const w = create(),
    m = terrain(w.seed),
    a = w.civs[0],
    wood = a.stock[1];
  expect(build(w, m, 0, 0, idx(a.x + 6, a.z))).toBe("");
  expect(a.stock[1]).toBe(wood - 6);
  go(w, 120);
  expect(w.houses[18].left).toBe(0);
  encode(w);
});
it("セーブ検査で不正な参照・残高・位置を拒否", () => {
  for (const breakWorld of [
    (w: World) => w.people[0].parents.push(50),
    (w: World) => w.civs[0].bank++,
    (w: World) => (w.civs[0].stock[0] = -1),
    (w: World) => w.houses.push(w.houses[0]),
    (w: World) => (w.people[0].hp = NaN),
  ]) {
    const w = create();
    breakWorld(w);
    expect(() => encode(w)).toThrow();
  }
});
