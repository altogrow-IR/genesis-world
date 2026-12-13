import { N, idx, live, log, xx, zz, type Tile, type World } from "./sim";
import { breakRoad } from "./routes";

// Max propagation steps and the damage incurred at the source. Propagation,
// unlike the visual effects, is a pure function of the saved state.
const profiles = {
  地震: { steps: 5, damage: 69 },
  隕石: { steps: 4, damage: 97 },
  雷: { steps: 3, damage: 64 },
  山火事: { steps: 7, damage: 58 },
  洪水: { steps: 9, damage: 45 },
  火山噴火: { steps: 12, damage: 91 },
  戦乱: { steps: 2, damage: 46 },
};
type HazardName = keyof typeof profiles;
export type Hazard = {
  name: HazardName;
  i: number;
  c: number;
  age: number;
  cells: number[];
  front: number[];
  affected: number[];
  damaged: number;
  lost: number;
};
const limit = 16;
const dist = (i: number, j: number) => Math.hypot(xx(i) - xx(j), zz(i) - zz(j));
const isCell = (i: number) => Number.isInteger(i) && i >= 0 && i < N * N;
function neighbors(i: number) {
  const result: number[] = [];
  if (i >= N) result.push(i - N);
  if (i % N > 0) result.push(i - 1);
  if (i % N < N - 1) result.push(i + 1);
  if (i + N < N * N) result.push(i + N);
  return result;
}
function source(w: World, map: Tile[], c: number, name: HazardName) {
  const a = w.civs[c];
  let best = idx(a.x, a.z),
    value = Infinity;
  if (name !== "山火事" && name !== "洪水" && name !== "火山噴火") return best;
  for (let i = 0; i < map.length; i++) {
    const m = map[i];
    if (name === "洪水" && m.kind !== "河川" && m.kind !== "湖") continue;
    if (name === "山火事" && m.trees < 0.35) continue;
    if (name === "火山噴火" && m.kind !== "火山") continue;
    const score =
      Math.hypot(xx(i) - a.x, zz(i) - a.z) +
      (name === "山火事" ? m.wet * 4 : name === "火山噴火" ? -m.y * 5 : 0);
    if (score < value) {
      best = i;
      value = score;
    }
  }
  return best;
}
function spread(w: World, h: Hazard, map: Tile[]) {
  const visited = new Set(h.cells),
    front: number[] = [];
  const fire = h.name === "山火事" || h.name === "雷";
  if (fire && (w.weather === "雨" || w.weather === "雪")) return front;
  const crest =
    Math.max(1.22, map[h.i].y + 0.16) + (w.weather === "雨" ? 0.4 : 0);
  for (const i of h.front) {
    const options = neighbors(i).filter((j) => !visited.has(j));
    if (h.name === "火山噴火") options.sort((a, b) => map[a].y - map[b].y);
    let branches = 0;
    for (const j of options) {
      const m = map[j];
      if (h.name === "洪水") {
        if (m.y > crest || m.kind === "海洋") continue;
      } else if (h.name === "火山噴火") {
        if (m.y <= 0 || m.y >= map[i].y || branches >= 2) continue;
      } else if (fire) {
        if (
          m.y <= 0 ||
          w.routes.tiles[j] ||
          (m.wet > 0.94 && w.weather !== "干ばつ")
        )
          continue;
        if (m.trees < 0.15 && !w.houses.some((b) => b.i === j)) continue;
      } else if (m.y < 0 && h.name !== "地震") continue;
      visited.add(j);
      front.push(j);
      branches++;
      if (visited.size >= 220) return front;
    }
  }
  return front;
}
function impact(w: World, h: Hazard, map?: Tile[]) {
  const reached = new Set(h.front);
  const damage = profiles[h.name].damage * Math.max(0.35, 1 - 0.085 * h.age);
  const evacuate = (c: number) => {
    if (h.affected.includes(c)) return;
    h.affected.push(c);
    const a = w.civs[c];
    a.panic = Math.max(a.panic, 3);
    if (a.pop) log(w, a.name + "で" + h.name + "のため避難開始");
  };
  for (const b of w.houses) {
    if (!reached.has(b.i)) continue;
    evacuate(b.c);
    b.hp = Math.max(1, b.hp - damage / (1 + 0.15 * (b.lv - 1)));
    h.damaged++;
    // Food is kept in granaries and distributed at the town centre.
    if (b.k === 3 || b.k === 4 || b.k === 1) {
      const a = w.civs[b.c];
      const loss = a.stock[0] * damage * (b.k === 1 ? 0.0008 : 0.0035);
      a.stock[0] -= loss;
      h.lost += loss;
    }
  }
  for (const p of live(w)) {
    if (p.dead || !reached.has(idx(p.x, p.z))) continue;
    evacuate(p.c);
    p.hp = Math.max(1, p.hp - damage * 0.26);
  }
  if (!map) return;
  for (const i of h.front) {
    const m = map[i];
    if (damage >= 60 && w.routes.tiles[i]) breakRoad(w, i);
    if (m.y <= 0) continue;
    if (h.name === "洪水") {
      m.wet = Math.min(1, m.wet + 0.18);
      m.fert = Math.min(1, m.fert + 0.04);
    } else if (
      h.name === "山火事" ||
      h.name === "火山噴火" ||
      h.name === "隕石" ||
      h.name === "雷"
    ) {
      m.trees = m.trees > 0 ? 0.015 : 0;
      m.fert *= h.name === "火山噴火" ? 0.75 : 0.91;
      m.animals = Math.floor(m.animals * 0.25);
    } else continue;
    w.edits[i] = m;
  }
}
function closeEvent(w: World, h: Hazard) {
  log(
    w,
    h.name +
      "の被害集計　" +
      h.cells.length +
      "区画・建物" +
      h.damaged +
      "棟・食料損失" +
      h.lost.toFixed(1),
  );
}
export function trigger(
  w: World,
  c: number,
  name: string,
  map?: Tile[],
  i?: number,
) {
  if (!Object.hasOwn(profiles, name) || !w.civs[c])
    throw Error("不明な災害または文明");
  const kind = name as HazardName;
  const a = w.civs[c];
  const origin = i ?? (map ? source(w, map, c, kind) : idx(a.x, a.z));
  if (!isCell(origin)) throw Error("災害の発生地点が範囲外です");
  const h: Hazard = {
    name: kind,
    c,
    i: origin,
    age: 0,
    cells: [origin],
    front: [origin],
    affected: [],
    damaged: 0,
    lost: 0,
  };
  if (w.hazards.length >= limit) closeEvent(w, w.hazards.shift()!);
  w.hazards.push(h);
  log(w, "地点 (" + xx(origin) + ", " + zz(origin) + ") で" + kind + "が発生");
  impact(w, h, map);
}
export function advanceHazards(w: World, map: Tile[]) {
  if (!w.hazards.length) return;
  w.hazards = w.hazards.filter((h) => {
    h.age++;
    if (h.age > profiles[h.name].steps || h.cells.length >= 220) {
      closeEvent(w, h);
      return false;
    }
    h.front = spread(w, h, map);
    if (!h.front.length) {
      closeEvent(w, h);
      return false;
    }
    h.cells.push(...h.front);
    impact(w, h, map);
    return true;
  });
}
export function evacuationTarget(w: World, map: Tile[], c: number) {
  const a = w.civs[c];
  if (!a?.panic) return -1;
  const dangers = w.hazards.filter((h) => h.affected.includes(c));
  let target = idx(a.x, a.z),
    score = -Infinity;
  // Prefer a high, dry refuge near the city, outside the advancing fronts.
  for (let dx = -7; dx <= 7; dx++)
    for (let dz = -7; dz <= 7; dz++) {
      const r = Math.hypot(dx, dz);
      if (r > 7 || r < 2) continue;
      const i = idx(a.x + dx, a.z + dz);
      if (map[i].y < 0.5 || map[i].y > 2.4 || w.houses.some((b) => b.i === i))
        continue;
      let distance = 9;
      for (const h of dangers) {
        for (const j of h.cells) distance = Math.min(distance, dist(i, j));
      }
      const value = distance - r * 0.2 + map[i].y * 0.7;
      if (value > score) {
        score = value;
        target = i;
      }
    }
  return target;
}
export function validateHazards(w: World) {
  if (!Array.isArray(w.hazards) || w.hazards.length > limit)
    throw Error("災害記録が不正です");
  for (const h of w.hazards) {
    if (
      !Object.hasOwn(profiles, h.name) ||
      !w.civs[h.c] ||
      !Number.isInteger(h.age) ||
      h.age < 0 ||
      h.age > profiles[h.name].steps ||
      !Array.isArray(h.cells) ||
      h.i !== h.cells[0] ||
      h.cells.length > 220 ||
      !h.cells.every(isCell) ||
      new Set(h.cells).size !== h.cells.length ||
      !Array.isArray(h.front) ||
      !h.front.length ||
      !h.front.every((i) => h.cells.includes(i)) ||
      h.front.length > h.cells.length ||
      !Array.isArray(h.affected) ||
      !h.affected.every((c) => w.civs[c]) ||
      !Number.isFinite(h.lost) ||
      h.lost < 0 ||
      !Number.isInteger(h.damaged) ||
      h.damaged < 0
    )
      throw Error("災害の地点または被害記録が不正です");
  }
}
