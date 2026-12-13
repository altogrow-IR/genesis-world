import * as T from "three";
import { xx, zz, type World, type Tile } from "./sim";

// The effect clock is presentation-only. Simulation damage and spread are driven by step().
export function hazardView(scene: T.Scene) {
  const solid = new T.MeshBasicMaterial();
  const haze = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  function batch(
    geometry: T.BufferGeometry,
    material: T.Material,
    count: number,
  ) {
    const pool = new T.InstancedMesh(geometry, material, count);
    pool.frustumCulled = false;
    pool.instanceMatrix.setUsage(T.DynamicDrawUsage);
    pool.visible = false;
    scene.add(pool);
    return pool;
  }
  const ember = batch(new T.OctahedronGeometry(0.5), solid, 950);
  const smoke = batch(new T.DodecahedronGeometry(0.5), haze, 384);
  const strip = batch(new T.BoxGeometry(), solid, 720);
  const pools = [ember, smoke, strip];
  const obj = new T.Object3D(),
    color = new T.Color(),
    up = new T.Vector3(0, 1, 0),
    direction = new T.Vector3();
  function add(pool: T.InstancedMesh, hex: number) {
    if (pool.count === pool.instanceMatrix.count) return;
    obj.updateMatrix();
    pool.setMatrixAt(pool.count, obj.matrix);
    pool.setColorAt(pool.count++, color.setHex(hex));
  }
  function tuft(
    pool: T.InstancedMesh,
    hex: number,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    angle = 0,
  ) {
    obj.scale.set(dx, dy, dz);
    obj.position.set(x, y, z);
    obj.rotation.set(0, x + z, angle);
    add(pool, hex);
  }
  function line(
    hex: number,
    x: number,
    y: number,
    z: number,
    x2: number,
    y2: number,
    z2: number,
    width: number,
  ) {
    direction.set(x2 - x, y2 - y, z2 - z);
    obj.position.set((x + x2) * 0.5, (y + y2) * 0.5, (z + z2) * 0.5);
    obj.scale.set(width, direction.length(), width);
    obj.quaternion.setFromUnitVectors(up, direction.normalize());
    add(strip, hex);
  }

  return (w: World, map: Tile[], t: number) => {
    for (const m of pools) {
      m.count = 0;
      m.visible = false;
    }
    if (!w.hazards.length) return;
    const s = t / 1000;
    for (const h of w.hazards) {
      const x = xx(h.i),
        y = Math.max(0, map[h.i].y),
        z = zz(h.i);
      if (h.name === "雷") {
        // A forked channel from the impact point to the cloud, without full-screen flashes.
        let ox = x,
          oy = y,
          oz = z;
        for (let k = 1; k <= 10; k++) {
          const next = x + 0.23 * k + 0.48 * Math.sin(k * 32 + s * 3);
          const top = y + k * 0.95;
          const nz = z + 0.21 * Math.sin(k * 1.3);
          line(
            k % 2 === 0 ? 0xe1fcff : 0x89d3ff,
            ox,
            oy,
            oz,
            next,
            top,
            nz,
            0.18,
          );
          if (k === 6 || k === 8) {
            line(0xb0dfff, next, top, nz, next - 1.3, top - 0.62, nz, 0.095);
            line(
              0xe3fdff,
              next - 1.3,
              top - 0.62,
              nz,
              next - 1.7,
              top - 2.2,
              nz - 0.22,
              0.055,
            );
          }
          ox = next;
          oy = top;
          oz = nz;
        }
        for (let j = 0; j < 5; j++)
          tuft(
            smoke,
            0x374273,
            x + j,
            y + 9.4 + Math.sin(j) * 0.4,
            z,
            3.4,
            1.6,
            2.7,
          );
      }
      if (h.name === "隕石") {
        const approach = h.age === 0 ? (1 - ((s * 0.58) % 1)) ** 2 : 0;
        const height = 11 * approach;
        tuft(
          ember,
          0x573a34,
          x - height * 0.68,
          y + height + 0.65,
          z,
          1.8,
          1.85,
          2,
          s,
        );
        for (let j = 1; j <= 12; j++) {
          const d = height + j * 0.45;
          tuft(
            ember,
            j % 2 ? 0xff6b22 : 0xffd052,
            x - 0.68 * d + Math.sin(s * 11 + j) * 0.24,
            y + d + 0.57,
            z,
            0.95 - 0.06 * j,
            2.25 - j * 0.1,
            0.92 - j * 0.054,
            0.58,
          );
        }
      }
      if (h.name === "火山噴火" || h.name === "隕石") {
        for (let j = 0; j < 26; j++) {
          const f = (s * 0.63 + j * 0.134) % 1;
          const a = j * 2.39;
          tuft(
            ember,
            j % 3 ? 0xff7425 : 0xffde60,
            x + f * 5 * Math.cos(a),
            y + 0.35 + f * (1 - f) * (12 + (j % 7)),
            z + f * 5 * Math.sin(a),
            0.24,
            0.53,
            0.24,
            s * 3 + j,
          );
        }
      }
      if (h.name === "洪水") {
        for (const i of h.cells) {
          const y =
            Math.max(0, map[i].y) + 0.23 + 0.05 * Math.sin(3 * s + xx(i));
          tuft(strip, 0x22b7cf, xx(i), y, zz(i), 1.11, 0.23, 1.11);
          if (i % 3 === 0)
            tuft(strip, 0x8aeef4, xx(i), y + 0.13, zz(i), 0.64, 0.028, 0.071);
        }
      }
      for (const i of h.front) {
        const cx = xx(i),
          cz = zz(i),
          cy = Math.max(0, map[i].y) + 0.1;
        const t = (i * 0.24 + s * 1.15) % 1;
        const phi = i * 5.434;
        if (h.name === "洪水") {
          tuft(
            ember,
            0xe4ffff,
            cx + 0.23 * Math.cos(phi),
            cy + 0.47 + t * 0.32,
            cz,
            0.14,
            0.18,
            0.12,
          );
          continue;
        }
        if (h.name === "地震") {
          const a = cx + 0.29 * Math.sin(phi);
          line(0x543730, cx - 0.45, cy, cz - 0.4, a, cy + 0.025, cz, 0.13);
          line(0x493227, a, cy + 0.025, cz, cx + 0.36, cy, cz + 0.36, 0.11);
          tuft(
            ember,
            0x88675b,
            a,
            cy + 0.19 + 1.8 * t * (1 - t),
            cz,
            0.28,
            0.37,
            0.31,
            phi + s,
          );
          tuft(
            smoke,
            0xd5b28c,
            cx,
            cy + 0.35 + t * 1.4,
            cz,
            0.55 + t,
            0.56 + t,
            0.9,
          );
          continue;
        }
        if (h.name === "火山噴火")
          tuft(strip, 0xc94320, cx, cy, cz, 1.07, 0.25, 1.07);
        const size = i === h.i ? 1.65 : 1;
        for (let j = 0; j < 3; j++) {
          const b = phi + j * 2.09;
          const flame = size * (1 + 0.26 * Math.sin(7 * s + b));
          tuft(
            ember,
            [0xfb5425, 0xff9633, 0xffed84][j],
            cx + 0.28 * Math.cos(b),
            cy + 0.62 * flame,
            cz + 0.28 * Math.sin(b),
            0.64,
            1.6 * flame,
            0.65,
            0.15 * Math.sin(b + s),
          );
        }
        tuft(
          ember,
          0xffce64,
          cx + t * 0.7,
          cy + 1.2 + t * 1.8,
          cz + 0.31 * Math.sin(phi + s),
          0.1,
          0.22,
          0.08,
          -0.4,
        );
        tuft(
          smoke,
          0x5e5452,
          cx + t * 0.91,
          cy + 1.4 + t * 2,
          cz,
          1 + t * 0.7,
          1 + t * 0.6,
          1.1,
        );
      }
    }
    for (const pool of pools) {
      pool.visible = pool.count > 0;
      if (!pool.visible) continue;
      pool.instanceMatrix.needsUpdate = true;
      if (pool.instanceColor) pool.instanceColor.needsUpdate = true;
    }
  };
}
