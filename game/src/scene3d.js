// Three.js 0.186.1 3D Pinball Scene, Blender-baked PBR materials, multilevel SplineCurve3
// glass ramp, central Neon Vortex portal, dynamic lights, particle pools, 3 camera modes,
// and EffectComposer post-processing (UnrealBloomPass + SMAA + OutputPass).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.min.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.min.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.min.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.min.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.min.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.min.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.min.js';
import { CAMERAS, PALETTE, PHYSICS, TABLE } from './config.js';

function createGlowSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(180,245,255,0.85)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVortexSpiralTexture(inner = false) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Radial core glow
  const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.48);
  if (!inner) {
    core.addColorStop(0.0, 'rgba(120, 245, 255, 0.72)');
    core.addColorStop(0.20, 'rgba(0, 210, 255, 0.50)');
    core.addColorStop(0.52, 'rgba(230, 20, 185, 0.34)');
    core.addColorStop(0.84, 'rgba(0, 175, 240, 0.14)');
    core.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  } else {
    core.addColorStop(0.0, 'rgba(255, 200, 60, 0.65)');
    core.addColorStop(0.42, 'rgba(0, 210, 255, 0.36)');
    core.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Crisp logarithmic neon spiral arms
  const arms = inner ? 4 : 3;
  for (let a = 0; a < arms; a++) {
    const baseAngle = (a / arms) * Math.PI * 2;
    ctx.beginPath();
    for (let i = 0; i <= 110; i++) {
      const t = i / 110;
      const r = 18 + t * (size * 0.43);
      const ang = baseAngle + t * (inner ? -5.8 : 5.4);
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = a % 2 === 0 ? 'rgba(0, 232, 255, 0.90)' : 'rgba(255, 36, 198, 0.88)';
    ctx.lineWidth = inner ? 7 : 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.strokeStyle = 'rgba(210, 250, 255, 0.65)';
    ctx.lineWidth = inner ? 2 : 3;
    ctx.stroke();
  }

  // Concentric technical tick ring
  ctx.strokeStyle = 'rgba(255, 215, 70, 0.65)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.43, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLaneLetterTexture(letter, lit) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  if (lit) {
    grad.addColorStop(0.0, '#ffffff');
    grad.addColorStop(0.45, '#00f0ff');
    grad.addColorStop(0.85, '#0077aa');
    grad.addColorStop(1.0, '#002244');
  } else {
    grad.addColorStop(0.0, '#2a3860');
    grad.addColorStop(0.75, '#131a34');
    grad.addColorStop(1.0, '#0a0e20');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = lit ? '#a8fbff' : '#3a4c7a';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = lit ? '#051226' : '#8ea8d8';
  ctx.font = '900 72px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 64, 68);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFlipperGeometry(dir) {
  const len = TABLE.flippers.length;
  const r0 = TABLE.flippers.pivotR;
  const r1 = TABLE.flippers.tipR;
  const shape = new THREE.Shape();
  // Tapered capsule profile in XY, extruded along depth then rotated to XZ
  if (dir > 0) {
    shape.absarc(0, 0, r0, Math.PI * 0.5, Math.PI * 1.5, false);
    shape.lineTo(len, -r1);
    shape.absarc(len, 0, r1, -Math.PI * 0.5, Math.PI * 0.5, false);
    shape.lineTo(0, r0);
  } else {
    shape.absarc(0, 0, r0, -Math.PI * 0.5, Math.PI * 0.5, false);
    shape.lineTo(-len, r1);
    shape.absarc(-len, 0, r1, Math.PI * 0.5, Math.PI * 1.5, false);
    shape.lineTo(0, -r0);
  }
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: TABLE.flippers.height,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 16,
  });
  // Rotate so extrusion lies along +Y (from y=0.02 to y=0.26) and blade runs along ±X
  geom.rotateX(-Math.PI / 2);
  return geom;
}

function buildRampRibbonGeometry(curve, segments = 48, halfWidth = 0.21, wallH = 0.14) {
  // Build U-shaped glass trough along 3D CatmullRomCurve3
  const pts = curve.getPoints(segments);
  const positions = [];
  const uvs = [];
  const indices = [];

  const profile = [
    { off: -halfWidth, y: wallH },
    { off: -halfWidth, y: 0.0 },
    { off: halfWidth, y: 0.0 },
    { off: halfWidth, y: wallH },
  ];
  const pCount = profile.length;

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const p = pts[i];
    const tangent = curve.getTangent(u).normalize();
    // Side vector perpendicular to tangent and world +Y
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    for (let j = 0; j < pCount; j++) {
      const pr = profile[j];
      positions.push(
        p.x + side.x * pr.off,
        p.y - 0.08 + pr.y,
        p.z + side.z * pr.off,
      );
      uvs.push(j / (pCount - 1), u * 6);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < pCount - 1; j++) {
      const a = i * pCount + j;
      const b = a + 1;
      const c = (i + 1) * pCount + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildHelixSpringGeometry(radius = 0.085, length = 0.65, turns = 9) {
  const pts = [];
  const total = turns * 14;
  for (let i = 0; i <= total; i++) {
    const t = i / total;
    const ang = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * radius, Math.sin(ang) * radius, t * length));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, total, 0.017, 6, false);
}

