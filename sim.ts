import { channel, irrigate, ecology } from "./nature";
import {
  newMarket,
  type Contract,
  marketStep,
  workPay,
  staffed,
  finishJobs,
  tradeOffer,
  sellHarvest,
  recordMeal,
} from "./economy";
import {
  newScience,
  research,
  canBuild,
  researchEffects,
  exchangeResearch,
} from "./research";
import {
  newSociety,
  newUnion,
  type Union,
  govern,
  wealthTax,
  territoryOwner,
  relationEffect,
} from "./politics";
import {
  newRoutes,
  type RouteState,
  type Walk,
  moveResident,
  advanceRoutes,
  dispatch,
  breakRoad,
  invalidateRoutes,
} from "./routes";
import {
  type Hazard,
  trigger as disaster,
  advanceHazards,
  evacuationTarget,
} from "./hazards";
export { disaster };
import {
  N,
  xx,
  zz,
  idx,
  clamp,
  rand,
  goods,
  names,
  plans,
  powers,
} from "./catalog";
export * from "./catalog";
export function terrain(seed: string) {
  const r = {
    rng: [...seed].reduce(
      (a, b) => (Math.imul(a, 31) + b.charCodeAt(0)) | 0,
      73,
    ),
  };
  const f = rand(r) * 6,
    g = rand(r) * 6,
    h = rand(r) * 6;
  const hills = [
    [-18, -17, 11],
    [-11, -20, 8],
    [-26, -12, 7],
    [10, -23, 10],
    [17, -24, 7],
    [30, 5, 8],
    [23, 18, 6],
    [-33, 15, 5],
    [-6, 30, 6],
    [27, -17, 9],
  ].map(([x, z, y]) => [
    x + rand(r) * 6 - 3,
    z + rand(r) * 6 - 3,
    y + rand(r) * 3,
  ]);
  return Array.from({ length: N * N }, (_, i) => {
    const x = xx(i),
      z = zz(i),
      d = Math.min(Math.hypot(x + 10, z - 3), Math.hypot(x - 14, z + 6));
    const rough =
      Math.sin(x * 0.36 + f) * Math.cos(z * 0.29 + g) +
      Math.sin(z * 0.7 + x * 0.31 + h) * 0.43 +
      rand(r) * 0.38;
    const coast =
      34 -
      Math.hypot(x * 0.91, z * 1.16) +
      rough * 2 +
      Math.sin(x * 0.19 + g) * 3 +
      Math.sin(z * 0.24 + h) * 3;
    const river = Math.abs(
      x - 1 - 3 * Math.sin(z * 0.24 + f) - 2 * Math.cos(z * 0.39 + g),
    );
    const lake = Math.hypot(x + 24, (z - 9) * 1.35);
    let y = Math.min(
      coast * 0.56,
      (river - 1.35) * 0.69,
      (lake - 5) * 0.68,
      1.15 +
        rough * 0.56 +
        Math.max(
          0,
          ...hills.map(([a, b, c]) => c - Math.hypot(x - a, z - b) * 1.05),
        ) *
          (1 + rough * 0.19),
    );
    if (d < 7) y = 1.08 + rough * 0.09;
    else if (d < 10) y = 1.08 + ((y - 1.08) * (d - 7)) / 3;
    const temp = 21 - y * 2.5 + z * 0.32,
      wet = clamp(
        0.51 +
          0.27 * Math.sin(x * 0.25 + g) +
          0.15 * rough +
          0.55 / (river + 1),
      ),
      fert = clamp((wet + 0.35) * clamp(1.6 - y * 0.34));
    const kind =
      y <= 0
        ? coast <= 0
          ? "海洋"
          : lake < 5
            ? "湖"
            : "河川"
        : y > 6 && x > 22 && z < 0
          ? "火山"
          : y > 6
            ? "雪原"
            : y > 2.4
              ? "山岳"
              : temp > 22 && wet < 0.34
                ? "砂漠"
                : y < 0.7 && wet > 0.8
                  ? "湿地"
                  : wet > 0.61 && d > 7
                    ? "森林"
                    : "平原";
    return {
      y,
      kind,
      temp,
      wet,
      fert,
      trees: kind === "森林" ? 1 : 0,
      ore: y > 2 ? 100 : Math.floor(rand(r) * 20),
      animals: kind === "森林" && rand(r) < 0.04 ? 2 : 0,
    };
  });
}
export type Tile = ReturnType<typeof terrain>[number];
export type Person = {
  id: number;
  name: string;
  c: number;
  age: number;
  hp: number;
  hunger: number;
  tired: number;
  happy: number;
  skill: number;
  trait: number;
  know: number;
  cash: number;
  job: number;
  action: string;
  reason: string;
  parents: number[];
  mate: number;
  kids: number[];
  friend: number;
  log: string[];
  x: number;
  z: number;
  dead: number;
  walk?: Walk;
  contract?: Contract;
  ties: { id: number; bond: number }[];
  care: number;
};
function civic(i: number, n: number) {
  return {
    market: newMarket(),
    science: newScience(),
    society: newSociety(i),
    name: ["アステリア", "ルミナ"][i],
    x: i ? 14 : -10,
    z: i ? -6 : 3,
    stock: goods.map((_, j) => (j === 0 ? n * 12 : j < 3 ? 150 : 0)),
    bank: n * 100,
    price: 1,
    level: 0,
    rp: 0,
    bless: 0,
    panic: 0,
    famine: false,
    pop: n,
    trade: 0,
    income: 0,
    radius: 8,
    chart: [] as number[][],
  };
}
export type Civ = ReturnType<typeof civic>;
export type House = {
  k: number;
  c: number;
  i: number;
  hp: number;
  left: number;
  lv: number;
  crop?: number;
};
export type World = {
  v: number;
  hazards: Hazard[];
  union: Union;
  routes: RouteState;
  goal: "legacy" | "prosperity";
  seed: string;
  hard: boolean;
  mana: number;
  t: number;
  rng: number;
  civs: Civ[];
  people: Person[];
  houses: House[];
  events: [number, string][];
  edits: Record<number, Tile>;
  weather: string;
  rain: number;
  relation: number;
  war: boolean;
  harvest: number;
  paths: number;
  exchanges: number;
  issued: number;
  stats: number[];
  count: number;
  result: string;
};
export function log(w: World, s: string) {
  w.events.push([w.t, s]);
  w.count++;
}
export function spawn(
  w: World,
  c: number,
  age: number,
  parents: number[] = [],
) {
  const id = w.people.length,
    a = w.civs[c],
    p = w.people[parents[0]],
    pick = (s: string) => s[Math.floor(rand(w) * s.length)];
  const person: Person = {
    id,
    name:
      pick("アルミカセユトエリンオソハナラ") +
      pick("イラナトウリエムカルノ") +
      pick("スアトルンミヤネ"),
    c,
    age,
    hp: 100,
    hunger: rand(w) * 4,
    tired: rand(w) * 5,
    happy: 85,
    skill: (rand(w) + (p?.skill ?? rand(w))) / 2,
    trait: p && rand(w) < 0.5 ? p.trait : Math.floor(rand(w) * 3),
    know: 0,
    cash: 0,
    job: id % 5,
    action: "散策",
    reason: "周囲を探索",
    parents,
    mate: -1,
    kids: [],
    friend: -1,
    log: [],
    x: a.x + rand(w) * 7 - 3,
    z: a.z + rand(w) * 6 - 3,
    dead: 0,
    ties: [],
    care: 0,
  };
  w.people.push(person);
  parents.forEach((j) => w.people[j].kids.push(id));
  return person;
}
export function create(seed = "Eden", hard = false, n = 20, num = 2) {
  const w: World = {
    v: 2,
    hazards: [],
    union: newUnion(),
    routes: newRoutes(),
    goal: "prosperity",
    seed,
    hard,
    result: "",
    t: 0,
    rng: [...seed].reduce(
      (a, b) => (Math.imul(a, 131) + b.charCodeAt(0)) >>> 0,
      21,
    ),
    mana: 100,
    civs: [],
    people: [],
    houses: [],
    events: [],
    edits: {},
    weather: "晴れ",
    rain: 0,
    war: false,
    relation: 30,
    harvest: 1,
    paths: 0,
    exchanges: 0,
    issued: 100 * n,
    stats: [0, 0, 0, 0],
    count: 0,
  };
  for (let c = 0; c < num; c++) {
    const size = Math.floor(n / num) + (c < n % num ? 1 : 0),
      a = civic(c, size);
    w.civs.push(a);
    for (let j = 0; j < size; j++) {
      const p = spawn(w, c, 17 + Math.floor(rand(w) * 23));
      p.cash = 12;
      a.bank -= 12;
    }
    [
      [4, 0, 0],
      [0, -3, 0],
      [0, 0, 3],
      [0, 3, 0],
      [1, -3, 3],
      [1, 3, 3],
      [2, 0, -3],
      [3, -3, -3],
      [0, 3, -3],
    ].forEach(([k, x, z]) =>
      w.houses.push({
        c,
        k,
        i: idx(a.x + x, a.z + z),
        left: 0,
        hp: 100,
        lv: 1,
      }),
    );
    log(w, a.name + "に最初の集落が誕生");
  }
  if (hard) w.union.autonomy = true;
  return w;
}
export function build(w: World, map: Tile[], c: number, k: number, i: number) {
  const a = w.civs[c],
    p = plans[k],
    m = map[i];
  if (!a.pop) return "住民がいません";
  if (
    !m ||
    (!w.union.active && territoryOwner(w, xx(i), zz(i)) !== c) ||
    w.routes.tiles[i] ||
    m.y < 0.45 ||
    m.y > 2.5 ||
    Math.hypot(xx(i) - a.x, zz(i) - a.z) > a.radius ||
    w.houses.some((b) => Math.hypot(xx(i) - xx(b.i), zz(i) - zz(b.i)) < 2.5)
  )
    return "領内の平地で建物から離してください";
  if (
    !canBuild(a, k) ||
    a.stock[1] < p.wood ||
    a.stock[2] < p.stone ||
    a.bank < p.cost
  )
    return "技術・資材・国庫が不足しています";
  a.stock[1] -= p.wood;
  a.stock[2] -= p.stone;
  const worker = w.people.find((j) => !j.dead && j.c === c);
  if (!worker) return "住民がいません";
  a.bank -= p.cost;
  worker.cash += p.cost;
  w.houses.push({ c, k, i, left: p.time, lv: 1, hp: 100 });
  return "";
}
export function upgrade(w: World, index: number) {
  const b = w.houses[index];
  if (!b || !w.civs[b.c]?.pop) return "増築できる建物を選択してください";
  const a = w.civs[b.c];
  if (a.level < b.lv * 4 || a.stock[1] < 20 || b.left || b.hp <= 20)
    return "技術・耐久度・木材を確認してください";
  a.stock[1] -= 20;
  b.lv++;
  return "増築しました";
}
export function act(w: World, map: Tile[], c: number, k: number, i: number) {
  if (w.hard && w.mana < 10) return "神力が不足しています";
  if (!map[i] || !w.civs[c].pop) return "対象外です";
  if (
    k >= 2 &&
    k <= 4 &&
    w.houses.some((b) => Math.hypot(xx(i) - xx(b.i), zz(i) - zz(b.i)) < 2)
  )
    return "建物の近くです";
  const bed = k === 4 ? channel(w, map, i) : [];
  if (k === 4 && !bed.length)
    return "陸地から水辺へ流せる地点を指定してください";
  if (k === 1 && map[i].y <= 0) return "陸地を指定してください";
  if (w.hard) w.mana -= 10;
  const a = w.civs[c],
    m = map[i];
  if (k === 0) {
    const p = spawn(w, c, 0);
    a.pop++;
    if (m.y > 0) {
      p.x = xx(i);
      p.z = zz(i);
    }
  }
  if (k === 1) m.animals += 4;
  if (k === 2) {
    m.trees = 1;
    m.kind = "森林";
    m.y = Math.max(0.8, m.y);
  }
  if (k === 3) {
    m.y = Math.max(4, m.y + 5);
    m.kind = "山岳";
    m.ore += 100;
  }
  if (k === 4) {
    irrigate(w, map, bed);
  }
  if (k >= 1 && k <= 4) w.edits[i] = m;
  if (k === 5) {
    w.rain = 8;
    w.weather = "雨";
  }
  if (k === 6) {
    for (const b of w.houses)
      if (b.c === c && b.k === 1 && b.hp > 20 && !b.left) {
        b.crop = 1;
        a.stock[0] += 12 * b.lv;
      }
  }
  if (k === 7)
    w.people.forEach((p) => {
      if (p.c === c && !p.dead) p.hp = 100;
    });
  if (k === 8) a.stock.forEach((_, j) => (a.stock[j] += 50));
  if (k === 9) a.bless = 32;
  if (k >= 2 && k <= 4) {
    breakRoad(w, i);
    invalidateRoutes(w);
  }
  if (k >= 10) disaster(w, c, powers[k], map, i);
  log(w, a.name + "に神の介入「" + powers[k] + "」");
  return "";
}
export const jobs = "農民 木こり 石工 職人 学者 子ども 求職中".split(" ");
export const season = (w: World) => Math.floor(w.t / 6) % 4;
export const year = (t: number) => 1 + Math.floor(t / 24);
const living = new WeakMap<World, Person[]>();
export function live(w: World) {
  let list = living.get(w);
  if (!list) {
    list = w.people.filter((p) => !p.dead);
    living.set(w, list);
  } else
    for (let i = (list.at(-1)?.id ?? -1) + 1; i < w.people.length; i++)
      if (!w.people[i].dead) list.push(w.people[i]);
  return list;
}
export function step(w: World, map: Tile[]) {
  w.t++;
  const s = season(w);
  if (w.rain > 0) w.rain--;
  else if (w.t % 3 === 0)
    w.weather =
      rand(w) < 0.24
        ? s === 3
          ? "雪"
          : "雨"
        : rand(w) < 0.055
          ? "干ばつ"
          : "晴れ";
  if (w.t % 24 === 0) ecology(w, map);
  advanceHazards(w, map);
  advanceRoutes(w, map);
  const all = live(w),
    total = all.length,
    groups = w.civs.map((_, c) => all.filter((p) => p.c === c));
  for (const [c, a] of w.civs.entries()) {
    const pop = groups[c],
      n = pop.length;
    if (!n) continue;
    const bs = w.houses.filter((b) => b.c === c),
      stock = a.stock,
      counts = names.map(() => 0);
    for (const b of bs) if (!b.left && b.hp > 20) counts[b.k] += b.lv;
    stock[0] -= Math.max(0, stock[0] - n * 12 - counts[3] * 30) * 0.15;
    const beds = counts[0] * 6,
      school = counts[10] + counts[22] + counts[28] + counts[29];
    const other = w.civs[1 - c];
    if (rand(w) < (w.hard && w.goal !== "legacy" ? 0.0022 : 0.0012))
      disaster(
        w,
        c,
        ["洪水", "山火事", "地震", "火山噴火"][Math.floor(rand(w) * 4)],
        map,
      );
    marketStep(w, c, pop, bs);
    const shelter = a.panic ? evacuationTarget(w, map, c) : -1;
    if (a.famine !== stock[0] < n) {
      a.famine = !a.famine;
      if (a.famine) log(w, a.name + "で食料不足、穀価が高騰");
    }
    const nextProject = () => bs.find((b) => b.left || b.hp < 100);
    let bad = nextProject();
    if (!bad && w.t % 12 === 0 && bs.length < 300) {
      const k =
        beds < n * 1.4
          ? 0
          : counts[1] < n / 9
            ? 1
            : plans.findIndex((p, j) => !counts[j] && canBuild(a, j));
      if (k >= 0)
        for (let j = 0; j < 140; j++) {
          const i = idx(
            a.x + Math.round(rand(w) * a.radius * 2 - a.radius),
            a.z + Math.round(rand(w) * a.radius * 2 - a.radius),
          );
          if (!build(w, map, c, k, i)) break;
        }
    }
    const farms = bs.filter((b) => b.k === 1 && !b.left && b.hp > 20);
    const soil = farms.length
      ? farms.reduce((sum, b) => sum + map[b.i].fert, 0) / farms.length
      : 0.45;
    const effects = researchEffects(a);
    const temp = temperature(w, map[idx(a.x, a.z)]);
    const climate =
      effects.growth *
      (temp > 32 || temp < 0 ? 0.85 : 1) *
      (0.78 + soil * 0.34) *
      (w.weather === "干ばつ" ? 0.18 : w.weather === "雨" ? 1.35 : 1) *
      [1, 1.1, 1.4, 0.48][s];
    const prod =
      effects.production *
      (1 + a.level * 0.016) *
      (stock[14] > 0 ? 1.23 : 1) *
      (a.bless ? 1.4 : 1);
    let scholars = 0;
    for (const farm of farms) {
      const moisture = map[farm.i].wet;
      farm.crop = clamp(
        (farm.crop ?? 0.4) + climate * w.harvest * (0.13 + moisture * 0.08),
      );
    }
    const singles: Person[] = [];
    for (const p of pop) {
      p.age += 1 / 24;
      p.hunger++;
      p.tired++;
      const adult = p.age >= 16;
      const rate = prod * (0.8 + p.skill * 0.45 + p.know * 0.002);
      let best = -1,
        action = "",
        why = "";
      function option(value: number, act: string, r: string) {
        if (value > best) {
          best = value;
          action = act;
          why = r;
        }
      }
      option(
        rand(w) * 0.8 + (p.trait === 1 ? 0.2 : 0),
        "交流",
        "親交を深めたい",
      );
      option(
        rand(w) * 0.65 + (p.trait === 2 ? 0.22 : 0),
        "学習",
        "知識を増やしたい",
      );
      const child = p.kids.length
        ? p.kids.find((id) => w.people[id].age < 16 && !w.people[id].dead)
        : undefined;
      if (child !== undefined)
        option(rand(w) * 0.87, "子育て", w.people[child].name + "の世話をする");
      if (adult && p.job < 5)
        option(
          0.67 + rand(w) * 0.33 + (p.trait === 0 ? 0.1 : 0),
          ["農業", "木材収集", "採掘", bad ? "建築" : "生産・販売", "研究"][
            p.job
          ],
          p.job === 0 && a.price > 1.4
            ? "穀価が高い"
            : p.contract && p.contract.site >= 0
              ? "契約した職場で働く"
              : "技能を生かして収入を得る",
        );
      option(p.tired / 7, "睡眠", "疲労を回復");
      if (p.hp < 70 && stock[15] >= 1) option(1.1, "治療", "体調が悪い");
      if (
        stock[0] < 0.1 &&
        p.hunger > 4 &&
        p.job === 0 &&
        p.tired < 8 &&
        w.harvest > 0
      )
        option(3, "農業", "備蓄が尽きたため緊急に収穫");
      else option(p.hunger / 4, "食事", "空腹を満たす");
      if (a.panic) option(9, "避難", "災害から身を守る");
      let destination = -1;
      if (action === "食事") {
        const need = Math.min(6, p.hunger) * (adult ? 0.9 : 0.55),
          qty = Math.min(stock[0], need),
          pay = Math.min(p.cash, qty * a.price);
        p.cash -= pay;
        a.bank += pay;
        stock[0] -= qty;
        recordMeal(w, p, qty, pay);
        p.hunger = Math.max(0, p.hunger - qty / (adult ? 0.9 : 0.55));
        if (qty < need) {
          why = "食料が足りない";
          p.hp -= 7;
        } else p.hp = Math.min(100, p.hp + 3 + counts[20] + effects.healing);
      } else if (action === "睡眠") p.tired = 0;
      else if (action === "治療") {
        stock[15]--;
        p.hp += 20;
      } else if (action === "交流") {
        const partner = pop[Math.floor(rand(w) * n)];
        if (partner !== p && !partner.dead) {
          connect(p, partner);
          connect(partner, p);
          destination = idx(a.x, a.z);
        }
      } else if (action === "学習")
        p.know = Math.min(100, p.know + 1 + school + effects.learning);
      else if (action === "避難") {
        if (p.action !== "避難") delete p.walk;
        destination = shelter;
      } else if (action === "子育て" && child !== undefined) {
        const q = w.people[child];
        q.care = Math.min(10, q.care + 3);
        q.know = Math.min(100, q.know + 0.15 + p.skill * 0.25);
        q.hp = Math.min(100, q.hp + 1);
        destination = idx(a.x, a.z);
      } else {
        destination =
          action === "建築" && bad ? bad.i : (p.contract?.site ?? -1);
        if (p.job === 0) {
          sellHarvest(
            w,
            p,
            0,
            5.2 *
              rate *
              climate *
              w.harvest *
              (0.85 + Math.min(0.35, (counts[1] * 3) / n)),
          );
          if (stock[14] >= 0.03) stock[14] -= 0.03;
        }
        let shift = 1;
        if (
          (p.job === 1 || p.job === 2) &&
          a.stock[p.job] >= Math.max(160, a.market.demand[p.job] * 6)
        ) {
          action = "倉庫整理";
          why = "在庫が目標を超えたため採集を休止";
          shift = 0.35;
        } else if (p.job === 1 || p.job === 2) {
          const source = idx(
              a.x + Math.round(rand(w) * 24 - 12),
              a.z + Math.round(rand(w) * 24 - 12),
            ),
            m = map[source];
          let yieldRate = 0.76;
          if (p.job === 1 && m.trees > 0.2) {
            m.trees -= 0.18;
            yieldRate = 1.8;
            w.edits[source] = m;
          }
          if (p.job === 2 && m.ore > 0) {
            m.ore--;
            yieldRate = 1.45;
            w.edits[source] = m;
          }
          sellHarvest(w, p, p.job, rate * 1.65 * yieldRate);
        }
        if (p.job === 4) scholars++;
        if (p.job === 3 && bad) {
          if (bad.left) {
            if (!--bad.left) log(w, a.name + "に" + names[bad.k] + "が完成");
          } else if (stock[1] >= 1) {
            bad.hp = Math.min(100, bad.hp + 10);
            stock[1]--;
          }
          // A later worker on this shift must not repair a finished project.
          if (!bad.left && bad.hp === 100) bad = nextProject();
        }
        workPay(w, p, shift);
      }
      if (
        destination < 0 &&
        !p.walk &&
        action !== "避難" &&
        rand(w) < 0.22 &&
        bs.length
      )
        destination = bs[Math.floor(rand(w) * bs.length)].i;
      moveResident(w, map, p, destination);
      p.care = Math.max(0, p.care - 0.35);
      p.action = action;
      p.reason = why;
      if (p.log.at(-1) !== action) {
        p.log.push(action);
        if (p.log.length > 6) p.log.shift();
      }
      p.happy =
        clamp(
          (p.hp -
            p.hunger * 3 +
            p.care +
            Math.min(4, p.ties.length) +
            (beds >= n ? 5 : -20) +
            (a.bless ? 15 : 0)) /
            100,
        ) * 100;
      if (
        p.hp <= 0 ||
        p.age > 92 ||
        (p.age > 64 && rand(w) < 0.003 * (p.age - 63))
      ) {
        p.dead = w.t;
        delete p.walk;
        w.stats[0]++;
        if (p.mate >= 0) w.people[p.mate].mate = -1;
        p.mate = -1;
        const heir = p.kids.map((j) => w.people[j]).find((q) => !q.dead);
        if (heir) heir.cash += p.cash;
        else a.bank += p.cash;
        p.cash = 0;
        continue;
      }
      if (
        a.famine &&
        other?.pop &&
        other.price < 2 &&
        rand(w) < 0.04 &&
        p.mate < 0 &&
        adult
      ) {
        p.c = 1 - c;
        delete p.walk;
        p.action = "移住";
        p.reason = "食料を求めて";
        p.x = other.x;
        p.z = other.z;
        w.stats[1]++;
        continue;
      }
      if (p.age >= 18 && p.age < 49) {
        if (p.mate < 0) singles.push(p);
        else if (
          p.id < p.mate &&
          p.hp > 75 &&
          n < beds &&
          stock[0] > n * 4 &&
          p.kids.length < 5 &&
          rand(w) < 0.007
        ) {
          const child = spawn(w, c, 0, [p.id, p.mate]);
          p.action = "出産";
          p.reason = child.name + "が誕生";
          w.stats[2]++;
        }
      }
    }
    if (w.t % 6 === 0)
      for (let j = 0; j < singles.length; j++) {
        const p = singles[j];
        if (p.mate >= 0) continue;
        const q = singles.find(
          (q, l) =>
            l > j &&
            q.mate < 0 &&
            !q.parents.includes(p.id) &&
            !p.parents.includes(q.id) &&
            !q.parents.some((k) => p.parents.includes(k)),
        );
        if (q) {
          p.mate = q.id;
          q.mate = p.id;
          p.action = "結婚";
          p.reason = q.name + "と家族になる";
        }
      }

    const receiver = pop.find((p) => !p.dead);
    for (const b of bs) {
      if (b.left || b.hp <= 20) continue;
      const plan = plans[b.k],
        cost = Math.min(a.bank, plan.upkeep * b.lv);
      if (receiver) {
        a.bank -= cost;
        receiver.cash += cost;
      }
      if (
        plan.out < 0 ||
        !staffed(w, b) ||
        plan.input.some((j) => stock[j] < 1)
      )
        continue;
      if (b.k === 1) {
        if ((b.crop ?? 0) < 1) continue;
        b.crop = 0;
        stock[7] += prod * b.lv * 5;
        continue;
      }
      for (const j of plan.input) stock[j]--;
      stock[plan.out] += prod * b.lv;
      if (b.k === 5) {
        for (const g of [12, 17])
          if (stock[g] < Math.max(38, a.market.demand[g] * 5)) stock[g]++;
      }
    }
    if (w.t % 6 === 0) {
      for (const j of [7, 8, 9]) {
        const qty = Math.min(stock[j], n * 0.4);
        stock[0] += qty;
        stock[j] -= qty;
      }
      for (const p of pop) {
        const tax = p.cash * wealthTax(w, c);
        p.cash -= tax;
        a.bank += tax;
      }
      a.chart.push([n, a.bank, a.price, stock[0], a.income]);
      if (a.chart.length > 80) a.chart.shift();
      a.income = 0;
    }
    research(w, c, scholars, school);
    if (a.panic) a.panic--;
    if (a.bless) a.bless--;
  }
  finishJobs(w, all);
  if (w.t % 6 === 0 && w.civs.length === 2 && w.civs.every((a) => a.pop)) {
    const [a, b] = w.civs;
    w.relation = w.union.active
      ? 100
      : clamp(
          relationEffect(w) +
            w.relation +
            rand(w) * 8 -
            3.6 -
            (a.famine || b.famine ? 7 : 0) +
            (w.war ? 7 : 0),
          100,
        );
    if (w.war && w.relation > 30) {
      w.war = false;
      log(w, "両文明が和平を締結");
    } else if (!w.war && w.relation < 8) {
      w.war = true;
      log(w, "関係悪化で両文明が開戦");
      disaster(w, w.rng % 2, "戦乱", map);
    } else if (!w.war) {
      const offer = tradeOffer(w);
      if (offer)
        dispatch(
          w,
          map,
          offer.from,
          offer.to,
          offer.good,
          offer.qty,
          offer.unitPrice,
        );
      if (w.relation >= 70) {
        if (!w.exchanges) log(w, "交易が実り同盟を締結");
        w.exchanges++;
        exchangeResearch(w);
      }
    }
  }
  const after = live(w).filter((p) => !p.dead);
  living.set(w, after);
  if (total < 100 && after.length >= 100) log(w, "世界人口が100人に到達");
  w.civs.forEach((a, c) => {
    const n = after.filter((p) => p.c === c).length;
    if (!n && a.pop) log(w, a.name + "の最後の住民が去り文明が滅亡");
    a.pop = n;
    a.bank = Math.max(0, a.bank);
  });
  if (w.t % 6 === 0) govern(w);
  if (w.t === 2400 && w.hard) {
    const goals = challenge(w);
    w.result = goals.every((g) => g.ok) ? "挑戦成功！" : "挑戦終了";
    log(
      w,
      w.result +
        " " +
        goals
          .map((g) => (g.ok ? "✓" : "×") + g.label + " " + g.value)
          .join("・"),
    );
  }
}

