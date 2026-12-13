import { FamilyTree } from "./FamilyTree";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Moon,
  Users,
  Wheat,
  Trees,
  Mountain,
  Coins,
  Settings,
  Save,
  BookOpen,
  Play,
  Pause,
  Plus,
  Minus,
  Compass,
  Layers,
  Landmark,
  Hammer,
  Sparkles,
  ChartNoAxesCombined,
  ScrollText,
  FlaskConical,
  Sun,
  CloudRain,
  Flag,
  X,
  ChevronRight,
} from "lucide-react";
import {
  create,
  terrain,
  xx,
  zz,
  year,
  season,
  plans,
  goods,
  ages,
  names,
  jobs,
  isNight,
  idx,
  temperature,
  challenge,
  type Person,
  powers,
  type World,
} from "./sim";
import { scene, colors, tint } from "./scene";
import { save, read, encode, decode } from "./save";
import "./style.css";
import { EconomyPanel, ContractDetail, HiringDetail } from "./EconomyPanel";
import { ResearchPanel } from "./ResearchPanel";
import { RoutesPanel } from "./RoutesPanel";
import { PoliticsPanel } from "./PoliticsPanel";
import { canBuild, requirement } from "./research";
import { governmentName, wealthTax } from "./politics";
import { Soundscape, savedMix, type Mix } from "./audio";
import {
  Route,
  Volume2,
  VolumeX,
  ChevronLeft,
  Check,
  ShieldCheck,
} from "lucide-react";
const soundtrack = new Soundscape();
const groups = [
  ["建築", "街道と橋"],
  ["文明", "政治と外交"],
  ["経済", "市場と雇用", "資源", "物流"],
  ["住民", "人口統計"],
];
let session = 0;

const worker = new Worker(new URL("./worker.ts", import.meta.url), {
  type: "module",
});
let view: ReturnType<typeof scene>,
  map = terrain("Eden"),
  simMs = 0,
  error = "";
