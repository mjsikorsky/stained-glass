// The hall, lit by whatever sky.js says. Adapted from the lighting in
// https://github.com/iamtechartist/stained-glass-game-vfx (MIT, see hall/LICENSE).
import * as THREE from 'three/webgpu';
import { pass, uniform, renderOutput, vec2, vec4, convertToTexture, screenUV, positionWorld } from 'three/tsl';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { createFloor, noiseTexture } from './hall/floor.js';
import { createWindows } from './hall/windows.js';
import { createHall } from './hall/hall.js';
import { createShafts } from './hall/shafts.js';
import { createMotes } from './hall/motes.js';
import { pose } from './view.js';

const v3 = (a = [0, 0, 0]) => new THREE.Vector3(...a);

export async function createScene(canvas, { forceWebGL = false } = {}) {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL, powerPreference: 'low-power' });
  await renderer.init();
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 80);
  const uTime = uniform(0), uSun = uniform(v3([0, 1, 0])), uSunColor = uniform(v3([1, 1, 1])), uExposure = uniform(1);

  const noise = noiseTexture();
  const grain = await new THREE.TextureLoader().loadAsync('./tex/stone_diff.jpg');
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.colorSpace = THREE.SRGBColorSpace;
  grain.anisotropy = 8;

  const windows = createWindows(renderer, { sunDir: uSun, time: uTime, noiseTex: noise });
  const hall = await createHall({ grain, noiseTex: noise, time: uTime });
  const floor = createFloor({ grain, noiseTex: noise });
  scene.add(windows.glassL, windows.glassR, windows.roseMesh, windows.backMesh, hall.group, hall.flames, ...hall.lights, floor.mesh);

  const beam = new THREE.DirectionalLight(0xffffff, 1);
  // only the beam takes the glass's colours, so stone in shadow keeps its own. What the windows and the walls
  // round them let in comes from landAt, softly; the shadow map is for what stands inside the hall
  const uBeam = uniform(new THREE.Color());
  beam.colorNode = uBeam.mul(windows.landAt(positionWorld));
  beam.target.position.set(0, 5, -1);
  beam.castShadow = true;
  beam.shadow.mapSize.set(3072, 3072);
  Object.assign(beam.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 4, far: 80 });
  beam.shadow.bias = -0.0004;
  beam.shadow.normalBias = 0.035;
  beam.shadow.radius = 3;
  beam.shadow.autoUpdate = false;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x2a221a, 0);
  const bounce = new THREE.PointLight(0xffffff, 0, 0, 2);
  bounce.position.set(0, 2.5, -2);
  const roseGlow = new THREE.PointLight(0xffffff, 0, 0, 2);
  roseGlow.position.set(0, 9.6, -12.6);
  scene.add(beam, beam.target, hemi, bounce, roseGlow);

  const motes = createMotes({
    count: 2200, box: [[-5.9, 0.05, -13.8], [5.9, 10.5, 8]], time: uTime,
    airLight: (p) => { const t = windows.through(p); return t.tint.mul(t.open).mul(uSunColor).mul(0.55); },
  });
  scene.add(motes.mesh);

  // ---- picture: the hall, sunlight in the air (half size, softened), bloom, tone map
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const depth = scenePass.getTextureNode('depth');
  const shafts = createShafts({ depth, camera, through: windows.through, noiseTex: noise, time: uTime, sunDir: uSun });
  shafts.U.density.value = 0.03;
  const shaftTex = convertToTexture(shafts.node, null, null, { resolutionScale: 0.5 });
  const uTexel = uniform(new THREE.Vector2(1 / 960, 1 / 540));
  const tap = (x, y) => shaftTex.sample(screenUV.add(uTexel.mul(vec2(x, y))));
  const soft = [[3.2, 1.1], [-1.1, 3.2], [-3.2, -1.1], [1.1, -3.2], [1.1, 1.6], [-1.6, 1.1], [-1.1, -1.6], [1.6, -1.1]]
    .reduce((acc, [x, y]) => acc.add(tap(x, y).mul(0.1)), tap(0, 0).mul(0.2));
  const lit = scenePass.getTextureNode('output').add(soft);
  const glow = bloom(lit, 0.3, 0.6, 0.95);
  pipeline.outputColorTransform = false;
  pipeline.outputNode = fxaa(renderOutput(vec4(lit.add(glow).rgb.mul(uExposure), 1)));

  // ---- the sun as last drawn into the shadow map: redrawn once it has moved enough to see
  const drawn = v3();
  let candles = 0, scale = 1, lens = 54;

  function setLight(l) {
    const d = v3(l.dir).normalize();
    uSun.value.copy(d);
    beam.position.copy(d).multiplyScalar(40).add(beam.target.position);
    uBeam.value.setRGB(...l.color).multiplyScalar(l.direct * 3.4);
    if (drawn.distanceToSquared(d) > 1e-6) { drawn.copy(d); beam.shadow.needsUpdate = true; }
    uSunColor.value.set(...l.color).multiplyScalar(l.direct * 0.8);
    shafts.U.color.value.set(...l.color);
    shafts.U.power.value = l.direct * 0.42;
    windows.U.glowL.value.set(...l.left);
    windows.U.glowR.value.set(...l.right);
    windows.U.glowRose.value.set(...l.rose);
    windows.U.glowBack.value.set(...l.back);
    // light that has already bounced about the hall
    hemi.color.setRGB(...l.sky);
    hemi.intensity = 2.3;
    bounce.color.setRGB(...l.color);
    bounce.intensity = l.direct * 16 * Math.max(0.2, d.y);
    roseGlow.color.setRGB(...l.rose.map((c, i) => c * [1, 0.72, 0.85][i]));
    roseGlow.intensity = 14;
    windows.U.wet.value = l.wet;
    uExposure.value = l.exposure;
    candles = l.candles;
  }

  function resize() {
    const w = Math.max(8, canvas.clientWidth), h = Math.max(8, canvas.clientHeight);
    const ratio = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2.2e6 / (w * h))) * scale;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    uTexel.value.set(2 / (w * ratio), 2 / (h * ratio));
    camera.aspect = w / h;
    lens = camera.aspect >= 1.4 ? 54 : Math.min(78, 54 * (1.4 / camera.aspect) ** 0.6);
    camera.fov = lens;
    camera.updateProjectionMatrix();
    beam.shadow.needsUpdate = true;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // t: seconds since the start; view: { yaw, pitch, zoom } from view.js; look: -1..1, where the mouse leans it
  function render(t, view, look, still) {
    uTime.value = t;
    const s = still ? 0 : 1;
    const { at, to } = pose({ yaw: view.yaw + look.x * 0.06 + s * 0.03 * Math.sin(t / 23), pitch: view.pitch - look.y * 0.05 });
    camera.position.set(at[0], at[1] + s * 0.12 * Math.sin(t / 17), at[2]);
    camera.lookAt(...to);
    const fov = 2 * Math.atan(Math.tan(lens * Math.PI / 360) / view.zoom) * 180 / Math.PI;
    if (Math.abs(fov - camera.fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    const f = still ? 0.95 : 0.92 + 0.05 * Math.sin(t * 9.1) + 0.03 * Math.sin(t * 5.7);
    hall.lights.forEach((l, i) => { l.intensity = 9 * candles * (f + s * 0.02 * Math.sin(t * 7 + i)); });
    hall.U.power.value = candles;
    hall.flames.visible = candles > 0.01;
    pipeline.render();
  }

  return {
    render, setLight, fill: windows.fill,
    // for slow machines: draw fewer pixels
    coarser() { if (scale > 0.45) { scale *= 0.8; resize(); } },
  };
}
