import { create, step, terrain } from "./sim";
import { encode, decode } from "./save";
import { deepStrictEqual } from "node:assert";
const [
  seed = "Eden",
  years = "1000",
  n = "20",
  count = "2",
  harvest = "1",
  buildings = "0",
  output,
] = process.argv.slice(2);
const w = create(seed, false, +n, +count),
  map = terrain(seed);
w.harvest = +harvest;
for (let i = 0; w.houses.length < +buildings && i < map.length; i++) {
  if (map[i].y < 0.7 || map[i].y > 2 || w.houses.some((h) => h.i === i))
    continue;
  w.houses.push({ i, k: 0, c: i % w.civs.length, lv: 1, hp: 100, left: 0 });
}
let elapsed = 0,
  peak = 0;
function report() {
  const before = performance.now(),
    data = encode(w);
  deepStrictEqual(w, decode(data));
  if (output === "--save") {
    if (w.t === +years * 24) process.stdout.write(data);
    return;
  }
  console.log(
    JSON.stringify({
      seed,
      years: w.t / 24,
      pop: w.civs.map((a) => a.pop),
      houses: w.houses.length,
      tech: w.civs.map((a) => a.level),
      bank: w.civs.map((a) => Math.round(a.bank)),
      trade: w.civs[0].trade | 0,
      exchanges: w.exchanges,
      federal: w.union.active,
      routes: w.routes.delivered,
      bridges: Object.values(w.routes.tiles).filter((x) => x === 2).length,
      paths: w.paths,
      cashTotal: +(
        w.people.reduce((s, p) => s + p.cash, 0) +
        w.civs.reduce((s, a) => s + a.bank, 0)
      ).toFixed(6),
      radius: w.civs[0].radius,
      events: w.count,
      deaths: w.stats[0],
      migrants: w.stats[1],
      births: w.stats[2],
      food: w.civs.map((a) => a.stock[0] | 0),
      money: w.issued,
      ms: +elapsed.toFixed(2),
      msPerTick: +(elapsed / (w.t || 1)).toFixed(4),
      saveBytes: Buffer.byteLength(data),
      roundtripMs: +(performance.now() - before).toFixed(1),
      heapMB: Math.round(process.memoryUsage().heapUsed / 1048576),
      peakSampleMB: peak,
    }),
  );
}
report();
for (let i = 1; i <= +years * 24; i++) {
  const start = performance.now();
  step(w, map);
  elapsed += performance.now() - start;
  if (i % 24 === 0)
    peak = Math.max(peak, Math.round(process.memoryUsage().heapUsed / 1048576));
  if (i % 2400 === 0 || i === +years * 24) report();
}
