import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  terrain,
  daylight,
  xx,
  zz,
  idx,
  N,
  rand,
  season,
  clamp,
  type World,
  type Tile,
} from "./sim";

import { territoryOwner } from "./politics";
import { drawRoads, createFreight } from "./routeView";
import { hazardView } from "./hazardView";
import { architecture } from "./architecture";
import { villagers } from "./villagers";

export const colors = ["#2e90ff", "#ee7748"];
export function tint(m: Tile) {
  return m.y < 0
    ? "#2298bc"
    : m.y < 0.52
      ? "#f0d593"
      : m.kind === "火山"
        ? "#584952"
        : m.y > 6
          ? "#f5fbff"
          : m.y > 3
            ? "#85867a"
            : m.kind === "森林"
              ? "#419554"
              : m.kind === "砂漠"
                ? "#eec473"
                : "#95c755";
}
export function scene(el: HTMLElement, select: (i: number, p: number) => void) {
  const renderer = new T.WebGLRenderer({ antialias: false });
  el.append(renderer.domElement);
  let quality = Number(localStorage.graphics) || 0;
  let pressure = 0;
  let rendered = 0;
  // Count actual WebGL frames, including neither skipped callbacks nor hidden tabs.
  Object.defineProperty(renderer.domElement, "renderedFrames", {
    get: () => rendered,
  });
  let lastMovement = -1000;
  let lastPaint = -1000;
  let pending = false;
  let editing = false;
  let activeCache: T.WebGLRenderTarget;
  let fresh = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  // Static geometry and its depth are reused between camera or lighting changes.
  const cache = new T.WebGLRenderTarget(1, 1, {
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1),
  });
  const quick = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
  });
  activeCache = cache;
  const background = new T.Scene();
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        pixels: { value: cache.texture },
        sun: { value: 1 },
        depths: { value: cache.depthTexture },
      },
      vertexShader:
        "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: `varying vec2 v;
