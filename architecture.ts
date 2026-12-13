import * as T from "three";
import { xx, zz, clamp, type World, type Tile, type House } from "./sim";

type Place = (
  shape: T.BufferGeometry,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  col: string,
  rz?: number,
  ry?: number,
) => void;

export function architecture(
  dynamic: T.Scene,
  put: Place,
  box: T.BoxGeometry,
  roof: T.CylinderGeometry,
  cyl: T.CylinderGeometry,
  mat: T.Material,
) {
  const timber = "#794534",
    dark = "#334856",
    bronze = "#bd783c",
    linen = "#f8e8c3",
    honey = "#f1bb45",
    ceramic = "#cb6b35";
  const pine = "#33876b",
    silver = "#a3bbc1",
    glow = "#7de3ed";
  const dome = new T.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  function build(
    b: House,
    x: number,
    y: number,
    z: number,
    era: number,
    tile: string,
  ) {
    if (b.k === 5) {
      put(box, x, y + 0.085, z, 1.99, 0.073, 1.95, "#85b449");
      for (const sign of [-1, 1]) {
        put(box, x, y + 0.39, z + sign, 2.08, 0.079, 0.082, timber);
        put(box, x + sign, y + 0.39, z, 0.082, 0.079, 2.08, timber);
        for (const side of [-1, 1])
          put(box, x + sign, y + 0.28, z + side, 0.12, 0.6, 0.12, timber);
        put(
          box,
          x + sign * 0.4,
          y + 0.32,
          z + sign * 0.42,
          0.55,
          0.35,
          0.35,
          linen,
        );
        put(
          box,
          x + sign * 0.4 + 0.27,
          y + 0.45,
          z + sign * 0.42,
          0.2,
          0.22,
          0.22,
          dark,
        );
        for (const side of [-1, 1])
          put(
            box,
            x + sign * 0.4 + side * 0.15,
            y + 0.22,
            z + sign * 0.42,
            0.1,
            0.31,
            0.12,
            timber,
          );
      }
      return true;
    }
    if (b.k === 3) {
      for (const sign of [-1, 1]) {
        const X = x + sign * 0.466;
        put(
          cyl,
          X,
          y + 0.66,
          z - 0.14,
          0.858,
          1.25,
          0.858,
          era < 4 ? "#d8a36b" : silver,
        );
        for (let j = 0; j < 3; j++)
          put(cyl, X, y + 0.4 + j * 0.366, z - 0.14, 0.88, 0.08, 0.88, timber);
        put(roof, X, y + 1.47, z - 0.14, 1.01, 0.61, 1.01, tile);
        put(box, X, y + 0.48, z + 0.286, 0.307, 0.71, 0.06, timber);
        put(box, X, y + 0.24, z + 0.665, 0.39, 0.34, 0.33, bronze);
      }
      return true;
    }
    if (b.k === 6 || b.k === 9) {
      for (const sign of [-1, 1])
        for (const side of [-1, 1])
          put(
            box,
            x + sign * 0.9,
            y + 0.73,
            z + side * 0.55,
            0.081,
            1.41,
            0.081,
            timber,
          );
      for (let j = -3; j <= 3; j++) {
        const shade = j % 2 ? linen : tile;
        put(box, x + j * 0.3, y + 1.5, z, 0.316, 0.07, 1.72, shade);
        put(box, x + j * 0.3, y + 1.37, z + 0.848, 0.316, 0.25, 0.061, shade);
      }
      put(box, x, y + 0.397, z + 0.46, 1.92, 0.55, 0.48, timber);
      for (let j = -2; j <= 2; j++)
        put(
          box,
          x + j * 0.365,
          y + 0.734,
          z + 0.461,
          0.302,
          0.16,
          0.313,
          [honey, pine, ceramic][(j + 2) % 3],
        );
      return true;
    }
    if (b.k === 23) {
      put(box, x, y + 1, z, 1.7, 2, 1.4, silver);
      put(box, x, y + 0.55, z + 0.73, 0.56, 1.095, 0.092, timber);
      for (const s of [-1, 1])
        for (const v of [-1, 1]) {
          put(
            cyl,
            x + s * 0.775,
            y + 1.22,
            z + v * 0.662,
            0.59,
            2.42,
            0.59,
            "#e2e2c9",
          );
          put(
            roof,
            x + s * 0.775,
            y + 2.86,
            z + v * 0.662,
            0.72,
            0.92,
            0.72,
            tile,
          );
          put(
            box,
            x + s * 0.775,
            y + 2.08,
            z + v * 0.662 + 0.27,
            0.071,
            0.27,
            0.047,
            dark,
          );
        }
      return true;
    }
    if ([7, 8, 11, 12, 13, 15, 16, 17, 18, 24, 25, 26, 27, 30].includes(b.k)) {
      const walls = era >= 5 ? silver : "#bf6c47";
      put(box, x, y + 0.77, z, 1.76, 1.5, 1.4, walls);
      for (let j = -1; j < 2; j++) {
        put(box, x + j * 0.559, y + 1.61, z, 0.618, 0.16, 1.6, dark, -0.36);
        put(
          box,
          x + j * 0.559,
          y + 0.97,
          z + 0.71,
          0.412,
          0.301,
          0.05,
          "#ffe4a0",
        );
      }
      put(box, x, y + 0.42, z + 0.749, 0.67, 0.807, 0.068, timber);
      for (let j = 0; j < 1 + (b.k % 2); j++) {
        put(
          cyl,
          x + 0.613 - j * 0.52,
          y + 1.65,
          z - 0.39,
          0.305,
          2.54,
          0.305,
          era >= 6 ? dark : "#8a4830",
        );
        put(
          cyl,
          x + 0.613 - j * 0.52,
          y + 2.902,
          z - 0.39,
          0.354,
          0.135,
          0.354,
          era >= 6 ? glow : linen,
        );
      }
      return true;
    }
    if (b.k === 31 || b.k === 29 || (era >= 7 && b.k === 4)) {
      put(cyl, x, y + 1.12, z, 1.87, 2.13, 1.87, dark);
      for (let j = 0; j < 4; j++)
        put(cyl, x, y + 0.55 + j * 0.51, z, 2, 0.125, 2, glow);
      put(dome, x, y + 2.2, z, 1.76, 1.6, 1.76, silver);
      put(cyl, x, y + 3.08, z, 0.048, 1.687, 0.048, dark);
      put(cyl, x, y + 3.913, z, 0.18, 0.166, 0.18, glow);
      return true;
    }
    return false;
  }
  function detail(
    k: number,
    x: number,
    y: number,
    z: number,
    era: number,
    height: number,
    tile: string,
  ) {
    if (k === 20 || k === 21) {
      put(box, x, y + height + 0.444, z + 0.695, 0.14, 0.751, 0.14, "#238961");
      put(box, x, y + height + 0.444, z + 0.695, 0.656, 0.133, 0.14, "#238961");
    }
    if ([10, 14, 22, 28].includes(k)) {
      for (let j = -1; j <= 1; j += 2)
        for (let n = 0; n < 2; n++)
          put(
            cyl,
            x + (0.45 + n * 0.342) * j,
            y + height * 0.5,
            z + 0.914,
            0.127,
            height,
            0.127,
            linen,
          );
      put(box, x, y + height, z + 0.86, 1.971, 0.177, 0.46, tile);
    } else if (k === 0 && era === 1) {
      put(box, x - 0.548, y + 0.237, z + 0.84, 0.427, 0.27, 0.242, timber);
      put(box, x - 0.548, y + 0.457, z + 0.84, 0.467, 0.21, 0.234, pine);
    } else if (k === 0 && era === 2) {
      for (const sign of [-1, 1])
        put(
          cyl,
          x + sign * 0.61,
          y + height * 0.51,
          z + 0.944,
          0.139,
          height,
          0.139,
          linen,
        );
      put(box, x, y + height, z + 0.89, 1.762, 0.129, 0.49, tile);
    } else if (k === 0 && era === 3) {
      for (const sign of [-1, 1])
        put(
          box,
          x + sign * 0.285,
          y + height * 0.57,
          z + 0.706,
          0.083,
          height,
          0.082,
          timber,
          sign * 0.626,
        );
    }
    if (era >= 6) {
      for (let j = -1; j <= 1; j++)
        put(
          box,
          x + j * 0.412,
          y + height + 0.164,
          z,
          0.375,
          0.12,
          1.235,
          "#254c71",
          0.1,
        );
      if (era >= 7) {
        for (let j = 0; j < 4; j++)
          put(
            box,
            x,
            y + height - 0.16 - j * 0.58,
            z,
            1.676,
            0.053,
            1.457,
            glow,
          );
      }
    } else if (era === 5)
      put(
        box,
        x + 0.427,
        y + height + 0.231,
        z - 0.275,
        0.66,
        0.394,
        0.71,
        silver,
      );
  }
  const mills = new T.InstancedMesh(box, mat, 2400);
  mills.frustumCulled = false;
  mills.count = 0;
  mills.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mills.setColorAt(0, new T.Color(linen));
  const wheat = new T.InstancedMesh(box, mat, 5400);
  wheat.frustumCulled = false;
  wheat.count = 0;
  dynamic.add(mills, wheat);
  const obj = new T.Object3D(),
    corn = [new T.Color("#fec444"), new T.Color("#f7a624")],
    leaf = [new T.Color("#86b433"), new T.Color("#a8c838")],
    gold = new T.Color(linen);
  let centers: number[][] = [];
  function snapshot(w: World, map: Tile[]) {
    centers = [];
    let n = 0;
    for (const b of w.houses) {
      if (b.left || b.hp < 30) continue;
      const x = xx(b.i),
        z = zz(b.i),
        y = map[b.i].y + 0.02;
      if (b.k === 1 && n + 9 <= wheat.instanceMatrix.count) {
        const stage = clamp(b.crop ?? 1);
        const h = 0.124 + stage * 0.414;
        for (let j = -4; j <= 4; j++) {
          obj.position.set(x + j * 0.221, y + 0.092 + h * 0.5, z);
          obj.scale.set(0.155, h, 1.935);
          obj.rotation.set(0, 0, 0);
          obj.updateMatrix();
          wheat.setMatrixAt(n, obj.matrix);
          wheat.setColorAt(n++, (stage < 0.37 ? leaf : corn)[Math.abs(j % 2)]);
        }
      }
      if (b.k === 19 || (b.k === 4 && w.civs[b.c].level < 35))
        centers.push([x, y + 2.25 + b.lv * 0.19, z + 0.92]);
    }
    wheat.count = n;
    if (n) {
      wheat.instanceMatrix.needsUpdate = true;
      wheat.instanceColor!.needsUpdate = true;
    }
  }
  function draw(t: number) {
    let n = 0;
    for (const [x, y, z] of centers) {
      if (n + 4 > mills.instanceMatrix.count) break;
      for (let j = 0; j < 4; j++) {
        const a = Math.PI * 0.5 * j + t * 0.00044;
        obj.position.set(x + Math.cos(a) * 0.756, y + Math.sin(a) * 0.756, z);
        obj.scale.set(1.45, 0.173, 0.09);
        obj.rotation.set(0, 0, a);
        obj.updateMatrix();
        mills.setMatrixAt(n, obj.matrix);
        mills.setColorAt(n++, gold);
      }
    }
    mills.count = n;
    if (n) {
      mills.instanceMatrix.clearUpdateRanges();
      mills.instanceMatrix.addUpdateRange(0, n * 16);
      mills.instanceMatrix.needsUpdate = true;
      if (mills.instanceColor!.version === 0)
        mills.instanceColor!.needsUpdate = true;
    }
  }
  return { build, detail, snapshot, draw };
}
