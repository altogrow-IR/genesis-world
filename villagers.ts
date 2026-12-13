import * as T from "three";
import { type World, type Tile, type Person, idx, daylight } from "./sim";
import { roadHeight } from "./routes";

const fabrics = [
  "#a54b29",
  "#547230",
  "#446586",
  "#704265",
  "#326a84",
  "#528a9e",
  "#aa6944",
];
const hair = ["#38231b", "#291e26", "#743820", "#cb874a"];
const skin = ["#e2a370", "#ffca91", "#935e42", "#ba7753"];

// At city scale a person is only a few pixels tall. Use a depth-tested
// silhouette in the overview, and articulated meshes on closer inspection.
function overview(scene: T.Scene) {
  const geometry = new T.InstancedBufferGeometry();
  const card = new T.PlaneGeometry(1, 1);
  geometry.setIndex(card.index);
  geometry.setAttribute("position", card.attributes.position);
  const material = new T.ShaderMaterial({
    uniforms: { light: { value: 1 } },
    vertexShader: `
      attribute vec4 anchor;
      attribute vec3 traits;
      varying vec2 v;
      varying vec3 info;
      void main(){
        vec4 center=modelViewMatrix*vec4(anchor.xyz,1.);
        v=position.xy;
        info=traits;
        vec2 size=traits.z < 0. ? vec2(.66,.25) : vec2(.36,.74);
        center.xy+=v*size*anchor.w;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `
      uniform float light;
      varying vec2 v;
      varying vec3 info;
      void main(){
        vec2 u=info.z<0.?v.yx:v;
        vec3 color=mix(vec3(.025,.16,.49),vec3(.65,.09,.025),info.x);
        if(u.y>.35) color=info.z>0.?vec3(.77,.80,.83):vec3(.085,.033,.02);
        else if(u.y>.11) color=vec3(.93,.55,.32);
        else if(u.y<-.21){
          if(abs(u.x)<.04+abs(info.y)*.11) discard;
          color=vec3(.11,.047,.029);
        }
        gl_FragColor=vec4(color*light,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  let anchor: T.InstancedBufferAttribute, traits: T.InstancedBufferAttribute;
  const cells = new Set<number>();
  function begin(w: World, capacity: number) {
    mesh.visible = capacity > 0;
    if (!capacity) return;
    if (!anchor || anchor.count < capacity) {
      if (anchor) geometry.dispose();
      const size = Math.max(2048, capacity * 2);
      anchor = new T.InstancedBufferAttribute(
        new Float32Array(size * 4),
        4,
      ).setUsage(T.DynamicDrawUsage);
      traits = new T.InstancedBufferAttribute(
        new Float32Array(size * 3),
        3,
      ).setUsage(T.DynamicDrawUsage);
      geometry.setAttribute("anchor", anchor);
      geometry.setAttribute("traits", traits);
    }
    cells.clear();
    geometry.instanceCount = 0;
    material.uniforms.light.value = daylight(w);
  }
  function add(
    key: number,
    pos: T.Vector3,
    p: Person,
    scale: number,
    gait: number,
    rest: boolean,
    era: number,
  ) {
    if (cells.has(key)) return;
    cells.add(key);
    const n = geometry.instanceCount++;
    anchor.setXYZW(
      n,
      pos.x,
      pos.y + (rest ? -0.2 : Math.abs(gait) * 0.05) * scale,
      pos.z,
      scale,
    );
    traits.setXYZ(n, p.c, gait, rest ? -1 : era > 5 ? 1 : 0);
  }
  function finish() {
    if (!mesh.visible) return;
    for (const attr of [anchor, traits]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, geometry.instanceCount * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
  return { begin, add, finish };
}

// One shared moving mesh. The vertices of a villager are articulated in local
// space. A close view adds arms, headwear and items specific to the current job.
export function villagers(
  scene: T.Scene,
  camera: T.OrthographicCamera,
  unit: T.BoxGeometry,
  material: T.Material,
) {
  const positions = new Map<number, T.Vector3>();
  const crowd = overview(scene);
  let active: Person[] = [];
  const hues = new Map<string, T.Color>(),
    part = new T.Object3D(),
    transform = new T.Matrix4(),
    clip = new T.Vector3(),
    target = new T.Vector3();
  function pool(size: number) {
    const mesh = new T.InstancedMesh(unit, material, size);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0, new T.Color());
    mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  }
  let mesh = pool(4096),
    count = 0;
  function piece(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    hex: string,
    swing = 0,
    lean = 0,
  ) {
    let color = hues.get(hex);
    if (!color) {
      color = new T.Color(hex);
      hues.set(hex, color);
    }
    part.position.set(x, y, z);
    part.rotation.set(swing, 0, lean);
    part.scale.set(sx, sy, sz);
    part.updateMatrix();
    part.matrix.premultiply(transform);
    mesh.setMatrixAt(count, part.matrix);
    mesh.setColorAt(count++, color);
  }
  function snapshot(w: World) {
    active = w.people.filter((p) => !p.dead);
    for (const id of positions.keys())
      if (!w.people[id] || w.people[id].dead) positions.delete(id);
    // Headroom for new households; no allocation on most frames.
    if (mesh.instanceMatrix.count < active.length * 18) {
      scene.remove(mesh);
      mesh.dispose();
      mesh = pool(Math.max(4096, active.length * 22));
    }
  }
  let last = 0;
  function draw(w: World, map: Tile[], t: number, low: boolean, auto: boolean) {
    const dt = Math.min(120, Math.max(0, t - last));
    last = t;
    count = 0;
    const detail = camera.zoom > (low ? 2 : 1.36);
    const distant = !detail && (low || auto) && active.length > 180;
    crowd.begin(w, distant ? active.length : 0);
    const stride = 1 - Math.exp(-0.005 * dt);
    for (const p of active) {
      const cell = idx(p.x, p.z);
      if (!map[cell]) continue;
      const scale = p.age < 16 ? 0.6 + p.age * 0.025 : 1;
      const y = roadHeight(w, map, cell);
      target.set(p.x, y + 0.39 * scale, p.z);
      let pos = positions.get(p.id);
      if (!pos) {
        pos = target.clone();
        positions.set(p.id, pos);
      }
      const dx = p.x - pos.x,
        dz = p.z - pos.z;
      const moving = dx * dx + dz * dz > 0.0016;
      if (dx * dx + dz * dz > 30) pos.copy(target);
      else pos.lerp(target, stride);
      clip.copy(pos).project(camera);
      if (Math.abs(clip.x) > 1.08 || Math.abs(clip.y) > 1.08) continue;
      const era = Math.floor(w.civs[p.c].level / 5);
      const cloth = p.c ? "#cc5428" : "#2970b8";
      const top = p.age > 60 ? "#d9d5c9" : hair[p.id % 4],
        face = skin[(p.id * 3) % 4];
      const phase = t * 0.012 + p.id * 2.2;
      const gait = moving ? Math.sin(phase) : 0,
        rest = p.action === "睡眠" && !moving;
      if (distant) {
        const key =
          Math.round(clip.x * camera.right * 3.6) * 4096 +
          Math.round(clip.y * camera.top * 3.6);
        crowd.add(key, pos, p, scale, gait, rest, era);
        continue;
      }
      const farm = p.action === "農業",
        miner = p.action === "採掘",
        wood = p.action === "木材収集",
        craft = p.action === "建築";
      const reach =
        (farm || miner || craft) && !moving
          ? 0.5 + 0.5 * Math.cos(phase * 0.65)
          : 0;
      const bounce =
        Math.abs(gait) * 0.058 + (!moving ? Math.cos(phase * 0.18) * 0.009 : 0);
      part.position.set(
        pos.x,
        pos.y + scale * (bounce - (rest ? 0.22 : 0)),
        pos.z,
      );
      part.rotation.set(
        rest ? 1.56 : reach * 0.34,
        moving ? Math.atan2(dx, dz) : 0.46 * Math.sin(p.id * 14),
        0,
        "YXZ",
      );
      part.scale.setScalar(scale);
      part.updateMatrix();
      transform.copy(part.matrix);
      if (!detail) {
        piece(0, -0.055, 0, 0.31, 0.44, 0.23, cloth);
        piece(0, 0.257, 0, 0.24, 0.235, 0.256, face);
        piece(0, 0.405, 0, 0.28, 0.105, 0.28, era > 5 ? "#e6eef4" : top);
        if (!low && moving)
          for (const sign of [-1, 1])
            piece(
              sign * 0.084,
              -0.27,
              sign * gait * 0.084,
              0.101,
              0.25,
              0.12,
              "#593429",
              -sign * gait * 0.65,
            );
        continue;
      }
      piece(0, 0.036, 0, 0.267, 0.32, 0.19, cloth);
      piece(0, 0.284, 0.014, 0.222, 0.224, 0.212, face);
      piece(0, 0.399, 0.009, 0.236, 0.081, 0.232, top);
      piece(0, 0.293, -0.092, 0.23, 0.198, 0.068, top);
      piece(0, -0.081, 0.082, 0.24, 0.092, 0.043, fabrics[p.job]);
      if (p.job === 0) {
        piece(0, 0.43, 0, 0.423, 0.04, 0.355, "#e6ad4d");
        piece(0, 0.495, 0, 0.22, 0.105, 0.2, "#f3cf72");
      } else if (p.job === 2 || p.job === 3) {
        piece(
          0,
          0.449,
          0.023,
          0.271,
          0.111,
          0.293,
          era >= 4 ? "#ffb631" : "#87593e",
        );
        piece(
          0,
          0.396,
          0.125,
          0.284,
          0.048,
          0.119,
          era >= 4 ? "#e68528" : "#71402d",
        );
      } else if (p.job === 4)
        piece(
          0,
          0.449,
          0.023,
          0.335,
          0.045,
          0.315,
          era >= 5 ? "#243042" : "#934887",
        );
      for (const sign of [-1, 1]) {
        const step = sign * gait;
        piece(
          sign * 0.072,
          -0.244,
          step * 0.07,
          0.101,
          0.26,
          0.12,
          "#443e48",
          -step * 0.67,
        );
        piece(
          sign * 0.072,
          -0.352,
          0.031 + step * 0.134,
          0.118,
          0.082,
          0.163,
          "#4a3228",
        );
        const raised =
          p.action === "交流" && sign > 0
            ? 2 + 0.55 * Math.sin(phase)
            : p.action === "食事"
              ? 2.63
              : wood || p.action === "学習" || p.action === "研究"
                ? 1.22
                : farm
                  ? 0.7 + reach * 0.56
                  : miner || craft
                    ? 0.7 + reach
                    : 0;
        const swing = -0.13 - step * 0.78 - (moving ? 0 : raised);
        piece(
          sign * 0.173,
          0.146 - 0.15 * Math.cos(swing),
          -0.15 * Math.sin(swing),
          0.088,
          0.3,
          0.105,
          cloth,
          swing,
        );
        piece(
          sign * 0.173,
          0.146 - 0.314 * Math.cos(swing),
          -0.314 * Math.sin(swing),
          0.098,
          0.088,
          0.1,
          face,
          swing,
        );
      }
      if (wood) piece(0, 0.12, 0.31, 0.62, 0.15, 0.156, "#995b32");
      if (!moving) {
        if (farm) {
          piece(
            0.19,
            -0.043,
            0.287,
            0.04,
            0.5,
            0.041,
            "#cc9853",
            -0.42 + reach * 0.51,
          );
          piece(
            0.19,
            -0.3,
            0.371 - reach * 0.12,
            0.21,
            0.036,
            0.121,
            "#647481",
          );
        } else if (miner || craft) {
          piece(
            0,
            -0.051 + reach * 0.21,
            0.271,
            0.432,
            0.27,
            0.237,
            miner ? "#888993" : "#bc854a",
          );
        } else if (p.action === "学習" || p.action === "研究")
          piece(0, 0.109, 0.262, 0.386, 0.06, 0.22, "#fff4c4", 0.54);
        else if (p.action === "食事")
          piece(0.15, 0.215, 0.138, 0.11, 0.11, 0.12, "#e36844");
      }
    }
    crowd.finish();
    mesh.count = count;
    if (count) {
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }
  return { snapshot, positions, draw };
}
