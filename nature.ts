import { N, xx, zz, clamp } from "./catalog";
import type { World, Tile } from "./sim";
import { breakRoad } from "./routes";

// Cut a channel towards existing water. Uphill excavation costs more, and
// foundations keep a one-cell buffer. Results are stored as normal map edits.
export function channel(w: World, map: Tile[], start: number) {
  if (map[start].y <= 0) return [];
  const previous = new Int32Array(map.length).fill(-1);
  const cost = new Float64Array(map.length).fill(Infinity);
  const buffer = new Set<number>();
  for (const b of w.houses)
    for (let x = -1; x <= 1; x++)
      for (let z = -1; z <= 1; z++) buffer.add(b.i + x + z * N);
  cost[start] = 0;
  let options = [start];
  while (options.length) {
    let best = 0;
    for (let j = 1; j < options.length; j++)
      if (cost[options[j]] < cost[options[best]]) best = j;
    const i = options.splice(best, 1)[0];
    if (map[i].y <= 0) {
      const channel: number[] = [];
      for (let t = previous[i]; t !== -1; t = previous[t]) channel.push(t);
      return channel;
    }
    for (const j of [i + 1, i - 1, i + N, i - N]) {
      if (!map[j] || Math.abs(xx(i) - xx(j)) > 1 || buffer.has(j)) continue;
      const value =
        cost[i] +
        1 +
        Math.max(0, map[j].y - map[i].y) * 6 +
        Math.max(0, map[j].y) * 0.35;
      if (value >= cost[j]) continue;
      if (cost[j] === Infinity) options.push(j);
      previous[j] = i;
      cost[j] = value;
    }
  }
  return [];
}
export function irrigate(w: World, map: Tile[], bed: number[]) {
  for (const i of bed) {
    breakRoad(w, i);
    Object.assign(map[i], {
      y: -0.62,
      kind: "河川",
      trees: 0,
      animals: 0,
      wet: 1,
      fert: 0,
    });
    w.edits[i] = map[i];
    for (const j of [i - 1, i + 1, i - N, i + N]) {
      if (!map[j] || map[j].y <= 0 || Math.abs(xx(i) - xx(j)) > 1) continue;
      map[j].wet = clamp(map[j].wet + 0.25);
      map[j].fert = clamp(map[j].fert + 0.2);
      w.edits[j] = map[j];
    }
  }
}
export function ecology(w: World, map: Tile[]) {
  const dry = w.weather === "干ばつ";
  for (let i = 0; i < map.length; i++) {
    const m = map[i];
    if (m.y <= 0 || (!m.animals && (!m.trees || m.trees === 1))) continue;
    if (m.trees > 0 && m.trees < 1)
      m.trees = clamp(m.trees + (dry ? 0.025 : 0.06 + 0.12 * m.wet));
    if (m.animals > 0) {
      const capacity = Math.floor((dry ? 0.6 : 1) * (m.trees * 5 + m.fert * 3));
      if (m.animals > capacity) m.animals--;
      else if (m.animals < capacity) m.animals++;
    }
    w.edits[i] = m;
  }
}
