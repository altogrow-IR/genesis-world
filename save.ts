import { newMarket, validateMarket } from "./economy";
import { newRoutes, validateRoutes } from "./routes";
import { newScience, scienceCost, validateScience } from "./research";
import { newSociety, newUnion, validatePolitics } from "./politics";
import { validateHazards } from "./hazards";
const nonnegative = (x: number) => Number.isFinite(x) && x >= 0;
const index = (x: number) => Number.isSafeInteger(x) && x >= 0;
function migrate(w: World) {
  if (w.v !== 1) return w;
  w.v = 2;
  w.routes = newRoutes();
  w.hazards = [];
  w.goal = "legacy";
  w.union = newUnion();
  for (const [i, a] of w.civs.entries()) {
    a.market = newMarket();
    a.market.prices[0] = a.price;
    a.science = newScience(a.level);
    if (a.level < 40)
      a.rp = a.science.points[a.level] = Math.min(
        a.rp,
        scienceCost(a.level).points,
      );
    else a.rp = 0;
    a.society = newSociety(i);
    a.society.lastTrade = a.trade;
  }
  for (const p of w.people) {
    p.ties =
      p.friend >= 0 && p.friend !== p.id ? [{ id: p.friend, bond: 4 }] : [];
    p.care = 0;
    p.hunger = Math.max(0, p.hunger);
  }
  return w;
}
import { type World, goods, plans, N } from "./sim";
export function validate(w: World) {
  function check(b: unknown) {
    if (!b) throw Error("セーブの整合性エラー");
  }
  check(
    w.v === 2 &&
      w.seed.length > 0 &&
      w.seed.length <= 120 &&
      (w.goal === "legacy" || w.goal === "prosperity") &&
      index(w.rng) &&
      w.rng <= 4294967295 &&
      index(w.mana) &&
      w.mana <= 100 &&
      index(w.rain) &&
      typeof w.hard === "boolean" &&
      typeof w.result === "string" &&
      typeof w.war === "boolean" &&
      typeof w.weather === "string" &&
      nonnegative(w.relation) &&
      w.relation <= 100 &&
      index(w.exchanges) &&
      index(w.paths) &&
      nonnegative(w.harvest) &&
      Array.isArray(w.civs) &&
      Array.isArray(w.people) &&
      Array.isArray(w.houses) &&
      Array.isArray(w.stats) &&
      w.stats.length >= 3 &&
      w.stats.every(index) &&
      typeof w.seed === "string" &&
      w.civs.length >= 1 &&
      w.civs.length <= 2 &&
      Number.isInteger(w.t) &&
      w.t >= 0 &&
      Array.isArray(w.events),
  );
  check(
    w.events.length === w.count &&
      w.events.every(
        (e) =>
          Array.isArray(e) &&
          index(e[0]) &&
          e[0] <= w.t &&
          typeof e[1] === "string",
      ),
  );
  for (const [key, t] of Object.entries(w.edits))
    check(
      String(+key) === key &&
        index(+key) &&
        +key < N * N &&
        [t.y, t.temp, t.wet, t.fert, t.trees, t.ore, t.animals].every(
          Number.isFinite,
        ) &&
        typeof t.kind === "string",
    );
  let money = 0;
  w.civs.forEach((a, c) => {
    check(
      typeof a.name === "string" &&
        [a.price, a.trade, a.radius, a.income, a.bank, a.bless, a.panic].every(
          nonnegative,
        ) &&
        a.x === (c ? 14 : -10) &&
        a.z === (c ? -6 : 3) &&
        Array.isArray(a.chart) &&
        a.chart.length <= 80 &&
        a.chart.every(
          (r) => Array.isArray(r) && r.length === 5 && r.every(nonnegative),
        ) &&
        a.stock.length === goods.length &&
        a.stock.every((x) => Number.isFinite(x) && x >= 0) &&
        a.bank >= 0 &&
        a.pop === w.people.filter((p) => !p.dead && p.c === c).length,
    );
    validateScience(a);
    money += a.bank;
  });
  const spots = new Set();
  for (const b of w.houses) {
    check(
      index(b.k) &&
        index(b.i) &&
        index(b.c) &&
        nonnegative(b.hp) &&
        b.hp <= 100 &&
        index(b.lv) &&
        b.lv >= 1 &&
        index(b.left) &&
        (b.crop === undefined || (nonnegative(b.crop) && b.crop <= 1)) &&
        plans[b.k] &&
        w.civs[b.c] &&
        b.i >= 0 &&
        b.i < N * N &&
        !spots.has(b.i),
    );
    spots.add(b.i);
  }
  w.people.forEach((p, i) => {
    check(
      p.id === i &&
        index(p.c) &&
        index(p.dead) &&
        p.dead <= w.t &&
        index(p.job) &&
        p.job < 7 &&
        typeof p.name === "string" &&
        typeof p.action === "string" &&
        typeof p.reason === "string" &&
        [
          p.age,
          p.hp,
          p.skill,
          p.tired,
          p.hunger,
          p.cash,
          p.know,
          p.happy,
          p.care,
        ].every(Number.isFinite) &&
        Math.abs(p.x) < 48 &&
        Math.abs(p.z) < 48 &&
        Array.isArray(p.log) &&
        p.log.every((s) => typeof s === "string") &&
        Array.isArray(p.ties) &&
        p.ties.length <= 6 &&
        p.ties.every(
          (t) =>
            index(t.id) &&
            w.people[t.id] &&
            t.id !== i &&
            nonnegative(t.bond) &&
            t.bond <= 100,
        ) &&
        Array.isArray(p.parents) &&
        [0, 2].includes(p.parents.length) &&
        new Set(p.parents).size === p.parents.length &&
        new Set(p.kids).size === p.kids.length &&
        w.civs[p.c] &&
        p.cash >= 0 &&
        (p.mate === -1 ||
          (p.mate !== i &&
            w.people[p.mate].mate === i &&
            !p.parents.includes(p.mate) &&
            !p.parents.some((k) => w.people[p.mate].parents.includes(k)))) &&
        p.parents.every((k) => k < i && w.people[k].kids.includes(i)) &&
        p.kids.every((k) => w.people[k].parents.includes(i)) &&
        (p.friend === -1 || w.people[p.friend]),
    );
    money += p.cash;
  });
  check(Math.abs(money - w.issued) < 1e-5);
  validateRoutes(w);
  validateMarket(w);
  validatePolitics(w);
  validateHazards(w);
  return w;
}
function hash(s: string) {
  let h = 1;
  for (let i = 0; i < s.length; i++)
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}
export function encode(w: World) {
  const s = JSON.stringify(validate(w), (_, v) => {
    if (typeof v === "number" && !Number.isFinite(v)) throw Error("数値エラー");
    return v;
  });
  return hash(s) + "\n" + s;
}
export function decode(data: string) {
  if (typeof data !== "string" || !data.includes("\n"))
    throw Error("セーブが見つかりません");
  const s = data.slice(data.indexOf("\n") + 1);
  if (hash(s) !== Number(data.split("\n")[0])) throw Error("破損したデータ");
  try {
    const parsed = JSON.parse(s, (key, v) => {
      if (
        key === "__proto__" ||
        key === "constructor" ||
        key === "prototype" ||
        (typeof v === "number" && !Number.isFinite(v))
      )
        throw Error("不正なフィールド");
      return v;
    });
    return validate(migrate(parsed));
  } catch (e) {
    if (e instanceof TypeError || e instanceof SyntaxError)
      throw Error("セーブの形式が正しくありません");
    throw e;
  }
}
async function db() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("genesis", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("worlds");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function save(w: World) {
  const data = encode(w),
    d = await db();
  return new Promise<void>((resolve, reject) => {
    const t = d.transaction("worlds", "readwrite"),
      s = t.objectStore("worlds"),
      q = s.get(w.seed);
    q.onsuccess = () => {
      let backup = q.result?.backup;
      try {
        decode(q.result.data);
        backup = q.result.data;
      } catch {}
      s.put({ data, backup }, w.seed);
    };
    t.oncomplete = () => {
      d.close();
      resolve();
    };
    t.onabort = () => reject(t.error);
  });
}
export function read(): Promise<string[]>;
export function read(key: string, recovered?: () => void): Promise<World>;
export async function read(
  key?: string,
  recovered?: () => void,
): Promise<World | string[]> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const s = d.transaction("worlds").objectStore("worlds"),
      r = key ? s.get(key) : s.getAllKeys();
    r.onsuccess = () => {
      d.close();
      if (!key) return resolve(r.result);
      try {
        resolve(decode(r.result.data));
      } catch {
        try {
          const prior = decode(r.result.backup);
          recovered?.();
          resolve(prior);
        } catch (e) {
          reject(e);
        }
      }
    };
    r.onerror = () => reject(r.error);
  });
}
