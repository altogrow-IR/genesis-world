import { Route, Truck } from "lucide-react";
import { goods, type World } from "./sim";
import "./routes.css";
export function RoutesPanel({
  w,
  c,
  start,
}: {
  w: World;
  c: number;
  start: () => void;
}) {
  const tiles = Object.values(w.routes.tiles),
    bridges = tiles.filter((t) => t === 2).length;
  return (
    <div className="routes">
      <h3>
        <Route size={19} /> 街道と橋
      </h3>
      <div className="row">
        <span>全域の整備区画</span>道路 {tiles.length - bridges}　橋 {bridges}
      </div>
      <p>
        集落から指定した陸地まで最短費用の道を敷きます。川や湖には自動で橋が架かります。整備した道では住民の移動速度が上がります。
      </p>
      <div className="row">
        <span>道路 1区画</span>木材 1　石材 1
      </div>
      <div className="row">
        <span>橋 1区画</span>木材 4　石材 2
      </div>
      <button onClick={start} disabled={!w.civs[c].pop}>
        <Route size={16} />
        {w.civs[c].name}から道を敷く
      </button>
      <h3>
        <Truck size={19} /> 交易便
      </h3>
      <div className="row">
        <span>輸送中 {w.routes.cargo.length}便</span>累計到着{" "}
        {w.routes.delivered}便
      </div>
      {w.routes.cargo.map((s) => (
        <article key={s.id}>
          <small>
            {w.civs[s.from].name} → {w.civs[s.to].name}
          </small>
          <div className="row">
            {goods[s.good]} {s.qty.toFixed(2)}
            <b>
              {s.delayed
                ? "通行止め"
                : s.at + " / " + (s.route.length - 1) + "区画"}
            </b>
          </div>
          <progress value={s.at} max={Math.max(1, s.route.length - 1)} />
        </article>
      ))}
      <p>
        初めての交易で両文明が資材を折半し、街道を整備します。代金は出発時に支払い、荷物は到着時に在庫に加わります。
      </p>
    </div>
  );
}