export function challenge(w: World) {
  const n = w.civs.reduce((t, a) => t + a.pop, 0);
  const goals = [{ label: "世界人口", value: n, target: 100, ok: n >= 100 }];
  if (w.goal === "legacy") return goals;
  const minTech = Math.min(...w.civs.map((a) => a.level));
  const food = Math.floor(
    Math.min(...w.civs.map((a) => (a.pop ? a.stock[0] / a.pop : 0))),
  );
  const towns = w.civs.filter((a, c) =>
    w.houses.some((b) => b.c === c && b.lv >= 2 && b.hp > 20),
  ).length;
  goals.push(
    {
      label: "増築した施設がある地域",
      value: towns,
      target: w.civs.length,
      ok: towns === w.civs.length,
    },
    { label: "各地域の技術数", value: minTech, target: 28, ok: minTech >= 28 },
    { label: "各地域の1人あたり備蓄", value: food, target: 10, ok: food >= 10 },
  );
  if (w.civs.length > 1)
    goals.push({
      label: "友好度",
      value: Math.floor(w.relation),
      target: 70,
      ok: w.relation >= 70,
    });
  return goals;
}

function connect(p: Person, q: Person) {
  p.friend = q.id;
  const link = p.ties.find((t) => t.id === q.id);
  if (link) link.bond = Math.min(100, link.bond + 4);
  else {
    if (p.ties.length >= 6)
      p.ties.splice(
        p.ties.findIndex(
          (t) => t.bond === Math.min(...p.ties.map((t) => t.bond)),
        ),
        1,
      );
    p.ties.push({ id: q.id, bond: 4 });
  }
}
export function daylight(w: World) {
  return 0.34 + 0.66 * clamp(0.64 + Math.cos(((w.t % 8) * Math.PI) / 4));
}
export function isNight(w: World) {
  return daylight(w) < 0.6;
}
export function temperature(w: World, t: Tile) {
  return Math.round(
    t.temp +
      [0, 10, -3, -14][season(w)] +
      (w.weather === "干ばつ"
        ? 6
        : w.weather === "雪"
          ? -5
          : w.weather === "雨"
            ? -2
            : 0) -
      (isNight(w) ? 5 : 0),
  );
}
