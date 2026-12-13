import { expect, it } from "vitest";
import { create, type World } from "./sim";
import {
  govern,
  policy,
  territoryOwner,
  wealthTax,
  scienceBonus,
  relationEffect,
  validatePolitics,
} from "./politics";

function advance(w: World, seasons = 1) {
  for (let t = 0; t < seasons; t++) {
    w.t += 6;
    govern(w);
  }
}
function allied() {
  const w = create("federate");
  w.relation = 95;
  w.civs.forEach((a) => {
    a.trade = 40;
    a.level = 7;
  });
  return w;
}
it("領土は最寄りの存続中の首都に帰属", () => {
  const w = create();
  w.civs.forEach((a) => (a.radius = 22));
  expect(territoryOwner(w, 0, 0)).toBe(0);
  expect(territoryOwner(w, 4, 0)).toBe(1);
  expect(territoryOwner(w, 45, 0)).toBe(-1);
  w.civs[0].pop = 0;
  expect(territoryOwner(w, 0, 0)).toBe(1);
});
it("技術と政体に応じた季節課税・外交・学問の補正", () => {
  const w = create();
  expect(policy(w, 0, 3)).toBeTruthy();
  w.civs[0].level = 12;
  const base = relationEffect(w),
    science = scienceBonus(w, 0);
  expect(policy(w, 0, 2)).toBe("");
  expect(wealthTax(w, 0)).toBe(0.21);
  expect(relationEffect(w)).toBeGreaterThan(base);
  expect(policy(w, 0, 3)).toBe("");
  expect(scienceBonus(w, 0) - science).toBeCloseTo(0.12);
  w.civs[0].famine = true;
  advance(w, 16);
  expect(w.civs[0].society.government).toBe(3);
  policy(w, 0, 4);
  advance(w);
  expect(w.civs[0].society.government).toBe(1);
  expect(wealthTax(w, 0)).toBe(0.25);
  validatePolitics(w);
});
it("交易と学校が文化の重みに影響", () => {
  const w = create(),
    a = w.civs[0],
    base = a.society.culture;
  w.houses.push({ ...w.houses[0], i: w.houses[0].i + 5, k: 10, lv: 5 });
  for (let s = 0; s < 40; s++) {
    a.trade += 80;
    advance(w);
  }
  expect(a.society.culture[2]).toBeGreaterThan(base[2]);
  expect(a.society.culture[1]).toBeGreaterThan(base[1]);
  validatePolitics(w);
});
it("使節の贈与と再派遣制限", () => {
  const w = create();
  const [a, b] = w.civs,
    money = a.bank + b.bank,
    relation = w.relation;
  const gift = b.bank;
  expect(policy(w, 0, 5)).toBe("");
  expect(b.bank).toBe(gift + 8);
  expect(w.relation).toBe(relation + 9);
  expect(policy(w, 0, 5)).toBeTruthy();
  advance(w, 4);
  expect(policy(w, 0, 5)).toBe("");
  expect(a.bank + b.bank).toBe(money);
});
it("協議中断・自動連邦化・財政移転・解散", () => {
  const w = allied(),
    [a, b] = w.civs;
  b.level = 8;
  a.bank += 100;
  b.bank -= 100;
  advance(w, 15);
  expect(w.union.active).toBe(false);
  w.war = true;
  advance(w);
  expect(w.union.talks).toBe(0);
  w.war = false;
  const before = a.bank + b.bank,
    diff = a.bank - b.bank;
  advance(w, 16);
  expect(w.union.active).toBe(true);
  expect(w.relation).toBe(100);
  expect(a.bank + b.bank).toBe(before);
  expect(a.bank - b.bank).toBeCloseTo(diff * 0.75);
  expect(scienceBonus(w, 0)).toBeGreaterThan(1.15);
  expect(wealthTax(w, 0)).toBe(0.23);
  expect(wealthTax(w, 1)).toBe(0.23);
  validatePolitics(w);
  b.pop = 0;
  advance(w);
  expect(w.union.active).toBe(false);
});
it("独立維持と明示的な統合、破損時の拒否", () => {
  const w = allied();
  expect(policy(w, 0, 6)).toBeTruthy();
  policy(w, 0, 7);
  advance(w, 32);
  expect(w.union.active).toBe(false);
  expect(policy(w, 0, 6)).toBe("");
  expect(w.union.active).toBe(true);
  validatePolitics(w);
  w.union.transfer = Infinity;
  expect(() => validatePolitics(w)).toThrow();
  w.union.transfer = 0;
  w.civs[0].society.culture[0] = 120;
  expect(() => validatePolitics(w)).toThrow();
});
