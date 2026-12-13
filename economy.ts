import {
  goods,
  plans,
  type Civ,
  type World,
  type Person,
  type House,
} from "./sim";

// Order follows goods. Values are the clearing prices when supply meets target.
const base = [
  1, 0.9, 1, 1.8, 2.2, 1.4, 5, 1.25, 2.4, 1.75, 0.65, 2.1, 2, 3.5, 4.8, 3.2,
  1.2, 1.5, 1.3, 3, 5, 2, 6,
];
const perHead = [
  8, 2, 2, 0.5, 0.35, 0.7, 0.1, 0.8, 0.45, 0.45, 0.8, 0.28, 0.24, 0.46, 0.3,
  0.25, 0.56, 0.3, 0.4, 0.25, 0.2, 0.25, 0.18,
];
const limit = (x: number, min: number, max: number) =>
  Math.min(max, Math.max(min, x));

export type Contract = {
  site: number; // -1 denotes a common field or civic work crew
  since: number;
  wage: number;
  earned: number;
};
type Trade = {
  tick: number;
  person: number;
  good: number;
  qty: number;
  paid: number;
  sale: boolean;
};
export type Market = {
  prices: number[];
  demand: number[];
  hires: Record<number, number>;
  ledger: Trade[];
  history: number[][];
  volume: number[];
  turnover: number;
  lastTurnover: number;
  lastVolume: number[];
};

export function newMarket(): Market {
  return {
    prices: [...base],
    demand: [...perHead],
    hires: {},
    ledger: [],
    history: [],
    volume: base.map(() => 0),
    turnover: 0,
    lastTurnover: 0,
    lastVolume: base.map(() => 0),
  };
}

function record(
  w: World,
  p: Person,
  good: number,
  qty: number,
  paid: number,
  sale: boolean,
) {
  if (qty <= 0 || paid <= 0) return;
  const m = w.civs[p.c].market;
  m.volume[good] += qty;
  m.turnover += paid;
  m.ledger.push({ tick: w.t, person: p.id, good, qty, paid, sale });
  if (m.ledger.length > 24) m.ledger.shift();
}

// Food relief is a transfer in kind. Only the paid portion counts as turnover.
export function recordMeal(w: World, p: Person, qty: number, paid: number) {
  record(w, p, 0, Math.min(qty, paid / w.civs[p.c].price), paid, false);
}

// Workers on public land receive the agreed procurement price per delivered
// unit in addition to their shift wage. Treasury shortfall is never borrowed.
export function sellHarvest(w: World, p: Person, good: number, amount: number) {
  if (!(amount > 0)) return 0;
  const a = w.civs[p.c];
  const price = a.market.prices[good] * 0.11;
  const paid = Math.min(amount * price, a.bank * 0.02);
  a.stock[good] += amount;
  a.bank -= paid;
  p.cash += paid;
  record(w, p, good, Math.min(amount, paid / price), paid, true);
  return paid;
}

export function workPay(w: World, p: Person, shift = 1) {
  const a = w.civs[p.c],
    h = p.contract;
  if (!h || p.dead) return 0;
  const paid = Math.min(a.bank, h.wage * 0.88 * shift);
  p.cash += paid;
  a.bank -= paid;
  a.income += paid;
  h.earned += paid;
  return paid;
}

const households = [
  [7, 8, 9, 10, 11, 12, 14, 15],
  [8, 9, 7, 11, 12, 21, 10, 6],
  [19, 18, 16, 7, 11, 10, 20, 22],
];
function consume(w: World, p: Person) {
  if (p.cash < 0.65) return;
  const a = w.civs[p.c],
    basket = households[p.trait] || households[0];
  const start = (p.id + Math.floor(w.t / 6)) % basket.length;
  // Leave a buffer of inputs for downstream workshops.
  for (let offset = 0; offset < basket.length; offset++) {
    const good = basket[(start + offset) % basket.length];
    if (a.stock[good] < 1 + a.market.demand[good] * 0.15) continue;
    if (good === 15 && p.hp > 85) continue;
    const cost = a.market.prices[good];
    if (cost > p.cash * 0.25) continue;
    p.cash -= cost;
    a.bank += cost;
    a.stock[good]--;
    record(w, p, good, 1, cost, false);
    if (good === 15) p.hp = Math.min(100, p.hp + 12);
    else if (good === 18 || good === 19 || good === 22)
      p.know = Math.min(100, p.know + 1.5);
    else if (good === 14 || good === 20) p.skill = Math.min(1, p.skill + 0.004);
    else if (good === 7 || good === 8 || good === 9)
      p.hunger = Math.max(0, p.hunger - 0.75);
    else p.tired = Math.max(0, p.tired - 1);
    break;
  }
}

