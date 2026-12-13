import { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  LockKeyhole,
  Target,
} from "lucide-react";
import { ages, names, tech, type World } from "./sim";
import {
  buildingTech,
  eligible,
  hasTech,
  prerequisites,
  scienceCost,
} from "./research";
import "./research.css";

type Props = { w: World; c: number; focus: (id: number) => void };
const rewards: Record<number, string> = {
  2: "生産効率 +1.5%",
  5: "農業効率 +4%",
  6: "農業効率 +6%",
  7: "農業効率 +4%",
  9: "道路の移動効率 +10%",
  10: "学習量 +1",
  11: "生産効率 +1.5%",
  12: "学習量 +1",
  15: "生産効率 +2%",
  16: "農業効率 +2.5%",
  17: "学習量 +1",
  18: "道路の移動効率 +5%",
  19: "食事の回復量 +1",
  20: "生産効率 +2.5%",
  21: "生産効率 +2.5%",
  22: "道路の移動効率 +25%",
  25: "食事の回復量 +1",
  26: "学習量 +1",
  27: "生産効率 +2.5%",
  28: "道路の移動効率 +10%",
  29: "食事の回復量 +2",
  31: "学習量 +1",
  33: "生産効率 +2.5%",
  34: "農業効率 +5%",
  35: "生産効率 +2.5%",
  36: "学習量 +1",
  37: "学習量 +1",
  38: "道路の移動効率 +10%",
};

export function ResearchPanel({ w, c, focus }: Props) {
  const a = w.civs[c],
    s = a.science;
  const [picked, pick] = useState<{ index: number; c: number } | null>(null);
  const current = s.active < 0 ? tech.length - 1 : s.active;
  const id = picked?.c === c ? picked.index : current,
    age = Math.floor(id / 5);
  const cost = scienceCost(id),
    currentCost = scienceCost(current);
  const learned = hasTech(a, id);
  const show = (index: number) => pick({ index, c });
  const unlocked = names.filter((_, k) => buildingTech[k] === id);
  const missing =
    a.pop < 4
      ? "人口が4人に達すると研究を開始します"
      : a.stock[0] <= a.pop
        ? "備蓄食料が人口を上回ると再開します"
        : a.stock[1] < currentCost.wood || a.stock[2] < currentCost.stone
          ? "発見時に木材と石材を確保してください"
          : null;
  const children = prerequisites.flatMap((row, i) =>
    row.includes(id) ? [i] : [],
  );
  const linked = (list: readonly number[], direction: "from" | "to") => (
    <div className={"rs-links rs-" + direction}>
      {list.length > 0 && (
        <svg viewBox="0 0 20 100" preserveAspectRatio="none" aria-hidden="true">
          {list.map((index, j) => (
            <path
              key={index}
              d={`M0 ${(100 * (j + 0.5)) / list.length} C12 ${(100 * (j + 0.5)) / list.length}, 8 50,20 50`}
              fill="none"
              vectorEffect="non-scaling-stroke"
              stroke={hasTech(a, index) ? "#69d7c0" : "#8aa1b3"}
            />
          ))}
        </svg>
      )}
      {list.length
        ? list.map((index) => (
            <button
              key={index}
              onClick={() => show(index)}
              data-known={hasTech(a, index)}
            >
              {tech[index]}
            </button>
          ))
        : "—"}
    </div>
  );
  return (
    <div className="rs">
      <div className="rs-progress">
        <button onClick={() => pick(null)} aria-label="現在の研究に戻る">
          <FlaskConical size={18} />
          {s.active < 0 ? "全技術を発見" : tech[current]}{" "}
          <span>
            {a.level} / {tech.length}
          </span>
        </button>
        {s.active >= 0 && (
          <>
            <div className="rs-meter">
              <div style={{ width: (100 * a.rp) / currentCost.points + "%" }} />
            </div>
            <div className="rs-info">
              <span>{s.goal < 0 ? "自動研究" : "目標　" + tech[s.goal]}</span>
              <span>
                研究点 {Math.floor(a.rp)} / {currentCost.points}
              </span>
            </div>
            {missing && <small>{missing}</small>}
          </>
        )}
      </div>
      <div className="rs-era">
        <button
          aria-label="前の時代"
          disabled={age === 0}
          onClick={() => show((age - 1) * 5)}
        >
          <ChevronLeft size={18} />
        </button>
        <strong>{ages[age]}</strong>
        <button
          aria-label="次の時代"
          disabled={age === 7}
          onClick={() => show((age + 1) * 5)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="rs-topics">
        {tech.slice(age * 5, age * 5 + 5).map((label, k) => {
          const index = age * 5 + k,
            known = hasTech(a, index);
          const Icon = known
            ? CheckCircle2
            : index === s.goal
              ? Target
              : index === s.active
                ? FlaskConical
                : eligible(a, index)
                  ? BookOpen
                  : LockKeyhole;
          return (
            <button
              key={index}
              aria-pressed={id === index}
              data-known={known}
              onClick={() => show(index)}
            >
              <Icon size={14} />
              {label}
            </button>
          );
        })}
      </div>
      <div className="rs-branch">
        <div className="rs-labels">
          <small>前提技術</small>
          <small>選択中</small>
          <small>派生技術</small>
        </div>
        <div className="rs-tree">
          {linked(prerequisites[id], "from")}
          <strong>{tech[id]}</strong>
          {linked(children, "to")}
        </div>
      </div>
      <div className="rs-details">
        <div className="rs-info">
          <b>
            {learned
              ? "発見済み"
              : eligible(a, id)
                ? "研究可能"
                : "前提条件あり"}
          </b>
          {!learned && (
            <span>
              {Math.floor(s.points[id])}/{cost.points} 点　木 {cost.wood}　石{" "}
              {cost.stone}
            </span>
          )}
        </div>
        {cost.minimum > a.level && (
          <small>発見数があと{cost.minimum - a.level}件必要です。</small>
        )}
        {unlocked.length > 0 && <div>建築解禁　{unlocked.join("・")}</div>}
        <div>{rewards[id] || "技術力 +1 ・ 生産効率が向上"}</div>
      </div>
      <div className="rs-actions">
        <button
          disabled={learned || s.goal === id || !a.pop}
          onClick={() => {
            focus(id);
            pick(null);
          }}
        >
          <Target size={15} />
          {s.goal === id ? "目標に設定中" : "優先する"}
        </button>
        <button
          disabled={s.goal < 0 || !a.pop}
          onClick={() => {
            focus(-1);
            pick(null);
          }}
        >
          自動に戻す
        </button>
      </div>
      <small>
        目標の前提技術も自動で研究します。切り替えても研究点は残ります。学校・学者・書物が研究を加速します。
      </small>
      <small>同盟からの研究点　{Math.floor(s.shared)}</small>
    </div>
  );
}
