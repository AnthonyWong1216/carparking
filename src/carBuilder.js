import * as THREE from 'three';

// Shared geometry/texture cache so repeated parked cars stay fast at 60 FPS.
const _wheelCache = {
  tireGeo: null,
  tireMat: null,
  rimLipGeo: null,
  rimHubGeo: null,
  spokeGeo: null,
  rotorGeo: null,
  caliperGeo: null,
  rimMat: null,
  rotorMat: null,
  caliperMat: null,
  innerArchMat: null,
  shadowTex: null,
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Soft feathered car ground ambient-occlusion shadow texture (replaces hard dark boxes).
export function getCarShadowTexture() {
  if (_wheelCache.shadowTex) return _wheelCache.shadowTex;
  const w = 256;
  const h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Outer soft ambient penumbra
  const drawSoftRect = (x, y, rw, rh, r, blur, alpha) => {
    ctx.save();
    ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.beginPath();
    ctx.roundRect(x, y, rw, rh, r);
    ctx.fill();
    ctx.restore();
  };

  drawSoftRect(34, 38, w - 68, h - 76, 42, 22, 0.50);
  drawSoftRect(52, 56, w - 104, h - 112, 30, 11, 0.55);
  // Subtle extra darkening beneath the 4 tires
  [
    [54, 118],
    [w - 54, 118],
    [54, h - 118],
    [w - 54, h - 118],
  ].forEach(([tx, ty]) => {
    const g = ctx.createRadialGradient(tx, ty, 3, tx, ty, 34);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(tx - 34, ty - 34, 68, 68);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _wheelCache.shadowTex = tex;
  return tex;
}

// Create a soft circular AO shadow for pillars and bollards.
export function getSoftDotShadowTexture() {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 8, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.48)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Realistic procedural PMREM environment map for glossy clearcoat automotive reflections.
export function createEnvironmentTexture(renderer, theme) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const isHK = theme === 'hk_garage';
  const isIndoor = theme === 'garage' || isHK;

  if (isIndoor) {
    envScene.background = new THREE.Color(isHK ? '#181c22' : '#262d38');

    // Concrete ceiling / floor bounce enclosure
    const ceilMat = new THREE.MeshBasicMaterial({ color: isHK ? '#2c3138' : '#3a4250', side: THREE.BackSide });
    const room = new THREE.Mesh(new THREE.BoxGeometry(28, 10, 28), ceilMat);
    room.position.y = 3;
    envScene.add(room);

    // Bright linear fluorescent tube strips — creates authentic rolling highlights on car roofs/hoods!
    const tubeMat = new THREE.MeshBasicMaterial({ color: isHK ? '#fff6d6' : '#f1f5f9' });
    [-6, -2, 2, 6].forEach((tx) => {
      [-7, 0, 7].forEach((tz) => {
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 5.2), tubeMat);
        strip.rotation.x = Math.PI / 2;
        strip.position.set(tx, 7.6, tz);
        envScene.add(strip);
      });
    });

    // Subtle colored concrete wall bounce bands
    const bandColor = isHK ? '#2f7a66' : '#4f5a69';
    const bandMat = new THREE.MeshBasicMaterial({ color: bandColor });
    [
      [0, 1.5, -13.6, 26, 2.2, 0.2],
      [0, 1.5, 13.6, 26, 2.2, 0.2],
      [-13.6, 1.5, 0, 0.2, 2.2, 26],
      [13.6, 1.5, 0, 0.2, 2.2, 26],
    ].forEach(([bx, by, bz, bw, bh, bd]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bandMat);
      m.position.set(bx, by, bz);
      envScene.add(m);
    });

    // Warm exit sign glow
    const warm = new THREE.Mesh(
      new THREE.PlaneGeometry(3.5, 1.1),
      new THREE.MeshBasicMaterial({ color: '#fcd34d' })
    );
    warm.position.set(8, 3.6, -13.4);
    envScene.add(warm);
  } else {
    // Outdoor sky dome gradient + warm sun disc + soft ground reflection
    const skyCanvas = makeCanvas(512, 256);
    const ctx = skyCanvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, '#1e5aa8');
    g.addColorStop(0.32, '#5aa0dc');
    g.addColorStop(0.49, '#d6eaf8');
    g.addColorStop(0.51, '#b8c4cf');
    g.addColorStop(0.56, '#4b5563');
    g.addColorStop(1.0, '#1f242c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);

    // Soft bright sun halo & clouds
    const sunG = ctx.createRadialGradient(340, 86, 4, 340, 86, 62);
    sunG.addColorStop(0, 'rgba(255, 250, 230, 1)');
    sunG.addColorStop(0.28, 'rgba(255, 240, 200, 0.65)');
    sunG.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(260, 10, 160, 160);

    for (let i = 0; i < 8; i++) {
      const cx = (i * 73 + 20) % 512;
      const cy = 62 + (i % 3) * 18;
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 48 + (i % 3) * 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skySphere = new THREE.Mesh(
      new THREE.SphereGeometry(20, 32, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
    );
    envScene.add(skySphere);
  }

  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  return rt;
}

// Smooth gradient sky dome for outdoor levels (replaces flat solid background color).
export function createSkyDome() {
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#1e5aa8');
  g.addColorStop(0.28, '#4e94d4');
  g.addColorStop(0.46, '#b7d7f0');
  g.addColorStop(0.51, '#e8f1f8');
  g.addColorStop(0.55, '#9aa8b8');
  g.addColorStop(1.0, '#5a6370');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle sunlit clouds
  const cloudSpots = [
    [180, 140, 110, 18], [240, 134, 70, 22], [490, 112, 130, 20],
    [720, 155, 95, 16], [880, 128, 120, 21], [85, 168, 85, 14],
  ];
  cloudSpots.forEach(([x, y, rx, ry]) => {
    const cg = ctx.createRadialGradient(x, y, 4, x, y, rx);
    cg.addColorStop(0, 'rgba(255,255,255,0.52)');
    cg.addColorStop(0.6, 'rgba(240,248,255,0.22)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.scale(1, ry / rx);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(x, (y * rx) / ry, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Warm sun glow matching directional light direction (10, 18, 8)
  const sg = ctx.createRadialGradient(640, 118, 6, 640, 118, 92);
  sg.addColorStop(0, 'rgba(255, 252, 235, 0.95)');
  sg.addColorStop(0.22, 'rgba(255, 238, 190, 0.45)');
  sg.addColorStop(1, 'rgba(255, 238, 190, 0)');
  ctx.fillStyle = sg;
  ctx.fillRect(540, 20, 200, 200);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(68, 36, 18),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
}

// Extrude a 2D side-profile drawn in (sx = front - to rear +, sy = height) into car local space (-Z front, +Z rear, +Y up, X width).
function extrudeSideProfile(shape, totalWidth, bevelSize, bevelThickness, bevelSegments = 4, curveSegments = 18) {
  const innerDepth = Math.max(0.04, totalWidth - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  // Rotate -90 deg around Y: shape X -> +Z (rear), shape Z -> -X (width)
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Build a smooth lathed rubber tire + alloy 10-spoke rim + brake rotor & caliper.
function initWheelAssets() {
  if (_wheelCache.tireGeo) return;

  // Rounded cross-section rubber tire (outer radius 0.31, width 0.22)
  const pts = [
    new THREE.Vector2(0.195, -0.095),
    new THREE.Vector2(0.265, -0.112),
    new THREE.Vector2(0.302, -0.102),
    new THREE.Vector2(0.312, -0.072),
    new THREE.Vector2(0.314, 0.0),
    new THREE.Vector2(0.312, 0.072),
    new THREE.Vector2(0.302, 0.102),
    new THREE.Vector2(0.265, 0.112),
    new THREE.Vector2(0.195, 0.095),
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 28);
  tireGeo.rotateZ(Math.PI / 2);
  _wheelCache.tireGeo = tireGeo;

  _wheelCache.tireMat = new THREE.MeshStandardMaterial({
    color: '#171a20',
    roughness: 0.88,
    metalness: 0.04,
  });

  // Outer alloy rim barrel + dish lip
  const rimLipGeo = new THREE.TorusGeometry(0.198, 0.014, 10, 28);
  rimLipGeo.rotateY(Math.PI / 2);
  _wheelCache.rimLipGeo = rimLipGeo;

  const rimHubGeo = new THREE.CylinderGeometry(0.056, 0.062, 0.19, 18);
  rimHubGeo.rotateZ(Math.PI / 2);
  _wheelCache.rimHubGeo = rimHubGeo;

  _wheelCache.spokeGeo = new THREE.BoxGeometry(0.024, 0.165, 0.022);

  const rotorGeo = new THREE.CylinderGeometry(0.148, 0.148, 0.022, 20);
  rotorGeo.rotateZ(Math.PI / 2);
  _wheelCache.rotorGeo = rotorGeo;

  _wheelCache.caliperGeo = new THREE.BoxGeometry(0.042, 0.088, 0.058);

  _wheelCache.rimMat = new THREE.MeshPhysicalMaterial({
    color: '#d4dbe4',
    roughness: 0.20,
    metalness: 0.90,
    clearcoat: 0.6,
    clearcoatRoughness: 0.12,
  });
  _wheelCache.rotorMat = new THREE.MeshStandardMaterial({
    color: '#717985',
    roughness: 0.42,
    metalness: 0.82,
  });
  _wheelCache.caliperMat = new THREE.MeshStandardMaterial({
    color: '#3f4754',
    roughness: 0.45,
    metalness: 0.45,
  });
  _wheelCache.innerArchMat = new THREE.MeshStandardMaterial({
    color: '#090b0f',
    roughness: 0.95,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
}

function createWheelMesh(side) {
  initWheelAssets();
  const wg = new THREE.Group();

  const tire = new THREE.Mesh(_wheelCache.tireGeo, _wheelCache.tireMat);
  tire.castShadow = true;
  wg.add(tire);

  // Dark inner drum so you can't see through the spokes
  const drum = new THREE.Mesh(_wheelCache.rotorGeo, _wheelCache.innerArchMat);
  drum.position.x = -side * 0.045;
  drum.scale.set(2.2, 1.32, 1.32);
  wg.add(drum);

  // Steel brake rotor + caliper
  const rotor = new THREE.Mesh(_wheelCache.rotorGeo, _wheelCache.rotorMat);
  rotor.position.x = side * 0.015;
  wg.add(rotor);

  const caliper = new THREE.Mesh(_wheelCache.caliperGeo, _wheelCache.caliperMat);
  caliper.position.set(side * 0.032, 0.045, -0.105);
  wg.add(caliper);

  // Outer rim barrel lip + central hub cap
  const lip = new THREE.Mesh(_wheelCache.rimLipGeo, _wheelCache.rimMat);
  lip.position.x = side * 0.088;
  wg.add(lip);

  const hub = new THREE.Mesh(_wheelCache.rimHubGeo, _wheelCache.rimMat);
  hub.position.x = side * 0.005;
  wg.add(hub);

  // 10 slim split-pair alloy spokes
  const spokeAngles = [0, 0.34, 1.257, 1.597, 2.513, 2.853, 3.77, 4.11, 5.027, 5.367];
  spokeAngles.forEach((a) => {
    const sp = new THREE.Mesh(_wheelCache.spokeGeo, _wheelCache.rimMat);
    sp.position.set(side * 0.084, Math.cos(a) * 0.115, Math.sin(a) * 0.115);
    sp.rotation.x = a;
    wg.add(sp);
  });

  return wg;
}

// Smooth aerodynamic side-mirror housing shape (reused on parked cars and player car).
export function createAerodynamicMirrorHousing(material, width = 0.22, height = 0.14, depth = 0.085) {
  const s = new THREE.Shape();
  const hw = width * 0.5;
  const hh = height * 0.5;
  s.moveTo(-hw + 0.04, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + 0.045);
  s.quadraticCurveTo(hw + 0.01, hh * 0.6, hw - 0.04, hh);
  s.quadraticCurveTo(-hw * 0.5, hh * 1.06, -hw, hh * 0.5);
  s.quadraticCurveTo(-hw - 0.01, -hh * 0.7, -hw + 0.04, -hh);

  const bevel = 0.016;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.02, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.translate(0, 0, -(depth - bevel * 2) * 0.5);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

// Helper to trace wheel arch cutout going left (-x) to right (+x) over the top of a wheel center.
function traceArch(shape, cx, cy, r, sillY) {
  const clampedDy = Math.max(-r + 0.01, Math.min(r - 0.01, sillY - cy));
  const halfSpan = Math.sqrt(Math.max(0.0001, r * r - clampedDy * clampedDy));
  const leftAng = Math.PI + Math.asin(-clampedDy / r);
  const rightAng = -Math.asin(-clampedDy / r);
  shape.lineTo(cx - halfSpan, sillY);
  shape.absarc(cx, cy, r, leftAng, rightAng, true);
}

// Build a real GLB 3D car instance (from ferrari.glb) scaled precisely to obs.w x obs.l with custom clearcoat paint!
export function createRealGlbCarMesh(obs, index, plateTex, assets) {
  if (!assets || !assets.carTemplate || obs.isMpv) {
    return createRealisticCarMesh(obs, index, plateTex);
  }

  const g = new THREE.Group();
  const w = obs.w;
  const l = obs.l;
  const isTaxi = Boolean(obs.isTaxi);
  const bodyColor = obs.color || '#cbd5e1';

  const model = assets.carTemplate.clone(true);
  const sx = w / assets.carSize.w;
  const sz = l / assets.carSize.l;
  const sy = (sx + sz) * 0.5;
  model.scale.set(sx, sy, sz);

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    metalness: isTaxi ? 0.55 : 0.72,
    roughness: isTaxi ? 0.22 : 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.35,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0c131d',
    metalness: 0.2,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 1.6,
  });

  const headGlowMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: '#fef08a',
    emissiveIntensity: 1.4,
    roughness: 0.1,
  });

  const tailGlowMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#ef4444',
    emissiveIntensity: 1.35,
    roughness: 0.15,
  });

  model.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const matName = obj.material?.name || '';
    const nodeName = (obj.name || '').toLowerCase();

    if (matName === 'Body_Color' || nodeName === 'body') {
      obj.material = bodyPaintMat;
    } else if (matName === 'Glass_Gray' || nodeName === 'glass') {
      obj.material = glassMat;
    } else if (matName === 'Projector_Glass' || nodeName === 'lights') {
      obj.material = headGlowMat;
    } else if (matName === 'Taillight_Glass' || nodeName === 'lights_red') {
      obj.material = tailGlowMat;
    }
  });

  g.add(model);

  // Add iconic illuminated HK TAXI roof lamp for Hong Kong red taxis
  if (isTaxi) {
    const roofY = assets.carSize.h * sy;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.035, 0.20),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.3, metalness: 0.4 })
    );
    base.position.set(0, roofY + 0.015, 0.08);
    g.add(base);

    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.082, 0.42, 14),
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 1.45,
        roughness: 0.2,
      })
    );
    lamp.rotation.z = Math.PI / 2;
    lamp.position.set(0, roofY + 0.085, 0.08);
    g.add(lamp);
  }

  // Front & rear license plates
  if (plateTex) {
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.11), plateMat);
    frontPlate.position.set(0, 0.38, -l * 0.5 - 0.012);
    frontPlate.rotation.y = Math.PI;
    g.add(frontPlate);
    const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.11), plateMat);
    rearPlate.position.set(0, 0.50, l * 0.5 + 0.012);
    g.add(rearPlate);
  }

  // Soft feathered ambient-occlusion ground shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w + 0.72, l + 0.78),
    new THREE.MeshBasicMaterial({
      map: getCarShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.82,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.008;
  g.add(shadow);

  g.position.set(obs.x, 0, obs.z);
  g.rotation.y = obs.angle || 0;
  return g;
}

// Build a curved realistic sedan / HK taxi / MPV mesh matching exact collision bounds (obs.w x obs.l).
export function createRealisticCarMesh(obs, index, plateTex) {
  initWheelAssets();
  const g = new THREE.Group();
  const w = obs.w;
  const l = obs.l;
  const hw = w * 0.5;
  const hl = l * 0.5;
  const isTaxi = Boolean(obs.isTaxi);
  const isMpv = Boolean(obs.isMpv);
  const bodyColor = obs.color || '#cbd5e1';

  // Physical clearcoat automotive paint reflects sky/clouds or fluorescent garage tubes realistically!
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: isTaxi ? 0.24 : 0.22,
    metalness: isTaxi ? 0.52 : 0.62,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.25,
  });

  const roofMat = isTaxi
    ? new THREE.MeshPhysicalMaterial({
        color: '#dde2e8',
        roughness: 0.24,
        metalness: 0.35,
        clearcoat: 1.0,
        clearcoatRoughness: 0.07,
        envMapIntensity: 1.2,
      })
    : bodyMat;

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0c131d',
    roughness: 0.05,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 1.0,
    envMapIntensity: 1.75,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.72, metalness: 0.12 });
  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: '#0d1016',
    roughness: 0.16,
    metalness: 0.3,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.12, metalness: 0.96 });

  const zWheel = l * 0.305;
  const sillY = 0.24;
  const archR = 0.375;

  // --- 1. Sculpted Lower Body Shell with Curved Wheel Arches & Bumpers ---
  const bSize = 0.055;
  const bThick = 0.10;
  const bodyShape = new THREE.Shape();
  const fEdge = -hl + bSize;
  const rEdge = hl - bSize;
  const beltFront = isMpv ? 0.92 : 0.80;
  const beltRear = isMpv ? 1.00 : 0.94;

  bodyShape.moveTo(fEdge + 0.12, sillY + 0.02);
  traceArch(bodyShape, -zWheel, 0.31, archR + bSize * 0.5, sillY);
  traceArch(bodyShape, zWheel, 0.31, archR + bSize * 0.5, sillY);
  bodyShape.lineTo(rEdge - 0.12, sillY + 0.04);
  // Smooth rounded rear bumper climbing up to decklid
  bodyShape.quadraticCurveTo(rEdge + 0.02, sillY + 0.10, rEdge + 0.01, 0.62);
  bodyShape.quadraticCurveTo(rEdge, beltRear - 0.06, rEdge - 0.14, beltRear);
  // Smooth waist/shoulder line forward to hood
  if (isMpv) {
    bodyShape.lineTo(-1.12, 0.98);
    bodyShape.quadraticCurveTo(-1.68, 0.94, fEdge + 0.14, beltFront - 0.08);
  } else {
    bodyShape.lineTo(1.22, beltRear + 0.03);
    bodyShape.quadraticCurveTo(0.0, 0.93, -1.04, 0.90);
    bodyShape.quadraticCurveTo(-1.72, 0.84, fEdge + 0.12, 0.67);
  }
  // Curved front nose descending to chin splitter
  bodyShape.quadraticCurveTo(fEdge - 0.02, 0.52, fEdge + 0.01, 0.34);
  bodyShape.quadraticCurveTo(fEdge + 0.03, sillY + 0.03, fEdge + 0.12, sillY + 0.02);

  const lowerGeo = extrudeSideProfile(bodyShape, w, bSize, bThick, 5, 18);
  const lowerMesh = new THREE.Mesh(lowerGeo, bodyMat);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  g.add(lowerMesh);

  // Subtle lower rocker dark skirt crease
  const skirtGeo = new THREE.BoxGeometry(w - 0.06, 0.08, zWheel * 2 - archR * 2 + 0.06);
  const skirt = new THREE.Mesh(skirtGeo, darkTrimMat);
  skirt.position.set(0, 0.25, 0);
  g.add(skirt);

  // --- 2. Curved Upper Cabin Greenhouse (Smooth Roofline + Pillars) ---
  const cabShape = new THREE.Shape();
  if (isMpv) {
    cabShape.moveTo(-1.32, 0.90);
    cabShape.quadraticCurveTo(-0.84, 1.72, -0.52, 1.76);
    cabShape.lineTo(1.52, 1.75);
    cabShape.quadraticCurveTo(1.88, 1.72, 2.02, 1.38);
    cabShape.lineTo(2.08, 0.96);
    cabShape.closePath();
  } else {
    cabShape.moveTo(-1.12, 0.86);
    cabShape.quadraticCurveTo(-0.62, 1.38, -0.26, 1.44);
    cabShape.lineTo(0.84, 1.44);
    cabShape.quadraticCurveTo(1.30, 1.38, 1.70, 0.91);
    cabShape.closePath();
  }

  const cabWidth = isMpv ? w * 0.88 : w * 0.82;
  const cabGeo = extrudeSideProfile(cabShape, cabWidth, 0.045, 0.09, 4, 18);
  const cabMesh = new THREE.Mesh(cabGeo, roofMat);
  cabMesh.castShadow = true;
  cabMesh.receiveShadow = true;
  g.add(cabMesh);

  // Recessed tinted glass shell slightly proud on front, rear, AND sides so all windows reflect sky/lights!
  const winShape = new THREE.Shape();
  if (isMpv) {
    winShape.moveTo(-1.35, 0.95);
    winShape.quadraticCurveTo(-0.87, 1.70, -0.54, 1.72);
    winShape.lineTo(1.54, 1.71);
    winShape.quadraticCurveTo(1.91, 1.66, 2.06, 1.35);
    winShape.lineTo(2.11, 1.00);
    winShape.closePath();
  } else {
    winShape.moveTo(-1.15, 0.90);
    winShape.quadraticCurveTo(-0.67, 1.38, -0.28, 1.41);
    winShape.lineTo(0.86, 1.41);
    winShape.quadraticCurveTo(1.32, 1.37, 1.72, 0.95);
    winShape.closePath();
  }
  const winGeo = extrudeSideProfile(winShape, cabWidth + 0.022, 0.015, 0.04, 3, 18);
  const winMesh = new THREE.Mesh(winGeo, glassMat);
  g.add(winMesh);

  // Corner A-pillar & C-pillar framing bars so front/rear windshields sit framed in real body pillars
  [-1, 1].forEach((side) => {
    const px = side * (cabWidth * 0.5 + 0.004);
    const aBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, isMpv ? 0.88 : 0.64, 0.068),
      roofMat
    );
    aBar.position.set(px, isMpv ? 1.34 : 1.16, isMpv ? -0.94 : -0.72);
    aBar.rotation.x = isMpv ? 0.58 : 0.72;
    g.add(aBar);

    const cBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.056, isMpv ? 0.74 : 0.60, 0.088),
      roofMat
    );
    cBar.position.set(px, isMpv ? 1.36 : 1.17, isMpv ? 1.88 : 1.28);
    cBar.rotation.x = isMpv ? -0.26 : -0.68;
    g.add(cBar);
  });

  // Painted roof cap sitting cleanly above the glass band (creates authentic A/B/C glass framing!)
  const roofCapL = isMpv ? 2.15 : 1.18;
  const roofCapY = isMpv ? 1.765 : 1.448;
  const roofCapZ = isMpv ? 0.48 : 0.28;
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(cabWidth - 0.16, 0.055, roofCapL), roofMat);
  roofCap.position.set(0, roofCapY, roofCapZ);
  g.add(roofCap);

  // Glossy black B-pillar dividers & chrome window beltline trim along both flanks
  [-1, 1].forEach((side) => {
    const px = side * (cabWidth * 0.5 + 0.012);
    const bPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, isMpv ? 0.62 : 0.41, 0.095),
      glossBlackMat
    );
    bPillar.position.set(px, isMpv ? 1.34 : 1.16, isMpv ? 0.14 : 0.16);
    bPillar.rotation.x = isMpv ? 0 : -0.06;
    g.add(bPillar);

    if (isMpv) {
      const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.62, 0.09), glossBlackMat);
      cPillar.position.set(px, 1.34, 1.14);
      g.add(cPillar);
    }

    const trimLen = isMpv ? 3.1 : 2.52;
    const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, trimLen), chromeMat);
    beltTrim.position.set(side * (cabWidth * 0.5 + 0.022), isMpv ? 0.99 : 0.935, isMpv ? 0.36 : 0.26);
    g.add(beltTrim);

    // Sculpted chrome/body door handles
    const handleZ = isMpv ? [-0.28, 0.62] : [-0.22, 0.72];
    handleZ.forEach((hz) => {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.034, 0.165), isTaxi ? chromeMat : bodyMat);
      h.position.set(side * (hw + 0.004), isMpv ? 0.90 : 0.84, hz);
      g.add(h);
    });

    // Subtle side crease molding
    const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.03, 2.35), isTaxi ? chromeMat : darkTrimMat);
    sideStrip.position.set(side * (hw + 0.002), 0.44, 0.02);
    g.add(sideStrip);

    // Sculpted aerodynamic wing mirrors mounted on stalks
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.055), darkTrimMat);
    stalk.position.set(side * (hw + 0.025), isMpv ? 1.04 : 0.94, isMpv ? -0.98 : -0.78);
    g.add(stalk);

    const mirrorHousing = createAerodynamicMirrorHousing(bodyMat, 0.17, 0.11, 0.075);
    mirrorHousing.position.set(side * (hw + 0.095), isMpv ? 1.06 : 0.96, isMpv ? -0.96 : -0.76);
    mirrorHousing.rotation.y = side * -0.18;
    g.add(mirrorHousing);
  });

  // Subtle shark-fin roof antenna
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.07, 0);
  finShape.quadraticCurveTo(0.02, 0.08, 0.08, 0.07);
  finShape.lineTo(0.08, 0);
  finShape.closePath();
  const finGeo = extrudeSideProfile(finShape, 0.045, 0.005, 0.008, 2, 8);
  const fin = new THREE.Mesh(finGeo, bodyMat);
  fin.position.set(0, roofCapY + 0.022, isMpv ? 1.32 : 0.72);
  g.add(fin);

  // --- 3. Iconic Hong Kong Red Taxi Roof Lamp ---
  if (isTaxi) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.22), glossBlackMat);
    base.position.set(0, roofCapY + 0.038, 0.06);
    g.add(base);
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
      roughness: 0.22,
    });
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.44, 14), lampMat);
    lamp.rotation.z = Math.PI / 2;
    lamp.scale.set(1, 1, 0.92);
    lamp.position.set(0, roofCapY + 0.11, 0.06);
    g.add(lamp);
  }

  // --- 4. Front Grille, Multi-Part LED Headlights & Lower Air Intake ---
  const frontZ = -hl - 0.006;
  const grilleW = isMpv ? w * 0.56 : w * 0.48;
  const grilleH = isMpv ? 0.36 : 0.18;
  const grilleY = isMpv ? 0.62 : 0.54;
  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(grilleW, grilleH, 0.05), glossBlackMat);
  grilleFrame.position.set(0, grilleY, frontZ + 0.015);
  g.add(grilleFrame);

  // Chrome horizontal slats inside grille
  const slatCount = isMpv ? 4 : 2;
  for (let i = 0; i < slatCount; i++) {
    const sy = grilleY - grilleH * 0.32 + (i / Math.max(1, slatCount - 1)) * (grilleH * 0.64);
    const slat = new THREE.Mesh(new THREE.BoxGeometry(grilleW - 0.05, 0.022, 0.024), chromeMat);
    slat.position.set(0, sy, frontZ - 0.004);
    g.add(slat);
  }

  // Central round chrome emblem
  const badge = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 8, 18), chromeMat);
  badge.position.set(0, grilleY + (isMpv ? 0.06 : 0.02), frontZ - 0.016);
  g.add(badge);

  // Lower air intake + chin splitter
  const lowerIntake = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.11, 0.045), darkTrimMat);
  lowerIntake.position.set(0, 0.34, frontZ + 0.02);
  g.add(lowerIntake);

  const headHousingMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.3, metalness: 0.6 });
  const headLensMat = new THREE.MeshPhysicalMaterial({
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 0.55,
    roughness: 0.12,
    clearcoat: 1.0,
  });
  const drlMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });

  [-1, 1].forEach((side) => {
    const hx = side * (w * 0.36);
    const hy = isMpv ? 0.72 : 0.60;
    const hBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, isMpv ? 0.15 : 0.125, 0.08), headHousingMat);
    hBox.position.set(hx, hy, frontZ + 0.032);
    hBox.rotation.y = side * -0.18;
    g.add(hBox);

    // Glowing dual projector lens & slim white DRL bar
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), headLensMat);
    lens.scale.set(1.2, 0.85, 0.55);
    lens.position.set(hx - side * 0.055, hy, frontZ - 0.002);
    g.add(lens);

    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.02), drlMat);
    drl.position.set(hx, hy - 0.045, frontZ - 0.004);
    drl.rotation.y = side * -0.18;
    g.add(drl);

    // Fog lamp bezel
    const fogBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.03, 12), darkTrimMat);
    fogBezel.rotation.x = Math.PI / 2;
    fogBezel.position.set(side * (w * 0.37), 0.35, frontZ + 0.015);
    g.add(fogBezel);
    const fogBulb = new THREE.Mesh(new THREE.CircleGeometry(0.026, 12), headLensMat);
    fogBulb.position.set(side * (w * 0.37), 0.35, frontZ - 0.002);
    fogBulb.rotation.y = Math.PI;
    g.add(fogBulb);
  });

  // --- 5. Rear Taillight Signature Bar, Diffuser & Exhaust Tips ---
  const rearZ = hl + 0.006;
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#991b1b',
    emissiveIntensity: 0.65,
    roughness: 0.18,
  });
  const revMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });

  [-1, 1].forEach((side) => {
    const tx = side * (w * 0.34);
    const ty = isMpv ? 0.84 : 0.72;
    const tBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, isMpv ? 0.14 : 0.125, 0.07), tailMat);
    tBox.position.set(tx, ty, rearZ - 0.024);
    tBox.rotation.y = side * 0.14;
    g.add(tBox);

    const revStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.02), revMat);
    revStrip.position.set(tx - side * 0.08, ty - 0.02, rearZ + 0.012);
    g.add(revStrip);

    // Exhaust tip
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.09, 12), chromeMat);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(side * (w * 0.28), 0.285, rearZ - 0.02);
    g.add(ex);
  });

  // Chrome trunk bar & rear lower diffuser
  const rearChrome = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 0.024, 0.024), chromeMat);
  rearChrome.position.set(0, isMpv ? 0.86 : 0.73, rearZ + 0.008);
  g.add(rearChrome);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.11, 0.05), darkTrimMat);
  diffuser.position.set(0, 0.29, rearZ - 0.018);
  g.add(diffuser);

  // License plates
  if (plateTex) {
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
    frontPlate.position.set(0, 0.42, frontZ - 0.006);
    frontPlate.rotation.y = Math.PI;
    g.add(frontPlate);
    const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
    rearPlate.position.set(0, isMpv ? 0.64 : 0.56, rearZ + 0.011);
    g.add(rearPlate);
  }

  // --- 6. Four Lathed Rubber Tires + Alloy 10-Spoke Rims + Dark Wheel Wells ---
  const xOff = hw - 0.12;
  // Cylinder theta 0..PI covers +X; rotateZ(PI/2) maps cylinder axis to X and arch peak to +Y.
  const wellGeo = new THREE.CylinderGeometry(archR - 0.01, archR - 0.01, 0.28, 20, 1, true, 0, Math.PI);
  wellGeo.rotateZ(Math.PI / 2);

  [
    [-1, -zWheel],
    [1, -zWheel],
    [-1, zWheel],
    [1, zWheel],
  ].forEach(([side, wz]) => {
    const well = new THREE.Mesh(wellGeo, _wheelCache.innerArchMat);
    well.position.set(side * (hw - 0.16), 0.31, wz);
    g.add(well);

    const wh = createWheelMesh(side);
    wh.position.set(side * xOff, 0.312, wz);
    g.add(wh);
  });

  // --- 7. Soft Feathered Contact Shadow ---
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w + 0.72, l + 0.78),
    new THREE.MeshBasicMaterial({
      map: getCarShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.008;
  g.add(shadow);

  g.position.set(obs.x, 0, obs.z);
  g.rotation.y = obs.angle || 0;
  return g;
}