export function jobSlots(b: House) {
  return plans[b.k].jobs * b.lv;
}
function role(k: number) {
  if (k === 1 || k === 5 || k === 9) return 0;
  if (k === 7) return 1;
  if ([8, 12, 15, 16, 24].includes(k)) return 2;
  if ([4, 10, 22, 28, 29].includes(k)) return 4;
  return 3;
}

function open(b: House) {
  return !b.left && b.hp > 20;
}
function recruit(w: World, a: Civ, pop: Person[], bs: House[]) {
  const adults = pop.filter((p) => p.age >= 16);
  // Workplaces are matched in two passes. First secure the year's subsistence
  // jobs. Then distribute workers to facilities with the largest stock gaps.
  const jobs: number[][] = [[], [], [], [], []];
  const sites = bs.filter((b) => b.k !== 0 && open(b));
  const m = a.market;
  const deficit = (b: House) => {
    const g = plans[b.k].out;
    if (g < 0) return [6, 14, 20].includes(b.k) ? 0.55 : 0.2;
    return m.demand[g] / (m.demand[g] + a.stock[g]);
  };
  sites.sort((l, r) => deficit(r) - deficit(l) || l.i - r.i);
  const n = pop.length,
    available = adults.length;
  const quota = [
    Math.min(
      Math.ceil(n * (a.price > 1.4 ? 0.52 : a.price < 0.55 ? 0.25 : 0.36)),
      Math.max(1, Math.floor(available * 0.75)),
    ),
    Math.max(1, Math.ceil(n * (a.stock[1] < n * 2 ? 0.1 : 0.045))),
    Math.max(1, Math.ceil(n * (a.stock[2] < n * 2 ? 0.1 : 0.045))),
    bs.some((b) => b.left || b.hp < 100) ? Math.max(1, Math.ceil(n * 0.04)) : 1,
    Math.max(1, Math.ceil(n * 0.06)),
  ];
  const slots: number[] = [];
  const assigned = new Map<number, number>();
  function offer(job: number, b?: House) {
    if (slots.length >= available) return;
    if (b) assigned.set(b.i, (assigned.get(b.i) || 0) + 1);
    jobs[job].push(b?.i ?? -1);
    slots.push(job);
  }
  const preferred = jobs.map((_, j) => sites.filter((b) => role(b.k) === j));
  // One job in each sector before expanding forestry or academia.
  for (const j of [0, 3, 1, 2, 4]) {
    const candidates = preferred[j];
    for (
      let q = 0;
      q < (j === 0 ? quota[j] : 1) && slots.length < available;
      q++
    )
      offer(
        j,
        candidates.find((b) => !assigned.has(b.i)) ??
          candidates.find((b) => (assigned.get(b.i) || 0) < jobSlots(b)),
      );
  }
  for (const j of [1, 2, 3, 4]) {
    for (let q = 1; q < quota[j] && slots.length < available; q++)
      offer(
        j,
        preferred[j].find((b) => (assigned.get(b.i) || 0) < jobSlots(b)),
      );
  }
  for (const b of sites) if (!assigned.has(b.i)) offer(role(b.k), b);
  for (const b of sites) {
    if (deficit(b) < 0.15) continue;
    while ((assigned.get(b.i) || 0) < jobSlots(b) && slots.length < available)
      offer(role(b.k), b);
  }

  // Qualified incumbents get first refusal. Remaining applicants are ranked by
  // aptitude with the permanent person ID as a deterministic final tie breaker.
  const unmatched: Person[] = [];
  m.hires = {};
  function sign(p: Person, job: number, index: number) {
    const site = jobs[job].splice(index, 1)[0];
    const previous =
      p.job === job && p.contract?.site === site ? p.contract : undefined;
    const bonus =
      job === 0
        ? limit(a.price, 0.65, 1.8)
        : job === 4
          ? 1 + p.know * 0.001
          : 1;
    p.job = job;
    p.contract = {
      site,
      since: previous?.since ?? w.t,
      wage: (1.8 + p.skill) * (1 + a.level * 0.012) * bonus,
      earned: previous?.earned ?? 0,
    };
    if (site >= 0) m.hires[site] = (m.hires[site] || 0) + 1;
  }
  for (const p of adults) {
    const pos = p.contract ? jobs[p.job]?.indexOf(p.contract.site) : -1;
    if (pos >= 0) sign(p, p.job, pos);
    else unmatched.push(p);
  }
  unmatched.sort((l, r) => r.skill - l.skill || l.id - r.id);
  for (const p of unmatched) {
    const favored = p.trait === 2 ? 4 : p.trait === 1 ? 3 : p.job;
    const j = jobs[favored]?.length
      ? favored
      : jobs.findIndex((arr) => arr.length > 0);
    if (j < 0) {
      p.job = 6;
      delete p.contract;
    } else sign(p, j, 0);
  }
}