const tabs = ["神の力", "建築", "住民", "文明", "研究", "経済", "歴史"];
const icons = [
  Sparkles,
  Hammer,
  Users,
  Landmark,
  FlaskConical,
  ChartNoAxesCombined,
  ScrollText,
];
const layers = [
  "自然地形",
  "人口密度",
  "肥沃度",
  "資源分布",
  "文明の領土",
  "幸福度",
  "経済活動",
];
const fmt = (n: number) => Math.floor(n).toLocaleString("ja-JP");
const download = (data: string, name: string) => {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(new Blob([data]));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
function App() {
  const [quality, Quality] = useState(Number(localStorage.graphics) || 0),
    [mix, MixState] = useState(savedMix),
    [muted, Mute] = useState(localStorage.muted === "1"),
    [offset, Offset] = useState(0),
    [search, Search] = useState("");
  const [w, W] = useState(() => create()),
    [panel, P] = useState(""),
    [c, C] = useState(0),
    [pid, PID] = useState(0),
    [tile, I] = useState(0),
    [speed, S] = useState(1),
    [layer, L] = useState(0),
    [msg, M] = useState(""),
    [tool, T] = useState<{ power: boolean; k: number; road?: boolean } | null>(
      null,
    ),
    [worlds, List] = useState<string[]>([]),
    [seed, Seed] = useState(""),
    [hard, H] = useState(false),
    [graph, G] = useState(1),
    [dev, D] = useState(false),
    [ready, Ready] = useState(false);
  const current = useRef(w),
    mini = useRef<HTMLCanvasElement>(null),
    click = useRef((i: number, j: number) => {});
  const a = w.civs[c],
    people = w.people.filter((p) => !p.dead && p.c === c),
    p = w.people[pid],
    b = w.houses.find(
      (b) => Math.hypot(xx(b.i) - xx(tile), zz(b.i) - zz(tile)) < 1.45,
    ),
    m = map[tile];
  const stats = view?.stats(),
    era = (l: number) => ages[Math.min(7, Math.floor(l / 5))];
  const group = groups.find((g) => g.includes(panel));
  function open(s: string) {
    Offset(0);
    Search("");

    P(s);
    T(null);
    if (s === "ワールド選択") read().then(List).catch(fail);
  }
  function fail(e: any) {
    error = String(e);
    M(error);
  }
  function show(id: number) {
    PID(id);
    P("住民詳細");
  }
  function load(next: World) {
    view.reset();
    session++;
    current.current = next;
    W(next);
    C(0);
    PID(0);
    I(0);
    L(0);
    open("");
    S(1);
    worker.postMessage({ world: next, speed: 1, session });
    view.center();
    localStorage.active = next.seed;
    Ready(true);
  }
  click.current = (i, j) => {
    I(i);
    if (tool) {
      worker.postMessage({ ...tool, c, i });
      T(null);
      return;
    }
    if (j >= 0) {
      C(w.people[j].c);
      show(j);
      return;
    }
    const h = w.houses.find(
      (h) => Math.hypot(xx(h.i) - xx(i), zz(h.i) - zz(i)) < 1.45,
    );
    if (h) C(h.c);
    open("土地の情報");
  };
  useEffect(() => {
    view = scene(document.querySelector("#map")!, (i, j) =>
      click.current(i, j),
    );
    worker.onmessage = ({ data }) => {
      if (data.session !== session) return;
      const people = current.current.people.slice();
      for (const p of data.updates as Person[]) people[p.id] = p;
      const next: World = { ...data.state, people };
      current.current = next;
      W(next);
      worker.postMessage({ ack: session });
      if (data.msg) M(data.msg);
      if (data.ms != null) simMs = data.ms;
    };
    worker.onerror = (e) => fail(e.message);
    if (localStorage.active)
      read(localStorage.active, () => M("予備のセーブから復旧しました"))
        .then(load)
        .catch((e) => {
          fail(e);
          open("ワールド選択");
        });
    else {
      load(w);
      save(w).catch(fail);
    }
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") open("");
      if (e.code === "Space") {
        e.preventDefault();
        S((v) => (v ? 0 : 1));
      }
    };
    window.addEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const persist = () => save(current.current).catch(fail),
      timer = setInterval(persist, 20000);
    const hide = () => {
      if (document.hidden) persist();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [ready]);
  useEffect(() => {
    if (ready)
      worker.postMessage({
        speed: ["タイトル", "ワールド作成", "ワールド選択"].includes(panel)
          ? 0
          : speed,
      });
  }, [speed, ready, panel]);
  useEffect(() => {
    soundtrack.update(w);
    map = view.update(w, layer);
    const ctx = mini.current!.getContext("2d")!;
    if (
      w.t % 6 !== 0 &&
      mini.current?.dataset.stamp ===
        w.seed + ":" + w.routes.version + ":" + Object.keys(w.edits).length
    )
      return;
    mini.current!.dataset.stamp =
      w.seed + ":" + w.routes.version + ":" + Object.keys(w.edits).length;
    map.forEach((m, i) => {
      ctx.fillStyle = tint(m);
      ctx.fillRect(i % 96, Math.floor(i / 96), 1, 1);
    });
    ctx.fillStyle = "#ffcf83";
    for (const key in w.routes.tiles)
      ctx.fillRect(+key % 96, Math.floor(+key / 96), 1, 1);
    w.civs.forEach((a, j) => {
      ctx.fillStyle = "white";
      ctx.fillRect(a.x + 45, a.z + 45, 6, 6);
      ctx.fillStyle = colors[j];
      ctx.fillRect(a.x + 46, a.z + 46, 4, 4);
    });
  }, [w, layer]);
  useEffect(() => {
    const id = setTimeout(() => M(""), 3200);
    return () => clearTimeout(id);
  }, [msg]);
  function chime(e: React.MouseEvent) {
    if (muted) return;
    soundtrack.start();
    if ((e.target as Element).closest("button")) soundtrack.click();
  }
  function setAudio(next: Mix, off = false) {
    MixState(next);
    Mute(off);
    localStorage.muted = off ? "1" : "0";
    if (!off) soundtrack.start();
    soundtrack.set(off ? { music: 0, effects: 0, nature: 0 } : next);
    localStorage.genesisMix = JSON.stringify(next);
  }
  function zoomResult(i: number) {
    view.center(xx(i), zz(i));
    zoom(2);
    open("");
  }
  function zoom(v: number) {
    view.cam.zoom = Math.min(6, Math.max(0.58, view.cam.zoom * v));
    view.cam.updateProjectionMatrix();
  }
  const row = (l: string, v: React.ReactNode) => (
    <div className="row" key={l}>
      <span>{l}</span>
      <strong>{v}</strong>
    </div>
  );
  const button = (l: string, f: () => void) => (
    <button key={l} onClick={f}>
      {l}
    </button>
  );
  const relatives = (ids: number[]) =>
    ids.length
      ? ids.map((j) =>
          button(
            w.people[j].name + " #" + j + (w.people[j].dead ? " †" : ""),
            () => show(j),
          ),
        )
      : "—";
  const menu = (s: string) => button(s, () => open(s));
  const log = w.events.slice(panel === "歴史" ? 0 : -3).reverse();
  const visible =
    panel === "住民"
      ? people.filter((p) =>
          (p.name + " " + p.id + " " + jobs[p.job] + " " + p.action).includes(
            search.trim(),
          ),
        )
      : [];
  const goals = w.hard ? challenge(w) : [];
  const pages = (total: number) => (
    <div className="paginator">
      <button disabled={offset < 30} onClick={() => Offset(offset - 30)}>
        <ChevronLeft size={15} />
      </button>
      <span>
        {total ? offset + 1 : 0}〜{Math.min(total, offset + 30)} / {total}
      </span>
      <button
        disabled={offset + 30 >= total}
        onClick={() => Offset(offset + 30)}
      >
        <ChevronRight size={15} />
      </button>
    </div>
  );
  const nowTemp = temperature(w, map[idx(a.x, a.z)]);

  const data = a.chart.map((d) => d[graph]),
    max = Math.max(1, ...data);
  const manual = async () => {
    if (!ready) return;
    await save(current.current);
    M("保存しました");
  };
  return (
    <main onClickCapture={chime}>
      <div id="map" />
      {w.civs.map(
        (v, j) =>
          v.pop > 0 && (
            <button
              id={"tag" + j}
              className="tag"
              key={j}
              onClick={() => {
                C(j);
                open("文明");
              }}
            >
              <Flag size={15} fill={colors[j]} color={colors[j]} />
              {v.name}
              <span>
                <Users size={13} />
                {v.pop}
              </span>
            </button>
          ),
      )}
      <button className="brand glass" onClick={() => open("タイトル")}>
        <svg
          width="48"
          height="48"
          viewBox="0 0 60 60"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <circle cx="30" cy="30" r="23" />
          <path d="M3 40L20 19 29 30 37 22 57 40H3ZM13 40L30 14 47 40M30 1V10M17 45H43M23 49H37" />
          <circle cx="30" cy="9" r="3" fill="currentColor" />
        </svg>
        <div>
          GENESIS<small>WORLD</small>
        </div>
      </button>
      <div className="resources glass">
        {[Users, Wheat, Trees, Mountain, Coins].map((Icon, i) => (
          <button
            key={i}
            onClick={() => open(["住民", "資源", "資源", "資源", "経済"][i])}
          >
            <Icon
              color={["#a5dbff", "#ffcf68", "#77d992", "#c1cbda", "#ffdc70"][i]}
            />
            <div>
              <small>{["人口", "食料", "木材", "石材", "国庫"][i]}</small>
              {fmt([a.pop, ...a.stock.slice(0, 3), a.bank][i])}
            </div>
          </button>
        ))}
      </div>
      <div className="options glass">
        <button title="チュートリアル" onClick={() => open("チュートリアル")}>
          <BookOpen />
        </button>
        <button title="保存" onClick={() => manual().catch(fail)}>
          <Save />
        </button>
        <button title="設定" onClick={() => open("設定")}>
          <Settings />
        </button>
      </div>
      <div className="date glass">
        <div>
          {w.weather === "雨" ? (
            <CloudRain />
          ) : isNight(w) ? (
            <Moon />
          ) : (
            <Sun color="#ffda78" />
          )}
          <b>
            {year(w.t)} 年　{"春夏秋冬"[season(w)]}
          </b>
          <span>
            {w.weather}　{nowTemp}°C
          </span>
        </div>
        <div className="time">
          {[0, 1, 2, 5, 10, 100].map((v) => (
            <button
              className={v === speed ? "active" : ""}
              key={v}
              title={v ? v + "倍速" : "停止"}
              onClick={() => S(v)}
            >
              {v === 0 ? (
                <Pause size={15} fill="currentColor" />
              ) : v === 1 ? (
                <>
                  <Play size={12} fill="currentColor" />
                  1×
                </>
              ) : (
                v + "×"
              )}
            </button>
          ))}
        </div>
      </div>
      {w.hard && (
        <button className="challenge glass" onClick={() => open("達成条件")}>
          <ShieldCheck size={16} />
          {w.result ||
            "目標 " + goals.filter((g) => g.ok).length + " / " + goals.length}
          　神力 {w.mana}
        </button>
      )}
      <div className="tools glass">
        <button title="視点を戻す" onClick={() => view.center()}>
          <Compass color="#f6d590" />
        </button>
        <button title="拡大" onClick={() => zoom(1.3)}>
          <Plus />
        </button>
        <button title="縮小" onClick={() => zoom(1 / 1.3)}>
          <Minus />
        </button>
        <button title="地図表示" onClick={() => open("地図表示")}>
          <Layers />
        </button>
      </div>
      <div className="minimap glass">
        <canvas
          width="96"
          height="96"
          ref={mini}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            view.center(
              ((e.clientX - r.left) * 96) / r.width - 48,
              ((e.clientY - r.top) * 96) / r.height - 48,
            );
          }}
        />
        <div>N</div>
      </div>
      <button className="history glass" onClick={() => open("歴史")}>
        <header>
          <ScrollText size={18} />
          世界の記録
          <ChevronRight size={16} />
        </header>
        {log.slice(0, 3).map(([t, s], i) => (
          <div key={i}>
            <small>{year(t)}年</small>
            {s}
          </div>
        ))}
      </button>
      <nav className="glass">
        {icons.map((Icon, i) => (
          <button
            key={i}
            className={tabs[i] === panel ? "chosen" : ""}
            onClick={() => open(panel === tabs[i] ? "" : tabs[i])}
          >
            <Icon
              color={
                [
                  "#f4ca77",
                  "#e7ad74",
                  "#92d6fa",
                  "#ffe2a7",
                  "#a8e0be",
                  "#80cee1",
                  "#dec4f7",
                ][i]
              }
            />
            {tabs[i]}
          </button>
        ))}
      </nav>
      {(msg || tool || layer > 0) && (
        <button
          className="notice glass"
          onClick={() => {
            T(null);
            M("");
            L(0);
          }}
        >
          {msg ||
            (tool
              ? (tool.road
                  ? "街道と橋"
                  : (tool.power ? powers : names)[tool.k]) +
                " ・ 地図で場所を選択　×"
              : layer
                ? layers[layer] + "　×"
                : "")}
        </button>
      )}
      {dev && (
        <pre className="glass">
          {stats?.fps} FPS　描画 {stats?.ms.toFixed(2)} ms　演算{" "}
          {simMs.toFixed(2)} ms
          <br />
          住民 {w.people.filter((p) => !p.dead).length} 棟数 {w.houses.length}{" "}
          資源 {fmt(a.stock.reduce((x, y) => x + y))}
          <br />
          経路要求 {w.paths}（街道 {w.routes.requests}） イベント {w.count}
          <br />
          {Object.entries(Object.groupBy(people, (p) => p.action)).map(
            ([s, l]) => s + l!.length + " ",
          )}
          <br />
          {error}
        </pre>
      )}
      {panel && (
        <aside className="glass" key={panel === "家系図" ? panel + pid : panel}>
          <header>
            <span>{panel}</span>
            <button title="閉じる" onClick={() => open("")}>
              <X />
            </button>
          </header>
          {group && (
            <div className="subnav">
              {group.map((s) => (
                <button
                  className={s === panel ? "current" : ""}
                  key={s}
                  onClick={() => open(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          {(group || ["研究", "神の力"].includes(panel)) && (
            <section>
              {w.civs.map((v, j) => (
                <button
                  key={j}
                  className={c === j ? "active" : ""}
                  onClick={() => {
                    C(j);
                    Offset(0);
                  }}
                >
                  {v.name}
                </button>
              ))}
            </section>
          )}
          {panel === "達成条件" && (
            <>
              <h3>{w.result || "100年の繁栄"}</h3>
              <p>
                100年経過時に全条件を同時に達成しましょう。
                {w.goal === "legacy"
                  ? "旧版の人口目標を引き継いでいます。"
                  : "各地域の建物をタップして増築できます。研究や外交を調整し、食料を確保しましょう。"}
              </p>
              {goals.map((g) =>
                row(
                  g.label,
                  <>
                    {g.ok && <Check size={14} color="#77d992" />} {g.value} /{" "}
                    {g.target}
                  </>,
                ),
              )}
              {w.result ? (
                <p>
                  {
                    w.events.find(
                      ([t, s]) => t === 2400 && s.startsWith(w.result),
                    )?.[1]
                  }
                  <br />
                  一覧は現在値です。
                </p>
              ) : (
                row("残り", Math.ceil((2400 - w.t) / 6) + "季")
              )}
              {menu("研究")}
              {menu("政治と外交")}
            </>
          )}
          {panel === "タイトル" && (
            <>
              <h1>GENESIS WORLD</h1>
              <p>文明創造シミュレーション</p>
              {button("世界に戻る", () => open(""))}
              {menu("ワールド作成")}
              {menu("ワールド選択")}
              {menu("チュートリアル")}
            </>
          )}
          {panel === "ワールド作成" && (
            <>
              <p>シードがワールド名になります。</p>
              <input
                placeholder="シードを入力"
                maxLength={40}
                value={seed}
                onChange={(e) => Seed(e.target.value)}
              />
              <section>
                {["サンドボックス", "チャレンジ"].map((s, j) => (
                  <button
                    key={s}
                    className={+hard === j ? "active" : ""}
                    onClick={() => H(!!j)}
                  >
                    {s}
                  </button>
                ))}
              </section>
              <p>
                {hard
                  ? "100年後に世界人口100、各地域で増築・技術28・1人分の備蓄10、友好度70を目指します。神力は100。"
                  : "神の力を自由に使えます。"}
              </p>
              {button("創造する", async () => {
                const key = seed.trim() || Date.now().toString();
                try {
                  await manual();
                  if ((await read()).includes(key))
                    return M("使用済みのシードです");
                  const next = create(key, hard);
                  await save(next);
                  load(next);
                } catch (e) {
                  fail(e);
                }
              })}
            </>
          )}
          {panel === "ワールド選択" && (
            <>
              {worlds.map((s) =>
                button(s, async () => {
                  try {
                    if (ready && s !== w.seed) await manual();
                    load(
                      await read(s, () => M("予備のセーブから復旧しました")),
                    );
                  } catch (e) {
                    fail(e);
                  }
                }),
              )}
              {menu("ワールド作成")}
            </>
          )}
          {panel === "設定" && (
            <>
              <p>
                ワールド　{w.seed} ・ {w.hard ? "チャレンジ" : "サンドボックス"}
              </p>
              {button("今すぐ保存", () => manual().catch(fail))}
              {menu("タイトル")}
              {menu("ワールド作成")}
              {menu("ワールド選択")}
              {menu("チュートリアル")}
              <h3>画質</h3>
              <section>
                {["自動", "高画質", "軽量"].map((s, j) => (
                  <button
                    key={j}
                    className={quality === j ? "active" : ""}
                    onClick={() => {
                      view.quality(j);
                      Quality(j);
                    }}
                  >
                    {s}
                  </button>
                ))}
              </section>
              <div className="row">
                <h3>サウンド</h3>
                <button onClick={() => setAudio(mix, !muted)}>
                  {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                  {muted ? "消音中" : "再生中"}
                </button>
              </div>
              {(["music", "nature", "effects"] as (keyof Mix)[]).map((k, j) => (
                <label className="mixer" key={k}>
                  {["BGM", "環境音", "効果音"][j]}
                  <input
                    aria-label={k}
                    type="range"
                    value={mix[k]}
                    onChange={(e) =>
                      setAudio({ ...mix, [k]: Number(e.target.value) })
                    }
                  />
                  <b>{mix[k]}</b>
                </label>
              ))}
              <h3>データ管理</h3>
              {button("開発者モード " + (dev ? "ON" : "OFF"), () => D(!dev))}
              {button("セーブを書き出す", () =>
                download(encode(w), "genesis.sav"),
              )}
              <p>セーブを読み込む</p>
              <input
                type="file"
                onChange={async (e) => {
                  try {
                    const file = e.target.files?.[0];
                    if (file) {
                      const next = decode(await file.text());
                      if ((await read()).includes(next.seed)) {
                        if (!confirm("同名ワールドを上書きしますか？")) return;
                      }
                      if (ready && current.current.seed !== next.seed)
                        await save(current.current);
                      await save(next);
                      load(next);
                    }
                  } catch (e) {
                    fail(e);
                  }
                }}
              />
              {dev &&
                button("状態・統計 JSON", () =>
                  download(JSON.stringify({ w, stats, simMs }), "stats.json"),
                )}
            </>
          )}
          {panel === "チュートリアル" && (
            <>
              <h3>01　世界を眺める</h3>
              <p>
                左ドラッグで移動、右ドラッグで回転、ホイールまたはピンチで拡大。左上で時間を止められます。
              </p>
              <h3>02　住民を見守る</h3>
              <p>
                旗で文明を選び、住民から個人の行動や家族を確認。上部の資源は選択中の文明の備蓄です。
              </p>
              <h3>03　発展を助ける</h3>
              <p>
                食料不足には豊穣、住宅不足には建築を選んで地図をタップ。神の力のうち地形・動物は指定地点、災害は指定地点から周囲に広がります。祝福は選択中の文明に作用します。
              </p>
              <h3>04　街道と社会</h3>
              <p>
                建築の「街道と橋」から目的地を指定します。経済の「市場と雇用」で品目の価格と取引履歴を、物流で到着状況を確認できます。
              </p>
              <p>
                研究で目標を指定すると前提技術から着手します。文明の「政治と外交」では政体の選択や連邦の結成ができます。
              </p>
              <p>20秒ごとに自動保存。設定から世界を作成できます。</p>
              {menu("ワールド作成")}
            </>
          )}
          {panel === "地図表示" &&
            layers.map((s, i) =>
              button(s, () => {
                L(i);
                open("");
              }),
            )}
          {panel === "神の力" && (
            <>
              <p>
                {w.hard
                  ? "神力 " + w.mana + " ／ 各10消費"
                  : "サンドボックス ・ 回数無制限"}
              </p>
              {w.hazards.map((h, i) => (
                <button
                  className="item"
                  key={i}
                  onClick={() => zoomResult(h.i)}
                >
                  {h.name} ・ {h.cells.length}区画　被災地へ
                </button>
              ))}
              {powers.map((s, k) =>
                button(s, () => {
                  T({ power: true, k });
                  P("");
                }),
              )}
            </>
          )}
          {(panel === "街道と橋" || panel === "物流") && (
            <RoutesPanel
              w={w}
              c={c}
              start={() => {
                T({ power: false, k: -1, road: true });
                P("");
              }}
            />
          )}
          {panel === "市場と雇用" && <EconomyPanel w={w} c={c} />}
          {panel === "建築" &&
            plans.map((v, k) => (
              <button
                className="item"
                key={k}
                disabled={
                  !canBuild(a, k) ||
                  a.stock[1] < v.wood ||
                  a.stock[2] < v.stone ||
                  a.bank < v.cost
                }
                onClick={() => {
                  T({ power: false, k });
                  P("");
                }}
              >
                {v.name}　{!canBuild(a, k) ? "🔒 " + requirement(k) : ""}
                <small>
                  木 {v.wood}　石 {v.stone}　金 {v.cost}　工数 {v.time}
                </small>
              </button>
            ))}
          {panel === "土地の情報" && m && (
            <>
              {b && (
                <>
                  <h3>
                    {names[b.k]} Lv.{b.lv}
                  </h3>
                  <HiringDetail w={w} b={b} />
                  {b.k === 1 &&
                    row("作物の成長", fmt((b.crop ?? 0.4) * 100) + "%")}
                  {row("耐久度", fmt(b.hp))}
                  {row("残り工数", b.left)}
                  {row("維持費", plans[b.k].upkeep)}
                  {row("生産", goods[plans[b.k].out] || "—")}
                  {button("増築 ・ 木20 技術" + b.lv * 4, () =>
                    worker.postMessage({ up: w.houses.indexOf(b) }),
                  )}
                </>
              )}
              <h3>
                {m.kind}　({xx(tile)}, {zz(tile)})
              </h3>
              {row("気温", temperature(w, m) + "°C")}
              {w.routes.tiles[tile] &&
                row("交通", w.routes.tiles[tile] === 2 ? "橋" : "道路")}
              {row("標高", m.y.toFixed(1))}
              {row("肥沃度", fmt(m.fert * 100) + "%")}
              {row("湿度", fmt(m.wet * 100) + "%")}
              {row("鉱物", m.ore)}
              {row("動物", m.animals)}
              {menu("建築")}
              {menu("神の力")}
            </>
          )}
          {panel === "住民" && (
            <>
              <input
                aria-label="住民を検索"
                placeholder="名前・ID・職業・行動で検索"
                value={search}
                onChange={(e) => {
                  Search(e.target.value);
                  Offset(0);
                }}
              />
              {pages(visible.length)}
              {visible.slice(offset, offset + 30).map((v) => (
                <button className="item" key={v.id} onClick={() => show(v.id)}>
                  {v.name}　{fmt(v.age)}歳　{jobs[v.job]} ・ {v.action}
                </button>
              ))}
            </>
          )}
          {panel === "住民詳細" && p && (
            <>
              <h3>
                {p.name} #{p.id}　{fmt(p.age)}歳 {p.dead ? "†" : ""}
              </h3>
              <p>
                {w.civs[p.c].name} ・ {jobs[p.job]} ・{" "}
                {["勤勉", "社交的", "好奇心旺盛"][p.trait]}
              </p>
              <h3>{p.action}</h3>
              <p>{p.reason}</p>
              <ContractDetail w={w} p={p} />
              {row("健康", fmt(p.hp))}
              {row("空腹", fmt(p.hunger))}
              {row("疲労", p.tired | 0)}
              {row("幸福度", fmt(p.happy))}
              {row("所持金", p.cash.toFixed(2))}
              {row("技能 / 知識", fmt(100 * p.skill) + " / " + fmt(p.know))}
              <p>{p.log.join(" → ")}</p>
              {button("位置を表示", () => {
                view.center(p.x, p.z);
                zoom(3);
                open("");
              })}
              {menu("家系図")}
              {menu("住民")}
            </>
          )}
          {panel === "家系図" && p && (
            <>
              <FamilyTree
                w={w}
                person={p}
                select={PID}
                details={() => show(p.id)}
              />
              <h3>兄弟姉妹</h3>
              {relatives(
                [...new Set(p.parents.flatMap((j) => w.people[j].kids))].filter(
                  (j) => j !== pid,
                ),
              )}
              <h3>孫</h3>
              {relatives([...new Set(p.kids.flatMap((j) => w.people[j].kids))])}
              <h3>親しい人</h3>
              {p.ties.map((t) =>
                button(w.people[t.id].name + " ・ 親密度 " + t.bond, () =>
                  show(t.id),
                ),
              )}
              <h3>最近の交流</h3>
              {relatives(p.friend < 0 ? [] : [p.friend])}
            </>
          )}
          {panel === "人口統計" && (
            <>
              {jobs.map((s, j) =>
                row(s, people.filter((p) => p.job === j).length),
              )}
              {row("累計出生（世界）", w.stats[2])}
              {row("累計死亡（世界）", w.stats[0])}
              {row("累計移住（世界）", w.stats[1])}
              {menu("住民")}
            </>
          )}
          {panel === "文明" && (
            <>
              {w.civs.map((v, j) => (
                <article key={j}>
                  <h3>
                    {v.name} ・ {v.pop ? era(v.level) : "滅亡"}
                  </h3>
                  {row("政体", governmentName(v))}
                  {row("人口", v.pop)}
                  {row("建築物", w.houses.filter((h) => h.c === j).length)}
                  {row("領土半径", v.radius.toFixed(1))}
                  {row("技術", v.level)}
                  {row("国庫", fmt(v.bank))}
                </article>
              ))}
              {menu("政治と外交")}
              {menu("研究")}
              {button("集落へ", () => {
                view.center(a.x, a.z);
                open("");
              })}
            </>
          )}
          {panel === "政治と外交" && (
            <>
              {row(
                "関係",
                w.union.active
                  ? "連邦"
                  : w.war
                    ? "戦争"
                    : w.relation >= 70
                      ? "同盟"
                      : "和平",
              )}
              {row("友好度", fmt(w.relation))}
              {row("累計交易", fmt(a.trade))}
              {row("技術交流", w.exchanges)}
              <PoliticsPanel
                w={w}
                c={c}
                choose={(id) => worker.postMessage({ policy: id, c })}
              />
            </>
          )}
          {panel === "経済" && (
            <>
              <h3>季節ごとの推移</h3>
              {["人口", "国庫", "穀価", "食料", "所得"].map((s, j) => (
                <button
                  key={s}
                  className={j === graph ? "active" : ""}
                  onClick={() => G(j)}
                >
                  {s}
                </button>
              ))}
              <p>
                {data.length < 2 ? "2季経過後に表示" : "最高 " + max.toFixed(2)}
              </p>
              <svg viewBox="0 0 300 110">
                <polyline
                  points={data
                    .map((n, i) =>
                      [
                        (300 * i) / Math.max(1, data.length - 1),
                        105 - (n / max) * 100,
                      ].join(","),
                    )
                    .join(" ")}
                  stroke="#f9d282"
                  fill="none"
                  strokeWidth="2"
                />
              </svg>
              {row("食料単価", a.price.toFixed(2))}
              {row("税率（給与）", "12%")}
              {row("資産税", Math.round(wealthTax(w, c) * 100) + "%")}
              {row("累計交易量", fmt(a.trade))}
              {menu("資源")}
              {menu("人口統計")}
            </>
          )}
          {panel === "資源" &&
            goods.map((s, i) => row(s, a.stock[i].toFixed(1)))}
          {panel === "研究" && (
            <ResearchPanel
              w={w}
              c={c}
              focus={(id) => worker.postMessage({ focus: id, c })}
            />
          )}
          {panel === "歴史" && pages(log.length)}
          {panel === "歴史" &&
            log.slice(offset, offset + 30).map(([t, s], i) => (
              <p key={i}>
                {year(t)}年{"春夏秋冬"[Math.floor(t / 6) % 4]}　{s}
              </p>
            ))}
        </aside>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
