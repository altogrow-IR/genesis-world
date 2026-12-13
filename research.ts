import { log, tech, type Civ, type World } from "./sim";
import { scienceBonus } from "./politics";

// IDs match the save-stable ordering of the forty technologies in sim.ts.
// Dependencies are strictly backward so the ordering is also topological.
export const prerequisites: readonly (readonly number[])[] = [
  [],
  [],
  [0],
  [1],
  [0, 2],
  [4],
  [5],
  [4],
  [2],
  [2, 4],
  [3, 4],
  [1, 2],
  [10],
  [10],
  [9, 11],
  [11],
  [6, 9],
  [12],
  [9, 13],
  [5, 10],
  [15, 16],
  [20],
  [21],
  [13, 20],
  [15, 19],
  [19, 24],
  [17, 23],
  [21, 23],
  [18, 21],
  [24, 25],
  [23, 24],
  [26, 30],
  [23, 30],
  [27, 31],
  [29, 31],
  [23, 32],
  [31],
  [31, 33],
  [28, 35],
  [36, 37, 38],
];
// Household, field, well, warehouse and meeting hall are available from the start.
export const buildingTech = [
  -1, -1, -1, -1, -1, 7, 4, 2, 2, 18, 10, 8, 11, 12, 10, 11, 15, 15, 15, 16, 25,
  19, 17, 14, 11, 23, 27, 24, 17, 26, 30, 35,
];
export type Science = {
  known: boolean[];
  points: number[];
  goal: number;
  active: number;
  shared: number;
};
export function newScience(level = 0): Science {
  return {
    known: prerequisites.map((_, id) => id < level),
    points: prerequisites.map(() => 0),
    goal: -1,
    active: level < prerequisites.length ? level : -1,
    shared: 0,
  };
}
export const hasTech = (a: Civ, id: number) => a.science.known[id] === true;
export function canBuild(a: Civ, k: number) {
  const id = buildingTech[k];
  return id === -1 || hasTech(a, id);
}
export function requirement(k: number) {
  return tech[buildingTech[k]] || "";
}
export function researchEffects(a: Civ) {
  const has = (id: number) => Number(hasTech(a, id));
  return {
    growth:
      1 +
      has(5) * 0.04 +
      has(6) * 0.06 +
      has(7) * 0.04 +
      has(16) * 0.025 +
      has(34) * 0.05,
    production:
      1 +
      has(2) * 0.015 +
      has(11) * 0.015 +
      has(15) * 0.02 +
      has(20) * 0.025 +
      has(21) * 0.025 +
      has(27) * 0.025 +
      has(33) * 0.025 +
      has(35) * 0.025,
    learning:
      has(10) + has(12) + has(17) + has(26) + has(31) + has(36) + has(37),
    healing: has(19) + has(25) + 2 * has(29),
    mobility:
      1 +
      has(9) * 0.1 +
      has(18) * 0.05 +
      has(22) * 0.25 +
      has(28) * 0.1 +
      has(38) * 0.1,
  };
}

