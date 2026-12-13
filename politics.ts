import { log, type Civ, type World } from "./sim";

export const governments = [
  { name: "民会制", level: 0, tax: 22, effect: "住民が自治を担う" },
  { name: "首長制", level: 0, tax: 25, effect: "財政を優先し、交流は慎重に" },
  { name: "共和制", level: 6, tax: 21, effect: "他国との友好度が上がりやすい" },
  { name: "学術評議制", level: 12, tax: 23, effect: "研究速度に12%加算" },
] as const;
export const cultures = ["農耕", "交易", "学問"];
export function newSociety(c: number) {
  return {
    government: 0,
    automatic: true,
    culture: c === 0 ? [58, 24, 18] : [34, 44, 22],
    lastTrade: 0,
    nextElection: 96,
    envoyUntil: 0,
  };
}
export type Society = ReturnType<typeof newSociety>;
export function newUnion() {
  return { active: false, formed: 0, talks: 0, autonomy: false, transfer: 0 };
}
export type Union = ReturnType<typeof newUnion>;
export const governmentName = (a: Civ) =>
  governments[a.society.government].name;
export const wealthTax = (w: World, c: number) =>
  w.union.active ? 0.23 : governments[w.civs[c].society.government].tax / 100;
export function scienceBonus(w: World, c: number) {
  const a = w.civs[c],
    s = a.society;
  return (
    1 +
    s.culture[2] * 0.001 +
    (s.government === 3 ? 0.12 : 0) +
    (w.union.active && a.level < w.civs[1 - c].level ? 0.15 : 0)
  );
}

// Each tile belongs to the nearest living capital whose radius reaches it.
// Administrative boundaries remain stable during federation.
export function territoryOwner(w: World, x: number, z: number) {
  let owner = -1,
    nearest = Infinity;
  for (let c = 0; c < w.civs.length; c++) {
    const a = w.civs[c];
    if (!a.pop) continue;
    const d = (x - a.x) ** 2 + (z - a.z) ** 2;
    if (d <= a.radius ** 2 && d < nearest) {
      owner = c;
      nearest = d;
    }
  }
  return owner;
}

export function relationEffect(w: World) {
  if (w.civs.length !== 2 || w.union.active || w.war) return 0;
  const [a, b] = w.civs;
  const overlap = a.radius + b.radius > Math.hypot(a.x - b.x, a.z - b.z);
  const pressure =
    overlap && (a.stock[0] < 4 * a.pop || b.stock[0] < 4 * b.pop);
  const parity = Math.abs(a.level - b.level) < 6;
  let effect = (pressure ? -1.4 : 0) + (parity ? 0.12 : -0.2);
  for (const { society: s } of w.civs) {
    effect +=
      (s.culture[1] - 25) / 100 +
      (s.government === 2 ? 0.32 : s.government === 1 ? -0.2 : 0);
  }
  return effect;
}

function change(a: Civ, w: World, governor: number) {
  const s = a.society;
  if (s.government === governor) return;
  s.government = governor;
  log(w, a.name + "が" + governmentName(a) + "へ移行");
}

function develop(w: World, c: number) {
  const a = w.civs[c],
    s = a.society;
  let farms = 0,
    schools = 0,
    markets = 0;
  for (const b of w.houses) {
    if (b.c !== c || b.hp <= 20 || b.left) continue;
    if (b.k === 1 || b.k === 5) farms += b.lv;
    else if (b.k === 6 || b.k === 9) markets += b.lv;
    else if (b.k === 10 || b.k === 22 || b.k === 28 || b.k === 29)
      schools += b.lv;
  }
  const flows = Math.min(2, Math.max(0, a.trade - s.lastTrade) / a.pop);
  s.lastTrade = a.trade;
  const target = [
    1 + Math.min(3, (10 * farms) / a.pop) + (a.famine ? 3 : 0),
    1 +
      Math.min(2, markets * 0.68) +
      1.5 * flows +
      (s.government === 2 ? 0.7 : 0),
    1 +
      Math.min(2.5, schools * 0.65) +
      a.level * 0.03 +
      (s.government === 3 ? 0.7 : 0),
  ];
  const total = target[0] + target[1] + target[2];
  s.culture = s.culture.map((old, i) => old * 0.94 + (6 * target[i]) / total);
  if (s.automatic && w.t >= s.nextElection) {
    const emergency = w.war || a.panic || a.famine || a.bank < a.pop * 0.3;
    const research =
      a.level >= 12 && s.culture[2] > s.culture[1] && !a.famine && a.level < 40;
    const commerce = a.level >= 6 && (markets || s.culture[1] > s.culture[0]);
    change(a, w, emergency ? 1 : research ? 3 : commerce ? 2 : 0);
    s.nextElection = w.t + 96;
  }
}

