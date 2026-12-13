import { expect, it } from "vitest";
import * as T from "three";
import { create, idx, terrain, act, N } from "./sim";
import {
  advanceHazards,
  evacuationTarget,
  trigger,
  validateHazards,
} from "./hazards";
import { hazardView } from "./hazardView";

it("延焼は林に沿い、雨か防火帯で止まる", () => {
  const w = create(),
    map = terrain(w.seed),
    i = idx(-6, 5);
  for (const j of [i, i + 1, i + 2, i + 3])
    Object.assign(map[j], { y: 1, wet: 0.4, trees: 1, animals: 4 });
  w.routes.tiles[i + 2] = 1;
  trigger(w, 0, "山火事", map, i);
  advanceHazards(w, map);
  expect(w.hazards[0].front).toContain(i + 1);
  expect(map[i + 1].animals).toBe(1);
  expect(map[i + 1].trees).toBeLessThan(0.1);
  advanceHazards(w, map);
  expect(map[i + 2].trees).toBe(1);
  trigger(w, 0, "山火事", map, i);
  w.weather = "雨";
  advanceHazards(w, map);
  expect(w.hazards).toHaveLength(0);
});
it("洪水は低地に伝わり、高台を越えない", () => {
  const w = create(),
    map = terrain(w.seed),
    i = idx(0, 0);
  for (const j of [i - 1, i - N, i + N]) map[j].y = 2.5;
  Object.assign(map[i], { kind: "河川", y: -0.5 });
  Object.assign(map[i + 1], { kind: "平原", y: 0.7, wet: 0.25 });
  trigger(w, 0, "洪水", map, i);
  advanceHazards(w, map);
  expect(w.hazards[0].front).toEqual([i + 1]);
  expect(map[i + 1].wet).toBeGreaterThan(0.25);
});
it("噴火で溶岩は低い斜面に流れる", () => {
  const w = create(),
    map = terrain(w.seed),
    i = idx(0, 0);
  for (const j of [i - 1, i - N, i + N]) map[j].y = 7;
  map[i].y = 6;
  map[i + 1].y = 4;
  trigger(w, 0, "火山噴火", map, i);
  advanceHazards(w, map);
  expect(w.hazards[0].front).toEqual([i + 1]);
});
it("震源を選ぶと、被災した側の文明が避難し、離れた街は無傷", () => {
  const w = create(),
    map = terrain(w.seed),
    i = idx(14, -6);
  act(w, map, 0, 12, i);
  expect(w.civs[0].panic).toBe(0);
  expect(w.civs[0].stock[0]).toBe(120);
  expect(w.civs[1].stock[0]).toBeLessThan(120);
  const refuge = evacuationTarget(w, map, 1);
  expect(map[refuge].y).toBeGreaterThan(0);
  expect(refuge).not.toBe(i);
  expect(evacuationTarget(w, map, 0)).toBe(-1);
  const hp = w.houses.find((b) => b.i === i)!.hp;
  for (let k = 0; k < 10; k++) advanceHazards(w, map);
  expect(w.hazards).toHaveLength(0);
  expect(w.houses.find((b) => b.i === i)!.hp).toBe(hp);
  expect(w.events.at(-1)?.[1]).toContain("被害集計");
});
it("災害中の保存復元で伝播順と損害は一致、範囲外の座標は拒否", () => {
  const w = create(),
    map = terrain(w.seed);
  trigger(w, 0, "洪水", map);
  advanceHazards(w, map);
  expect(w.hazards.length).toBeGreaterThan(0);
  const restored = JSON.parse(JSON.stringify(w)),
    restoredMap = Object.assign(terrain(w.seed), restored.edits);
  validateHazards(restored);
  for (let k = 0; k < 4; k++) {
    advanceHazards(w, map);
    advanceHazards(restored, restoredMap);
  }
  expect(w).toEqual(restored);
  trigger(w, 1, "隕石", map);
  w.hazards[0].front.push(N * N);
  expect(() => validateHazards(w)).toThrow();
});
it("各災害の3D描画は有限な行列のインスタンスを使い、収束時に非表示", () => {
  const w = create(),
    map = terrain(w.seed),
    scene = new T.Scene(),
    draw = hazardView(scene);
  for (const name of [
    "火山噴火",
    "洪水",
    "山火事",
    "雷",
    "戦乱",
    "地震",
    "隕石",
  ]) {
    trigger(w, 0, name, map, idx(-10, 3));
    draw(w, map, 1600);
    expect(scene.children.some((o) => o.visible)).toBe(true);
    for (const o of scene.children) {
      const m = o as T.InstancedMesh;
      expect(
        m.instanceMatrix.array.slice(0, m.count * 16).every(Number.isFinite),
      ).toBe(true);
    }
    w.hazards = [];
    draw(w, map, 1700);
    expect(scene.children.some((o) => o.visible)).toBe(false);
  }
});
