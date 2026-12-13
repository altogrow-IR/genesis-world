import { useState } from "react";
import { ShoppingBasket, BriefcaseBusiness, ReceiptText } from "lucide-react";
import {
  goods,
  names,
  xx,
  zz,
  type World,
  type Person,
  type House,
} from "./sim";
import { jobSlots, staffed } from "./economy";
import "./economy.css";

function num(n: number) {
  return n.toLocaleString("ja-JP", { maximumFractionDigits: 1 });
}
function money(n: number) {
  return n.toFixed(2);
}
const labels = ["相場", "雇用", "取引"];
const icons = [ShoppingBasket, BriefcaseBusiness, ReceiptText];
const address = (site: number) => "(" + xx(site) + ", " + zz(site) + ")";

export function EconomyPanel({ w, c }: { w: World; c: number }) {
  const [tab, selectTab] = useState(0),
    [good, selectGood] = useState(0);
  const a = w.civs[c],
    m = a.market;
  const pop = w.people.filter((p) => p.c === c && !p.dead && p.age >= 16);
  const count = pop.filter((p) => p.contract).length;
  const buildings = w.houses.filter(
    (b) => b.c === c && b.k !== 0 && b.hp > 20 && !b.left,
  );
  const hires = Object.values(m.hires).reduce((n, v) => n + v, 0);
  const series = [...m.history.map((prices) => prices[good]), m.prices[good]];
  const top = Math.max(...series),
    bottom = Math.min(...series);
  const prices = series
    .map((p, i) =>
      [
        (i * 304) / Math.max(1, series.length - 1),
        top === bottom ? 28 : 48 - (42 * (p - bottom)) / (top - bottom),
      ].join(","),
    )
    .join(" ");
  const diff = series[series.length - 1] - series[series.length - 2];
  return (
    <div className="gw-market">
      <h3>市場と雇用</h3>
      <div className="gw-overview">
        <div>
          <small>前季の取引額</small>
          <b>{money(m.lastTurnover)}</b>
        </div>
        <div>
          <small>雇用数 / 成人</small>
          <b>
            {count} / {pop.length}
          </b>
        </div>
      </div>
      <div className="gw-tabs">
        {labels.map((s, j) => {
          const Icon = icons[j];
          return (
            <button
              key={j}
              aria-pressed={tab === j}
              onClick={() => selectTab(j)}
            >
              <Icon size={16} />
              {s}
            </button>
          );
        })}
      </div>
      {tab === 0 && (
        <>
          <div className="gw-detail">
            <strong>
              {goods[good]}　{money(m.prices[good])}
            </strong>
            {Number.isFinite(diff) && (
              <span className={diff > 0 ? "gw-up" : "gw-down"}>
                {" "}
                季初比 {diff > 0 ? "+" : ""}
                {money(diff)}
              </span>
            )}
            <svg
              width="100%"
              viewBox="0 0 304 54"
              role="img"
              aria-label={goods[good] + "の価格の推移"}
            >
              <path
                d="M0 6H304M0 27H304M0 48H304"
                stroke="#728593"
                strokeOpacity=".35"
                strokeDasharray="3 4"
              />
              {series.length > 1 && (
                <polyline
                  points={prices}
                  fill="none"
                  stroke="#ffda8f"
                  strokeWidth="2"
                />
              )}
              <circle
                cx={series.length > 1 ? 301 : 3}
                cy={
                  top === bottom
                    ? 28
                    : 48 - (42 * (m.prices[good] - bottom)) / (top - bottom)
                }
                r="3"
                fill="#ffda8f"
              />
            </svg>
            <small>
              {m.history.length
                ? m.history.length +
                  "季の値幅　" +
                  money(bottom) +
                  " ～ " +
                  money(top)
                : "初回取引後に価格を記録します"}
            </small>
            <small>
              目標在庫 {num(m.demand[good])}　前季の売買量{" "}
              {num(m.lastVolume[good])}
            </small>
          </div>
          <div className="gw-table gw-heading">
            <span>商品</span>
            <span>単価</span>
            <span>在庫</span>
            <span>今季売買</span>
          </div>
          {goods.map((name, j) => (
            <button
              key={j}
              aria-pressed={j === good}
              className="gw-table"
              onClick={() => selectGood(j)}
            >
              <span>{name}</span>
              <span>{money(m.prices[j])}</span>
              <span className={a.stock[j] < m.demand[j] ? "gw-up" : ""}>
                {num(a.stock[j])}
              </span>
              <span>{num(m.volume[j])}</span>
            </button>
          ))}
          <small>
            赤は目標在庫未満。価格は在庫と生産・消費の需要で変動します。
          </small>
        </>
      )}
      {tab === 1 && (
        <>
          <p>
            施設雇用 {hires}人 ・ 公共事業 {count - hires}人 ・ 求職中{" "}
            {pop.length - count}人
          </p>
          <small>
            季節ごとに契約を更新します。食料が乏しいと農業の募集が増えます。
          </small>
          {names.map((s, k) => {
            const list = buildings.filter((b) => b.k === k);
            if (!list.length) return null;
            const n = list.reduce((t, b) => t + (m.hires[b.i] || 0), 0);
            const capacity = list.reduce((t, b) => t + jobSlots(b), 0);
            return (
              <div key={k} className="gw-job">
                <span>{s}</span>
                <meter
                  value={n}
                  min={0}
                  max={capacity}
                  aria-label={s + "の雇用率"}
                />
                <b>
                  {n} / {capacity}
                </b>
              </div>
            );
          })}
        </>
      )}
      {tab === 2 && (
        <>
          <small>
            住民と公営市場の取引を直近24件まで表示します。金額は住民側の収支です。
          </small>
          {!m.ledger.length && <p>まだ取引がありません。</p>}
          {[...m.ledger].reverse().map((entry, j) => (
            <div key={j} className="gw-trade">
              <div>
                {w.people[entry.person].name} #{entry.person}
                <small>
                  {goods[entry.good]}を{num(entry.qty)}{" "}
                  {entry.sale ? "販売" : "購入"}
                </small>
              </div>
              <b className={entry.sale ? "gw-down" : "gw-up"}>
                {entry.sale ? "+" : "−"}
                {money(entry.paid)}
              </b>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export function ContractDetail({ w, p }: { w: World; p: Person }) {
  const h = p.contract;
  if (!h) return p.dead || p.age < 16 ? null : <p>雇用契約なし</p>;
  const b = w.houses.find((b) => b.i === h.site);
  return (
    <div className="gw-detail">
      <strong>{b ? names[b.k] + " " + address(b.i) : "公共事業"}</strong>
      <small>
        契約開始 {1 + Math.floor(h.since / 24)}年
        {"春夏秋冬"[Math.floor(h.since / 6) % 4]} ・ 賃金 {money(h.wage)} / 勤務
      </small>
      <small>この契約での手取り合計 {money(h.earned)}</small>
    </div>
  );
}

export function HiringDetail({ w, b }: { w: World; b: House }) {
  if (b.k === 0 || b.left) return null;
  const m = w.civs[b.c].market;
  const employees = w.people.filter((p) => p.contract?.site === b.i && !p.dead);
  return (
    <div className="gw-detail">
      <strong>
        雇用 {m.hires[b.i] || 0} / {jobSlots(b)}人
      </strong>
      <small>
        {b.hp <= 20
          ? "休業中 ・ 修理が必要"
          : !employees.length
            ? "次の契約更新で募集"
            : !staffed(w, b)
              ? "在庫充足で生産休止"
              : employees.map((p) => p.name + " #" + p.id).join(" ・ ")}
      </small>
    </div>
  );
}
