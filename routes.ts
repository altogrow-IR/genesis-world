// The flow fields are disposable. Only goals, physical road cells, and cargo are saved.
import { N, goods, idx, xx, zz } from "./catalog";
import { log, type Person, type Tile, type World } from "./sim";
import { researchEffects } from "./research";

export type Walk = { goal: number; c: number };
export type Shipment = {
  id: number;
  from: number;
  to: number;
  good: number;
  qty: number;
  paid: number;
  route: number[];
  at: number;
  delayed: number;
};
export type RouteState = {
  version: number;
  tiles: Record<number, 1 | 2>;
  cargo: Shipment[];
  serial: number;
  delivered: number;
  requests: number;
};
export function newRoutes(): RouteState {
  return {
    version: 0,
    tiles: {},
    cargo: [],
    serial: 0,
    delivered: 0,
    requests: 0,
  };
}

const cells = N * N;
const inBounds = (i: number) => Number.isInteger(i) && i >= 0 && i < cells;
const land = (m: Tile) => m.y > 0 && m.y <= 3.5;
const bridgeSite = (m: Tile) =>
  m.y <= 0 && (m.kind === "河川" || m.kind === "湖");

export function roadHeight(w: World, map: Tile[], i: number) {
  const kind = w.routes.tiles[i];
  const y = map[i]?.y ?? 0;
  return kind === 2 ? 0.48 : Math.max(0, y) + (kind === 1 ? 0.13 : 0);
}

type Network = {
  version: number;
  fields: Map<number, Int16Array>;
  weights: Partial<Record<Mode, Uint8Array>>;
  tick: number;
  speed: number[];
};
const caches = new WeakMap<World, Network>();
function network(w: World) {
  let v = caches.get(w);
  if (!v || v.version !== w.routes.version) {
    v = {
      version: w.routes.version,
      fields: new Map(),
      weights: {},
      tick: -1,
      speed: [],
    };
    caches.set(w, v);
  }
  return v;
}
function mobility(w: World, c: number) {
  const cache = network(w);
  if (cache.tick !== w.t) {
    cache.speed = w.civs.map((a) => researchEffects(a).mobility);
    cache.tick = w.t;
  }
  return cache.speed[c];
}
export function invalidateRoutes(w: World) {
  w.routes.version++;
  caches.delete(w);
}
export function breakRoad(w: World, i: number) {
  if (!w.routes.tiles[i]) return;
  delete w.routes.tiles[i];
  invalidateRoutes(w);
}

type Mode = "walk" | "freight" | "construction";
// Reverse Dijkstra, with integer costs. Buckets + fixed neighbour order ensure
// that ties yield the same path when the cache is rebuilt after loading.
function field(w: World, map: Tile[], goal: number, mode: Mode) {
  const cache = network(w);
  const key = goal + (mode === "walk" ? 0 : cells);
  const saved = cache.fields.get(key);
  if (mode !== "construction" && saved) return saved;
  const next = new Int16Array(cells).fill(-1);
  if (!inBounds(goal)) return next;
  let weight = cache.weights[mode];
  if (!weight) {
    weight = new Uint8Array(cells);
    for (let i = 0; i < cells; i++) {
      const m = map[i],
        road = w.routes.tiles[i];
      if (road === 2 ? bridgeSite(m) : road === 1 && land(m)) weight[i] = 1;
      else if (mode !== "freight" && land(m))
        weight[i] = m.kind === "湿地" ? 7 : m.kind === "森林" ? 4 : 3;
      else if (mode === "construction" && bridgeSite(m)) weight[i] = 12;
    }
    if (mode !== "construction") cache.weights[mode] = weight;
  }
  const costs = weight;
  if (mode === "construction") {
    for (const b of w.houses)
      if (b.i !== goal && !w.routes.tiles[b.i]) weight[b.i] = 0;
  }
  if (weight[goal]) {
    const dist = new Int32Array(cells).fill(0x7fffffff);
    const buckets: number[][] = Array.from({ length: 32 }, () => []);
    buckets[0].push(goal);
    dist[goal] = 0;
    next[goal] = goal;
    let pending = 1;
    const add = (j: number, i: number, d: number) => {
      if (!costs[j]) return;
      const slope = Math.abs(Math.max(0, map[i].y) - Math.max(0, map[j].y));
      const cost = d + costs[i] + Math.floor(slope * 3);
      if (cost >= dist[j]) return;
      dist[j] = cost;
      next[j] = i;
      buckets[cost & 31].push(j);
      pending++;
    };
    for (let d = 0; pending; d++) {
      const bucket = buckets[d & 31];
      while (bucket.length) {
        const i = bucket.pop()!;
        pending--;
        if (dist[i] !== d) continue;
        if (i % N) add(i - 1, i, d);
        if (i % N !== N - 1) add(i + 1, i, d);
        if (i >= N) add(i - N, i, d);
        if (i < cells - N) add(i + N, i, d);
      }
    }
  }
  if (mode !== "construction") {
    if (cache.fields.size >= 640)
      cache.fields.delete(cache.fields.keys().next().value!);
    cache.fields.set(key, next);
  }
  return next;
}