export function staffed(w: World, b: House) {
  const a = w.civs[b.c],
    m = a.market;
  if (!open(b) || !m.hires[b.i]) return false;
  // Workshop orders pause when warehouses already hold a long reserve.
  const out = plans[b.k].out;
  return out < 0 || a.stock[out] < Math.max(38, m.demand[out] * 5);
}

export function marketStep(w: World, c: number, pop: Person[], bs: House[]) {
  const a = w.civs[c],
    m = a.market,
    n = pop.length;
  const renew = w.t % 6 === 1;
  if (renew) {
    m.lastVolume = m.volume;
    m.volume = base.map(() => 0);
    m.lastTurnover = m.turnover;
    m.turnover = 0;
    m.history.push([...m.prices]);
    if (m.history.length > 16) m.history.shift();
  }
  for (let j = 0; j < base.length; j++)
    m.demand[j] = Math.max(2, n * perHead[j]) + 0.15 * m.lastVolume[j];
  m.demand[1] += 24;
  m.demand[2] += 12;
  for (const b of bs) {
    if (!open(b)) {
      m.demand[1] += b.left ? 1 : 4;
      continue;
    }
    for (const j of plans[b.k].input) m.demand[j] += 4 * b.lv;
  }
  for (let j = 0; j < base.length; j++) {
    const supply = a.stock[j];
    const target = m.demand[j];
    const ratio = (target + 1) / (supply + 1);
    // Grain clears immediately, manufactured goods use a damped quote.
    m.prices[j] =
      j === 0
        ? limit(ratio, 0.25, 8)
        : 0.7 * m.prices[j] + 0.3 * base[j] * limit(Math.sqrt(ratio), 0.2, 4);
  }
  a.price = m.prices[0];
  let needJobs = renew;
  for (const p of pop) {
    if (p.age < 16) {
      p.job = 5;
      delete p.contract;
    } else if (p.job === 5 || (!p.contract && p.job !== 6)) needJobs = true;
    if ((p.id + w.t) % 6 === 0) consume(w, p);
  }
  if (needJobs) recruit(w, a, pop, bs);
}

export function finishJobs(w: World, people: Person[]) {
  for (const p of people) {
    if (!p.contract) continue;
    const site = p.contract.site;
    if (p.dead || (site >= 0 && !w.civs[p.c].market.hires[site])) {
      if (site >= 0)
        for (const a of w.civs)
          if (a.market.hires[site]) {
            if (!--a.market.hires[site]) delete a.market.hires[site];
            break;
          }
      delete p.contract;
      if (!p.dead) p.job = 6;
    }
  }
}

