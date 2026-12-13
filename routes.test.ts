import { expect, it } from "vitest";
import { create, terrain, idx, xx, zz, type World } from "./sim";
import {
  advanceRoutes,
  breakRoad,
  dispatch,
  invalidateRoutes,
  moveResident,
  pave,
  validateRoutes,
} from "./routes";

it("交易資金は出発時に決済し、積み荷は到着時だけ入庫する", () => {
  const w = create(),
    map = terrain(w.seed),
    [from, to] = w.civs;
  const bank = from.bank + to.bank,
    qty = from.stock[0] + to.stock[0],
    before = to.stock[0];
  expect(dispatch(w, map, 0, 1, 0, 10, 2)).toBe(10);
  expect(w.routes.cargo[0].paid).toBe(20);
  expect(from.bank + to.bank).toBeCloseTo(bank);
  expect(from.stock[0] + to.stock[0] + w.routes.cargo[0].qty).toBeCloseTo(qty);
  expect(to.stock[0]).toBe(before);
  expect(Object.values(w.routes.tiles)).toContain(2);
  advanceRoutes(w, map);
  expect(to.stock[0]).toBe(before);
  expect(w.routes.cargo[0].at).toBeGreaterThan(0);
  for (let n = 0; n < 25; n++) advanceRoutes(w, map);
  expect(to.stock[0]).toBe(before + 10);
  expect(w.routes.delivered).toBe(1);
  expect(from.trade).toBe(10);
  validateRoutes(w);
});
it("道路は必要資材がある場合にのみ敷設し、同じ区間の重複支出を防ぐ", () => {
  const w = create(),
    map = terrain(w.seed),
    a = w.civs[0],
    i = idx(a.x + 6, a.z + 1);
  a.stock[1] = 0;
  expect(pave(w, map, 0, i)).toContain("必要資材");
  expect(w.routes.tiles).toEqual({});
  expect(a.stock[2]).toBe(150);
  a.stock[1] = 150;
  expect(pave(w, map, 0, i)).toBe("");
  const stock = a.stock.slice();
  expect(stock[1]).toBeLessThan(150);
  expect(pave(w, map, 0, i)).toContain("すでに");
  expect(a.stock).toEqual(stock);
  expect(pave(w, map, 0, idx(-40, -40))).toContain("海");
});
it("街道を通る住民が長く進み、高山を避けて目的地に着く", () => {
  const w = create(),
    map = terrain(w.seed),
    p = w.people[0],
    start = idx(-10, 4),
    end = idx(-4, 3);
  p.x = xx(start);
  p.z = zz(start);
  moveResident(w, map, p, end);
  expect(idx(p.x, p.z)).toBe(start + 1);
  expect(pave(w, map, 0, end + 96)).toBe("");
  p.x = xx(start);
  p.z = zz(start);
  moveResident(w, map, p, -1);
  expect(idx(p.x, p.z)).toBe(start + 2);
  const obstacle = start + 3;
  map[obstacle].y = 7;
  breakRoad(w, obstacle);
  for (let j = 0; j < 20; j++) {
    moveResident(w, map, p, -1);
    expect(idx(p.x, p.z)).not.toBe(obstacle);
  }
  expect(idx(p.x, p.z)).toBe(end + 96);
});
it("橋の破損で交易が停止し、復旧を挟んでもセーブ時点から同じ結果になる", () => {
  const w = create(),
    map = terrain(w.seed);
  dispatch(w, map, 0, 1, 0, 9, 1);
  const shipment = w.routes.cargo[0];
  const broken = shipment.route.find((i) => w.routes.tiles[i] === 2)!;
  breakRoad(w, broken);
  for (let j = 0; j < 15 && !shipment.delayed; j++) advanceRoutes(w, map);
  expect(shipment.delayed).toBe(1);
  const restored: World = JSON.parse(JSON.stringify(w));
  for (let j = 0; j < 40; j++) {
    advanceRoutes(w, map);
    advanceRoutes(restored, map);
  }
  expect(w.routes.delivered).toBe(1);
  expect(restored).toEqual(w);
});
it("地形変化で水没した目的地への経路を破棄し、不連続な輸送記録を拒否する", () => {
  const w = create(),
    map = terrain(w.seed);
  const p = w.people[0],
    goal = idx(-4, 3);
  p.x = -10;
  p.z = 4;
  moveResident(w, map, p, goal);
  map[goal + 96].y = -1;
  invalidateRoutes(w);
  moveResident(w, map, p, -1);
  expect(p.walk).toBeUndefined();
  dispatch(w, map, 0, 1, 0, 8, 2);
  w.routes.cargo[0].route[1] = 0;
  expect(() => validateRoutes(w)).toThrow();
});

it("荷車の現在地が山になった場合も再輸送で一度だけ届ける", () => {
  const w = create(),
    m = terrain(w.seed),
    [a, b] = w.civs;
  const budget = a.bank + b.bank,
    before = b.stock[0];
  dispatch(w, m, 0, 1, 0, 11, 2);
  advanceRoutes(w, m);
  const cargo = w.routes.cargo[0],
    cell = cargo.route[cargo.at];
  breakRoad(w, cell);
  m[cell].y = 7;
  advanceRoutes(w, m);
  expect(cargo.delayed).toBe(1);
  for (let i = 0; i < 50; i++) advanceRoutes(w, m);
  expect(w.routes.cargo).toHaveLength(0);
  expect(w.routes.delivered).toBe(1);
  expect(b.stock[0]).toBe(before + 11);
  expect(a.bank + b.bank).toBeCloseTo(budget);
  expect(cargo.paid).toBe(22);
  validateRoutes(w);
});
