import { BookOpen, Handshake, Landmark, Sprout, Store } from "lucide-react";
import { year, type World } from "./sim";
import {
  governments,
  governmentName,
  cultures,
  scienceBonus,
  wealthTax,
  impediment,
  negotiationSeasons,
} from "./politics";
import "./politics.css";

export function PoliticsPanel({
  w,
  c,
  choose,
}: {
  w: World;
  c: number;
  choose: (id: number) => void;
}) {
  const a = w.civs[c],
    b = w.civs[1 - c],
    u = w.union,
    s = a.society;
  if (!a.pop) return <p>住民がいないため、政治と外交は停止中です。</p>;
  const g = governments[s.government];
  const bonus = Math.round((scienceBonus(w, c) - 1) * 100);
  const delay = Math.ceil(Math.max(0, s.envoyUntil - w.t) / 6);
  const obstacle = impediment(w);
  const incomes = u.transfer * (c === 0 ? -1 : 1);
  const strengths = s.culture.map(Math.floor);
  const remainders = s.culture
    .map((n, i) => [i, n - strengths[i]])
    .sort((x, y) => y[1] - x[1]);
  const remaining = 100 - strengths.reduce((x, y) => x + y, 0);
  for (let k = 0; k < remaining; k++) strengths[remainders[k][0]]++;
  return (
    <article className="politics">
      <h3>
        <Landmark size={18} />
        {a.name}
        {u.active ? "州" : ""}の政治
      </h3>
      <div className="politics-rule">
        <b>{governmentName(a)}</b>
        <button
          aria-pressed={s.automatic}
          onClick={() => choose(4)}
          disabled={s.automatic}
        >
          {s.automatic ? "自動統治中" : "自動統治に戻す"}
        </button>
      </div>
      <p>
        {g.effect}。季節ごとの資産税は{Math.round(wealthTax(w, c) * 100)}%です。
        {s.automatic
          ? "4年ごとに政体を再検討します。"
          : "自動統治を再開するまで政体が続きます。"}
      </p>
      <div className="politics-regimes">
        {governments.map((value, id) => (
          <button
            key={value.name}
            disabled={a.level < value.level}
            aria-pressed={!s.automatic && s.government === id}
            title={value.effect}
            onClick={() => choose(id)}
          >
            <b>{value.name}</b>
            <small>
              {a.level < value.level
                ? "技術 " + value.level + " から"
                : value.effect}
            </small>
          </button>
        ))}
      </div>
      <h3>
        <BookOpen size={18} />
        文化の傾向
      </h3>
      <div className="politics-profile">
        {[Sprout, Store, BookOpen].map((Icon, j) => (
          <div key={j}>
            <span>
              <Icon size={14} />
              {cultures[j]}
            </span>
            <b>{strengths[j]}%</b>
            <i>
              <i style={{ width: strengths[j] + "%" }} />
            </i>
          </div>
        ))}
      </div>
      <p>
        農場・交易量・教育施設で文化が変化します。研究補正は政体と文化
        {u.active ? "、連邦" : ""}を合わせて +{bonus}% です。
      </p>
      {!!b?.pop && (
        <>
          <h3>
            <Handshake size={18} />
            {u.active ? "連邦財政" : b.name + "との交渉"}
          </h3>
          {u.active ? (
            <div className="politics-union">
              <p>
                {year(u.formed)}
                年に統合。両州は共通の資産税を採用し、毎季、人口に応じて国庫を再配分します。
              </p>
              <div className="row">
                <span>連邦全体の人口</span>
                <b>{a.pop + b.pop} 人</b>
              </div>
              <div className="row">
                <span>連邦全体の国庫</span>
                <b>{(a.bank + b.bank).toFixed(1)}</b>
              </div>
              <div className="row">
                <span>今季の州間移転</span>
                <b>
                  {incomes > 0 ? "+" : ""}
                  {incomes.toFixed(2)}
                </b>
              </div>
              <p>技術が遅れている州の研究補正に15%を加算します。</p>
            </div>
          ) : (
            <>
              <button
                className="politics-envoy"
                disabled={!!delay || a.bank < 8 || w.relation === 100}
                onClick={() => choose(5)}
              >
                {delay
                  ? "次の使節派遣まで " + delay + " 季"
                  : "使節を派遣　国庫 −8　友好度 +9"}
              </button>
              <div className="politics-negotiation">
                <div className="row">
                  <b>連邦結成の協議</b>
                  <span>
                    {u.talks} / {negotiationSeasons} 季
                  </span>
                </div>
                <p>
                  {obstacle ||
                    "協議4季で手動統合できます。独立維持を選ばなければ16季で自動統合します。"}
                </p>
                <p>
                  統合後は友好度が100に固定され、資産税は23%で共通になります。連邦の解散は住民がいなくなったときのみです。
                </p>
                <div className="politics-regimes">
                  <button
                    disabled={!!obstacle || u.talks < 4}
                    onClick={() => choose(6)}
                  >
                    連邦を結成
                  </button>
                  <button aria-pressed={u.autonomy} onClick={() => choose(7)}>
                    {u.autonomy ? "再検討する" : "独立を維持"}
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </article>
  );
}
