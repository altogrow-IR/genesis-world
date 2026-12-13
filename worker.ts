import {
  step,
  terrain,
  act,
  build,
  upgrade,
  type World,
  type Tile,
} from "./sim";
import { pave } from "./routes";
import { focusTech } from "./research";
import { policy } from "./politics";

let w: World,
  map: Tile[],
  speed = 0,
  last = performance.now(),
  time = 0;
let session = 0,
  waiting = false,
  changed = false,
  reported = 0,
  ms = 0;
// Only one unsolicited snapshot can be queued. Dead people are immutable after
// their final tick, so long-running worlds only send those records once.
function emit(msg = "") {
  if (!w) return;
  const { people, ...state } = w;
  postMessage({
    session,
    state,
    updates: people.filter((p) => !p.dead || p.dead > reported),
    msg,
    ms,
  });
  waiting = true;
  changed = false;
  reported = w.t;
}
function advance() {
  const now = performance.now();
  time += Math.max(0, Math.min(1000, now - last)) * speed;
  last = now;
  if (!w || time < 1500) return;
  let ticks = 0;
  while (time >= 1500 && ticks < 70) {
    step(w, map);
    time -= 1500;
    ticks++;
  }
  ms = (performance.now() - now) / ticks;
  changed = true;
}
onmessage = ({ data: d }) => {
  if (d.world) {
    session = d.session;
    w = d.world;
    map = Object.assign(terrain(w.seed), w.edits);
    reported = w.t;
    waiting = changed = false;
    time = ms = 0;
    last = performance.now();
    speed = d.speed;
    return;
  }
  if (!w) return;
  if (d.ack != null) {
    if (d.ack === session) waiting = false;
    return;
  }
  advance();
  if (d.speed != null) {
    speed = d.speed;
    if (changed && speed === 0) emit();
    return;
  }
  let msg = "";
  if (d.focus != null)
    msg = focusTech(w, d.c, d.focus) || "研究方針を変更しました";
  else if (d.policy != null)
    msg = policy(w, d.c, d.policy) || "政策を決定しました";
  else if (d.road) msg = pave(w, map, d.c, d.i) || "街道が開通しました";
  else if (d.k != null)
    msg = (d.power ? act : build)(w, map, d.c, d.k, d.i) || "実行しました";
  else if (d.up != null) msg = upgrade(w, d.up);
  emit(msg);
};
setInterval(() => {
  advance();
  if (changed && !waiting) emit();
}, 100);