export const negotiationSeasons = 16;
export function impediment(w: World) {
  if (w.civs.length !== 2 || !w.civs.every((a) => a.pop))
    return "交渉相手がいません";
  if (w.war) return "和平が必要です";
  if (w.relation < 85) return "友好度85が必要です";
  if (!w.civs.every((a) => a.level >= 6)) return "両国の技術6が必要です";
  if (!w.civs.every((a) => a.pop >= 8 && a.stock[0] >= 4 * a.pop))
    return "両国で人口8人以上と1人分の食料4が必要です";
  if (!w.civs.every((a) => a.trade > 0)) return "交易実績が必要です";
  return "";
}
function unite(w: World) {
  w.union.active = true;
  w.union.formed = w.t;
  w.union.autonomy = false;
  w.relation = 100;
  log(
    w,
    w.civs.map((a) => a.name).join("と") +
      "が連邦を結成。税率を統一し財政を統合",
  );
}
export function govern(w: World) {
  const u = w.union;
  w.civs.forEach((a, c) => {
    if (a.pop) develop(w, c);
  });
  u.transfer = 0;
  if (u.active && w.civs.some((a) => !a.pop)) {
    w.union = newUnion();
    log(w, "自治州の人口がゼロになり連邦が解散");
    return;
  }
  if (!u.active) {
    if (impediment(w) !== "") u.talks = 0;
    else {
      if (u.talks === 0) log(w, "友好と交易が深まり両国が統合協議を開始");
      u.talks = Math.min(negotiationSeasons, u.talks + 1);
      if (u.talks === negotiationSeasons && !u.autonomy) unite(w);
    }
  }
  if (!u.active) return;
  // Equalize 25% of the per capita imbalance each season without minting money.
  const [a, b] = w.civs;
  const quota = (a.bank + b.bank) * (a.pop / (a.pop + b.pop));
  const shift = (a.bank - quota) * 0.25;
  a.bank -= shift;
  b.bank += shift;
  u.transfer = shift;
}

export function policy(w: World, c: number, id: number) {
  const a = w.civs[c],
    b = w.civs[1 - c],
    u = w.union;
  if (!a?.pop) return "住民がいません";
  const s = a.society;
  if (Number.isInteger(id) && id >= 0 && id < governments.length) {
    if (a.level < governments[id].level) return "技術が不足しています";
    s.automatic = false;
    change(a, w, id);
    return "";
  }
  if (id === 4) {
    s.automatic = true;
    s.nextElection = w.t;
    return "";
  }
  if (!b?.pop || u.active) return "独立した交渉相手がいません";
  if (id === 5) {
    if (s.envoyUntil > w.t) return "次の派遣までお待ちください";
    if (a.bank < 8) return "国庫に8が必要です";
    a.bank -= 8;
    b.bank += 8;
    s.envoyUntil = w.t + 24;
    w.relation = Math.min(100, w.relation + 9);
    log(w, a.name + "が" + b.name + "に使節を派遣");
    return "";
  }
  if (id === 6) {
    const status = impediment(w);
    if (status) return status;
    if (u.talks < 4) return "統合協議に4季が必要です";
    unite(w);
    return "";
  }
  if (id === 7) {
    u.autonomy = !u.autonomy;
    log(w, u.autonomy ? "両国が独立の維持に合意" : "両国が連邦結成を再検討");
    return "";
  }
  return "未定義の政策です";
}
function nonnegative(n: number) {
  return Number.isFinite(n) && n >= 0;
}
function whole(n: number) {
  return nonnegative(n) && Number.isSafeInteger(n);
}
export function validatePolitics(w: World) {
  const u = w.union;
  if (
    typeof u.active !== "boolean" ||
    !whole(u.formed) ||
    u.formed > w.t ||
    !whole(u.talks) ||
    u.talks > negotiationSeasons ||
    typeof u.autonomy !== "boolean" ||
    !Number.isFinite(u.transfer) ||
    (u.active && (w.civs.length !== 2 || u.autonomy || w.war))
  )
    throw Error("連邦データの整合性エラー");
  for (const { society: s } of w.civs) {
    if (
      !whole(s.government) ||
      s.government >= governments.length ||
      typeof s.automatic !== "boolean" ||
      !nonnegative(s.lastTrade) ||
      !whole(s.nextElection) ||
      !whole(s.envoyUntil) ||
      !Array.isArray(s.culture) ||
      s.culture.length !== 3 ||
      !s.culture.every(nonnegative) ||
      Math.abs(s.culture.reduce((x, y) => x + y, 0) - 100) > 0.00001
    )
      throw Error("政体・文化データの整合性エラー");
  }
}