function route(w: World, map: Tile[], start: number, goal: number, mode: Mode) {
  w.paths++;
  w.routes.requests++;
  const next = field(w, map, goal, mode);
  if (!inBounds(start) || next[start] < 0) return [];
  const plan = [start];
  while (start !== goal) {
    start = next[start];
    plan.push(start);
  }
  return plan;
}

function entrance(map: Tile[], i: number) {
  return i + N < cells && land(map[i + N]) ? i + N : i;
}
function capital(w: World, map: Tile[], c: number) {
  const a = w.civs[c];
  return entrance(map, idx(a.x, a.z));
}
export function moveResident(
  w: World,
  map: Tile[],
  p: Person,
  destIndex: number,
) {
  if (p.dead) return;
  let i = idx(p.x, p.z);
  if (!inBounds(i)) return;
  if (p.walk && p.walk.c !== p.c) delete p.walk;
  if (!p.walk && inBounds(destIndex)) {
    const target = w.civs[p.c].panic ? destIndex : entrance(map, destIndex);
    if (i === target) return;
    p.walk = { goal: target, c: p.c };
    w.paths++;
  }
  if (!p.walk) return;
  const goal = p.walk.goal;
  const next = field(w, map, goal, "walk");
  if (next[i] < 0) {
    // Leave a broken crossing for an adjacent reachable bank if possible.
    const escape = [i - N, i + 1, i + N, i - 1].find(
      (j) => next[j] >= 0 && Math.abs(xx(i) - xx(j)) <= 1,
    );
    if (escape === undefined || land(map[i])) {
      delete p.walk;
      return;
    }
    i = escape;
  } else {
    // Distribute fractional speed across ticks using only saved information.
    const speed = mobility(w, p.c) * 2;
    const phase = w.t + p.id;
    const budget = Math.floor((phase + 1) * speed) - Math.floor(phase * speed);
    for (let spent = 0; i !== goal;) {
      const step = next[i];
      const cost = w.routes.tiles[step] ? 1 : 2;
      if (spent + cost > budget) break;
      spent += cost;
      i = step;
    }
  }
  p.x = xx(i) + ((p.id % 5) - 2) * 0.09;
  p.z = zz(i) + ((Math.floor(p.id / 5) % 3) - 1) * 0.07;
  if (i === goal) delete p.walk;
}

// Connect a civic entrance to a specified point or to a neighbouring capital.
// All costs are checked before any deduction, including shared projects.
function construct(w: World, map: Tile[], owners: number[], goal: number) {
  if (!inBounds(goal) || !land(map[goal]))
    return "海や高山を避けて陸地を指定してください";
  const start = capital(w, map, owners[0]);
  const span = route(w, map, start, goal, "construction");
  if (!span.length) return "開通できる経路がありません";
  const fresh = span.filter((i) => !w.routes.tiles[i]);
  if (!fresh.length) return "すでに開通しています";
  const bridges = fresh.filter((i) => bridgeSite(map[i])).length;
  const wood = (fresh.length + bridges * 3) / owners.length;
  const stone = (fresh.length + bridges) / owners.length;
  if (
    owners.some((c) => w.civs[c].stock[1] < wood || w.civs[c].stock[2] < stone)
  )
    return "必要資材　木材 " + wood + " ・ 石材 " + stone;
  for (const c of owners) {
    w.civs[c].stock[1] -= wood;
    w.civs[c].stock[2] -= stone;
  }
  for (const i of fresh) w.routes.tiles[i] = bridgeSite(map[i]) ? 2 : 1;
  invalidateRoutes(w);
  log(
    w,
    owners.map((c) => w.civs[c].name).join("・") +
      "の街道が開通（道路" +
      (fresh.length - bridges) +
      "、橋" +
      bridges +
      "区画）",
  );
  return "";
}