// Pick the largest realizable price advantage, discounting shipments already
// heading to the buyer. No inventory or currency moves until dispatch succeeds.
export function tradeOffer(w: World) {
  if (w.war || w.civs.length !== 2 || w.civs.some((a) => !a.pop)) return null;
  let best = 0;
  let offer: {
    from: number;
    to: number;
    good: number;
    qty: number;
    unitPrice: number;
  } | null = null;
  for (let from = 0; from < 2; from++) {
    const to = 1 - from,
      s = w.civs[from],
      b = w.civs[to];
    const pending = base.map(() => 0);
    for (const cargo of w.routes.cargo)
      if (cargo.to === to) pending[cargo.good] += cargo.qty;
    for (let good = 0; good < base.length; good++) {
      const ask = s.market.prices[good];
      const bid =
        b.market.prices[good] / (1 + pending[good] / b.market.demand[good]);
      if (bid <= ask) continue;
      const unitPrice = (ask + bid) / 2;
      const surplus =
        s.stock[good] - s.market.demand[good] * (good === 0 ? 0.7 : 0.35);
      const qty = Math.min(
        surplus,
        b.pop,
        (b.bank * 0.04) / unitPrice,
        Math.max(0, (s.stock[good] - b.stock[good] - pending[good]) * 0.3),
        Math.max(0, b.market.demand[good] * 2 - pending[good]),
      );
      const value = (bid - ask) * qty * (good === 0 && b.famine ? 6 : 1);
      if (value > best) {
        offer = { from, to, good, qty, unitPrice };
        best = value;
      }
    }
  }
  return offer;
}

export function validateMarket(w: World) {
  function check(condition: boolean) {
    if (!condition) throw Error("市場・雇用データの整合性エラー");
  }
  function vector(xs: number[], positive = false) {
    check(
      Array.isArray(xs) &&
        xs.length === goods.length &&
        xs.every((x) => Number.isFinite(x) && (positive ? x > 0 : x >= 0)),
    );
  }
  const sites = new Map(w.houses.map((b) => [b.i, b]));
  const counts = new Map<number, number>();
  for (const p of w.people)
    if (p.contract) {
      const { site, since, wage, earned } = p.contract;
      check(
        !p.dead &&
          Number.isFinite(wage) &&
          wage > 0 &&
          Number.isFinite(earned) &&
          earned >= 0 &&
          Number.isInteger(since) &&
          since >= 0 &&
          since <= w.t,
      );
      if (site === -1) continue;
      const b = sites.get(site);
      check(b?.c === p.c && role(b.k) === p.job);
      counts.set(site, (counts.get(site) || 0) + 1);
    }
  for (const [c, a] of w.civs.entries()) {
    const m = a.market;
    vector(m.prices, true);
    vector(m.demand, true);
    vector(m.volume);
    vector(m.lastVolume);
    check(
      Number.isFinite(m.turnover) &&
        m.turnover >= 0 &&
        Number.isFinite(m.lastTurnover) &&
        m.lastTurnover >= 0,
    );
    check(
      Array.isArray(m.history) &&
        m.history.length <= 16 &&
        Array.isArray(m.ledger) &&
        m.ledger.length <= 24,
    );
    for (const row of m.history) vector(row, true);
    for (const t of m.ledger)
      check(
        !!w.people[t.person] &&
          !!goods[t.good] &&
          Number.isFinite(t.qty) &&
          t.qty > 0 &&
          Number.isFinite(t.paid) &&
          t.paid > 0 &&
          Number.isInteger(t.tick) &&
          t.tick >= 0 &&
          t.tick <= w.t &&
          typeof t.sale === "boolean",
      );
    for (const [key, count] of Object.entries(m.hires)) {
      const b = sites.get(+key);
      check(
        !!b && b.c === c && count === counts.get(+key) && count <= jobSlots(b),
      );
      counts.delete(+key);
    }
  }
  check(counts.size === 0);
}
