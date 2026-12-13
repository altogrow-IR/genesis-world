import { expect, it } from "vitest";
import { create, tech, names, type World } from "./sim";
import {
  focusTech,
  hasTech,
  scienceCost,
  buildingTech,
  canBuild,
  exchangeResearch,
  newScience,
  prerequisites,
  research,
  researchEffects,
  validateScience,
} from "./research";

function advance(w: World, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    w.t++;
    research(w, 0, 3, 1);
  }
}

it("先行研究の枝を選ぶと途中経過を残して前提から着手する", () => {
  const w = create(),
    a = w.civs[0];
  advance(w, 4);
  const partial = a.rp;
  expect(partial).toBeGreaterThan(0);
  expect(focusTech(w, 0, 3)).toBe("");
  expect(a.science.active).toBe(1);
  advance(w, 38);
  expect(hasTech(a, 1)).toBe(true);
  expect(hasTech(a, 3)).toBe(true);
  expect(a.science.goal).toBe(-1);
  expect(a.science.points[0]).toBeGreaterThanOrEqual(partial);
  focusTech(w, 0, 0);
  expect(a.rp).toBeGreaterThanOrEqual(partial);
  expect(focusTech(w, 0, 1)).toBeTruthy();
  expect(focusTech(w, 0, 40)).toBeTruthy();
  validateScience(a);
});

it("材料が足りないと発見だけ保留し、消費は一度限り", () => {
  const w = create(),
    a = w.civs[0];
  a.stock[2] = 0;
  advance(w, 30);
  expect(a.level).toBe(0);
  expect(a.rp).toBe(scienceCost(0).points);
  a.stock[2] = 1;
  advance(w, 2);
  expect(a.level).toBe(1);
  expect(a.stock[2]).toBe(0);
  expect(a.science.known[0]).toBe(true);
  expect(w.events.filter(([, label]) => label.includes("採集"))).toHaveLength(
    1,
  );
});

it("建築条件は対応する技術の有無で決まり、研究はゲーム内の効率に反映", () => {
  const w = create(),
    a = w.civs[0];
  expect(canBuild(a, 7)).toBe(false);
  expect(canBuild(a, 5)).toBe(false);
  const before = researchEffects(a);
  focusTech(w, 0, 2);
  advance(w, 38);
  expect(canBuild(a, 7)).toBe(true);
  expect(canBuild(a, 5)).toBe(false);
  expect(researchEffects(a).production).toBeGreaterThan(before.production);
  expect(buildingTech.length).toBe(names.length);
});

it("技術交流は相手が先行する分野で加速し、戦争中は停止する", () => {
  const w = create(),
    [a, b] = w.civs;
  b.science = newScience(1);
  b.level = 1;
  exchangeResearch(w);
  expect(a.rp).toBeGreaterThan(b.rp);
  const shared = a.science.shared;
  expect(shared).toBeGreaterThan(0);
  w.war = true;
  exchangeResearch(w);
  expect(a.science.shared).toBe(shared);
});

it("最終技術までの到達性、進化の順序と破損検出", () => {
  const w = create(),
    a = w.civs[0];
  expect(prerequisites.length).toBe(tech.length);
  for (const [i, parents] of prerequisites.entries()) {
    expect(parents.every((p) => p >= 0 && p < i)).toBe(true);
  }
  a.stock[1] = 500;
  a.stock[2] = 500;
  focusTech(w, 0, 39);
  advance(w, 10000);
  expect(a.level).toBe(40);
  expect(a.science.known.every(Boolean)).toBe(true);
  expect(a.science.active).toBe(-1);
  expect(a.science.goal).toBe(-1);
  validateScience(a);
  a.science.known[0] = false;
  expect(() => validateScience(a)).toThrow();
});

it("旧版で発見済みの連続する技術をすべて復元", () => {
  const a = create().civs[0];
  for (let level = 0; level <= 40; level++) {
    a.level = level;
    a.science = newScience(level);
    validateScience(a);
  }
});