const costs = [18, 32, 68, 105, 155, 225, 333, 480];
export function scienceCost(id: number) {
  const age = Math.floor(id / 5);
  return {
    points: costs[age],
    stone: 1 + Math.floor(age / 2),
    wood: age,
    minimum: Math.max(0, 5 * age - 2),
  };
}
export function eligible(a: Civ, id: number) {
  return (
    !hasTech(a, id) &&
    a.level >= scienceCost(id).minimum &&
    prerequisites[id].every((p) => hasTech(a, p))
  );
}
function dependency(a: Civ, id: number): number {
  if (hasTech(a, id)) return -1;
  if (eligible(a, id)) return id;
  for (const parent of prerequisites[id]) {
    const first = dependency(a, parent);
    if (first >= 0) return first;
  }
  return -1;
}
// A civilization finishes each topic before reprioritizing. Deliberate
// intervention is the one exception, and banks unfinished progress by topic.
function choose(a: Civ, c: number) {
  const s = a.science;
  if (s.goal >= 0) {
    const towardGoal = dependency(a, s.goal);
    if (towardGoal >= 0) return towardGoal;
  }
  let next = -1,
    best = -Infinity;
  for (let i = 0; i < prerequisites.length; i++) {
    if (!eligible(a, i)) continue;
    const food = [0, 4, 5, 6, 7, 16, 34].includes(i);
    const urgent =
      (food && a.stock[0] < 8 * a.pop) ||
      (a.stock[1] < 25 && i === 2) ||
      (a.stock[15] < 1 && i === 19);
    const score =
      (urgent ? 20 : 0) +
      (s.points[i] / scienceCost(i).points) * 10 -
      Math.floor(i / 5) * 4 +
      ((i * 7 + c * 3) % 5);
    if (score > best) {
      next = i;
      best = score;
    }
  }
  return next;
}
function selectTopic(a: Civ, c: number) {
  const s = a.science;
  s.active = choose(a, c);
  a.rp = s.points[s.active] ?? 0;
}
export function focusTech(w: World, c: number, id: number) {
  const a = w.civs[c];
  if (!a?.pop) return "住民がいません";
  if (!Number.isInteger(id) || id < -1 || id >= prerequisites.length)
    return "技術を選択してください";
  if (hasTech(a, id)) return "すでに発見済みです";
  a.science.goal = id;
  selectTopic(a, c);
  return "";
}
function addProgress(a: Civ, amount: number) {
  const s = a.science,
    id = s.active;
  if (id < 0) return;
  s.points[id] = Math.min(scienceCost(id).points, s.points[id] + amount);
  a.rp = s.points[id];
}
export function exchangeResearch(w: World) {
  if (w.civs.length !== 2 || w.war) return;
  w.civs.forEach((a, i) => {
    const other = w.civs[1 - i],
      s = a.science;
    if (!a.pop || !other.pop || s.active < 0) return;
    const before = a.rp;
    // Receiving a discovery from a partner accelerates local adaptation.
    // Peers can still collaborate independently of which one is ahead.
    addProgress(a, hasTech(other, s.active) ? 1.6 : 0.35);
    s.shared += a.rp - before;
  });
}
export function research(
  w: World,
  c: number,
  scholars: number,
  school: number,
) {
  const a = w.civs[c];
  if (a.level >= prerequisites.length) return;
  const s = a.science;
  if (s.active < 0) selectTopic(a, c);
  const id = s.active;
  if (a.pop < 4 || a.stock[0] <= a.pop || id < 0) return;
  const cost = scienceCost(id);
  if (a.rp < cost.points) {
    const book = school > 0 && a.stock[19] >= 1 && w.t % 6 === 0;
    if (book) a.stock[19]--;
    const rate =
      0.2 +
      Math.sqrt(scholars) * 0.26 +
      Math.sqrt(school) * 0.35 +
      Math.min(0.2, a.pop / 450);
    addProgress(a, (rate + (book ? 0.8 : 0)) * scienceBonus(w, c));
  }
  if (a.rp < cost.points || a.stock[2] < cost.stone || a.stock[1] < cost.wood)
    return;
  a.stock[2] -= cost.stone;
  a.stock[1] -= cost.wood;
  s.known[id] = true;
  a.level++;
  a.radius = Math.min(26, 8 + a.level * 0.5 + a.pop * 0.05);
  log(w, a.name + "が「" + tech[id] + "」を発見");
  if (s.goal === id) s.goal = -1;
  selectTopic(a, c);
}
export function validateScience(a: Civ) {
  const s = a.science,
    n = prerequisites.length;
  const validId = (id: number) => Number.isInteger(id) && id >= -1 && id < n;
  if (
    !s ||
    !Array.isArray(s.known) ||
    !Array.isArray(s.points) ||
    s.known.length !== n ||
    s.points.length !== n ||
    s.known.some(
      (value, i) =>
        typeof value !== "boolean" ||
        (value && prerequisites[i].some((parent) => !hasTech(a, parent))),
    ) ||
    s.known.filter(Boolean).length !== a.level ||
    s.points.some(
      (x, i) => !Number.isFinite(x) || x < 0 || x > scienceCost(i).points,
    ) ||
    !validId(s.goal) ||
    !validId(s.active) ||
    hasTech(a, s.goal) ||
    (s.active < 0 ? a.level !== n : !eligible(a, s.active)) ||
    !Number.isFinite(s.shared) ||
    s.shared < 0 ||
    a.rp !== (s.points[s.active] ?? 0)
  )
    throw Error("研究データの整合性エラー");
}