export function createScene3D(canvas, options = {}) {
  const isShotMode = Boolean(options.shotMode);
  const initW = options.width || canvas.clientWidth || window.innerWidth || 1280;
  const initH = options.height || canvas.clientHeight || window.innerHeight || 800;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(isShotMode ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initW, initH, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040611);

  // Subtle studio metallic reflections via vendored RoomEnvironment
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.50;

  let cameraIndex = 0;
  const camCfg = CAMERAS[0];
  const camera = new THREE.PerspectiveCamera(camCfg.fov, initW / initH, 0.1, 60);
  camera.position.set(...camCfg.pos);
  const camLookTarget = new THREE.Vector3(...camCfg.lookAt);
  camera.lookAt(camLookTarget);

  // Post-processing pipeline: RenderPass -> UnrealBloomPass -> SMAAPass -> OutputPass
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(initW, initH),
    0.24, // strength: surgical neon glow with rich dark obsidian contrast
    0.26, // radius
    0.94, // threshold: only true neon peaks bloom
  );
  composer.addPass(bloomPass);

  const smaaPass = new SMAAPass();
  composer.addPass(smaaPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // Load Blender 5.2.5 Cycles-baked PBR textures
  let resolveReady;
  const readyPromise = new Promise((res) => { resolveReady = res; });
  const manager = new THREE.LoadingManager(
    () => resolveReady(true),
    undefined,
    () => resolveReady(false),
  );
  const texLoader = new THREE.TextureLoader(manager);
  const loadTex = (file, srgb = true, repeat = null) => {
    const t = texLoader.load(`./textures/${file}`);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (repeat) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat[0], repeat[1]);
    }
    return t;
  };

  const tex = {
    pfAlbedo: loadTex('playfield_albedo.png', true),
    pfEmissive: loadTex('playfield_emissive.png', true),
    pfRough: loadTex('playfield_roughness.png', false),
    pfNormal: loadTex('playfield_normal.png', false),
    metalAlbedo: loadTex('brushed_metal_albedo.png', true, [2, 4]),
    metalRough: loadTex('brushed_metal_roughness.png', false, [2, 4]),
    metalNormal: loadTex('brushed_metal_normal.png', false, [2, 4]),
    bumperAlbedo: loadTex('bumper_cap_albedo.png', true),
    bumperEmissive: loadTex('bumper_cap_emissive.png', true),
    bumperNormal: loadTex('bumper_cap_normal.png', false),
    neonStrip: loadTex('neon_strip_emissive.png', true, [1, 1]),
  };

  // Lighting rig (balanced high-contrast dark arcade cabinet lighting)
  scene.add(new THREE.AmbientLight(0x1b2444, 0.38));
  scene.add(new THREE.HemisphereLight(0x4a82cc, 0x100820, 0.36));

  const keyLight = new THREE.DirectionalLight(0xeef6ff, 1.15);
  keyLight.position.set(2.8, 10.5, 4.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(512, 512);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 22;
  keyLight.shadow.camera.left = -4.2;
  keyLight.shadow.camera.right = 4.2;
  keyLight.shadow.camera.top = 5.4;
  keyLight.shadow.camera.bottom = -5.4;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xff2ec4, 0.52);
  rimLight.position.set(-4.8, 5.5, -4.5);
  scene.add(rimLight);

  const cyanFill = new THREE.DirectionalLight(0x00d4ff, 0.38);
  cyanFill.position.set(4.5, 4.5, -2.5);
  scene.add(cyanFill);

  // Shared PBR materials
  const metalMat = new THREE.MeshStandardMaterial({
    map: tex.metalAlbedo,
    roughnessMap: tex.metalRough,
    normalMap: tex.metalNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    color: 0x6f7e9c,
    metalness: 0.82,
    roughness: 0.38,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe6f8,
    metalness: 0.92,
    roughness: 0.14,
  });

  const neonCyanMat = new THREE.MeshStandardMaterial({
    color: 0x0a3448,
    emissive: 0x00d8ff,
    emissiveIntensity: 0.92,
    roughness: 0.25,
    metalness: 0.2,
  });

  const neonMagentaMat = new THREE.MeshStandardMaterial({
    color: 0x3b0b32,
    emissive: 0xff1ec8,
    emissiveIntensity: 0.90,
    roughness: 0.25,
    metalness: 0.2,
  });

  const neonOrangeMat = new THREE.MeshStandardMaterial({
    color: 0x4a1d06,
    emissive: 0xff6a00,
    emissiveIntensity: 0.92,
    roughness: 0.25,
    metalness: 0.2,
  });

  const neonGoldMat = new THREE.MeshStandardMaterial({
    color: 0x523b08,
    emissive: 0xffc830,
    emissiveIntensity: 1.0,
    roughness: 0.22,
    metalness: 0.3,
  });

  const neonStripMat = new THREE.MeshStandardMaterial({
    color: 0x101424,
    emissive: 0xffffff,
    emissiveMap: tex.neonStrip,
    emissiveIntensity: 0.78,
    roughness: 0.25,
    metalness: 0.3,
  });

  // Table root group (receives subtle screen shake cleanly without moving HUD)
  const tableGroup = new THREE.Group();
  scene.add(tableGroup);

  // Deep midnight void plane underneath cabinet
  const bgFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshBasicMaterial({ color: 0x040611 }),
  );
  bgFloor.rotation.x = -Math.PI / 2;
  bgFloor.position.y = -0.68;
  scene.add(bgFloor);

  // Playfield glass-lacquered deck with Blender Cycles PBR maps
  const playfieldMat = new THREE.MeshPhysicalMaterial({
    map: tex.pfAlbedo,
    color: 0x8e9cc0,
    emissive: 0xffffff,
    emissiveMap: tex.pfEmissive,
    emissiveIntensity: 0.52,
    roughnessMap: tex.pfRough,
    normalMap: tex.pfNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    metalness: 0.20,
    roughness: 0.42,
    clearcoat: 0.62,
    clearcoatRoughness: 0.16,
  });
  const playfieldMesh = new THREE.Mesh(new THREE.PlaneGeometry(TABLE.width, TABLE.length), playfieldMat);
  playfieldMesh.rotation.x = -Math.PI / 2;
  playfieldMesh.position.set(0, 0, 0);
  playfieldMesh.receiveShadow = true;
  tableGroup.add(playfieldMesh);

  // Static geometry batching helpers (reduces draw calls while keeping visuals identical)
  const normGeom = (g) => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(out.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') out.deleteAttribute(k);
    }
    out.clearGroups();
    return out;
  };
  const placeGeom = (g, x, y, z, rx = 0, ry = 0) => {
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    const out = normGeom(g);
    g.dispose();
    return out;
  };
  const staticMetal = [];
  const staticChrome = [];
  const staticChromeShadow = [];
  const staticNeonCyan = [];
  const staticNeonMag = [];
  const staticNeonStrip = [];
  const staticSlots = [];
  const batchMap = new Map([
    [metalMat, staticMetal],
    [neonCyanMat, staticNeonCyan],
    [neonMagentaMat, staticNeonMag],
    [neonStripMat, staticNeonStrip],
  ]);

  // Cabinet base slabs matching rounded upper arch silhouette
  staticMetal.push(placeGeom(new THREE.BoxGeometry(5.32, 0.56, 5.96), 0, -0.30, 1.38));
  staticMetal.push(placeGeom(
    new THREE.CylinderGeometry(TABLE.arch.radius + 0.36, TABLE.arch.radius + 0.36, 0.56, 36, 1, false, -Math.PI * 0.5, Math.PI),
    TABLE.arch.cx, -0.30, TABLE.arch.cz,
  ));

  const addWallMesh = (x1, z1, x2, z2, thick, h, mat, yBase = 0, neonTopMat = null) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return;
    const angle = Math.atan2(-dz, dx);
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const wallBox = new THREE.BoxGeometry(len + 0.03, h, thick);
    const targetBatch = batchMap.get(mat);
    if (targetBatch) {
      targetBatch.push(placeGeom(wallBox, mx, yBase + h * 0.5, mz, 0, angle));
    } else {
      const mesh = new THREE.Mesh(wallBox, mat);
      mesh.position.set(mx, yBase + h * 0.5, mz);
      mesh.rotation.y = angle;
      mesh.receiveShadow = true;
      tableGroup.add(mesh);
    }

    if (neonTopMat) {
      const trimBox = new THREE.BoxGeometry(len + 0.02, 0.032, thick * 0.55);
      const trimBatch = batchMap.get(neonTopMat);
      if (trimBatch) {
        trimBatch.push(placeGeom(trimBox, mx, yBase + h + 0.016, mz, 0, angle));
      } else {
        const trim = new THREE.Mesh(trimBox, neonTopMat);
        trim.position.set(mx, yBase + h + 0.016, mz);
        trim.rotation.y = angle;
        tableGroup.add(trim);
      }
    }
  };

  // Outer cabinet walls, front trough, and semicircular upper arch
  addWallMesh(-2.46, -1.62, -2.46, 4.30, 0.32, 0.48, metalMat, 0, neonStripMat);
  addWallMesh(2.46, -1.62, 2.46, 4.30, 0.32, 0.48, metalMat, 0, neonStripMat);
  addWallMesh(-2.55, 4.26, 2.55, 4.26, 0.24, 0.42, metalMat, 0, neonMagentaMat);

  const archShape = new THREE.Shape();
  archShape.absarc(0, 0, TABLE.arch.radius + 0.32, 0, Math.PI, false);
  archShape.absarc(0, 0, TABLE.arch.radius, Math.PI, 0, true);
  archShape.closePath();
  const archGeom = new THREE.ExtrudeGeometry(archShape, { depth: 0.48, bevelEnabled: false, curveSegments: 32 });
  staticMetal.push(placeGeom(archGeom, TABLE.arch.cx, 0, TABLE.arch.cz, -Math.PI / 2));

  const archPts = [];
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI;
    archPts.push(new THREE.Vector3(
      TABLE.arch.cx + Math.cos(a) * (TABLE.arch.radius + 0.14),
      0.50,
      TABLE.arch.cz - Math.sin(a) * (TABLE.arch.radius + 0.14),
    ));
  }
  const archTrimCurve = new THREE.CatmullRomCurve3(archPts);
  const archTrimGeom = new THREE.TubeGeometry(archTrimCurve, 36, 0.028, 8, false);
  staticNeonCyan.push(normGeom(archTrimGeom));
  archTrimGeom.dispose();

  // Plunger divider wall, chrome cap, and shooter gate
  addWallMesh(TABLE.dividerX, TABLE.dividerTopZ, TABLE.dividerX, 4.18, 0.064, 0.34, metalMat, 0, neonOrangeMat);
  staticChrome.push(placeGeom(new THREE.CylinderGeometry(0.045, 0.045, 0.38, 12), TABLE.dividerX, 0.19, TABLE.dividerTopZ));
  addWallMesh(TABLE.gate.ax, TABLE.gate.az, TABLE.gate.bx, TABLE.gate.bz, 0.02, 0.28, neonCyanMat, 0.05, null);

  // Inlane dividers & angled flipper feed rails
  const seenInlanePosts = new Set();
  for (const seg of TABLE.inlanes) {
    addWallMesh(seg.x1, seg.z1, seg.x2, seg.z2, 0.056, 0.24, metalMat, 0, neonCyanMat);
    for (const [px, pz] of [[seg.x1, seg.z1], [seg.x2, seg.z2]]) {
      const k = `${px},${pz}`;
      if (seenInlanePosts.has(k)) continue;
      seenInlanePosts.add(k);
      staticChrome.push(placeGeom(new THREE.CylinderGeometry(0.042, 0.046, 0.28, 12), px, 0.14, pz));
    }
  }

  // Lower apron funnels & recessed dark drain pit
  addWallMesh(-2.30, 3.48, -1.06, 4.24, 0.12, 0.26, metalMat, 0, neonMagentaMat);
  addWallMesh(1.90, 3.48, 0.66, 4.24, 0.12, 0.26, metalMat, 0, neonMagentaMat);
  const drainPit = new THREE.Mesh(
    new THREE.PlaneGeometry(1.76, 0.72),
    new THREE.MeshBasicMaterial({ color: 0x020208 }),
  );
  drainPit.rotation.x = -Math.PI / 2;
  drainPit.position.set(-0.20, 0.004, 3.88);
  tableGroup.add(drainPit);
  const drainWarn = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.015, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x440812, emissive: 0xff2848, emissiveIntensity: 1.7 }),
  );
  drainWarn.position.set(-0.20, 0.01, 3.74);
  tableGroup.add(drainWarn);

  // Rollover lane posts POST-1..4
  for (const p of TABLE.posts) {
    staticChromeShadow.push(placeGeom(new THREE.CylinderGeometry(p.r, p.r * 1.15, 0.30, 14), p.x, 0.15, p.z));
    staticNeonCyan.push(placeGeom(new THREE.SphereGeometry(p.r * 1.1, 10, 8), p.x, 0.31, p.z));
  }

  // Rollover lane lamps P, E, R (crisp lit vs unlit textures + glowing rings)
  const rolloverVisuals = TABLE.rollovers.map((r) => {
    const litTex = createLaneLetterTexture(r.label, true);
    const offTex = createLaneLetterTexture(r.label, false);
    const lensMat = new THREE.MeshStandardMaterial({
      map: offTex,
      emissive: 0x00e5ff,
      emissiveMap: litTex,
      emissiveIntensity: 0.08,
      roughness: 0.2,
    });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), lensMat);
    lens.rotation.x = -Math.PI / 2;
    lens.position.set(r.x, 0.012, r.z);
    tableGroup.add(lens);

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x152540,
      emissive: 0x00e5ff,
      emissiveIntensity: 0.15,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.016, 8, 24), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(r.x, 0.018, r.z);
    tableGroup.add(ring);

    return { lensMat, ringMat, litTex, offTex };
  });

  // =========================================================================
  // CENTRAL NEON VORTEX 3D ASSEMBLY at (-0.20, 0.95)
  // =========================================================================
  const vortexGroup = new THREE.Group();
  vortexGroup.position.set(TABLE.vortex.x, 0, TABLE.vortex.z);
  tableGroup.add(vortexGroup);

  const spiralOuterMat = new THREE.MeshBasicMaterial({
    map: createVortexSpiralTexture(false),
    transparent: true,
    opacity: 0.70,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    color: 0xd8f4ff,
  });
  const spiralOuter = new THREE.Mesh(new THREE.CircleGeometry(TABLE.vortex.captureRadius * 1.02, 48), spiralOuterMat);
  spiralOuter.rotation.x = -Math.PI / 2;
  spiralOuter.position.y = 0.016;
  vortexGroup.add(spiralOuter);

  const spiralInnerMat = new THREE.MeshBasicMaterial({
    map: createVortexSpiralTexture(true),
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    color: 0x33e0ff,
  });
  const spiralInner = new THREE.Mesh(new THREE.CircleGeometry(TABLE.vortex.captureRadius * 0.64, 40), spiralInnerMat);
  spiralInner.rotation.x = -Math.PI / 2;
  spiralInner.position.y = 0.024;
  vortexGroup.add(spiralInner);

  const vortexRimMat = new THREE.MeshStandardMaterial({
    color: 0x102238,
    emissive: 0x00d8ff,
    emissiveIntensity: 1.0,
    metalness: 0.7,
    roughness: 0.22,
  });
  const vortexRim = new THREE.Mesh(new THREE.TorusGeometry(TABLE.vortex.captureRadius, 0.024, 10, 48), vortexRimMat);
  vortexRim.rotation.x = Math.PI / 2;
  vortexRim.position.y = 0.024;
  vortexGroup.add(vortexRim);

  const vortexCoreMat = new THREE.MeshStandardMaterial({
    color: 0x180c2e,
    emissive: 0xff1ec8,
    emissiveIntensity: 1.15,
    roughness: 0.18,
  });
  const vortexCoreRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 10, 32), vortexCoreMat);
  vortexCoreRing.rotation.x = Math.PI / 2;
  vortexCoreRing.position.y = 0.030;
  vortexGroup.add(vortexCoreRing);

  // 5 radial orbit charge pip lamps around the Vortex ring (light up as orbits 1..5 accumulate!)
  const vortexPips = [];
  for (let i = 0; i < 5; i++) {
    const ang = -Math.PI * 0.5 + (i / 5) * Math.PI * 2;
    const pipMat = new THREE.MeshStandardMaterial({
      color: 0x182238,
      emissive: i === 4 ? 0xff3b30 : 0x00e5ff,
      emissiveIntensity: 0.18,
    });
    const pip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.026, 12), pipMat);
    pip.position.set(Math.cos(ang) * (TABLE.vortex.captureRadius + 0.09), 0.015, Math.sin(ang) * (TABLE.vortex.captureRadius + 0.09));
    vortexGroup.add(pip);
    vortexPips.push(pipMat);
  }

  // Dynamic Vortex PointLight (tight local glow without washing out playfield)
  const vortexLight = new THREE.PointLight(0x00d8ff, 1.2, 2.5, 2.0);
  vortexLight.position.set(TABLE.vortex.x, 0.52, TABLE.vortex.z);
  tableGroup.add(vortexLight);

  // Swirling Vortex ambient particle ring (36 glowing points)
  const vpCount = 36;
  const vpPos = new Float32Array(vpCount * 3);
  const vpCol = new Float32Array(vpCount * 3);
  const vpSeeds = [];
  for (let i = 0; i < vpCount; i++) {
    const a = (i / vpCount) * Math.PI * 2;
    const r = 0.24 + (i % 6) * 0.11;
    vpSeeds.push({ a, r, speed: 1.4 + (i % 5) * 0.35, yOff: (i % 7) * 0.04 });
    const c = i % 2 === 0 ? new THREE.Color(0x00e5ff) : new THREE.Color(0xff2ec4);
    vpCol[i * 3] = c.r;
    vpCol[i * 3 + 1] = c.g;
    vpCol[i * 3 + 2] = c.b;
  }
  const vpGeom = new THREE.BufferGeometry();
  vpGeom.setAttribute('position', new THREE.BufferAttribute(vpPos, 3));
  vpGeom.setAttribute('color', new THREE.BufferAttribute(vpCol, 3));
  const glowSprite = createGlowSpriteTexture();
  const vortexParticles = new THREE.Points(
    vpGeom,
    new THREE.PointsMaterial({
      size: 0.14,
      map: glowSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  vortexGroup.add(vortexParticles);

  // =========================================================================
  // 3 POP BUMPERS (B1, B2, B3) with Blender-baked caps & dynamic PointLights
  // =========================================================================
  const bumperVisuals = TABLE.bumpers.map((b) => {
    const grp = new THREE.Group();
    grp.position.set(b.x, 0, b.z);
    tableGroup.add(grp);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.72, b.r * 0.88, 0.22, 22), chromeMat);
    base.position.y = 0.11;
    base.castShadow = true;
    grp.add(base);

    const skirtMat = new THREE.MeshStandardMaterial({
      color: b.color,
      emissive: b.color,
      emissiveIntensity: 0.60,
      roughness: 0.25,
    });
    const skirt = new THREE.Mesh(new THREE.TorusGeometry(b.r * 0.94, 0.036, 10, 28), skirtMat);
    skirt.rotation.x = Math.PI / 2;
    skirt.position.y = 0.14;
    grp.add(skirt);

    const capMat = new THREE.MeshStandardMaterial({
      map: tex.bumperAlbedo,
      emissive: new THREE.Color(b.color),
      emissiveMap: tex.bumperEmissive,
      emissiveIntensity: 0.68,
      normalMap: tex.bumperNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      metalness: 0.42,
      roughness: 0.28,
    });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(b.visualR, b.visualR * 0.86, 0.13, 24), capMat);
    cap.position.y = 0.29;
    cap.castShadow = true;
    grp.add(cap);

    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: b.lightColor,
      emissiveIntensity: 0.90,
      roughness: 0.18,
    });
    const crown = new THREE.Mesh(new THREE.TorusGeometry(b.visualR * 0.76, 0.022, 8, 24), crownMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.36;
    grp.add(crown);

    const light = new THREE.PointLight(b.lightColor, 0.65, 2.2, 2.0);
    light.position.set(b.x, 0.56, b.z);
    tableGroup.add(light);

    return { cfg: b, grp, cap, skirtMat, capMat, crownMat, light };
  });

  // =========================================================================
  // MULTILEVEL ELEVATED GLASS RAMP via CatmullRomCurve3 (SplineCurve3)
  // =========================================================================
  const rampVecs = TABLE.ramp.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const rampCurve = new THREE.CatmullRomCurve3(rampVecs);

  const rampGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea8d8,
    emissive: 0x005888,
    emissiveIntensity: 0.30,
    transparent: true,
    opacity: 0.30,
    roughness: 0.10,
    metalness: 0.15,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
  });
  const rampRibbon = new THREE.Mesh(buildRampRibbonGeometry(rampCurve, 44, 0.22, 0.15), rampGlassMat);
  tableGroup.add(rampRibbon);

  // Dual bright neon guide tubes along the ramp edges
  const leftRailPts = [];
  const rightRailPts = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const p = rampCurve.getPoint(u);
    const t = rampCurve.getTangent(u).normalize();
    const side = new THREE.Vector3(-t.z, 0, t.x).normalize();
    leftRailPts.push(new THREE.Vector3(p.x - side.x * 0.22, p.y + 0.08, p.z - side.z * 0.22));
    rightRailPts.push(new THREE.Vector3(p.x + side.x * 0.22, p.y + 0.08, p.z + side.z * 0.22));
  }
  const rampOuterRailMat = new THREE.MeshStandardMaterial({
    color: 0x0a3048,
    emissive: 0x00e5ff,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });
  const rampInnerRailMat = new THREE.MeshStandardMaterial({
    color: 0x3b0b32,
    emissive: 0xff2ec4,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });
  tableGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftRailPts), 44, 0.022, 8, false), rampOuterRailMat));
  tableGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightRailPts), 44, 0.022, 8, false), rampInnerRailMat));

  // Ramp support pillars down to playfield
  for (const u of [0.28, 0.56, 0.84]) {
    const p = rampCurve.getPoint(u);
    const h = Math.max(0.08, p.y - 0.08);
    staticChrome.push(placeGeom(new THREE.CylinderGeometry(0.026, 0.036, h, 8), p.x, h * 0.5, p.z));
  }

  // Neon archway over ramp mouth (-1.70, 0.42) so entry reads clearly
  const rampGateArchMat = new THREE.MeshStandardMaterial({
    color: 0x0a3650,
    emissive: 0x00e5ff,
    emissiveIntensity: 1.1,
  });
  const rampGateArch = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.024, 8, 20, Math.PI), rampGateArchMat);
  rampGateArch.position.set(-1.70, 0.14, 0.42);
  tableGroup.add(rampGateArch);

  // 3 Drop Targets (DT-1..3) on right wall
  const targetVisuals = TABLE.dropTargets.map((dt) => {
    staticSlots.push(placeGeom(new THREE.BoxGeometry(0.14, 0.02, dt.d + 0.05), dt.x, 0.008, dt.z));

    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xe62e18,
      emissive: 0xff3b18,
      emissiveIntensity: 0.82,
      roughness: 0.26,
      metalness: 0.25,
    });
    const grp = new THREE.Group();
    grp.position.set(dt.x, 0.17, dt.z);
    tableGroup.add(grp);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(dt.w, 0.32, dt.d), bladeMat);
    blade.castShadow = true;
    grp.add(blade);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(dt.w + 0.02, 0.045, dt.d + 0.02), neonGoldMat);
    cap.position.y = 0.17;
    grp.add(cap);

    return { grp, bladeMat };
  });

  // =========================================================================
  // 2 SLINGSHOTS (SL-L, SL-R)
  // =========================================================================
  const slingVisuals = TABLE.slingshots.map((s) => {
    const shape = new THREE.Shape();
    shape.moveTo(s.a.x, -s.a.z);
    shape.lineTo(s.b.x, -s.b.z);
    shape.lineTo(s.c.x, -s.c.z);
    shape.closePath();

    const bodyGeom = new THREE.ExtrudeGeometry(shape, { depth: 0.20, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
    bodyGeom.rotateX(-Math.PI / 2);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x0a1e38,
      emissive: 0x0088bb,
      emissiveIntensity: 0.24,
      roughness: 0.24,
      metalness: 0.58,
    });
    const bodyMesh = new THREE.Mesh(bodyGeom, bodyMat);
    bodyMesh.position.y = 0.02;
    bodyMesh.castShadow = true;
    tableGroup.add(bodyMesh);

    // Kicker neon rubber strip on hypotenuse A-C
    const dx = s.c.x - s.a.x;
    const dz = s.c.z - s.a.z;
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(-dz, dx);
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x22d8ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 0.92,
      roughness: 0.25,
    });
    const rubber = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.042), rubberMat);
    rubber.position.set((s.a.x + s.c.x) * 0.5 + s.nx * 0.02, 0.14, (s.a.z + s.c.z) * 0.5 + s.nz * 0.02);
    rubber.rotation.y = ang;
    tableGroup.add(rubber);

    // 3 chrome posts at vertices
    for (const pt of [s.a, s.b, s.c]) {
      staticChrome.push(placeGeom(new THREE.CylinderGeometry(0.052, 0.058, 0.30, 12), pt.x, 0.15, pt.z));
      staticNeonCyan.push(placeGeom(new THREE.SphereGeometry(0.054, 10, 8), pt.x, 0.30, pt.z));
    }

    return { bodyMat, rubberMat };
  });

  // Flush merged static meshes into tableGroup (1 draw call per material batch)
  const addMerged = (geoms, mat, castShadow = false, receiveShadow = false) => {
    if (!geoms.length) return;
    const merged = mergeGeometries(geoms, false);
    for (const g of geoms) g.dispose();
    if (!merged) return;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    tableGroup.add(m);
  };
  addMerged(staticMetal, metalMat, false, true);
  addMerged(staticChrome, chromeMat);
  addMerged(staticChromeShadow, chromeMat, true, false);
  addMerged(staticNeonCyan, neonCyanMat);
  addMerged(staticNeonMag, neonMagentaMat);
  addMerged(staticNeonStrip, neonStripMat);
  addMerged(staticSlots, new THREE.MeshStandardMaterial({ color: 0x140d18, emissive: 0xff4518, emissiveIntensity: 0.35 }));

  // =========================================================================
  // 2 FLIPPERS (FL-L, FL-R) — bright arcade red + white + glowing trim
  // =========================================================================
  const buildFlipperVisual = (side) => {
    const cfg = TABLE.flippers[side];
    const dir = side === 'left' ? 1 : -1;
    const grp = new THREE.Group();
    grp.position.set(cfg.px, 0.02, cfg.pz);
    grp.rotation.y = cfg.restAngle;
    tableGroup.add(grp);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xe81c2e,
      emissive: 0xcc1422,
      emissiveIntensity: 0.42,
      roughness: 0.24,
      metalness: 0.28,
    });
    const blade = new THREE.Mesh(buildFlipperGeometry(dir), bodyMat);
    blade.castShadow = true;
    grp.add(blade);

    // High-contrast crisp white top stripe for classic pinball readability
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xf4f8ff,
      emissive: 0xdde8ff,
      emissiveIntensity: 0.28,
      roughness: 0.18,
    });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(TABLE.flippers.length * 0.78, 0.03, 0.068), stripeMat);
    stripe.position.set(dir * TABLE.flippers.length * 0.45, TABLE.flippers.height + 0.02, 0);
    grp.add(stripe);

    // Gold metallic pivot hub cap
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, TABLE.flippers.height + 0.06, 16), neonGoldMat);
    hub.position.set(0, (TABLE.flippers.height + 0.06) * 0.5, 0);
    grp.add(hub);

    return { grp, bodyMat, stripeMat };
  };
  const leftFlipperMesh = buildFlipperVisual('left');
  const rightFlipperMesh = buildFlipperVisual('right');

  // =========================================================================
  // HOOKE SPRING PLUNGER + GOLDEN SKILL BAND in shooter lane
  // =========================================================================
  const plungerGroup = new THREE.Group();
  plungerGroup.position.set(TABLE.plungerX, PHYSICS.ballRadius, TABLE.plungerFloorZ);
  tableGroup.add(plungerGroup);

  const plungerTip = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.08, 16), neonGoldMat);
  plungerTip.rotation.x = Math.PI / 2;
  plungerTip.position.z = 0.04;
  plungerGroup.add(plungerTip);

  const plungerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.40, 12), chromeMat);
  plungerRod.rotation.x = Math.PI / 2;
  plungerRod.position.z = 0.22;
  plungerGroup.add(plungerRod);

  const springMesh = new THREE.Mesh(buildHelixSpringGeometry(0.082, 0.42, 8), chromeMat);
  springMesh.position.set(TABLE.plungerX, PHYSICS.ballRadius, TABLE.plungerFloorZ + 0.06);
  tableGroup.add(springMesh);

  // Golden Skill-Shot band indicator along the plunger lane wall
  const skillBandMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.30, 0.014, 0.34),
    new THREE.MeshStandardMaterial({
      color: 0xffc820,
      emissive: 0xffa600,
      emissiveIntensity: 1.05,
      roughness: 0.25,
    }),
  );
  skillBandMesh.position.set(TABLE.plungerX, 0.01, TABLE.plungerRestZ + 0.24);
  tableGroup.add(skillBandMesh);

  // =========================================================================
  // HIGH-CONTRAST SOLAR CHROME-GOLD PINBALL + DARK-RIM HALO + COMET TRAIL
  // =========================================================================
  const ballMat = new THREE.MeshStandardMaterial({
    color: 0xffdf7a,
    metalness: 0.88,
    roughness: 0.14,
    emissive: 0xd98200,
    emissiveIntensity: 0.28,
    envMapIntensity: 2.1,
  });
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(PHYSICS.ballRadius * 1.42, 28, 20), ballMat);
  ballMesh.castShadow = true;
  ballMesh.position.set(TABLE.plungerX, PHYSICS.ballRadius, TABLE.plungerRestZ);
  tableGroup.add(ballMesh);

  // Dark contact shadow + crisp solar-gold halo ring in 1 texture (0 extra draw calls)
  const makeBallHaloTexture = () => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const cx = 64;
    const cy = 64;
    // Controlled warm solar aura (stays crisp under UnrealBloomPass)
    const outer = ctx.createRadialGradient(cx, cy, 26, cx, cy, 62);
    outer.addColorStop(0.0, 'rgba(255, 196, 40, 0.0)');
    outer.addColorStop(0.44, 'rgba(255, 204, 56, 0.72)');
    outer.addColorStop(0.64, 'rgba(255, 136, 18, 0.36)');
    outer.addColorStop(1.0, 'rgba(255, 96, 0, 0.0)');
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, 128, 128);
    // Crisp dark contact rim so the 3D sphere silhouette pops even over bright Vortex rings
    const inner = ctx.createRadialGradient(cx, cy, 0, cx, cy, 34);
    inner.addColorStop(0.0, 'rgba(4, 6, 18, 0.94)');
    inner.addColorStop(0.78, 'rgba(4, 6, 18, 0.88)');
    inner.addColorStop(1.0, 'rgba(4, 6, 18, 0.0)');
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();
    // Crisp gold locator ring
    ctx.strokeStyle = '#ffcf40';
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const ballHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(PHYSICS.ballRadius * 5.0, PHYSICS.ballRadius * 5.0),
    new THREE.MeshBasicMaterial({
      map: makeBallHaloTexture(),
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ballHalo.rotation.x = -Math.PI / 2;
  ballHalo.position.set(TABLE.plungerX, 0.022, TABLE.plungerRestZ);
  tableGroup.add(ballHalo);

  const ballLight = new THREE.PointLight(0xffcc44, 0.95, 2.0, 2.0);
  ballLight.position.set(TABLE.plungerX, 0.35, TABLE.plungerRestZ);
  tableGroup.add(ballLight);

  // Ball trail via single InstancedMesh (1 draw call for all 16 tapered comet segments!)
  const TRAIL_LEN = 16;
  const trailGeom = new THREE.SphereGeometry(PHYSICS.ballRadius * 1.04, 12, 10);
  const trailMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const trailInstanced = new THREE.InstancedMesh(trailGeom, trailMat, TRAIL_LEN);
  const trailDummy = new THREE.Object3D();
  const cGold = new THREE.Color(0xffe575);
  const cOrange = new THREE.Color(0xff7b1c);
  const cMag = new THREE.Color(0xff2ec4);
  for (let i = 0; i < TRAIL_LEN; i++) {
    const col = i < 5 ? cGold : (i < 10 ? cOrange : cMag);
    trailInstanced.setColorAt(i, col);
    trailDummy.position.set(0, -10, 0);
    trailDummy.scale.setScalar(0.001);
    trailDummy.updateMatrix();
    trailInstanced.setMatrixAt(i, trailDummy.matrix);
  }
  trailInstanced.instanceColor.needsUpdate = true;
  trailInstanced.instanceMatrix.needsUpdate = true;
  trailInstanced.frustumCulled = false;
  tableGroup.add(trailInstanced);

  // =========================================================================
  // REUSABLE 3D SPARK PARTICLE POOL (240 particles, 1 draw call)
  // =========================================================================
  const MAX_SPARKS = 240;
  const sparkPos = new Float32Array(MAX_SPARKS * 3);
  const sparkCol = new Float32Array(MAX_SPARKS * 3);
  const sparkData = [];
  for (let i = 0; i < MAX_SPARKS; i++) {
    sparkData.push({ active: false, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.45 });
    sparkPos[i * 3 + 1] = -10;
  }
  const sparkGeom = new THREE.BufferGeometry();
  sparkGeom.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeom.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparkPoints = new THREE.Points(
    sparkGeom,
    new THREE.PointsMaterial({
      size: 0.16,
      map: glowSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  tableGroup.add(sparkPoints);

  let sparkCursor = 0;
  let sparkRngState = 1337;
  const nextSparkRand = () => {
    sparkRngState = (sparkRngState * 1664525 + 1013904223) >>> 0;
    return sparkRngState / 4294967296;
  };

  function spawnSparkBurst(x, y, z, colorHex, count = 12) {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const slot = sparkData[sparkCursor];
      sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
      const ang = nextSparkRand() * Math.PI * 2;
      const spd = 1.6 + nextSparkRand() * 3.8;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = 1.2 + nextSparkRand() * 2.6;
      slot.vz = Math.sin(ang) * spd;
      slot.age = 0;
      slot.life = 0.28 + nextSparkRand() * 0.26;
      sparkCol[sparkCursor * 3] = col.r;
      sparkCol[sparkCursor * 3 + 1] = col.g;
      sparkCol[sparkCursor * 3 + 2] = col.b;
    }
    sparkGeom.attributes.color.needsUpdate = true;
  }

  function updateSparks(dt) {
    let dirty = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = sparkData[i];
      if (!s.active) continue;
      dirty = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        sparkPos[i * 3 + 1] = -10;
        continue;
      }
      s.vy -= 7.5 * dt;
      s.x += s.vx * dt;
      s.y = Math.max(0.03, s.y + s.vy * dt);
      s.z += s.vz * dt;
      sparkPos[i * 3] = s.x;
      sparkPos[i * 3 + 1] = s.y;
      sparkPos[i * 3 + 2] = s.z;
    }
    if (dirty) sparkGeom.attributes.position.needsUpdate = true;
  }

  // Camera controller (Isometric / Dynamic Ball Follow / Top-Down)
  const desiredCamPos = new THREE.Vector3(...CAMERAS[0].pos);
  const desiredLookAt = new THREE.Vector3(...CAMERAS[0].lookAt);
  let desiredFov = CAMERAS[0].fov;

  function setCameraMode(indexOrId) {
    if (typeof indexOrId === 'string') {
      const found = CAMERAS.findIndex((c) => c.id === indexOrId);
      if (found >= 0) cameraIndex = found;
    } else if (typeof indexOrId === 'number') {
      cameraIndex = ((indexOrId % CAMERAS.length) + CAMERAS.length) % CAMERAS.length;
    }
    return CAMERAS[cameraIndex];
  }

  function cycleCamera() {
    return setCameraMode(cameraIndex + 1);
  }

  function getCameraInfo() {
    return CAMERAS[cameraIndex];
  }

  function resize(width, height) {
    const w = Math.max(320, Math.floor(width));
    const h = Math.max(240, Math.floor(height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  }

  const projVec = new THREE.Vector3();

  function syncAndRender(sim, dt, instantCamera = false) {
    const t = sim.state.time;
    const ball = sim.physics.ballBody;

    // 1. Sync steel ball mesh, halo, light, and trail
    ballMesh.position.set(ball.position.x, ball.position.y, ball.position.z);
    ballMesh.quaternion.set(ball.quaternion.x, ball.quaternion.y, ball.quaternion.z, ball.quaternion.w);
    ballHalo.position.set(ball.position.x, 0.018, ball.position.z);
    ballLight.position.set(ball.position.x, ball.position.y + 0.28, ball.position.z);

    const trail = sim.state.trail;
    const showTrail = sim.state.mode !== 'TITLE' && sim.state.mode !== 'GAME_OVER' && trail.length > 1;
    trailInstanced.visible = showTrail;
    if (showTrail) {
      for (let i = 0; i < TRAIL_LEN; i++) {
        if (i >= trail.length) {
          trailDummy.position.set(0, -10, 0);
          trailDummy.scale.setScalar(0.001);
        } else {
          const p = trail[i];
          const frac = i / (TRAIL_LEN - 1);
          const scale = Math.max(0.20, 1.0 - frac * 0.80);
          trailDummy.position.set(p.x, p.y, p.z);
          trailDummy.scale.setScalar(scale);
        }
        trailDummy.updateMatrix();
        trailInstanced.setMatrixAt(i, trailDummy.matrix);
      }
      trailInstanced.instanceMatrix.needsUpdate = true;
    }

    // 2. Sync flippers + brief snap/impact neon flash
    const syncFlipperVis = (vis, st) => {
      vis.grp.rotation.y = st.angle;
      const fl = st.flash || 0;
      vis.bodyMat.emissiveIntensity = 0.42 + fl * 1.45;
      vis.stripeMat.emissiveIntensity = 0.28 + fl * 1.65;
      vis.stripeMat.emissive.setHex(fl > 0.45 ? 0xffe488 : 0xdde8ff);
    };
    syncFlipperVis(leftFlipperMesh, sim.flippers.left);
    syncFlipperVis(rightFlipperMesh, sim.flippers.right);

    // 3. Sync Hooke spring plunger compression
    const comp = sim.plunger.state.springOffset;
    plungerGroup.position.z = TABLE.plungerFloorZ + comp * 0.45;
    const springScaleZ = Math.max(0.32, 1.0 - comp * 1.15);
    springMesh.position.z = TABLE.plungerFloorZ + 0.06 + comp * 0.45;
    springMesh.scale.set(1, 1, springScaleZ);
    skillBandMesh.material.emissiveIntensity = 0.95 + Math.sin(t * 6.0) * 0.22;

    // 4. Sync 3 Pop Bumpers (crisp contrast between idle bumpers & brightly flashing bumper)
    const periActive = sim.scoring.state.perihelionTimer > 0;
    const periPulse = periActive ? (0.5 + 0.5 * Math.sin(t * 25.0)) : 0;
    for (let i = 0; i < bumperVisuals.length; i++) {
      const vis = bumperVisuals[i];
      const st = sim.elements.bumpers[i];
      const flashRatio = Math.min(1, st.flash / 0.22);
      vis.cap.position.y = 0.29 + st.pop * 0.075;
      const glowBoost = flashRatio * 1.45 + periPulse * 0.28;
      vis.capMat.emissiveIntensity = 0.50 + glowBoost;
      vis.skirtMat.emissiveIntensity = 0.50 + glowBoost * 0.85;
      vis.crownMat.emissiveIntensity = 0.72 + glowBoost * 1.15;
      vis.light.intensity = 0.50 + flashRatio * 2.8 + periPulse * 0.45;
      if (flashRatio > 0.25) {
        vis.crownMat.emissive.setHex(0xffe888);
      } else {
        vis.crownMat.emissive.setHex(vis.cfg.lightColor);
      }
    }

    // 5. Sync Slingshots flash
    for (let i = 0; i < slingVisuals.length; i++) {
      const sv = slingVisuals[i];
      const st = sim.elements.slingshots[i];
      const fl = Math.min(1, st.flash / 0.16);
      sv.rubberMat.emissive.setHex(fl > 0.2 ? 0xffffff : 0x00e5ff);
      sv.rubberMat.emissiveIntensity = 0.88 + fl * 1.7;
      sv.bodyMat.emissiveIntensity = 0.22 + fl * 0.8;
    }

    // 6. Sync Drop Targets height & flash
    for (let i = 0; i < targetVisuals.length; i++) {
      const tv = targetVisuals[i];
      const st = sim.elements.dropTargets[i];
      tv.grp.position.y = 0.17 - st.dropAnim * 0.30;
      tv.bladeMat.emissiveIntensity = st.down ? 0.10 : (0.78 + st.flash * 1.8);
    }

    // 7. Sync Rollover Lamps P-E-R
    for (let i = 0; i < rolloverVisuals.length; i++) {
      const rv = rolloverVisuals[i];
      const st = sim.elements.rollovers[i];
      const lit = st.lit || st.flash > 0;
      rv.lensMat.map = lit ? rv.litTex : rv.offTex;
      rv.lensMat.emissiveIntensity = lit ? (1.0 + st.flash * 1.0) : 0.04;
      rv.ringMat.emissiveIntensity = lit ? 1.2 : 0.10;
    }

    // 8. Sync Elevated Glass Ramp glow (pulses cyan during ORBIT RUSH or active transit)
    const orbitRush = sim.scoring.state.orbitRushTimer > 0;
    const rampPulse = orbitRush ? (0.5 + 0.5 * Math.sin(t * 18.0)) : 0;
    const rampBoost = (sim.ramp.state.active ? 0.75 : 0) + sim.ramp.state.flashTimer * 0.65 + rampPulse * 0.40;
    rampGlassMat.emissiveIntensity = 0.26 + rampBoost * 0.30;
    rampOuterRailMat.emissiveIntensity = 0.92 + rampBoost * 0.50;
    rampGateArchMat.emissiveIntensity = 1.0 + rampBoost * 0.60;

    // 9. Sync Central Neon Vortex 3D Portal
    const vx = sim.vortex.state;
    spiralOuter.rotation.z = vx.spinPhase;
    spiralInner.rotation.z = -vx.spinPhase * 1.65;
    const vxScale = 1.0 + Math.sin(t * 4.5) * 0.03 + vx.pulse * 0.06;
    spiralOuter.scale.setScalar(vxScale);
    spiralInner.scale.setScalar(0.95 + vx.pulse * 0.10);

    if (vx.status === 'OVERLOAD') {
      vortexRimMat.emissive.setHex(0xff3b30);
      vortexCoreMat.emissive.setHex(0xff6a00);
      spiralInnerMat.color.setHex(0xff4433);
      vortexLight.color.setHex(0xff3b30);
      vortexLight.intensity = 2.4 + Math.sin(t * 26) * 0.7;
    } else if (vx.status === 'BANKED') {
      vortexRimMat.emissive.setHex(0xffc830);
      vortexCoreMat.emissive.setHex(0xffe066);
      spiralInnerMat.color.setHex(0xffc830);
      vortexLight.color.setHex(0xffc830);
      vortexLight.intensity = 2.0 + vx.pulse * 0.6;
    } else if (vx.active || vx.status === 'FEEDING') {
      vortexRimMat.emissive.setHex(vx.orbits >= 3 ? 0xffd23f : 0x00d8ff);
      vortexCoreMat.emissive.setHex(0xff2ec4);
      spiralInnerMat.color.setHex(vx.orbits >= 3 ? 0xffd23f : 0x33e0ff);
      vortexLight.color.setHex(vx.orbits >= 3 ? 0xffc830 : 0x00d8ff);
      vortexLight.intensity = 1.5 + vx.orbits * 0.22 + vx.pulse * 0.5;
    } else {
      vortexRimMat.emissive.setHex(0x00d8ff);
      vortexCoreMat.emissive.setHex(0xff1ec8);
      spiralInnerMat.color.setHex(0x33e0ff);
      vortexLight.color.setHex(0x00d8ff);
      vortexLight.intensity = 1.15 + Math.sin(t * 2.8) * 0.22;
    }

    for (let i = 0; i < 5; i++) {
      const litPip = i < vx.orbits || (vx.status === 'BANKED' && i < vx.lastBankOrbits);
      vortexPips[i].emissiveIntensity = litPip ? 1.35 : 0.14;
      if (i < 4) {
        vortexPips[i].emissive.setHex(vx.status === 'BANKED' ? 0xffd23f : 0x00e5ff);
      }
    }

    // Update swirling Vortex particles
    const vpAttr = vpGeom.attributes.position;
    const speedMult = vx.active ? 2.4 : 1.0;
    for (let i = 0; i < vpCount; i++) {
      const s = vpSeeds[i];
      const ang = s.a + t * s.speed * speedMult;
      const rad = s.r * (vx.active ? 0.86 : 1.0);
      vpPos[i * 3] = Math.cos(ang) * rad;
      vpPos[i * 3 + 1] = 0.06 + ((t * 0.35 + s.yOff) % 0.34);
      vpPos[i * 3 + 2] = Math.sin(ang) * rad;
    }
    vpAttr.needsUpdate = true;

    // 10. Drain and step 3D spark bursts
    const newSparks = sim.drainSparkQueue();
    for (const sp of newSparks) {
      spawnSparkBurst(sp.x, sp.y, sp.z, sp.color, sp.count);
    }
    updateSparks(dt);

    // 11. Subtle playfield mode flash & table screen shake
    playfieldMat.emissiveIntensity = 0.52 + sim.scoring.state.modeFlash * 0.30 + periPulse * 0.06;
    if (sim.state.shakeTimer > 0 && !isShotMode) {
      const amp = sim.state.shakeAmp * (sim.state.shakeTimer / 0.16);
      tableGroup.position.set(
        Math.sin(t * 95) * amp,
        0,
        Math.cos(t * 115) * amp * 0.7,
      );
    } else {
      tableGroup.position.set(0, 0, 0);
    }

    // 12. Update active camera (Isometric / Ball Follow / Top-Down)
    const activeCam = CAMERAS[cameraIndex];
    if (activeCam.id === 'follow') {
      const focusX = vx.active ? TABLE.vortex.x : Math.max(-1.1, Math.min(0.85, ball.position.x));
      const focusZ = vx.active ? TABLE.vortex.z : Math.max(-2.1, Math.min(2.35, ball.position.z));
      desiredCamPos.set(focusX * 0.42, 4.95, focusZ + 3.85);
      desiredLookAt.set(focusX * 0.72, 0.04, focusZ - 0.18);
      desiredFov = activeCam.fov;
    } else {
      desiredCamPos.set(...activeCam.pos);
      desiredLookAt.set(...activeCam.lookAt);
      desiredFov = activeCam.fov;
    }

    if (instantCamera) {
      camera.position.copy(desiredCamPos);
      camLookTarget.copy(desiredLookAt);
      camera.fov = desiredFov;
      camera.updateProjectionMatrix();
    } else {
      const lerpK = Math.min(1, dt * 6.5);
      camera.position.lerp(desiredCamPos, lerpK);
      camLookTarget.lerp(desiredLookAt, lerpK);
      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov += (desiredFov - camera.fov) * lerpK;
        camera.updateProjectionMatrix();
      }
    }
    camera.lookAt(camLookTarget);
    camera.updateMatrixWorld();

    // 13. Render via EffectComposer (Bloom + SMAA + ToneMapping) with true draw call accounting
    renderer.info.reset();
    composer.render();

    // 14. Project floating 3D popups to normalized screen coordinates for crisp HUD rendering
    const projectedPopups = [];
    for (const p of sim.scoring.state.popups) {
      projVec.set(p.x, p.y, p.z).project(camera);
      if (projVec.z >= -1 && projVec.z <= 1) {
        projectedPopups.push({
          id: p.id,
          text: p.text,
          color: p.color,
          big: p.big,
          nx: (projVec.x * 0.5 + 0.5) * 100,
          ny: (-projVec.y * 0.5 + 0.5) * 100,
          alpha: Math.max(0, Math.min(1, 1 - Math.max(0, p.age - p.life * 0.65) / (p.life * 0.35))),
        });
      }
    }

    return {
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      projectedPopups,
    };
  }

  return {
    renderer,
    scene,
    camera,
    readyPromise,
    setCameraMode,
    cycleCamera,
    getCameraInfo,
    resize,
    syncAndRender,
  };
}