export function pave(
  w: World,
  map: Tile[],
  c: number,
  targetIndex: number,
): string {
  if (!w.civs[c]?.pop) return "住民がいません";
  if (!inBounds(targetIndex)) return "指定範囲外です";
  const goal = w.houses.some((b) => b.i === targetIndex)
    ? entrance(map, targetIndex)
    : targetIndex;
  return construct(w, map, [c], goal);
}
export function dispatch(
  w: World,
  map: Tile[],
  from: number,
  to: number,
  good: number,
  qty: number,
  unitPrice: number,
) {
  const a = w.civs[from],
    b = w.civs[to];
  if (
    !a?.pop ||
    !b?.pop ||
    from === to ||
    !goods[good] ||
    w.war ||
    !Number.isFinite(qty) ||
    qty <= 0 ||
    !Number.isFinite(unitPrice) ||
    unitPrice <= 0 ||
    b.bank <= 0 ||
    a.stock[good] <= 0
  )
    return 0;
  const start = capital(w, map, from),
    goal = capital(w, map, to);
  let path = route(w, map, start, goal, "freight");
  if (!path.length) {
    if (construct(w, map, [from, to], goal)) return 0;
    path = route(w, map, start, goal, "freight");
    if (!path.length) return 0;
  }
  const amount = Math.min(qty, a.stock[good], b.bank / unitPrice);
  if (amount <= 0) return 0;
  const paid = Math.min(b.bank, amount * unitPrice);
  a.stock[good] -= amount;
  b.bank -= paid;
  a.bank += paid;
  w.routes.cargo.push({
    id: ++w.routes.serial,
    from,
    to,
    good,
    qty: amount,
    paid,
    route: path,
    at: 0,
    delayed: 0,
  });
  return amount;
}
function deliver(w: World, s: Shipment) {
  const a = w.civs[s.from],
    b = w.civs[s.to];
  b.stock[s.good] += s.qty;
  a.trade += s.qty;
  b.trade += s.qty;
  w.routes.delivered++;
  if (w.routes.delivered === 1)
    log(w, a.name + "から" + b.name + "へ初の交易便が到着");
}
export function advanceRoutes(w: World, map: Tile[]) {
  if (!w.routes.cargo.length) return;
  w.routes.cargo = w.routes.cargo.filter((s) => {
    const rate = 4 * mobility(w, s.from);
    const speed = Math.floor((w.t + 1) * rate) - Math.floor(w.t * rate);
    for (let k = 0; k < speed && s.at < s.route.length - 1; k++) {
      if (
        !w.routes.tiles[s.route[s.at]] ||
        !w.routes.tiles[s.route[s.at + 1]] ||
        s.delayed
      ) {
        const goal = capital(w, map, s.to);
        const detour = route(w, map, s.route[s.at], goal, "freight");
        if (!detour.length) {
          if (!s.delayed)
            log(w, w.civs[s.to].name + "への街道が寸断、輸送を一時停止");
          s.delayed++;
          if (s.delayed % 6 === 0 && !w.war) {
            construct(w, map, [s.from, s.to], goal);
            // A destroyed crossing may strand a load on a disconnected segment.
            // Retrace to the last connected waypoint, without paying twice.
            const next = field(w, map, goal, "freight");
            let j = s.at;
            while (j >= 0 && next[s.route[j]] < 0) j--;
            if (j >= 0) s.at = j;
            else {
              const path = route(
                w,
                map,
                capital(w, map, s.from),
                goal,
                "freight",
              );
              if (path.length) {
                s.at = 0;
                s.route = path;
              }
            }
          }
          return true;
        }
        s.route = detour;
        s.at = 0;
      }
      s.delayed = 0;
      s.at++;
    }
    if (s.at < s.route.length - 1) return true;
    deliver(w, s);
    return false;
  });
}
export function validateRoutes(w: World) {
  const r = w.routes;
  const valid = (test: unknown) => {
    if (!test) throw Error("交通網の整合性エラー");
  };
  const count = (i: number) => Number.isSafeInteger(i) && i >= 0;
  valid(
    r &&
      count(r.version) &&
      count(r.serial) &&
      count(r.delivered) &&
      count(r.requests) &&
      Array.isArray(r.cargo) &&
      r.serial === r.delivered + r.cargo.length,
  );
  for (const [i, k] of Object.entries(r.tiles))
    valid(String(+i) === i && inBounds(+i) && (k === 1 || k === 2));
  const ids = new Set<number>();
  for (const s of r.cargo) {
    valid(count(s.id) && s.id > 0 && s.id <= r.serial && !ids.has(s.id));
    ids.add(s.id);
    valid(
      Number.isInteger(s.from) &&
        Number.isInteger(s.to) &&
        s.from !== s.to &&
        w.civs[s.from] &&
        w.civs[s.to],
    );
    valid(
      Number.isInteger(s.good) &&
        goods[s.good] &&
        Number.isFinite(s.qty) &&
        s.qty > 0 &&
        Number.isFinite(s.paid) &&
        s.paid >= 0,
    );
    valid(
      count(s.delayed) &&
        count(s.at) &&
        Array.isArray(s.route) &&
        s.at < s.route.length &&
        s.route.length <= cells,
    );
    s.route.forEach((i, j) =>
      valid(
        inBounds(i) &&
          (!j ||
            Math.abs(xx(i) - xx(s.route[j - 1])) +
              Math.abs(zz(i) - zz(s.route[j - 1])) ===
              1),
      ),
    );
  }
  for (const p of w.people)
    if (p.walk)
      valid(
        inBounds(p.walk.goal) && Number.isInteger(p.walk.c) && w.civs[p.walk.c],
      );
}