uniform float sun;
uniform sampler2D pixels;
uniform sampler2D depths;
void main(){
 gl_FragColor=texture2D(pixels,v);
 gl_FragColor.rgb*=vec3(sun,sun*.86+.14,sun*.51+.49);
 gl_FragDepth=texture2D(depths,v).x;
 #include <colorspace_fragment>
}`,
    }),
  );
  quad.frustumCulled = false;
  background.add(quad);
  let dirty = true;
  const dynamic = new T.Scene(),
    world = new T.Scene(),
    cam = new T.OrthographicCamera(-40, 40, 25, -25, 0.1, 250);
  world.background = new T.Color("#36abc6");
  const light = new T.DirectionalLight(0xffedd0, 2.1),
    sky = new T.HemisphereLight(0xfffeff, 0xb5ceff, 1.69);
  light.position.set(-35, 58, 24);
  light.castShadow = true;
  Object.assign(light.shadow.camera, {
    left: -45,
    right: 45,
    top: 45,
    bottom: -45,
    far: 155,
  });
  light.shadow.mapSize.set(1536, 1536);
  light.shadow.bias = -0.00035;
  light.shadow.normalBias = 0.035;
  world.add(light, sky);
  const fill = sky.clone();
  dynamic.add(fill);
  const drawHazards = hazardView(dynamic),
    drawFreight = createFreight(dynamic);
  light.intensity = 2.08;
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.addEventListener("change", () => {
    lastMovement = performance.now();
    dirty = true;
  });
  controls.enableDamping = true;
  controls.dampingFactor = 0.32;
  controls.maxPolarAngle = 1.28;
  controls.minZoom = 0.58;
  controls.maxZoom = 6;
  controls.mouseButtons = {
    LEFT: T.MOUSE.PAN,
    RIGHT: T.MOUSE.ROTATE,
    MIDDLE: T.MOUSE.DOLLY,
  };
  controls.touches.ONE = T.TOUCH.PAN;
  controls.touches.TWO = T.TOUCH.DOLLY_ROTATE;
  function center(x = -3, z = 0) {
    cam.position.set(x + 12, 51, z + 64);
    controls.target.set(x, 1, z);
    dirty = true;
    cam.zoom = 1;
    controls.update();
    cam.updateProjectionMatrix();
  }
  center();
  let w: World,
    map: Tile[],
    key = "",
    layer = 0,
    ground: T.Mesh,
    water: T.Mesh;
  const box = new T.BoxGeometry(),
    cone = new T.ConeGeometry(0.5, 1, 7),
    rock = new T.DodecahedronGeometry(0.5),
    cyl = new T.CylinderGeometry(0.5, 0.5, 1, 9),
    roof = new T.CylinderGeometry(0.05, 0.72, 1, 4, 1, false, Math.PI / 4);
  const mat = new T.MeshLambertMaterial({ flatShading: true }),
    obj = new T.Object3D();
  let batch = new Map<T.BufferGeometry, [T.Matrix4, T.Color][]>(),
    fixed: T.InstancedMesh[] = [];
  function put(
    shape: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    col: string,
    rz = 0,
    ry = 0,
  ) {
    obj.position.set(x, y, z);
    obj.rotation.set(0, ry, rz);
    obj.scale.set(sx, sy, sz);
    obj.updateMatrix();
    if (!batch.has(shape)) batch.set(shape, []);
    batch.get(shape)!.push([obj.matrix.clone(), new T.Color(col)]);
  }
  const town = architecture(dynamic, put, box, roof, cyl, mat);
  const population = villagers(dynamic, cam, box, mat);
  const positions = population.positions;
  function flush() {
    for (const [shape, items] of batch) {
      const m = new T.InstancedMesh(shape, mat, items.length);
      items.forEach(([matrix, color], j) => {
        m.setMatrixAt(j, matrix);
        m.setColorAt(j, color);
      });
      m.castShadow = m.receiveShadow = true;
      world.add(m);
      fixed.push(m);
    }
    batch.clear();
  }
  function rebuild() {
    fixed.forEach((o) => {
      world.remove(o);
      o.dispose();
    });
    fixed = [];
    if (ground) {
      world.remove(ground, water);
      ground.geometry.dispose();
      water.geometry.dispose();
    }
    const r = { rng: 66 },
      R = () => rand(r);
    const positions: number[] = [],
      ocean: number[] = [],
      landColors: number[] = [],
      seaColors: number[] = [];
    const pts = map.map((m, i) => [
      xx(i) + R() * 0.46 - 0.23,
      Math.max(-2, m.y),
      zz(i) + R() * 0.46 - 0.23,
    ]);
    const density = new Float32Array(N * N);
    const blocked = new Uint8Array(N * N);
    for (const b of w.houses)
      for (let x = -1; x <= 1; x++)
        for (let z = -1; z <= 1; z++) blocked[b.i + x + N * z] = 1;
    if (layer === 1 || layer >= 5)
      for (const p of w.people)
        if (!p.dead)
          for (let a = -2; a <= 2; a++)
            for (let b = -2; b <= 2; b++)
              density[idx(p.x + a, p.z + b)] +=
                layer === 5 ? p.happy / 300 : layer === 6 ? p.cash / 35 : 0.22;
    for (let i = 0; i < map.length; i++) {
      if (i % N === N - 1 || i >= N * (N - 1)) continue;
      // Keep distant foliage fixed when local buildings, biomes or seasons change.
      r.rng = Math.imul(196613, i + 67) >>> 0;
      const m = map[i],
        x = xx(i),
        z = zz(i);
      const tri = (a: number, b: number, c: number) => {
        const y = (pts[a][1] + pts[b][1] + pts[c][1]) / 3;
        let col =
          y < 0.46
            ? "#f9df9c"
            : m.kind === "火山"
              ? y > 8
                ? "#f66031"
                : "#554855"
              : y > 6.6 + R() * 0.8
                ? "#f3faff"
                : y > 4.3 + R()
                  ? "#81818a"
                  : y > 2.7 + R()
                    ? "#96947a"
                    : m.kind === "砂漠"
                      ? "#edc576"
                      : season(w) === 3
                        ? "#d4e6df"
                        : season(w) === 2
                          ? "#c0b54e"
                          : m.kind === "森林"
                            ? "#68a844"
                            : m.fert > 0.72
                              ? "#86c34c"
                              : "#a7ce59";
        const color = new T.Color(col).multiplyScalar(0.87 + R() * 0.18);
        if (layer && y > 0.4) {
          if (layer === 4) {
            const owner = territoryOwner(w, x, z);
            if (owner >= 0)
              color.lerp(new T.Color(colors[w.union.active ? 0 : owner]), 0.75);
          } else
            color.setHSL(
              0.63 -
                0.62 *
                  clamp(
                    layer === 2
                      ? m.fert
                      : layer === 3
                        ? m.ore / 45
                        : density[i],
                  ),
              0.76,
              0.49,
            );
        }
        const sea = new T.Color(
          y > -0.04
            ? "#c4fff0"
            : y > -0.43
              ? "#52dfd4"
              : y > -1.08
                ? "#18c4ca"
                : y > -1.8
                  ? "#13abbe"
                  : "#138db5",
        ).multiplyScalar(0.94 + 0.09 * R());
        for (const j of [a, b, c]) {
          positions.push(...pts[j]);
          landColors.push(color.r, color.g, color.b);
          if (y < 1.8) {
            ocean.push(pts[j][0], 0, pts[j][2]);
            seaColors.push(sea.r, sea.g, sea.b);
          }
        }
      };
      tri(i, i + N, i + 1);
      tri(i + 1, i + N, i + N + 1);
      r.rng = Math.imul(741103597, i + 471) >>> 0;
      if (m.y < -0.25 && R() < 0.15)
        put(box, x, 0.035, z, 0.2 + R() * 0.7, 0.018, 0.045, "#a4ffff");
      if (m.y < 0.55 || m.y > 4) continue;
      if (blocked[i] || w.routes.tiles[i]) continue;
      if (
        R() < (m.trees ? 0.49 * m.trees : m.kind === "砂漠" ? 0.003 : 0.063)
      ) {
        const size = 0.65 + R() * 1.5;
        put(cyl, x, m.y + 0.14, z, 0.17, size * 0.65, 0.17, "#754635");
        const autumn = season(w) === 2;
        if (R() < 0.72) {
          for (let k = 0; k < 3; k++)
            put(
              cone,
              x,
              m.y + size * (0.38 + k * 0.22),
              z,
              size * (0.74 - k * 0.135),
              size * 0.68,
              size * (0.74 - k * 0.135),
              season(w) === 3 && k === 2
                ? "#f3ffff"
                : ["#135842", "#19754b", "#369143"][k],
            );
        } else
          put(
            rock,
            x,
            m.y + size * 0.55,
            z,
            size * 0.85,
            size * 0.94,
            size * 0.85,
            autumn ? "#ec8834" : R() < 0.5 ? "#68aa2d" : "#aaca39",
          );
      } else if (R() < 0.11)
        put(rock, x, m.y, z, 0.3 + R(), 0.35 + R() * 0.7, 0.58, "#92958a");
      else if (R() < 0.2)
        for (let j = 0; j < 3; j++)
          put(
            rock,
            x + R() * 0.5,
            m.y + 0.09,
            z + R() * 0.42,
            0.1,
            0.18,
            0.1,
            R() < 0.5 ? "#f8ee97" : "#fff8eb",
          );
      if (m.animals)
        for (let j = 0; j < Math.min(3, m.animals); j++) {
          put(rock, x + j * 0.4, m.y + 0.2, z, 0.35, 0.32, 0.5, "#fffaea");
          put(
            box,
            x + j * 0.4,
            m.y + 0.23,
            z + 0.24,
            0.18,
            0.2,
            0.18,
            "#493833",
          );
        }
    }
    function surface(p: number[], c: number[], material: T.Material) {
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(p, 3));
      geo.setAttribute("color", new T.Float32BufferAttribute(c, 3));
      geo.computeVertexNormals();
      const m = new T.Mesh(geo, material);
      m.receiveShadow = true;
      world.add(m);
      return m;
    }
    ground = surface(positions, landColors, landMat);
    water = surface(ocean, seaColors, seaMat);
    drawRoads(w, map, put, box);
    for (const a of w.civs) {
      for (let k = -4; k <= 4; k++)
        for (const b of [-1.5, 1.5]) {
          put(box, a.x + k, 1.18, a.z + b, 1.06, 0.055, 0.66, "#dcbb79");
          put(box, a.x + b, 1.18, a.z + k, 0.66, 0.055, 1.06, "#e4c083");
        }
    }
    for (const b of w.houses) {
      const x = xx(b.i),
        z = zz(b.i),
        y = map[b.i].y + 0.02,
        a = w.civs[b.c],
        era = Math.floor(a.level / 5),
        modern = era >= 5;
      const wall = era === 3 ? "#ecd6ab" : era === 4 ? "#bd7155" : "#ffe5b0",
        wood = "#71402d",
        tile = b.c ? "#376a97" : "#c64524";
      put(box, x, y - 0.1, z, 2.14, 0.32, 2.14, "#c5a675");
      if (b.left || b.hp < 30) {
        for (let j = -1; j <= 1; j += 2)
          for (let k = -1; k <= 1; k += 2)
            put(box, x + j, y + 0.6, z + k, 0.14, 1.4, 0.14, wood);
        for (const sign of [-1, 1]) {
          put(box, x, y + 0.72, z + sign, 2.1, 0.083, 0.11, wood);
          put(
            box,
            x,
            y + 0.62,
            z + sign,
            2.28,
            0.072,
            0.071,
            wood,
            0.46 * sign,
          );
        }
        continue;
      }
      if (town.build(b, x, y, z, era, tile)) continue;
      if (b.k === 2) {
        put(cyl, x, y + 0.42, z, 1.1, 0.8, 1.1, "#a09282");
        put(cyl, x, y + 0.84, z, 0.8, 0.05, 0.8, "#188ca8");
        for (let sign of [-1, 1])
          put(box, x + sign * 0.5, y + 1, z, 0.12, 1.9, 0.14, wood);
        put(roof, x, y + 2, z, 1.7, 0.8, 1.7, tile);
        continue;
      }
      if (b.k === 1) {
        for (let j of [-1, 1]) {
          put(box, x, y + 0.38, z + j, 2.16, 0.095, 0.09, wood);
          for (let k of [-1, 0, 1])
            put(box, x + k, y + 0.28, z + j, 0.09, 0.6, 0.09, wood);
        }
        continue;
      }
      const tower = b.k === 4 || b.k === 19,
        ht =
          (tower ? 2.25 : 0.88 + (b.k % 3) * 0.18) +
          (tower ? 0 : modern ? 1.2 + (era - 5) * 0.33 : 0) +
          b.lv * 0.19;
      put(box, x, y + ht / 2, z, 1.52, ht, 1.34, modern ? "#9db5bd" : wall);
      put(box, x, y + 0.4, z + 0.69, 0.39, 0.81, 0.08, wood);
      for (let j of [-1, 1]) {
        for (let k = 0.63; k < ht; k += 0.66) {
          put(box, x + j * 0.51, y + k, z + 0.685, 0.27, 0.32, 0.06, "#385065");
          put(box, x + j * 0.77, y + k, z, 0.04, 0.34, 0.4, "#34546a");
        }
        put(box, x + j * 0.72, y + ht * 0.5, z + 0.67, 0.085, ht, 0.07, wood);
      }
      if (tower) {
        put(roof, x, y + ht + 0.54, z, 2.07, 1.21, 2.07, tile);
        put(cyl, x, y + ht + 1.48, z, 0.07, 1.4, 0.07, wood);
        put(box, x + 0.43, y + ht + 1.88, z, 0.87, 0.46, 0.06, colors[b.c]);
        put(cyl, x, y + ht, z + 0.98, 0.29, 0.26, 0.29, wood);
      } else if (modern) {
        put(box, x, y + ht, z, 1.8, 0.22, 1.6, "#315771");
      } else {
        for (let j of [-1, 1])
          put(
            box,
            x + j * 0.49,
            y + ht + 0.24,
            z,
            1.32,
            0.19,
            1.79,
            tile,
            -j * 0.63,
          );
        put(
          box,
          x + 0.46,
          y + ht + 0.45,
          z - 0.38,
          0.28,
          0.95,
          0.28,
          "#795348",
        );
        put(roof, x, y + ht + 0.29, z, 1.68, 0.86, 1.5, tile);
      }
      if (!tower) town.detail(b.k, x, y, z, era, ht, tile);
    }
    flush();
    renderer.shadowMap.needsUpdate = true;
  }
  const landMat = new T.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
    }),
    seaMat = new T.MeshBasicMaterial({ vertexColors: true });
  const cloud = new T.InstancedMesh(
    rock,
    new T.MeshBasicMaterial({
      color: 0xffffff,
      opacity: 0.31,
      transparent: true,
      depthWrite: false,
    }),
    70,
  );
  for (let j = 0; j < 10; j++)
    for (let k = 0; k < 7; k++) {
      obj.position.set(
        j * 9 - 42 + k - 3,
        10 + Math.sin(k),
        (j % 2 ? -12 - j : 25 + j) + Math.cos(k),
      );
      obj.scale.set(3 + (k % 3), 1.6 + (k % 2), 2.4);
      obj.rotation.set(0, 0, 0);
      obj.updateMatrix();
      cloud.setMatrixAt(j * 7 + k, obj.matrix);
    }
  dynamic.add(cloud);
  const drops = new T.BufferGeometry(),
    coords = [];
  for (let i = 0; i < 4800; i++)
    coords.push(
      Math.random() * 76 - 38,
      Math.random() * 28,
      Math.random() * 60 - 30,
    );
  drops.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
  const rain = new T.Points(
    drops,
    new T.PointsMaterial({
      color: 0xecffff,
      size: 0.09,
      opacity: 0.7,
      transparent: true,
    }),
  );
  dynamic.add(rain);
  const cursor = new T.Mesh(
    new T.RingGeometry(1.04, 1.14, 48),
    new T.MeshBasicMaterial({ color: "#fff4a0", side: T.DoubleSide }),
  );
  cursor.rotation.x = -Math.PI / 2;
  cursor.visible = false;
  dynamic.add(cursor);
  let start = [0, 0],
    tapId = -1,
    frames = 0,
    fps = 0,
    at = 0,
    ms = 0;
  const ray = new T.Raycaster(),
    pointer = new T.Vector2();
  el.onpointerdown = (e) => {
    // OrbitControls captures all touch pointers. A pinch can end with one
    // finger exactly where it started, which must never activate a map tool.
    tapId = e.isPrimary && e.button === 0 ? e.pointerId : -1;
    start = [e.clientX, e.clientY];
  };
  el.onpointercancel = () => {
    tapId = -1;
  };
  el.onpointermove = (e) => {
    if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) tapId = -1;
  };
  el.onpointerup = (e) => {
    if (tapId !== e.pointerId) return;
    tapId = -1;
    if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6 || !ground)
      return;
    pointer.set(
      (e.clientX / el.clientWidth) * 2 - 1,
      1 - (e.clientY / el.clientHeight) * 2,
    );
    ray.setFromCamera(pointer, cam);
    const hit = ray.intersectObjects([ground, water])[0];
    if (!hit) return;
    const i = idx(hit.point.x, hit.point.z);
    if (!map[i]) return;
    cursor.position.set(xx(i), Math.max(0, map[i].y) + 0.23, zz(i));
    cursor.visible = true;
    let id = -1,
      min = 0.47;
    for (const [j, v] of positions) {
      const d = ray.ray.distanceToPoint(v);
      if (d < min) {
        id = j;
        min = d;
      }
    }
    select(i, id);
  };
  const resize = () => {
    const width = el.clientWidth,
      height = el.clientHeight;
    const shadowSize =
      quality === 1 ? 2048 : quality === 2 ? 512 : pressure ? 768 : 1536;
    if (light.shadow.mapSize.width !== shadowSize) {
      light.shadow.mapSize.set(shadowSize, shadowSize);
      light.shadow.map?.dispose();
      light.shadow.map = null;
      renderer.shadowMap.needsUpdate = true;
    }
    const cap =
      quality === 1
        ? 3e6
        : quality === 2
          ? 285000
          : pressure === 2
            ? 360000
            : pressure
              ? 625000
              : 1440000;
    const ratio = Math.min(
      devicePixelRatio,
      quality === 2 ? 0.8 : quality === 0 && pressure === 2 ? 0.84 : 1.65,
      Math.sqrt(cap / (width * height || 1)),
    );
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height);
    const samples = quality === 2 || (quality === 0 && pressure) ? 0 : 4;
    if (cache.samples !== samples) {
      cache.dispose();
      cache.samples = samples;
    }
    quick.setSize(
      Math.max(1, Math.round(renderer.domElement.width * 0.62)),
      Math.max(1, Math.round(renderer.domElement.height * 0.62)),
    );
    cache.setSize(renderer.domElement.width, renderer.domElement.height);
    dirty = true;
    const h = width < 650 ? 29 : 20;
    cam.top = h;
    cam.bottom = -h;
    cam.right = (h * width) / height;
    cam.left = -cam.right;
    cam.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(el);
  resize();
  let lastDraw = -100,
    lastZoom = cam.zoom;
  function draw(t: number) {
    requestAnimationFrame(draw);
    if (!w || document.hidden) return;
    if (!dirty && !pending && (pressure || quality === 2) && t - lastDraw < 30)
      return;
    lastDraw = t;
    if (cam.zoom !== lastZoom) {
      dirty = true;
      lastZoom = cam.zoom;
    }
    const now = performance.now();
    frames++;
    if (!at) {
      at = now;
      frames = 0;
    }
    if (now - at > 1000) {
      fps = Math.round((frames * 1000) / (now - at));
      if (!quality && at > 0 && fps < (pressure ? 19 : 24) && pressure < 2) {
        pressure++;
        resize();
      }
      at = now;
      frames = 0;
    }
    controls.update();
    const sun = daylight(w);
    quad.material.uniforms.sun.value = sun;
    rain.visible = w.weather === "雨" || w.weather === "雪";
    if (rain.visible) {
      rain.material.size = w.weather === "雪" ? 0.14 : 0.065;
      rain.position.y = -(t * (w.weather === "雪" ? 0.002 : 0.01)) % 12;
    }

    cloud.position.x = Math.sin(t * 0.00006) * 9;
    population.draw(w, map, t, quality === 2, quality === 0 && pressure > 0);
    town.draw(t);
    drawHazards(w, map, t);
    drawFreight(w, map, t);
    if (
      pending &&
      (editing ||
        now - lastPaint > (pressure && rapid ? 1400 : pressure ? 820 : 380))
    ) {
      rebuild();
      pending = editing = false;
      dirty = true;
    }
    const moving = now - lastMovement < 200;
    const fast = quality !== 1 && (moving || (rapid && now - lastUpdate < 450));
    const nextCache = fast ? quick : cache;
    if (activeCache !== nextCache) {
      activeCache = nextCache;
      quad.material.uniforms.pixels.value = activeCache.texture;
      quad.material.uniforms.depths.value = activeCache.depthTexture;
      dirty = true;
    }
    if (dirty) cam.updateMatrixWorld();
    if (dirty)
      w.civs.forEach((a, i) => {
        const tag = document.getElementById("tag" + i);
        if (tag) {
          const v = new T.Vector3(a.x, 5.9, a.z).project(cam);
          tag.style.left = (v.x + 1) * 50 + "%";
          tag.style.top = (1 - v.y) * 50 + "%";
        }
      });
    if (dirty) {
      renderer.autoClear = true;
      renderer.setRenderTarget(activeCache);
      renderer.render(world, cam);
      renderer.setRenderTarget(null);
      dirty = false;
      lastPaint = now;
    }
    fill.intensity = sky.intensity * 1.6 * sun;
    renderer.autoClear = false;
    renderer.clear();
    renderer.render(background, cam);
    renderer.render(dynamic, cam);
    ms = performance.now() - now;
    rendered++;
  }
  let rapid = false,
    lastUpdate = -1000;
  draw(0);
  return {
    center,
    reset() {
      fresh = true;
      positions.clear();
      cursor.visible = false;
    },
    quality(n: number) {
      quality = n;
      pressure = 0;
      localStorage.graphics = String(n);
      resize();
    },
    cam,
    controls,
    stats: () => ({ fps, ms }),
    update(next: World, l: number) {
      const reload = fresh || !map || next.seed !== w.seed || next.t < w.t;
      const now = performance.now();
      if (reload) {
        map = terrain(next.seed);
        key = "";
        positions.clear();
        fresh = false;
      }
      rapid = !reload && now - lastUpdate < 450 && next.t > w.t + 1;
      editing = reload || next.t === w.t || l !== layer;
      lastUpdate = now;
      w = next;
      layer = l;
      Object.assign(map, w.edits);
      population.snapshot(w);
      town.snapshot(w, map);
      // The simulation mutates saved tile values in place. Hash visual properties,
      // not just the number of edits; two equal-sized sets need not look alike.
      let hash = 17;
      if (editing || w.hazards.length || l > 0)
        for (const i in w.edits) {
          const m = w.edits[i];
          const signature =
            ((m.y * 1000) | 0) * 31 +
            Math.min(3, m.animals) * 17 +
            Math.round(m.trees * 4) * 71 +
            (m.fert > 0.72 ? 1 : 0) +
            m.kind.charCodeAt(0);
          hash = Math.imul(hash ^ Number(i), 16777619) ^ signature;
        }
      const k = [
        l,
        season(w),
        w.routes.version,
        w.union.active,
        w.houses.map((b) => [b.i, b.k, b.c, b.lv, !!b.left, b.hp < 30]),
        w.civs.map((a) => Math.floor(a.level / 5)),
        w.hazards.length ? hash : 0,
        l ? w.t : 0,
      ].join();
      if (k !== key || editing) {
        key = k;
        pending = true;
      }
      return map;
    },
  };
}
