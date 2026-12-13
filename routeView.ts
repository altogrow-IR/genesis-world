import * as T from "three";
import { N, xx, zz, type Tile, type World } from "./sim";
import { roadHeight } from "./routes";

type Put = (
  shape: T.BufferGeometry,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  col: string,
  rz?: number,
  ry?: number,
) => void;
export function drawRoads(w: World, map: Tile[], put: Put, box: T.BoxGeometry) {
  const roads = w.routes.tiles;
  for (const key in roads) {
    const i = Number(key),
      x = xx(i),
      z = zz(i),
      y = roadHeight(w, map, i);
    const bridge = roads[i] === 2;
    const color = bridge ? "#98572e" : "#ddba79";
    put(box, x, y - 0.07, z, 0.72, 0.14, 0.72, color);
    for (const j of [i + 1, i + N]) {
      if (!roads[j] || Math.abs(xx(j) - x) > 1) continue;
      const dy = roadHeight(w, map, j) - y,
        mid = y + dy * 0.5;
      const dx = xx(j) - x,
        dz = zz(j) - z;
      const length = Math.hypot(1, dy),
        rz = Math.atan(dy),
        ry = dx ? 0 : -Math.PI / 2;
      const raised = bridge || roads[j] === 2;
      const cx = x + dx * 0.5,
        cz = z + dz * 0.5;
      put(
        box,
        cx,
        mid - 0.09,
        cz,
        length + 0.12,
        0.17,
        0.73,
        raised ? "#bc8445" : "#dab57b",
        rz,
        ry,
      );
      if (raised) {
        for (let n = 0; n < 4; n++) {
          const f = (n + 0.5) / 4;
          put(
            box,
            x + dx * f,
            y + dy * f + 0.005,
            z + dz * f,
            length * 0.225,
            0.05,
            0.82,
            n % 2 ? "#d9964c" : "#eabb78",
            rz,
            ry,
          );
        }
        for (const side of [-0.4, 0.4]) {
          put(
            box,
            cx + dz * side,
            mid + 0.32,
            cz + dx * side,
            length + 0.04,
            0.065,
            0.065,
            "#784021",
            rz,
            ry,
          );
          put(
            box,
            cx + dz * side,
            mid - 0.08,
            cz + dx * side,
            0.085,
            0.88,
            0.085,
            "#89512c",
          );
        }
      }
    }
  }
}

// A shipment has a unique id, so advancing several simulation ticks at once
// does not move an existing wagon to the route of a subsequently spawned one.
export function createFreight(scene: T.Scene) {
  const carts = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshLambertMaterial(),
    256,
  );
  carts.count = 0;
  carts.frustumCulled = false;
  scene.add(carts);
  const part = new T.Object3D(),
    color = new T.Color();
  const seen = new Map<number, { at: number; pos: number; last: number }>();
  return (w: World, map: Tile[], t: number) => {
    let n = 0;
    for (const id of seen.keys())
      if (!w.routes.cargo.some((s) => s.id === id)) seen.delete(id);
    for (const s of w.routes.cargo) {
      if (n + 10 > carts.instanceMatrix.count) break;
      const state = seen.get(s.id) ?? { at: s.at, pos: s.at, last: t };
      if (state.at > s.at || state.at + 8 < s.at) state.pos = s.at;
      state.at = s.at;
      state.pos = Math.min(
        s.at,
        state.pos + Math.max(0, t - state.last) * 0.006,
      );
      state.last = t;
      seen.set(s.id, state);
      const k = Math.floor(state.pos),
        u = state.pos - k,
        i = s.route[k],
        j = s.route[k + 1] ?? i;
      const x = xx(i) + (xx(j) - xx(i)) * u,
        z = zz(i) + (zz(j) - zz(i)) * u;
      const y =
        roadHeight(w, map, i) * (1 - u) + roadHeight(w, map, j) * u + 0.04;
      const turn = xx(i) === xx(j) ? Math.PI / 2 : 0;
      const piece = (
        dx: number,
        h: number,
        dz: number,
        sx: number,
        sy: number,
        sz: number,
        hex: string,
      ) => {
        part.position.set(x + (turn ? dz : dx), y + h, z + (turn ? -dx : dz));
        part.rotation.set(0, turn, 0);
        part.scale.set(sx, sy, sz);
        part.updateMatrix();
        carts.setMatrixAt(n, part.matrix);
        carts.setColorAt(n++, color.set(hex));
      };
      for (const a of [-0.25, 0.25])
        for (const b of [-0.245, 0.245])
          piece(a, 0.115, b, 0.2, 0.23, 0.07, "#4f342b");
      piece(0, 0.265, 0, 0.84, 0.22, 0.52, "#94532b");
      for (let l = -2; l <= 2; l++) {
        piece(
          l * 0.155,
          0.5,
          0,
          0.155,
          0.32,
          0.49,
          l % 2 ? (s.from ? "#b44221" : "#2864b0") : "#fff0c0",
        );
      }
    }
    carts.count = n;
    if (n) {
      carts.instanceMatrix.needsUpdate = true;
      if (carts.instanceColor) carts.instanceColor.needsUpdate = true;
    }
  };
}
